const { onCall } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const fetch = require("node-fetch");
const { getFirestore } = require("firebase-admin/firestore");

const db = getFirestore();

exports.refreshToken = onCall(async () => {

  const client_id = "b7d9ae4f2530780131f8dee42be482ca310923c9a56cb83171f22a8a8308c8c9";

  try {
    const docRef = db.collection("tokens").doc("freshbooks");
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      console.error("❌ No FreshBooks tokens found in Firestore");
      return;
    }

    const { refresh_token } = docSnap.data();

    const response = await fetch("https://api.freshbooks.com/auth/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "refresh_token",
        client_id,
        refresh_token,
        client_secret: "cebb2d487b120780312302f8ff9504b8775626ba4cc456745292b3a174ff180e",
        redirect_uri: "https://sodtf.com/oauth/callback"
      }),
    });

    const data = await response.json();

    if (!data.access_token) {
      console.error("❌ Failed to refresh FreshBooks token:", data);
      return;
    }

    await docRef.set({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      updated_at: new Date(),
    });

    console.log("✅ FreshBooks access & refresh token refreshed and saved to Firestore");
  } catch (err) {
    console.error("❌ Error refreshing FreshBooks token:", err);
  }
});

exports.refreshTokenScheduled = onSchedule("every 10 hours", async () => {
  const client_id = "b7d9ae4f2530780131f8dee42be482ca310923c9a56cb83171f22a8a8308c8c9";
  const db = getFirestore();

  try {
    const docRef = db.collection("tokens").doc("freshbooks");
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      console.error("❌ No FreshBooks tokens found in Firestore (scheduled)");
      return;
    }

    const { refresh_token } = docSnap.data();

    const response = await fetch("https://api.freshbooks.com/auth/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "refresh_token",
        client_id,
        refresh_token,
        client_secret: "cebb2d487b120780312302f8ff9504b8775626ba4cc456745292b3a174ff180e",
        redirect_uri: "https://sodtf.com/oauth/callback"
      }),
    });

    const data = await response.json();

    if (!data.access_token) {
      console.error("❌ Scheduled refresh failed:", data);
      return;
    }

    await docRef.set({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      updated_at: new Date(),
    });

    console.log("✅ Scheduled FreshBooks token refresh successful");
  } catch (err) {
    console.error("❌ Error during scheduled FreshBooks token refresh:", err);
  }
});