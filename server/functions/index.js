// functions/index.js
exports.submitOrder = require('./submitOrder').submitOrder;
exports.createAccount = require('./createAccount').createAccount;
exports.updateDoc = require('./updateDoc').updateDoc;
exports.refreshToken = require('./refreshToken').refreshToken
exports.grantAdminClaimIfEligible = require('./grantAdminClaimIfEligible').grantAdminClaimIfEligible;
exports.refreshTokenScheduled = require('./refreshToken').refreshTokenScheduled
exports.getOutstandingBalance = require("./utils/freshbooksHandler").getOutstandingBalance;
exports.convertPngDpi = require('./convertPngDpi').convertPngDpi;
exports.createOrderWithUploads = require('./createOrderWithUploads').createOrderWithUploads;
exports.forceEmailVerification = require('./forceEmailVerification').forceEmailVerification;
exports.sendVerificationEmailCustom = require('./sendVerificationEmailCustom').sendVerificationEmailCustom;
exports.markEmailVerified = require('./markEmailVerified').markEmailVerified;
exports.updateAccountDetails = require('./updateAccountDetails').updateAccountDetails;
;


const functions = require("firebase-functions");
const { createAndSendInvoice, getConsolidatedInvoicePdfUrl, getFreshBooksInvoiceDetails } = require("./utils/invoiceCreation");

const { onCall, HttpsError } = require("firebase-functions/v2/https");



const {
  sendOrderConfirmationEmail,
  sendOrderCompletionEmail,
  buildArtRequestReceivedEmail,
} = require('./sendEmail');
const escapeHtml = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
const { onDocumentWritten } = require('firebase-functions/v2/firestore');

const { onRequest } = require("firebase-functions/v2/https");
const { admin, db, FieldValue } = require('./firebaseAdmin');
const { defineSecret } = require("firebase-functions/params");
const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");

const envBool = (value, fallback = false) => {
  if (value === undefined) return fallback;
  const normalized = String(value).toLowerCase();
  if (["true", "1", "yes", "on"].includes(normalized)) return true;
  if (["false", "0", "no", "off"].includes(normalized)) return false;
  return fallback;
};

const STRIPE_TEST_SECRET = process.env.STRIPE_TEST_SECRET || "sk_test_21SkYlIyCI29Zyos0d5rykuz";
const allowTestModeWithoutAuth = envBool(
  process.env.ALLOW_STRIPE_TEST_MODE,
  !!(process.env.FUNCTIONS_EMULATOR || process.env.NODE_ENV !== 'production')
);

const isTestModeRequest = (req) => {
  const header = req.headers['x-stripe-test-mode'];
  if (header !== undefined) {
    return String(header).toLowerCase() === 'true';
  }
  return false;
};

const resolveStripeSecret = (testMode = false) => {
  if (testMode) return STRIPE_TEST_SECRET;
  try {
    const secret = STRIPE_SECRET_KEY.value();
    if (secret) return secret;
  } catch (err) {
    console.warn('⚠️ Falling back to Stripe test secret key:', err?.message || err);
  }
  return STRIPE_TEST_SECRET;
};

const { onSchedule } = require("firebase-functions/v2/scheduler");
const fetch = require("node-fetch");
const { execSync } = require("child_process");

const FRESHBOOKS_CLIENT_SECRET = defineSecret("FRESHBOOKS_CLIENT_SECRET");
const FRESHBOOKS_REFRESH_TOKEN = defineSecret("FRESHBOOKS_REFRESH_TOKEN");
const FRESHBOOKS_ACCOUNT_ID = defineSecret("FRESHBOOKS_ACCOUNT_ID");

