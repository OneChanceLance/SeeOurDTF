// invoiceGenerator.js
const PDFDocument = require('pdfkit');
const fs = require('fs');
const { admin } = require('../firebaseAdmin');


const path = require('path');


const bucket = admin.storage().bucket();

async function generateInvoice(order) {
  const { PassThrough } = require('stream');
  const uploadPath = `invoices/invoice_${order.id}.pdf`;
  const remoteFile = bucket.file(uploadPath);
  const passthroughStream = new PassThrough();
  const writeStream = remoteFile.createWriteStream({
    metadata: {
      contentType: 'application/pdf',
    },
  });

  const doc = new PDFDocument({ size: 'LETTER' });
  doc.pipe(passthroughStream);
  passthroughStream.pipe(writeStream);

  // Header & Contact
  doc.fontSize(20).text('SEE OUR DESIGNS', 50, 40);
  doc.fontSize(10)
     .text('See Our Designs', 400, 40)
     .text('313-801-2500', 400)
     .text('360 E Maple Suite M', 400)
     .text('Suite M', 400)
     .text('Troy, MI 48083', 400);

  // Invoice info
  const total = order.total ?? 0;
  const paid = order.amountPaid ?? 0;
  const dueAmount = total - paid;
  doc.fontSize(12)
     .text(`Billed To`, 50, 130).text(order.customerName, 50).text(order.businessName, 50)
     .text(`Date of Issue: ${order.dateIssued}`, 300, 130)
     .text(`Invoice Number: ${order.invoiceNumber}`, 300)
     .text(`Due Date: ${order.dueDate}`, 300)
     .fontSize(14)
     .text(`Amount Due (USD): $${dueAmount.toFixed(2)}`, 400, 180, { align: 'right' });

  doc.moveDown();

  // Add horizontal line
  doc.moveTo(50, doc.y + 10).lineTo(550, doc.y + 10).stroke();

  // Line items header
  doc.moveDown().fontSize(12);
  doc.text('Description', 50, doc.y + 20);
  doc.text('Rate', 300, doc.y);
  doc.text('Qty', 370, doc.y);
  doc.text('Line Total', 440, doc.y);

  doc.moveDown();

  const rate = order.rate ?? 0;
  const quantity = order.quantity ?? 0;
  const ccFee = order.ccFee ?? 0;

  // Line items details
  const lineDescription = `${quantity} image${quantity !== 1 ? 's' : ''} printed at $${rate.toFixed(2)} per`;
  doc.text(lineDescription, 50);
  doc.text(`$${rate.toFixed(2)}`, 300);
  doc.text(`${quantity}`, 370);
  doc.text(`$${(rate * quantity).toFixed(2)}`, 440);

  if (ccFee > 0) {
    doc.text('CC fee', 50);
    doc.text('$' + ccFee.toFixed(2), 440);
    doc.text('if paid by CC 3% fee', 60);
  }

  // Add horizontal line before totals
  doc.moveTo(50, doc.y + 10).lineTo(550, doc.y + 10).stroke();

  // Totals
  const subtotal = order.subtotal ?? rate * quantity;
  const paidAmount = order.amountPaid ?? 0;
  const tax = order.tax ?? 0;
  const totalCost = order.total ?? subtotal + tax;
  const due = totalCost - paidAmount;

  doc.fontSize(12);
  doc.text(`Subtotal: $${subtotal.toFixed(2)}`, 400, doc.y + 20, { align: 'right' });
  doc.text(`Tax: $${tax.toFixed(2)}`, 400, doc.y + 15, { align: 'right' });
  doc.text(`Total: $${totalCost.toFixed(2)}`, 400, doc.y + 15, { align: 'right' });
  doc.text(`Amount Paid: $${paidAmount.toFixed(2)}`, 400, doc.y + 15, { align: 'right' });
  doc.text(`Amount Due (USD): $${due.toFixed(2)}`, 400, doc.y + 15, { align: 'right' });

  doc.moveDown().text('Terms\nPlease make checks payable to: See Our Designs');

  doc.end();

  await new Promise((resolve, reject) => {
    writeStream.on('finish', resolve);
    writeStream.on('error', reject);
  });

  const [url] = await bucket.file(uploadPath).getSignedUrl({
    action: 'read',
    expires: '03-01-2030',
  });

  return url;
}
module.exports = { generateInvoice };