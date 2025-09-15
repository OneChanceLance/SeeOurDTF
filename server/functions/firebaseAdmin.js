// server/firebaseAdmin.js
const admin = require('firebase-admin');
const serviceAccount = require("./serviceAccountKey.json");

const projectId = serviceAccount.project_id || process.env.GCLOUD_PROJECT || process.env.FIREBASE_CONFIG?.projectId;
const databaseURL = projectId ? `https://${projectId}-default-rtdb.firebaseio.com` : undefined;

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
module.exports = { admin, db };
