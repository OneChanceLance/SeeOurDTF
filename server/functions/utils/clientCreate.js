// utils/clientCreate.js
const fetch = require('node-fetch');

async function createFreshbooksClient({ email, firstName = '', lastName = '', freshbooksToken, freshbooksAccountId }) {
  console.log("📛 Received freshbooksAccountId:", freshbooksAccountId);
  const url = `https://api.freshbooks.com/accounting/account/${freshbooksAccountId}/users/clients`;

  const body = {
    client: {
      email,
      fname: firstName,
      lname: lastName,
      organization: `${firstName} ${lastName}`.trim() || email.split('@')[0],
      home_phone: '',
      work_phone: '',
    }
  };

  console.log("📤 Creating FreshBooks client with:", body);

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${freshbooksToken}`,
      'Api-Version': 'alpha',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  const data = await res.json();

  console.log("📥 FreshBooks client creation response:", data);

  if (data.response?.errors) {
    throw new Error(`FreshBooks client creation error: ${JSON.stringify(data.response.errors)}`);
  }

  return data.response?.result?.client?.id;
}

module.exports = { createFreshbooksClient };
