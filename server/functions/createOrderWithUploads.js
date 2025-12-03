// server/functions/createOrderWithUploads.js
// Cloud Function to create ShirtLab orders in Firebase (Firestore).

const { onRequest } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');

function generateOrderId() {
    let id = '';
    for (let i = 0; i < 8; i += 1) {
        id += Math.floor(Math.random() * 10).toString();
    }
    return id;
}

if (!admin.apps.length) {
    admin.initializeApp();
}
const db = admin.firestore();

const normalizeString = (value, fallback = '') =>
  typeof value === 'string' ? value.trim() : fallback;

const normalizeArrayField = (value) => {
  if (!Array.isArray(value)) return null;
  return value
    .map((entry) => (typeof entry === 'string' ? entry.trim() : entry))
    .filter((entry) => entry !== undefined && entry !== null && entry !== '');
};

// Convert mixed ShirtLab fields (arrays, JSON strings, objects) into a flat string array.
const normalizeCollection = (value) => {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) {
    return value.flatMap((entry) => normalizeCollection(entry));
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      return normalizeCollection(parsed);
    } catch (_) {
      return trimmed
        .split(/\r?\n|[,;]/)
        .map((part) => part.trim())
        .filter(Boolean);
    }
  }
  if (typeof value === 'object') {
    return Object.entries(value).map(([key, val]) => {
      if (val === null || val === undefined || val === '') {
        return String(key);
      }
      if (typeof val === 'object') {
        try {
          return `${key}: ${JSON.stringify(val)}`;
        } catch (_) {
          return `${key}: [object]`;
        }
      }
      return `${key}: ${val}`;
    });
  }
  return [String(value)];
};

const escapeHtml = (value) =>
  String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const extractPreviewUrls = (designs) => {
  const flat = normalizeCollection(designs);
  const urls = [];

  flat.forEach((entry) => {
    if (typeof entry === 'string') {
      const trimmed = entry.trim();
      if (!trimmed) return;
      if (/^https?:\/\//i.test(trimmed)) {
        urls.push(trimmed);
        return;
      }
    }
  });

  return urls;
};

const normalizeItemsForEmail = (rawItems) => {
  const cards = [];
  const fallbackLines = [];

  if (Array.isArray(rawItems)) {
    rawItems.forEach((item, index) => {
      if (item && typeof item === 'object') {
        const shirt = item.shirt || {};
        const color = item.color || {};
        const name =
          shirt.name ||
          item.name ||
          `Item ${index + 1}`;
        const colorName =
          color.name ||
          color.id ||
          (typeof color === 'string' ? color : '');
        const size = item.size || '';
        const quantity =
          item.quantity !== undefined && item.quantity !== null
            ? Number(item.quantity)
            : undefined;

        const detailsParts = [];
        if (colorName) detailsParts.push(colorName);
        if (size) detailsParts.push(`Size ${size}`);
        if (Number.isFinite(quantity) && quantity > 0) {
          detailsParts.push(`Qty ${quantity}`);
        }

        const imgUrl =
          item.front_design_with_shirt_url ||
          item.front_design_without_shirt_url ||
          color.frontUrl ||
          color.front_url ||
          '';

        cards.push({
          name: name || `Item ${index + 1}`,
          details: detailsParts.join(' • '),
          imgUrl: imgUrl || null,
        });
      } else if (item !== undefined && item !== null && item !== '') {
        fallbackLines.push(String(item));
      }
    });
  } else if (rawItems) {
    fallbackLines.push(...normalizeCollection(rawItems));
  }

  return { cards, fallbackLines };
};

