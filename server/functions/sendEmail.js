
const { getFirestore } = require('firebase-admin/firestore');
const functions = require('firebase-functions');

const db = getFirestore();

const escapeHtml = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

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

const buildArtRequestReceivedEmail = ({
  customerName,
  requestId,
  submittedDate,
  requestDescription,
  requestPortalUrl,
}) => {
  const safeName = escapeHtml(customerName || 'Customer');
  const safeId = escapeHtml(requestId || '');
  const safeDate = escapeHtml(submittedDate || '');
  const safeUrl =
    requestPortalUrl || 'https://www.sodtf.com/profile/art';
  const descriptionHtml = requestDescription || '';

  return `<!DOCTYPE html>
<html lang="en" style="margin:0; padding:0;">
  <head>
    <meta charset="UTF-8" />
    <title>Art Service Request Received – See Our Designs</title>
  </head>
  <body style="margin:0; padding:0; background:#f1f2f6;">

    <table width="100%" cellspacing="0" cellpadding="0" style="background:#f1f2f6; padding:32px 12px;">
      <tr>
        <td align="center">

          <table width="640" cellspacing="0" cellpadding="0" style="max-width:640px; width:100%; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">

            <!-- Logo -->
            <tr>
              <td align="center" style="padding-bottom:20px;">
                <img src="https://www.sodtf.com/logo2.png" alt="See Our Designs" style="max-width:100px; display:block;" />
              </td>
            </tr>

            <!-- Main Card -->
            <tr>
              <td>
                <table width="100%" cellspacing="0" cellpadding="0" style="background:#fff; border-radius:14px; border:1px solid #d8dbe2; box-shadow:0 8px 20px rgba(15,23,42,0.08); overflow:hidden;">

                  <!-- Status Bar -->
                  <tr>
                    <td style="background:linear-gradient(90deg, rgb(148,201,64), rgb(121,165,52)); padding:10px 20px; color:#e5e7eb; font-size:11px; letter-spacing:0.12em; text-transform:uppercase; vertical-align:middle;">
                      <span style="opacity:0.8;">Art Request</span>
                      <span style="float:right; background:rgb(90,104,114); padding:3px 10px; border-radius:999px; font-weight:500; font-size:11px;">
                        Request Received
                      </span>
                    </td>
                  </tr>

                  <!-- Content -->
                  <tr>
                    <td style="padding:28px;">

                      <!-- Heading -->
                      <h1 style="margin:0 0 10px 0; font-size:22px; font-weight:650; color:rgb(90,104,114);">
                        We’ve received your art request, ${safeName}.
                      </h1>

                      <p style="margin:0 0 12px 0; font-size:13px; color:#6b7280; text-transform:uppercase; letter-spacing:0.11em;">
                        Request <span style="font-weight:600; color:rgb(90,104,114);">#${safeId}</span> · Submitted on ${safeDate}
                      </p>

                      <p style="margin:0 0 20px 0; font-size:14px; line-height:1.7; color:#4b5563;">
                        Our art team is reviewing your uploaded image and instructions.  
                        You'll receive another email with a quote as soon as your request has been evaluated.
                      </p>

                      <!-- Timeline -->
                      <table width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0 24px 0;">
                        <tr>
                          <td style="font-size:11px; color:#6b7280; text-transform:uppercase; letter-spacing:0.14em; padding-bottom:6px;">
                            Request Timeline
                          </td>
                        </tr>
                        <tr>
                          <td>
                            <div style="width:100%; background:#e5e7eb; height:6px; border-radius:999px; overflow:hidden; margin-bottom:6px;">
                              <div style="width:33.33%; height:6px; background:linear-gradient(90deg, rgb(90,104,114), rgb(148,201,64)); border-radius:999px;"></div>
                            </div>

                            <table width="100%" cellspacing="0" cellpadding="0">
                              <tr>
                                <td width="33.33%" align="left" style="font-size:11px; font-weight:600; color:rgb(90,104,114);">
                                  Request Submitted
                                </td>
                                <td width="33.33%" align="center" style="font-size:11px; font-weight:600; color:#9ca3af;">
                                  Quote Sent
                                </td>
                                <td width="33.33%" align="right" style="font-size:11px; font-weight:600; color:#9ca3af;">
                                  Artwork Completed
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                      </table>

                      <!-- CTA -->
                      <table cellspacing="0" cellpadding="0" style="margin-bottom:24px;">
                        <tr>
                          <td>
                            <a href="${safeUrl}" style="display:inline-block; background:rgb(90,104,114); color:#fff; font-size:14px; font-weight:600; text-decoration:none; padding:10px 24px; border-radius:999px;">
                              View Your Request
                            </a>
                          </td>
                        </tr>
                      </table>

                      <hr style="border:none; border-top:1px solid #e5e7eb; margin:16px 0;" />

                      <!-- Summary -->
                      <p style="margin:0 0 10px 0; font-size:12px; letter-spacing:0.16em; text-transform:uppercase; color:#6b7280;">
                        Request Summary
                      </p>

                      <table width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:12px;">
                        <tr>
                          <td style="font-size:13px; color:#374151; padding:4px 0;">Request ID</td>
                          <td style="font-size:13px; color:#111827; padding:4px 0; text-align:right; font-weight:500;">#${safeId}</td>
                        </tr>
                        <tr>
                          <td style="font-size:13px; color:#374151; padding:4px 0;">Submitted</td>
                          <td style="font-size:13px; color:#111827; padding:4px 0; text-align:right; font-weight:500;">${safeDate}</td>
                        </tr>
                        <tr>
                          <td style="font-size:13px; color:#374151; padding:4px 0;">Customer</td>
                          <td style="font-size:13px; color:#111827; padding:4px 0; text-align:right; font-weight:500;">${safeName}</td>
                        </tr>
                      </table>

                      <!-- Notes -->
                      <p style="margin:6px 0 4px 0; font-size:12px; color:#6b7280; letter-spacing:0.12em; text-transform:uppercase;">
                        Instructions Provided
                      </p>
                      <p style="margin:0 0 20px 0; font-size:13px; color:#4b5563; line-height:1.6;">
                        ${descriptionHtml}
                      </p>

                      <!-- Help box -->
                      <table width="100%" cellspacing="0" cellpadding="0">
                        <tr>
                          <td style="background:#f9fafb; border-radius:10px; border:1px solid #e5e7eb; padding:14px;">
                            <p style="margin:0 0 4px 0; font-size:13px; color:#111827; font-weight:600;">
                              Need help?
                            </p>
                            <p style="margin:0; font-size:13px; color:#4b5563;">
                              Reply to this email or contact us at 
                              <a href="mailto:cs@seeourdesigns.com" style="color:#111827; font-weight:600; text-decoration:none;">
                                cs@seeourdesigns.com
                              </a>.
                            </p>
                          </td>
                        </tr>
                      </table>

                    </td>
                  </tr>

                  <!-- Footer -->
                  <tr>
                    <td style="background:#f9fafb; padding:12px 20px; border-top:1px solid #e5e7eb;">
                      <p style="margin:0; font-size:11px; color:#9ca3af; text-align:center;">
                        © 2025 See Our Designs · Troy, Michigan
                      </p>
                    </td>
                  </tr>

                </table>
              </td>
            </tr>

            <!-- Global footer -->
            <tr>
              <td style="padding-top:16px;">
                <p style="margin:0; font-size:11px; color:#9ca3af; text-align:center;">
                  You’re receiving this email because an art request was submitted with this email address.
                </p>
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>

  </body>
</html>`;
};

