const { admin } = require('../firebaseAdmin');
const { PNG } = require('pngjs');
const { packRects } = require('./sheetPacking');

// Optional dependency: Canvas implementation. Prefer @napi-rs/canvas for serverless
let createCanvas, loadImage;
try {
  ({ createCanvas, loadImage } = require('@napi-rs/canvas'));
} catch (e) {
  try {
    ({ createCanvas, loadImage } = require('canvas'));
  } catch (_) {
    // Defer throwing until first use so other functions can still deploy
  }
}

const DPI = 300; // pixels per inch
const SHEET_WIDTH_IN = 22;
const SHEET_HEIGHT_IN = 72;
const GAP = 225; // px
const PAGE_WIDTH = SHEET_WIDTH_IN * DPI;
const PAGE_HEIGHT = SHEET_HEIGHT_IN * DPI;

function ensureCanvasAvailable() {
  if (!createCanvas || !loadImage) {
    throw new Error('Server-side sheet generation requires a Canvas lib. Please add @napi-rs/canvas (recommended) or node-canvas.');
  }
}

function decodeDataUrl(dataUrl) {
  const comma = dataUrl.indexOf(',');
  const meta = dataUrl.slice(0, comma);
  const base64 = /;base64/i.test(meta);
  const data = dataUrl.slice(comma + 1);
  const buf = base64 ? Buffer.from(data, 'base64') : Buffer.from(decodeURIComponent(data), 'utf8');
  return buf;
}

async function saveBufferToStorage({ path, buffer, contentType = 'image/png' }) {
  const bucket = admin.storage().bucket();
  const file = bucket.file(path);
  await file.save(buffer, { metadata: { contentType, cacheControl: 'public, max-age=31536000, immutable' } });
  const bucketName = bucket.name;
  if (process.env.FIREBASE_STORAGE_EMULATOR_HOST) {
    const host = `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}`; // e.g., 127.0.0.1:9199
    const encoded = encodeURIComponent(path);
    const url = `${host}/v0/b/${bucketName}/o/${encoded}?alt=media`;
    return { path, url };
  } else {
    const [url] = await file.getSignedUrl({ action: 'read', expires: '03-01-2035' });
    return { path, url };
  }
}

