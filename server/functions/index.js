// functions/index.js
exports.submitOrder = require('./submitOrder').submitOrder;
exports.createAccount = require('./createAccount').createAccount;
exports.updateDoc = require('./updateDoc').updateDoc;
exports.refreshToken = require('./refreshToken').refreshToken
exports.grantAdminClaimIfEligible = require('./grantAdminClaimIfEligible').grantAdminClaimIfEligible;
exports.refreshTokenScheduled = require('./refreshToken').refreshTokenScheduled
exports.getOutstandingBalance = require("./utils/freshbooksHandler").getOutstandingBalance;
exports.convertPngDpi = require('./convertPngDpi').convertPngDpi;

const functions = require("firebase-functions");
const { createAndSendInvoice } = require("./utils/invoiceCreation");

const { onCall } = require("firebase-functions/v2/https");



const { sendOrderConfirmationEmail, sendOrderCompletionEmail } = require('./sendEmail');
const { onDocumentWritten } = require('firebase-functions/v2/firestore');

const { onRequest } = require("firebase-functions/v2/https");
const { admin, db } = require('./firebaseAdmin');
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

const { getConsolidatedInvoicePdfUrl } = require('./utils/invoiceCreation');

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
  async (data, context) => {
    let freshbooksToken;
    try {
      const tokenDoc = await db.collection("tokens").doc("freshbooks").get();
      const tokenData = tokenDoc.data();

      if (!tokenDoc.exists || !tokenData?.access_token) {
        console.warn("⚠️ No valid FreshBooks token found. Attempting refresh...");
        const { refreshToken } = require("./refreshToken");
        await refreshToken.run();
        const refreshedDoc = await db.collection("tokens").doc("freshbooks").get();
        const refreshedData = refreshedDoc.data();
        if (!refreshedDoc.exists || !refreshedData?.access_token) {
          throw new Error("Token refresh failed, still no valid token.");
        }
        freshbooksToken = refreshedData.access_token;
      } else {
        freshbooksToken = tokenData.access_token;
      }
    } catch (err) {
      console.error("❌ Failed to load FreshBooks token:", err.stack || err);
      return;
    }

    const freshbooksAccountId = FRESHBOOKS_ACCOUNT_ID.value();

    // Create and send the invoice, then fetch the PDF
    const invoiceResult = await createAndSendInvoice({
      ...data.data,
      freshbooksToken,
      freshbooksAccountId
    });
    // Extract the invoice ID from the result
    const invoiceId = invoiceResult.id || invoiceResult.invoiceId;
    // Generate and upload the PDF for the consolidated invoice
    const pdfUrl = await getConsolidatedInvoicePdfUrl(
      invoiceId,
      context.auth?.uid,
      freshbooksToken,
      freshbooksAccountId
    );
    // Return both the invoice ID and thdo e PDF URL
    return { invoiceId, pdfUrl };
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
