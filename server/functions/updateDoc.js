const functions = require("firebase-functions");
const admin = require("firebase-admin");

exports.updateDoc = functions.https.onCall(async (data, context) => {
  console.log("🔍 Data received:", data);
  const docPath = data?.data?.docPath;
  const updateData = data?.data?.updateData;
  const uid = data?.auth?.uid;

  if (!uid) {
    throw new functions.https.HttpsError("invalid-argument", "Missing user ID.");
  }

    const userDoc = await admin.firestore().collection("users").doc(uid).get();
    if (!userDoc.exists || userDoc.data().role !== 1) {
      throw new functions.https.HttpsError("permission-denied", "Only role 1 users can perform this action.");
    }

    try {
      await admin.firestore().doc(docPath).update(updateData);
      return { success: true };
    } catch (err) {
      throw new functions.https.HttpsError("internal", err.message);
    }
});