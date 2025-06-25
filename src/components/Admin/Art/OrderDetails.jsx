import React, { useState, useEffect } from "react";
import {
  Box,
  Typography,
  IconButton,
  Divider,
  Button,
  Dialog,
  DialogContent,
  Select,
  MenuItem,
  Card,
  Stack,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { collection, addDoc, doc, updateDoc, getDoc } from "firebase/firestore";

export default function OrderDetails({
  selectedOrder,
  handleCloseDetails,
  handleStatusChange,
  db,
  customerData,
  setSelectedOrder, // <-- make sure setSelectedOrder is passed as a prop
}) {
  const [localTotal, setLocalTotal] = useState(selectedOrder.total);

  useEffect(() => {
    setLocalTotal(selectedOrder.total);
  }, [selectedOrder.total]);

  if (!selectedOrder) return null;

  return (
    <Box
      variant="outlined"
      sx={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        backgroundColor: "rgba(0, 0, 0, 0.75)",
        zIndex: 5,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <Card
        sx={{
          backgroundColor: "rgb(202, 202, 202)",
          borderRadius: "5px",
          boxShadow: "0px 6px 30px rgba(0,0,0,0.4)",
          maxWidth: "600px",
          width: "90%",
          textAlign: "left",
          fontFamily: "Anek Latin",
          color: "#333",
          position: "relative",
          maxHeight: "80vh",
          overflowY: "auto",
        }}
      >
        <Box padding={1}>
          <Stack
            direction="row"
            sx={{ justifyContent: "space-between", alignItems: "center" }}
          >
            <Typography
              variant="h5"
              fontWeight={600}
              color="text.secondary"
              paddingLeft={1}
            >
              Order Summary
            </Typography>
            <IconButton onClick={handleCloseDetails}>
              <CloseIcon />
            </IconButton>
          </Stack>
        </Box>

        <Divider />

        <Box paddingY={1} paddingX={2}>
          <Stack
            direction="row"
            sx={{ justifyContent: "space-between", alignItems: "center" }}
          >
            <Box>
              <Typography variant="subtitle2" color="text.secondary">
                Order ID:
              </Typography>
              <Typography fontSize="1rem" color="text.secondary">
                {selectedOrder.id}
              </Typography>
            </Box>
            <Box>
              <Typography variant="subtitle2" color="text.secondary">
                Customer:
              </Typography>
              <Typography fontSize="1rem" color="text.secondary">
                {customerData.freshbooksClientId?.organization
                  ? customerData.freshbooksClientId.organization
                  : `${customerData.firstName} ${customerData.lastName}`}
              </Typography>
            </Box>
            <Box>
              <Typography variant="subtitle2" color="text.secondary">
                Created:
              </Typography>
              <Typography fontSize="1rem" color="text.secondary">
                {selectedOrder.createdAt?.toDate?.().toLocaleString([], {
                  dateStyle: "medium",
                  timeStyle: "short",
                }) || "Unknown date"}
              </Typography>
            </Box>
          </Stack>
        </Box>

        <Divider />

        <Box paddingY={1} paddingX={2}>
          <Stack
            direction="row"
            sx={{ justifyContent: "space-between", alignItems: "center" }}
          >
            <Box display={"flex"} flexDirection={"column"} gap={1}>
              <Typography variant="subtitle1" color="text.secondary">
                Total:{" "}
                <span style={{ fontWeight: 600 }}>
                  {localTotal ? `$${localTotal.toFixed(2)}` : "No"}
                </span>
              </Typography>
              <Typography variant="subtitle1" color="text.secondary">
                Paid:{" "}
                <span style={{ fontWeight: 600 }}>
                  {selectedOrder.paid ? "Yes" : "No"}
                </span>
              </Typography>
            </Box>

            <Box display={"flex"} flexDirection={"column"} gap={1}>
              <Button
                variant="contained"
                style={{
                  backgroundColor: "rgba(156, 156, 156, 0)",
                  color: "#5A6872",
                  fontWeight: 600,
                  boxShadow: "none"
                }}
                onClick={async () => {
                  const input = window.prompt(
                    "Enter the total price for this order:"
                  );
                  if (!input) {
                    console.log("⛔ Price entry cancelled.");
                    return;
                  }

                  const parsed = parseFloat(input);
                  if (isNaN(parsed) || parsed <= 0) {
                    alert("Please enter a valid positive number.");
                    return;
                  }

                  try {
                    const orderRef = doc(db, "artOrders", selectedOrder.id);
                    await updateDoc(orderRef, { total: parsed, status: "Due" });
                    const updatedSnap = await getDoc(orderRef);
                    if (updatedSnap.exists()) {
                      const updatedData = updatedSnap.data();
                      if (typeof setSelectedOrder === "function") {
                        setSelectedOrder(prev => ({ ...prev, ...updatedData }));
                        setLocalTotal(updatedData.total);
                      }
                    }
                    handleStatusChange(selectedOrder.id, "Due");

                    await addDoc(collection(db, "mail"), {
                      to: customerData.email,
                      message: {
                        subject: "Your Order Quote Is Ready – See Our Designs",
                        html: `
          <div style="font-family: 'Anek Latin', sans-serif; background-color: #f5f7fa; padding: 40px;">
            <div style="max-width: 600px; margin: auto; background-color: white; border-radius: 10px; overflow: hidden; box-shadow: 0 5px 15px rgba(0,0,0,0.1);">
              <div style="background-color: #1e1e2f; padding: 20px; text-align: center;">
                <h1 style="color: #ffffff; margin: 0;">Quote Available</h1>
                <p style="color: #cfcfcf; margin: 5px 0 0;">Next Steps for Your Order</p>
              </div>
              <div style="padding: 30px;">
                <h2 style="color: #333;">🧾 A price has been set for your request!</h2>
                <p style="color: #777;">Have questions? Email us at <a href="mailto:cs@seeourdesigns.com">cs@seeourdesigns.com</a></p>
              </div>
              <div style="background-color: #f0f0f0; text-align: center; padding: 15px; font-size: 12px; color: #999;">
                &copy; ${new Date().getFullYear()} See Our Designs. All rights reserved.
              </div>
            </div>
          </div>
        `,
                      },
                    });

                    console.log("📨 Quote email added to Firestore mail queue");
                  } catch (error) {
                    console.error(
                      "Error setting price and sending email:",
                      error
                    );
                  }
                }}
              >
                Set Price
              </Button>
              <Select
                value={selectedOrder.status}
                onChange={handleStatusChange}
                variant="outlined"
                size="small"
                MenuProps={{ disablePortal: true }}
                sx={{


                  color: "#5A6872",
                  borderRadius: "5px",
                  fontWeight: 600,
                  fontSize: "0.85rem",
                  width: "fit-content",
                  px: 1,
                  py: 0.5,

                  "& .MuiSelect-select": {
                    paddingRight: "24px",
                    paddingY: "6px",
                  },
                  "& .MuiOutlinedInput-notchedOutline": {
                    border: "none"
                  },
                  "&:hover .MuiOutlinedInput-notchedOutline": {
                    border: "none"
                  },
                  "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
                    border: "none"
                  }
                }}
              >
                <MenuItem value="Pending" >PENDING</MenuItem>
                <MenuItem value="Due">DUE</MenuItem>
                <MenuItem value="Paid">PAID</MenuItem>
                <MenuItem value="In Progress">IN PROGRESS</MenuItem>
                <MenuItem value="Completed">COMPLETED</MenuItem>
                <MenuItem value="Cancelled">CANCELLED</MenuItem>
              </Select>
            </Box>
          </Stack>
        </Box>
        <Divider/>

        {selectedOrder.attachments?.length > 0 && (
          <Box paddingY={2}>
            <Typography variant="subtitle1" color="text.secondary" fontWeight={600} gutterBottom marginX={2}>
              Uploaded Images
            </Typography>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
              {selectedOrder.attachments.map((img, index) => (
                <>
                <Box

                  key={index}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 2,
marginX:2,
                    borderRadius: 2,

                  }}
                >
                  <img
                    src={img.url}
                    alt={`Uploaded ${index + 1}`}
                    style={{ maxHeight: "80px", borderRadius: "4px" }}
                  />
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="body2" color="text.secondary">
                      {img.instructions || "No instructions"}
                    </Typography>
                  </Box>
                  <Button
                    variant="outlined"
                    onClick={() => {
                      fetch(img.url)
                        .then((response) => response.blob())
                        .then((blob) => {
                          const url = window.URL.createObjectURL(blob);
                          const link = document.createElement("a");
                          link.href = url;
                          link.download = `${img.name}`;
                          link.style.display = "none";
                          document.body.appendChild(link);
                          link.click();
                          document.body.removeChild(link);
                          window.URL.revokeObjectURL(img.url);
                        });
                    }}
                  >
                    Download
                  </Button>
                </Box>
                <Divider/>
                </>
              ))}

            </Box>
          </Box>
        )}
      </Card>
    </Box>
  );
}
