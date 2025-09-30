// utils/invoiceCreation.js
const fetch = require("node-fetch");
const { defineSecret } = require("firebase-functions/params");
const { getStorage } = require("firebase-admin/storage");
const { getFirestore } = require("firebase-admin/firestore");

const FRESHBOOKS_ACCOUNT_ID = defineSecret("FRESHBOOKS_ACCOUNT_ID");

async function getFreshBooksAuth() {
  const db = getFirestore();
  let freshbooksToken;

  try {
    const tokenDoc = await db.collection("tokens").doc("freshbooks").get();
    const tokenData = tokenDoc.data();

    if (!tokenDoc.exists || !tokenData?.access_token) {
      console.warn("⚠️ No valid FreshBooks token found. Attempting refresh...");
      try {
        const { refreshToken } = require("../refreshToken");
        await refreshToken.run();
        const refreshedDoc = await db.collection("tokens").doc("freshbooks").get();
        const refreshedData = refreshedDoc.data();
        if (!refreshedDoc.exists || !refreshedData?.access_token) {
          throw new Error("Token refresh failed, still no valid token.");
        }
        freshbooksToken = refreshedData.access_token;
      } catch (refreshError) {
        console.error("❌ Failed to refresh FreshBooks token:", refreshError.stack || refreshError);
        throw refreshError;
      }
    } else {
      freshbooksToken = tokenData.access_token;
    }
  } catch (err) {
    console.error("❌ Failed to load FreshBooks token from Firestore:", err.stack || err);
    throw err;
  }

  return {
    freshbooksToken,
    freshbooksAccountId: FRESHBOOKS_ACCOUNT_ID.value(),
  };
}

/**
 * Creates a temporary invoice in FreshBooks without sending an email.
 * Returns the created invoice ID.
 */
