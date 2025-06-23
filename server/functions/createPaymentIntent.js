

const { onRequest } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const stripe = require("stripe");

const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");

exports.createPaymentIntent = onRequest({ secrets: [STRIPE_SECRET_KEY] }, async (req, res) => {
  try {
     res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
    const stripeInstance = stripe(STRIPE_SECRET_KEY.value());

    const { amount, currency = "usd", description, name, email } = req.body;
    const metadata = {
      customer_name: name || "Unknown",
      customer_email: email || "Not provided",
    };

    if (!amount || typeof amount !== "number") {
      return res.status(400).json({ error: "Missing or invalid amount." });
    }

    const paymentIntent = await stripeInstance.paymentIntents.create({
      amount,
      currency,
      description,
      metadata,
    });

    return res.status(200).json({ clientSecret: paymentIntent.client_secret });
  } catch (error) {
    console.error("❌ Error creating payment intent:", error);
    return res.status(500).json({ error: "Internal server error." });
  }
});