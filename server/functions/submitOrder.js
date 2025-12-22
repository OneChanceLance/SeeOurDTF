// functions/index.js
const { onRequest } = require("firebase-functions/v2/https");
const { admin, db, FieldValue } = require("./firebaseAdmin");
const { defineSecret } = require("firebase-functions/params");
const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");

const envBool = (value, fallback = false) => {
  if (value === undefined) return fallback;
  const normalized = String(value).toLowerCase();
  if (["true", "1", "yes", "on"].includes(normalized)) return true;
  if (["false", "0", "no", "off"].includes(normalized)) return false;
  return fallback;
};

const STRIPE_TEST_SECRET = process.env.STRIPE_TEST_SECRET;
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
    console.warn('⚠️ Using fallback Stripe test secret key:', err?.message || err);
  }
  return STRIPE_TEST_SECRET;
};

const TestMode = false; // Set this to true to disable invoice creation
const IN_EMULATOR = false;

const { onSchedule } = require("firebase-functions/v2/scheduler");
const fetch = require("node-fetch");
const { execSync } = require("child_process");
const { type } = require("os");
const { createAndSendInvoice, createTemporaryInvoice, getFreshBooksInvoicePdfUrl, deleteFreshBooksInvoice } = require("./utils/invoiceCreation");
const { sendOrderConfirmationEmail } = require('./sendEmail');
const { findFreshbooksClientIdForUser } = require("./utils/clientSearch");


const FRESHBOOKS_ACCOUNT_ID = defineSecret("FRESHBOOKS_ACCOUNT_ID");