// Order completion email (sent when status moves to completed)
const sendOrderCompletionEmail = async ({ to, orderId }) => {
  console.log("📨 Preparing to send order completion email to:", to, "for order", orderId);
  const recipientList = Array.isArray(to) ? to : [to];

  try {
    // --- Load order + user context so the email matches the frontend preview ---
    let orderData = null;
    let customerData = null;

    if (orderId) {
      const orderSnap = await db.collection("orders").doc(orderId).get();
      if (orderSnap.exists) {
        orderData = orderSnap.data();
      } else {
        console.warn("⚠️ Order not found while building completion email:", orderId);
      }
    }

    if (orderData && orderData.customerId) {
      const userSnap = await db.collection("users").doc(orderData.customerId).get();
      if (userSnap.exists) {
        customerData = userSnap.data();
      }
    }

    // --- Derive display fields (customer name, totals, items) ---
    const organizationName = (customerData?.freshbooksClientId?.organization || "").trim();
    const personalName = [
      customerData?.firstName || "",
      customerData?.lastName || "",
    ]
      .filter(Boolean)
      .join(" ")
      .trim();
    const customerName = organizationName || personalName || "Customer";

    // Use the send time as the completion date so "Completed on" reflects when this email was sent.
    const completionDate = new Date();
    const orderDate = completionDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

    const fullOrderId = orderId || "";
    const fallbackOrderNumber = "SOD-" + String(Date.now()).slice(-5);
    const orderNumber = fullOrderId ? String(fullOrderId).slice(0, 8) : fallbackOrderNumber;
    const orderUrl = fullOrderId
      ? `https://www.sodtf.com/profile/orders/${encodeURIComponent(fullOrderId)}`
      : "https://sodtf.com/profile/orders/demo";

    const subtotal = typeof orderData?.subtotal === "number" ? orderData.subtotal : 0;
    const total = typeof orderData?.total === "number" ? orderData.total : subtotal;
    const processing = Math.max(0, Number((total - subtotal).toFixed(2)));

    const itemsFromOrder =
      Array.isArray(orderData?.pictures) && orderData.pictures.length
        ? orderData.pictures
        : [];
    const rate = typeof orderData?.rate === "number" ? orderData.rate : Number(orderData?.rate) || 0;

    const items =
      itemsFromOrder.length > 0
        ? itemsFromOrder.map((p, index) => {
          const name = p?.name || `Artwork ${index + 1}`;
          const widthIn = Number(p?.widthIn ?? p?.width) || 0;
          const heightIn = Number(p?.heightIn ?? p?.height) || 0;
          const quantity = Math.max(1, Number(p?.quantity ?? p?.count) || 1);

          const dimensionLabel =
            widthIn && heightIn
              ? `${widthIn.toFixed(2)}" × ${heightIn.toFixed(2)}"`
              : "";
          const lineTotal =
            widthIn && heightIn && rate
              ? widthIn * heightIn * rate * quantity
              : 0;

          return {
            name,
            variant: dimensionLabel,
            quantity,
            lineTotal,
          };
        })
        : [
          {
            name: "Custom DTF Gang Sheet",
            variant: '22" × 60" · Full Color',
            quantity: 1,
            lineTotal: subtotal || 0,
          },
        ];

    const itemsRowsHtml = items
      .map((item) => {
        const name = item.name || "Custom DTF Item";
        const variant = item.variant || "";
        const quantity = typeof item.quantity === "number" ? item.quantity : 1;
        const totalValue =
          typeof item.lineTotal === "number" ? item.lineTotal.toFixed(2) : "0.00";
        return `
                        <tr>
                          <td style="padding:10px 12px; font-size:13px; color:#111827; border-bottom:1px solid #f3f4f6;">
                            <div style="font-weight:500;">${name}</div>
                            ${variant
            ? `<div style="font-size:12px; color:#6b7280; margin-top:2px;">${variant}</div>`
            : ""
          }
                          </td>
                          <td align="center" style="padding:10px 8px; font-size:13px; color:#374151; border-bottom:1px solid #f3f4f6;">
                            ${quantity}
                          </td>
                          <td align="right" style="padding:10px 12px; font-size:13px; color:#111827; font-weight:500; border-bottom:1px solid #f3f4f6;">
                            $${totalValue}
                          </td>
                        </tr>`;
      })
      .join("");

    const subtotalValue = subtotal.toFixed(2);
    const processingValue = processing.toFixed(2);
    const totalValue = total.toFixed(2);

    const subject = `Your See Our Designs order is complete!`;
    const html = `
      <!DOCTYPE html>
<html lang="en" style="margin:0; padding:0;">
  <head>
    <meta charset="UTF-8" />
    <title>Order Completed – See Our Designs</title>
  </head>
  <body style="margin:0; padding:0; background:#f1f2f6;">
    <!-- Full-width background wrapper -->
    <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background:#f1f2f6; padding:32px 12px;">
      <tr>
        <td align="center">
          <!-- Main container -->
          <table width="640" border="0" cellspacing="0" cellpadding="0" style="max-width:640px; width:100%; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">

            <!-- Top logo / header -->
            <tr>
              <td style="padding:0 0 20px 0;" align="center">
                <img src="https://www.sodtf.com/static/media/sodtf%20logo%20dark%20stacked.31c245b9a577db207ca1.png" alt="See Our Designs" style="max-width:150px; height:auto; display:block;" />
              </td>
            </tr>

            <!-- Card -->
            <tr>
              <td>
                <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background:#ffffff; border-radius:14px; border:1px solid #d8dbe2; box-shadow:0 8px 20px rgba(15,23,42,0.08); overflow:hidden;">

                  <!-- Status strip -->
                  <tr>
                    <td style="background: linear-gradient(90deg, rgb(148,201,64), rgb(121,165,52)); padding:10px 20px; color:#e5e7eb; font-size:11px; letter-spacing:0.12em; text-transform:uppercase;">
                      <span style="opacity:0.8;">Order Status</span>
                      <span style="float:right; background:rgb(90, 104, 114); padding:3px 10px; border-radius:999px; font-weight:500; font-size:11px;">
                        Completed
                      </span>
                    </td>
                  </tr>

                  <!-- Main content -->
                  <tr>
                    <td style="padding:28px 28px 24px 28px;">

                      <!-- Greeting + info -->
                      <h1 style="margin:0 0 8px 0; font-size:22px; color:rgb(90, 104, 114); font-weight:650;">
                        Thank you, ${customerName}!
                      </h1>
                      <p style="margin:0 0 6px 0; font-size:13px; color:#6b7280; text-transform:uppercase; letter-spacing:0.11em;">
                        Order <span style="font-weight:600; color:rgb(90, 104, 114);">#${orderNumber}</span> · Completed on ${orderDate}
                      </p>

                      <p style="margin:16px 0 20px 0; font-size:14px; line-height:1.7; color:#4b5563;">
                        Your DTF order has been printed, packed, and is ready for in-person pickup at our store.
                        Below you’ll find a summary of your order and the pickup details. If anything doesn’t look right, just reply to this email and we’ll help you out.
                      </p>

                      <!-- Order timeline -->
                      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin:20px 0 24px 0;">
                        <tr>
                          <td style="font-size:11px; color:#6b7280; text-transform:uppercase; letter-spacing:0.14em; padding-bottom:6px;">
                            Order Timeline
                          </td>
                        </tr>
                        <tr>
                          <td>
                            <!-- Progress bar -->
                            <div style="width:100%; background:#e5e7eb; border-radius:999px; height:6px; overflow:hidden; margin-bottom:6px;">
                              <!-- 100% filled because this is a completion email -->
                              <div style="width:100%; height:6px; border-radius:999px; background:linear-gradient(90deg,rgb(90, 104, 114),rgb(148, 201, 64));"></div>
                            </div>

                            <!-- Step labels -->
                            <table width="100%" border="0" cellspacing="0" cellpadding="0">
                              <tr>
                                <td width="33.33%" align="left" style="font-size:11px; color:rgb(90, 104, 114); font-weight:600;">
                                  Placed
                                </td>
                                <td width="33.33%" align="center" style="font-size:11px; color:rgb(90, 104, 114); font-weight:600;">
                                  In Production
                                </td>
                                <td width="33.33%" align="right" style="font-size:11px; color:rgb(90, 104, 114); font-weight:600;">
                                  Ready for Pickup
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                      </table>

                      <!-- Call to action -->
                      <table border="0" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;">
                        <tr>
                          <td>
                            <a href="${orderUrl}"
                               style="display:inline-block; background:rgb(90, 104, 114); color:#ffffff; font-size:14px; font-weight:600; text-decoration:none; padding:10px 22px; border-radius:999px; border:1px solid rgb(90, 104, 114);">
                              View Your Order
                            </a>
                          </td>
                        </tr>
                      </table>

                      <!-- Divider -->
                      <hr style="border:none; border-top:1px solid #e5e7eb; margin:16px 0 20px 0;" />

                      <!-- Order details header -->
                      <p style="margin:0 0 10px 0; font-size:12px; color:#6b7280; letter-spacing:0.16em; text-transform:uppercase;">
                        Order Summary
                      </p>

                      <!-- Order details block -->
                      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="border-collapse:collapse; margin-bottom:12px;">
                        <tr>
                          <td style="font-size:13px; color:#374151; padding:4px 0; width:40%;">Order number</td>
                          <td style="font-size:13px; color:#111827; padding:4px 0; text-align:right; font-weight:500;">
                            #${orderNumber}
                          </td>
                        </tr>
                        <tr>
                          <td style="font-size:13px; color:#374151; padding:4px 0;">Order date</td>
                          <td style="font-size:13px; color:#111827; padding:4px 0; text-align:right; font-weight:500;">
                            ${orderDate}
                          </td>
                        </tr>
                        <tr>
                          <td style="font-size:13px; color:#374151; padding:4px 0;">Customer</td>
                          <td style="font-size:13px; color:#111827; padding:4px 0; text-align:right; font-weight:500;">
                            ${customerName}
                          </td>
                        </tr>
                      </table>

                      <!-- Items table -->
                      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="border-collapse:collapse; margin:12px 0 18px 0; border:1px solid #e5e7eb; border-radius:10px; overflow:hidden;">
                        <tr style="background:#f9fafb;">
                          <th align="left" style="padding:10px 12px; font-size:12px; color:#6b7280; text-transform:uppercase; letter-spacing:0.12em; border-bottom:1px solid #e5e7eb;">
                            Item
                          </th>
                          <th align="center" style="padding:10px 8px; font-size:12px; color:#6b7280; text-transform:uppercase; letter-spacing:0.12em; border-bottom:1px solid #e5e7eb;">
                            Qty
                          </th>
                          <th align="right" style="padding:10px 12px; font-size:12px; color:#6b7280; text-transform:uppercase; letter-spacing:0.12em; border-bottom:1px solid #e5e7eb;">
                            Total
                          </th>
                        </tr>
                        ${itemsRowsHtml}
                      </table>

                      <!-- Totals -->
                      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="border-collapse:collapse; margin-bottom:18px;">
                        <tr>
                          <td style="font-size:13px; color:#6b7280; padding:2px 0;">Subtotal</td>
                          <td style="font-size:13px; color:#111827; padding:2px 0; text-align:right;">$${subtotalValue}</td>
                        </tr>
                        <tr>
                          <td style="font-size:13px; color:#6b7280; padding:2px 0;">Processing</td>
                          <td style="font-size:13px; color:#111827; padding:2px 0; text-align:right;">$${processingValue}</td>
                        </tr>
                        <tr>
                          <td style="font-size:13px; color:#111827; padding:8px 0; font-weight:600; border-top:1px solid #e5e7eb;">
                            Total
                          </td>
                          <td style="font-size:16px; color:#111827; padding:8px 0; text-align:right; font-weight:700; border-top:1px solid #e5e7eb;">
                            $${totalValue}
                          </td>
                        </tr>
                      </table>

                      <!-- Pickup details -->
                      <p style="margin:0 0 8px 0; font-size:12px; color:#6b7280; letter-spacing:0.14em; text-transform:uppercase;">
                        Pickup Details
                      </p>
                      <p style="margin:0 0 6px 0; font-size:13px; color:#4b5563; line-height:1.6;">
                        Pickup location:<br/>
                        <span style="font-weight:500; color:#111827;">See Our Designs</span><br/>
                        360 E Maple Rd, Suite M <br/>
                        Troy, MI 48083
                      </p>
                      <p style="margin:0 0 10px 0; font-size:13px; color:#4b5563; line-height:1.6;">
                        Pickup hours: <span style="font-weight:500; color:#111827;">Mon–Fri • 9 AM – 5 PM</span>
                      </p>

                      <!-- Info box -->
                      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin:18px 0 0 0;">
                        <tr>
                          <td style="background:#f9fafb; border-radius:10px; border:1px solid #e5e7eb; padding:14px 14px 12px 14px;">
                            <p style="margin:0 0 4px 0; font-size:13px; color:#111827; font-weight:600;">
                              Need help with your order?
                            </p>
                            <p style="margin:0; font-size:13px; color:#4b5563; line-height:1.6;">
                              Just reply to this email or contact us at
                              <a href="mailto:cs@seeourdesigns.com" style="color:#111827; font-weight:600; text-decoration:none;">
                                cs@seeourdesigns.com
                              </a>.
                              Please include your order number so we can assist you faster.
                            </p>
                          </td>
                        </tr>
                      </table>

                    </td>
                  </tr>

                  <!-- Footer strip inside card -->
                  <tr>
                    <td style="padding:12px 20px 16px 20px; background:#f9fafb; border-top:1px solid #e5e7eb;">
                      <p style="margin:0; font-size:11px; color:#9ca3af; text-align:center; line-height:1.6;">
                        © ${new Date().getFullYear()} See Our Designs · Troy, Michigan<br/>
                      </p>
                    </td>
                  </tr>

                </table>
              </td>
            </tr>

            <!-- Global footer -->
            <tr>
              <td style="padding-top:16px;">
                <p style="margin:0; font-size:11px; color:#9ca3af; text-align:center; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
                  You’re receiving this email because you placed an order with See Our Designs.
                  If this wasn’t you, please contact
                  <a href="mailto:cs@seeourdesigns.com" style="color:#6b7280; text-decoration:underline;">support</a>.
                </p>
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
    `;

    const emailPayload = {
      to: recipientList,
      message: { subject, html },
    };
    const emailRef = await db.collection("mail").add(emailPayload);
    console.log("✅ Completion email queued:", emailRef.id);
  } catch (error) {
    console.error(`❌ Failed to queue completion email for ${recipientList.join(", ")}:`, error);
  }
};

