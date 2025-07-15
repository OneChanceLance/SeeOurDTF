
import React, { useRef, useState, useImperativeHandle, forwardRef, useEffect } from "react";
import { DPI, SHEET_WIDTH_IN, SHEET_HEIGHT_IN, PPU_X, PPU_Y, PHYS_UNIT } from '../../config/dtfConfig';
import { PNG } from 'pngjs/browser'; // for embedding DPI metadata
import { Buffer } from 'buffer';
import { getAuth } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../../firebase"; // adjust path if needed
import ImageControlPanel from "./ImageControlPanel";
import "./ImageArranger.css";
import { Box, Button } from "@mui/material";

// Cache for pre-rendered image canvases (to avoid redundant draw+rotate)
const imageCache = new Map();

// Stub for WebGL-based arrangement (for massive layouts)
async function arrangeWithWebGL(images, config) {
  console.warn("Using WebGL arrangement for large image sets (not fully implemented).");
  // TODO: implement WebGL-based packing and rendering using OffscreenCanvas('webgl')
  return { previewImages: [], totalCanvasArea: 0 };
}

// Utility to round to hundredth
const roundHundredth = (num) => Math.round(num * 100) / 100;
const PAGE_WIDTH = SHEET_WIDTH_IN * DPI; // 22in × 300 DPI = 6600px
const PAGE_HEIGHT = SHEET_HEIGHT_IN * DPI;

const MARGIN = 1;
const GAP = 25;
const SCALE_FACTOR = 1; // Define a single variable for scaling (adjust for preview size)

