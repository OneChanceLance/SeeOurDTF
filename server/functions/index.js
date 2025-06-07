// functions/index.js
exports.submitOrder = require('./submitOrder').submitOrder;
exports.createAccount = require('./createAccount').createAccount;
exports.updateDoc = require('./updateDoc').updateDoc;
exports.grantAdminClaimIfEligible = require('./grantAdminClaimIfEligible').grantAdminClaimIfEligible;


const { onRequest } = require("firebase-functions/v2/https");
const { admin, db } = require('./firebaseAdmin');
const { defineSecret } = require("firebase-functions/params");
const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");

const { onSchedule } = require("firebase-functions/v2/scheduler");
const fetch = require("node-fetch");
const { execSync } = require("child_process");

const FRESHBOOKS_CLIENT_SECRET = defineSecret("FRESHBOOKS_CLIENT_SECRET");
const FRESHBOOKS_REFRESH_TOKEN = defineSecret("FRESHBOOKS_REFRESH_TOKEN");
exports.createPaymentIntent = onRequest({ secrets: [STRIPE_SECRET_KEY] }, async (req, res) => {
  console.log("🔁 Incoming request:", req.method);

  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }

  const authHeader = req.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.split('Bearer ')[1] : null;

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

  const stripe = require("stripe")(STRIPE_SECRET_KEY.value());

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

exports.refreshFreshBooksToken = onSchedule(
  { schedule: "every 11 hours", secrets: [FRESHBOOKS_CLIENT_SECRET, FRESHBOOKS_REFRESH_TOKEN] },
  async () => {
    const client_id = "b7d9ae4f2530780131f8dee42be482ca310923c9a56cb83171f22a8a8308c8c9";
    const client_secret = FRESHBOOKS_CLIENT_SECRET.value();
    const refresh_token = FRESHBOOKS_REFRESH_TOKEN.value();

    try {
      const response = await fetch("https://api.freshbooks.com/auth/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grant_type: "refresh_token",
          refresh_token,
          client_id,
          client_secret,
        }),
      });

      const data = await response.json();

      if (!data.access_token) {
        console.error("❌ Failed to refresh FreshBooks token:", data);
        return;
      }

      execSync(`firebase functions:secrets:set FRESHBOOKS_TOKEN --data "${data.access_token}"`, {
        stdio: "inherit",
      });

      console.log("✅ FreshBooks access token refreshed and updated in Secret Manager");
    } catch (err) {
      console.error("❌ Error refreshing FreshBooks token:", err);
    }
  }
);