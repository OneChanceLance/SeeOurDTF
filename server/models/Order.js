// Firestore-compatible order creation function for Firebase Admin SDK

import { db } from "../firebaseAdmin.js"; // use Firebase Admin SDK db reference

export const createOrder = async (orderData) => {
  const newOrder = {
    customerId: orderData.customerId, // should match a Firebase Auth user ID
    images: orderData.images.map((img) => ({
      url: img.url,
      quantity: img.quantity,
      width: img.width,
      height: img.height,
      inches: img.inches, // total square inches
    })),
    totalCost: orderData.totalCost,
    createdAt: new Date(), // Firestore uses JS Date objects
  };

  try {
    const docRef = await db.collection("orders").add(newOrder);
    return docRef.id;
  } catch (error) {
    console.error("Error adding order: ", error);
    throw error;
  }
};