async function getFreshbooksToken() {
  try {
    const tokenDoc = await db.collection("tokens").doc("freshbooks").get();
    const tokenData = tokenDoc.data();

    if (tokenDoc.exists && tokenData?.access_token) {
      return tokenData.access_token;
    }

    console.warn("⚠️ No valid FreshBooks token found. Attempting refresh...");
    const { refreshToken } = require("./refreshToken");
    await refreshToken.run();
    const refreshedDoc = await db.collection("tokens").doc("freshbooks").get();
    const refreshedData = refreshedDoc.data();
    if (!refreshedDoc.exists || !refreshedData?.access_token) {
      throw new Error("Token refresh failed, still no valid token.");
    }
    return refreshedData.access_token;
  } catch (err) {
    console.error("❌ Failed to load FreshBooks token:", err?.stack || err);
    throw err;
  }
}

const normalizeKey = (value) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value === 'string') {
    return value.toLowerCase().replace(/[^a-z0-9]/g, '');
  }
  return '';
};

// Mapping based on https://www.freshbooks.com/api/invoices status table
const FRESHBOOKS_STATUS_ID_TO_KEY = {
  0: 'disputed',
  1: 'draft',
  2: 'sent',
  3: 'viewed',
  4: 'paid',
  5: 'autopaid',
  6: 'retry',
  7: 'failed',
  8: 'partial',
};

const FRESHBOOKS_STATUS_KEY_TO_PAYMENT = {
  autobill: 'sent',
  autobillable: 'sent',
  autopaid: 'paid',
  complete: 'paid',
  created: 'unsent',
  depositpartial: 'sent',
  depositpaid: 'sent',
  disputed: 'sent',
  draft: 'unsent',
  failed: 'sent',
  invoiced: 'sent',
  emailed: 'sent',
  overdue: 'sent',
  paid: 'paid',
  partial: 'sent',
  pending: 'sent',
  retry: 'sent',
  resolved: 'sent',
  sent: 'sent',
  success: 'paid',
  unsent: 'unsent',
  viewed: 'sent',
  outstanding: 'sent',
  unpaid: 'unpaid',
};

const parseFreshbooksStatusId = (invoice = {}) => {
  const candidates = [
    invoice?.status,
    invoice?.status_id,
    invoice?.statusid,
    invoice?.status_code,
    invoice?.statuscode,
  ];
  for (const raw of candidates) {
    const num = Number(raw);
    if (Number.isFinite(num)) return num;
  }
  return null;
};

function derivePaymentStatusFromInvoice(invoice) {
  const statusId = parseFreshbooksStatusId(invoice);
  const statusKeyFromId =
    statusId !== null && Object.prototype.hasOwnProperty.call(FRESHBOOKS_STATUS_ID_TO_KEY, statusId)
      ? FRESHBOOKS_STATUS_ID_TO_KEY[statusId]
      : '';
  const statusRaw = normalizeKey(
    invoice?.status || invoice?.invoice_status || invoice?.state || statusKeyFromId
  );
  const emailStatusRaw = normalizeKey(invoice?.email_status);
  const v3StatusRaw = normalizeKey(invoice?.v3_status || invoice?.display_status);
  const paymentStatusRaw = normalizeKey(invoice?.payment_status);
  const deliveryStatusRaw = normalizeKey(invoice?.delivery_status || invoice?.email_delivery_status);
  const sentId = Number(
    invoice?.sentid ?? invoice?.sent_id ?? invoice?.sentId ?? invoice?.sent ?? 0
  );

  const balanceFields = [
    invoice?.balance?.amount,
    invoice?.outstanding_balance,
    invoice?.amount_outstanding,
    invoice?.balance_due,
    invoice?.outstanding?.amount,
    invoice?.outstanding_amount,
  ];
  const numericBalance = balanceFields
    .map((val) => Number(typeof val === 'string' ? val.replace(/[^0-9.-]/g, '') : val))
    .find((val) => Number.isFinite(val));

  if (statusRaw === 'paid' || statusRaw === 'complete') {
    return 'paid';
  }

  if (Number.isFinite(numericBalance) && numericBalance <= 0) {
    return 'paid';
  }

  if (statusRaw === 'draft' || statusRaw === 'created' || emailStatusRaw === 'draft') {
    return 'unsent';
  }

  const statusCandidates = [
    statusRaw,
    v3StatusRaw,
    emailStatusRaw,
    paymentStatusRaw,
    statusKeyFromId,
    deliveryStatusRaw,
  ]
    .map((key) => normalizeKey(key))
    .filter(Boolean);
  for (const candidate of statusCandidates) {
    const mapped = FRESHBOOKS_STATUS_KEY_TO_PAYMENT[candidate];
    if (mapped) {
      if (
        mapped === 'unpaid' &&
        (
          statusRaw === 'draft' ||
          statusRaw === 'created' ||
          emailStatusRaw === 'draft' ||
          emailStatusRaw === 'unsent' ||
          deliveryStatusRaw === 'unsent' ||
          sentId <= 0
        )
      ) {
        return 'unsent';
      }
      if (mapped === 'paid' && Number.isFinite(numericBalance) && numericBalance > 0) {
        // FreshBooks may report "paid" while an outstanding balance is still present; treat as sent.
        return 'sent';
      }
      return mapped;
    }
  }

  if ([
    'sent',
    'partial',
    'viewed',
    'autobillable',
    'autobill',
    'emailed',
    'outstanding',
  ].includes(statusRaw) || emailStatusRaw === 'sent') {
    return 'sent';
  }

  return 'sent';
}