// ————————————————————————————————————————————————————————————————
// Order placed email – aligned with Checkout preview
function buildChewyStyleConfirmation({
  brand = 'See Our Designs',
  logoText = 'See Our Designs',
  orderId,
  total,
  subtotal,
  amountPaid,
  paymentTerms,
  items = [], // [{name, file, widthIn, heightIn, quantity, price}]
  trackUrl,
  userData,
} = {}) {
  const organizationName = (userData?.freshbooksClientId?.organization || '').trim();
  const personalName = [
    userData?.firstName || '',
    userData?.lastName || '',
  ].filter(Boolean).join(' ').trim();
  const customerName = organizationName || personalName || 'Customer';

  const orderDate = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const fullOrderId = orderId || '';
  const displayOrderNumber = fullOrderId ? String(fullOrderId).slice(0, 8) : '—';
  const orderUrl = trackUrl ||
    (fullOrderId
      ? `https://www.sodtf.com/profile/orders/${encodeURIComponent(fullOrderId)}`
      : 'https://sodtf.com/profile/orders');

  const numericSubtotal = typeof subtotal === 'number' ? subtotal : 0;
  const numericTotal = typeof total === 'number' ? total : numericSubtotal;
  const processing = Math.max(0, numericTotal - numericSubtotal);

  const formatMoney = (n) => `$${(Number(n) || 0).toFixed(2)}`;

  const subtotalValue = formatMoney(numericSubtotal);
  const processingValue = formatMoney(processing);
  const totalValue = formatMoney(numericTotal);

  const rowsHtml = items.map((it, index) => {
    const name = it.name || `Artwork ${index + 1}`;
    const widthIn = Number(it.widthIn) || 0;
    const heightIn = Number(it.heightIn) || 0;
    const quantity = Math.max(1, Number(it.quantity) || 1);
    const variant = (widthIn && heightIn)
      ? `${widthIn.toFixed(2)}" × ${heightIn.toFixed(2)}"`
      : '';
    const sideDescription = 'DTF transfer';
    const lineAmount = typeof it.price === 'number' ? it.price : 0;
    const lineTotal = formatMoney(lineAmount);

    return `
                        <tr>
                          <td style="padding:10px 12px; font-size:13px; color:#111827; border-bottom:1px solid #f3f4f6;">
                            <div style="font-weight:500;">${name}</div>
                            <div style="font-size:12px; color:#6b7280; margin-top:2px;">
                              ${variant || ''}${variant ? ' · ' : ''}${sideDescription}
                            </div>
                          </td>
                          <td align="center" style="padding:10px 8px; font-size:13px; color:#374151; border-bottom:1px solid #f3f4f6;">
                            ${quantity}
                          </td>
                          <td align="right" style="padding:10px 12px; font-size:13px; color:#111827; font-weight:500; border-bottom:1px solid #f3f4f6;">
                            ${lineTotal}
                          </td>
                        </tr>`;
  }).join('');

  return `
      <!DOCTYPE html>
<html lang="en" style="margin:0; padding:0;">
  <head>
    <meta charset="UTF-8" />
    <title>Order Placed – See Our Designs</title>
  </head>
  <body style="margin:0; padding:0; background:#f1f2f6;">
    <!-- Full-width background wrapper -->
    <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background:#f1f2f6; padding:32px 12px;">
      <tr>
        <td align="center">
          <!-- Main container -->
          <table width="640" border="0" cellspacing="0" cellpadding="0" style="max-width:640px; width:100%; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
            
            <!-- Top logo / header -->
            <tr>
              <td style="padding:0 0 20px 0;" align="center">
                <img src="https://www.sodtf.com/static/media/sodtf%20logo%20dark%20stacked.31c245b9a577db207ca1.png" alt="See Our Designs" style="max-width:150px; height:auto; display:block;" />
              </td>
            </tr>

            <!-- Card -->
            <tr>
              <td>
                <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background:#ffffff; border-radius:14px; border:1px solid #d8dbe2; box-shadow:0 8px 20px rgba(15,23,42,0.08); overflow:hidden;">
                  
                  <!-- Status strip -->
                  <tr>
                    <td style="background: linear-gradient(90deg, rgb(148,201,64), rgb(121,165,52)); padding:10px 20px; color:#e5e7eb; font-size:11px; letter-spacing:0.12em; text-transform:uppercase;">
                      <span style="opacity:0.8;">Order Status</span>
                      <span style="float:right; background:rgb(90, 104, 114); padding:3px 10px; border-radius:999px; font-weight:500; font-size:11px;">
                        Placed
                      </span>
                    </td>
                  </tr>

                  <!-- Main content -->
                  <tr>
                    <td style="padding:28px 28px 24px 28px;">
                      
                      <!-- Greeting + info -->
                      <h1 style="margin:0 0 8px 0; font-size:22px; color:rgb(90, 104, 114); font-weight:650;">
                        Thanks for your order, ${customerName}!
                      </h1>
                      <p style="margin:0 0 6px 0; font-size:13px; color:#6b7280; text-transform:uppercase; letter-spacing:0.11em;">
                        Order <span style="font-weight:600; color:rgb(90, 104, 114);">#${displayOrderNumber}</span> · Placed on ${orderDate}
                      </p>

                      <p style="margin:16px 0 20px 0; font-size:14px; line-height:1.7; color:#4b5563;">
                        We’ve received your DTF order and it’s been added to our production queue. 
                        You’ll receive another email as soon as your order is ready for in-person pickup at our store.
                      </p>

                      <!-- Order timeline -->
                      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin:20px 0 24px 0;">
                        <tr>
                          <td style="font-size:11px; color:#6b7280; text-transform:uppercase; letter-spacing:0.14em; padding-bottom:6px;">
                            Order Timeline
                          </td>
                        </tr>
                        <tr>
                          <td>
                            <!-- Progress bar (partially filled for "Placed") -->
                            <div style="width:100%; background:#e5e7eb; border-radius:999px; height:6px; overflow:hidden; margin-bottom:6px;">
                              <div style="width:33.33%; height:6px; border-radius:999px; background:linear-gradient(90deg,rgb(90, 104, 114),rgb(148, 201, 64));"></div>
                            </div>

                            <!-- Step labels -->
                            <table width="100%" border="0" cellspacing="0" cellpadding="0">
                              <tr>
                                <td width="33.33%" align="left" style="font-size:11px; color:rgb(90, 104, 114); font-weight:600;">
                                  Placed
                                </td>
                                <td width="33.33%" align="center" style="font-size:11px; color:#9ca3af; font-weight:600;">
                                  In Production
                                </td>
                                <td width="33.33%" align="right" style="font-size:11px; color:#9ca3af; font-weight:600;">
                                  Ready for Pickup
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                      </table>

                      <!-- Call to action -->
                      <table border="0" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;">
                        <tr>
                          <td>
                            <a href="${orderUrl}" 
                               style="display:inline-block; background:rgb(90, 104, 114); color:#ffffff; font-size:14px; font-weight:600; text-decoration:none; padding:10px 22px; border-radius:999px; border:1px solid rgb(90, 104, 114);">
                              View Your Order
                            </a>
                          </td>
                        </tr>
                      </table>

                      <!-- Divider -->
                      <hr style="border:none; border-top:1px solid #e5e7eb; margin:16px 0 20px 0;" />

                      <!-- Order details header -->
                      <p style="margin:0 0 10px 0; font-size:12px; color:#6b7280; letter-spacing:0.16em; text-transform:uppercase;">
                        Order Summary
                      </p>

                      <!-- Order details block -->
                      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="border-collapse:collapse; margin-bottom:12px;">
                        <tr>
                          <td style="font-size:13px; color:#374151; padding:4px 0; width:40%;">Order number</td>
                          <td style="font-size:13px; color:#111827; padding:4px 0; text-align:right; font-weight:500;">
                            #${displayOrderNumber}
                          </td>
                        </tr>
                        <tr>
                          <td style="font-size:13px; color:#374151; padding:4px 0;">Order date</td>
                          <td style="font-size:13px; color:#111827; padding:4px 0; text-align:right; font-weight:500;">
                            ${orderDate}
                          </td>
                        </tr>
                        <tr>
                          <td style="font-size:13px; color:#374151; padding:4px 0;">Customer</td>
                          <td style="font-size:13px; color:#111827; padding:4px 0; text-align:right; font-weight:500;">
                            ${customerName}
                          </td>
                        </tr>
                      </table>

                      <!-- Items table -->
                      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="border-collapse:collapse; margin:12px 0 18px 0; border:1px solid #e5e7eb; border-radius:10px; overflow:hidden;">
                        <tr style="background:#f9fafb;">
                          <th align="left" style="padding:10px 12px; font-size:12px; color:#6b7280; text-transform:uppercase; letter-spacing:0.12em; border-bottom:1px solid #e5e7eb;">
                            Item
                          </th>
                          <th align="center" style="padding:10px 8px; font-size:12px; color:#6b7280; text-transform:uppercase; letter-spacing:0.12em; border-bottom:1px solid #e5e7eb;">
                            Qty
                          </th>
                          <th align="right" style="padding:10px 12px; font-size:12px; color:#6b7280; text-transform:uppercase; letter-spacing:0.12em; border-bottom:1px solid #e5e7eb;">
                            Total
                          </th>
                        </tr>

                        ${rowsHtml}

                      </table>

                      <!-- Totals -->
                      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="border-collapse:collapse; margin-bottom:18px;">
                        <tr>
                          <td style="font-size:13px; color:#6b7280; padding:2px 0;">Subtotal</td>
                          <td style="font-size:13px; color:#111827; padding:2px 0; text-align:right;">${subtotalValue}</td>
                        </tr>
                        <tr>
                          <td style="font-size:13px; color:#6b7280; padding:2px 0;">Processing</td>
                          <td style="font-size:13px; color:#111827; padding:2px 0; text-align:right;">${processingValue}</td>
                        </tr>
                        <tr>
                          <td style="font-size:13px; color:#111827; padding:8px 0; font-weight:600; border-top:1px solid #e5e7eb;">
                            Total
                          </td>
                          <td style="font-size:16px; color:#111827; padding:8px 0; text-align:right; font-weight:700; border-top:1px solid #e5e7eb;">
                            ${totalValue}
                          </td>
                        </tr>
                      </table>
                     
                      <!-- Info box -->
                      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin:18px 0 0 0;">
                        <tr>
                          <td style="background:#f9fafb; border-radius:10px; border:1px solid #e5e7eb; padding:14px 14px 12px 14px;">
                            <p style="margin:0 0 4px 0; font-size:13px; color:#111827; font-weight:600;">
                              Need help with your order?
                            </p>
                            <p style="margin:0; font-size:13px; color:#4b5563; line-height:1.6;">
                              Just reply to this email or contact us at 
                              <a href="mailto:cs@seeourdesigns.com" style="color:#111827; font-weight:600; text-decoration:none;">
                                cs@seeourdesigns.com
                              </a>.  
                              Please include your order number so we can assist you faster.
                            </p>
                          </td>
                        </tr>
                      </table>

                    </td>
                  </tr>

                  <!-- Footer strip inside card -->
                  <tr>
                    <td style="padding:12px 20px 16px 20px; background:#f9fafb; border-top:1px solid #e5e7eb;">
                      <p style="margin:0; font-size:11px; color:#9ca3af; text-align:center; line-height:1.6;">
                        © ${new Date().getFullYear()} See Our Designs · Troy, Michigan<br/>
                      </p>
                    </td>
                  </tr>

                </table>
              </td>
            </tr>

            <!-- Global footer -->
            <tr>
              <td style="padding-top:16px;">
                <p style="margin:0; font-size:11px; color:#9ca3af; text-align:center; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
                  You’re receiving this email because you placed an order with See Our Designs.  
                  If this wasn’t you, please contact 
                  <a href="mailto:cs@seeourdesigns.com" style="color:#6b7280; text-decoration:underline;">support</a>.
                </p>
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
  `;
}
// ————————————————————————————————————————————————————————————————
// HTML Email Builder — Professional, responsive, and on‑brand
function buildConfirmationEmail({
  brand = 'See Our Designs',
  logoText = 'See Our Designs',
  orderId,
  paymentTerms,
  total,
  subtotal,
  amountPaid,
  rate,
  quantity,
  invoiceUrl,
  sheetsCount
} = {}) {
  const nowYear = new Date().getFullYear();
  const safe = (v) => (v === undefined || v === null ? '' : String(v));
  const formatMoney = (n) => (typeof n === 'number' ? `$${n.toFixed(2)}` : (n ? `$${Number(n).toFixed(2)}` : '—'));
  const summaryRows = [
    ['Order #', safe(orderId)],
    ['Payment Terms', safe(paymentTerms) || 'Paid'],
    ['Quantity', quantity != null ? String(quantity) : '—'],
    ['Rate', rate != null ? formatMoney(rate) : '—'],
    ['Subtotal', formatMoney(subtotal)],
    ['Amount Paid', formatMoney(amountPaid)],
    ['Total', formatMoney(total)],
    ['Sheets', (sheetsCount != null ? String(sheetsCount) : '—')]
  ];
  const ctaPrimary = invoiceUrl
    ? `<a href="${invoiceUrl}" style="display:inline-block;padding:14px 18px;text-decoration:none;font-weight:600;font-size:14px;border-radius:10px;background:#6C5CE7;color:#fff;">View Invoice</a>`
    : '';

  const ctaSecondary = `<a href="https://sodtf.com/orders/${encodeURIComponent(safe(orderId))}" style="display:inline-block;padding:14px 18px;text-decoration:none;font-weight:600;font-size:14px;border-radius:10px;border:1px solid #d0d4dd;color:#1e1e2f;">View Order Status</a>`;

  return `
  <div style="background:#f5f7fb;padding:32px 16px;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1e1e2f;">
    <div style="max-width:680px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 10px 30px rgba(17, 24, 39, 0.08);">
      <!-- Header -->
      <div style="background:linear-gradient(135deg,#1f1b2e,#2a2650);padding:28px 24px;text-align:center;">
        <div style="font-size:22px;font-weight:700;color:#ffffff;letter-spacing:0.2px;">${logoText}</div>
        <div style="margin-top:8px;font-size:13px;color:#cfd3e1;">Order Confirmation</div>
      </div>

      <!-- Hero Check -->
      <div style="padding:28px 24px 8px 24px;text-align:center;">
        <h1 style="margin:0 0 6px 0;font-size:22px;line-height:1.35;color:#101222;">Thank you — we’ve received your order!</h1>
        <p style="margin:0;color:#4a5568;font-size:14px;line-height:1.6;">We’re getting everything set up. You’ll get updates as we move your order through printing and QA.</p>
      </div>

      <!-- Order Summary Card -->
      <div style="padding:8px 24px 20px 24px;">
        <div style="border:1px solid #e7eaf3;border-radius:12px;padding:16px;background:#fafbff;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
            ${summaryRows
      .map(([k, v], i) => `
              <tr>
                <td style="padding:${i ? '10px' : '0 0 10px 0'} 8px 10px 8px;font-size:13px;color:#6b7280;width:44%;">${k}</td>
                <td style="padding:${i ? '10px' : '0 0 10px 0'} 8px 10px 8px;font-size:13px;color:#111827;text-align:right;">${v || '—'}</td>
              </tr>`)
      .join('')}
          </table>
        </div>
      </div>

      <!-- CTAs -->
      <div style="padding:0 24px 8px 24px;text-align:center;">
        ${ctaPrimary}
        ${ctaPrimary ? '&nbsp;&nbsp;' : ''}
        ${ctaSecondary}
      </div>

      <!-- Help -->
      <div style="padding:12px 24px 26px 24px;">
        <div style="border:1px dashed #e1e4ee;border-radius:12px;padding:14px;background:#fcfdff;color:#4b5563;font-size:13px;line-height:1.6;">
          Questions or special notes to add? Reply to this email or contact <a href="mailto:cs@seeourdesigns.com" style="color:#6C5CE7;text-decoration:none;">cs@seeourdesigns.com</a>.
        </div>
      </div>

      <!-- Footer -->
      <div style="background:#f3f5f9;padding:18px 24px;text-align:center;color:#888e9a;font-size:12px;">
        © ${nowYear} ${brand}. All rights reserved.
      </div>
    </div>
  </div>`;
}
// ————————————————————————————————————————————————————————————————

