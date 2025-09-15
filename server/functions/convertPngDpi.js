const { onRequest } = require("firebase-functions/v2/https");
const { admin } = require('./firebaseAdmin');
const { PNG } = require('pngjs');
const db = admin.firestore();

// Helper: parse a variety of input formats to a bucket + object path
function parsePath(input) {
  // Accept raw object paths like "orders/uid/file.png"
  if (typeof input === 'string' && !input.startsWith('gs://') && !input.startsWith('http')) {
    const bucket = admin.storage().bucket();
    return { bucket, path: input };
  }
  // gs://bucket/path
  if (input.startsWith('gs://')) {
    const u = new URL(input);
    const bucketName = u.host;
    const objectPath = u.pathname.replace(/^\//, '');
    const bucket = admin.storage().bucket(bucketName);
    return { bucket, path: objectPath };
  }
  // https://firebasestorage.googleapis.com/v0/b/<bucket>/o/<encodedPath>
  if (input.includes('firebasestorage.googleapis.com')) {
    try {
      const u = new URL(input);
      const parts = u.pathname.split('/');
      const bIndex = parts.indexOf('b');
      const oIndex = parts.indexOf('o');
      const bucketName = parts[bIndex + 1];
      const encodedPath = parts[oIndex + 1];
      const objectPath = decodeURIComponent(encodedPath || '');
      const bucket = admin.storage().bucket(bucketName);
      return { bucket, path: objectPath };
    } catch (_) { /* fallthrough */ }
  }
  throw new Error('Unsupported path/url format');
}

function dpiToPixelsPerMeter(dpi) {
  // 1 inch = 0.0254 meters
  return Math.round(dpi / 0.0254);
}

exports.convertPngDpi = onRequest({ timeoutSeconds: 540, memory: '1GiB' }, async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept');
  res.set('Access-Control-Max-Age', '3600');
  if (req.method === 'OPTIONS') return res.status(204).send('');
  if (req.method !== 'POST') return res.status(405).send('Method Not Allowed');

  // Normalize body: support application/json and text/plain JSON
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (_) { body = {}; }
  } else if (!body || typeof body !== 'object') {
    body = {};
  }

  // Verify Firebase ID token (from Authorization header OR body.idToken)
  const authHeader = req.headers.authorization || '';
  let idToken = null;
  if (authHeader.startsWith('Bearer ')) {
    idToken = authHeader.split('Bearer ')[1];
  }
  if (!idToken && body && typeof body.idToken === 'string') {
    idToken = body.idToken;
  }
  if (!idToken) {
    return res.status(401).json({ message: 'Unauthorized: Missing token' });
  }
  try {
    const decoded = await admin.auth().verifyIdToken(idToken);
    req.user = decoded;
  } catch (err) {
    console.error('Token verification failed:', err);
    return res.status(403).json({ message: 'Unauthorized: Invalid token' });
  }

  const { orderId, images, files, targetDpi = 300, deleteOriginal = true, replaceInPlace = false, updateOrder = true } = body || {};
  const fileInputs = Array.isArray(images) ? images : files;
  if (!Array.isArray(fileInputs) || fileInputs.length === 0) {
    return res.status(400).json({ message: 'images[] or files[] is required' });
  }

  const ppu = dpiToPixelsPerMeter(targetDpi);

  try {
    const results = [];
    for (const f of fileInputs) {
      const { bucket, path } = parsePath(typeof f === 'string' ? f : (f.path || f.url));
      const srcFile = bucket.file(path);
      const [buffer] = await srcFile.download();

      // Ensure PNG and inject pHYs
      const png = PNG.sync.read(buffer);
      png.ppuX = ppu;
      png.ppuY = ppu;
      png.physUnit = 1; // meters
      const outBuffer = PNG.sync.write(png);

      let destPath;
      if (replaceInPlace) {
        destPath = path;
      } else {
        const dot = path.lastIndexOf('.');
        const base = dot > -1 ? path.substring(0, dot) : path;
        const ext = dot > -1 ? path.substring(dot) : '.png';
        destPath = `${base}-300dpi${ext}`;
      }

      const destFile = bucket.file(destPath);
      await destFile.save(outBuffer, {
        metadata: { contentType: 'image/png', cacheControl: 'public, max-age=31536000, immutable' }
      });

      // Optionally delete original if not in-place
      if (deleteOriginal && !replaceInPlace && destPath !== path) {
        try { await srcFile.delete({ ignoreNotFound: true }); } catch (_) { }
      }

      // URL for client consumption (signed in prod, emulator URL locally)
      const bucketName = destFile.bucket.name;
      let url;
      if (process.env.FIREBASE_STORAGE_EMULATOR_HOST) {
        const host = `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}`;
        const encoded = encodeURIComponent(destPath);
        url = `${host}/v0/b/${bucketName}/o/${encoded}?alt=media`;
      } else {
        [url] = await destFile.getSignedUrl({ action: 'read', expires: '03-01-2035' });
      }
      results.push({ original: path, converted: destPath, url });
    }
    // Optionally update the order document with converted image URLs
    try {
      if (updateOrder && orderId) {
        const convertedUrls = results.map(r => r.url);
        const orderRef = db.collection('orders').doc(String(orderId));
        await orderRef.set({
          images: convertedUrls,
          sheets: {
            status: 'ready',
            urls: convertedUrls,
          },
        }, { merge: true });
      }
    } catch (updateErr) {
      console.error('Failed to update order document:', updateErr);
      // do not fail the whole request if Firestore update fails
    }
    return res.status(200).json({ results, dpi: targetDpi, orderUpdated: !!orderId, orderId });
  } catch (err) {
    console.error('convertPngDpi failed:', err);
    return res.status(500).json({ message: 'Conversion failed', error: String(err && err.message || err) });
  }
});
