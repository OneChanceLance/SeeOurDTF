// utils/imageHelper.js

const { admin } = require('../firebaseAdmin'); // adjust path if needed
const db = require('../firebaseAdmin').db; // if you need to write back immediately, otherwise you can remove db usage here

/**
 * Takes an array of image objects (each with base64 or URL, width, height, quantity)
 * and the Firestore document ID, uploads each one to Storage,
 * then returns an array of { url, width, height, inches, quantity } objects.
 */
async function processImages(images, orderId) {
  const uploaded = await Promise.all(
    images.map(async (img) => {
      const base64 = typeof img === 'string' ? img : img.url;
      const imageData = base64.includes(',') ? base64.split(',')[1] : base64;
      if (!imageData) return null;

      const buffer = Buffer.from(imageData, 'base64');
      const fileName = `images/${orderId}/${Date.now()}_${Math.random()
        .toString(36)
        .substr(2, 5)}.png`;

      const file = admin.storage().bucket().file(fileName);
      await file.save(buffer, {
        metadata: { contentType: 'image/png' },
      });

      const [url] = await file.getSignedUrl({
        action: 'read',
        expires: '03-01-2030',
      });

      return {
        url,
        width: img.width || 1,
        height: img.height || 1,
        inches: (img.width || 1) * (img.height || 1),
        quantity: img.quantity || 1,
      };
    })
  );

  // Filter out any nulls (bad uploads)
  return uploaded.filter(Boolean);
}

module.exports = { processImages };