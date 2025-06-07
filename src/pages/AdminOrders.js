import React, { useState, useEffect } from "react";
import AdminPanel from "./AdminPanel";
import OrdersPanel from "./OrdersPanel";
import ImagesPanel from "./ImagesPanel";
import InvoicesPanel from "./InvoicesPanel";
import PaymentPanel from "./PaymentPanel";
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

  const fetchUsers = async () => {
    try {
      const response = await fetch("/api/users");
      const usersData = await response.json();
      setUsers(usersData);
    } catch (error) {
      console.error("❌ Failed to fetch users from API:", error);
    }
  };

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
        <Box sx={{ display: "flex", height: "100vh", bgcolor: "#f4f6f8" }}>
          <Box sx={{ width: 240, bgcolor: "#1e293b", color: "white", p: 2 }}>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
              <Button
                startIcon={<DashboardIcon />}
                variant={selectedPage === "admin" ? "contained" : "outlined"}
                onClick={() => setSelectedPage("admin")}
                sx={{
                  color: selectedPage === "admin" ? "white" : "#cdcdcd",
                  borderColor: "#1e293b",
                  mb: 1,
                  textTransform: "none",
                  justifyContent: "flex-start",
                }}
                fullWidth
              >
                Admin
              </Button>
              <Button
                startIcon={<ReceiptLongIcon />}
                variant={selectedPage === "orders" ? "contained" : "outlined"}
                onClick={() => {
                  setSelectedPage("orders");
                  fetchOrders();
                }}
                sx={{
                  color: selectedPage === "orders" ? "white" : "#cdcdcd",
                  borderColor: "#1e293b",
                  mb: 1,
                  textTransform: "none",
                  justifyContent: "flex-start",
                }}
                fullWidth
              >
                Orders
              </Button>
              <Button
                startIcon={<ImageIcon />}
                variant={selectedPage === "images" ? "contained" : "outlined"}
                onClick={() => setSelectedPage("images")}
                sx={{
                  color: selectedPage === "images" ? "white" : "#cdcdcd",
                  borderColor: "#1e293b",
                  mb: 1,
                  textTransform: "none",
                  justifyContent: "flex-start",
                }}
                fullWidth
              >
                Images
              </Button>
              <Button
                startIcon={<RequestQuoteIcon />}
                variant={selectedPage === "invoices" ? "contained" : "outlined"}
                onClick={() => setSelectedPage("invoices")}
                sx={{
                  color: selectedPage === "invoices" ? "white" : "#cdcdcd",
                  borderColor: "#1e293b",
                  mb: 1,
                  textTransform: "none",
                  justifyContent: "flex-start",
                }}
                fullWidth
              >
                Invoices
              </Button>
              <Button
                startIcon={<PaymentIcon />}
                variant={selectedPage === "payment" ? "contained" : "outlined"}
                onClick={() => setSelectedPage("payment")}
                sx={{
                  color: selectedPage === "payment" ? "white" : "#cdcdcd",
                  borderColor: "#1e293b",
                  textTransform: "none",
                  justifyContent: "flex-start",
                }}
                fullWidth
              >
                Payment
              </Button>
              <Button
                startIcon={<PaymentIcon />}
                variant={selectedPage === "users" ? "contained" : "outlined"}
                onClick={() => setSelectedPage("users")}
                sx={{
                  color: selectedPage === "users" ? "white" : "#cdcdcd",
                  borderColor: "#1e293b",
                  textTransform: "none",
                  justifyContent: "flex-start",
                }}
                fullWidth
              >
                Users
              </Button>
              <Button
                startIcon={<ReceiptLongIcon />}
                variant="outlined"
                onClick={deleteAllOrders}
                sx={{
                  color: "#cdcdcd",
                  borderColor: "#1e293b",
                  textTransform: "none",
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
            {selectedPage === "admin" && <AdminPanel />}
            {selectedPage === "orders" && (
              <OrdersPanel
                orders={orders}
                users={users}
                fetchOrders={fetchOrders}
              />
            )}
            {selectedPage === "images" && <ImagesPanel />}
            {selectedPage === "invoices" && <InvoicesPanel />}
            {selectedPage === "payment" && <PaymentPanel />}
            {selectedPage === "users" && <UsersPanel />}
          </Box>
        </Box>
      </ThemeProvider>
    );
  }
}
