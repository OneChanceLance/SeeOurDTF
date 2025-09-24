// functions/index.js
const { onRequest } = require("firebase-functions/v2/https");
const { admin, db, FieldValue } = require("./firebaseAdmin");
const { USE_SERVER_SHEETS_DEFAULT } = require('./serverConfig');
const { generateSheetsServerSide } = require('./utils/sheetGeneration');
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
    console.warn('⚠️ Using fallback Stripe test secret key:', err?.message || err);
  }
  return STRIPE_TEST_SECRET;
};

const TestMode = false; // Set this to true to disable invoice creation
const IN_EMULATOR = !!(process.env.FUNCTIONS_EMULATOR || process.env.FIREBASE_AUTH_EMULATOR_HOST);

const { onSchedule } = require("firebase-functions/v2/scheduler");
const fetch = require("node-fetch");
const { execSync } = require("child_process");
const { type } = require("os");
const { processImages } = require("./utils/imageHelper");
const { createAndSendInvoice, createTemporaryInvoice, getFreshBooksInvoicePdfUrl, deleteFreshBooksInvoice } = require("./utils/invoiceCreation");
const { sendOrderConfirmationEmail } = require('./sendEmail');
const { findFreshbooksClientIdForUser } = require("./utils/clientSearch");


const FRESHBOOKS_ACCOUNT_ID = defineSecret("FRESHBOOKS_ACCOUNT_ID");

