import React from "react";
import {
  Box,
  Card,
  CardContent,
  Typography,
  TextField,
  Checkbox,
  FormControlLabel,
} from "@mui/material";

export default function ImageConfig({
  img,
  index,
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  updateImage,
}) {
  return (
    <Card
      sx={{
        backgroundColor: "#f5f5f5",
        boxShadow: "none",
        maxHeight: "auto",

      }}
    >
      <CardContent
        sx={{
          display: "flex",
          alignContent: "center",
          justifyContent: "center",
          
        }}
      >
        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            gap: 3,
            alignItems: "center",
            justifyContent: "left",
                    marginTop: '1rem'
          }}
        >
          <img
            src={img.src}
            alt={`N/A`}
            style={{ maxWidth: "8%", maxHeight: "auto", objectFit: "contain" }}
          />
          <TextField
            label=""
            value={img.name || ""}
            placeholder="Name"
            variant="standard"
            onChange={(e) => updateImage(index, "name", e.target.value)}
            sx={{
              background: "#fff",
              border: "1px solid #5A6872",
              borderRadius: "0.5rem",
              maxWidth: "100px",
              minHeight: "3rem",

              display: "flex",
              alignItems: "center",
              "& .MuiInputBase-root": {
                height: "3rem",
                display: "flex",
                paddingLeft: "0.5rem",
                alignItems: "center",
                justifyItems: "center",
              },
              "& .MuiInputBase-input": {
                fontSize: "0.95rem",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              },
              "& .MuiInputLabel-root": {
                top: "50%",
                left: "10%",
                transform: "translateY(-50%)",
              },
            }}
            size="medium"
            InputProps={{ disableUnderline: true }}
            InputLabelProps={{
              style: { top: "50%", transform: "translateY(-50%)" },
            }}
            required
            error={!img.name}
            helperText={!img.name ? "Required" : ""}
          />

          <TextField
            label="Quantity"
            type="number"
            min="1"
            variant="standard"
            value={String(img.quantity)}
            onChange={(e) => {
              const value = e.target.value;
              if (/^\d*$/.test(value)) {
                updateImage(
                  index,
                  "quantity",
                  value === "" ? "" : parseInt(value)
                );
              }
            }}
            sx={{
              background: "#fff",
              border: "1px solid #5A6872",
              borderRadius: "0.5rem",
              maxWidth: "80px",
              maxHeight: "3rem",

              display: "flex",
              alignItems: "center",
              "& .MuiInputBase-root": {
                height: "3rem",
                display: "flex",
                paddingLeft: "0.5rem",
                top: '-8px',
                alignItems: "center",
                justifyItems: "center",
              },
              "& .MuiInputBase-input": {
                fontSize: "0.95rem",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              },
              "& .MuiInputLabel-root": {
                top: '-20%',
                left: "50%",
                transform: "translate(-50%, -50%)",
                fontSize: "0.85rem",
                position: "absolute",
                textAlign: "center",
                width: "100%",
                pointerEvents: "none",
              },
            }}
            size="medium"
            InputProps={{ disableUnderline: true }}
            required
            error={!img.quantity}
            helperText={!img.quantity ? "Required" : ""}
          />

          <TextField
            label="Width (in)"
            type="number"
            variant="standard"
            inputProps={{ min: 0.1, step: 0.1 }}
            value={String(img.widthIn)}
            onChange={(e) => {
              const value = e.target.value;
              if (/^\d*\.?\d*$/.test(value)) {
                updateImage(
                  index,
                  "widthIn",
                  value === "" ? "" : parseFloat(value)
                );
              }
            }}
               sx={{
              background: "#fff",
              border: "1px solid #5A6872",
              borderRadius: "0.5rem",
              maxWidth: "80px",
              maxHeight: "3rem",

              display: "flex",
              alignItems: "center",
              "& .MuiInputBase-root": {
                height: "3rem",
                display: "flex",
                paddingLeft: "0.5rem",
                top: '-8px',
                alignItems: "center",
                justifyItems: "center",
              },
              "& .MuiInputBase-input": {
                fontSize: "0.95rem",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              },
              "& .MuiInputLabel-root": {
                      top: '-20%',
                left: "50%",
                transform: "translate(-50%, -50%)",
                fontSize: "0.85rem",
                position: "absolute",
                textAlign: "center",
                width: "100%",
                pointerEvents: "none",
              },
            }}
            size="medium"
            InputProps={{ disableUnderline: true }}
            required
            error={!img.widthIn}
            helperText={!img.widthIn ? "Required" : ""}
          />
          <TextField
            label="Height (in)"
            type="number"
            inputProps={{ min: 0.1, step: 0.1 }}
            variant="standard"
            value={String(img.heightIn)}
            onChange={(e) => {
              const value = e.target.value;
              if (/^\d*\.?\d*$/.test(value)) {
                updateImage(
                  index,
                  "heightIn",
                  value === "" ? "" : parseFloat(value)
                );
              }
            }}
                       sx={{
              background: "#fff",
              border: "1px solid #5A6872",
              borderRadius: "0.5rem",
              maxWidth: "80px",
              maxHeight: "3rem",

              display: "flex",
              alignItems: "center",
              "& .MuiInputBase-root": {
                height: "3rem",
                display: "flex",
                paddingLeft: "0.5rem",
                top: '-8px',
                alignItems: "center",
                justifyItems: "center",
              },
              "& .MuiInputBase-input": {
                fontSize: "0.95rem",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              },
              "& .MuiInputLabel-root": {
                top: '-20%',
                left: "50%",
                transform: "translate(-50%, -50%)",
                fontSize: "0.85rem",
                position: "absolute",
                textAlign: "center",
                width: "100%",
                pointerEvents: "none",
              },
            }}
            size="medium"
            InputProps={{ disableUnderline: true }}
            required
            error={!img.heightIn}
            helperText={!img.heightIn ? "Required" : ""}
          />
          <FormControlLabel
            control={
              <Checkbox
                checked={img.lockAspectRatio}
                onChange={(e) =>
                  updateImage(index, "lockAspectRatio", e.target.checked)
                }
                sx={{
                  color: "#bdbdbd",
                  "&.Mui-checked": { color: "#94C940" },
                  p: 0.5,
                }}
              />
            }
            label={
              <Typography
                sx={{ fontSize: "0.95rem", color: "#333", fontWeight: 500 }}
              >
                Lock Aspect Ratio
              </Typography>
            }
            sx={{ ml: 1, mr: 2 }}
          />
        </Box>
        {(img.widthIn > CANVAS_WIDTH || img.heightIn > CANVAS_HEIGHT) && (
          <Typography variant="body2" color="error" sx={{ mt: 1, ml: 3 }}>
            Warning: Image exceeds canvas size ({CANVAS_WIDTH}" x{" "}
            {CANVAS_HEIGHT}")
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}
