const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { admin, db, FieldValue } = require("./firebaseAdmin");
const { sendEmailVerificationEmail } = require("./sendEmail");
const { resolveVerificationRedirectUrl } = require("./utils/verification");

const EMAIL_VERIFICATION_REDIRECT_URL =
  process.env.EMAIL_VERIFICATION_REDIRECT_URL || resolveVerificationRedirectUrl();

exports.forceEmailVerification = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Authentication required.");
  }

  const uid = request.data?.uid;
  if (!uid || typeof uid !== "string") {
    throw new HttpsError(
      "invalid-argument",
      "A valid user id (uid) must be provided."
    );
  }

  try {
    const userRecord = await admin.auth().getUser(uid);
    if (!userRecord.email) {
      throw new HttpsError(
        "failed-precondition",
        "The selected user does not have an email address."
      );
    }

    const userDocRef = db.collection("users").doc(uid);
    const userDoc = await userDocRef.get();
    const userData = userDoc.exists ? userDoc.data() : {};
    const displayName =
      userData?.firstName || userData?.lastName
        ? `${userData.firstName || ""} ${userData.lastName || ""}`.trim()
        : userRecord.displayName || "";

    await admin.auth().updateUser(uid, { emailVerified: false });

    const actionCodeSettings = {
      url: EMAIL_VERIFICATION_REDIRECT_URL,
      handleCodeInApp: true,
    };
    const verificationLink = await admin
      .auth()
      .generateEmailVerificationLink(userRecord.email, actionCodeSettings);

    await sendEmailVerificationEmail({
      to: userRecord.email,
      displayName,
      verificationLink,
      subject: "Verify your SODTF account",
      from: "cs@seeourdesigns.com",
    });

    await userDocRef.set(
      {
        requireEmailReverify: true,
        emailVerified: false,
        lastVerificationRequestAt: FieldValue.serverTimestamp(),
        verificationRequiredByAdmin: request.auth.uid,
      },
      { merge: true }
    );

    return { ok: true };
  } catch (err) {
    console.error("forceEmailVerification failed:", err);
    if (err instanceof HttpsError) throw err;
    throw new HttpsError(
      "internal",
      err?.message || "Unable to send verification email."
    );
  }
});
