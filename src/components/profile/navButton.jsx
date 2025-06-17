import React from "react";
import { Button } from "@mui/material";

export default function NavButton({ label, pageKey, selectedPage, setSelectedPage, startIcon }) {
  const isActive = selectedPage === pageKey;

  return (
    <Button
      startIcon={startIcon}
      onClick={() => setSelectedPage(pageKey)}
      sx={{
        color: isActive ? "white" : "#5A6872",
        backgroundColor: isActive ? "#94C940" : "transparent",
        borderColor: "#1e293b",
        mb: 1,
        height: "2.5rem",
        fontWeight: "bold",
        fontFamily: "Anek Latin",
        fontSize: "1.2rem",
        textTransform: "uppercase",
        justifyContent: "flex-start",
      }}
      fullWidth
    >
      {label}
    </Button>
  );
}