const buildShirtLabOrderEmailHtml = ({ firstName, orderId, items, previews }) => {
  const safeName = escapeHtml(firstName || 'there');
  const safeOrderId = escapeHtml(orderId || '');
  const { cards, fallbackLines } = normalizeItemsForEmail(items);
  const hasCards = cards.length > 0;
  const hasFallback = fallbackLines.length > 0;
  const hasPreviews = Array.isArray(previews) && previews.length > 0;

  const cardsHtml = hasCards
    ? cards
        .map((card) => {
          const imageSection = card.imgUrl
            ? `<div style="flex:0 0 96px;max-width:96px;border-radius:10px;overflow:hidden;border:1px solid #E5E7EB;background:#F9FAFB;margin-right:12px;">
      <img src="${escapeHtml(card.imgUrl)}" alt="Shirt preview" style="display:block;width:100%;height:auto;" />
    </div>`
            : '';
          return `<div style="display:flex;align-items:flex-start;margin-bottom:12px;">
    ${imageSection}
    <div style="flex:1;min-width:0;">
      <div style="font-size:14px;font-weight:600;color:#111827;margin-bottom:4px;">${escapeHtml(card.name)}</div>
      ${
        card.details
          ? `<div style="font-size:13px;color:#4B5563;line-height:1.5;">${escapeHtml(card.details)}</div>`
          : ''
      }
    </div>
  </div>`;
        })
        .join('\n')
    : '';

  const fallbackHtml = !hasCards && hasFallback
    ? `<ul style="margin:12px 0 16px 0;padding-left:20px;font-size:14px;color:#374151;">
  ${fallbackLines.map((line) => `<li style="margin-bottom:4px;">${escapeHtml(line)}</li>`).join('\n  ')}
</ul>`
    : '';

  const itemsHtml =
    cardsHtml ||
    fallbackHtml ||
    `<p style="margin:12px 0 16px 0;font-size:14px;color:#6B7280;">Item details were not included with this order.</p>`;

  const previewsHtml = hasPreviews
    ? `<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:12px;">
  ${previews
    .map(
      (url) =>
        `<div style="flex:0 1 150px;max-width:180px;border-radius:10px;overflow:hidden;border:1px solid #E5E7EB;background:#F9FAFB;">
      <img src="${escapeHtml(url)}" alt="Design preview" style="display:block;width:100%;height:auto;" />
    </div>`
    )
    .join('\n  ')}
</div>`
    : '';

  return `
  <div style="background:#f5f7fb;padding:32px 16px;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#111827;">
    <div style="max-width:680px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 10px 30px rgba(17, 24, 39, 0.08);">
      <div style="background:linear-gradient(135deg,#1f1b2e,#2a2650);padding:24px 20px;text-align:center;">
        <div style="font-size:22px;font-weight:700;color:#ffffff;letter-spacing:0.2px;">See Our Designs</div>
        <div style="margin-top:8px;font-size:13px;color:#cfd3e1;">Order Confirmation</div>
      </div>

      <div style="padding:24px 20px 12px 20px;">
        <p style="margin:0 0 8px 0;font-size:14px;color:#4B5563;">Hi ${safeName},</p>
        <p style="margin:0 0 8px 0;font-size:14px;color:#4B5563;">
          Thank you for shopping at <strong>See Our Designs</strong>.
          Your order number is <span style="font-weight:600;">#${safeOrderId}</span>.
        </p>
        <p style="margin:0;font-size:13px;color:#6B7280;">We’ve received your order and will start processing it right away.</p>
      </div>

      <div style="padding:12px 20px 8px 20px;">
        <h2 style="margin:0 0 6px 0;font-size:16px;color:#111827;">Items in your order</h2>
        ${itemsHtml}
      </div>

      ${hasPreviews
        ? `<div style="padding:0 20px 16px 20px;">
        <h3 style="margin:0 0 6px 0;font-size:15px;color:#111827;">Front previews</h3>
        <p style="margin:0 0 8px 0;font-size:13px;color:#6B7280;">Here are the front previews for your designs:</p>
        ${previewsHtml}
      </div>`
        : ''}

      <div style="padding:8px 20px 20px 20px;">
        <div style="border:1px dashed #E5E7EB;border-radius:12px;padding:12px 14px;background:#F9FAFB;font-size:13px;color:#4B5563;line-height:1.6;">
          If you have any questions about your order, reply to this email or contact us at
          <a href="mailto:cs@seeourdesigns.com" style="color:#6C5CE7;text-decoration:none;">cs@seeourdesigns.com</a>.
        </div>
      </div>

      <div style="background:#f3f5f9;padding:16px 20px;text-align:center;color:#9CA3AF;font-size:12px;">
        <div>Thank you again for choosing See Our Designs.</div>
      </div>
    </div>
  </div>
  `;
};

