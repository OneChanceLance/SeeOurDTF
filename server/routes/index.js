const express = require('express');
require('../firebaseAdmin');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { admin } = require('../firebaseAdmin');
require('firebase-admin/storage');
const { getFirestore } = require('firebase-admin/firestore');
const { generateInvoice } = require('../controllers/invoiceController');
const db = getFirestore();


// === FIREBASE AUTH MIDDLEWARE ===
const verifyFirebaseToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Unauthorized: Missing token' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decodedToken = await admin.auth().verifyIdToken(token);
    req.user = decodedToken;
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(403).json({ message: 'Forbidden: Invalid token' });
  }
};

// === AUTH ROUTES ===

router.get('/test', (req, res) => {
  console.log('✅ GET /test');
  res.json({ message: 'API is working 🎉' });
});

router.get('/users', async (req, res) => {
  try {
    const { db } = require("../firebaseAdmin"); // or wherever your admin file is

const snapshot = await db.collection("users").get();
const users = snapshot.docs.map(doc => ({
  _id: doc.id,
  ...doc.data(),
}));
    res.json(users);
  } catch (err) {
    console.error("Error fetching users:", err);
    res.status(500).json({ message: "Failed to load users" });
  }
});

router.post('/login', async (req, res) => {
  console.log('✅ POST /login');
  const { email, password } = req.body;

  try {
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: 'Invalid credentials' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ message: 'Invalid credentials' });

    const token = jwt.sign(
      { id: user._id, email: user.email, isAdmin: user.isAdmin },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({ token });
  } catch (err) {
    console.error('❌ Route error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/signup', async (req, res) => {
  console.log('✅ POST /signup');
  const { firstName, lastName, email, password, discount = 0, isAdmin = false, phoneNumber = '', address = {} } = req.body;

  try {
    // Check if user already exists
    const snapshot = await db.collection("users").where("email", "==", email).get();
    if (!snapshot.empty) {
      return res.status(400).json({ message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = {
      firstName,
      lastName,
      email,
      password: hashedPassword,
      discount,
      isVerified: false,
      phoneNumber,
      address,
      createdAt: new Date(),
      role: 2
    };

    const docRef = await db.collection("users").add(newUser);
    res.status(201).json({ message: "User created successfully", userId: docRef.id });
  } catch (err) {
    console.error("❌ Signup error:", err);
    res.status(500).json({ message: "Error creating user" });
  }
});

// === ORDER ROUTES ===
router.post('/orders', async (req, res) => {
  console.log('✅ POST /orders');
  try {
    const order = {
      ...req.body,
      customerId: req.body.customerId || 'test-user',
      createdAt: new Date()
    };
    const docRef = await db.collection('orders').add(order);
    res.status(201).json({ message: 'Order placed!', orderId: docRef.id });
  } catch (err) {
    console.error('❌ Route error:', err);
    res.status(500).json({ message: 'Error creating order' });
  }
});
router.patch('/orders/:id', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  console.log(`⚙️ Updating order ${id} to status "${status}"`);

  try {
    await db.collection('orders').doc(id).update({ status });
    res.status(200).json({ success: true });
  } catch (err) {
    console.error('❌ Error updating order:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/orders', async (req, res) => {
  try {
    const snapshot = await db.collection('orders').orderBy('createdAt', 'desc').get();
    const orders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(orders);
  } catch (err) {
    console.error('❌ GET /orders error:', err);
    res.status(500).json({ message: 'Error fetching orders' });
  }
});

router.get('/customers/:uid', async (req, res) => {
  const uid = req.params.uid;
  try {
    const snapshot = await db.collection("users").doc(uid).get();
    if (!snapshot.exists) {
      return res.status(404).json({ message: "Customer not found" });
    }
    res.json({ _id: snapshot.id, ...snapshot.data() });
  } catch (err) {
    console.error("❌ Error fetching customer:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// === ADMIN ROUTES ===
router.get('/admin/orders', async (req, res) => {
  console.log('✅ GET /admin/orders');
  try {
    const snapshot = await db.collection('orders').orderBy('createdAt', 'desc').get();
    const orders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(orders);
  } catch (err) {
    res.status(500).json({ message: 'Error fetching all orders' });
  }
});

router.get('/api/:id', async (req, res) => {
  console.log(`✅ GET /api/${req.params.id}`);
  try {
    const { id } = req.params;
    const doc = await db.collection('orders').doc(id).get();
    if (!doc.exists) return res.status(404).json({ message: 'Order not found' });

    res.json({ id: doc.id, ...doc.data() });
  } catch (err) {
    console.error('❌ Route error:', err);
    res.status(500).json({ message: 'Error fetching order' });
  }
});

router.post('/submit-order', verifyFirebaseToken, async (req, res) => {
  console.log('✅ POST /submit-order');
  console.log('admin.storage:', typeof admin.storage === 'function' ? '✅ available' : '❌ undefined');
try {
  const testBucket = admin.storage().bucket();
console.log('admin.storage().bucket() =', testBucket);
} catch (e) {
  console.error('❌ Error accessing bucket:', e.message);
}
  const { customerId, images, chargedAmount, customerName } = req.body;

  if (!customerId || !images || !Array.isArray(images)) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  try {
    const preOrder = {
      ...req.body,
      images: [],
      status: "Pending",
      createdAt: new Date()
    };
    const docRef = await db.collection("orders").add(preOrder);

    const uploadedImages = await Promise.all(images.map(async (img) => {
      const base64 = typeof img === 'string' ? img : img.url;
      const imageData = base64?.includes(',') ? base64.split(',')[1] : base64;

      if (!imageData || typeof imageData !== 'string') return null;

      const buffer = Buffer.from(imageData, 'base64');
      const fileName = `images/${docRef.id}/${Date.now()}_${Math.random().toString(36).substr(2, 5)}.png`;
      const file = admin.storage().bucket().file(fileName);

      await file.save(buffer, {
        metadata: { contentType: 'image/png' }
      });

      const [url] = await file.getSignedUrl({
        action: 'read',
        expires: '03-01-2030'
      });

      return {
        url,
        width: img.width || 1,
        height: img.height || 1,
        inches: (img.width || 1) * (img.height || 1),
        quantity: img.quantity || 1
      };
    }));

    const filtered = uploadedImages.filter(Boolean);

    await db.collection("orders").doc(docRef.id).update({ images: filtered });

    try {
      const fullOrder = { ...preOrder, images: filtered, id: docRef.id };
      const invoiceUrl = await generateInvoice(fullOrder);
      await db.collection("orders").doc(docRef.id).update({ invoice: invoiceUrl });
      console.log("✅ Invoice generated and URL saved for order:", docRef.id);
    } catch (err) {
      console.error("⚠️ Failed to generate invoice:", err);
    }
    res.status(201).json({ message: "Order submitted and uploaded", orderId: docRef.id });
  } catch (err) {
    console.error("❌ /submit-order error:", err);
    res.status(500).json({ message: "Failed to process order" });
  }
});

router.post('/:id/invoice', async (req, res) => {
  try {
    const order = req.body; // ensure this includes full order info
    await generateInvoice(order);
    res.status(200).send({ message: 'Invoice generated and attached.' });
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: 'Invoice generation failed.' });
  }
});

module.exports = router;