const resolveVerificationRedirectUrl = () => {
  const configured =
    process.env.EMAIL_VERIFICATION_REDIRECT_URL ||
    process.env.APP_BASE_URL ||
    process.env.CLIENT_BASE_URL;

  if (configured) return configured;

  const isLocal =
    process.env.FUNCTIONS_EMULATOR ||
    process.env.NODE_ENV !== "production";

  if (isLocal) {
    return "http://localhost:3000/verify-email";
  }

  return "https://sodtf.com/verify-email";
};

module.exports = { resolveVerificationRedirectUrl };