async function resolvePictureToBuffer(pic) {
  // Supports data:, gs://, and https Firebase URLs
  const src = pic?.file || pic?.url || pic?.src;
  if (!src) throw new Error('Picture missing file/url/src');
  if (src.startsWith('data:')) return decodeDataUrl(src);

  // Firebase Storage URL or gs://
  let bucket = admin.storage().bucket();
  let objectPath = null;
  if (src.startsWith('gs://')) {
    const u = new URL(src);
    bucket = admin.storage().bucket(u.host);
    objectPath = u.pathname.replace(/^\//, '');
  } else if (src.includes('firebasestorage.googleapis.com')) {
    try {
      const u = new URL(src);
      const parts = u.pathname.split('/');
      const bIndex = parts.indexOf('b');
      const oIndex = parts.indexOf('o');
      const bucketName = parts[bIndex + 1];
      const encodedPath = parts[oIndex + 1];
      objectPath = decodeURIComponent(encodedPath || '');
      bucket = admin.storage().bucket(bucketName);
    } catch (_) { /* ignore */ }
  }
  if (!objectPath) throw new Error('Unsupported picture URL, expected data: or Firebase Storage');
  const [buf] = await bucket.file(objectPath).download();
  return buf;
}

async function ensurePicturesInStorage({ uid, pictures }) {
  // Returns array with { path, widthIn, heightIn, quantity, name }
  const out = [];
  for (let i = 0; i < (pictures || []).length; i++) {
    const pic = pictures[i];
    let name = pic.name || null;
    const widthIn = Number(pic.widthIn) || 0;
    const heightIn = Number(pic.heightIn) || 0;
    const quantity = Math.max(1, Number(pic.quantity) || 1);
    let storagePath = null;

    const file = pic.file || pic.url || pic.src;
    if (typeof file === 'string' && (file.startsWith('gs://') || file.includes('firebasestorage.googleapis.com'))) {
      // Already in Firebase Storage
      // Extract object path only (gs://bucket/path OR https URL parsed below)
      if (file.startsWith('gs://')) {
        const u = new URL(file);
        storagePath = u.pathname.replace(/^\//, '');
        if (!name) name = storagePath.split('/').pop();
      } else {
        const u = new URL(file);
        const parts = u.pathname.split('/');
        const oIndex = parts.indexOf('o');
        const encodedPath = parts[oIndex + 1];
        storagePath = decodeURIComponent(encodedPath || '');
        if (!name) name = (storagePath.split('/').pop()) || null;
      }
    } else if (typeof file === 'string' && file.startsWith('data:')) {
      // Save data URL to Storage
      const buf = decodeDataUrl(file);
      const safeName = (name || `image_${i}.png`).replace(/\s+/g, '_');
      const path = `pictures/${uid}/${Date.now()}_${i}_${safeName}`;
      await saveBufferToStorage({ path, buffer: buf, contentType: 'image/png' });
      storagePath = path;
    } else {
      // Attempt to download and reupload
      const buf = await resolvePictureToBuffer(pic);
      const safeName = (name || `image_${i}.png`).replace(/\s+/g, '_');
      const path = `pictures/${uid}/${Date.now()}_${i}_${safeName}`;
      await saveBufferToStorage({ path, buffer: buf, contentType: 'image/png' });
      storagePath = path;
    }

    out.push({ path: storagePath, widthIn, heightIn, quantity, name: name || `image_${i}.png` });
  }
  return out;
}

function dpiToPixelsPerMeter(dpi = 300) { return Math.round(dpi / 0.0254); }

async function renderAndSaveSheets({ uid, orderId, packedBins, imageIndex, imagesMeta, targetDpi = 300 }) {
  ensureCanvasAvailable();
  const ppu = dpiToPixelsPerMeter(targetDpi);
  const bucket = admin.storage().bucket();
  const results = [];

  // Cache images by storage path
  const imgCache = new Map();

  async function loadImageFromStoragePath(path) {
    if (imgCache.has(path)) return imgCache.get(path);
    const [buf] = await bucket.file(path).download();
    const img = await loadImage(buf);
    imgCache.set(path, img);
    return img;
  }

  for (let b = 0; b < packedBins.length; b++) {
    const bin = packedBins[b];
    const canvas = createCanvas(PAGE_WIDTH, PAGE_HEIGHT);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);

    let maxY = 0;
    for (const r of bin.rects) {
      const md = imagesMeta[imageIndex.get(r.data.idx)];
      const img = await loadImageFromStoragePath(md.path);
      if (r.rot) {
        ctx.save();
        ctx.translate(r.x + r.height, r.y);
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(img, 0, 0, r.height, r.width);
        ctx.restore();
      } else {
        ctx.drawImage(img, r.x, r.y, r.width, r.height);
      }
      maxY = Math.max(maxY, r.y + r.height);
    }

    // Trim to maxY
    const trimmed = createCanvas(PAGE_WIDTH, Math.max(1, maxY));
    const tctx = trimmed.getContext('2d');
    tctx.drawImage(canvas, 0, 0, PAGE_WIDTH, maxY, 0, 0, PAGE_WIDTH, maxY);

    // Encode PNG
    const raw = trimmed.toBuffer('image/png');
    // Inject pHYs DPI metadata
    const png = PNG.sync.read(raw);
    png.ppuX = ppu; png.ppuY = ppu; png.physUnit = 1;
    const outBuf = PNG.sync.write(png);

    const destPath = `orders/${uid}/${orderId}_sheet_${String(b + 1).padStart(3, '0')}.png`;
    await bucket.file(destPath).save(outBuf, { metadata: { contentType: 'image/png', cacheControl: 'public, max-age=31536000, immutable' } });
    const bucketName = bucket.name;
    if (process.env.FIREBASE_STORAGE_EMULATOR_HOST) {
      const host = `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}`;
      const encoded = encodeURIComponent(destPath);
      const url = `${host}/v0/b/${bucketName}/o/${encoded}?alt=media`;
      results.push({ path: destPath, url });
    } else {
      const [url] = await bucket.file(destPath).getSignedUrl({ action: 'read', expires: '03-01-2035' });
      results.push({ path: destPath, url });
    }
  }
  return results;
}

async function generateSheetsServerSide({ uid, orderId, pictures, allowRotation = true }) {
  // 1) Ensure all pictures are in Storage
  const imagesMeta = await ensurePicturesInStorage({ uid, pictures });

  // 2) Expand by quantity and build rects
  const rects = [];
  const indexMap = new Map(); // rect.data.idx => imagesMeta index
  let cursor = 0;
  imagesMeta.forEach((m, idx) => {
    const w = Math.round((Number(m.widthIn) || 0) * DPI);
    const h = Math.round((Number(m.heightIn) || 0) * DPI);
    const q = Math.max(1, Number(m.quantity) || 1);
    for (let i = 0; i < q; i++) {
      rects.push({ width: w, height: h, data: { idx: cursor } });
      indexMap.set(cursor, idx);
      cursor++;
    }
  });

  // 3) Pack
  const bins = packRects(rects, PAGE_WIDTH, PAGE_HEIGHT, GAP, allowRotation);

  // 4) Render and save to Storage
  const sheetResults = await renderAndSaveSheets({ uid, orderId, packedBins: bins, imageIndex: indexMap, imagesMeta, targetDpi: 300 });

  // 5) Compute grouped quantities so downstream consumers can see duplicate sheets
  const signatureToGroup = new Map();
  const groupedSheets = [];
  bins.forEach((bin, idx) => {
    const rectSignatureParts = (bin.rects || []).map((r) => {
      const metaIdx = indexMap.get(r.data.idx);
      const meta = imagesMeta[metaIdx] || {};
      const sourceKey = meta.path || meta.name || `idx_${metaIdx}`;
      return `${sourceKey}|${r.x}|${r.y}|${r.width}|${r.height}|${r.rot ? 1 : 0}`;
    }).sort();
    const signature = rectSignatureParts.join('||');
    let group = signatureToGroup.get(signature);
    if (!group) {
      group = { indexes: [], quantity: 0 };
      signatureToGroup.set(signature, group);
      groupedSheets.push(group);
    }
    group.quantity += 1;
    group.indexes.push(idx);
  });

  const sheetGroups = groupedSheets.map((group) => {
    const primaryIndex = group.indexes[0];
    const primary = sheetResults[primaryIndex] || {};
    const quantity = Math.max(1, Number(group.quantity) || 1);
    return {
      url: primary.url,
      path: primary.path,
      quantity,
      count: quantity,
    };
  });

  // Return the generated sheet URLs, grouped quantity metadata, and stored picture metadata (paths and sizing)
  return { sheets: sheetResults, sheetGroups, picturesMeta: imagesMeta };
}

module.exports = {
  generateSheetsServerSide,
};