exports.createPaymentIntent = onRequest({ secrets: [STRIPE_SECRET_KEY] }, async (req, res) => {
  console.log("🔁 Incoming request:", req.method);

  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Stripe-Test-Mode');

  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }

  const testMode = isTestModeRequest(req);
  const authHeader = req.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.split('Bearer ')[1] : null;

  if (!testMode || !allowTestModeWithoutAuth) {
    if (!idToken) {
      return res.status(401).json({ message: 'Unauthorized: Missing token' });
    }

    try {
      const decoded = await admin.auth().verifyIdToken(idToken);
      console.log('✅ Firebase token verified for user:', decoded.uid);
    } catch (err) {
      console.error('❌ Firebase token verification failed:', err);
      return res.status(403).json({ message: 'Unauthorized: Invalid token' });
    }
  } else {
    console.log('⚠️ Stripe test mode enabled; skipping Firebase token verification.');
  }

  const stripe = require("stripe")(resolveStripeSecret(testMode));

  if (req.method !== "POST") {
    return res.status(405).send("Method Not Allowed");
  }

  const { amount } = req.body;
  if (!amount || typeof amount !== "number") {
    return res.status(400).json({ error: "Invalid amount" });
  }

  try {
    const paymentIntent = await stripe.paymentIntents.create({
      amount,
      currency: "usd"
    });

    res.status(200).json({
      clientSecret: paymentIntent.client_secret,
      id: paymentIntent.id
    });
  } catch (err) {
    console.error("Stripe Error:", err);
    res.status(500).json({ error: "Failed to create payment intent" });
  }
});



