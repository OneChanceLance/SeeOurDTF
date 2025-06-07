// server/firebaseAdmin.js
const admin = require('firebase-admin');
const serviceAccount = require("./serviceAccountKey.json");

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    storageBucket: 'sodtf-fb.firebasestorage.app',
  });
  console.log('✅ Firebase initialized with storageBucket:', admin.app().options.storageBucket);
}

const db = admin.firestore();
module.exports = { admin, db };