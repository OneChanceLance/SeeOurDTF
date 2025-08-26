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
  Chip,
} from "@mui/material";
import CircularProgress from "@mui/material/CircularProgress";
import { doc, getDoc, updateDoc, deleteDoc } from "firebase/firestore";
import { db } from "../firebase";
import OrderCard from "../components/Orders/orderCard"; // adjust path as needed
import OrderDetails from "../components/Orders/orderDetails";
import Pagination from "@mui/material/Pagination";
import "./ordersPanel.scss";

function OrdersPanel({ orders, users, fetchOrders, resetSelectedOrder }) {
  const [orderStatusUpdates, setOrderStatusUpdates] = useState({});
  const [userDetails, setUserDetails] = useState({});
  const [previewToggles, setPreviewToggles] = useState({});

  // Search
  const [searchTerm, setSearchTerm] = useState('');

  const [sortDirection, setSortDirection] = useState("asc");

  const [searchBy, setSearchBy] = useState(""); // 'name' | 'orderId' | 'imageName' | 'all'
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

  // Detect any pending orders older than 2 days
  const stalePendingOrders = orders.filter((o) => {
    const status = String(o.status || "").toLowerCase();
    if (status !== "pending") return false;
    const created = o.createdAt?.toDate?.() ?? new Date(o.createdAt);
    if (!(created instanceof Date) || isNaN(created)) return false;
    const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
    return Date.now() - created.getTime() > TWO_DAYS_MS;
  });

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

  const getImageName = (img) => {
    // Accepts either a string URL or an object like { url, name }
    if (!img) return "";
    if (typeof img === "string") {
      try {
        const noQuery = img.split("?")[0];
        const lastSeg = noQuery.split("/").pop() || "";
        return lastSeg.toLowerCase();
      } catch (_) {
        return String(img).toLowerCase();
      }
    }
    if (typeof img === "object") {
      if (img.name) return String(img.name).toLowerCase();
      if (img.url) {
        const noQuery = img.url.split("?")[0];
        const lastSeg = noQuery.split("/").pop() || "";
        return lastSeg.toLowerCase();
      }
    }
    return "";
  };

  const getMatchLabels = (order) => {
    const labels = [];
    const s = searchTerm.toLowerCase().trim();
    if (!s) return labels;

    const user = userDetails[order.customerId];
    const fullName = user
      ? `${user.firstName || ""} ${user.lastName || ""}`.toLowerCase()
      : "";
    const companyName = user && user.freshbooksClientId?.organization
      ? String(user.freshbooksClientId.organization).toLowerCase()
      : "";
    const orderId = order.id?.toString().toLowerCase() ?? "";
    const hasName = fullName.includes(s) || companyName.includes(s);
    const hasOrderId = orderId.includes(s);
    const hasImageName = Array.isArray(order.pictures)
      ? order.pictures.some((img) => getImageName(img).includes(s))
      : false;

    // Respect the searchBy mode: only include the relevant label(s)
    const pushIf = (cond, text) => cond && labels.push(text);
    if (searchBy === "name") {
      pushIf(hasName, "Has matching name");
    } else if (searchBy === "orderId") {
      pushIf(hasOrderId, "Has matching order ID");
    } else if (searchBy === "imageName") {
      pushIf(hasImageName, "Has matching picture name");
    } else { // "all"
      pushIf(hasName, "Has matching name");
      pushIf(hasOrderId, "Has matching order ID");
      pushIf(hasImageName, "Has matching picture name");
    }

    return labels;
  };

  return (
    <Box sx={{ position: 'relative', height: '100%' }}>
      <Box sx={{ display: 'flex', transition: 'transform 0.5s ease' }}>
        {/* Order list */}
        <Box
          sx={{
            width: '-webkit-fill-available',
            paddingRight: 5,
          }}
        >


          {stalePendingOrders.length > 0 && (
            <Box
              sx={{
                mt: 1.5,
                mb: 1.5,
                px: 2,
                py: 1,
                borderRadius: 1,
                backgroundColor: "#FFF7ED", // light amber
                border: "1px solid #FDBA74",
              }}
            >
              <Typography variant="body2" sx={{ color: "#9A3412", fontWeight: 600 }}>
                ⚠️ {stalePendingOrders.length} pending order{stalePendingOrders.length === 1 ? "" : "s"} older than 2 days.
              </Typography>
            </Box>
          )}
          <div className="searchHeader">
            <button
              color="primary"
              onClick={fetchOrders}
              className="refresh"
            >
              <svg xmlns="http://www.w3.org/2000/svg" x="0px" y="0px" width="100" height="100" viewBox="0 0 30 30">
                <path d="M 15 3 C 12.031398 3 9.3028202 4.0834384 7.2070312 5.875 A 1.0001 1.0001 0 1 0 8.5058594 7.3945312 C 10.25407 5.9000929 12.516602 5 15 5 C 20.19656 5 24.450989 8.9379267 24.951172 14 L 22 14 L 26 20 L 30 14 L 26.949219 14 C 26.437925 7.8516588 21.277839 3 15 3 z M 4 10 L 0 16 L 3.0507812 16 C 3.562075 22.148341 8.7221607 27 15 27 C 17.968602 27 20.69718 25.916562 22.792969 24.125 A 1.0001 1.0001 0 1 0 21.494141 22.605469 C 19.74593 24.099907 17.483398 25 15 25 C 9.80344 25 5.5490109 21.062074 5.0488281 16 L 8 16 L 4 10 z"></path>
              </svg>
              REFRESH
            </button>
            <input
              className="search"
              label="Search"
              placeholder="Search"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
            />
            <select
              className="search"
              value={searchBy}
              onChange={(e) => {
                const val = e.target.value;
                setSearchBy(val);
                setSortDirection(val === "status" ? "pending" : "asc");
              }}
            >
              <option value="">Filter by...</option>
              <option value="orderId">Order ID</option>
              <option value="name">Name</option>
              <option value="status">Status</option>
            </select>
            {searchBy && searchBy !== "name" && (
              <select
                className="search second-filter"
                value={sortDirection}
                onChange={(e) => setSortDirection(e.target.value)}
              >
                {searchBy === "lastGenerated" ? (
                  <>
                    <option value="desc">Newest</option>
                    <option value="asc">Oldest</option>
                  </>
                ) : searchBy === "status" ? (
                  <>
                    <option value="pending">Pending</option>
                    <option value="downloaded">Downloaded</option>
                    <option value="inProgress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </>
                ) : (<>
                  <option value="asc">Ascending</option>
                  <option value="desc">Descending</option>
                </>)}
              </select>
            )}
          </div>


          {orders.length === 0 ? (
            <p>No Orders</p>
          ) : (
            <Box sx={{ maxHeight: "60vh", overflowY: "auto", pr: 1 }}>
              {(() => {
                const filteredOrders = orders
                  .filter((order) => {
                    const search = searchTerm.toLowerCase().trim();
                    if (!search) {
                      // When search is empty, still allow status filtering below
                    }

                    const user = userDetails[order.customerId];
                    const fullName = user
                      ? `${user.firstName || ""} ${user.lastName || ""}`.toLowerCase()
                      : "";
                    const companyName = user && user.freshbooksClientId?.organization
                      ? String(user.freshbooksClientId.organization).toLowerCase()
                      : "";
                    const orderId = order.id?.toString().toLowerCase() ?? "";

                    const matchesName = fullName.includes(search) || companyName.includes(search);
                    const matchesOrderId = orderId.includes(search);
                    const matchesImageName = Array.isArray(order.pictures)
                      ? order.pictures.some((img) => getImageName(img).includes(search))
                      : false;

                    // Base match from the selected searchBy mode
                    const baseMatch = (() => {
                      if (!search) return true; // show all when search box is empty (before status filter)
                      switch (searchBy) {
                        case "name":
                          return matchesName;
                        case "orderId":
                          return matchesOrderId;
                        case "imageName":
                          return matchesImageName;
                        case "all":
                        default:
                          return matchesName || matchesOrderId || matchesImageName;
                      }
                    })();

                    // If filtering by status, only include orders with the selected status
                    const statusValues = ["pending", "downloaded", "inProgress", "completed", "cancelled"]; // allowed values in UI
                    const statusFilterActive = searchBy === "status" && statusValues.includes(sortDirection);
                    const matchesStatus = statusFilterActive
                      ? String(order.status || "").toLowerCase() === sortDirection.toLowerCase()
                      : true;

                    return baseMatch && matchesStatus;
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
                    {filteredOrders.length === 0 && (
                      <Typography variant="body2" sx={{ textAlign: "center", mt: 2 }}>
                        No Orders Found
                      </Typography>
                    )}
                    {filteredOrders.length > 0 && paginatedOrders.map((order) => {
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
                          matchLabels={getMatchLabels(order)}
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
                    {filteredOrders.length > 0 && (
                      <Box sx={{ display: "flex", justifyContent: "center", mt: 2 }}>
                        <Pagination
                          count={totalPages}
                          page={currentPage}
                          onChange={(e, value) => setCurrentPage(value)}
                          color="primary"
                        />
                      </Box>
                    )}
                  </>
                )
              })()}
            </Box>
          )}
        </Box>
        {/* Order details panel */}

      </Box>
      {
        activeOrder ? (
          userDetails[activeOrder.customerId] ? (
            <OrderDetails
              selectedOrder={activeOrder}
              onBack={() => setActiveOrder(null)}
              handleStatusChange={handleStatusChange}
              currentStatus={orderStatusUpdates[activeOrder.id]}
              customerData={userDetails[activeOrder.customerId]}
            />
          ) : (
            <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "300px", width: "auto" }}>
              <CircularProgress sx={{ color: "#94C940" }} />
            </Box>
          )
        ) : null
      }
    </Box >
  );
}

export default OrdersPanel;
