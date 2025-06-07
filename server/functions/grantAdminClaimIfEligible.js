const functions = require("firebase-functions");
const { admin, db } = require("./firebaseAdmin");

exports.grantAdminClaimIfEligible = functions.https.onCall(async (data) => {
  console.log("🔍 Data received:", data);
  const uid = data?.auth?.uid || data?.auth?.token?.uid;

  if (!uid) {
    throw new functions.https.HttpsError("invalid-argument", "Missing user ID.");
  }

  const userDoc = await db.collection("users").doc(uid).get();
  console.log("📥 Doc exists:", userDoc.exists);
  console.log("📥 User data:", userDoc.data());

  if (!userDoc.exists) {
    throw new functions.https.HttpsError("not-found", "User document not found.");
  }

  if (userDoc.data().role === 1) {
    await admin.auth().setCustomUserClaims(uid, { admin: true });
    return { success: true, message: "Admin claim granted." };
  } else {
    throw new functions.https.HttpsError("permission-denied", "You are not an admin.");
  }
});