exports.createConsolidatedInvoice = onCall(
  { secrets: [FRESHBOOKS_ACCOUNT_ID] },
  async (request) => {
    const payload = request?.data || {};
    const orderIdsRaw = Array.isArray(payload.orderIds) ? payload.orderIds : [];
    const orderIds = orderIdsRaw
      .filter((id) => typeof id === 'string' && id.trim())
      .map((id) => id.trim());
    const { orderIds: _ignoredOrderIds, ...invoiceInput } = payload;

    let freshbooksToken = null;
    const freshbooksAccountId = FRESHBOOKS_ACCOUNT_ID.value();
    const ensureFreshbooksToken = async () => {
      if (freshbooksToken) return freshbooksToken;
      try {
        freshbooksToken = await getFreshbooksToken();
        return freshbooksToken;
      } catch (err) {
        throw new HttpsError('internal', 'Failed to load FreshBooks token.');
      }
    };

    const tokenForCreation = await ensureFreshbooksToken();

    const invoiceResult = await createAndSendInvoice({
      ...invoiceInput,
      freshbooksToken: tokenForCreation,
      freshbooksAccountId,
    });

    const invoiceId = invoiceResult?.invoiceId || invoiceResult?.id;
    if (!invoiceId) {
      throw new HttpsError('internal', 'FreshBooks did not return an invoice ID.');
    }

    const storageUserId = invoiceInput?.userId || request?.auth?.uid || 'unknown';
    const pdfUrl = await getConsolidatedInvoicePdfUrl(
      invoiceId,
      storageUserId,
      freshbooksToken,
      freshbooksAccountId
    );

    let invoiceDetails = null;
    let paymentStatus = 'sent';
    try {
      invoiceDetails = await getFreshBooksInvoiceDetails(
        invoiceId,
        tokenForCreation,
        freshbooksAccountId
      );
      paymentStatus = derivePaymentStatusFromInvoice(invoiceDetails);
    } catch (err) {
      console.warn(
        `⚠️ Unable to fetch FreshBooks invoice details for ${invoiceId}:`,
        err?.message || err
      );
    }

    if (orderIds.length) {
      const updates = orderIds.map((orderId) =>
        db
          .collection('orders')
          .doc(orderId)
          .update({
            paymentStatus,
            invoice: {
              invoiceId,
              pdfUrl,
              type: 'consolidated',
            },
            invoiceStatusRaw:
              invoiceDetails?.status || invoiceDetails?.invoice_status || null,
            invoiceLastSyncedAt: FieldValue.serverTimestamp(),
          })
          .catch((err) => {
            console.error(
              `❌ Failed to update order ${orderId} with consolidated invoice info:`,
              err
            );
          })
      );
      await Promise.all(updates);
    }

    return { invoiceId, pdfUrl, paymentStatus };
  }
);

function extractInvoiceIdFromPayload(payload) {
  const candidates = [
    payload?.data?.invoice?.invoiceid,
    payload?.data?.invoice?.id,
    payload?.data?.invoice?.invoiceId,
    payload?.data?.invoice?.invoice_id,
    payload?.data?.payment?.invoiceid,
    payload?.data?.payment?.invoice_id,
    payload?.payload?.invoice?.id,
    payload?.payload?.invoice?.invoiceid,
    payload?.payload?.invoiceid,
    payload?.invoice?.id,
    payload?.invoice?.invoiceid,
    payload?.invoiceid,
    payload?.invoice_id,
    payload?.object_id,
    payload?.resource_id,
    payload?.id,
  ];

  for (const value of candidates) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' && value.trim() !== '') {
      return value.trim();
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value);
    }
  }

  return null;
}

