const fetch = require("node-fetch");
const { db } = require("../firebaseAdmin");
const { defineSecret } = require("firebase-functions/params");
const { onRequest } = require("firebase-functions/v2/https");
const FRESHBOOKS_ACCOUNT_ID = defineSecret("FRESHBOOKS_ACCOUNT_ID");

const { refreshToken } = require("../refreshToken");

// Internal function for fetching balance and overdue totals
async function fetchOutstandingBalanceInternal(clientId) {
    let freshbooksToken;
    try {
        const tokenDoc = await db.collection("tokens").doc("freshbooks").get();
        const tokenData = tokenDoc.data();

        if (!tokenDoc.exists || !tokenData?.access_token) {
            console.warn("⚠️ No valid FreshBooks token found. Attempting refresh...");
            await refreshToken.run();
            const refreshedDoc = await db.collection("tokens").doc("freshbooks").get();
            const refreshedData = refreshedDoc.data();
            if (!refreshedDoc.exists || !refreshedData?.access_token) {
                throw new Error("Token refresh failed, still no valid token.");
            }
            freshbooksToken = refreshedData.access_token;
        } else {
            freshbooksToken = tokenData.access_token;
        }
    } catch (err) {
        console.error("❌ Failed to load FreshBooks token:", err.stack || err);
        throw err;
    }

    const freshbooksAccountId = FRESHBOOKS_ACCOUNT_ID.value();
    // Ask FreshBooks to include both outstanding and overdue balances on the client
    const url = `https://api.freshbooks.com/accounting/account/${freshbooksAccountId}/users/clients/${clientId}?include[]=outstanding_balance&include[]=overdue_balance`;
    const res = await fetch(url, {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${freshbooksToken}`,
            'Content-Type': 'application/json',
            'Api-Version': 'alpha',
        }
    });

    const result = await res.json();
    const clientData = result.response?.result?.client;
    console.info(`🔍 Client object for ${clientId}:`, JSON.stringify(clientData));
    const client = Array.isArray(clientData) ? clientData[0] : clientData;
    if (!client) {
        throw new Error(`FreshBooks client not found for id ${clientId}`);
    }

    const rawBalanceString = Array.isArray(client.outstanding_balance)
        ? client.outstanding_balance[0]?.amount?.amount
        : client.outstanding_balance?.amount?.amount;
    const rawOverdueString = Array.isArray(client.overdue_balance)
        ? client.overdue_balance[0]?.amount?.amount
        : client.overdue_balance?.amount?.amount;

    console.info(
        `🎯 Exact FreshBooks outstanding balance for client ${clientId}:`,
        rawBalanceString
    );
    console.info(
        `🎯 Exact FreshBooks overdue balance for client ${clientId}:`,
        rawOverdueString
    );
    console.info("📥 FreshBooks client fetch response:", result);

    if (result.response?.errors) {
        throw new Error(`FreshBooks client fetch error: ${JSON.stringify(result.response.errors)}`);
    }

    return {
        balance: rawBalanceString,
        overdue: rawOverdueString,
    };
}

// Exported Cloud Function with built-in v2 CORS
exports.getOutstandingBalance = onRequest(
    {
        secrets: [FRESHBOOKS_ACCOUNT_ID],
        cors: true
    },
    async (req, res) => {
        try {
            const { clientId } = req.query;
            if (!clientId) {
                return res.status(400).json({ error: "Missing clientId" });
            }
            const { balance, overdue } =
                await fetchOutstandingBalanceInternal(clientId);
            res.status(200).json({ balance, overdue });
        } catch (err) {
            console.error("❌ Error in getOutstandingBalance:", err);
            res.status(500).json({ error: err.message || "Error fetching balance" });
        }
    }
);
