import React from "react";
import { TextField } from "@mui/material";

const ArtImageBox = ({
  index,
  src,
  nameValue,
  onNameChange,
  instructionsValue,
  onInstructionsChange,
}) => {
  return (
    <div
      key={index}
      style={{
        marginTop: "1rem",
        minWidth: "200px",
        maxWidth: "220px",
        border: "2px solid #94C940",
        borderRadius: "8px",
        padding: "0.5rem",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
      }}
    >
      <img
        src={src}
        alt={`preview-${index}`}
        style={{ width: "100px", height: "auto" }}
      />
      <div style={{ flex: 1, marginTop: "0.5rem" }} />
            <span>Custom Name</span>
      <TextField
        id={`name-input-${index}`}
        type="text"
        variant="outlined"
        placeholder="Enter custom name"
        value={nameValue}
        onChange={(e) => onNameChange(index, e.target.value)}
        sx={{
          width: "100%",
          paddingBottom: "0.5rem",
          borderRadius: "6px",
          fontSize: "1rem",
          fontFamily: "Anek Latin",
          "& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderColor: "#94C940",
          },
        }}
      />
      <span>Instructions</span>
      <TextField
        id={`instructions-input-${index}`}
        type="text"
        placeholder="Enter instructions"
        multiline
        rows={5}
        value={instructionsValue}
        onChange={(e) => onInstructionsChange(index, e.target.value)}
        sx={{
          width: "100%",
          borderRadius: "6px",
          fontSize: "1rem",
          fontFamily: "Anek Latin",
          "& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderColor: "#94C940",
            color: "#94C940"
          },
          "& .MuiInputBase-input": {
            textAlign: "left",
          },
        }}
      />
    </div>
  );
};

export default ArtImageBox;
