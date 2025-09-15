import React, { useEffect, useState, useMemo } from "react";
import {
  collection,
  addDoc,
  updateDoc,
  doc,
  getDoc,
  arrayRemove,
  arrayUnion,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../../firebase";
import { EmailOutlined, PhoneOutlined } from "@mui/icons-material";
import { getFunctions, httpsCallable } from "firebase/functions";
import { getAuth } from "firebase/auth";
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
  getMetadata,
  uploadString,
  deleteObject,
} from "firebase/storage";
import { roundMoney, roundSize } from "../../utils/money";
import { MaxRectsPacker } from "maxrects-packer";
import { DPI, SHEET_WIDTH_IN, SHEET_HEIGHT_IN } from "../../config/dtfConfig";
import { changeDpiDataUrl } from "changedpi";

export default function OrderDetails({
  selectedOrder,
  onBack,
  handleStatusChange,
  currentStatus,
  customerData,
}) {
  const [imageSizes, setImageSizes] = useState([]);
  const [pictureSizes, setPictureSizes] = useState([]);
  const [enlargedImage, setEnlargedImage] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isCreatingInvoice, setIsCreatingInvoice] = useState(false);
  const [cropToast, setCropToast] = useState("");
  const [isBuildingSheets, setIsBuildingSheets] = useState(false);
  const [buildUploadedCount, setBuildUploadedCount] = useState(0);
  const [buildUploadTotal, setBuildUploadTotal] = useState(0);
  const [statusOpen, setStatusOpen] = useState(false);
  const [internalNotes, setInternalNotes] = useState(
    Array.isArray(selectedOrder?.internalNotes)
      ? selectedOrder.internalNotes
      : []
  );
  const [newNote, setNewNote] = useState("");

  // Local copy of pictures for live updates when attaching items
  const [localPictures, setLocalPictures] = useState(
    Array.isArray(selectedOrder?.pictures) ? selectedOrder.pictures : []
  );

  useEffect(() => {
    setLocalPictures(
      Array.isArray(selectedOrder?.pictures) ? selectedOrder.pictures : []
    );
  }, [selectedOrder?.id]);

  // Prefer server-provided sheetGroups when available; otherwise, fall back to images
  const canvasEntries = useMemo(() => {
    const groups = Array.isArray(selectedOrder?.sheetGroups)
      ? selectedOrder.sheetGroups
      : [];

    if (groups.length) {
      return groups.map((g) => ({
        url: typeof g === "string" ? g : g?.url || "",
        quantity: Math.max(
          1,
          Number((typeof g === "object" && (g.quantity ?? g.count)) ?? 1)
        ),
      }));
    }

    const imgs = Array.isArray(selectedOrder?.images)
      ? selectedOrder.images
      : [];

    return imgs.map((it) => ({
      url: typeof it === "string" ? it : it?.url || "",
      quantity: Math.max(
        1,
        Number((typeof it === "object" && (it.quantity ?? it.count)) ?? 1)
      ),
    }));
  }, [selectedOrder?.sheetGroups, selectedOrder?.images]);
  useEffect(() => {
    setInternalNotes(
      Array.isArray(selectedOrder?.internalNotes)
        ? selectedOrder.internalNotes
        : []
    );
  }, [selectedOrder?.internalNotes]);

  // Close preview with Escape
  useEffect(() => {
    if (!enlargedImage) return;
    const onKey = (e) => {
      if (e.key === "Escape") setEnlargedImage(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enlargedImage]);

  const handleAddInternalNote = async () => {
    const text = newNote.trim();
    if (!text) return;
    try {
      const authUser = getAuth().currentUser;
      const authorId = authUser?.uid || null;
      let staffFirst = "";
      let staffLast = "";
      try {
        if (authorId) {
          const staffSnap = await getDoc(doc(db, "users", authorId));
          if (staffSnap.exists()) {
            const staff = staffSnap.data();
            staffFirst = staff?.firstName || staff?.first_name || "";
            staffLast = staff?.lastName || staff?.last_name || "";
          }
        }
      } catch (innerErr) {
        console.warn("⚠️ Could not fetch staff user doc for notes:", innerErr);
      }
      const fallbackName = authUser?.displayName || authUser?.email || "Staff";
      const authorName = `${staffFirst} ${staffLast}`.trim() || fallbackName;

      const note = {
        text,
        createdAt: new Date().toISOString(),
        authorId,
        authorEmail: authUser?.email || null,
        authorName,
      };

      await updateDoc(doc(db, "orders", selectedOrder.id), {
        internalNotes: arrayUnion(note),
      });
      setInternalNotes((prev) => [...prev, note]);
      setNewNote("");
    } catch (err) {
      console.error("❌ Failed to add internal note:", err);
      alert("Couldn't save note. Check console.");
    }
  };

  // ---- Build sheets from order's pictures (admin action) ----
  async function buildSheetsFromPictures(picturesList = []) {
    // Helper: trim transparent border and compute size ratios
    const trimTransparentBorder = (imgEl, alphaThreshold = 10) => {
      try {
        const w = imgEl.naturalWidth || imgEl.width;
        const h = imgEl.naturalHeight || imgEl.height;
        if (!w || !h) return { changed: false };
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const x = c.getContext('2d'); x.drawImage(imgEl, 0, 0);
        const { data } = x.getImageData(0, 0, w, h);
        let top = 0, left = 0, right = w - 1, bottom = h - 1;
        const isOpaqueAt = (px) => data[px + 3] > alphaThreshold;
        for (; top <= bottom; top++) { let f=false; const row=top*w*4; for (let col=0; col<w; col++){ if(isOpaqueAt(row+col*4)){ f=true; break;} } if(f) break; }
        for (; bottom >= top; bottom--) { let f=false; const row=bottom*w*4; for (let col=0; col<w; col++){ if(isOpaqueAt(row+col*4)){ f=true; break;} } if(f) break; }
        for (; left <= right; left++) { let f=false; for(let row=top; row<=bottom; row++){ const px=row*w*4+left*4; if(isOpaqueAt(px)){ f=true; break; } } if(f) break; }
        for (; right >= left; right--) { let f=false; for(let row=top; row<=bottom; row++){ const px=row*w*4+right*4; if(isOpaqueAt(px)){ f=true; break; } } if(f) break; }
        const cropW = Math.max(0, right-left+1); const cropH = Math.max(0, bottom-top+1);
        if (cropW <= 0 || cropH <= 0 || (cropW === w && cropH === h)) return { changed: false };
        const out = document.createElement('canvas'); out.width = cropW; out.height = cropH;
        out.getContext('2d').drawImage(c, left, top, cropW, cropH, 0, 0, cropW, cropH);
        return { changed: true, canvas: out, ratioX: cropW / w, ratioY: cropH / h };
      } catch (e) { console.warn('OrderDetails trim failed', e); return { changed: false }; }
    };
    // Preload images
    await Promise.all(
      (picturesList || []).map((pic) => {
        if (pic && pic.__imageEl) return Promise.resolve();
        return new Promise((resolve) => {
          const el = new window.Image();
          el.crossOrigin = "anonymous";
          el.onload = () => {
            pic.__imageEl = el;
            resolve();
          };
          el.onerror = () => {
            console.warn(
              "OrderDetails: failed to load picture for sheet build",
              pic?.name || pic
            );
            resolve();
          };
          el.src = pic.file || pic.url || pic.src;
        });
      })
    );

    const PAGE_WIDTH = SHEET_WIDTH_IN * DPI;
    const PAGE_HEIGHT = SHEET_HEIGHT_IN * DPI;
    const GAP = 225;
    const MARGIN_PX = Math.round(1 * DPI); // 1-inch margins on all sides

    // Precompute trims and expand by quantity with effective sizes
    const trimInfo = new Map();
    let croppedCount = 0;
    (picturesList || []).forEach((img) => {
      const el = img.__imageEl;
      const t = trimTransparentBorder(el, 10);
      if (t.changed) croppedCount++;
      trimInfo.set(img, t);
    });

    const instances = [];
    (picturesList || []).forEach((img) => {
      const q = Math.max(1, Number(img.quantity) || 1);
      const t = trimInfo.get(img) || { changed: false, ratioX: 1, ratioY: 1 };
      for (let i = 0; i < q; i++) instances.push({ base: img, trim: t });
    });

    // Pack
    const rects = instances.map((p, i) => ({
      width: Math.round((Number(p.base.widthIn) || 0) * (p.trim?.ratioX || 1) * DPI),
      height: Math.round((Number(p.base.heightIn) || 0) * (p.trim?.ratioY || 1) * DPI),
      data: { idx: i },
    }));
    const packer = new MaxRectsPacker(
      Math.max(1, PAGE_WIDTH - 2 * MARGIN_PX),
      Math.max(1, PAGE_HEIGHT - 2 * MARGIN_PX),
      GAP,
      {
        smart: true,
        pot: false,
        allowRotation: true,
      }
    );
    packer.addArray(rects);

    // Draw sheets to canvases and trim to content height
    const dataUrls = [];
    for (const bin of packer.bins) {
      const c = document.createElement("canvas");
      c.width = PAGE_WIDTH;
      c.height = PAGE_HEIGHT;
      const x = c.getContext("2d");
      for (const r of bin.rects) {
        const p = instances[r.data.idx];
        const el = (p.trim && p.trim.changed && p.trim.canvas) ? p.trim.canvas : (p.base && p.base.__imageEl);
        if (!el) continue;
        const w = r.width,
          h = r.height;
        if (r.rot) {
          x.save();
          x.translate(r.x + MARGIN_PX + h, r.y + MARGIN_PX);
          x.rotate(Math.PI / 2);
          x.drawImage(el, 0, 0, w, h);
          x.restore();
        } else {
          x.drawImage(el, r.x + MARGIN_PX, r.y + MARGIN_PX, w, h);
        }
      }
      const contentMaxY = bin.rects.reduce((m, r) => Math.max(m, r.y + r.height), 0);
      const maxY = Math.min(PAGE_HEIGHT, MARGIN_PX + contentMaxY + MARGIN_PX);
      const trimmed = document.createElement("canvas");
      trimmed.width = c.width;
      trimmed.height = Math.max(1, maxY);
      trimmed
        .getContext("2d")
        .drawImage(
          c,
          0,
          0,
          c.width,
          trimmed.height,
          0,
          0,
          c.width,
          trimmed.height
        );
      try {
        dataUrls.push(trimmed.toDataURL("image/png"));
      } catch (e) {
        console.warn("OrderDetails: toDataURL failed for a sheet", e);
      }
    }
    if (croppedCount > 0) {
      setCropToast(`Whitespace cropped automatically on ${croppedCount} image${croppedCount > 1 ? 's' : ''}.`);
      setTimeout(() => setCropToast(""), 2500);
    }
    return dataUrls;
  }

  async function handleBuildSheets() {
    try {
      const pics = Array.isArray(localPictures) ? localPictures : [];
      if (!pics.length) {
        alert("This order has no pictures to build sheets from.");
        return;
      }
      setIsBuildingSheets(true);
      setBuildUploadedCount(0);
      setBuildUploadTotal(0);

      // 1) Build sheets headlessly
      const dataUrls = await buildSheetsFromPictures(pics);
      if (!dataUrls.length) {
        alert("No sheets were generated (check picture sizes).");
        setIsBuildingSheets(false);
        return;
      }

      // 2) If existing sheets are present, delete old sheet files first (replace links)
      try {
        const storage = getStorage();
        const toDelete = new Set();
        if (Array.isArray(selectedOrder?.images)) {
          selectedOrder.images.forEach((it) => {
            const u = typeof it === 'string' ? it : it?.url;
            if (u) toDelete.add(u);
          });
        }
        if (Array.isArray(selectedOrder?.sheetGroups)) {
          selectedOrder.sheetGroups.forEach((g) => {
            const u = typeof g === 'string' ? g : g?.url;
            if (u) toDelete.add(u);
          });
        }
        if (toDelete.size) {
          await Promise.all(
            Array.from(toDelete).map(async (u) => {
              try {
                const r = ref(storage, u);
                await deleteObject(r);
              } catch (e) {
                console.warn('Delete old sheet failed:', u, e?.message || e);
              }
            })
          );
        }
      } catch (e) {
        console.warn('Cleanup old sheets failed:', e);
      }

      // 3) Upload each sheet to Firebase Storage (convert to 300 DPI)
      const storage = getStorage();
      const userId = String(selectedOrder?.customerId || "anonymous");
      const orderIdSafe = String(selectedOrder?.id || "order");
      setBuildUploadTotal(dataUrls.length);
      const uploadTasks = dataUrls.map(async (dataUrl, i) => {
        let dpiUrl = dataUrl;
        try {
          dpiUrl = await changeDpiDataUrl(dataUrl, 300);
        } catch (e) {
          dpiUrl = dataUrl;
        }
        const path = `orders/${userId}/${orderIdSafe}/${Date.now()}_${i}.png`;
        const sref = ref(storage, path);
        await uploadString(sref, dpiUrl, "data_url");
        const url = await getDownloadURL(sref);
        setBuildUploadedCount((c) => c + 1);
        return url;
      });
      const uploadedUrls = (await Promise.all(uploadTasks)).filter(Boolean);

      // 4) Group identical URLs by quantity
      const counts = new Map();
      uploadedUrls.forEach((u) => counts.set(u, (counts.get(u) || 0) + 1));
      const groups = Array.from(counts.entries()).map(([url, count]) => ({
        url,
        count,
      }));

      // 5) Attach to order document (replace old links)
      const orderRef = doc(db, "orders", selectedOrder.id);
      await updateDoc(orderRef, {
        images: uploadedUrls.map((u) => ({ url: u })),
        sheetGroups: groups,
        lastSheetsBuiltAt: serverTimestamp(),
      });

      alert(`Built ${uploadedUrls.length} sheet(s) and attached to order.`);
    } catch (e) {
      console.error("Build sheets failed:", e);
      alert("Failed to build sheets. See console for details.");
    } finally {
      setIsBuildingSheets(false);
    }
  }

  // --- helpers ---
  const toDateSafe = (ts) => {
    if (!ts) return null;
    if (typeof ts.toDate === "function") {
      try {
        return ts.toDate();
      } catch (_) {}
    }
    if (typeof ts === "number") return new Date(ts);
    if (typeof ts?.seconds === "number") return new Date(ts.seconds * 1000);
    if (typeof ts === "string") return new Date(ts);
    return null;
  };
  const fmtDateTime = (ts) => {
    const d = toDateSafe(ts);
    return d ? d.toLocaleString() : "—";
  };
  const money = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return v ?? "—";
    const amt = roundMoney(n);
    return amt.toLocaleString(undefined, {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 2,
      minimumFractionDigits: 2,
    });
  };

  // status + payment badges
  const statusInfo = useMemo(() => {
    const raw = String((currentStatus ?? selectedOrder?.status) || "").trim();
    const norm = raw.toLowerCase().replace(/[\s_-]+/g, "");
    const key =
      norm === "in-progress" || norm === "in_progress"
        ? "inprogress"
        : norm || "pending";
    const labelMap = {
      pending: "Pending",
      downloaded: "Downloaded",
      inprogress: "In Progress",
      completed: "Completed",
      cancelled: "Cancelled",
    };
    const label = labelMap[key] || "Pending";
    const cls = `od-tag od-tag--${key in labelMap ? key : "pending"}`;
    return { key, label, cls };
  }, [selectedOrder?.status, currentStatus]);

  const paymentInfo = useMemo(() => {
    const total = Number(
      selectedOrder?.total ?? selectedOrder?.amount ?? selectedOrder?.price ?? 0
    );
    const paid = Number(selectedOrder?.amountPaid ?? 0);
    const success =
      total > 0
        ? paid >= total
        : !!selectedOrder?.paidInFull ||
          selectedOrder?.paymentStatus === "success";
    return {
      success,
      label: success ? "Payment success" : "Payment pending",
      cls: success
        ? "od-tag od-tag--pay-success"
        : "od-tag od-tag--pay-pending",
    };
  }, [
    selectedOrder?.total,
    selectedOrder?.amountPaid,
    selectedOrder?.paymentStatus,
  ]);

  useEffect(() => {
    if (!canvasEntries.length) return;
    const loadSizes = async () => {
      const sizes = await Promise.all(
        canvasEntries.map(
          (entry) =>
            new Promise((resolve) => {
              const img = new window.Image();
              img.onload = () =>
                resolve({
                  widthIn: roundSize(img.width / 300).toFixed(2),
                  heightIn: roundSize(img.height / 300).toFixed(2),
                });
              img.onerror = () => resolve({ widthIn: "N/A", heightIn: "N/A" });
              img.src = entry.url || "";
            })
        )
      );
      setImageSizes(sizes);
    };
    loadSizes();
  }, [canvasEntries]);

  useEffect(() => {
    if (!Array.isArray(localPictures) || localPictures.length === 0) {
      setPictureSizes([]);
      return;
    }
    const loadPicSizes = async () => {
      const sizes = await Promise.all(
        localPictures.map(
          (src) =>
            new Promise((resolve) => {
              const pic = new window.Image();
              pic.onload = () =>
                resolve({
                  widthIn: roundSize(pic.width / 300).toFixed(2),
                  heightIn: roundSize(pic.height / 300).toFixed(2),
                });
              pic.onerror = () => resolve({ widthIn: "N/A", heightIn: "N/A" });
              pic.src = src.file;
            })
        )
      );
      setPictureSizes(sizes);
    };
    loadPicSizes();
  }, [localPictures]);

  // ---------- Attach Picture (Modify Order) ----------
  const [addMode, setAddMode] = useState("url"); // 'url' | 'upload'
  const [newUrl, setNewUrl] = useState("");
  const [newUrlName, setNewUrlName] = useState("");
  const [newUrlQty, setNewUrlQty] = useState(1);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadName, setUploadName] = useState("");
  const [uploadQty, setUploadQty] = useState(1);
  const [isAttaching, setIsAttaching] = useState(false);

  const loadImgDims = (src) =>
    new Promise((resolve) => {
      try {
        const img = new window.Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve({ w: img.width || 0, h: img.height || 0 });
        img.onerror = () => resolve({ w: 0, h: 0 });
        img.src = src;
      } catch (_) {
        resolve({ w: 0, h: 0 });
      }
    });

  const sanitizeName = (name, fallback = "image.png") => {
    try {
      return (name || fallback).replace(/\s+/g, "_");
    } catch (_) {
      return fallback;
    }
  };

  const handleAttachViaUrl = async () => {
    const url = String(newUrl || "").trim();
    const qty = Math.max(1, parseInt(newUrlQty || 1, 10));
    if (!url) {
      alert("Please enter a Firebase URL");
      return;
    }
    setIsAttaching(true);
    try {
      const { w, h } = await loadImgDims(url);
      const widthIn = Number((w / 300).toFixed(2));
      const heightIn = Number((h / 300).toFixed(2));
      let name = newUrlName.trim();
      if (!name) {
        try {
          const storage = getStorage();
          const r = ref(storage, url);
          const md = await getMetadata(r);
          name = md?.name || md?.fullPath?.split("/").pop() || "";
        } catch (e) {
          // Fallback: derive from URL path
          name = sanitizeName(url.split("?")[0].split("/").pop() || "image");
        }
      }

      const picture = { file: url, name, widthIn, heightIn, quantity: qty };
      await updateDoc(doc(db, "orders", selectedOrder.id), {
        pictures: arrayUnion(picture),
      });
      setLocalPictures((prev) => [...prev, picture]);
      setNewUrl("");
      setNewUrlName("");
      setNewUrlQty(1);
    } catch (err) {
      console.error("❌ Failed to attach via URL:", err);
      alert("Failed to attach picture via URL.");
    } finally {
      setIsAttaching(false);
    }
  };

  const handleAttachViaUpload = async () => {
    const file = uploadFile;
    const qty = Math.max(1, parseInt(uploadQty || 1, 10));
    if (!file) {
      alert("Please choose an image file");
      return;
    }
    setIsAttaching(true);
    try {
      const objectUrl = URL.createObjectURL(file);
      const { w, h } = await loadImgDims(objectUrl);
      URL.revokeObjectURL(objectUrl);
      const widthIn = Number((w / 300).toFixed(2));
      const heightIn = Number((h / 300).toFixed(2));

      const storage = getStorage();
      const uid = selectedOrder?.customerId || "unknown";
      const safeName = sanitizeName(uploadName || file.name || "image.png");
      const path = `pictures/${uid}/${Date.now()}_${safeName}`;
      const storageRef = ref(storage, path);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);

      const picture = {
        file: url,
        name: safeName,
        widthIn,
        heightIn,
        quantity: qty,
      };
      await updateDoc(doc(db, "orders", selectedOrder.id), {
        pictures: arrayUnion(picture),
      });
      setLocalPictures((prev) => [...prev, picture]);
      setUploadFile(null);
      setUploadName("");
      setUploadQty(1);
    } catch (err) {
      console.error("❌ Failed to upload & attach:", err);
      alert("Failed to upload and attach picture.");
    } finally {
      setIsAttaching(false);
    }
  };

  if (!selectedOrder) return null;

  const createdAt = fmtDateTime(selectedOrder.createdAt);
  const imageCount = canvasEntries.length;
  const pics = Array.isArray(selectedOrder.pictures)
    ? selectedOrder.pictures
    : [];
  const customerName =
    customerData?.freshbooksClientId?.organization ||
    `${customerData?.firstName || ""} ${customerData?.lastName || ""}`.trim() ||
    "Unnamed Customer";

  const onChangeStatus = async (e) => {
    const newStatus = e.target.value;
    handleStatusChange(selectedOrder.id, newStatus);

    if (newStatus === "Completed" && customerData?.email) {
      const ok = window.confirm("Send completion email to the customer?");
      if (ok) {
        try {
          await addDoc(collection(db, "mail"), {
            to: customerData.email,
            message: {
              subject: "Your Order is Complete – See Our Designs",
              html: `
                <div style="font-family: 'Anek Latin', sans-serif; background-color: #f5f7fa; padding: 40px;">
                  <div style="max-width: 600px; margin: auto; background-color: white; border-radius: 10px; overflow: hidden; box-shadow: 0 5px 15px rgba(0,0,0,0.1);">
                    <div style="background-color: #1e1e2f; padding: 20px; text-align: center;">
                      <h1 style="color: #ffffff; margin: 0;">See Our Designs</h1>
                      <p style="color: #cfcfcf; margin: 5px 0 0;">Order Completion</p>
                    </div>
                    <div style="padding: 30px;">
                      <h2 style="color: #333;">🎉 Your order has been completed!</h2>
                      <p style="color: #555;">You can view your order and download your assets using the button below.</p>
                      <div style="text-align: center; margin-top: 20px;">
                        <a href="https://sodtf.com/completed/${selectedOrder.id}" target="_blank" style="display:inline-block;padding:12px 24px;background:#0077cc;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">View Order Details</a>
                      </div>
                      <p style="color:#777;">Questions? Email <a href="mailto:cs@seeourdesigns.com">cs@seeourdesigns.com</a></p>
                    </div>
                    <div style="background-color:#f0f0f0; text-align:center; padding:15px; font-size:12px; color:#999;">&copy; ${new Date().getFullYear()} See Our Designs. All rights reserved.</div>
                  </div>
                </div>`,
            },
          });
          console.log("📨 completion email queued");
        } catch (err) {
          console.error("❌ email queue failed:", err);
        }
      }
    }
  };

  // view invoice handler (now under More actions)
  const viewInvoice = () => {
    const url = selectedOrder?.invoice?.pdfUrl;
    if (url) {
      const win = window.open(url, "_blank");
      if (!win || win.closed || typeof win.closed === "undefined") {
        alert("Popup blocked! Allow popups to view the invoice.");
      }
    } else {
      alert("No invoice link available for this order.");
    }
    setMenuOpen(false);
  };

  // Send single-order consolidated invoice (same flow as InvoicesPanel but for one order)
  const handleSendInvoice = async () => {
    try {
      const pictures = Array.isArray(selectedOrder?.pictures)
        ? selectedOrder.pictures
        : [];
      if (pictures.length === 0) {
        alert("This order has no pictures/line items to invoice.");
        return;
      }

      const customerId =
        customerData?.freshbooksClientId?.id ||
        customerData?.freshbooksClientId ||
        null;
      if (!customerId) {
        alert(
          "This customer does not have a FreshBooks client ID. Cannot create invoice."
        );
        return;
      }

      setIsCreatingInvoice(true);

      const createInvoiceFn = httpsCallable(
        getFunctions(),
        "createConsolidatedInvoice"
      );
      const payload = {
        pictures,
        invoiceNumber: undefined,
        poNumber: "",
        emailRecipients: [],
        customerId,
        userId: selectedOrder?.customerId,
        rate: customerData?.rate ?? 0,
        paymentType: "Net 30",
      };

      const result = await createInvoiceFn(payload);
      const { invoiceId, pdfUrl } = result?.data || {};
      console.log("✅ Single-order invoice created:", { invoiceId, pdfUrl });

      if (pdfUrl) {
        alert(`Invoice created! You can download it here:\n${pdfUrl}`);
        const win = window.open(pdfUrl, "_blank");
        if (!win || win.closed || typeof win.closed === "undefined") {
          console.warn("Popup blocked; showing URL in alert instead.");
        }
      } else {
        alert(`Invoice created! ID: ${invoiceId || "(unknown)"}`);
      }

      // Also update the stackedOrders doc for this user: remove this order and set lastCleared
      try {
        const stackedRef = doc(db, "stackedOrders", selectedOrder.customerId);
        await updateDoc(stackedRef, {
          orders: arrayRemove(selectedOrder.id),
          lastCleared: serverTimestamp(),
        });
        console.log(
          "✅ Updated stackedOrders for user",
          selectedOrder.customerId
        );
      } catch (updateErr) {
        console.error("❌ Failed to update stackedOrders:", updateErr);
      }
    } catch (err) {
      console.error("❌ Error creating invoice:", err);
      alert("Failed to create invoice. See console for details.");
    } finally {
      setIsCreatingInvoice(false);
    }
  };

  return (
    <div className="od">
      {!!cropToast && (
        <div
          style={{
            position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)',
            background: '#1f2937', color: '#fff', padding: '6px 12px', borderRadius: 12,
            boxShadow: '0 6px 20px rgba(0,0,0,0.25)', zIndex: 5000, fontFamily: 'Anek Latin'
          }}
        >
          {cropToast}
        </div>
      )}
      {/* header */}
      <div className="od-head">
        <div className="od-title">
          <button className="op-link od-back" onClick={onBack}>
            ← Back
          </button>
          <h2>Order ID: {selectedOrder.id}</h2>
          <div className="od-sub">Submitted {createdAt}</div>
          <div className="od-badges">
            <span className={statusInfo.cls}>{statusInfo.label}</span>
          </div>
        </div>
        <div className="od-head-actions">
          <button className="op-btn">Edit</button>
          <div className="od-menu">
            <button className="op-btn" onClick={() => setMenuOpen((v) => !v)}>
              More actions ▾
            </button>

            {menuOpen && (
              <div className="od-menu__list">
                <button className="od-menu__item" onClick={viewInvoice}>
                  View invoice
                </button>
                <button
                  className="od-menu__item"
                  onClick={() => setMenuOpen(false)}
                >
                  Create shipping label
                </button>
                <button
                  className="od-menu__item"
                  onClick={() => setMenuOpen(false)}
                >
                  Duplicate
                </button>
              </div>
            )}
          </div>
          <div className="od-menu">
            <button
              className="op-btn"
              onClick={() => {
                setStatusOpen((v) => !v);
                setMenuOpen(false);
              }}
            >
              Set Status ▾
            </button>
            {statusOpen && (
              <div className="od-menu__list">
                <button
                  className="od-menu__item"
                  onClick={() => {
                    handleStatusChange(selectedOrder.id, "Pending");
                    setStatusOpen(false);
                  }}
                >
                  Pending
                </button>
                <button
                  className="od-menu__item"
                  onClick={() => {
                    handleStatusChange(selectedOrder.id, "Downloaded");
                    setStatusOpen(false);
                  }}
                >
                  Downloaded
                </button>
                <button
                  className="od-menu__item"
                  onClick={() => {
                    handleStatusChange(selectedOrder.id, "In Progress");
                    setStatusOpen(false);
                  }}
                >
                  In Progress
                </button>
                <button
                  className="od-menu__item"
                  onClick={() => {
                    handleStatusChange(selectedOrder.id, "Completed");
                    setStatusOpen(false);
                  }}
                >
                  Completed
                </button>
                <button
                  className="od-menu__item"
                  onClick={() => {
                    handleStatusChange(selectedOrder.id, "Cancelled");
                    setStatusOpen(false);
                  }}
                >
                  Cancelled
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* grid: left (items/summary/timeline) + right (customer/addresses) */}
      <div className="od-grid">
        <div className="od-col od-col--left">
          {/* Order Items */}
          <section className="od-card">
            <div className="od-card__header">
              <div className="od-card__title">Order Items</div>
              <div>
                <button
                  className="op-btn op-btn--primary"
                  onClick={handleBuildSheets}
                  disabled={isBuildingSheets}
                  title="Build arranged sheets from pictures and attach to order"
                >
                  {isBuildingSheets
                    ? `Building… (${buildUploadedCount}/${buildUploadTotal})`
                    : "Build Sheets"}
                </button>
              </div>
            </div>

            {/* Thumbs */}
            <div className="od-thumbs">
              {canvasEntries.map((entry, i) => {
                const src = entry.url;
                const qty = entry.quantity;
                const size = imageSizes[i];
                return (
                  <div key={i} className="od-thumb">
                    <img src={src} alt={`Canvas ${i + 1}`} />
                    <div className="od-thumb__meta">
                      <div className="od-thumb__title">Canvas {i + 1}</div>
                      <div className="od-thumb__sub">
                        {size ? `${size.widthIn}" × ${size.heightIn}"` : "—"}
                      </div>
                      <div className="od-thumb__sub">Quantity: {qty}</div>
                    </div>
                    <div className="od-thumb__actions">
                      <button
                        className="op-btn"
                        onClick={() => setEnlargedImage(src)}
                      >
                        Preview
                      </button>
                      <button
                        className="op-btn"
                        onClick={() => {
                          fetch(src)
                            .then((r) => r.blob())
                            .then((blob) => {
                              const url = window.URL.createObjectURL(blob);
                              const a = document.createElement("a");
                              a.href = url;
                              a.download = `canvas-${i + 1}.png`;
                              document.body.appendChild(a);
                              a.click();
                              a.remove();
                              window.URL.revokeObjectURL(url);
                            });
                        }}
                      >
                        Download
                      </button>
                    </div>
                  </div>
                );
              })}
              <div style={{ borderBottom: "1px dashed var(--op-border)" }} />

              {(localPictures || []).map((pic, i) => {
                const src = pic?.file;
                const size = pictureSizes[i];
                return (
                  <div key={i} className="od-thumb">
                    <img src={src} alt={`${pic.name} ${i + 1}`} />
                    <div className="od-thumb__meta">
                      <div className="od-thumb__title">{pic.name}</div>
                      <div className="od-thumb__sub">
                        Quantity: {pic.quantity}
                      </div>
                      <div className="od-thumb__sub">
                        {pic.widthIn}" × {pic.heightIn}"
                      </div>
                    </div>
                    <div className="od-thumb__actions">
                      <button
                        className="op-btn"
                        onClick={() => setEnlargedImage(src)}
                      >
                        Preview
                      </button>
                      <button
                        className="op-btn"
                        onClick={() => {
                          fetch(src)
                            .then((r) => r.blob())
                            .then((blob) => {
                              const url = window.URL.createObjectURL(blob);
                              const a = document.createElement("a");
                              a.href = url;
                              a.download = `canvas-${i + 1}.png`;
                              document.body.appendChild(a);
                              a.click();
                              a.remove();
                              window.URL.revokeObjectURL(url);
                            });
                        }}
                      >
                        Download
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="od-actions od-actions--row">
              <button className="op-btn">Fulfill item</button>
              <button className="op-btn">Create shipping label</button>
            </div>
          </section>

          {/* Modify Order: Attach Pictures */}
          <section className="od-card">
            <div className="od-card__header">
              <div className="od-card__title">Modify Order</div>
            </div>
            <div className="od-rows">
              <div className="od-row">
                <span>Add method</span>
                <div>
                  <label style={{ marginRight: 12 }}>
                    <input
                      type="radio"
                      checked={addMode === "url"}
                      onChange={() => setAddMode("url")}
                    />{" "}
                    Attach by Firebase URL
                  </label>
                  <label>
                    <input
                      type="radio"
                      checked={addMode === "upload"}
                      onChange={() => setAddMode("upload")}
                    />{" "}
                    Upload file to Firebase
                  </label>
                </div>
              </div>

              {addMode === "url" ? (
                <>
                  <div className="od-row">
                    <span>Firebase URL</span>
                    <input
                      type="text"
                      value={newUrl}
                      onChange={(e) => setNewUrl(e.target.value)}
                      placeholder="https://firebasestorage.googleapis.com/..."
                      style={{ width: "100%" }}
                    />
                  </div>
                  <div className="od-row">
                    <span>Name (optional)</span>
                    <input
                      type="text"
                      value={newUrlName}
                      onChange={(e) => setNewUrlName(e.target.value)}
                      placeholder="Display name"
                    />
                  </div>
                  <div className="od-row">
                    <span>Quantity</span>
                    <input
                      type="number"
                      min={1}
                      value={newUrlQty}
                      onChange={(e) => setNewUrlQty(e.target.value)}
                      style={{ width: 80 }}
                    />
                  </div>
                  <div className="od-actions od-actions--row">
                    <button
                      className="op-btn op-btn--primary"
                      onClick={handleAttachViaUrl}
                      disabled={isAttaching}
                    >
                      {isAttaching ? "Attaching…" : "Attach picture"}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="od-row">
                    <span>Image file</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        setUploadFile(e.target.files?.[0] || null)
                      }
                    />
                  </div>
                  <div className="od-row">
                    <span>Name</span>
                    <input
                      type="text"
                      value={uploadName}
                      onChange={(e) => setUploadName(e.target.value)}
                      placeholder="e.g., design.png"
                    />
                  </div>
                  <div className="od-row">
                    <span>Quantity</span>
                    <input
                      type="number"
                      min={1}
                      value={uploadQty}
                      onChange={(e) => setUploadQty(e.target.value)}
                      style={{ width: 80 }}
                    />
                  </div>
                  <div className="od-actions od-actions--row">
                    <button
                      className="op-btn op-btn--primary"
                      onClick={handleAttachViaUpload}
                      disabled={isAttaching}
                    >
                      {isAttaching ? "Uploading…" : "Upload & attach"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Order Summary */}
          <section className="od-card">
            <div className="od-card__header">
              <div className="od-card__title">Order Summary</div>
              <span className={paymentInfo.cls}>
                Payment {paymentInfo.success ? "received" : "pending"}
              </span>
            </div>
            <div className="od-rows">
              <div className="od-row">
                <span>Subtotal</span>
                {money(selectedOrder?.subtotal ?? selectedOrder?.total ?? 0)}
              </div>
              {customerData?.stripeFee === true ? (
                <div className="od-row">
                  <span>Stripe Fee</span>

                  {money(selectedOrder?.total - selectedOrder?.subtotal)}
                </div>
              ) : null}
              <div className="od-row od-row--total">
                <span>Total</span>
                {money(selectedOrder?.total ?? 0)}
              </div>
            </div>
            <div className="od-actions od-actions--row">
              <button
                className="op-btn"
                onClick={handleSendInvoice}
                disabled={isCreatingInvoice}
              >
                {isCreatingInvoice ? "Creating..." : "Send invoice"}
              </button>
              <button className="op-btn">Collect payment</button>
            </div>
          </section>

          {/* Timeline */}
          <section className="od-card">
            <div className="od-card__header">
              <div className="od-card__title">Timeline</div>
            </div>
            <p className="od-muted">Canvasses</p>
            <div className="od-comment">
              <input placeholder="Leave a comment…" />
              <button className="op-btn">Post</button>
            </div>
          </section>
        </div>

        {/* Right column */}
        <aside className="od-col od-col--right">
          <section className="od-card">
            <div className="od-card__header">
              <div className="od-card__title">Notes</div>
            </div>
            <ul className="od-note-list">
              {internalNotes && internalNotes.length > 0 ? (
                internalNotes.map((n, i) => (
                  <li key={i} className="od-note">
                    <div className="od-note__text">{n.text}</div>
                    <div className="od-note__meta">
                      {n.authorName || n.authorEmail || "Staff"} •{" "}
                      {n.createdAt
                        ? new Date(n.createdAt).toLocaleString()
                        : ""}
                    </div>
                  </li>
                ))
              ) : (
                <li className="od-note od-note--empty">
                  No internal notes yet.
                </li>
              )}
            </ul>
            <div className="od-noteform">
              <textarea
                placeholder="Add a private note for staff…"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                rows={3}
              />
              <button
                className="op-btn op-btn--primary"
                onClick={handleAddInternalNote}
              >
                Add note
              </button>
            </div>
          </section>

          <section className="od-card">
            <div className="od-card__header">
              <div className="od-card__title">Customer</div>
            </div>
            <div className="od-list">
              <div className="od-list__item">
                <div className="od-avatar">
                  {(customerName || "A").slice(0, 2).toUpperCase()}
                </div>
                <div className="od-list__meta">
                  <div className="od-list__title">{customerName}</div>
                  <div className="od-list__sub">
                    {customerData?.ordersCount
                      ? `${customerData.ordersCount} Orders`
                      : "1 Order"}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="od-card">
            <div className="od-card__header">
              <div className="od-card__title">Contact Information</div>
            </div>
            <div className="od-rows">
              <div className="od-row">
                <EmailOutlined />

                {customerData?.email ? (
                  <a href={`mailto:${customerData.email}`}>
                    {customerData.email}
                  </a>
                ) : (
                  "N/A"
                )}
              </div>
              <div className="od-row">
                <PhoneOutlined />
                {customerData?.phone || "No phone number"}
              </div>
            </div>
          </section>

          <section className="od-card">
            <div className="od-card__header">
              <div className="od-card__title">Shipping address</div>
            </div>
            <div className="od-address">
              <div>{customerName}</div>
              <div>
                {selectedOrder?.shippingAddress?.line1 ||
                  selectedOrder?.address1 ||
                  "—"}
              </div>
              <div>
                {selectedOrder?.shippingAddress?.city ||
                  selectedOrder?.city ||
                  ""}{" "}
                {selectedOrder?.shippingAddress?.zip ||
                  selectedOrder?.zip ||
                  ""}
              </div>
              <div>
                {selectedOrder?.shippingAddress?.country ||
                  selectedOrder?.country ||
                  "United States"}
              </div>
              {selectedOrder?.phone && <div>{selectedOrder.phone}</div>}
            </div>
          </section>

          <section className="od-card">
            <div className="od-card__header">
              <div className="od-card__title">Billing address</div>
            </div>
            <div className="od-muted">Same as shipping address</div>
          </section>
        </aside>
      </div>

      {/* Preview Overlay (contained, scaled for easier viewing) */}
      {enlargedImage && (
        <div
          className="op-modal"
          onClick={() => setEnlargedImage(null)}
          style={{
            position: "fixed",
            inset: 0,
            width: "100vw",
            height: "100vh",
            backgroundColor: "rgba(0,0,0,0.75)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 4000,
            padding: 12,
          }}
        >
          <div
            className="op-modal__content"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#fff",
              borderRadius: 12,
              boxShadow: "0 18px 60px rgba(0,0,0,0.45)",
              padding: 12,
              maxWidth: "90vw",
              maxHeight: "90vh",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              position: "relative",
              overflow: "auto",
            }}
          >
            {/* close */}
            <button
              onClick={() => setEnlargedImage(null)}
              aria-label="Close preview"
              style={{
                position: "absolute",
                top: 8,
                right: 8,
                border: "none",
                background: "rgba(0,0,0,0.6)",
                color: "#fff",
                borderRadius: 8,
                padding: "6px 10px",
                cursor: "pointer",
              }}
            >
              Close ✕
            </button>
            <img
              src={enlargedImage}
              alt="Preview"
              style={{
                display: "block",
                maxWidth: "85vw",
                maxHeight: "80vh",
                width: "auto",
                height: "auto",
                objectFit: "contain",
                backgroundColor: "#ababab",
                backgroundImage:
                  "linear-gradient(45deg, #ccc 25%, transparent 25%),\
                   linear-gradient(-45deg, #ccc 25%, transparent 25%),\
                   linear-gradient(45deg, transparent 75%, #ccc 75%),\
                   linear-gradient(-45deg, transparent 75%, #ccc 75%)",
                backgroundSize: "20px 20px",
                backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0px",
                border: "4px solid #fff",
                borderRadius: 8,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
