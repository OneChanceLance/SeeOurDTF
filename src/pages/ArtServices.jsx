import React, { useEffect, useState } from "react";
import UploadButton from "../components/ArtPage/UploadButton";
import { getStorage, ref, uploadBytes, getDownloadURL, uploadString } from "firebase/storage";
import { getFirestore, doc, setDoc, updateDoc, getDocs, collection, getDoc, Timestamp } from "firebase/firestore";
import { v4 as uuidv4 } from "uuid"; // to generate unique file IDs
import { getAuth } from "firebase/auth";
import { Box, Typography, Button } from "@mui/material";
import { useNavigate } from "react-router-dom";
import SendButton from "../components/ArtPage/SendButton";

export default function ArtServices() {
  const db = getFirestore();
  const storage = getStorage();

  const [files, setFiles] = useState([]);
  const [previews, setPreviews] = useState([]);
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
    setNames(selected.map(file => file.name));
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
      exists = snapshot.docs.some(doc => doc.id === id);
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
      customerid: customerId,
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
      const ext = file.name.split('.').pop() || 'png';
      const cleanName = names[i].includes('.') ? names[i] : `${names[i]}.${ext}`;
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
      response: [""],
    });

    setSuccess(true);
    setFiles([]);
    setPreviews([]);
    setInstructions([]);
    setNames([]);
  };

  const canSubmit = files.length > 0 && names.every(name => name.trim() !== "") && instructions.every(instr => instr.trim() !== "");

  return (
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
          flexDirection: "row", // Make it a row
          height: "100vh",
        }}
      >
        {/* Left Column */}
        <div
          style={{
            width: "300px",
            padding: "2rem",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            fontWeight: "bold",
            fontSize: "1rem",
          }}
        >
          <h1>Need help with art?</h1>
          <p style={{ fontSize: "1rem", padding: "0.75rem", fontWeight: "lighter", textAlign: "center", marginTop: "-1rem" }}>
            Upload your file(s) below and our team will assist in making your work ready for print!
          </p>

          <UploadButton onClick={handleFileChange} />

          <h2>Our Art Services Include:</h2>
          <ul style={{ fontWeight: "lighter", textAlign: "left", fontSize: "1.4rem" }}>
            <li>Background Removal</li>
            <li>Vector Creation</li>
            <li>Image Upscaling</li>
          </ul>
        </div>

        {/* Right Column */}
        <div
          style={{
            flex: 1,
            padding: "2rem",
            overflowY: "auto",
          }}
        >
          <div style={{ display: "flex", flexDirection: "row", gap: "2rem", flexWrap: "wrap" }}>
            {previews.map((src, index) => (
              <div key={index} style={{ marginTop: "1rem", minWidth: "200px", maxWidth: "220px" }}>
                <img src={src} alt={`preview-${index}`} style={{ width: "100px", height: "auto" }} />
                <input
                  type="text"
                  placeholder="Enter custom name"
                  value={names[index]}
                  onChange={(e) => handleNameChange(index, e.target.value)}
                  style={{
                    marginTop: "0.5rem",
                    width: "100%",
                    padding: "10px",
                    borderRadius: "6px",
                    border: "1px solid #ccc",
                    fontSize: "1rem",
                    fontFamily: "Anek Latin"
                  }}
                />
                <input
                  type="text"
                  placeholder="Enter instructions"
                  value={instructions[index]}
                  onChange={(e) => handleInstructionChange(index, e.target.value)}
                  style={{
                    marginTop: "0.5rem",
                    width: "100%",
                    padding: "10px",
                    borderRadius: "6px",
                    border: "1px solid #ccc",
                    fontSize: "1rem",
                    fontFamily: "Anek Latin"
                  }}
                />
              </div>
            ))}
          </div>

          {files.length > 0 && (
            <div style={{ marginTop: "2rem" }}>
              <SendButton onClick={handleSubmit} disabled={!canSubmit} />
            </div>
          )}
        </div>
      </div>
      {success && (
        <Box sx={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          backgroundColor: 'rgba(0, 0, 0, 0.75)',
          zIndex: 1301,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
        }}>
          <Box sx={{
            backgroundColor: '#ffffff',
            padding: '2.5rem 3rem',
            borderRadius: '12px',
            boxShadow: '0px 6px 30px rgba(0,0,0,0.4)',
            maxWidth: '500px',
            textAlign: 'center',
            fontFamily: 'Anek Latin',
            color: '#333',
          }}>
            <Typography variant="h4" sx={{ mb: 2, fontFamily: 'Anek Latin', color: '#A7C667', fontWeight: 'bold' }}>
              Success!
            </Typography>
            <Typography variant="h6" sx={{ fontFamily: 'Anek Latin', mb: 1, color: '#5A6872' }}>
              Your art service order has been successfully sent.
            </Typography>
            <Typography variant="body1" sx={{ fontFamily: 'Anek Latin', mb: 3, color: '#5A6872' }}>
              Thank you for your order. You’ll receive a confirmation email shortly and order details will be attached to your account.
            </Typography>
            <Button
              variant="contained"
              color="primary"
              sx={{
                mb: 1,
                backgroundColor: '#A7C667',
                color: 'white',
                borderRadius: '8px',
                px: 3,
                py: 0,
                fontWeight: '1000',
                fontFamily: 'Anek Latin',
                fontSize: '1.4rem',
                textTransform: 'uppercase',
                '&:hover': {
                  backgroundColor: '#A7C667',
                }
              }}
              onClick={() => navigate('/')}
            >
              Return Home
            </Button>
          </Box>
        </Box>
      )}
    </div>
  );
}