exports.handleFreshBooksInvoiceWebhook = onRequest(
  { secrets: [FRESHBOOKS_ACCOUNT_ID] },
  async (req, res) => {
    try {
      if (req.method === 'GET') {
        const challenge = req.query?.challenge || req.query?.hub_challenge || req.query?.verify;
        if (challenge) {
          res.status(200).send(String(challenge));
        } else {
          res.status(200).send('OK');
        }
        return;
      }

      if (req.method === 'OPTIONS') {
        res.set('Access-Control-Allow-Origin', '*');
        res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
        res.set('Access-Control-Allow-Headers', 'Content-Type');
        res.status(204).send('');
        return;
      }

      if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
      }

      const eventPayload = req.body || {};
      const invoiceId = extractInvoiceIdFromPayload(eventPayload);
      if (!invoiceId) {
        console.warn('⚠️ FreshBooks webhook received without an identifiable invoice ID:', eventPayload);
        res.status(200).json({ handled: false, reason: 'missing-invoice-id' });
        return;
      }

      let token;
      try {
        token = await getFreshbooksToken();
      } catch (err) {
        console.error('❌ Failed to load FreshBooks token for webhook sync:', err?.stack || err);
        res.status(500).json({ error: 'failed-to-load-token' });
        return;
      }

      const freshbooksAccountId = FRESHBOOKS_ACCOUNT_ID.value();

      let invoiceDetails = null;
      let paymentStatus = 'sent';
      try {
        invoiceDetails = await getFreshBooksInvoiceDetails(invoiceId, token, freshbooksAccountId);
        paymentStatus = derivePaymentStatusFromInvoice(invoiceDetails);
      } catch (err) {
        console.error('❌ Failed to fetch FreshBooks invoice details during webhook sync:', err?.stack || err);
        res.status(200).json({ handled: false, reason: 'failed-to-fetch-invoice', invoiceId });
        return;
      }

      const ordersSnap = await db
        .collection('orders')
        .where('invoice.invoiceId', '==', invoiceId)
        .get();

      if (ordersSnap.empty) {
        console.info(`ℹ️ FreshBooks webhook for invoice ${invoiceId} but no matching orders found.`);
        res.status(200).json({ handled: true, invoiceId, updatedOrders: 0, paymentStatus });
        return;
      }

      const updates = [];
      ordersSnap.forEach((docSnap) => {
        const orderData = docSnap.data() || {};
        if (orderData?.invoice?.type && orderData.invoice.type !== 'consolidated') {
          return;
        }

        const updatePayload = {
          invoiceLastSyncedAt: FieldValue.serverTimestamp(),
          invoiceStatusRaw: invoiceDetails?.status || invoiceDetails?.invoice_status || null,
        };

        if (paymentStatus) {
          updatePayload.paymentStatus = paymentStatus;
        }

        updates.push(
          docSnap.ref
            .update(updatePayload)
            .catch((err) => {
              console.error(`❌ Failed to update order ${docSnap.id} from FreshBooks webhook:`, err?.stack || err);
            })
        );
      });

      await Promise.all(updates);

      res.status(200).json({
        handled: true,
        invoiceId,
        paymentStatus,
        updatedOrders: updates.length,
      });
    } catch (err) {
      console.error('❌ Unexpected error handling FreshBooks webhook:', err?.stack || err);
      res.status(500).json({ error: 'internal-error' });
    }
  }
);

