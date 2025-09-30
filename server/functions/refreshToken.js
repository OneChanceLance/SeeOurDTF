const { onCall } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineSecret } = require("firebase-functions/params");
const fetch = require("node-fetch");
const { getFirestore } = require("firebase-admin/firestore");

const db = getFirestore();

const FRESHBOOKS_CLIENT_SECRET = defineSecret("FRESHBOOKS_CLIENT_SECRET");
const FRESHBOOKS_REFRESH_TOKEN = defineSecret("FRESHBOOKS_REFRESH_TOKEN");

const CLIENT_ID = "b7d9ae4f2530780131f8dee42be482ca310923c9a56cb83171f22a8a8308c8c9";
const REDIRECT_URI = "https://sodtf.com/oauth/callback";

const readSecret = (secretHandle, envKey) => {
  if (!secretHandle) return process.env[envKey] || null;
  try {
    const value = secretHandle.value();
    if (value) return value;
  } catch (err) {
    // When running locally without deployed secrets, fall back to env.
  }
  return process.env[envKey] || null;
};

async function refreshAndPersistToken({ allowSecretFallback = true, logPrefix = "" } = {}) {
  const docRef = db.collection("tokens").doc("freshbooks");
  const docSnap = await docRef.get();

  const isEmulator = Boolean(
    process.env.FUNCTIONS_EMULATOR ||
      process.env.FIRESTORE_EMULATOR_HOST ||
      process.env.FIREBASE_FIRESTORE_EMULATOR_ADDRESS
  );

  if (isEmulator) {
    const existing = docSnap.exists ? docSnap.data() : {};
    const accessToken =
      existing.access_token ||
      process.env.FRESHBOOKS_EMULATOR_ACCESS_TOKEN ||
      "emulator-access-token";
    const refreshToken =
      existing.refresh_token ||
      process.env.FRESHBOOKS_EMULATOR_REFRESH_TOKEN ||
      process.env.FRESHBOOKS_REFRESH_TOKEN ||
      "emulator-refresh-token";

    const payload = {
      access_token: accessToken,
      refresh_token: refreshToken,
      updated_at: new Date(),
      seededFromEmulator: true,
    };

    await docRef.set(payload, { merge: true });
    console.log(`${logPrefix}✅ FreshBooks tokens ensured for emulator Firestore`);
    return payload;
  }

  let refreshTokenValue = docSnap.exists ? docSnap.data()?.refresh_token : null;

  if (!refreshTokenValue && allowSecretFallback) {
    refreshTokenValue = readSecret(FRESHBOOKS_REFRESH_TOKEN, "FRESHBOOKS_REFRESH_TOKEN");
    if (refreshTokenValue) {
      console.warn(
        `${logPrefix}⚠️ No stored FreshBooks refresh token. Using secret fallback to seed Firestore.`
      );
    }
  }

  if (!refreshTokenValue) {
    throw new Error(
      "No FreshBooks refresh token available. Seed Firestore or configure FRESHBOOKS_REFRESH_TOKEN."
    );
  }

  const clientSecret = readSecret(FRESHBOOKS_CLIENT_SECRET, "FRESHBOOKS_CLIENT_SECRET");
  if (!clientSecret) {
    throw new Error("FreshBooks client secret not configured. Set FRESHBOOKS_CLIENT_SECRET.");
  }

  const response = await fetch("https://api.freshbooks.com/auth/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "refresh_token",
      client_id: CLIENT_ID,
      refresh_token: refreshTokenValue,
      client_secret: clientSecret,
      redirect_uri: REDIRECT_URI,
    }),
  });

  const data = await response.json();

  if (!data.access_token) {
    throw new Error(`FreshBooks token refresh failed: ${JSON.stringify(data)}`);
  }

  await docRef.set({
    access_token: data.access_token,
    refresh_token: data.refresh_token || refreshTokenValue,
    updated_at: new Date(),
  });

  console.log(`${logPrefix}✅ FreshBooks access & refresh token refreshed and saved to Firestore`);
  return data;
}

exports.refreshToken = onCall(
  { secrets: [FRESHBOOKS_CLIENT_SECRET, FRESHBOOKS_REFRESH_TOKEN] },
  async () => {
    await refreshAndPersistToken({ allowSecretFallback: true, logPrefix: "" });
    return { success: true };
  }
);

exports.refreshTokenScheduled = onSchedule(
  {
    schedule: "every 10 hours",
    secrets: [FRESHBOOKS_CLIENT_SECRET, FRESHBOOKS_REFRESH_TOKEN],
  },
  async () => {
    try {
      await refreshAndPersistToken({ allowSecretFallback: true, logPrefix: "[scheduled] " });
    } catch (err) {
      console.error("❌ Error during scheduled FreshBooks token refresh:", err);
    }
  }
);

exports._refreshAndPersistToken = refreshAndPersistToken;
