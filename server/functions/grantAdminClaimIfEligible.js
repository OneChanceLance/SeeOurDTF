const functions = require("firebase-functions");
const { admin, db } = require("./firebaseAdmin");

exports.grantAdminClaimIfEligible = functions.https.onCall(async (data, context) => {
  console.log("🔍 Data received:", data);
  console.log("Context received:", context)

  const uid = data.auth?.uid;

  if (!uid) {
    throw new functions.https.HttpsError("unauthenticated", "User must be authenticated.");
  }

  const existingClaims = (await admin.auth().getUser(uid)).customClaims;
  if (existingClaims?.admin) {
    return { success: true, message: "Admin claim already present." };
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