
const { getFirestore } = require('firebase-admin/firestore');
const functions = require('firebase-functions');

const db = getFirestore();

// Example sendEmail function using Firestore extension
const sendOrderConfirmationEmail = async ({ to, subject, html }) => {
  // Start log
  console.log("📨 Preparing to send order confirmation email to:", to);
  try {
    const emailPayload = {
      to: Array.isArray(to) ? to : [to],
      message: {
        subject,
        html: html || `
          <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; background-color: #f9f9f9; border-radius: 6px;">
            <h2 style="color: #333;">Thanks for your order! 🎉</h2>
            <p style="color: #555;">Your order has been received and is being processed. We'll notify you as soon as it's ready to go.</p>
            <hr style="border: none; border-top: 1px solid #ddd;" />
            <p style="font-size: 14px; color: #888;">If you have any questions, reply to this email or contact us at cs@seeourdesigns.com.</p>
            <p style="font-size: 12px; color: #bbb;">— The See Our Designs Team</p>
          </div>
        `
      }
    };
    // Payload preview log
    console.log("📦 Email payload:", {
      to: Array.isArray(to) ? to : [to],
      message: {
        subject,
        html
      }
    });
    const emailRef = await db.collection('mail').add(emailPayload);
    // Success confirmation log (existing)
    console.log('✅ Email request queued in Firestore:', emailRef.id);
  } catch (error) {
    // Improved error output to include recipient
    console.error(`❌ Failed to queue email in Firestore for recipient(s) ${Array.isArray(to) ? to.join(', ') : to}:`, error);
  }
};

// Order completion email (sent when status moves to completed)
const sendOrderCompletionEmail = async ({ to, orderId }) => {
  console.log("📨 Preparing to send order completion email to:", to, 'for order', orderId);
  try {
    const subject = `Your See Our Designs order is complete!`;
    const html = `
      <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 640px; background-color: #f9f9f9; border-radius: 6px;">
        <h2 style="color: #333;">Your order is finished 🎉</h2>
        <p style="color: #555;">Thanks for choosing See Our Designs. Your order has been completed and is ready for pickup.</p>
        <p style="font-size: 14px; color: #888;">Questions? Reply to this email or contact us at cs@seeourdesigns.com.</p>
        <p style="font-size: 12px; color: #bbb;">— The See Our Designs Team</p>
      </div>
    `;
    const emailPayload = {
      to: Array.isArray(to) ? to : [to],
      message: { subject, html }
    };
    const emailRef = await db.collection('mail').add(emailPayload);
    console.log('✅ Completion email queued:', emailRef.id);
  } catch (error) {
    console.error(`❌ Failed to queue completion email for ${to}:`, error);
  }
};

module.exports = { sendOrderConfirmationEmail, sendOrderCompletionEmail };
