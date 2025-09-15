// Minimal rectangle packing for sheets (shelf-like with optional rotation)
// Not as optimal as MaxRects but dependency-free and fast enough server-side.

function cloneRect(r) { return { width: r.width, height: r.height, data: r.data }; }

function packRects(rects, pageWidth, pageHeight, gap = 0, allowRotation = true) {
  // rects: [{width, height, data}]
  const items = rects.map(cloneRect).sort((a, b) => Math.max(a.width, a.height) - Math.max(b.width, b.height));
  const bins = [];

  const newBin = () => ({ rects: [], width: pageWidth, height: pageHeight });

  let bin = newBin();
  let x = 0, y = 0, rowH = 0;
  const flushRow = () => { x = 0; y += rowH + gap; rowH = 0; };
  const newPage = () => { bins.push(bin); bin = newBin(); x = 0; y = 0; rowH = 0; };

  for (const it of items) {
    let w = Math.round(it.width);
    let h = Math.round(it.height);
    let rot = false;

    const place = (pw, ph, rotated) => {
      if (y + ph > pageHeight) return false;
      if (x + pw > pageWidth) { // new row
        flushRow();
        if (y + ph > pageHeight) return false;
      }
      // place here
      bin.rects.push({ x, y, width: pw, height: ph, data: it.data, rot: rotated });
      x += pw + gap;
      rowH = Math.max(rowH, ph);
      return true;
    };

    if (!place(w, h, false)) {
      if (allowRotation && place(h, w, true)) {
        // ok rotated
      } else {
        // new page and place
        newPage();
        if (!place(w, h, false)) {
          if (!(allowRotation && place(h, w, true))) {
            // If still cannot fit (bigger than page), clamp to page size and place
            const cw = Math.min(w, pageWidth);
            const ch = Math.min(h, pageHeight);
            if (!place(cw, ch, false)) {
              // final fallback: start new row and place at 0,0 (should always succeed given clamp)
              x = 0; y = 0; rowH = 0;
              place(cw, ch, false);
            }
          }
        }
      }
    }
  }
  // push last bin
  bins.push(bin);
  return bins;
}

module.exports = { packRects };

