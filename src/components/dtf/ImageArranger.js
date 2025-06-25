import React, { useRef, useState, useImperativeHandle, forwardRef, useEffect } from "react";
import { getAuth } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../../firebase"; // adjust path if needed
import ImageControlPanel from "./ImageControlPanel";
import "./ImageArranger.css";
import { Box, Button } from "@mui/material";

const SHEET_WIDTH_IN = 22;
const SHEET_HEIGHT_IN = 72;
const DPI = 72;

const PAGE_WIDTH = SHEET_WIDTH_IN * DPI;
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
    canvas.style.width = `${SHEET_WIDTH_IN * 5}px`; // Shrink width for visual preview
    canvas.style.height = "auto";
    canvas.style.transform = "scale(0.2)";
    canvas.style.transformOrigin = "top left";
    canvas.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.1)";
    canvas.style.marginBottom = "1rem";
    canvas.width = PAGE_WIDTH;
    canvas.height = PAGE_HEIGHT;

    const canvasContainer = document.createElement("div");
    canvasContainer.style.position = "relative";
    canvasContainer.style.display = "flex";
    canvasContainer.style.flexDirection = "column";
    canvasContainer.style.alignItems = "center";
    canvasContainer.style.width = "fit-content";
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

  const arrangeAllPages = () => {
    let previewImages = [];

    const IMAGE_PADDING = 10;
    const container = canvasContainerRef.current;
    container.innerHTML = ""; // Clear old canvases

    let pageNum = 1;
    let { canvas, ctx } = createNewPage(pageNum, container);
    let cursorX = MARGIN;
    let cursorY = MARGIN;
    let rowHeight = 0;

    const pages = [{ canvas, ctx, pageMaxY: MARGIN }];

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
        ({ canvas, ctx } = createNewPage(pageNum, container));
        cursorX = MARGIN;
        cursorY = MARGIN;
        rowHeight = 0;
        pages.push({ canvas, ctx, pageMaxY: MARGIN });
      }

      const page = pages[pages.length - 1];

      if (rotated) {
        if (!imgObj.image) {
          console.warn("⚠️ Skipping image without valid draw source:", imgObj);
          return;
        }
        const imageToDraw = imgObj.image;
        ctx.save();
        ctx.translate(cursorX + h, cursorY);
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(imageToDraw, 0, 0, w, h);
        ctx.restore();
        page.pageMaxY = Math.max(page.pageMaxY, cursorY + w + IMAGE_PADDING);
        cursorX += h + GAP;
        rowHeight = Math.max(rowHeight, w);
      } else {
        if (!imgObj.image) {
          console.warn("⚠️ Skipping image without valid draw source:", imgObj);
          return;
        }
        const imageToDraw = imgObj.image;
        ctx.drawImage(
          imageToDraw,
          cursorX + IMAGE_PADDING / 2,
          cursorY + IMAGE_PADDING / 2,
          w,
          h
        );
        page.pageMaxY = Math.max(page.pageMaxY, cursorY + h + IMAGE_PADDING);
        cursorX += w + GAP + IMAGE_PADDING;
        rowHeight = Math.max(rowHeight, h + IMAGE_PADDING);
      }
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

    // Resize each canvas by its own max Y, collect previews
    pages.forEach(({ canvas, ctx, pageMaxY }) => {
      const prevImage = ctx.getImageData(0, 0, canvas.width, canvas.height);
      canvas.height = pageMaxY + MARGIN;
      ctx.putImageData(prevImage, 0, 0);
      const dataUrl = canvas.toDataURL();
      previewImages.push(dataUrl); // Collect base64 image of the canvas

      // Adjust canvas style for preview scaling without affecting DPI
      canvas.style.width = `${SHEET_WIDTH_IN * 5}px`; // Shrink width for visual preview
      canvas.style.height = "auto";
      canvas.style.transform = "scale(0.2)";
      canvas.style.transformOrigin = "top left";
    });

    // Store just the canvas elements for preview navigation
    setPageCanvases(pages.map(p => p.canvas));

    // Compute total area of all pictures (square inches)
    const totalPictureArea = images.reduce(
      (sum, img) => sum + (parseFloat(img.widthIn.toFixed(2)) * parseFloat(img.heightIn.toFixed(2)) * img.quantity),
      0
    );

    const rate = () => userRate;
    const totalCost = images.reduce((sum, img) => {
      const width = parseFloat(img.widthIn.toFixed(2));
      const height = parseFloat(img.heightIn.toFixed(2));
      const area = width * height;
      const quantity = img.quantity;
      const unitCost = Math.round(area * rate() * 100) / 100;
      const subtotal = unitCost * quantity;
      console.log(
        `📐 ${img.name || "Unnamed"}: ${width}in × ${height}in × ${quantity} × $${rate().toFixed(2)} = $${subtotal}`
      );
      return sum + subtotal;
    }, 0);

    console.log("Total Cost:", totalCost);
    console.log("Total Square Inches:", totalPictureArea);

    return { previewImages, totalCanvasArea: totalPictureArea };
  };


  useImperativeHandle(ref, () => ({
    arrange: () => {
      const { previewImages, totalCanvasArea } = arrangeAllPages();
      const totalPictureArea = images.reduce(
        (sum, img) => sum + (parseFloat(img.widthIn.toFixed(2)) * parseFloat(img.heightIn.toFixed(2)) * img.quantity),
        0
      );
      const rate = () => userRate;
      const totalCost = images.reduce((sum, img) => {
        const width = parseFloat(img.widthIn.toFixed(2));
        const height = parseFloat(img.heightIn.toFixed(2));
        const area = width * height;
        const quantity = img.quantity;
        const unitCost = Math.round(area * rate() * 100) / 100;
        const subtotal = unitCost * quantity;
        console.log(
          `📐 ${img.name || "Unnamed"}: ${width}in × ${height}in × ${quantity} × $${rate().toFixed(2)} = $${subtotal}`
        );
        return sum + subtotal;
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
          totalCost,
          totalImages,
          images,
          pictures,
        };
        onPreviewGenerated(payload);
      }
    }
  }));

  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-start' }}>
      <ImageControlPanel
        images={images}
        setImages={setImages}
        onImageSizeChange={handleImageSizeChange}
        onArrangeClick={() => {
          const { previewImages, totalCanvasArea } = arrangeAllPages();
          // Calculate total area of all images (square inches)
          const totalPictureArea = images.reduce(
            (sum, img) => sum + (parseFloat(img.widthIn.toFixed(2)) * parseFloat(img.heightIn.toFixed(2)) * img.quantity),
            0
          );
          const rate = () => userRate;
          const totalCost = images.reduce((sum, img) => {
            const width = parseFloat(img.widthIn.toFixed(2));
            const height = parseFloat(img.heightIn.toFixed(2));
            const area = width * height;
            const quantity = img.quantity;
            const unitCost = Math.round(area * rate() * 100) / 100;
            const subtotal = unitCost * quantity;
            console.log(
              `📐 ${img.name || "Unnamed"}: ${width}in × ${height}in × ${quantity} × $${rate().toFixed(2)} = $${subtotal}`
            );
            return sum + subtotal;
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
              totalCost,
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
                background: "#fff",
              }}
            >
              <canvas
                ref={(el) => {
                  if (el && pageCanvases[currentPageIndex]) {
                    const srcCanvas = pageCanvases[currentPageIndex];
                    const scale = 0.10;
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
