// utils/clientSearch.js
const fetch = require('node-fetch');
const admin = require('../firebaseAdmin').admin // adjust path if needed


async function findFreshbooksClientIdForUser(userId, freshbooksToken, freshbooksAccountId) {
  console.log(`🔍 Fetching user with ID: ${userId}`);
  const userDoc = await admin.firestore().collection('users').doc(userId).get();
  if (!userDoc.exists) {
    console.error(`❌ Firestore: User not found for ID: ${userId}`);
    throw new Error(`User with ID ${userId} not found in Firestore.`);
  }

  const { email } = userDoc.data();
  if (!email) {
    console.error(`❌ Firestore: Missing email for user ID: ${userId}`);
    throw new Error(`User with ID ${userId} does not have an email field.`);
  }

  console.log(`📧 Searching FreshBooks clients for email: ${email}`);
  const baseUrl = `https://api.freshbooks.com/accounting/account/${freshbooksAccountId}/users/clients`;
  let page = 1;
  const perPage = 50;

  while (true) {
    const url = `${baseUrl}?page=${page}&per_page=${perPage}`;
    console.log(`📄 Requesting FreshBooks page ${page}: ${url}`);

    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${freshbooksToken}`,
        'Api-Version': 'alpha'
      }
    });

    const data = await res.json();

    if (data?.errno === 1003) {
      console.warn("🔄 FreshBooks token expired during client search. Attempting refresh...");
      const { refreshToken } = require("../refreshToken");
      await refreshToken.run();

      // Re-fetch the updated token
      const refreshedDoc = await admin.firestore().collection("tokens").doc("freshbooks").get();
      const refreshedData = refreshedDoc.data();
      if (refreshedDoc.exists && refreshedData?.access_token) {
        freshbooksToken = refreshedData.access_token;
        console.log("✅ Token refreshed. Retrying client search on same page...");
        continue;
      } else {
        throw new Error("Token refresh failed or access_token missing.");
      }
    }

    if (data.response?.errors) {
      console.error(`❌ FreshBooks API error: ${JSON.stringify(data.response.errors)}`);
      throw new Error(`FreshBooks client fetch error: ${JSON.stringify(data.response.errors)}`);
    }

    const clients = data.response?.result?.clients || [];
    console.log(`🔍 Found ${clients.length} clients on page ${page}.`);

    const match = clients.find(client => client.email === email);
    if (match) {
      console.log(`✅ Matched FreshBooks client: ${match.id} (${match.email})`);
      return {
        id: match.id,
        email: match.email,
        fname: match.first_name || match.fname || '',
        lname: match.last_name || match.lname || '',
        organization: match.organization || '',
        created_at: match.created_at || '',
        updated_at: match.updated_at || ''
      };
    }

    const pagination = data.response.result.pagination;
    if (pagination && pagination.page < pagination.total) {
      page++;
    } else {
      break;
    }
  }

  console.warn(`⚠️ No FreshBooks client found matching email: ${email}`);
  throw new Error(`No FreshBooks client found for email: ${email}`);
}

module.exports = { findFreshbooksClientIdForUser };