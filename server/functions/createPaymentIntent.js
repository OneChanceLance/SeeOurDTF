

const { onRequest } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const stripe = require("stripe");

const envBool = (value, fallback = false) => {
  if (value === undefined) return fallback;
  const normalized = String(value).toLowerCase();
  if (["true", "1", "yes", "on"].includes(normalized)) return true;
  if (["false", "0", "no", "off"].includes(normalized)) return false;
  return fallback;
};

const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");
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
    console.warn("⚠️ Falling back to test Stripe secret key:", err?.message || err);
  }
  return STRIPE_TEST_SECRET;
};

exports.createPaymentIntent = onRequest({ secrets: [STRIPE_SECRET_KEY] }, async (req, res) => {
  try {
     res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Stripe-Test-Mode');

  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
    const testMode = isTestModeRequest(req);
    const stripeInstance = stripe(resolveStripeSecret(testMode));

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

    return res.status(200).json({
      clientSecret: paymentIntent.client_secret,
      id: paymentIntent.id,
      status: paymentIntent.status,
    });
  } catch (error) {
    console.error("❌ Error creating payment intent:", error);
    return res.status(500).json({ error: "Internal server error." });
  }
});
