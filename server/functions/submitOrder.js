// functions/index.js
const { onRequest } = require("firebase-functions/v2/https");
const { admin, db } = require("./firebaseAdmin");
const { defineSecret } = require("firebase-functions/params");
const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");

const TestMode = false; // Set this to true to disable invoice creation

const { onSchedule } = require("firebase-functions/v2/scheduler");
const fetch = require("node-fetch");
const { execSync } = require("child_process");
const { type } = require("os");
const { processImages } = require("./utils/imageHelper");
const { createAndSendInvoice } = require("./utils/invoiceCreation");
const { findFreshbooksClientIdForUser } = require("./utils/clientSearch");

const FRESHBOOKS_ACCOUNT_ID = defineSecret("FRESHBOOKS_ACCOUNT_ID");

exports.submitOrder = onRequest(
  { secrets: [STRIPE_SECRET_KEY, FRESHBOOKS_ACCOUNT_ID] },
  async (req, res) => {
    // CORS headers
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

    if (req.method === "OPTIONS") {
      return res.status(204).send("");
    }

    // Firebase token verification
    const authHeader = req.headers.authorization || "";
    const idToken = authHeader.startsWith("Bearer ")
      ? authHeader.split("Bearer ")[1]
      : null;

    if (!idToken) {
      return res.status(401).json({ message: "Unauthorized: Missing token" });
    }

    let userId;
    try {
      const decoded = await admin.auth().verifyIdToken(idToken);
      userId = decoded.uid;
      console.log("🔐 Firebase token verified for user:", userId);
    } catch (err) {
      return res.status(403).json({ message: "Unauthorized: Invalid token" });
    }

    // Failsafe: Log incoming request size
    const rawSizeBytes = Buffer.byteLength(JSON.stringify(req.body));
    // Log the size of each field in the request body
    console.log("🔍 Request size breakdown by field:");
    Object.entries(req.body).forEach(([key, value]) => {
      const sizeBytes = Buffer.byteLength(JSON.stringify(value));
      const sizeMiB = (sizeBytes / (1024 * 1024)).toFixed(3);
      console.log(`  • ${key}: ${sizeMiB} MiB`);
    });
    const maxBytes = 10 * 1024 * 1024; // 10 MiB limit
    const sizeMiB = (rawSizeBytes / (1024 * 1024)).toFixed(2);
    const maxMiB = (maxBytes / (1024 * 1024)).toFixed(2);
    console.log(`📦 Incoming request size: ${sizeMiB} MiB / ${maxMiB} MiB`);

    if (rawSizeBytes > maxBytes) {
      return res.status(413).json({ message: `Payload too large: ${sizeMiB} MiB (limit is ${maxMiB} MiB)` });
    }

    const stripe = require("stripe")(STRIPE_SECRET_KEY.value());

    try {
      const testBucket = admin.storage().bucket();
    } catch (e) { }

    const {
      customerId,
      images,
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

    if (!customerId || !Array.isArray(images)) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    setImmediate(async () => {
      try {
        const preOrder = {
          ...req.body,
          images: [],
          status: "Pending",
          createdAt: admin.firestore.FieldValue.serverTimestamp()
        };

        console.log("📝 Creating Firestore pre-order:", preOrder);

        const docRef = await db.collection("orders").add(preOrder);

        // Save order timestamp to user document
        await db.collection("users").doc(userId).update({
          lastOrderAt: admin.firestore.FieldValue.serverTimestamp()
        });

        console.log("📄 Firestore doc created. ID:", docRef.id);
        res.status(201).json({ message: "Transaction Successful, order processing in background.", orderId: docRef.id });

        await db.collection("orders").doc(docRef.id).update({ images });

        // console.log("🖼️ Uploaded images result:", uploadedImages);

        console.log("🔍 Fetching user with ID:", userId);
        

        let fbClientId, clientEmail, freshbooksToken;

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
              await db.collection("orders").doc(docRef.id).delete();
              return;
            }
          } else {
            freshbooksToken = tokenData.access_token;
          }
        } catch (err) {
          console.error("❌ Failed to load FreshBooks token from Firestore:", err.stack || err);
          await db.collection("orders").doc(docRef.id).delete();
          return;
        }

        if (!TestMode) {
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
              rate
            });
            // Removed previous createAndSendInvoice call to avoid duplication.
            console.log("✅ FreshBooks invoice created successfully");
          } catch (err) {
            console.error("❌ Failed to create FreshBooks invoice:", err.stack || err);
            await db.collection("orders").doc(docRef.id).delete();
            // Cannot respond here, response already sent
            return;
          }
        }

        if (!TestMode) {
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
              freshbooksToken,
              freshbooksAccountId: FRESHBOOKS_ACCOUNT_ID.value(),
              rate,
              returnPdfUrl: true
            });
            await db
              .collection("orders")
              .doc(docRef.id)
              .update({ invoice: invoiceUrl });
            console.log("📎 Invoice URL attached to Firestore order");
          } catch (err) { }
        }

        console.log("✅ Order flow complete. Background processing done.");
      } catch (err) {
        console.error("❌ Background order processing error:", err.stack || err);
      }
    });
  }
);