// ————————————————————————————————————————————————————————————————
// Chewy‑style order email with "Items Shipped" section
function buildChewyStyleConfirmation({
  brand = 'See Our Designs',
  logoText = 'See Our Designs',
  orderId,
  total,
  subtotal,
  amountPaid,
  paymentTerms,
  items = [], // [{name, file, widthIn, heightIn, quantity, price}]
  trackUrl
} = {}) {
  const money = (n) => (typeof n === 'number' ? `$${n.toFixed(2)}` : (n ? `$${Number(n).toFixed(2)}` : '—'));
  const rowsHtml = items.map(it => {
    const hasImg = it.file && (it.file.startsWith('http://') || it.file.startsWith('https://'));
    const dims = (it.widthIn && it.heightIn) ? `${Number(it.widthIn).toFixed(2)}in × ${Number(it.heightIn).toFixed(2)}in` : '—';
    const qty = (it.quantity != null) ? String(it.quantity) : '1';
    const price = (it.price != null) ? money(it.price) : '—';
    return `
      <tr>
        <td style="padding:16px 0;border-bottom:1px solid #eef1f6;">
          <div style="display:flex;gap:12px;align-items:center;">
            ${hasImg ? `<img src="${it.file}" width="64" height="64" style="display:block;border-radius:8px;border:1px solid #e5e9f2;object-fit:cover;" alt="item"/>` : `<div style=\"width:64px;height:64px;border-radius:8px;border:1px solid #e5e9f2;background:#fafbff;display:flex;align-items:center;justify-content:center;font-size:12px;color:#9aa3b2;\">No Image</div>`}
            <div>
              <div style="font-size:14px;color:#111827;font-weight:600;line-height:1.35;">${it.name || 'Artwork'}</div>
              <div style="font-size:12px;color:#6b7280;margin-top:2px;">${dims}</div>
            </div>
          </div>
        </td>
        <td style="padding:16px 0;border-bottom:1px solid #eef1f6;text-align:center;font-size:13px;color:#111827;">${qty}</td>
        <td style="padding:16px 0;border-bottom:1px solid #eef1f6;text-align:right;font-size:13px;color:#111827;font-weight:600;">${price}</td>
      </tr>`;
  }).join('');

  return `
  <div style="background:#f6f8fc;padding:28px 16px;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1e293b;">
    <div style="max-width:720px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 10px 28px rgba(2,6,23,.06)">
      <div style="padding:28px 20px 12px 20px;text-align:center;">
        <div style="font-weight:800;font-size:22px;letter-spacing:.2px;">${logoText}</div>
        <h1 style="margin:10px 0 0 0;font-size:24px;line-height:1.2;color:#0f172a;">Your order is on its way.</h1>
      </div>
      <div style="text-align:center;padding:8px 20px 20px 20px;">
        <a href="${trackUrl || `https://seeourdesigns.com/orders/${encodeURIComponent(orderId || '')}`}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#2563eb;color:#fff;text-decoration:none;font-weight:700;font-size:14px;">TRACK YOUR ORDER</a>
        <div style="margin-top:10px;font-size:12px;color:#64748b;">Please allow time for status to update.</div>
      </div>

      <div style="display:flex;gap:12px;padding:16px 20px 0 20px;">
        <div style="flex:1;border:1px solid #e5e9f2;border-radius:10px;padding:12px;">
          <div style="font-size:12px;color:#64748b;font-weight:700;">SUMMARY</div>
          <div style="margin-top:8px;font-size:13px;color:#0f172a;display:grid;grid-template-columns:110px 1fr;row-gap:6px;">
            <div style="color:#64748b;">Order #:</div><div>${orderId || '—'}</div>
            <div style="color:#64748b;">Terms:</div><div>${paymentTerms || 'Paid'}</div>
            <div style="color:#64748b;">Subtotal:</div><div>${money(subtotal)}</div>
            <div style="color:#64748b;">Amount Paid:</div><div>${money(amountPaid)}</div>
            <div style="color:#64748b;">Order Total:</div><div style="font-weight:700;">${money(total)}</div>
          </div>
        </div>
      </div>

      <div style="padding:16px 20px 6px 20px;font-size:12px;color:#64748b;font-weight:700;">ITEMS SHIPPED</div>
      <div style="padding:0 20px 16px 20px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
          <thead>
            <tr>
              <th style="text-align:left;font-size:12px;color:#64748b;padding:8px 0;font-weight:700;">ITEM</th>
              <th style="text-align:center;font-size:12px;color:#64748b;padding:8px 0;font-weight:700;width:80px;">QTY</th>
              <th style="text-align:right;font-size:12px;color:#64748b;padding:8px 0;font-weight:700;width:120px;">PRICE</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>

      <div style="padding:4px 20px 22px 20px;text-align:center;font-size:12px;color:#94a3b8;border-top:1px solid #eef1f6;">© ${new Date().getFullYear()} ${brand}. All rights reserved.</div>
    </div>
  </div>`;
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

  const ctaSecondary = `<a href="https://seeourdesigns.com/orders/${encodeURIComponent(safe(orderId))}" style="display:inline-block;padding:14px 18px;text-decoration:none;font-weight:600;font-size:14px;border-radius:10px;border:1px solid #d0d4dd;color:#1e1e2f;">View Order Status</a>`;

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
      generateSheetsOnServer = undefined,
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

        // Determine server-side pipeline usage
        const useServerSheets = (typeof generateSheetsOnServer === 'boolean') ? generateSheetsOnServer : USE_SERVER_SHEETS_DEFAULT;

        let finalSheetUrls = [];
        let picturesForOrder = [];
        let serverSheetGroups = [];
        try {
          if (useServerSheets) {
            console.log('🧰 Running server-side sheet generation for order', orderId, 'pictures:', (pictures || []).length);
            const { sheets, sheetGroups: generatedGroups = [], picturesMeta } = await generateSheetsServerSide({ uid: userId, orderId, pictures });
            serverSheetGroups = Array.isArray(generatedGroups) ? generatedGroups : [];
            finalSheetUrls = sheets.map(s => s.url);
            console.log('📄 Server-side sheets generated:', finalSheetUrls.length);

            // Build signed URLs for original pictures and attach to order
            try {
              const bucket = admin.storage().bucket();
              picturesForOrder = await Promise.all((picturesMeta || []).map(async (m) => {
                const [url] = await bucket.file(m.path).getSignedUrl({ action: 'read', expires: '03-01-2035' });
                return {
                  file: url,
                  name: m.name,
                  widthIn: m.widthIn,
                  heightIn: m.heightIn,
                  quantity: m.quantity,
                };
              }));
            } catch (picUrlErr) {
              console.warn('⚠️ Failed to create signed URLs for pictures (non-blocking):', picUrlErr?.message || picUrlErr);
              picturesForOrder = [];
            }
          } else {
            // Client provided images; accept either grouped form or flat URLs
            if (Array.isArray(sheetGroups) && sheetGroups.length) {
              finalSheetUrls = sheetGroups.map(g => g.url).filter(Boolean);
            } else if (Array.isArray(images)) {
              finalSheetUrls = images.map(u => (typeof u === 'string' ? u : (u && u.url))).filter(Boolean);
            } else {
              finalSheetUrls = [];
            }

            // If client already uploaded pictures to Firebase, persist them on the order
            try {
              const safePics = Array.isArray(pictures) ? pictures : [];
              picturesForOrder = safePics
                .map(p => ({
                  file: p?.file,
                  name: p?.name,
                  widthIn: Number(p?.widthIn) || 0,
                  heightIn: Number(p?.heightIn) || 0,
                  quantity: Math.max(1, Number(p?.quantity) || 1),
                }))
                .filter(p => typeof p.file === 'string' && (p.file.startsWith('gs://') || p.file.includes('firebasestorage.googleapis.com') || p.file.includes('storage.googleapis.com')));
            } catch (_) { picturesForOrder = []; }
          }
        } catch (genErr) {
          console.error('❌ Server sheet generation failed; leaving images as provided:', genErr.stack || genErr);
          finalSheetUrls = Array.isArray(images) ? images : [];
        }

        // Build images with quantity objects
        let imagesWithQuantity;
        if (useServerSheets) {
          if (Array.isArray(serverSheetGroups) && serverSheetGroups.length) {
            imagesWithQuantity = serverSheetGroups
              .map(g => ({
                url: g?.url,
                quantity: Math.max(1, Number((g && (g.quantity ?? g.count)) || 1)),
              }))
              .filter(it => typeof it.url === 'string' && it.url);
          }
          if (!Array.isArray(imagesWithQuantity) || !imagesWithQuantity.length) {
            imagesWithQuantity = finalSheetUrls.map(url => ({ url, quantity: 1 }));
          }
        } else if (Array.isArray(sheetGroups) && sheetGroups.length) {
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
        if (Array.isArray(serverSheetGroups) && serverSheetGroups.length) {
          const grouped = serverSheetGroups
            .map(g => ({
              url: g?.url,
              quantity: Math.max(1, Number((g && (g.quantity ?? g.count)) || 1)),
            }))
            .filter(it => typeof it.url === 'string' && it.url);
          if (grouped.length) updatePayload.sheetGroups = grouped;
        } else if (!useServerSheets && Array.isArray(imagesWithQuantity) && imagesWithQuantity.length) {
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
              throw new Error(`Invalid FreshBooks customer ID for user ${userId}: ${customerId}`);
            }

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
            const invoiceUrl = await createAndSendInvoice({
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
              .update({ invoice: invoiceUrl });
            console.log("📎 Invoice URL attached to Firestore order");
            try {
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
                trackUrl: `https://sodtf.com/profile/orders/${encodeURIComponent(orderId)}`
              });
              const userDoc = await db.collection('users').doc(userId).get();
              const fallbackEmail = userDoc.exists ? (userDoc.data().email || '') : '';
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
                  const invoiceUrl = await createAndSendInvoice({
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
                  await db.collection("orders").doc(orderId).update({ invoice: invoiceUrl });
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
            const email = userDoc.exists ? (userDoc.data().email || '') : '';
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
                trackUrl: `https://sodtf.com/profile/orders/${encodeURIComponent(orderId)}`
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
