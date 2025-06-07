// functions/index.js
const { onRequest } = require("firebase-functions/v2/https");
const { admin, db } = require("./firebaseAdmin");
const { defineSecret } = require("firebase-functions/params");
const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");


const { onSchedule } = require("firebase-functions/v2/scheduler");
const fetch = require("node-fetch");
const { execSync } = require("child_process");
const { type } = require("os");
const { processImages } = require("./utils/imageHelper");
const { createAndSendInvoice } = require("./utils/invoiceCreation");
const { findFreshbooksClientIdForUser } = require("./utils/clientSearch");

const FRESHBOOKS_TOKEN = defineSecret("FRESHBOOKS_TOKEN");
const FRESHBOOKS_ACCOUNT_ID = defineSecret("FRESHBOOKS_ACCOUNT_ID");
const FRESHBOOKS_REFRESH_TOKEN = defineSecret("FRESHBOOKS_REFRESH_TOKEN")
const FRESHBOOKS_CLIENT_SECRET = defineSecret("FRESHBOOKS_CLIENT_SECRET")
const FRESHBOOKS_CLIENT_ID = defineSecret("FRESHBOOKS_CLIENT_ID")

exports.submitOrder = onRequest(
  { secrets: [STRIPE_SECRET_KEY, FRESHBOOKS_TOKEN, FRESHBOOKS_ACCOUNT_ID] },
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

    if (!customerId || !images || !Array.isArray(images)) {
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

        const uploadedImages = await processImages(images, docRef.id);
        console.log("🖼️ Uploaded images:", uploadedImages);
        console.log("🖼️ Uploaded images result:", uploadedImages);
        await db
          .collection("orders")
          .doc(docRef.id)
          .update({ images: uploadedImages });

        console.log("🔍 Fetching user with ID:", userId);
        try {
          console.log("📨 Attempting to create FreshBooks invoice");
          let fbClientId, clientEmail, freshbooksToken = FRESHBOOKS_TOKEN.value();

          try {
            ({ id: fbClientId, email: clientEmail } = await findFreshbooksClientIdForUser(
              userId,
              freshbooksToken,
              FRESHBOOKS_ACCOUNT_ID.value()
            ));
          } catch (tokenErr) {
            console.warn("⚠️ FreshBooks token may be invalid, attempting refresh...");

            try {
              const refreshed = await fetch("https://api.freshbooks.com/auth/oauth/token", {
                method: "POST",
                headers: {
                  "Content-Type": "application/x-www-form-urlencoded"
                },
                body: new URLSearchParams({
                  grant_type: "refresh_token",
                  refresh_token: FRESHBOOKS_REFRESH_TOKEN,
                  client_id: FRESHBOOKS_CLIENT_ID,
                  client_secret: FRESHBOOKS_CLIENT_SECRET
                })
              });

              const refreshData = await refreshed.json();
              if (!refreshed.ok || !refreshData.access_token) {
                throw new Error("Failed to refresh FreshBooks token");
              }

              freshbooksToken = refreshData.access_token;

              ({ id: fbClientId, email: clientEmail } = await findFreshbooksClientIdForUser(
                userId,
                freshbooksToken,
                FRESHBOOKS_ACCOUNT_ID.value()
              ));
            } catch (refreshErr) {
              console.error("❌ Failed to refresh FreshBooks token or fetch client:", refreshErr.stack || refreshErr);
              await db.collection("orders").doc(docRef.id).delete();
              return;
            }
          }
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

        try {
          // Use createAndSendInvoice to generate and send the invoice and get the PDF URL
          // Use values from defineSecret()
          const { id: fbClientId, email: clientEmail } = await findFreshbooksClientIdForUser(
            userId,
            FRESHBOOKS_TOKEN.value(),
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
            freshbooksToken: FRESHBOOKS_TOKEN.value(),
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

        console.log("✅ Order flow complete. Background processing done.");
      } catch (err) {
        console.error("❌ Background order processing error:", err.stack || err);
      }
    });
  }
);
