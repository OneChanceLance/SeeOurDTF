import React, { useState, useEffect } from "react";
import AdminPanel from "./AdminPanel";
import OrdersPanel from "./OrdersPanel";
import ImagesPanel from "./ImagesPanel";
import { Card, CardContent, Typography, Box, Button, Chip } from "@mui/material";
import { styles } from "./muiStyles";
import { createTheme, ThemeProvider, CssBaseline } from "@mui/material";
import DashboardIcon from "@mui/icons-material/Dashboard";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import ImageIcon from "@mui/icons-material/Image";
import RequestQuoteIcon from "@mui/icons-material/RequestQuote";
import PaymentIcon from "@mui/icons-material/Payment";
import { getAuth } from "firebase/auth";
import { getDoc, doc, collection, getDocs, writeBatch, query, orderBy } from "firebase/firestore";
import { db } from "../firebase"; // adjust path as needed
import UsersPanel from "./UsersPanel"; // Import UsersPanel if needed
import { AttachMoney, Delete, DeleteForever, People, Person } from "@mui/icons-material";
import InvoicesPanel from "./InvoicesPanel";


export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [stackedOrders, setStackedOrders] = useState([]);
  const [selectedPage, setSelectedPage] = useState("admin");
  const [users, setUsers] = useState([]);
  const [isAuthorized, setIsAuthorized] = useState(null);
  const [newOrderCount, setNewOrderCount] = useState(0);
  const [newArtOrderCount, setNewArtOrderCount] = useState(0);
  const [resetSelectedOrder, setResetSelectedOrder] = useState(false);

  const [lastKnownOrderTimestamp, setLastKnownOrderTimestamp] = useState(() => {
    return parseInt(localStorage.getItem("lastKnownOrderTimestamp") || "0", 10);
  });

  const setupOrdersPolling = async () => {
    try {
      const snapshot = await getDocs(query(collection(db, "orders"), orderBy("createdAt", "desc")));
      const ordersData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      }));
      setOrders(ordersData);

      let latestTimestamp = 0;
      const lastKnown = parseInt(localStorage.getItem("lastKnownOrderTimestamp") || "0", 10);
      const newOrders = [];

      for (const doc of snapshot.docs) {
        const data = doc.data();
        const createdAt = data.createdAt?.toMillis?.();
        if (createdAt > latestTimestamp) latestTimestamp = createdAt;
        if (createdAt && createdAt > lastKnown) {
          newOrders.push({ id: doc.id, ...data });
        }
      }

      if (newOrders.length > 0 && Notification.permission === "granted") {
        new Notification("🧾 New DTF Order", {
          body: `${newOrders.length} new order${newOrders.length > 1 ? "s" : ""} received!`,
          icon: "/order-icon.png",
        });
      }

      if (latestTimestamp > lastKnown) {
        localStorage.setItem("lastKnownOrderTimestamp", latestTimestamp.toString());
      }

      setNewOrderCount(newOrders.length);
    } catch (error) {
      console.error("❌ Failed to fetch orders:", error);
    }
  };

  // Delete all orders function
  const deleteAllOrders = async () => {
    try {
      const snapshot = await getDocs(collection(db, "orders"));
      const batch = writeBatch(db);
      if (!window.confirm("Are you sure you want to delete ALL orders? This action cannot be undone.")) {
        return;
      }
      snapshot.forEach((doc) => {
        batch.delete(doc.ref);
      });
      await batch.commit();
      console.log("✅ All orders deleted.");
      setupOrdersPolling(); // Refresh the orders list
    } catch (error) {
      console.error("❌ Failed to delete all orders:", error);
    }
  };

  useEffect(() => {
    const auth = getAuth();
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (!user) {
        setIsAuthorized(false);
        return;
      }

      try {
        const snap = await getDoc(doc(db, "users", user.uid));
        const data = snap.data();
        if (data?.role === 1) {
          setIsAuthorized(true);
        } else {
          setIsAuthorized(false);
        }
      } catch (error) {
        console.error("Failed to fetch user role:", error);
        setIsAuthorized(false);
      }
      // Set up orders polling after auth state is determined
      return () => {
        unsubscribe();
      };
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const fetchArtOrders = async () => {
      try {
        const snapshot = await getDocs(query(collection(db, "artOrders"), orderBy("createdAt", "desc")));
        const ordersData = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        }));
        const lastVisit = parseInt(localStorage.getItem("lastVisitedArtOrdersPage") || "0", 10);
        const newOrders = ordersData.filter(order => {
          const createdAt = order.createdAt?.toMillis?.();
          return createdAt && createdAt > lastVisit;
        });
        setNewArtOrderCount(newOrders.length);
      } catch (error) {
        console.error("❌ Failed to fetch art orders:", error);
      }
    };

    fetchArtOrders();
  }, []);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, "users"));
        const usersData = querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        // Sort users by last name (assuming name is "First Last")
        usersData.sort((a, b) => {
          const getLastName = name => (name || "").split(" ").slice(-1)[0].toLowerCase();
          return getLastName(a.name).localeCompare(getLastName(b.name));
        });
        setUsers(usersData);
      } catch (error) {
        console.error("Error fetching users:", error);
      }

    };
    fetchUsers()
  }, []);

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, "orders"));
        const orderData = querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        // Sort users by last name (assuming name is "First Last")
        setOrders(orderData);
      } catch (error) {
        console.error("Error fetching orders:", error);
      }

    };
    fetchOrders()
  }, []);

  useEffect(() => {
    if (users.length === 0) return;

    const fetchStackedOrders = async () => {
      try {
        const snapshot = await getDocs(collection(db, "stackedOrders"));
        const stacked = snapshot.docs.map((docSnap) => {
          const orderData = docSnap.data();
          const userData = users.find((u) => u.id === docSnap.id) || null;

          const customerName =
            userData?.freshbooksClientId?.organization ||
            `${userData?.firstName || ""} ${userData?.lastName || ""}`.trim() ||
            "Unnamed Customer";

          return {
            id: docSnap.id,
            customerName,
            ...orderData,
          };
        });

        console.log("📦 Fetched stacked orders:", stacked);
        setStackedOrders(stacked);
      } catch (error) {
        console.error("❌ Failed to fetch stacked orders:", error);
      }
    };

    fetchStackedOrders();
  }, [users]);

  // Request notification permission on mount
  useEffect(() => {
    if (Notification.permission !== "granted") {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    if (resetSelectedOrder) {
      setResetSelectedOrder(false);
    }
  }, [resetSelectedOrder]);

  if (isAuthorized === false) {
    return (
      <Typography variant="h4" sx={{ p: 4 }}>
        Page Not Found
      </Typography>
    );
  }
  if (isAuthorized === true) {
    return (
      <Box sx={{ display: "flex", height: "auto", bgcolor: "rgb(255,255,255)", zIndex: 5, maxWidth: '90%', margin: '0 auto' }}>
        <Box sx={{ width: 240, bgcolor: "rgb(255,255,255)", color: "white", p: 2, zIndex: 5 }}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1, bgcolor: "rgb(255,255,255)", zIndex: 5 }}>
            <Button
              startIcon={<DashboardIcon />}
              variant={selectedPage === "contained"}
              onClick={() => setSelectedPage("admin")}
              sx={{
                color: selectedPage === "admin" ? "white" : "#5A6872",
                borderColor: "#1e293b",
                mb: 1,
                fontWeight: "bold",
                fontFamily: "Anek Latin",
                fontSize: "1.2rem",
                backgroundColor: selectedPage === "admin" ? "#94C940" : "transparent",
                textTransform: "uppercase",
                justifyContent: "flex-start",
              }}
              fullWidth
            >
              Dashboard
            </Button>
            <Button
              startIcon={<ReceiptLongIcon />}
              variant={selectedPage === "contained"}
              onClick={() => {
                setSelectedPage("orders");
                setupOrdersPolling();
                setResetSelectedOrder(true);
              }}
              sx={{
                color: selectedPage === "orders" ? "white" : "#5A6872",
                borderColor: "#1e293b",
                mb: 1,
                fontWeight: "bold",
                fontFamily: "Anek Latin",
                fontSize: "1.2rem",
                backgroundColor: selectedPage === "orders" ? "#94C940" : "transparent",
                textTransform: "uppercase",
                justifyContent: "flex-start",
              }}
              fullWidth
            >
              DTF Orders
              {newOrderCount > 0 && (
                <Chip
                  label={newOrderCount}
                  size="small"
                  sx={{
                    ml: 1,
                    backgroundColor: "rgb(237, 112, 112)",
                    color: "white",
                    fontWeight: "bold"
                  }}
                />
              )}
            </Button>
            <Button
              startIcon={<ImageIcon />}
              variant={selectedPage === "contained"}
              onClick={() => setSelectedPage("images")}
              sx={{
                color: selectedPage === "images" ? "white" : "#5A6872",
                borderColor: "#1e293b",
                mb: 1,
                fontWeight: "bold",
                fontFamily: "Anek Latin",
                fontSize: "1.2rem",
                backgroundColor: selectedPage === "images" ? "#94C940" : "transparent",
                textTransform: "uppercase",
                justifyContent: "flex-start",
              }}
              fullWidth
            >
              Art Orders
              {newArtOrderCount > 0 && (
                <Chip
                  label={newArtOrderCount}
                  size="small"
                  sx={{
                    ml: 1,
                    backgroundColor: "rgb(237, 112, 112)",
                    color: "white",
                    fontWeight: "bold"
                  }}
                />
              )}
            </Button>
            <Button
              startIcon={<People />}
              variant={selectedPage === "contained"}
              onClick={() => setSelectedPage("users")}
              sx={{
                color: selectedPage === "users" ? "white" : "#5A6872",
                borderColor: "#1e293b",
                mb: 1,
                fontWeight: "bold",
                fontFamily: "Anek Latin",
                fontSize: "1.2rem",
                backgroundColor: selectedPage === "users" ? "#94C940" : "transparent",
                textTransform: "uppercase",
                justifyContent: "flex-start",
              }}
              fullWidth
            >
              Clients
            </Button>
            <Button
              startIcon={<AttachMoney />}
              variant={selectedPage === "contained"}
              onClick={() => setSelectedPage("invoices")}
              sx={{
                color: selectedPage === "invoices" ? "white" : "#5A6872",
                borderColor: "#1e293b",
                mb: 1,
                fontWeight: "bold",
                fontFamily: "Anek Latin",
                fontSize: "1.2rem",
                backgroundColor: selectedPage === "invoices" ? "#94C940" : "transparent",
                textTransform: "uppercase",
                justifyContent: "flex-start",
              }}
              fullWidth
            >
              Invoices
            </Button>
          </Box>
        </Box>

        <Box sx={{ flexGrow: 1, p: 3, }}>
          {selectedPage === "admin" && (
            <Box>
              <AdminPanel />
            </Box>
          )}
          {selectedPage === "orders" && (
            <OrdersPanel
              key="orders-panel"
              orders={orders}
              users={users}
              fetchOrders={setupOrdersPolling}
              resetSelectedOrder={resetSelectedOrder}
            />
          )}
          {selectedPage === "images" && <ImagesPanel />}
          {selectedPage === "users" && <UsersPanel />}
          {selectedPage === "invoices" && <InvoicesPanel
            users={users}
            stackedOrders={stackedOrders}
            orders={orders}
          />}
        </Box>
      </Box>
    );
  }
}
