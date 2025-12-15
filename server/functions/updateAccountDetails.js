const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { admin, db, FieldValue } = require("./firebaseAdmin");

const trimOrNull = (value) => {
  if (value === null) return null;
  if (value === undefined) return undefined;
  const str = String(value).trim();
  return str ? str : null;
};

exports.updateAccountDetails = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Authentication required.");
  }

  const uid = request.auth.uid;
  const data = request.data || {};

  const userRef = db.collection("users").doc(uid);
  const snap = await userRef.get();
  const current = snap.exists ? snap.data() || {} : {};

  const role = Number(current.role || 3);

  const updates = {};
  const nextFirstName = trimOrNull(data.firstName);
  const nextLastName = trimOrNull(data.lastName);
  const nextPhone = trimOrNull(data.phone ?? data.phoneNumber);

  if (data.firstName !== undefined) updates.firstName = nextFirstName;
  if (data.lastName !== undefined) updates.lastName = nextLastName;

  if (data.phone !== undefined || data.phoneNumber !== undefined) {
    updates.phone = nextPhone;
    updates.phoneNumber = nextPhone;
  }

  if (data.organization !== undefined && role === 2) {
    updates.organization = trimOrNull(data.organization);
  }

  const currentFirst = String(current.firstName || "").trim();
  const currentLast = String(current.lastName || "").trim();
  const previousFullName = `${currentFirst} ${currentLast}`.trim();

  const resolvedFirst =
    updates.firstName === undefined ? currentFirst : updates.firstName || "";
  const resolvedLast =
    updates.lastName === undefined ? currentLast : updates.lastName || "";
  const nextFullName = `${resolvedFirst} ${resolvedLast}`.trim();

  const nameChanged =
    previousFullName &&
    nextFullName &&
    previousFullName !== nextFullName &&
    (updates.firstName !== undefined || updates.lastName !== undefined);

  if (nameChanged) {
    const key = String(Date.now());
    updates.previousNames = {
      [key]: {
        name: previousFullName,
        changedAt: FieldValue.serverTimestamp(),
      },
    };
  }

  if (Object.keys(updates).length === 0) {
    return { ok: true, unchanged: true };
  }

  await userRef.set(updates, { merge: true });

  try {
    const displayName = nextFullName || previousFullName || "";
    if (displayName) {
      await admin.auth().updateUser(uid, { displayName });
    }
  } catch (err) {
    console.warn("updateAccountDetails: failed to sync auth displayName:", err);
  }

  return { ok: true };
});