/**
 * Expected payload (same as ShirtLab orderPayload):
 * {
 *   first_name, last_name, company, phone, email,
 *   order_details, order_total, payment_status?, status?,
 *   items: [...], designs: [...]
 * }
 */

const createOrderWithUploads = onRequest(
  async (req, res) => {
    // CORS preflight
    if (req.method === 'OPTIONS') {
        res.set('Access-Control-Allow-Origin', '*');
        res.set('Access-Control-Allow-Methods', 'POST,OPTIONS');
        res.set('Access-Control-Allow-Headers', 'Content-Type, X-Shirtlab-Token, Authorization');
        res.status(200).send('ok');
        return;
    }

    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }

    const payload = req.body || {};
    const {
        first_name,
        last_name,
        company,
        phone,
        email,
        order_details,
        order_total,
        payment_status,
        status,
        items,
        designs,
    } = payload;

    const safeFirstName = normalizeString(first_name);
    const safeLastName = normalizeString(last_name);
    const safeEmail = normalizeString(email).toLowerCase();
    if (!safeFirstName || !safeLastName || !safeEmail) {
        res
            .status(400)
            .json({ error: 'first_name, last_name, and email are required.' });
        return;
    }

    try {
        const now = admin.firestore.FieldValue.serverTimestamp();
        const orderId = generateOrderId();
        const cleanedItems = normalizeArrayField(items);
        const cleanedDesigns = normalizeArrayField(designs);

        await db
            .collection('shirtLabOrders')
            .doc(orderId)
            .set({
                order_id: orderId,
                first_name: safeFirstName,
                last_name: safeLastName,
                company: normalizeString(company) || null,
                phone: normalizeString(phone),
                items: cleanedItems && cleanedItems.length ? cleanedItems : null,
                designs: cleanedDesigns && cleanedDesigns.length ? cleanedDesigns : null,
                order_details: normalizeString(order_details) || null,
                email: safeEmail,
                payment_status:
                    typeof payment_status === 'boolean' ? payment_status : true,
                order_total: typeof order_total === 'number' ? order_total : Number(order_total) || null,
                status: normalizeString(status) || 'pending',
                created_at: now,
                updated_at: now,
            });

        // Queue a confirmation email via the Firestore "mail" collection (used by the email extension).
        try {
            const subject = `Your See Our Designs order #${orderId}`;
            const previewUrls = extractPreviewUrls(cleanedDesigns || designs || []);
            const html = buildShirtLabOrderEmailHtml({
                firstName: safeFirstName,
                orderId,
                items: cleanedItems || items || [],
                previews: previewUrls,
            });

            await db.collection('mail').add({
                to: [safeEmail],
                message: {
                    subject,
                    html,
                },
            });
            console.log('[createOrderWithUploads] Queued confirmation email for', safeEmail, 'order', orderId);
        } catch (emailErr) {
            console.error('[createOrderWithUploads] Failed to queue confirmation email', emailErr);
        }

        res.set('Access-Control-Allow-Origin', '*');
        res.status(200).json({ ok: true });
    } catch (err) {
        console.error('[createOrderWithUploads] Firestore insert failed', err);
        res.status(500).json({ error: 'Failed to record order in Firebase.' });
    }
  }
);

module.exports = {
    createOrderWithUploads,
};
