import React from "react";
import { DPI } from "../../config/dtfConfig";
import { collection, addDoc } from "firebase/firestore";
import { db } from "../../firebase"; // adjust the path if needed
import {
  Box,
  Typography,
  Button,
  Chip,
  Select,
  MenuItem,
  Divider,
  Paper,
  Dialog,
} from "@mui/material";
import PersonIcon from "@mui/icons-material/Person";
import EmailIcon from "@mui/icons-material/Email";
import ImageIcon from "@mui/icons-material/Image";
import MonetizationOnIcon from "@mui/icons-material/MonetizationOn";

export default function OrderDetails({
  selectedOrder,
  onBack,
  handleStatusChange,
  currentStatus,
  customerData,
}) {
  const [imageSizes, setImageSizes] = React.useState([]);
  const [enlargedImage, setEnlargedImage] = React.useState(null);

  React.useEffect(() => {
    if (!selectedOrder?.images) return;

    const loadSizes = async () => {
      const sizes = await Promise.all(
        selectedOrder.images.map(
          (src) =>
            new Promise((resolve) => {
              const img = new window.Image();
              img.onload = () =>
                resolve({
                  widthIn: (img.width / DPI).toFixed(2),
                  heightIn: (img.height / DPI).toFixed(2),
                });
              img.onerror = () => resolve({ widthIn: "N/A", heightIn: "N/A" });
              img.src = src;
            })
        )
      );
      setImageSizes(sizes);
    };

    loadSizes();
  }, [selectedOrder?.images]);

  if (!selectedOrder) return null;

  const createdAt =
    selectedOrder.createdAt?.toDate?.()?.toLocaleString() ||
    new Date(selectedOrder.createdAt).toLocaleString();
  const imageCount = selectedOrder.images?.length || 0;

  return (
    <Box
      sx={{
        position: "absolute",
        width: "100%",
        left: 0,
        top: 0,
        border: "1px solid #e0e0e0",
        boxShadow: "0 2px 6px rgba(0,0,0,0.06)",
        bgcolor: "#fff",
        zIndex: 10,
        maxHeight: "40rem",
        overflowY: "auto",
        transform: selectedOrder ? "translateX(0)" : "translateX(100%)",
        transition: "transform 0.4s ease",
        px: 3,
        py: 4,
      }}
    >
      <Button
        variant="text"
        onClick={onBack}
        color="#5A6872"
        sx={{ mb: 3, textAlign: "left" }}
      >
        ← Back to Orders
      </Button>

      <Typography
        variant="h5"
        sx={{ fontWeight: 600, mb: 1, color: "#5A6872" }}
      >
        Order Details
      </Typography>

      <Box sx={{ display: "flex", justifyContent: "space-between", mb: 3 }}>
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: 2,
            textAlign: "left",
          }}
        >
          <Box>
            <Typography variant="subtitle2" color="text.secondary">
              Order ID: {selectedOrder.id}
            </Typography>
          </Box>
          <Box>
            <Typography variant="subtitle2" color="text.secondary">
              Submitted {createdAt}
            </Typography>
          </Box>
          <Divider sx={{ my: 1 }} />
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              color: "#5A6872",
            }}
          >
            <PersonIcon fontSize="small" />
            <Typography>
              {customerData.freshbooksClientId?.organization ||
                `${customerData.firstName || ""} ${customerData.lastName || ""}`.trim() ||
                "Unnamed Customer"}
            </Typography>
          </Box>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              color: "#5A6872",
            }}
          >
            <EmailIcon fontSize="small" />
            <Typography>
              {customerData.email ? (
                <a
                  href={`mailto:${customerData.email}`}
                  style={{ color: "#5A6872", textDecoration: "none" }}
                >
                  {customerData.email}
                </a>
              ) : (
                "N/A"
              )}
            </Typography>
          </Box>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              color: "#5A6872",
            }}
          >
            <ImageIcon fontSize="small" />
            <Typography>
              {imageCount} image{imageCount !== 1 ? "s" : ""}
            </Typography>
          </Box>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              color: "#5A6872",
            }}
          >
            <MonetizationOnIcon fontSize="small" />
            <Typography>${selectedOrder?.total || "0.00"}</Typography>
          </Box>
        </Box>

        <Box>
          <Typography variant="subtitle2" color="text.secondary">
            Status
          </Typography>
          <Select
            value={currentStatus}
            onChange={async (e) => {
              const newStatus = e.target.value;
              handleStatusChange(selectedOrder.id, newStatus);

              if (newStatus === "Completed") {
                const shouldSendEmail = window.confirm(
                  "Do you want to send an order completion email to the customer?"
                );
                if (shouldSendEmail) {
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
                                <p style="color: #555;">Thank you for choosing us. You can view your order and download your assets using the button below.</p>
                                <div style="text-align: center; margin-top: 20px;">
                                  <a href="https://sodtf.com/completed/${selectedOrder.id}" target="_blank" style="display: inline-block; padding: 12px 24px; background-color: #0077cc; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">View Order Details</a>
                                </div>
                                <p style="color: #777;">Questions? Email us at <a href="mailto:cs@seeourdesigns.com">cs@seeourdesigns.com</a></p>
                              </div>
                              <div style="background-color: #f0f0f0; text-align: center; padding: 15px; font-size: 12px; color: #999;">
                                &copy; ${new Date().getFullYear()} See Our Designs. All rights reserved.
                              </div>
                            </div>
                          </div>
                        `,
                      },
                    });
                    console.log(
                      "📨 Completion email added to Firestore mail queue"
                    );
                  } catch (emailErr) {
                    console.error(
                      "❌ Failed to add completion email to mail queue:",
                      emailErr.stack || emailErr
                    );
                  }
                }
              }
            }}
            variant="outlined"
            size="small"
            displayEmpty
            sx={{
              borderRadius: "999px",
              fontWeight: 600,
              fontSize: "0.85rem",
              mt: 0.5,
              width: "fit-content",
              px: 1,
              py: 0.5,
              backgroundColor:
                currentStatus === "Pending"
                  ? "#d3d3d3"
                  : currentStatus === "In Progress"
                    ? "#b2ebf2"
                    : currentStatus === "Downloaded"
                      ? "#fff176"
                      : currentStatus === "Completed"
                        ? "#94C940"
                        : currentStatus === "Cancelled"
                          ? "#ffcdd2"
                          : "#eceff1",
              color: "#5A6872",
              "& .MuiSelect-select": {
                paddingRight: "24px",
                paddingY: "6px",
              },
            }}
          >
            <MenuItem
              value="Pending"
              sx={{
                backgroundColor: "#d3d3d3",
                color: "#5A6872",
                fontWeight: 600,
              }}
            >
              Pending
            </MenuItem>
            <MenuItem
              value="In Progress"
              sx={{
                backgroundColor: "#b2ebf2",
                color: "#5A6872",
                fontWeight: 600,
              }}
            >
              In Progress
            </MenuItem>
            <MenuItem
              value="Downloaded"
              sx={{
                backgroundColor: "#fff176",
                color: "#5A6872",
                fontWeight: 600,
              }}
            >
              Downloaded
            </MenuItem>
            <MenuItem
              value="Completed"
              sx={{
                backgroundColor: "#94C940",
                color: "#5A6872",
                fontWeight: 600,
              }}
            >
              Completed
            </MenuItem>
            <MenuItem
              value="Cancelled"
              sx={{
                backgroundColor: "#ffcdd2",
                color: "#5A6872",
                fontWeight: 600,
              }}
            >
              Cancelled
            </MenuItem>
          </Select>

          <Box sx={{ mt: 5, display: "flex", flexDirection: "column", gap: 2 }}>
            <Button
              variant="outlined"
              color="error"
              onClick={() => console.log("Deleting Order")}
              sx={{ fontWeight: 600 }}
            >
              Delete Order
            </Button>
            <Button
              variant="outlined"
              color="info"
              onClick={() => {
                if (selectedOrder.invoice.pdfUrl) {
                  const newTab = window.open(
                    selectedOrder.invoice.pdfUrl,
                    "_blank"
                  );
                  if (
                    !newTab ||
                    newTab.closed ||
                    typeof newTab.closed === "undefined"
                  ) {
                    alert(
                      "Popup blocked! Please allow popups for this site to view the invoice."
                    );
                  }
                } else {
                  alert("No invoice link available for this order.");
                }
              }}
              sx={{ fontWeight: 600 }}
            >
              View Invoice
            </Button>
          </Box>
        </Box>
      </Box>

      <Typography variant="h6" sx={{ mb: 1 }}>
        Files
      </Typography>
      <Box sx={{ display: "flex", gap: 3 }}>
        {/* Canvasses Column */}
        <Box sx={{ flex: 1, maxHeight: "60vh", overflowY: "auto", pr: 1 }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            DTF Sheets
          </Typography>
          {selectedOrder.images?.map((img, i) => (
            <Box
              key={i}
              sx={{
                p: 2,
                borderRadius: 2,
                background: "#f9f9f9",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 3,
                borderLeft: "5px solid rgb(86, 141, 203)",
                boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
                mb: 2,
              }}
            >
              <Box
                sx={{ flexShrink: 0, cursor: "pointer" }}
                onClick={() => setEnlargedImage(img)}
              >
                <img
                  src={img}
                  alt={`Canvas ${i + 1}`}
                  style={{
                    width: "100px",
                    height: "100px",
                    objectFit: "contain",
                    borderRadius: "8px",
                  }}
                />
              </Box>
              <Box sx={{ flexGrow: 1 }}>
                <Typography fontWeight={500} sx={{ fontFamily: "Anek Latin" }}>
                  Canvas {i + 1}
                </Typography>
                <Typography fontSize={14} color="text.secondary">
                  {imageSizes[i]
                    ? `${imageSizes[i].widthIn}" x ${imageSizes[i].heightIn}"`
                    : "Loading size..."}
                </Typography>
              </Box>
              <Box>
                <Button
                  variant="outlined"
                  sx={{
                    fontWeight: 600,
                    fontFamily: "Anek Latin",
                    borderRadius: 2,
                    borderColor: "#94C940",
                    color: "#5A6872",
                    "&:hover": {
                      borderColor: "#689f38",
                      backgroundColor: "#f4fff6",
                    },
                  }}
                  onClick={() => {
                    fetch(img)
                      .then((response) => response.blob())
                      .then((blob) => {
                        const url = window.URL.createObjectURL(blob);
                        const link = document.createElement("a");
                        link.href = url;
                        link.setAttribute(
                          "download",
                          `${customerData?.freshbooksClientId?.organization || customerData?.lastName || "order"} ${new Date().toLocaleDateString(undefined, { month: "2-digit", day: "2-digit" }).replace("/", "-")} ${selectedOrder.id} canvas-${i + 1}.png`
                        );
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                        window.URL.revokeObjectURL(url);
                      });
                  }}
                >
                  ⬇️ Download
                </Button>
              </Box>
            </Box>
          ))}
        </Box>

        {/* Pictures Column */}
        <Box sx={{ flex: 1, maxHeight: "60vh", overflowY: "auto", pl: 1 }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            Individual Pictures
          </Typography>
          {selectedOrder.pictures?.map((pic, index) => (
            <Box
              key={index}
              sx={{
                p: 2,
                borderRadius: 2,
                background: "#f9f9f9",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 3,
                borderLeft: "5px solid #8e44ad",
                boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
                mb: 2,
              }}
            >
              <Box
                sx={{ flexShrink: 0, cursor: "pointer" }}
                onClick={() => setEnlargedImage(pic.url)}
              >
                <img
                  src={pic.file}
                  alt={`Uploaded ${index + 1}`}
                  style={{
                    width: "100px",
                    height: "100px",
                    objectFit: "contain",
                    borderRadius: "8px",
                  }}
                />
              </Box>
              <Box sx={{ flexGrow: 1 }}>
                <Typography fontWeight={500} sx={{ fontFamily: "Anek Latin" }}>
                  {pic.name || `Picture ${index + 1}`}
                </Typography>
                <Typography fontSize={14} color="text.secondary">
                  {pic.widthIn && pic.heightIn
                    ? `${pic.widthIn}" x ${pic.heightIn}"`
                    : "Size not available"}
                </Typography>
              </Box>
              <Box>
                <Button
                  variant="outlined"
                  sx={{
                    fontWeight: 600,
                    fontFamily: "Anek Latin",
                    borderRadius: 2,
                    borderColor: "#94C940",
                    color: "#5A6872",
                    "&:hover": {
                      borderColor: "#689f38",
                      backgroundColor: "#f4fff6",
                    },
                  }}
                  onClick={() => {
                    fetch(pic.file)
                      .then((response) => response.blob())
                      .then((blob) => {
                        const url = window.URL.createObjectURL(blob);
                        const link = document.createElement("a");
                        link.href = url;
                        link.setAttribute(
                          "download",
                          `${pic.name || `picture-${index + 1}`}.png`
                        );
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                        window.URL.revokeObjectURL(url);
                      });
                  }}
                >
                  ⬇️ Download
                </Button>
              </Box>
            </Box>
          ))}
        </Box>
      </Box>

      {/* Download Files */}
      <Typography variant="h6" sx={{ mb: 1, fontFamily: "Anek Latin" }}>
        Download Files
      </Typography>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
        {selectedOrder.images?.map((img, index) => (
          <Button
            key={index}
            variant="outlined"
            sx={{
              textTransform: "none",
              fontWeight: 600,
              fontFamily: "Anek Latin",
              justifyContent: "flex-start",
              borderRadius: 2,
              borderColor: "#94C940",
              color: "#5A6872",
              "&:hover": {
                borderColor: "#689f38",
                backgroundColor: "#f4fff6",
              },
            }}
            onClick={() => {
              fetch(img)
                .then((response) => response.blob())
                .then((blob) => {
                  const url = window.URL.createObjectURL(blob);
                  const link = document.createElement("a");
                  link.href = url;
                  link.setAttribute("download", `canvas-${index + 1}.png`);
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                  window.URL.revokeObjectURL(url);
                });
            }}
          >
            ⬇️ Download Canvas {index + 1}
          </Button>
        ))}
      </Box>

      <Dialog
        open={Boolean(enlargedImage)}
        onClose={() => setEnlargedImage(null)}
        maxWidth="md"
      >
        <Box sx={{ p: 2, textAlign: "center", backgroundColor: "#fff" }}>
          <img
            src={enlargedImage}
            alt="Enlarged Canvas"
            style={{
              maxWidth: "100%",
              maxHeight: "90vh",
              borderRadius: "8px",
              objectFit: "contain",
            }}
          />
        </Box>
      </Dialog>
    </Box>
  );
}
