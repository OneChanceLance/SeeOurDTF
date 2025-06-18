import React, { useState, useEffect } from "react";
import AdminPanel from "./AdminPanel";
import OrdersPanel from "./OrdersPanel";
import ImagesPanel from "./ImagesPanel";
import { Card, CardContent, Typography, Box, Button } from "@mui/material";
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
import { People, Person } from "@mui/icons-material";

const theme = createTheme({
  typography: {
    fontFamily: '"Helvetica", "Arial", sans-serif',
    fontWeightMedium: 500,
    fontSize: 14,
    
  },
});

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [selectedPage, setSelectedPage] = useState("admin");
  const [users, setUsers] = useState([]);
  const [isAuthorized, setIsAuthorized] = useState(null);


  const fetchOrders = async () => {
    try {
      const snapshot = await getDocs(
        query(collection(db, "orders"), orderBy("createdAt", "desc"))
      );
      const ordersData = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setOrders(ordersData);
    } catch (error) {
      console.error("❌ Failed to fetch orders from Firestore:", error);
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
      fetchOrders(); // Refresh the orders list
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
    });

    return () => unsubscribe();
  }, []);

  if (isAuthorized === false) {
    return (
      <Typography variant="h4" sx={{ p: 4 }}>
        Page Not Found
      </Typography>
    );
  }
  if (isAuthorized === true) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Box sx={{ display: "flex", height: "auto", bgcolor: "rgb(255,255,255)", zIndex: 5 }}>
          <Box sx={{ width: 240, bgcolor: "rgb(255,255,255)", color: "white", p: 2, zIndex: 5}}>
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
                  fetchOrders();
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
                startIcon={<ReceiptLongIcon />}
                variant={selectedPage === "contained"}
                onClick={deleteAllOrders}
                sx={{
                  color: "rgb(221, 38, 38)",
                  borderColor: "#1e293b",
                  fontWeight: "bold",
                  fontFamily: "Anek Latin",
                  fontSize: "1rem",
                  textTransform: "uppercase",
                  justifyContent: "flex-start",
                  mt: 2,
                }}
                fullWidth
              >
                Delete All Orders
              </Button>
            </Box>
          </Box>

          <Box sx={{ flexGrow: 1, p: 3 }}>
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
                fetchOrders={fetchOrders}
              />
            )}
            {selectedPage === "images" && <ImagesPanel />}
            {selectedPage === "users" && <UsersPanel />}
          </Box>
        </Box>
      </ThemeProvider>
    );
  }
}
