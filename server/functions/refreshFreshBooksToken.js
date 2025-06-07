const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineSecret } = require("firebase-functions/params");
const fetch = require("node-fetch");
const { execSync } = require("child_process");

const FRESHBOOKS_CLIENT_SECRET = defineSecret("FRESHBOOKS_CLIENT_SECRET");
const FRESHBOOKS_REFRESH_TOKEN = defineSecret("FRESHBOOKS_REFRESH_TOKEN");

exports.refreshFreshBooksToken = onSchedule(
  { secrets: [FRESHBOOKS_CLIENT_SECRET, FRESHBOOKS_REFRESH_TOKEN] },
  async () => {
    const client_id = "b7d9ae4f2530780131f8dee42be482ca310923c9a56cb83171f22a8a8308c8c9";
    const client_secret = FRESHBOOKS_CLIENT_SECRET.value();
    const refresh_token = FRESHBOOKS_REFRESH_TOKEN.value();

    try {
      const response = await fetch("https://api.freshbooks.com/auth/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grant_type: "refresh_token",
          client_id,
          refresh_token,
          client_secret,
          redirect_uri: "https://sodtf.com/oauth/callback"
        }),
      });

      const data = await response.json();

      if (!data.access_token) {
        console.error("❌ Failed to refresh FreshBooks token:", data);
        return;
      }

      execSync(`firebase functions:secrets:set FRESHBOOKS_TOKEN --data "${data.access_token}"`, {
        stdio: "inherit",
      });

      console.log("✅ FreshBooks access token refreshed and updated in Secret Manager");

      // Update the refresh token if present
      if (data.refresh_token) {
        execSync(`firebase functions:secrets:set FRESHBOOKS_REFRESH_TOKEN --data "${data.refresh_token}"`, {
          stdio: "inherit",
        });
        console.log("🔁 FreshBooks refresh token also updated in Secret Manager");
      } else {
        console.warn("⚠️ No new refresh token returned.");
      }
    } catch (err) {
      console.error("❌ Error refreshing FreshBooks token:", err);
    }
  }
);