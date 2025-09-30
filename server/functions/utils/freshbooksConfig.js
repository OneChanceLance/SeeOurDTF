const { defineSecret } = require("firebase-functions/params");

const FRESHBOOKS_ACCOUNT_ID = defineSecret("FRESHBOOKS_ACCOUNT_ID");

let cachedAccountId = null;

function resolveFreshbooksAccountId({ allowEmpty = false } = {}) {
  if (!allowEmpty && cachedAccountId) {
    return cachedAccountId;
  }

  const envValue = process.env.FRESHBOOKS_ACCOUNT_ID || process.env.FRESHBOOKS_ACCOUNT_ID_FALLBACK;
  if (envValue && envValue.trim()) {
    cachedAccountId = envValue.trim();
    return cachedAccountId;
  }

  try {
    const secretValue = FRESHBOOKS_ACCOUNT_ID.value();
    if (secretValue && secretValue.trim()) {
      cachedAccountId = secretValue.trim();
      return cachedAccountId;
    }
  } catch (err) {
    console.warn(
      "⚠️ Unable to read FRESHBOOKS_ACCOUNT_ID secret:",
      err?.message || err
    );
  }

  if (allowEmpty) {
    return "";
  }

  throw new Error(
    "FreshBooks account ID is not configured. Set the FRESHBOOKS_ACCOUNT_ID secret or provide the FRESHBOOKS_ACCOUNT_ID env var."
  );
}

module.exports = {
  FRESHBOOKS_ACCOUNT_ID,
  resolveFreshbooksAccountId,
};
