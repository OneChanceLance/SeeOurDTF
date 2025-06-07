// utils/invoiceCreation.js
const fetch = require("node-fetch");
const { defineSecret } = require("firebase-functions/params");

async function createAndSendInvoice({
  pictures,
  invoiceNumber,
  poNumber,
  emailRecipients,
  customerId,
  freshbooksToken,
  freshbooksAccountId,
  rate,
  paymentType,
}) {
  if (!customerId) {
    throw new Error("customerId is required to create an invoice.");
  }
  // Build the invoice payload
  const body = {
    invoice: {
      action_email: true,
      email_recipients: emailRecipients,
      due_offset_days: paymentType === "Stripe" ? null : paymentType === "Net 30" ? 30 : 0,
      customerid: customerId,
      create_date: new Date().toISOString().slice(0, 10),
      po_number: poNumber || "",
      terms: paymentType === "Net 30" ? "Due in 30 days" : "Paid via Stripe",
      currency_code: "USD",
      language: "en",
      number: invoiceNumber || undefined,
      lines: pictures.map((pic) => ({
        type: 0,
        name: `DTF`,
        description: `${pic.name} ${pic.widthIn}x${pic.heightIn} @ ${rate} per square inch`,
        qty: pic.quantity,
        amount: {
          amount: (pic.widthIn * pic.heightIn * rate * pic.quantity)
            .toFixed(2)
            .toString(),
          code: "USD",
        },
        unit_cost: {
          amount: (pic.widthIn * pic.heightIn * rate).toFixed(2).toString(),
          code: "USD",
        },
      })),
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

  // If Stripe payment, mark the invoice as paid
  if (paymentType === "Stripe") {
    const totalAmount = pictures.reduce((sum, pic) => {
      return sum + pic.widthIn * pic.heightIn * rate * pic.quantity;
    }, 0);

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

  // Send the invoice
  console.log(`📤 Sending invoice ID: ${invoiceId}`);
  const sendUrl = `https://api.freshbooks.com/accounting/account/${freshbooksAccountId}/invoices/invoices/${invoiceId}`;
  const sendRes = await fetch(sendUrl, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${freshbooksToken}`,
      "Content-Type": "application/json",
      "Api-Version": "alpha",
    },
    body: JSON.stringify({
      invoice: {
        status: 2
      }
    }),
  });
  const sendData = await sendRes.json();
  if (sendData.response?.errors) {
    console.error("❌ FreshBooks invoice send error:", JSON.stringify(sendData.response.errors, null, 2));
  } 

  const pdfUrl = `https://my.freshbooks.com/pdf/${invoiceId}`;
  console.log("✅ Invoice created:", invoiceId);
  console.log("📧 Invoice sent response:", sendData);
  console.log("📄 Invoice PDF URL:", pdfUrl);
  return { invoiceId, pdfUrl }; 
}

module.exports = { createAndSendInvoice };
