const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { admin, db } = require("./firebaseAdmin");

exports.markEmailVerified = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Authentication required.");
  }

  const uid = request.auth.uid;
  try {
    // Ensure the auth record is marked verified
    try {
      await admin.auth().updateUser(uid, { emailVerified: true });
    } catch (authErr) {
      console.warn("markEmailVerified: failed to update auth record:", authErr);
    }

    const userDocRef = db.collection("users").doc(uid);
    await userDocRef.set(
      {
        emailVerified: true,
        requireEmailReverify: false,
      },
      { merge: true }
    );

    return { ok: true };
  } catch (err) {
    console.error("markEmailVerified failed:", err);
    if (err instanceof HttpsError) throw err;
    throw new HttpsError(
      "internal",
      err?.message || "Unable to update verification status."
    );
  }
});