const sendEmailVerificationEmail = async ({
  to,
  displayName,
  verificationLink,
  subject = "Verify your SODTF account",
  from = "cs@seeourdesigns.com",
}) => {
  try {
    const safeName = (displayName || '').replace(/[<>]/g, '');
    const greetingName = safeName || 'there';
    const html = `
<!DOCTYPE html>
<html lang="en" style="margin:0; padding:0;">
  <head>
    <meta charset="UTF-8" />
    <title>Verify Your Email – See Our Designs</title>
  </head>
  <body style="margin:0; padding:0; background:#f1f2f6;">
    <!-- Full-width background wrapper -->
    <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background:#f1f2f6; padding:32px 12px;">
      <tr>
        <td align="center">
          <!-- Main container -->
          <table width="640" border="0" cellspacing="0" cellpadding="0" style="max-width:640px; width:100%; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">

            <!-- Top logo / header -->
            <tr>
              <td style="padding:0 0 20px 0;" align="center">
                <img src="https://www.sodtf.com/static/media/sodtf%20logo%20dark%20stacked.31c245b9a577db207ca1.png" alt="See Our Designs" style="max-width:150px; height:auto; display:block;" />
              </td>
            </tr>

            <!-- Card -->
            <tr>
              <td>
                <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background:#ffffff; border-radius:14px; border:1px solid #d8dbe2; box-shadow:0 8px 20px rgba(15,23,42,0.08); overflow:hidden;">

                  <!-- Status strip -->
                  <tr>
                    <td style="background: linear-gradient(90deg, rgb(148,201,64), rgb(121,165,52)); padding:10px 28px; color:#e5e7eb; font-size:11px; letter-spacing:0.12em; text-transform:uppercase;">
                      <span style="opacity:1; line-height: 20px; display:inline-block;">
                        Account Status
                      </span>
                      <span style="float:right; background:rgb(90, 104, 114); padding:3px 10px; border-radius:999px; font-weight:500; font-size:11px;">
                        Action Required
                      </span>
                    </td>
                  </tr>

                  <!-- Main content -->
                  <tr>
                    <td style="padding:28px 28px 24px 28px;">

                      <!-- Heading -->
                      <h1 style="margin:0 0 8px 0; font-size:22px; color:rgb(90, 104, 114); font-weight:650;">
                        Verify your email address
                      </h1>

                      <p style="margin:0 0 12px 0; font-size:14px; color:#4b5563; line-height:1.7;">
                        Hi ${greetingName},<br/>
                        Thanks for creating an account with See Our Designs. Before you can place orders and access your account, we just need to confirm that this email address belongs to you.
                      </p>

                      <p style="margin:0 0 20px 0; font-size:13px; color:#6b7280; line-height:1.6;">
                        Please click the button below to verify your email.
                      </p>

                      <!-- CTA button -->
                      <table border="0" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;">
                        <tr>
                          <td>
                            <a href="${verificationLink}"
                               style="display:inline-block; background:rgb(90, 104, 114); color:#ffffff; font-size:14px; font-weight:600; text-decoration:none; padding:10px 26px; border-radius:999px; border:1px solid rgb(90, 104, 114);">
                              Verify Email Address
                            </a>
                          </td>
                        </tr>
                      </table>

                      <!-- Fallback link -->
                      <p style="margin:0 0 18px 0; font-size:12px; color:#6b7280; line-height:1.6;">
                        If the button doesn’t work, copy and paste this link into your browser:
                        <br/>
                        <span style="word-break:break-all; color:#4b5563;">
                          ${verificationLink}
                        </span>
                      </p>

                      <!-- Expiry / security note -->
                      <p style="margin:0 0 18px 0; font-size:12px; color:#9ca3af; line-height:1.6;">
                        For security, this link may expire after a short time. If it does, you can request a new verification link from your account sign-in page.
                      </p>

                      <!-- Info box -->
                      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin:18px 0 0 0;">
                        <tr>
                          <td style="background:#f9fafb; border-radius:10px; border:1px solid #e5e7eb; padding:14px 14px 12px 14px;">
                            <p style="margin:0 0 4px 0; font-size:13px; color:#111827; font-weight:600;">
                              Didn’t create this account?
                            </p>
                            <p style="margin:0; font-size:13px; color:#4b5563; line-height:1.6;">
                              If you didn’t sign up for See Our Designs, you can safely ignore this email or contact us at 
                              <a href="mailto:cs@seeourdesigns.com" style="color:#111827; font-weight:600; text-decoration:none;">
                                cs@seeourdesigns.com
                              </a>.
                            </p>
                          </td>
                        </tr>
                      </table>

                    </td>
                  </tr>

                  <!-- Footer strip inside card -->
                  <tr>
                    <td style="padding:12px 20px 16px 20px; background:#f9fafb; border-top:1px solid #e5e7eb;">
                      <p style="margin:0; font-size:11px; color:#9ca3af; text-align:center; line-height:1.6;">
                        © 2025 See Our Designs · Troy, Michigan<br/>
                      </p>
                    </td>
                  </tr>

                </table>
              </td>
            </tr>

            <!-- Global footer -->
            <tr>
              <td style="padding-top:16px;">
                <p style="margin:0; font-size:11px; color:#9ca3af; text-align:center; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
                  You’re receiving this email because someone used this address to sign up for a See Our Designs account.
                  If this wasn’t you, please ignore this email or contact 
                  <a href="mailto:cs@seeourdesigns.com" style="color:#6b7280; text-decoration:underline;">support</a>.
                </p>
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
    `;
    const emailPayload = {
      to: Array.isArray(to) ? to : [to],
      message: {
        subject,
        html,
      },
    };
    if (from) {
      emailPayload.from = from;
    }
    const emailRef = await db.collection('mail').add(emailPayload);
    console.log('✅ Verification email queued:', emailRef.id);
  } catch (error) {
    console.error(`❌ Failed to queue verification email for ${to}:`, error);
    throw error;
  }
};

module.exports = {
  sendOrderConfirmationEmail,
  sendOrderCompletionEmail,
  sendEmailVerificationEmail,
  buildArtRequestReceivedEmail,
};
