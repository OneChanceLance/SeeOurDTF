import React, { useEffect, useState } from "react";
import Banner from "../components/Banner/Banner";

export default function HomePage() {

    return (
    <div className="home-page">
        <Banner />
        <div className="content">
            <h1>Welcome to Our Website</h1>
        </div>
    </div>
    )
}
