const resolveVerificationRedirectUrl = () => {
  const configured =
    process.env.EMAIL_VERIFICATION_REDIRECT_URL ||
    process.env.APP_BASE_URL ||
    process.env.CLIENT_BASE_URL;

  return configured || "https://www.sodtf.com/verify-email";
};

module.exports = { resolveVerificationRedirectUrl };