exports.refreshOrderPaymentStatus = onCall(
  { secrets: [FRESHBOOKS_ACCOUNT_ID] },
  async (request) => {
    const payload = request?.data || {};
    let orderIds = [];
    if (Array.isArray(payload.orderIds) && payload.orderIds.length) {
      orderIds = payload.orderIds;
    } else if (payload.orderId) {
      orderIds = [payload.orderId];
    }
    console.log("Starting..")
    orderIds = orderIds
      .filter((id) => typeof id === 'string' && id.trim())
      .map((id) => id.trim());

    let scannedOrdersCount = 0;
    if (!orderIds.length) {
      console.log('⚠️ No orderIds provided; scanning for unpaid orders.');
      const snapshot = await db.collection('orders').get();
      scannedOrdersCount = snapshot.size;
      orderIds = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() || {};
        const statusKey = normalizeKey(data?.paymentStatus);
        if (statusKey !== 'paid') {
          orderIds.push(docSnap.id);
        }
      });
      if (!orderIds.length) {
        console.log('ℹ️ No unpaid orders found during refresh.');
        return { results: [], processedOrders: 0, scannedOrders: scannedOrdersCount };
      }
      console.log(
        `ℹ️ Identified ${orderIds.length} unpaid order(s) out of ${scannedOrdersCount} total for refresh.`
      );
    }

    let freshbooksToken = null;
    const freshbooksAccountId = FRESHBOOKS_ACCOUNT_ID.value();
    const ensureFreshbooksToken = async () => {
      if (freshbooksToken) return freshbooksToken;
      try {
        freshbooksToken = await getFreshbooksToken();
        return freshbooksToken;
      } catch (err) {
        throw new HttpsError('internal', 'Failed to load FreshBooks token.');
      }
    };
    const results = [];
    let processedCount = 0;
    let skippedPaidCount = 0;

    for (const orderId of orderIds) {
      try {
        const docRef = db.collection('orders').doc(orderId);
        const snap = await docRef.get();
        if (!snap.exists) {
          results.push({ orderId, error: 'not-found' });
          continue;
        }

        const orderData = snap.data();
        const termsKey = normalizeKey(orderData?.paymentTerms || orderData?.paymentType);
        const statusKey = normalizeKey(orderData?.paymentStatus || '');
        const invoiceId =
          orderData?.invoice?.invoiceId ||
          orderData?.invoice?.id ||
          orderData?.invoiceId ||
          null;

        if (statusKey === 'paid') {
          skippedPaidCount += 1;
          continue;
        }

        console.log(
          `🔍 FreshBooks sync: order ${orderId} (terms=${termsKey || 'n/a'}, invoice=${invoiceId || 'none'}, currentStatus=${orderData?.paymentStatus || 'unknown'})`
        );

        let nextStatus = orderData?.paymentStatus || null;
        let invoiceDetails = null;

        let shouldSyncWithFreshBooks = Boolean(invoiceId);

        if (termsKey === 'stripe') {
          nextStatus = 'paid';
          shouldSyncWithFreshBooks = false;
        } else if (!invoiceId) {
          nextStatus = 'unsent';
          shouldSyncWithFreshBooks = false;
        }

        if (shouldSyncWithFreshBooks) {
          try {
            const token = await ensureFreshbooksToken();
            invoiceDetails = await getFreshBooksInvoiceDetails(
              invoiceId,
              token,
              freshbooksAccountId
            );
            nextStatus = derivePaymentStatusFromInvoice(invoiceDetails);
            const statusIdForLog = parseFreshbooksStatusId(invoiceDetails);
            const remoteStatus =
              (statusIdForLog !== null && FRESHBOOKS_STATUS_ID_TO_KEY[statusIdForLog]) ||
              normalizeKey(
                invoiceDetails?.status || invoiceDetails?.invoice_status || invoiceDetails?.state
              );
            const balance =
              invoiceDetails?.balance?.amount ??
              invoiceDetails?.outstanding_balance ??
              invoiceDetails?.amount_outstanding ??
              invoiceDetails?.balance_due ??
              null;
            console.log(
              `📄 FreshBooks invoice ${invoiceId} -> remoteStatus=${remoteStatus || 'unknown'}${statusIdForLog !== null ? ` (id=${statusIdForLog})` : ''
              }, balance=${balance ?? 'unknown'}, derived=${nextStatus}`
            );
          } catch (err) {
            console.warn(
              `⚠️ Failed to sync invoice status for order ${orderId}:`,
              err?.message || err
            );
            nextStatus = 'unsent';
          }
        }

        if (!shouldSyncWithFreshBooks && !nextStatus) {
          const total = Number(orderData?.total);
          const amountPaid = Number(orderData?.amountPaid);
          if (Number.isFinite(total) && Number.isFinite(amountPaid) && amountPaid >= total) {
            nextStatus = 'paid';
          } else {
            nextStatus = 'unpaid';
          }
        }

        const updatePayload = {
          paymentStatus: nextStatus,
          invoiceLastSyncedAt: FieldValue.serverTimestamp(),
        };

        if (invoiceDetails) {
          updatePayload.invoiceStatusRaw = invoiceDetails?.status || invoiceDetails?.invoice_status || null;
        }

        if (invoiceId && (!orderData.invoice || orderData.invoice.invoiceId !== invoiceId)) {
          updatePayload.invoice = {
            ...(orderData.invoice || {}),
            invoiceId,
          };
        }

        await docRef.update(updatePayload);
        console.log(
          `✅ Updated order ${orderId} paymentStatus ${orderData?.paymentStatus || 'unknown'} -> ${nextStatus}`
        );
        results.push({ orderId, paymentStatus: nextStatus });
        processedCount += 1;
      } catch (err) {
        console.error(`❌ refreshOrderPaymentStatus failed for ${orderId}:`, err);
        results.push({ orderId, error: err?.message || 'unknown-error' });
        processedCount += 1;
      }
    }

    return {
      results,
      processedOrders: processedCount,
      skippedPaidOrders: skippedPaidCount,
      scannedOrders: scannedOrdersCount || orderIds.length + skippedPaidCount,
    };
  }
);

