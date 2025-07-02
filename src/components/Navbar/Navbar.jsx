import React, { useEffect, useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import logo from "../images/sodtf logo dark horizontal.png"; // Adjust the path as necessary
import { auth, db } from "../../firebase";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import {
  AppBar,
  Toolbar,
  Box,
  Typography,
  Button,
  Avatar,
} from "@mui/material";
import { AccountCircle, Person4Rounded } from "@mui/icons-material";

function Navbar() {
  const [userRole, setUserRole] = useState(null);
  const [userEmail, setUserEmail] = useState(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const userDoc = await getDoc(doc(db, "users", user.uid));
        if (userDoc.exists()) {
          const data = userDoc.data();
          setUserRole(data.role);
          setUserEmail(user.email);
        }
      } else {
        setUserRole(null);
        setUserEmail(null);
      }
    });

    return () => unsubscribe();
  }, []);

  return (
    <AppBar
      position="static"
      color="transparent"
      elevation={0}
      sx={{ marginTop: 0  }}
    >
      <Toolbar
        sx={{ justifyContent: "space-between", flexDirection: "column", my: 1 }}
      >
        <Box sx={{ display: "flex", alignItems: "center", marginBottom: 1 }}>
          <img src={logo} alt="Logo" height="120" />
        </Box>
        <Box
          sx={{
            color: "#5A6872",
            maxWidth: "80rem",
            width: "90%",
            borderBottom: "1.5px solid #5A6872",
            my: 0.5,
          }}
        />
        <Box sx={{ display: "flex", gap: 15 }}>
          <Button
            component={Link}
            to="/"
            color="inherit"
            sx={{
              color: location.pathname === "/" ? "#94C940" : "#5A6872",
              fontFamily: "Anek Latin",
              fontWeight: "5px",
              fontSize: "1.1rem",
              textTransform: "uppercase",
              "&:hover": { color: "#94C940" },
            }}
          >
            Home
          </Button>
          <Button
            component={Link}
            to="/dtf-sheet-builder"
            color="#5A6872"
            sx={{
              color: location.pathname === "/dtf-sheet-builder" ? "#94C940" : "#5A6872",
              fontFamily: "Anek Latin",
              fontWeight: "5px",
              fontSize: "1.1rem",
              textTransform: "uppercase",
              "&:hover": { color: "#94C940" },
            }}
          >
            DTF Sheet Builder
          </Button>
          <Button
            component={Link}
            to="/art-services"
            color="#5A6872"
            sx={{
              color: location.pathname === "/art-services" ? "#94C940" : "#5A6872",
              fontFamily: "Anek Latin",
              fontWeight: "5px",
              fontSize: "1.1rem",
              textTransform: "uppercase",
              "&:hover": { color: "#94C940" },
            }}
          >
            Art Services
          </Button>
          <Button
            component={Link}
            to="/contact"
            color="#5A6872"
            sx={{
              color: location.pathname === "/contact" ? "#94C940" : "#5A6872",
              fontFamily: "Anek Latin",
              fontWeight: "5px",
              fontSize: "1.1rem",
              textTransform: "uppercase",
              "&:hover": { color: "#94C940" },
            }}
          >
            Contact
          </Button>
          {userRole === 1 ? (
            <Button
              component={Link}
              to="/admin"
              color="#5A6872"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                fontWeight: "normal",
                fontSize: "1.1rem",
                textTransform: "none",
                color: location.pathname === "/admin" ? "#94C940" : "#5A6872",
                "&:hover": { color: "#94C940" },
              }}>
                ADMIN
              </Button>
          ) : null }
          {!userEmail ? (
            <Button
              component={Link}
              to="/login"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                fontWeight: "normal",
                fontSize: "1.1rem",
                textTransform: "none",
                color: location.pathname === "/login" ? "#94C940" : "#5A6872",
                "&:hover": { color: "#94C940" },
              }}
            >
              Login | Sign Up
              <AccountCircle sx={{ width: "1em", height: "1em" }} />
            </Button>
          ) : (
            <Button
              component={Link}
              to="/profile"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                fontWeight: "normal",
                fontSize: "1.1rem",
                textTransform: "none",
                color: location.pathname === "/profile" ? "#94C940" : "#5A6872",
                "&:hover": { color: "#94C940" },
              }}
            >
              <Avatar
                src={
                  userEmail === "jakemaragos@gmail.com"
                    ? "https://avatars.githubusercontent.com/u/50344757?v=4"
                    : "https://cdn-icons-png.flaticon.com/512/6522/6522516.png"
                }
                alt="Profile"
                sx={{ width: "2.2em", height: "2.2em" }}
              />
            </Button>
          )}
          
        </Box>

        <Box
          sx={{ width: "90%", maxWidth: "80rem", borderBottom: "1.5px solid #5A6872", my: 0.5 }}
        />
      </Toolbar>
    </AppBar>
  );
}

export default Navbar;
