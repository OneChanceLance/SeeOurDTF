if (process.env.NODE_ENV !== 'production') {
  require("dotenv").config();
}
const normalizeBool = (value, defaultValue = false) => {
  if (typeof value === "boolean") return value;
  if (value === undefined || value === null) return defaultValue;
  const normalized = String(value).toLowerCase();
  if (["true", "1", "yes", "on"].includes(normalized)) return true;
  if (["false", "0", "no", "off"].includes(normalized)) return false;
  return defaultValue;
};
const { getSecret } = require("firebase-functions/params");
const { onRequest } = require("firebase-functions/v2/https");
const { admin, db } = require("./firebaseAdmin");
const { defineSecret } = require("firebase-functions/params");
const fetch = require("node-fetch");
const { sendEmailVerificationEmail } = require("./sendEmail");
const { findFreshbooksClientIdForUser } = require("./utils/clientSearch");
const { createFreshbooksClient } = require("./utils/clientCreate");
const { resolveVerificationRedirectUrl } = require("./utils/verification");

const FRESHBOOKS_ACCOUNT_ID = defineSecret("FRESHBOOKS_ACCOUNT_ID");
const EMAIL_VERIFICATION_REDIRECT_URL = resolveVerificationRedirectUrl();

exports.createAccount = onRequest(
  { secrets: [FRESHBOOKS_ACCOUNT_ID] },
  async (req, res) => {
    res.set("Access-Control-Allow-Origin", "*");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.set("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") {
      return res.status(204).send("");
    }

    const {
      email,
      password,
      firstName,
      lastName,
      phone = "",
      skipVerificationEmail = false,
    } = req.body || {};

    if (
      !email ||
      typeof email !== "string" ||
      !password ||
      typeof password !== "string" ||
      !firstName ||
      typeof firstName !== "string" ||
      !lastName ||
      typeof lastName !== "string"
    ) {
      return res.status(400).json({
        message:
          "Required fields: email (string), password (string), firstName (string), lastName (string).",
      });
    }
    const phoneValue = typeof phone === "string" ? phone.trim() : "";
    if (!/^\+\d{10,15}$/.test(phoneValue)) {
      return res.status(400).json({
        message:
          "A valid phone number in international format (e.g. +15551234567) is required for two-factor authentication.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    let newUserRecord = null;
    let newUserDocRef = null;

    try {
      const displayName = `${firstName} ${lastName}`.trim();
      newUserRecord = await admin.auth().createUser({
        email: normalizedEmail,
        password,
        displayName,
        emailVerified: false,
      });
      const uid = newUserRecord.uid;

      newUserDocRef = db.collection("users").doc(uid);
      await newUserDocRef.set({
        email: normalizedEmail,
        firstName,
        lastName,
        phone: phoneValue,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        emailVerified: false,
        discount: 0,
        rate: 0.04,
        role: 3,
        net30Approved: false,
        stripeFee: true,
      });

      const shouldSendVerification = !normalizeBool(skipVerificationEmail, false);
      if (shouldSendVerification) {
        const actionCodeSettings = {
          url: EMAIL_VERIFICATION_REDIRECT_URL,
          handleCodeInApp: true,
        };

        try {
          const verificationLink = await admin
            .auth()
            .generateEmailVerificationLink(normalizedEmail, actionCodeSettings);
          await sendEmailVerificationEmail({
            to: normalizedEmail,
            displayName,
            verificationLink,
          });
        } catch (verificationErr) {
          console.error("❌ Failed to send verification email:", verificationErr);
          throw new Error("Unable to send verification email.");
        }
      } else {
        console.log("ℹ️ Skipping verification email per request.");
      }

      // Ensure the FreshBooks client exists for this email (create if needed)
      let clientId;
      let freshbooksToken;
      try {
        const tokenDoc = await db.collection("tokens").doc("freshbooks").get();
        const tokenData = tokenDoc.data();

        if (!tokenDoc.exists || !tokenData?.access_token) {
          throw new Error("No valid FreshBooks token found in Firestore");
        }

        freshbooksToken = tokenData.access_token;

        clientId = await findFreshbooksClientIdForUser(
          newUserRecord.uid,
          freshbooksToken,
          FRESHBOOKS_ACCOUNT_ID.value()
        );
        console.log("✅ Found existing FreshBooks client with ID:", clientId);
        await newUserDocRef.update({ freshbooksClientId: clientId });
      } catch (searchErr) {
        const errCode = searchErr?.errno;
        if (errCode === 1003) {
          console.warn("🔄 FreshBooks token expired. Attempting refresh...");
          const { refreshToken } = require("./refreshToken");
          await refreshToken.run();

          const refreshedDoc = await db.collection("tokens").doc("freshbooks").get();
          const refreshedData = refreshedDoc.data();
          if (refreshedDoc.exists && refreshedData?.access_token) {
            freshbooksToken = refreshedData.access_token;
            console.log("✅ Token refreshed, retrying FreshBooks client search...");
            try {
              clientId = await findFreshbooksClientIdForUser(
                newUserRecord.uid,
                freshbooksToken,
                FRESHBOOKS_ACCOUNT_ID.value()
              );
              await newUserDocRef.update({ freshbooksClientId: clientId });
              return res.status(201).json({ success: true, uid, freshbooksClientId: clientId });
            } catch (retryErr) {
              console.warn("⚠️ Retry failed. Proceeding to create new client...");
            }
          } else {
            throw new Error("Token refresh failed or access_token missing.");
          }
        }

        console.warn("⚠️ No existing FreshBooks client found. Creating new one...");
        console.log("📧 Email used for FreshBooks client:", normalizedEmail);
        const accountIdVal = FRESHBOOKS_ACCOUNT_ID.value();
        console.log("📛 [fallback check] FRESHBOOKS_TOKEN:", freshbooksToken);
        console.log("📛 [fallback check] FRESHBOOKS_ACCOUNT_ID:", accountIdVal);

        clientId = await createFreshbooksClient({
          email: normalizedEmail,
          firstName,
          lastName,
          freshbooksToken,
          freshbooksAccountId: accountIdVal
        });
        console.log("✅ Created new FreshBooks client with ID:", clientId);
      }

      await newUserDocRef.update({ freshbooksClientId: clientId });

      return res.status(201).json({
        success: true,
        uid,
        freshbooksClientId: clientId,
        requiresEmailVerification: true,
        verificationEmailSent: shouldSendVerification,
      });
    } catch (err) {
      console.error("createAccount error:", err);

      if (newUserDocRef) {
        try {
          await newUserDocRef.delete();
        } catch (e) {
          console.error("Failed to delete Firestore user doc after error:", e);
        }
      }

      if (newUserRecord) {
        try {
          await admin.auth().deleteUser(newUserRecord.uid);
        } catch (e) {
          console.error("Failed to delete Auth user after error:", e);
        }
      }

      return res
        .status(500)
        .json({ message: "An error occurred while creating the account." });
    }
  }
);
