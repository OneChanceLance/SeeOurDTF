// server/firebaseAdmin.js
const admin = require('firebase-admin');
const serviceAccount = require("./serviceAccountKey.json");

const projectId = serviceAccount.project_id || process.env.GCLOUD_PROJECT || process.env.FIREBASE_CONFIG?.projectId;
const databaseURL = projectId ? `https://${projectId}-default-rtdb.firebaseio.com` : undefined;

const forceProdFirestore = String(process.env.FORCE_FIRESTORE_PROD || process.env.USE_PROD_FIRESTORE || '').toLowerCase();
const shouldForceProd = ['true', '1', 'yes', 'on'].includes(forceProdFirestore);
if (shouldForceProd) {
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    console.log('ℹ️ FORCE_FIRESTORE_PROD enabled — ignoring Firestore emulator host %s', process.env.FIRESTORE_EMULATOR_HOST);
    delete process.env.FIRESTORE_EMULATOR_HOST;
  }
  if (process.env.FIREBASE_FIRESTORE_EMULATOR_ADDRESS) {
    delete process.env.FIREBASE_FIRESTORE_EMULATOR_ADDRESS;
  }
}

if (!admin.apps.length) {
  const initOptions = {
    credential: admin.credential.cert(serviceAccount),
    storageBucket: 'sodtf-fb.firebasestorage.app',
  };
  if (databaseURL) initOptions.databaseURL = databaseURL;
  admin.initializeApp(initOptions);
  console.log('✅ Firebase initialized with storageBucket:', admin.app().options.storageBucket, 'databaseURL:', initOptions.databaseURL || '(none)');
}

const db = admin.firestore();
const { FieldValue, Timestamp } = require('firebase-admin/firestore');

module.exports = { admin, db, FieldValue, Timestamp };
