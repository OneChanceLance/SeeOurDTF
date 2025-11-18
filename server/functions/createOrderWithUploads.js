// server/functions/createOrderWithUploads.js
// Cloud Function to create ShirtLab orders in Firebase (Firestore).

const functions = require('firebase-functions');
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

/**
 * Expected payload (same as ShirtLab orderPayload):
 * {
 *   first_name, last_name, company, phone, email,
 *   order_details, order_total, payment_status?, status?,
 *   items: [...], designs: [...]
 * }
 */

const createOrderWithUploads = functions.https.onRequest(async (req, res) => {
    // CORS preflight
    if (req.method === 'OPTIONS') {
        res.set('Access-Control-Allow-Origin', '*');
        res.set('Access-Control-Allow-Methods', 'POST,OPTIONS');
        res.set('Access-Control-Allow-Headers', 'Content-Type');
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

    if (!first_name || !last_name || !email) {
        res
            .status(400)
            .json({ error: 'first_name, last_name, and email are required.' });
        return;
    }

    try {
        const now = admin.firestore.FieldValue.serverTimestamp();
        const orderId = generateOrderId();

        await db
            .collection('shirtLabOrders')
            .doc(orderId)
            .set({
                order_id: orderId,
                first_name,
                last_name,
                company: company || null,
                phone: phone || '',
                items: Array.isArray(items) && items.length ? items : null,
                designs: Array.isArray(designs) && designs.length ? designs : null,
                order_details: order_details || null,
                email,
                payment_status:
                    typeof payment_status === 'boolean' ? payment_status : true,
                order_total: order_total ?? null,
                status: status || 'pending',
                created_at: now,
                updated_at: now,
            });

        res.set('Access-Control-Allow-Origin', '*');
        res.status(200).json({ ok: true });
    } catch (err) {
        console.error('[createOrderWithUploads] Firestore insert failed', err);
        res.status(500).json({ error: 'Failed to record order in Firebase.' });
    }
});

module.exports = {
    createOrderWithUploads,
};