async function createTemporaryInvoice({ pictures, customerId, userId, freshbooksToken, freshbooksAccountId, rate, paymentType }) {
  if (!customerId) {
    throw new Error("customerId is required to create an invoice.");
  }

  const body = {
    invoice: {
      action_email: false, // 🚫 Do not email this invoice
      email_recipients: [],
      due_offset_days: paymentType === "Net 30" ? 30 : 0,
      customerid: customerId,
      create_date: new Date().toISOString().slice(0, 10),
      po_number: "",
      terms: paymentType === "Net 30" ? "Due in 30 days" : "",
      currency_code: "USD",
      language: "en",
      lines: pictures.map((pic) => ({
        type: 0,
        name: `DTF`,
        description: `${pic.name} ${pic.widthIn}x${pic.heightIn} @ ${rate} per square inch`,
        qty: pic.quantity,
        amount: {
          amount: (pic.widthIn * pic.heightIn * rate * pic.quantity).toFixed(2),
          code: "USD",
        },
        unit_cost: {
          amount: (pic.widthIn * pic.heightIn * rate).toFixed(2),
          code: "USD",
        },
      })),
    },
  };

  const createUrl = `https://api.freshbooks.com/accounting/account/${freshbooksAccountId}/invoices/invoices`;
  const createRes = await fetch(createUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${freshbooksToken}`,
      "Content-Type": "application/json",
      "Api-Version": "alpha",
    },
    body: JSON.stringify(body),
  });

  const createData = await createRes.json();
  if (createData.response?.errors) {
    throw new Error(`FreshBooks creation errors: ${JSON.stringify(createData.response.errors)}`);
  }

  const invoiceId = createData.response?.result?.invoice?.id;
  if (!invoiceId) {
    throw new Error("FreshBooks did not return an invoice ID for temporary invoice.");
  }

  return invoiceId;
}

/**
 * Downloads the PDF for a given FreshBooks invoice and uploads it to Firebase Storage.
 * Returns the public URL of the uploaded PDF.
 */
async function getFreshBooksInvoicePdfUrl(invoiceId, userId, freshbooksToken, freshbooksAccountId) {
  const pdfDownloadUrl = `https://api.freshbooks.com/accounting/account/${freshbooksAccountId}/invoices/invoices/${invoiceId}/pdf`;

  const pdfRes = await fetch(pdfDownloadUrl, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${freshbooksToken}`,
      Accept: "application/pdf",
    },
  });

  if (!pdfRes.ok) {
    throw new Error(`Failed to fetch invoice PDF: ${await pdfRes.text()}`);
  }

  const pdfBuffer = await pdfRes.buffer();
  const storage = getStorage();
  const bucket = storage.bucket();
  const pdfFile = bucket.file(`invoices/${userId}/${invoiceId}.pdf`);

  await pdfFile.save(pdfBuffer, {
    metadata: { contentType: "application/pdf" },
    public: true,
  });

  return `https://storage.googleapis.com/${bucket.name}/invoices/${userId}/${invoiceId}.pdf`;
}

/**
 * Downloads the PDF for a given FreshBooks invoice and uploads it under consolidatedInvoices.
 * Returns the public URL of the uploaded PDF.
 */
async function getConsolidatedInvoicePdfUrl(invoiceId, userId, freshbooksToken, freshbooksAccountId) {
  // Download PDF from FreshBooks
  const pdfDownloadUrl = `https://api.freshbooks.com/accounting/account/${freshbooksAccountId}/invoices/invoices/${invoiceId}/pdf`;
  const pdfRes = await fetch(pdfDownloadUrl, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${freshbooksToken}`,
      Accept: "application/pdf",
    },
  });
  if (!pdfRes.ok) {
    throw new Error(`Failed to fetch consolidated invoice PDF: ${await pdfRes.text()}`);
  }
  const pdfBuffer = await pdfRes.buffer();
  // Upload to Firebase Storage under consolidatedInvoices/{userId}/{invoiceId}.pdf
  const storage = getStorage();
  const bucket = storage.bucket();
  const destFile = bucket.file(`consolidatedInvoices/${userId}/${invoiceId}.pdf`);
  await destFile.save(pdfBuffer, {
    metadata: { contentType: "application/pdf" },
    public: true,
  });
  return `https://storage.googleapis.com/${bucket.name}/consolidatedInvoices/${userId}/${invoiceId}.pdf`;
}

/**
 * Deletes a FreshBooks invoice.
 */
async function deleteFreshBooksInvoice(invoiceId, freshbooksToken, freshbooksAccountId) {
  const deleteUrl = `https://api.freshbooks.com/accounting/account/${freshbooksAccountId}/invoices/invoices/${invoiceId}`;
  const deleteRes = await fetch(deleteUrl, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${freshbooksToken}`,
      "Api-Version": "alpha",
    },
  });

  if (!deleteRes.ok) {
    throw new Error(`Failed to delete FreshBooks invoice: ${await deleteRes.text()}`);
  }

  return true;
}

async function createAndSendInvoice({
  pictures,
  invoiceNumber,
  poNumber,
  emailRecipients,
  customerId,
  userId,
  freshbooksToken,
  freshbooksAccountId,
  rate,
  paymentType,
}) {
  if (!customerId) {
    throw new Error("customerId is required to create an invoice.");
  }
  const db = getFirestore();
  const userDoc = await db.collection("users").doc(userId).get();
  const stripeFeeEnabled = userDoc.exists && userDoc.data().stripeFee === true;

  // Build the invoice payload
  const body = {
    invoice: {
      action_email: true,
      email_recipients: emailRecipients,
      due_offset_days: paymentType === "Stripe" ? 0 : paymentType === "Net 30" ? 30 : 0,
      customerid: customerId,
      create_date: new Date().toISOString().slice(0, 10),
      po_number: poNumber || "",
      terms: paymentType === "Net 30" ? "Due in 30 days" : "Paid via Stripe",
      currency_code: "USD",
      language: "en",
      number: invoiceNumber || undefined,
      lines: [
        ...pictures.map((pic) => ({
          type: 0,
          name: `DTF`,
          description: `${pic.name} ${pic.widthIn}x${pic.heightIn} @ ${rate} per square inch`,
          qty: pic.quantity,
          amount: {
            amount: (pic.widthIn * pic.heightIn * rate * pic.quantity).toFixed(2).toString(),
            code: "USD",
          },
          unit_cost: {
            amount: (pic.widthIn * pic.heightIn * rate).toFixed(2).toString(),
            code: "USD",
          },
        })),
        ...(stripeFeeEnabled ? [{
          type: 0,
          name: "Stripe CC Fee",
          description: "3% credit card processing fee",
          qty: 1,
          amount: {
            amount: (
              pictures.reduce((sum, pic) => sum + pic.widthIn * pic.heightIn * rate * pic.quantity, 0) * 0.03
            ).toFixed(2),
            code: "USD"
          },
          unit_cost: {
            amount: (
              pictures.reduce((sum, pic) => sum + pic.widthIn * pic.heightIn * rate * pic.quantity, 0) * 0.03
            ).toFixed(2),
            code: "USD"
          }
        }] : [])
      ]
    },
  };
  console.log("📤 Creating FreshBooks invoice with:", body);


  // Create invoice
  const createUrl = `https://api.freshbooks.com/accounting/account/${freshbooksAccountId}/invoices/invoices`;
  const createRes = await fetch(createUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${freshbooksToken}`,
      "Content-Type": "application/json",
      "Api-Version": "alpha",
    },
    body: JSON.stringify(body),
  });
  const createData = await createRes.json();

  if (createData.response?.errors) {
    throw new Error(
      `FreshBooks creation errors: ${JSON.stringify(
        createData.response.errors
      )}`
    );
  }

  const invoiceId = createData.response?.result?.invoice?.id;
  if (!invoiceId) {
    throw new Error("FreshBooks did not return an invoice ID.");
  }

  // Download invoice PDF from FreshBooks
  const pdfDownloadUrl = `https://api.freshbooks.com/accounting/account/${freshbooksAccountId}/invoices/invoices/${invoiceId}/pdf`;

  const pdfRes = await fetch(pdfDownloadUrl, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${freshbooksToken}`,
      Accept: "application/pdf",
    },
  });

  if (!pdfRes.ok) {
    console.error("❌ Failed to fetch PDF:", await pdfRes.text());
  }

  const pdfBuffer = await pdfRes.buffer();

  const storage = getStorage();
  const bucket = storage.bucket();
  const pdfFile = bucket.file(`invoices/${userId}/${invoiceId}.pdf`);

  await pdfFile.save(pdfBuffer, {
    metadata: {
      contentType: "application/pdf",
    },
    public: true,
  });

  const publicPdfUrl = `https://storage.googleapis.com/${bucket.name}/invoices/${userId}/${invoiceId}.pdf`;

  // If Stripe payment, mark the invoice as paid
  if (paymentType === "Stripe") {
    const subtotal = pictures.reduce((sum, pic) =>
      sum + pic.widthIn * pic.heightIn * rate * pic.quantity
      , 0);
    const fee = subtotal * 0.03;
    const totalAmount = subtotal + fee;

    const paymentUrl = `https://api.freshbooks.com/accounting/account/${freshbooksAccountId}/payments/payments`;
    const paymentPayload = {
      payment: {
        invoiceid: invoiceId,
        amount: {
          amount: totalAmount.toFixed(2),
          code: "USD",
        },
        date: new Date().toISOString().slice(0, 10),
        type: "Credit",
        notes: "Paid via Stripe"
      }
    };

    console.log("💸 Creating Stripe payment for invoice:", paymentPayload);

    const paymentRes = await fetch(paymentUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${freshbooksToken}`,
        "Content-Type": "application/json",
        "Api-Version": "alpha",
      },
      body: JSON.stringify(paymentPayload),
    });

    const paymentData = await paymentRes.json();
    if (paymentData.response?.errors) {
      console.error("❌ FreshBooks payment creation error:", JSON.stringify(paymentData.response.errors, null, 2));
    } else {
      console.log("✅ Stripe payment recorded for invoice:", paymentData);
    }
  }

  // Only mark as sent if payment was Stripe
  console.log(`📤 Sending invoice ID: ${invoiceId}`);


  const pdfUrl = publicPdfUrl;
  console.log("✅ Invoice created:", invoiceId);
  console.log("📄 Invoice PDF URL:", pdfUrl);
  return { invoiceId, pdfUrl };
}

async function getFreshBooksInvoiceDetails(invoiceId, freshbooksToken, freshbooksAccountId) {
  if (!invoiceId) {
    throw new Error("invoiceId is required to fetch invoice details.");
  }

  const invoiceUrl = `https://api.freshbooks.com/accounting/account/${freshbooksAccountId}/invoices/invoices/${invoiceId}`;
  const res = await fetch(invoiceUrl, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${freshbooksToken}`,
      "Content-Type": "application/json",
      "Api-Version": "alpha",
    },
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const msg = data?.response?.errors || data;
    throw new Error(`Failed to fetch FreshBooks invoice ${invoiceId}: ${JSON.stringify(msg)}`);
  }

  if (data.response?.errors) {
    throw new Error(
      `FreshBooks invoice fetch errors: ${JSON.stringify(data.response.errors)}`
    );
  }

  return data.response?.result?.invoice || null;
}

// server/functions/index.js



module.exports = {
  createAndSendInvoice,
  getFreshBooksAuth,
  createTemporaryInvoice,
  getFreshBooksInvoicePdfUrl,
  deleteFreshBooksInvoice,
  getConsolidatedInvoicePdfUrl,
  getFreshBooksInvoiceDetails,
};