// Firestore trigger: when an order status transitions to 'completed', send a completion email once
exports.onOrderStatusChange = onDocumentWritten('orders/{orderId}', async (event) => {
  try {
    const before = event.data?.before?.data() || {};
    const after = event.data?.after?.data() || {};
    const orderId = event.params.orderId;
    const beforeStatus = String(before.status || '').toLowerCase();
    const afterStatus = String(after.status || '').toLowerCase();
    if (beforeStatus === afterStatus) return;
    if (afterStatus !== 'completed') return;
    if (after.completionEmailSent) { console.log('↪︎ completion email already sent for', orderId); return; }

    const customerId = after.customerId;
    if (!customerId) { console.warn('⚠️ No customerId on order for completion email', orderId); return; }
    const userSnap = await db.collection('users').doc(customerId).get();
    const email = userSnap.exists ? (userSnap.data().email || '') : '';
    if (!email) { console.warn('⚠️ No user email found for completion email', orderId, customerId); return; }

    await sendOrderCompletionEmail({ to: email, orderId });
    await db.collection('orders').doc(orderId).update({ completionEmailSent: true });
  } catch (err) {
    console.error('❌ onOrderStatusChange error:', err?.stack || err);
  }
});

// Firestore trigger: when an art order gets its attachments, send a "request received" email once
exports.onArtOrderCreated = onDocumentWritten('artOrders/{orderId}', async (event) => {
  try {
    const before = event.data?.before?.data() || null;
    const after = event.data?.after?.data() || null;
    if (!after) return; // deleted

    const orderId = event.params.orderId;

    const hadAttachmentsBefore =
      Array.isArray(before?.attachments) && before.attachments.length > 0;
    const hasAttachmentsNow =
      Array.isArray(after.attachments) && after.attachments.length > 0;

    // Only act when attachments transition from empty/missing to present
    if (!hasAttachmentsNow || hadAttachmentsBefore) return;
    if (after.requestEmailSent) {
      console.log('↪︎ Art request email already sent for', orderId);
      return;
    }

    const customerId = after.customerId;
    if (!customerId) {
      console.warn('⚠️ No customerId on art order for email', orderId);
      return;
    }

    const userSnap = await db.collection('users').doc(customerId).get();
    const userData = userSnap.exists ? userSnap.data() : null;
    const email = userData?.email || '';
    if (!email) {
      console.warn('⚠️ No user email found for art request', orderId, customerId);
      return;
    }

    const organizationName =
      (userData?.freshbooksClientId?.organization || '').trim();
    const personalName = [
      userData?.firstName || '',
      userData?.lastName || '',
    ]
      .filter(Boolean)
      .join(' ')
      .trim();
    const customerName = organizationName || personalName || 'Customer';

    const createdAt =
      after.createdAt && typeof after.createdAt.toDate === 'function'
        ? after.createdAt.toDate()
        : new Date();
    const submittedDate = createdAt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    let descriptionHtml = '';
    if (Array.isArray(after.attachments) && after.attachments.length) {
      const parts = after.attachments.map((att, index) => {
        const rawName = att?.name || `Artwork ${index + 1}`;
        const rawInstr = att?.instructions || '';
        const safeName = escapeHtml(rawName);
        const safeInstr = escapeHtml(rawInstr);
        return `• ${safeName}: ${safeInstr}`;
      });
      descriptionHtml = parts.join('<br/>');
    }

    const requestPortalUrl = 'https://www.sodtf.com/profile/art';

    const html = buildArtRequestReceivedEmail({
      customerName,
      requestId: orderId,
      submittedDate,
      requestDescription: descriptionHtml,
      requestPortalUrl,
    });

    await sendOrderConfirmationEmail({
      to: email,
      subject: 'We received your art request',
      html,
    });

    await db
      .collection('artOrders')
      .doc(orderId)
      .update({ requestEmailSent: true });
    console.log(
      '📧 Art request received email sent to',
      email,
      'for',
      orderId
    );
  } catch (err) {
    console.error('❌ onArtOrderCreated error:', err?.stack || err);
  }
});
