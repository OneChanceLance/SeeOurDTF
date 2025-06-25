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
import CircularProgress from "@mui/material/CircularProgress";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import SaveIcon from "@mui/icons-material/Save";
import { styles } from "./muiStyles";
import { doc, getDoc, updateDoc, deleteDoc } from "firebase/firestore";
import { db } from "../firebase";
import OrderCard from "../components/Orders/orderCard"; // adjust path as needed
import OrderDetails from "../components/Orders/orderDetails";
import Pagination from "@mui/material/Pagination";

function OrdersPanel({ orders, users, fetchOrders, resetSelectedOrder }) {
  const [orderStatusUpdates, setOrderStatusUpdates] = useState({});
  const [userDetails, setUserDetails] = useState({});
  const [previewToggles, setPreviewToggles] = useState({});
  const [searchTerm, setSearchTerm] = useState("");
  const [activeOrder, setActiveOrder] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const togglePreview = (orderId) => {
    setPreviewToggles((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

    useEffect(() => {
      if (resetSelectedOrder) {
        setActiveOrder(false);
      }
    }, [resetSelectedOrder]);
  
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
    const now = Date.now();
    localStorage.setItem("lastVisitedOrdersPage", now.toString());
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) return;
      const fetchUsers = async () => {
        const newUserDetails = { ...userDetails };
        const missingCustomerIds = orders
          .map((order) => order.customerId)
          .filter((id, i, arr) => !newUserDetails[id] && arr.indexOf(id) === i); // unique and missing only

        const userFetches = missingCustomerIds.map(async (id) => {
          const docRef = doc(db, "users", id);
          const docSnap = await getDoc(docRef);
          return {
            id,
            data: docSnap.exists() ? docSnap.data() : { firstName: "Loading", lastName: "" }
          };
        });

        const results = await Promise.all(userFetches);
        results.forEach(({ id, data }) => {
          newUserDetails[id] = data;
        });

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

  const handleStatusChange = async (orderId, newStatus) => {
    try {
      setOrderStatusUpdates((prev) => ({
        ...prev,
        [orderId]: newStatus,
      }));

      const orderRef = doc(db, "orders", orderId);
      await updateDoc(orderRef, { status: newStatus });
      console.log(`✅ Order ${orderId} status updated to ${newStatus} in Firestore.`);
    } catch (error) {
      console.error(`❌ Failed to update order ${orderId} status:`, error);
    }
  };

  return (
    <Box sx={{ position: 'relative',}}>
      <Box sx={{ display: 'flex', transition: 'transform 0.5s ease' }}>
        {/* Order list */}
        <Box
          sx={{
            width: '-webkit-fill-available',
            paddingRight: 5,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 2 }}>
            <TextField
              label="Search by customer/organization/id"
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
            <Box sx={{ maxHeight: "60vh", overflowY: "auto", pr: 1 }}>
              {(() => {
                const filteredOrders = orders
                  .filter((order) => {
                    const user = userDetails[order.customerId];
                    const fullName = user ? `${user.firstName} ${user.lastName}`.toLowerCase() : "";
                    const orderId = order.id?.toString().toLowerCase() ?? "";
                    const companyName = user ? `${user.freshbooksClientId?.organization}`.toLowerCase() : ""
                    const search = searchTerm.toLowerCase();
                    return fullName.includes(search) || orderId.includes(search) || companyName.includes(search);
                  })
                  .sort((a, b) => {
                    const aDate = a.createdAt?.toDate?.() ?? new Date(a.createdAt);
                    const bDate = b.createdAt?.toDate?.() ?? new Date(b.createdAt);
                    return bDate - aDate;
                  });

                const itemsPerPage = 15;
                const totalPages = Math.ceil(filteredOrders.length / itemsPerPage);
                const paginatedOrders = filteredOrders.slice(
                  (currentPage - 1) * itemsPerPage,
                  currentPage * itemsPerPage
                );

                return (
                  <>
                    {paginatedOrders.map((order) => {
                      if (!order || !order.id) {
                        console.warn("Missing order or _id:", order);
                        return null;
                      }

                      const user = userDetails[order.customerId];
                      const customerName =
                        user?.freshbooksClientId?.organization ||
                        `${user?.firstName || ""} ${user?.lastName || ""}`.trim() ||
                        "Unnamed Customer";
                      const imageCount = order.images?.length || 0;
                      const createdAt = order.createdAt?.toDate?.() || new Date(order.createdAt);

                      return (
                        <OrderCard
                          key={order.id}
                          order={{
                            id: order.id,
                            customerName,
                            images: order.images,
                            createdAt,
                            status: order.status,
                          }}
                          onClick={() =>
                            setActiveOrder({
                              ...order,
                              customerName,
                              customerData: userDetails[order.customerId],
                            })
                          }
                        />
                      );
                    })}
                    <Box sx={{ display: "flex", justifyContent: "center", mt: 2 }}>
                      <Pagination
                        count={totalPages}
                        page={currentPage}
                        onChange={(e, value) => setCurrentPage(value)}
                        color="primary"
                      />
                    </Box>
                  </>
                )
              })()}
            </Box>
          )}
        </Box>
        {/* Order details panel */}
        {activeOrder ? (
          userDetails[activeOrder.customerId] ? (
            <OrderDetails
              selectedOrder={activeOrder}
              onBack={() => setActiveOrder(null)}
              handleStatusChange={handleStatusChange}
              currentStatus={orderStatusUpdates[activeOrder.id]}
              customerData={userDetails[activeOrder.customerId]}
            />
          ) : (
            <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "300px", width: "100%" }}>
              <CircularProgress sx={{ color: "#94C940" }} />
            </Box>
          )
        ) : null}
      </Box>
    </Box>
  );
}

export default OrdersPanel;

