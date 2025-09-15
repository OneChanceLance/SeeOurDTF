// functions/index.js
const { onRequest } = require("firebase-functions/v2/https");
const { admin, db } = require("./firebaseAdmin");
const { USE_SERVER_SHEETS_DEFAULT } = require('./serverConfig');
const { generateSheetsServerSide } = require('./utils/sheetGeneration');
const { defineSecret } = require("firebase-functions/params");
const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");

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
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Emulator-UID");

    if (req.method === "OPTIONS") {
      return res.status(204).send("");
    }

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
      if (isEmulator) {
        // Allow emulator test requests to pass a UID without verifying a token
        userId = req.headers['x-emulator-uid'] || req.body?.emulatorUid || req.body?.customerId;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized: Missing token (emulator). Provide X-Emulator-UID or emulatorUid." });
        }
        console.warn('⚠️ Emulator auth bypass: using provided UID =', userId);
      } else {
        return res.status(401).json({ message: "Unauthorized: Missing token" });
      }
    } else {
      try {
        const decoded = await admin.auth().verifyIdToken(idToken);
        userId = decoded.uid;
        console.log("🔐 Firebase token verified for user:", userId);
      } catch (err) {
        if (isEmulator) {
          // Allow bypass when running emulator if a fallback UID is present
          userId = req.headers['x-emulator-uid'] || req.body?.emulatorUid || req.body?.customerId;
          if (!userId) {
            console.error('❌ Token verification failed:', err?.message || err);
            return res.status(403).json({ message: "Unauthorized: Invalid token" });
          }
          console.warn('⚠️ Emulator auth bypass after token verify fail. Using UID =', userId);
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
        const stripe = require("stripe")(STRIPE_SECRET_KEY.value());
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
        const id = Math.floor(10000000 + Math.random() * 90000000).toString();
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
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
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
        try {
          if (useServerSheets) {
            console.log('🧰 Running server-side sheet generation for order', orderId, 'pictures:', (pictures || []).length);
            const { sheets, picturesMeta } = await generateSheetsServerSide({ uid: userId, orderId, pictures });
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
          imagesWithQuantity = finalSheetUrls.map(url => ({ url, quantity: 1 }));
        } else if (Array.isArray(sheetGroups) && sheetGroups.length) {
          imagesWithQuantity = sheetGroups
            .filter(g => g && g.url)
            .map(g => ({ url: g.url, quantity: Math.max(1, Number(g.count || g.quantity) || 1) }));
        } else if (Array.isArray(images) && images.length) {
          // Group client-provided URLs by value
          const counts = new Map();
          images.forEach(u => {
            const url = (typeof u === 'string') ? u : (u && u.url);
            if (!url) return;
            counts.set(url, (counts.get(url) || 0) + 1);
          });
          imagesWithQuantity = Array.from(counts.entries()).map(([url, qty]) => ({ url, quantity: qty }));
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
                orders: admin.firestore.FieldValue.arrayUnion(orderId),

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
              // Professionally styled confirmation email template
              const confirmationHtml = `
                      <div style="font-family: 'Anek Latin', sans-serif; background-color: #f5f7fa; padding: 40px;">
                        <div style="max-width: 600px; margin: auto; background-color: white; border-radius: 10px; overflow: hidden; box-shadow: 0 5px 15px rgba(0,0,0,0.1);">
                          <div style="background-color: #1e1e2f; padding: 20px; text-align: center;">
                            <h1 style="color: #ffffff; margin: 0;">See Our Designs</h1>
                            <p style="color: #cfcfcf; margin: 5px 0 0;">Order Confirmation</p>
                          </div>
                          <div style="padding: 30px;">
                            <h2 style="color: #333;">🎉 Thank you for your order!</h2>
                            <p style="color: #555;">We're excited to get started on your custom design. Your order has been successfully received and is now being processed.</p>

                            <p style="color: #777;">If you have any questions or special requests, feel free to reply to this email or contact us at <a href="mailto:cs@seeourdesigns.com">cs@seeourdesigns.com</a>.</p>
                          </div>
                          <div style="background-color: #f0f0f0; text-align: center; padding: 15px; font-size: 12px; color: #999;">
                            &copy; ${new Date().getFullYear()} See Our Designs. All rights reserved.
                          </div>
                        </div>
                      </div>
                    `;
              await sendOrderConfirmationEmail({
                to: clientEmail,
                subject: `Your Order with See Our Designs is Confirmed!`,
                html: confirmationHtml
              });
              console.log("📧 Confirmation email sent to", clientEmail);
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

        console.log("✅ Order flow complete. Background processing done.");
      } catch (err) {
        console.error("❌ Background order processing error:", err.stack || err);
      }
    });
  }
);