const ImageArranger = forwardRef(function ImageArranger({ onPreviewGenerated, images, setImages }, ref) {
  const [selectedCanvas, setSelectedCanvas] = useState(null);
  const [pageCanvases, setPageCanvases] = useState([]);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [userRate, setUserRate] = useState(0.04);
  const canvasContainerRef = useRef(null);

  useEffect(() => {
    const auth = getAuth();
    const user = auth.currentUser;
    if (user) {
      const userRef = doc(db, "users", user.uid);
      getDoc(userRef).then((docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data.rate) {
            setUserRate(parseFloat(data.rate));
          }
        }
      });
    }
  }, []);

  const handleImageSizeChange = (index, newWidthIn, newHeightIn) => {
    setImages((prevImages) =>
      prevImages.map((img, i) =>
        i === index ? { ...img, widthIn: newWidthIn, heightIn: newHeightIn } : img
      )
    );
  };

  const createNewPage = (pageNum, container) => {
    const canvas = document.createElement("canvas");
    canvas.onclick = () => setSelectedCanvas(canvas);
    canvas.className = "canvas-page";
    canvas.style.border = "1px solid #aaa";
    // Constrain preview to container, actual size set after arranging
    canvas.style.maxWidth = '100%';
    canvas.style.maxHeight = '100%';
    // Always enforce fixed 22in width, even empty
    canvas.style.width = `${SHEET_WIDTH_IN}in`;
    canvas.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.1)";
    canvas.style.marginBottom = "1rem";
    canvas.width = PAGE_WIDTH;
    canvas.height = PAGE_HEIGHT;
    // Do NOT set canvas.style.height here; it will be set after trimming.

    const canvasContainer = document.createElement("div");
    canvasContainer.style.position = "relative";
    canvasContainer.style.display = "flex";
    canvasContainer.style.flexDirection = "column";
    canvasContainer.style.alignItems = "center";
    // Enforce fixed 22in container width to match canvas
    canvasContainer.style.width = `${SHEET_WIDTH_IN}in`;
    canvasContainer.style.marginRight = "10px";
    canvasContainer.appendChild(canvas);
    container.appendChild(canvasContainer);

    return { canvas, ctx: canvas.getContext("2d") };
  };

  const handleImageUpload = (e) => {
    const files = Array.from(e.target.files);
    const imagePromises = files.map((file) => {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () =>
          resolve({
            file,
            image: img,
            quantity: 1,
            widthIn: img.width / DPI,
            heightIn: img.height / DPI,
            name: file.name.split(".")[0], // default name from file
          });
        img.src = URL.createObjectURL(file);
      });
    });

    Promise.all(imagePromises).then((loaded) => {
      setImages((prev) => [...prev, ...loaded]);
    });
  };

  // Helper for laying out and drawing pages (no PNG.js, just canvas)
  function layoutAndDrawPages() {
    const IMAGE_PADDING = 10;
    const container = canvasContainerRef.current;
    const frag = document.createDocumentFragment();
    let pageNum = 1;
    let { canvas, ctx } = createNewPage(pageNum, frag);
    let cursorX = MARGIN, cursorY = MARGIN, rowHeight = 0;
    const pages = [{ canvas, ctx, pageMaxY: MARGIN, pageMaxX: MARGIN }];
    function drawImageFast(imgObj) {
      const w = imgObj.widthIn * DPI;
      const h = imgObj.heightIn * DPI;
      let rotated = false;
      if (cursorX + w > PAGE_WIDTH - MARGIN) {
        if (
          cursorX + h <= PAGE_WIDTH - MARGIN &&
          cursorY + w <= PAGE_HEIGHT - MARGIN
        ) {
          rotated = true;
        } else {
          cursorX = MARGIN;
          cursorY += rowHeight + GAP;
          rowHeight = 0;
        }
      }
      if ((rotated ? cursorY + w : cursorY + h) > PAGE_HEIGHT - MARGIN) {
        pageNum++;
        ({ canvas, ctx } = createNewPage(pageNum, frag));
        cursorX = MARGIN;
        cursorY = MARGIN;
        rowHeight = 0;
        pages.push({ canvas, ctx, pageMaxY: MARGIN, pageMaxX: MARGIN });
      }
      const cacheKey = `${imgObj.name}_${w}_${h}_${rotated}`;
      let renderedCanvas;
      if (imageCache.has(cacheKey)) {
        renderedCanvas = imageCache.get(cacheKey);
      } else {
        const offCanvas = document.createElement("canvas");
        offCanvas.width = rotated ? h : w;
        offCanvas.height = rotated ? w : h;
        const offCtx = offCanvas.getContext("2d");
        if (rotated) {
          offCtx.save();
          offCtx.translate(offCanvas.width, 0);
          offCtx.rotate(Math.PI / 2);
          offCtx.drawImage(imgObj.image, 0, 0, w, h);
          offCtx.restore();
        } else {
          offCtx.drawImage(imgObj.image, 0, 0, w, h);
        }
        imageCache.set(cacheKey, offCanvas);
        renderedCanvas = offCanvas;
      }
      ctx.drawImage(
        renderedCanvas,
        cursorX + IMAGE_PADDING / 2,
        cursorY + IMAGE_PADDING / 2,
        renderedCanvas.width,
        renderedCanvas.height
      );
      const drawW = renderedCanvas.width;
      const drawH = renderedCanvas.height;
      const page = pages[pages.length - 1];
      page.pageMaxY = Math.max(page.pageMaxY, cursorY + drawH + IMAGE_PADDING);
      page.pageMaxX = Math.max(page.pageMaxX, cursorX + drawW + IMAGE_PADDING);
      cursorX += drawW + GAP + IMAGE_PADDING;
      rowHeight = Math.max(rowHeight, drawH + IMAGE_PADDING);
    }
    const allInstances = [];
    images.forEach(img => {
      for (let i = 0; i < img.quantity; i++) allInstances.push(img);
    });
    allInstances.sort((a, b) => (b.widthIn*b.heightIn) - (a.widthIn*a.heightIn));
    allInstances.forEach(drawImageFast);
    // Trim each page canvas to its used size
    pages.forEach(({ canvas, ctx, pageMaxX, pageMaxY }) => {
      // Extract the drawn image data
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      // Resize canvas to actual content bounds
      canvas.height = pageMaxY + MARGIN;
      // Put back the image data
      ctx.putImageData(imgData, 0, 0);
      // Enforce fixed 22in width, dynamic height
      canvas.style.width  = `${SHEET_WIDTH_IN}in`;
      canvas.style.height = `${canvas.height / DPI}in`;
    });
    return pages;
  }

  // Returns a promise that resolves to { previewImages, totalCanvasArea }
  const arrangeAllPages = async (embedMetadata = false) => {
    console.log("Redrawing canvas arrangement...");
    let previewImages = [];

    // If image count is very large, delegate to WebGL arranger
    if (images.length > 100) {
      return await arrangeWithWebGL(images, { DPI, SHEET_WIDTH_IN, SHEET_HEIGHT_IN });
    }

    // Fast preview path: skip PNG.js metadata embedding
    if (!embedMetadata) {
      // layout and draw only
      const pages = layoutAndDrawPages();
      const previewImages = pages.map(({ canvas }) => canvas.toDataURL());
      // append canvases
      const container = canvasContainerRef.current;
      container.innerHTML = "";
      const frag = document.createDocumentFragment();
      pages.forEach((page) => {
        frag.appendChild(page.canvas.parentElement);
      });
      container.appendChild(frag);
      // Show trimmed canvases
      pages.forEach(({ canvas }) => {
        // Enforce fixed width, dynamic height
        canvas.style.width  = `${SHEET_WIDTH_IN}in`;
        canvas.style.height = `${canvas.height / DPI}in`;
      });
      // Store just the canvas elements for preview navigation
      setPageCanvases(pages.map(p => p.canvas));
      console.log(`Redraw complete: ${pages.length} page(s) arranged`);
      // Compute total area of all pictures (square inches)
      const totalPictureArea = images.reduce(
        (sum, img) => sum + (parseFloat(img.widthIn.toFixed(2)) * parseFloat(img.heightIn.toFixed(2)) * img.quantity),
        0
      );
      return { previewImages, totalCanvasArea: totalPictureArea };
    }

    // --- Metadata-embedding path (PNG.js) ---
    const IMAGE_PADDING = 10;
    const container = canvasContainerRef.current;
    container.innerHTML = "";
    const frag = document.createDocumentFragment();
    let pageNum = 1;
    let { canvas, ctx } = createNewPage(pageNum, frag);
    let cursorX = MARGIN, cursorY = MARGIN, rowHeight = 0;
    const pages = [{ canvas, ctx, pageMaxY: MARGIN, pageMaxX: MARGIN }];
    const drawImage = (imgObj) => {
      const w = imgObj.widthIn * DPI;
      const h = imgObj.heightIn * DPI;
      let rotated = false;
      if (cursorX + w > PAGE_WIDTH - MARGIN) {
        if (
          cursorX + h <= PAGE_WIDTH - MARGIN &&
          cursorY + w <= PAGE_HEIGHT - MARGIN
        ) {
          rotated = true;
        } else {
          cursorX = MARGIN;
          cursorY += rowHeight + GAP;
          rowHeight = 0;
        }
      }
      if ((rotated ? cursorY + w : cursorY + h) > PAGE_HEIGHT - MARGIN) {
        pageNum++;
        ({ canvas, ctx } = createNewPage(pageNum, frag));
        cursorX = MARGIN;
        cursorY = MARGIN;
        rowHeight = 0;
        pages.push({ canvas, ctx, pageMaxY: MARGIN });
      }
      const cacheKey = `${imgObj.name}_${w}_${h}_${rotated}`;
      let renderedCanvas;
      if (imageCache.has(cacheKey)) {
        renderedCanvas = imageCache.get(cacheKey);
      } else {
        const offCanvas = document.createElement("canvas");
        offCanvas.width = rotated ? h : w;
        offCanvas.height = rotated ? w : h;
        const offCtx = offCanvas.getContext("2d");
        if (rotated) {
          offCtx.save();
          offCtx.translate(offCanvas.width, 0);
          offCtx.rotate(Math.PI / 2);
          offCtx.drawImage(imgObj.image, 0, 0, w, h);
          offCtx.restore();
        } else {
          offCtx.drawImage(imgObj.image, 0, 0, w, h);
        }
        imageCache.set(cacheKey, offCanvas);
        renderedCanvas = offCanvas;
      }
      ctx.drawImage(
        renderedCanvas,
        cursorX + IMAGE_PADDING / 2,
        cursorY + IMAGE_PADDING / 2,
        renderedCanvas.width,
        renderedCanvas.height
      );
      const drawW = renderedCanvas.width;
      const drawH = renderedCanvas.height;
      const page = pages[pages.length - 1];
      page.pageMaxY = Math.max(page.pageMaxY, cursorY + drawH + IMAGE_PADDING);
      page.pageMaxX = Math.max(page.pageMaxX, cursorX + drawW + IMAGE_PADDING);
      cursorX += drawW + GAP + IMAGE_PADDING;
      rowHeight = Math.max(rowHeight, drawH + IMAGE_PADDING);
    };
    let allInstances = [];
    images.forEach((imgObj) => {
      for (let i = 0; i < imgObj.quantity; i++) {
        allInstances.push(imgObj);
      }
    });
    allInstances.sort((a, b) => {
      const areaA = a.widthIn * a.heightIn;
      const areaB = b.widthIn * b.heightIn;
      return areaB - areaA;
    });
    allInstances.forEach(drawImage);
    const previewPromises = pages.map(async (page) => {
      const { canvas, ctx, pageMaxY, pageMaxX } = page;
      // Trim pixel buffer to content bounds
      const prevImage = ctx.getImageData(0, 0, canvas.width, canvas.height);
      canvas.width  = page.pageMaxX + MARGIN;
      canvas.height = page.pageMaxY + MARGIN;
      ctx.putImageData(prevImage, 0, 0);
      // Enforce fixed width, dynamic height
      canvas.style.width  = `${SHEET_WIDTH_IN}in`;
      canvas.style.height = `${canvas.height / DPI}in`;
      canvas.style.maxWidth = '100%';
      canvas.style.maxHeight = '100%';
      return new Promise((resolve) => {
        canvas.toBlob(async (blob) => {
          const arrayBuffer = await blob.arrayBuffer();
          const buf = Buffer.from(new Uint8Array(arrayBuffer));
          const png = PNG.sync.read(buf);
          png.ppuX = PPU_X;
          png.ppuY = PPU_Y;
          png.physUnit = PHYS_UNIT;
          const outputBuffer = PNG.sync.write(png);
          const uint8 = new Uint8Array(outputBuffer);
          const newBlob = new Blob([uint8], { type: 'image/png' });
          const dataUrl = URL.createObjectURL(newBlob);
          resolve(dataUrl);
        }, 'image/png');
      });
    });
    previewImages = await Promise.all(previewPromises);
    container.appendChild(frag);
    pages.forEach(({ canvas }, idx) => {
      const widthInches = ((canvas.width / PAGE_WIDTH) * SHEET_WIDTH_IN).toFixed(2);
      const heightInches = ((canvas.height / PAGE_HEIGHT) * SHEET_HEIGHT_IN).toFixed(2);
      console.log(`Canvas page ${idx + 1}: ${canvas.width}×${canvas.height}px (${widthInches}in × ${heightInches}in)`);
    });
    console.log(`Pixels-per-unit (pHYs): ${PPU_X} px/m (X), ${PPU_Y} px/m (Y), unit=${PHYS_UNIT}`);
    setPageCanvases(pages.map(p => p.canvas));
    console.log(`Redraw complete: ${pages.length} page(s) arranged`);
    const totalPictureArea = images.reduce(
      (sum, img) => sum + (parseFloat(img.widthIn.toFixed(2)) * parseFloat(img.heightIn.toFixed(2)) * img.quantity),
      0
    );
    const rate = () => userRate;
    const totalCost = images.reduce((sum, img) => {
      const width = roundHundredth(img.widthIn);
      const height = roundHundredth(img.heightIn);
      const area = width * height;
      const quantity = img.quantity;
      const unitCost = roundHundredth(area * rate());
      const subtotal = roundHundredth(unitCost * quantity);
      console.log(
        `📐 ${img.name || "Unnamed"}: ${width}in × ${height}in × ${quantity} × $${rate().toFixed(2)} = $${subtotal}`
      );
      return roundHundredth(sum + subtotal);
    }, 0);
    console.log("Total Cost:", roundHundredth(totalCost));
    console.log("Total Square Inches:", totalPictureArea);
    return { previewImages, totalCanvasArea: totalPictureArea };
  };


  useImperativeHandle(ref, () => ({
    arrange: async () => {
      const { previewImages, totalCanvasArea } = await arrangeAllPages(false);
      const totalPictureArea = images.reduce(
        (sum, img) => sum + (parseFloat(img.widthIn.toFixed(2)) * parseFloat(img.heightIn.toFixed(2)) * img.quantity),
        0
      );
      const rate = () => userRate;
      const totalCost = images.reduce((sum, img) => {
        const width = roundHundredth(img.widthIn);
        const height = roundHundredth(img.heightIn);
        const area = width * height;
        const quantity = img.quantity;
        const unitCost = roundHundredth(area * rate());
        const subtotal = roundHundredth(unitCost * quantity);
        console.log(
          `📐 ${img.name || "Unnamed"}: ${width}in × ${height}in × ${quantity} × $${rate().toFixed(2)} = $${subtotal}`
        );
        return roundHundredth(sum + subtotal);
      }, 0);
      if (typeof onPreviewGenerated === "function") {
        const totalImages = previewImages.length;
        const pictures = images.map((img) => ({
          quantity: img.quantity,
          widthIn: img.widthIn.toFixed(2),
          heightIn: img.heightIn.toFixed(2),
          name: img.name || "Unnamed",
        }));
        const payload = {
          previewImages,
          totalCanvasArea,
          totalPictureArea,
          totalCost: roundHundredth(totalCost),
          totalImages,
          images,
          pictures,
        };
        onPreviewGenerated(payload);
      }
    },
    exportArrange: async () => {
      // Export with PNG.js metadata embedding
      return await arrangeAllPages(true);
    }
  }));

  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-start' }}>
      <ImageControlPanel
        images={images}
        setImages={setImages}
        onImageSizeChange={handleImageSizeChange}
        onArrangeClick={async () => {
          const { previewImages, totalCanvasArea } = await arrangeAllPages(false);
          // Calculate total area of all images (square inches)
          const totalPictureArea = images.reduce(
            (sum, img) => sum + (parseFloat(img.widthIn.toFixed(2)) * parseFloat(img.heightIn.toFixed(2)) * img.quantity),
            0
          );
          const rate = () => userRate;
          const totalCost = images.reduce((sum, img) => {
            const width = roundHundredth(img.widthIn);
            const height = roundHundredth(img.heightIn);
            const area = width * height;
            const quantity = img.quantity;
            const unitCost = roundHundredth(area * rate());
            const subtotal = roundHundredth(unitCost * quantity);
            console.log(
              `📐 ${img.name || "Unnamed"}: ${width}in × ${height}in × ${quantity} × $${rate().toFixed(2)} = $${subtotal}`
            );
            return roundHundredth(sum + subtotal);
          }, 0);
          if (typeof onPreviewGenerated === "function") {
            const totalImages = previewImages.length; // Number of sheets
            // Compute distinct picture counts with dimensions
            const pictures = images.map((img) => ({
              quantity: img.quantity,
              widthIn: img.widthIn.toFixed(2),
              heightIn: img.heightIn.toFixed(2),
              name: img.name || "Unnamed",
              file: img.src,
            }));
            const payload = {
              previewImages,
              totalCanvasArea,
              totalPictureArea,
              totalCost: roundHundredth(totalCost),
              totalImages,
              images,
              pictures,
            };
            console.log("Sending payload to checkout:", payload);
            onPreviewGenerated(payload);
          }
        }}
      />
      <Box sx={{ flexGrow: 1, p: 2 }}>
        <div ref={canvasContainerRef} style={{ display: "none" }} />
        {pageCanvases.length > 0 && (
          <div style={{ textAlign: "center" }}>
            <div
              style={{
                border: "1px solid #ccc",
                display: "inline-block",
                // Update maxWidth/maxHeight to match scaled preview
                maxWidth: `${SHEET_WIDTH_IN * DPI * 0.15}px`,
                maxHeight: `${SHEET_HEIGHT_IN * DPI * 0.15}px`,
    backgroundImage: `
      linear-gradient(45deg, #ccc 21%, transparent 25%),
      linear-gradient(-45deg, #ccc 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, #ccc 75%),
      linear-gradient(-45deg, transparent 75%, #ccc 75%)
    `,
  backgroundSize: "20px 20px",
    backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0px",
  }}
            >
              <canvas
                ref={(el) => {
                  if (el && pageCanvases[currentPageIndex]) {
                    const srcCanvas = pageCanvases[currentPageIndex];
                    const scale = 0.04;
                    el.width = srcCanvas.width * scale;
                    el.height = srcCanvas.height * scale;

                    const img = new window.Image();
                    img.onload = () => {
                      const ctx = el.getContext("2d");
                      ctx.clearRect(0, 0, el.width, el.height);
                      ctx.imageSmoothingEnabled = true;
                      ctx.imageSmoothingQuality = "high";
                      ctx.drawImage(img, 0, 0, el.width, el.height);
                    };
                    img.src = srcCanvas.toDataURL("image/png");
                  }
                }}
              />
            </div>
            <div style={{ marginTop: "1rem" }}>
              <Button
                variant="outlined"
                onClick={() => setCurrentPageIndex((prev) => Math.max(0, prev - 1))}
                disabled={currentPageIndex === 0}
                style={{
                  border: currentPageIndex === 0 ? '2.5px solid #aaa' : '2.5px solid #A7C667',
                  color: currentPageIndex === 0 ? '#aaa' : '#A7C667',
                  backgroundColor: currentPageIndex === 0 ? '#f2f2f2' : 'transparent',
                  marginRight: 15,
                  borderRadius: '10px',
                  fontSize: '1.1rem',
                  fontWeight: 500,
                  cursor: currentPageIndex === 0 ? 'not-allowed' : 'pointer',
                  fontFamily: 'Anek Latin',
                  transition: 'all 0.2s ease-in-out',
                  opacity: currentPageIndex === 0 ? 0.5 : 1,
                }}
              >
                BACK
              </Button>
              <Button
                variant="outlined"
                onClick={() =>
                  setCurrentPageIndex((prev) => Math.min(pageCanvases.length - 1, prev + 1))
                }
                disabled={currentPageIndex >= pageCanvases.length - 1}
                sx={{
                  border: currentPageIndex >= pageCanvases.length - 1 ? '2.5px solid #aaa' :'2.5px solid #A7C667',
                  color: currentPageIndex >= pageCanvases.length - 1 ? '#aaa' : '#A7C667',
                  backgroundColor: currentPageIndex >= pageCanvases.length - 1 ? '#f2f2f2' : 'transparent',
                  borderRadius: '10px',
                  fontSize: '1.1rem',
                  fontWeight: 500,
                  cursor: currentPageIndex >= pageCanvases.length - 1 ? 'not-allowed' : 'pointer',
                  fontFamily: 'Anek Latin',
                  transition: 'all 0.2s ease-in-out',
                  opacity: currentPageIndex >= pageCanvases.length - 1 ? 0.5 : 1,
                }}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Box>
      {selectedCanvas && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            backgroundColor: "rgba(0, 0, 0, 0.7)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
          }}
          onClick={() => setSelectedCanvas(null)}
        >
          <img
            src={selectedCanvas.toDataURL()}
            alt="Enlarged preview"
            style={{
              maxWidth: "90vw",
              maxHeight: "90vh",
              border: "4px solid white",
              boxShadow: "0 0 20px black",
            }}
          />
        </div>
      )}
    </Box>
  );
});

export default ImageArranger;
