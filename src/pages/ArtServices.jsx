import React, { useEffect, useState } from "react";
import UploadButton from "../components/ArtPage/UploadButton";

export default function ArtServices() {
  return (
    <div
      className="art-services-page"
      style={{
        fontFamily: "Anek Latin",
        color: "#5A6872",
      }}
    >
      <div
        style={{
          display: "flex",
          height: "100vh",
        }}
      >
        <div
          style={{
            width: "300px",
            padding: "2rem",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            fontWeight: "bold",
            fontSize: "1rem",
          }}
        >
          <h1>Need help with art?</h1>
          <div>
            <p
              style={{
                fontSize: "1rem",
                padding: "0.75rem",
                fontWeight: "lighter",
                textAlign: "center",
                marginTop: "-1rem",
              }}
            >
              Upload your file(s) below and our team will assist in making your
              work ready for print!
            </p>
            <UploadButton />
            <h2>Our Art Services Include:</h2>
            <ul style={{ fontWeight: "lighter", textAlign: "left", fontSize: "1.4rem"}}>
                <li>
                    Background Removal
                </li>
                                <li>
                    Vector Creation
                </li>
                <li>
                    Image Upscaling
                </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
