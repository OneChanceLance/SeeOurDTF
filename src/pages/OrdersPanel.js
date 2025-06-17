import React, { useState, useEffect } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import JSZip from "jszip";
import { saveAs } from "file-saver";
import {
  Card,
  CardContent,
  Typography,
  Box,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  TextField,
  MenuItem,
  IconButton,
  Button,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import SaveIcon from "@mui/icons-material/Save";
import { styles } from "./muiStyles";
import { doc, getDoc, updateDoc, deleteDoc } from "firebase/firestore";
import { db } from "../firebase";

function OrdersPanel({ orders, users, fetchOrders }) {
  const [orderStatusUpdates, setOrderStatusUpdates] = useState({});
  const [userDetails, setUserDetails] = useState({});
  const [previewToggles, setPreviewToggles] = useState({});
  const [searchTerm, setSearchTerm] = useState("");
  const togglePreview = (orderId) => {
    setPreviewToggles((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  const handleDownloadAll = async (order) => {
    const zip = new JSZip();
    const customerId = order.customerId;
    const docRef = doc(db, "users", customerId);
    const docSnap = await getDoc(docRef);
    const userData = docSnap.exists() ? docSnap.data() : {};
    const folderName = userData.freshbooksClientId?.organization || userData.lastName || "order";
    const folder = zip.folder(folderName);

    await Promise.all(
      order.images.map(async (img, i) => {
        const response = await fetch(img.url || img);
        const blob = await response.blob();
        folder.file(`image-${i + 1}.png`, blob);
      })
    );

    const content = await zip.generateAsync({ type: "blob" });
    saveAs(content, `${folderName}.zip`);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) return;
      const fetchUsers = async () => {
        const newUserDetails = { ...userDetails };
        for (const order of orders) {
          const customerId = order.customerId;
          if (!newUserDetails[customerId]) {
            const docRef = doc(db, "users", customerId);
            const docSnap = await getDoc(docRef);
            if (docSnap.exists()) {
              newUserDetails[customerId] = docSnap.data();
            } else {
              newUserDetails[customerId] = { firstName: "Loading", lastName: "" };
            }
          }
        }
        setUserDetails(newUserDetails);
      };
      if (orders.length > 0) fetchUsers();
    });
    return () => unsubscribe();
  }, [orders]);

  useEffect(() => {
    // Sort orders by createdAt descending before using them for initial statuses
    const sortedOrders = [...orders].sort((a, b) => {
      const aDate =
        a.createdAt?.toDate?.() ??
        (typeof a.createdAt === "string" ? new Date(a.createdAt) : null);
      const bDate =
        b.createdAt?.toDate?.() ??
        (typeof b.createdAt === "string" ? new Date(b.createdAt) : null);
      if (!aDate || !bDate) return 0;
      return bDate - aDate;
    });
    const initialStatuses = {};
    sortedOrders.forEach((order) => {
      initialStatuses[order.id] = order.status;
    });
    setOrderStatusUpdates(initialStatuses);
  }, [orders]);

  const handleStatusChange = (orderId, newStatus) => {
    setOrderStatusUpdates((prev) => ({
      ...prev,
      [orderId]: newStatus,
    }));
  };

  return (
    <>
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 2 }}>
        <TextField
          label="Search by customer name"
          variant="outlined"
          size="small"
          fullWidth
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
        <Button
          variant="outlined"
          color="warning"
          onClick={fetchOrders}
          startIcon={<span role="img" aria-label="refresh"></span>}
          sx={{ whiteSpace: "nowrap" }}
        >
          Refresh Orders
        </Button>
      </Box>
      {orders.length === 0 ? (
        <p>No Orders</p>
      ) : (
        <Box sx={{ maxHeight: "50vh", overflowY: "auto", pr: 1 }}>
          {orders
            .filter((order) => {
              const user = userDetails[order.customerId];
              const fullName = user
                ? `${user.firstName} ${user.lastName}`.toLowerCase()
                : "";
              return fullName.includes(searchTerm.toLowerCase());
            })
            .sort((a, b) => {
              const aDate = a.createdAt?.toDate?.() ?? new Date(a.createdAt);
              const bDate = b.createdAt?.toDate?.() ?? new Date(b.createdAt);
              return bDate - aDate;
            })
            .map((order) => {
              if (!order || !order.id) {
                console.warn("Missing order or _id:", order);
                return null;
              }

              const user = userDetails[order.customerId];
              const customerName = user
                ? `${user.firstName} ${user.lastName}`
                : "Loading...";
              const currentStatus =
                orderStatusUpdates[order.id] ?? order.status ?? "";

              return (
                <Accordion
                  key={order._id}
                  sx={{
                    mb: 2,
                    boxShadow: 3,
                    borderRadius: 2,
                    overflow: "hidden",
                    border: "1px solid #e0e0e0",
                    backgroundColor: "#fafafa",
                  }}
                >
                  <AccordionSummary
                    expandIcon={<ExpandMoreIcon />}
                    sx={{ px: 3, py: 2 }}
                  >
                    <Box
                      sx={{
                        display: "flex",
                        justifyContent: "space-between",
                        width: "100%",
                        alignItems: "center",
                      }}
                    >
                      <Box>
                        <Typography variant="h6" component="span">
                          {user
                            ? `${user.lastName}, ${user.firstName}`
                            : "Loading"}
                          , {order.images?.length || 0} image
                          {order.images?.length === 1 ? "" : "s"}
                        </Typography>
                      </Box>
                      <Box
                        sx={{ display: "flex", alignItems: "center", gap: 1 }}
                      >
                        <Box
                          sx={{
                            display: "flex",
                            alignItems: "center",
                            bgcolor:
                              currentStatus === "Pending"
                                ? "#fdd835" // Yellow
                                : currentStatus === "Downloaded"
                                  ? "#4fc3f7" // Light Blue
                                  : currentStatus === "In Progress"
                                    ? "#64b5f6" // Blue
                                    : currentStatus === "Completed"
                                      ? "#81c784" // Green
                                      : currentStatus === "Cancelled"
                                        ? "#e57373" // Red
                                        : "#bdbdbd", // Grey for unknown
                            color: "white",
                            fontSize: 12,
                            fontWeight: "bold",
                            px: 1,
                            py: 0.5,
                            borderRadius: 1,
                          }}
                        >
                          {currentStatus}
                        </Box>
                        <Typography variant="body2" sx={{ color: "gray" }}>
                          Order ID: {order.id}
                        </Typography>
                      </Box>
                    </Box>
                  </AccordionSummary>
                  <AccordionDetails
                    sx={{ px: 3, py: 2, backgroundColor: "#fff" }}
                  >
                    <Typography variant="body1">
                      Customer ID: {order.customerId}
                    </Typography>
                    <Typography variant="body1">
                      Customer Name: {customerName}
                    </Typography>
                    {(() => {
                      const createdAt =
                        order.createdAt?.toDate?.() ??
                        (typeof order.createdAt === 'string'
                          ? new Date(order.createdAt)
                          : null);
                      const formattedDate = createdAt
                        ? createdAt.toLocaleString()
                        : "Invalid date";
                      return (
                        <Typography variant="body1" sx={{ mb: 1 }}>
                          Submitted: {formattedDate}
                        </Typography>
                      );
                    })()}
                    <Box
                      sx={{
                        display: "flex",
                        gap: 1,
                        flexWrap: "wrap",
                        mt: 2,
                        mb: 1,
                      }}
                    >
                      {["Pending", "Downloaded", "In Progress"].map(
                        (status) => {
                          const isCurrent =
                            orderStatusUpdates[order.id] === status;
                          return (
                            <Button
                              key={`${order._id}_${status}`}
                              variant={isCurrent ? "contained" : "outlined"}
                              color={
                                status === "Pending"
                                  ? "warning"
                                  : status === "Downloaded"
                                    ? "info"
                                    : "primary"
                              }
                              size="small"
                              onClick={async () => {
                                setOrderStatusUpdates((prev) => ({
                                  ...prev,
                                  [order.id]: status,
                                }));
                                try {
                                  const orderRef = doc(db, "orders", order.id);
                                  await updateDoc(orderRef, { status });
                                  console.log(`✅ Updated order ${order.id} to "${status}"`);
                                } catch (err) {
                                  console.error(`❌ Failed to update order ${order.id}:`, err);
                                }
                              }}
                            >
                              {status}
                            </Button>
                          );
                        }
                      )}
                      <Box sx={{ marginLeft: "auto", display: "flex", gap: 1 }}>
                        {["Completed", "Cancelled"].map((status) => {
                          const isCurrent =
                            orderStatusUpdates[order.id] === status;
                          const label =
                            status === "Completed"
                              ? "Complete Order"
                              : "Cancel Order";
                          return (
                            <Button
                              key={`${order._id}_${status}`}
                              variant={isCurrent ? "contained" : "outlined"}
                              color={
                                status === "Cancelled" ? "error" : "success"
                              }
                              size="small"
                              onClick={async () => {
                                setOrderStatusUpdates((prev) => ({
                                  ...prev,
                                  [order.id]: status,
                                }));
                                try {
                                  const orderRef = doc(db, "orders", order.id);
                                  await updateDoc(orderRef, { status });
                                  console.log(`✅ Updated order ${order.id} to "${status}"`);
                                } catch (err) {
                                  console.error(`❌ Failed to update order ${order.id}:`, err);
                                }
                              }}
                            >
                              {label}
                            </Button>
                          );
                        })}
                      </Box>
                    </Box>
                    <Typography variant="body1" sx={{ mt: 2 }}>
                      Images: {order.images?.length || 0}
                    </Typography>
                    <Box
                      sx={{
                        display: "flex",
                        gap: 2,
                        mb: 2,
                        alignItems: "center",
                      }}
                    >
                      <Button
                        variant="contained"
                        color="primary"
                        onClick={() => handleDownloadAll(order)}
                      >
                        Download All Files
                      </Button>
                      <Button
                        variant="outlined"
                        color="secondary"
                        onClick={() => togglePreview(order._id)}
                      >
                        {previewToggles[order._id]
                          ? "Hide Previews"
                          : "Preview Images"}
                      </Button>
                      <Box sx={{ marginLeft: "auto", display: "flex", gap: 1 }}>
                        <Button
                          variant="outlined"
                          color="info"
                          onClick={() => {
                            if (order.invoice.pdfUrl) {
                              const newTab = window.open(order.invoice.pdfUrl, "_blank");
                              if (!newTab || newTab.closed || typeof newTab.closed === 'undefined') {
                                alert("Popup blocked! Please allow popups for this site to view the invoice.");
                              }
                            } else {
                              alert("No invoice link available for this order.");
                            }
                          }}
                        >
                          View Invoice
                        </Button>
                        <Button
                          variant="outlined"
                          color="primary"
                          onClick={() => {
                            if (user?.email) {
                              window.location.href = `mailto:${user.email}`;
                            } else {
                              alert(
                                "No email address available for this customer."
                              );
                            }
                          }}
                        >
                          Send Email
                        </Button>
                        <Button
                          variant="outlined"
                          color="error"
                          onClick={async () => {
                            const confirmDelete = window.confirm(`Are you sure you want to delete order ${order.id}? This action cannot be undone.`);
                            if (!confirmDelete) return;

                            try {
                              await deleteDoc(doc(db, "orders", order.id));
                              console.log(`🗑️ Order ${order.id} deleted`);
                              fetchOrders();
                            } catch (error) {
                              console.error(`❌ Failed to delete order ${order.id}:`, error);
                              alert("Failed to delete the order.");
                            }
                          }}
                        >
                          Delete Order
                        </Button>
                      </Box>
                    </Box>
                    {previewToggles[order._id] && (
                      <Box
                        sx={{
                          mt: 2,
                          display: "flex",
                          flexWrap: "wrap",
                          gap: 2,
                        }}
                      >
                        {order.images.length > 0 ? (
                          order.images.map((img, index) => (
                            <Box
                              key={`${order._id}_img_${index}`}
                              sx={{
                                width: "calc(33.33% - 16px)",
                                minWidth: 180,
                              }}
                            >
                              <img
                                src={img}
                                alt={`Canvas Preview ${index + 1}`}
                                style={{
                                  width: "25%",
                                  height: "auto",
                                  borderRadius: 4,
                                }}
                              />
                            </Box>
                          ))
                        ) : (
                          <Typography variant="body2">
                            No previews available
                          </Typography>
                        )}
                      </Box>
                    )}
                  </AccordionDetails>
                </Accordion>
              );
            })}
        </Box>
      )}
    </>
  );
}

export default OrdersPanel;
