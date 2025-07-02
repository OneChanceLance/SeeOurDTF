import React, { useEffect, useState } from "react";
import Banner from "../components/Banner/Banner";
import SheetBuilder from "../components/Home/SheetBuilder";
import { Navigate } from "react-router-dom";
import ArtButton from "../components/Home/ArtButton";

export default function HomePage() {
  return (
    <div className="home-page">
      <Banner />
      <div
        className="perks"
        style={{
          display: "flex",
          flexDirection: "row",
          justifyContent: "space-evenly",
          color: "#5A6872",
          fontFamily: "Anek Latin",
        }}
      >
        <div style={{ flex: 1, maxWidth: "500px", textAlign: "center" }}>
          <h2 style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>
            Easy to Order
          </h2>
          <img
            src="/imagedtf.png"
            alt=""
            style={{ width: "100px", height: "auto", marginBottom: "0.5rem" }}
          />
          <p style={{ width: "17rem", margin: "0 auto", color: "black" }}>
            Our handy sheet{" "}
            <a
              href="/dtf-sheet-builder"
              style={{
                borderBottom: "2px solid #94C940",

                color: "inherit",
                textDecoration: "none",
                display: "inline-block",
                verticalAlign: "top",
              }}
            >
              Design Portal
            </a>{" "}
            allows you to upload images and preview your full transfer order in
            one place.
            <br></br>
            <br></br>
            Creating an account archives your previously uploaded artwork,
            making it convenient to reorder.
          </p>
        </div>
        <div style={{ flex: 1, maxWidth: "500px", textAlign: "center" }}>
          <h2 style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>
            Fair Price, Guaranteed
          </h2>
          <img
            src="/fairprice.png"
            alt=""
            style={{ width: "100px", height: "auto", marginBottom: "0.5rem" }}
          />
          <p style={{ width: "17rem", margin: "0 auto", color: "black" }}>
            Unlike other transfer services, our pricing is determined by the{" "}
            <span style={{ color: "#94C940" }}>size of your design</span>{" "}
            instead of a predetermined canvas, which means a more accurate and
            customer-friendly price.
          </p>
        </div>
        <div style={{ flex: 1, maxWidth: "500px", textAlign: "center" }}>
          <h2 style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>
            Clear Communication
          </h2>
          <img
            src="/emailicon.png"
            alt=""
            style={{ width: "100px", height: "auto", marginBottom: "0.5rem" }}
          />
          <p style={{ width: "17rem", margin: "0 auto", color: "black" }}>
            We send order confirmation and completion emails for your
            convenience and peace of mind.
            <br></br>
            <br></br>Plus, our portal allows you to check the status of your
            order, from us receiving it all the way to it being printed and
            rolled!
          </p>
        </div>
      </div>
      <div className="designAd">
        <p style={{ fontFamily: "Anek Latin" }}>
          Try out our Design Portal below!
        </p>
        <SheetBuilder />
      </div>
      <div
        className="design-help"
        style={{
          backgroundColor: "rgb(91, 103, 110)",
          fontFamily: "Anek Latin",
        }}
      >
        <h1 style={{ color: "#fff", fontSize: "3rem", paddingTop: "2rem" }}>
          Need Design Help?
        </h1>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            marginTop: "-2rem",
          }}
        >
          <p
            style={{
              color: "#fff",
              fontSize: "1.75rem",
              marginBottom: "0.5rem",
            }}
          >
            Want to remove a pesky background or change your art's color? We can
            help!
          </p>
          <p
            style={{
              color: "#fff",
              fontSize: "1.75rem",
              width: "60%",
              textAlign: "center",
              margin: 0,
            }}
          >
            From simple tweaks to fully original design concepts, our team will
            assist in making your design dreams a reality!
          </p>
        </div>
        <div style={{ paddingTop: "2rem", paddingBottom: "2rem" }}>
          <ArtButton />
        </div>
      </div>
      <div
        id="getInTouch"
        style={{ backgroundColor: "#94C940", fontFamily: "Anek Latin" }}
      >
        <h1 style={{ color: "#fff", fontSize: "3rem", paddingTop: "2rem" }}>
          Get In Touch
        </h1>
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            justifyContent: "space-evenly",
            gap: "2rem",
          }}
        >
          <div
            style={{
              flex: 1,
              maxWidth: "500px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <img
              src="/location.png"
              alt=""
              style={{ width: "2rem", height: "auto", marginRight: "1rem" }}
            />
            <p
              style={{
                fontSize: "1.5rem",
                margin: 0,
                color: "#fff",
                fontWeight: "100",
                textAlign: "left",
              }}
            >
              360 E Maple Rd Suite M <br />
              Troy, Mi 48083
            </p>
          </div>
          <div
            style={{
              flex: 1,
              maxWidth: "500px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <img
              src="/email.png"
              alt=""
              style={{ width: "2rem", height: "auto", marginRight: "1rem" }}
            />
            <p
              style={{
                fontSize: "1.5rem",
                margin: 0,
                color: "#fff",
                fontWeight: "100",
                textAlign: "left",
              }}
            >
              cs@seeourdesigns.com
            </p>
          </div>
          <div
            style={{
              flex: 1,
              maxWidth: "500px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <img
              src="/phone.png"
              alt=""
              style={{ width: "2rem", height: "auto", marginRight: "1rem" }}
            />
            <p
              style={{
                fontSize: "1.5rem",
                margin: 0,
                color: "#fff",
                fontWeight: "100",
                textAlign: "left",
              }}
            >
              (313) 801-2500
            </p>
          </div>
        </div>
        <div id="businessHours" style={{ marginTop: "2rem", paddingBottom: "2rem"}}>
          <h2 style={{ color: "#fff", fontSize: "1.2rem" }}>Business Hours</h2>
          <p style={{ color: "#fff", fontSize: "1.2rem" }}>Monday-Friday: 9am - 5pm</p>
          <p style={{ color: "#fff", fontSize: "1.2rem" }}>Saturday and Sunday: CLOSED</p>
        </div>
      </div>
    </div>
  );
}
