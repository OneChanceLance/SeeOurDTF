import React, { useState, useEffect, useRef } from "react";
import { Paper, Typography, Grid, Box, TextField } from "@mui/material";

export default function ImageHistory({
  userPictures,
  selectedImage,
  setSelectedImage,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  return (
    <Box sx={{ p: 3, borderRadius: 3, height: "26.4rem", overflowY: "auto",  }}>
      <Typography
        variant="h4"
        gutterBottom
        fontFamily="Anek Latin"
        fontWeight="500"
        color="#5A6872"
      >
        Images
      </Typography>
      <TextField
        fullWidth
        placeholder="Search by name"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        sx={{ mb: 2 }}
      />
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2 }}>
        {userPictures
          .filter((entry) => {
            const url = entry || "";
            const match = url.match(/pictures%2F[^%]+%2F([^?]+)\?/);
            const filename = match ? decodeURIComponent(match[1]) : "";
            return filename.toLowerCase().includes(searchQuery.toLowerCase());
          })
          .map((entry, idx) => {
            const match = entry.match(/pictures%2F[^%]+%2F([^?]+)\?/);
            const filename = match
              ? decodeURIComponent(match[1])
              : `Image ${idx}`;
            return (
              <Box
                key={idx}
                component="img"
                src={entry}
                alt={filename}
                sx={{
                  width: 100,
                  height: 100,
                  objectFit: "cover",
                  cursor: "pointer",
                  border: "1px solid #ccc",
                }}
                onClick={() => setSelectedImage(entry)}
              />
            );
          })}
      </Box>

      {selectedImage && (
        <Box
          onClick={() => setSelectedImage(null)}
          sx={{
            position: "fixed",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            backgroundColor: "rgba(0, 0, 0, 0.8)",
            p: 2,
            borderRadius: 2,
            zIndex: 1300,
            cursor: "pointer",
          }}
        >
          <img
            src={selectedImage}
            alt="Enlarged view"
            style={{ maxWidth: "80vw", maxHeight: "80vh", borderRadius: 8 }}
          />
        </Box>
      )}
    </Box>
  );
}