// Avoid pulling secrets when running on the emulator
const baseOpts = { timeoutSeconds: 300, memory: '1GiB' };
const submitOrderOpts = IN_EMULATOR
  ? baseOpts
  : { ...baseOpts, secrets: [STRIPE_SECRET_KEY, FRESHBOOKS_ACCOUNT_ID] };

exports.submitOrder = onRequest(
  submitOrderOpts,
  async (req, res) => {
    // CORS headers
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Emulator-UID, X-Stripe-Test-Mode");

    if (req.method === "OPTIONS") {
      return res.status(204).send("");
    }

    const testMode = isTestModeRequest(req);
    const skipAuthForTest = testMode && allowTestModeWithoutAuth;

    // Firebase token verification
    const authHeader = req.headers.authorization || "";
    let idToken = null;
    if (authHeader.startsWith("Bearer ")) idToken = authHeader.split("Bearer ")[1];
    if (!idToken && typeof req.body?.idToken === 'string' && req.body.idToken.length > 0) {
      idToken = req.body.idToken;
    }

    const isEmulator = !!(process.env.FUNCTIONS_EMULATOR || process.env.FIREBASE_AUTH_EMULATOR_HOST);
    let userId;
    if (!idToken) {
      if (skipAuthForTest || isEmulator) {
        // Allow test/emulator requests to provide a UID explicitly
        userId = req.headers['x-emulator-uid'] || req.body?.emulatorUid || req.body?.customerId;
        if (!userId) {
          userId = testMode ? 'stripe-test-user' : null;
        }
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized: Missing token" });
        }
        console.warn('⚠️ Auth bypass active (test/emulator). Using UID =', userId);
      } else {
        return res.status(401).json({ message: "Unauthorized: Missing token" });
      }
    } else {
      try {
        const decoded = await admin.auth().verifyIdToken(idToken);
        userId = decoded.uid;
        console.log("🔐 Firebase token verified for user:", userId);
      } catch (err) {
        if (skipAuthForTest || isEmulator) {
          userId = req.headers['x-emulator-uid'] || req.body?.emulatorUid || req.body?.customerId || (testMode ? 'stripe-test-user' : null);
          if (!userId) {
            console.error('❌ Token verification failed:', err?.message || err);
            return res.status(403).json({ message: "Unauthorized: Invalid token" });
          }
          console.warn('⚠️ Auth bypass after token verification failure. Using UID =', userId);
        } else {
          console.error('❌ Token verification failed:', err?.message || err);
          return res.status(403).json({ message: "Unauthorized: Invalid token" });
        }
      }
    }

    // Failsafe: Log incoming request size (sanitized)
    let rawSizeBytes = 0;
    try {
      const clone = { ...req.body };
      if (Array.isArray(clone.pictures)) clone.pictures = `array(${clone.pictures.length})`;
      if (typeof clone.idToken === 'string') clone.idToken = `token(${clone.idToken.length})`;
      rawSizeBytes = Buffer.byteLength(JSON.stringify(clone), 'utf8');
    } catch (_) { }
    console.log("🔍 Request size breakdown (sanitized):");
    for (const [key, value] of Object.entries(req.body)) {
      if (key === 'pictures' && Array.isArray(value)) {
        const approx = value.reduce((sum, p) => sum + (typeof p?.file === 'string' ? Buffer.byteLength(p.file, 'utf8') : 0), 0);
        console.log(`  • pictures: ${value.length} items, ~${(approx / (1024 * 1024)).toFixed(3)} MiB`);
      } else {
        const sizeBytes = Buffer.byteLength(typeof value === 'string' ? value : JSON.stringify(value || {}), 'utf8');
        console.log(`  • ${key}: ${(sizeBytes / (1024 * 1024)).toFixed(3)} MiB`);
      }
    }
    const maxBytes = 10 * 1024 * 1024; // 10 MiB limit
    const sizeMiB = (rawSizeBytes / (1024 * 1024)).toFixed(2);
    const maxMiB = (maxBytes / (1024 * 1024)).toFixed(2);
    console.log(`📦 Incoming request size: ${sizeMiB} MiB / ${maxMiB} MiB`);

    if (rawSizeBytes > maxBytes) {
      return res.status(413).json({ message: `Payload too large: ${sizeMiB} MiB (limit is ${maxMiB} MiB)` });
    }

    // Defer Stripe initialization until needed to avoid secret access in emulators

    try {
      const testBucket = admin.storage().bucket();
    } catch (e) { }

    const {
      customerId,
      images,
      sheetGroups,
      chargedAmount,
      customerName,
      paymentIntentId,

      paymentTerms,
      pictures = [],
    } = req.body;
    const {
      subtotal,
      tax,
      total,
      amountPaid,
      invoiceNumber,
      rate,
      discount,
      quantity,
    } = req.body;
    const isNet30 = paymentTerms === "Net 30";

    console.log("💳 Payment terms:", paymentTerms);

    if (!paymentIntentId && !isNet30) {
      return res.status(400).json({ message: "Missing paymentIntentId" });
    }

    if (!isNet30) {
      try {
        const stripe = require("stripe")(resolveStripeSecret(testMode));
        const paymentIntent = await stripe.paymentIntents.retrieve(
          paymentIntentId
        );
        if (paymentIntent.status !== "succeeded") {
          return res.status(403).json({ message: "Payment not confirmed" });
        }
        console.log("✅ Stripe payment confirmed:", paymentIntentId);
      } catch (paymentErr) {
        return res.status(500).json({ message: "Failed to verify payment" });
      }
    }

    if (!customerId) {
      return res.status(400).json({ message: "Missing required fields" });
    }
    const generateUniqueId = async () => {
      // Fast O(1) existence checks; avoid listing whole collection
      for (let i = 0; i < 20; i++) {
        const id = Math.floor(100000000 + Math.random() * 900000000).toString();
        const ref = db.collection('orders').doc(id);
        const snap = await ref.get();
        if (!snap.exists) return id;
      }
      // Fallback to Firestore auto ID if random collisions continue
      const ref = db.collection('orders').doc();
      return ref.id;
    };

    // Build and write pre-order, then respond immediately
    const initialPaymentStatus = isNet30 ? 'unsent' : 'paid';

    const preOrder = {
      customerId,
      images: [],
      quantity,
      rate,
      subtotal,
      total,
      amountPaid,
      invoiceNumber,
      paymentTerms,
      status: "Pending",
      createdAt: FieldValue.serverTimestamp(),
      paymentStatus: initialPaymentStatus,
    };

    console.log("📝 Creating Firestore pre-order:", {
      customerId,
      quantity,
      rate,
      subtotal,
      total,
      amountPaid,
      invoiceNumber,
      paymentTerms,
      picturesCount: Array.isArray(pictures) ? pictures.length : 0,
    });

    let orderId;
    try {
      orderId = await generateUniqueId();
      await db.collection("orders").doc(orderId).set(preOrder);
      console.log("📄 Firestore doc created. ID:", orderId);
      try { res.status(201).json({ message: "Transaction Successful, order processing in background.", orderId }); } catch (_) { }
    } catch (e) {
      console.error('❌ Failed to create pre-order or respond:', e?.message || e);
      return res.status(500).json({ message: 'Failed to create order' });
    }

    setImmediate(async () => {
      try {
        // Non-blocking: update user's lastOrderAt (create doc if missing)
        try {
          await db.collection("users").doc(userId).set({
          }, { merge: true });
        } catch (e) {
          console.warn('⚠️ Failed to update user.lastOrderAt (non-blocking):', e?.message || e);
        }

        let finalSheetUrls = [];
        let picturesForOrder = [];
        try {
          if (Array.isArray(sheetGroups) && sheetGroups.length) {
            finalSheetUrls = sheetGroups.map(g => g.url).filter(Boolean);
          } else if (Array.isArray(images)) {
            finalSheetUrls = images.map(u => (typeof u === 'string' ? u : (u && u.url))).filter(Boolean);
          } else {
            finalSheetUrls = [];
          }

          // Persist client-uploaded pictures directly on the order when they already live in storage
          const safePics = Array.isArray(pictures) ? pictures : [];
          picturesForOrder = safePics
            .map((p) => {
              const rawFile =
                (typeof p?.file === 'string' && p.file) ? p.file :
                  (typeof p?.url === 'string' && p.url) ? p.url :
                    (typeof p?.src === 'string' && p.src) ? p.src : '';
              const file = rawFile ? String(rawFile).trim() : '';
              const widthIn = Number(p?.widthIn ?? p?.width) || 0;
              const heightIn = Number(p?.heightIn ?? p?.height) || 0;
              const quantity = Math.max(1, Number(p?.quantity ?? p?.count) || 1);
              let name = p?.name || p?.fileName || p?.filename || null;
              if (!name && file) {
                try {
                  const url = new URL(file);
                  name = url.pathname.split('/').pop() || null;
                } catch (_) {
                  name = null;
                }
              }
              return {
                file,
                url: file,
                name,
                widthIn,
                heightIn,
                quantity,
              };
            })
            .filter(p => typeof p.file === 'string' && p.file && (p.file.startsWith('gs://') || /^https?:\/\//i.test(p.file)));
          if (!picturesForOrder.length && Array.isArray(pictures) && pictures.length) {
            console.warn('⚠️ No persisted picture URLs after filtering; ensure client uploads to storage before submitting order.', { count: pictures.length });
          }
        } catch (genErr) {
          console.error('❌ Failed to prepare provided sheets/pictures:', genErr.stack || genErr);
          finalSheetUrls = Array.isArray(images) ? images : [];
        }

        // Build images with quantity objects
        let imagesWithQuantity;
        if (Array.isArray(sheetGroups) && sheetGroups.length) {
          imagesWithQuantity = sheetGroups
            .filter(g => g && g.url)
            .map(g => ({ url: g.url, quantity: Math.max(1, Number(g.count || g.quantity) || 1) }));
        } else if (Array.isArray(images) && images.length) {
          // Respect provided quantity/count values when available
          const aggregated = new Map();
          images.forEach((entry) => {
            const url = (typeof entry === 'string') ? entry : (entry && entry.url);
            if (!url) return;
            const providedQty = (typeof entry === 'object') ? Math.max(1, Number(entry.quantity || entry.count) || 1) : 1;
            aggregated.set(url, (aggregated.get(url) || 0) + providedQty);
          });
          imagesWithQuantity = Array.from(aggregated.entries()).map(([url, qty]) => ({ url, quantity: qty }));
        } else {
          imagesWithQuantity = [];
        }

        const updatePayload = {
          images: imagesWithQuantity,
          sheets: {
            status: (finalSheetUrls && finalSheetUrls.length) ? 'ready' : 'pending',
            urls: finalSheetUrls,
          }
        };
        if (Array.isArray(picturesForOrder) && picturesForOrder.length) {
          updatePayload.pictures = picturesForOrder;
        }
        if (Array.isArray(imagesWithQuantity) && imagesWithQuantity.length) {
          const grouped = imagesWithQuantity
            .map(g => ({ url: g?.url || g?.path || g, quantity: Math.max(1, Number(g?.quantity || g?.count || 1)) }))
            .filter(it => typeof it.url === 'string' && it.url);
          if (grouped.length) updatePayload.sheetGroups = grouped;
        }

        await db.collection("orders").doc(orderId).update(updatePayload);

        console.log("🔍 Fetching user with ID:", userId);


        let fbClientId, clientEmail, freshbooksToken;

        const EFFECTIVE_TEST_MODE = TestMode || IN_EMULATOR;
        if (!EFFECTIVE_TEST_MODE) {
          try {
            const tokenDoc = await db.collection("tokens").doc("freshbooks").get();
            const tokenData = tokenDoc.data();

            if (!tokenDoc.exists || !tokenData?.access_token) {
              console.warn("⚠️ No valid FreshBooks token found. Attempting refresh...");
              try {
                const { refreshToken } = require("./refreshToken");
                await refreshToken.run();
                const refreshedDoc = await db.collection("tokens").doc("freshbooks").get();
                const refreshedData = refreshedDoc.data();
                if (!refreshedDoc.exists || !refreshedData?.access_token) {
                  throw new Error("Token refresh failed, still no valid token.");
                }
                freshbooksToken = refreshedData.access_token;
              } catch (refreshError) {
                console.error("❌ Failed to refresh FreshBooks token:", refreshError.stack || refreshError);
                await db.collection("orders").doc(orderId).delete();
                return;
              }
            } else {
              freshbooksToken = tokenData.access_token;
            }
          } catch (err) {
            console.error("❌ Failed to load FreshBooks token from Firestore:", err.stack || err);
            await db.collection("orders").doc(orderId).delete();
            return;
          }
        } else {
          console.log('🧪 Test mode: skipping FreshBooks token lookup');
        }

        // 📦 If this is a Net 30 order, stack it and create a temporary FreshBooks invoice
        if (isNet30 && !EFFECTIVE_TEST_MODE) {
          try {
            const stackedOrderRef = db.collection("stackedOrders").doc(userId);
            const stackedOrderSnap = await stackedOrderRef.get();

            if (stackedOrderSnap.exists) {
              await stackedOrderRef.update({
                orders: FieldValue.arrayUnion(orderId),

              });
            } else {
              await stackedOrderRef.set({
                orders: [orderId],

              });
            }

            console.log(`✅ Net 30 order ${orderId} added to stackedOrders for ${userId}`);
            const userDoc = await db.collection("users").doc(userId).get();
            if (!userDoc.exists) {
              throw new Error(`User document not found for ID: ${userId}`);
            }

            const userData = userDoc.data();
            const customerId =
              userData?.freshbooksClientId?.id || userData?.freshbooksClientId;

            if (!customerId || isNaN(Number(customerId))) {
              console.warn(
                `⚠️ Net 30: invalid or missing FreshBooks customer ID for user ${userId}:`,
                customerId
              );
            } else {
              // 🧾 Create temporary FreshBooks invoice and attach PDF to Firestore order
              console.log("🧾 Creating temporary FreshBooks invoice for Net 30 order...");
              const invoiceId = await createTemporaryInvoice({
                pictures,
                customerId,
                userId,
                freshbooksToken,
                freshbooksAccountId: FRESHBOOKS_ACCOUNT_ID.value(),
                rate,
                paymentType: paymentTerms
              });

              console.log(`📄 Temporary invoice created with ID: ${invoiceId}`);

              // 📥 Get PDF URL
              const pdfUrl = await getFreshBooksInvoicePdfUrl(
                invoiceId,
                userId,
                freshbooksToken,
                FRESHBOOKS_ACCOUNT_ID.value()
              );

              console.log("📎 Attaching temporary invoice PDF to order...");
              await db.collection("orders").doc(orderId).update({ invoice: { pdfUrl } });

              // 🗑️ Delete the FreshBooks invoice
              await deleteFreshBooksInvoice(invoiceId, freshbooksToken, FRESHBOOKS_ACCOUNT_ID.value());
              console.log(`🗑️ Temporary FreshBooks invoice ${invoiceId} deleted`);
            }

          } catch (err) {
            console.error("❌ Failed Net 30 stacking or temp invoice process:", err);
          }
        } else if (isNet30 && EFFECTIVE_TEST_MODE) {
          console.log('🧪 Test mode: skipping Net 30 FreshBooks steps');
        }

        // console.log("🖼️ Uploaded images result:", uploadedImages);


        if (!EFFECTIVE_TEST_MODE && !isNet30) {
          try {
            console.log("📨 Attempting to create FreshBooks invoice");

            ({ id: fbClientId, email: clientEmail } = await findFreshbooksClientIdForUser(
              userId,
              freshbooksToken,
              FRESHBOOKS_ACCOUNT_ID.value()
            ));

            console.log("🧾 FreshBooks client found:", { fbClientId, clientEmail });
            console.log("📦 Sending invoice with:", {
              pictures,
              invoiceNumber,
              customerId: fbClientId,
              rate,

            });
            // Removed previous createAndSendInvoice call to avoid duplication.
            console.log("✅ FreshBooks invoice created successfully");
          } catch (err) {
            console.error("❌ Failed to create FreshBooks invoice:", err.stack || err);
            await db.collection("orders").doc(orderId).delete();
            // Cannot respond here, response already sent
            return;
          }
        }

        if (!EFFECTIVE_TEST_MODE && !isNet30) {
          try {
            // Use createAndSendInvoice to generate and send the invoice and get the PDF URL
            // Use values from defineSecret()
            const { id: fbClientId, email: clientEmail } = await findFreshbooksClientIdForUser(
              userId,
              freshbooksToken,
              FRESHBOOKS_ACCOUNT_ID.value()
            );
            console.log("📦 Creating FreshBooks invoice for client:", fbClientId, clientEmail);
            const invoiceResult = await createAndSendInvoice({
              pictures,
              invoiceNumber,
              paymentType: paymentTerms,
              emailRecipients: [clientEmail],
              client_email: clientEmail,
              customerId: fbClientId,
              userId,
              freshbooksToken,
              freshbooksAccountId: FRESHBOOKS_ACCOUNT_ID.value(),
              rate,
              returnPdfUrl: true
            });
            await db
              .collection("orders")
              .doc(orderId)
              .update({
                invoice: invoiceResult,
                paymentStatus: 'paid',
                invoiceStatusRaw: 'paid',
                invoiceLastSyncedAt: FieldValue.serverTimestamp(),
              });
            console.log("📎 Invoice URL attached to Firestore order");
            try {
              const userDoc = await db.collection('users').doc(userId).get();
              const userData = userDoc.exists ? userDoc.data() : null;
              const itemsForEmail = (Array.isArray(picturesForOrder) && picturesForOrder.length ? picturesForOrder : Array.isArray(pictures) ? pictures : [])
                .map(p => ({
                  name: p.name || 'Artwork',
                  file: p.file || p.url,
                  widthIn: Number(p.widthIn) || Number(p.width) || undefined,
                  heightIn: Number(p.heightIn) || Number(p.height) || undefined,
                  quantity: Math.max(1, Number(p.quantity) || 1),
                }))
                .map(p => ({ ...p, price: (p.widthIn && p.heightIn && rate) ? (p.widthIn * p.heightIn * Number(rate) * p.quantity) : undefined }));
              const confirmationHtml = buildChewyStyleConfirmation({
                orderId,
                paymentTerms,
                total,
                subtotal,
                amountPaid,
                items: itemsForEmail,
                trackUrl: `https://www.sodtf.com/profile/orders/${encodeURIComponent(orderId)}`,
                userData,
              });
              const fallbackEmail = userData ? (userData.email || '') : '';
              const toEmail = clientEmail || fallbackEmail;
              if (toEmail) {
                await sendOrderConfirmationEmail({
                  to: toEmail,
                  subject: `Your Order with See Our Designs is Confirmed!`,
                  html: confirmationHtml
                });
                await db.collection('orders').doc(orderId).update({ confirmationEmailSent: true });
                console.log("📧 Confirmation email sent to", toEmail);
              } else {
                console.warn('⚠️ No recipient email found for confirmation');
              }
            } catch (emailErr) {
              console.error("❌ Failed to send confirmation email:", emailErr.stack || emailErr);
            }
          } catch (err) {
            console.error("❌ Error while creating FreshBooks invoice:", err.stack || err);

            // Check for errno 1003 and try to refresh token once
            const maybeResponse = err.response || err;
            if (maybeResponse?.errno === 1003) {
              console.warn("🔄 FreshBooks token expired. Attempting refresh...");
              try {
                const { refreshToken } = require("./refreshToken");
                await refreshToken.run();

                // Retry the invoice creation
                const refreshedDoc = await db.collection("tokens").doc("freshbooks").get();
                const refreshedData = refreshedDoc.data();
                if (refreshedDoc.exists && refreshedData?.access_token) {
                  freshbooksToken = refreshedData.access_token;
                  console.log("✅ Token refreshed, retrying invoice creation...");
                  const invoiceResult = await createAndSendInvoice({
                    pictures,
                    invoiceNumber,
                    paymentType: paymentTerms,
                    emailRecipients: [clientEmail],
                    client_email: clientEmail,
                    customerId: fbClientId,
                    freshbooksToken,
                    freshbooksAccountId: FRESHBOOKS_ACCOUNT_ID.value(),
                    rate,
                    returnPdfUrl: true
                  });
                  await db.collection("orders").doc(orderId).update({
                    invoice: invoiceResult,
                    paymentStatus: 'paid',
                    invoiceStatusRaw: 'paid',
                    invoiceLastSyncedAt: FieldValue.serverTimestamp(),
                  });
                  console.log("📎 Invoice URL attached after retry");
                  // Send confirmation email to client

                } else {
                  throw new Error("Token refresh failed or no valid token returned.");
                }
              } catch (refreshErr) {
                console.error("❌ Token refresh and retry failed:", refreshErr.stack || refreshErr);
                await db.collection("orders").doc(orderId).delete();
              }
            } else {
              await db.collection("orders").doc(orderId).delete();
            }
          }
        }

        // Send confirmation for Net30 orders as well
        if (!EFFECTIVE_TEST_MODE && isNet30) {
          try {
            const userDoc = await db.collection('users').doc(userId).get();
            const userData = userDoc.exists ? userDoc.data() : null;
            const email = userData ? (userData.email || '') : '';
            if (email && !((await db.collection('orders').doc(orderId).get()).data() || {}).confirmationEmailSent) {
              const itemsForEmail = (Array.isArray(picturesForOrder) && picturesForOrder.length ? picturesForOrder : Array.isArray(pictures) ? pictures : [])
                .map(p => ({
                  name: p.name || 'Artwork',
                  file: p.file || p.url,
                  widthIn: Number(p.widthIn) || Number(p.width) || undefined,
                  heightIn: Number(p.heightIn) || Number(p.height) || undefined,
                  quantity: Math.max(1, Number(p.quantity) || 1),
                }))
                .map(p => ({ ...p, price: (p.widthIn && p.heightIn && rate) ? (p.widthIn * p.heightIn * Number(rate) * p.quantity) : undefined }));
              const confirmationHtml = buildChewyStyleConfirmation({
                orderId,
                paymentTerms,
                total,
                subtotal,
                amountPaid,
                items: itemsForEmail,
                trackUrl: `https://www.sodtf.com/profile/orders/${encodeURIComponent(orderId)}`,
                userData,
              });
              await sendOrderConfirmationEmail({ to: email, subject: 'Your Order with See Our Designs is Confirmed!', html: confirmationHtml });
              await db.collection('orders').doc(orderId).update({ confirmationEmailSent: true });
              console.log('📧 Net30 confirmation email sent to', email);
            }
          } catch (e) {
            console.warn('⚠️ Net30 confirmation email failed:', e?.message || e);
          }
        }

        console.log("✅ Order flow complete. Background processing done.");
      } catch (err) {
        console.error("❌ Background order processing error:", err.stack || err);
      }
    });
  }
);
