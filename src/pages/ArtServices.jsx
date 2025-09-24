import React, { useEffect, useState } from "react";
import UploadButton from "../components/ArtPage/UploadButton";
import ArtImageBox from "../components/ArtPage/ArtConfig";
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
  uploadString,
} from "firebase/storage";
import {
  getFirestore,
  doc,
  setDoc,
  updateDoc,
  getDocs,
  collection,
  getDoc,
  Timestamp,
} from "firebase/firestore";
import { v4 as uuidv4 } from "uuid"; // to generate unique file IDs
import { getAuth } from "firebase/auth";
import { Box, Typography, Button } from "@mui/material";
import { useNavigate } from "react-router-dom";
import SendButton from "../components/ArtPage/SendButton";
import ErrorFileType from "../components/ArtPage/ErrorFileType";
import OrderSent from "../components/ArtPage/OrderSent";

export default function ArtServices() {
  const db = getFirestore();
  const storage = getStorage();

  const [files, setFiles] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [showError, setShowError] = useState(false);
  const [instructions, setInstructions] = useState([]);
  const [names, setNames] = useState([]);
  const [success, setSuccess] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (files.length > 0) {
      const filePreviews = files.map((file) => URL.createObjectURL(file));
      setPreviews(filePreviews);
    }
  }, [files]);

  const handleFileChange = (e) => {
    const selected = Array.from(e.target.files);
    setFiles(selected);
    setInstructions(Array(selected.length).fill(""));
    // Only allow png, jpg, jpeg files
    // Allowed file types with labels for clarity
    const allowedTypes = [
      // PNG
      "image/png", // .png

      // JPEG/JPG
      "image/jpeg", // .jpg, .jpeg
      "image/jpg", // .jpg (some browsers)

      // SVG
      "image/svg", // .svg (non-standard, most browsers use image/svg+xml)

      // BMP
      "image/bmp", // .bmp
      "image/x-ms-bmp", // .bmp (alternative MIME type)

      // TIFF
      "image/tiff", // .tif, .tiff
      "image/x-tiff", // .tif, .tiff (alternative MIME type)
    ];
    const filtered = selected.filter((file) =>
      allowedTypes.includes(file.type)
    );
    setFiles(filtered);
    setInstructions(Array(filtered.length).fill(""));
    setNames(filtered.map((file) => file.name.replace(/\.[^/.]+$/, "")));
    if (filtered.length < selected.length) {
      setShowError(true);
    }
  };

  const handleInstructionChange = (index, value) => {
    const updated = [...instructions];
    updated[index] = value;
    setInstructions(updated);
  };

  const handleNameChange = (index, value) => {
    const updated = [...names];
    updated[index] = value;
    setNames(updated);
  };

  const generateUniqueId = async () => {
    let exists = true;
    let id = "";
    while (exists) {
      id = Math.floor(10000000 + Math.random() * 90000000).toString();
      const snapshot = await getDocs(collection(db, "artOrders"));
      exists = snapshot.docs.some((doc) => doc.id === id);
    }
    return id;
  };

  const handleSubmit = async () => {
    const auth = getAuth();
    const user = auth.currentUser;
    const customerId = user ? user.uid : "unknown";

    console.log("Customer ID:", customerId);

    const orderId = await generateUniqueId();

    console.log("Generated Order ID:", orderId);

    // First, create the Firestore doc so rules can validate it
    await setDoc(doc(db, "artOrders", orderId), {
      attachments: [],
      createdAt: Timestamp.now(),
      status: "Pending",
      customerId: customerId,
    });

    // Wait for Firestore doc to be readable/propagated
    let canAccess = false;
    for (let i = 0; i < 10; i++) {
      const snap = await getDoc(doc(db, "artOrders", orderId));
      if (snap.exists()) {
        console.log("Firestore doc is now accessible.");
        canAccess = true;
        break;
      }
      console.log("Waiting for Firestore doc to propagate...");
      await new Promise((res) => setTimeout(res, 300));
    }
    if (!canAccess) {
      alert("Upload failed: Firestore doc not accessible yet.");
      return;
    }

    const orderData = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const ext = file.name.split(".").pop();
      const baseName = names[i].replace(/\.[^/.]+$/, "");
      const cleanName = `${baseName}`;
      const fileRef = ref(storage, `artServices/${orderId}/${cleanName}`);

      console.log(`Uploading file ${file.name} as ${cleanName}`);

      await uploadBytes(fileRef, file);
      const url = await getDownloadURL(fileRef);

      console.log(`Uploaded ${cleanName} to ${url}`);

      orderData.push({
        name: cleanName,
        url,
        instructions: instructions[i],
      });
    }

    console.log("Final orderData:", orderData);

    await updateDoc(doc(db, "artOrders", orderId), {
      attachments: orderData,
    });

    setSuccess(true);
    setFiles([]);
    setPreviews([]);
    setInstructions([]);
    setNames([]);
  };

  const canSubmit =
    files.length > 0 &&
    names.every((name) => name.trim() !== "") &&
    instructions.every((instr) => instr.trim() !== "");

  return (
    <>
      {showError && <ErrorFileType onClick={() => setShowError(false)} />}

      <div
        className="art-services-page"
        style={{
          fontFamily: "Anek Latin",
          color: "#5A6872",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: { sm: "column", m: "row" }, // Make it a row
            minHeight: "50vh",
          }}
        >
          {/* Left Column */}
          <div
            style={{
              marginLeft: "5%",
              width: "300px",
              padding: "1rem",
              height: "50vh",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              fontWeight: "bold",
              fontSize: "1rem",
            }}
          >
            <h1>Need help with art?</h1>
            <p
              style={{
                fontSize: "1rem",
                padding: "0.75rem",
                fontWeight: "lighter",
                textAlign: "center",
                marginTop: "-1rem",
              }}
            >
              Upload your file(s) below and our team will assist in making your
              work ready for print!
            </p>

            <UploadButton onClick={handleFileChange} />

            <h2>Our Art Services Include:</h2>
            <ul
              style={{
                fontWeight: "lighter",
                textAlign: "left",
                fontSize: "1.4rem",
              }}
            >
              <li>Background Removal</li>
              <li>Vector Creation</li>
              <li>Image Upscaling</li>
            </ul>
          </div>

          {/* Middle Column */}
          <div
            style={{
              flex: 1,
              padding: "1rem",
              height: "50vh",
              overflowY: "scroll",
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "row",

                flexWrap: "wrap",
                justifyContent: "center",
              }}
            >
              {previews.map((src, index) => (
                <ArtImageBox
                  key={index}
                  index={index}
                  src={src}
                  nameValue={names[index]}
                  onNameChange={handleNameChange}
                  instructionsValue={instructions[index]}
                  onInstructionsChange={handleInstructionChange}
                />
              ))}
            </div>
          </div>

          {/* Right Column */}
          <div
            style={{
              marginRight: "5%",
              width: "300px",
              padding: "1rem",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              height: "50vh",
              fontWeight: "bold",
              fontSize: "1rem",
            }}
          >
            <h2 style={{ marginTop: "2rem" }}>Quote Pricing:</h2>
            <ul
              style={{
                fontWeight: "lighter",
                textAlign: "left",
                fontSize: "1.2rem",
                listStyleType: "disc",
                paddingLeft: "1.2rem",
              }}
            >
              <li>
                <strong>Easy</strong> – $15
                <br />
                <span style={{ fontSize: "1rem", fontWeight: "normal" }}>
                  Simple tasks like background removal or minor touch-ups.
                </span>
              </li>
              <li>
                <strong>Average</strong> – $30
                <br />
                <span style={{ fontSize: "1rem", fontWeight: "normal" }}>
                  More detailed edits such as image upscaling, moderate
                  vectorization, or color corrections.
                </span>
              </li>
              <li>
                <strong>Hard</strong> – $50
                <br />
                <span style={{ fontSize: "1rem", fontWeight: "normal" }}>
                  Complex vector tracing, redrawing, or combining multiple
                  elements into one design.
                </span>
              </li>
              <li>
                <strong>Conceptual Art</strong> – Custom Quote
                <br />
                <span style={{ fontSize: "1rem", fontWeight: "normal" }}>
                  Original artwork or full design ideas created from scratch
                  based on your vision.
                </span>
              </li>
            </ul>
          </div>
        </div>
        <div style={{ paddingBottom: "1rem" }}>
          {files.length > 0 && (
            <div style={{ marginTop: "2rem" }}>
              <SendButton onClick={handleSubmit} disabled={!canSubmit} />
            </div>
          )}
        </div>
        <div
          style={{
            padding: "4rem 6% 5rem",
            background:
              "linear-gradient(135deg, rgba(148,201,64,0.1), rgba(90,104,114,0.08))",
          }}
        >
          <Box
            sx={{
              maxWidth: 960,
              margin: "0 auto",
              textAlign: "center",
              p: { xs: 3, md: 5 },
              backgroundColor: "rgba(255,255,255,0.9)",
              borderRadius: 4,
              boxShadow: "0 18px 40px rgba(15, 23, 42, 0.12)",
            }}
          >
            <Typography
              variant="h4"
              component="h2"
              sx={{
                fontFamily: "Anek Latin",
                fontWeight: 700,
                color: "#1F2937",
              }}
            >
              Design Studio – Make Your Own Art
            </Typography>
            <Typography
              variant="body1"
              sx={{
                mt: 1.5,
                color: "#5A6872",
                maxWidth: 680,
                margin: "0 auto",
                lineHeight: 1.7,
              }}
            >
              Start with a blank canvas, drop in icons from our library, upload
              your graphics, and tweak every color and layer before sending it
              to print.
            </Typography>
            <Button
              variant="contained"
              color="success"
              size="large"
              sx={{ mt: 3, px: 4, py: 1.5, fontWeight: 600 }}
              onClick={() => navigate("/design-studio")}
            >
              Launch Design Studio
            </Button>
          </Box>
        </div>
        {success && <OrderSent onClick={() => navigate("/")} />}
      </div>
    </>
  );
}
