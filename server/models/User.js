import { db } from "../functions/firebaseAdmin.js";

export const createUser = async (userData) => {
  const newUser = {
    firstName: userData.firstName,
    lastName: userData.lastName,
    email: userData.email,
    password: userData.password, // Note: store only if hashed or managed securely
    discount: userData.discount || 0,
    role: userData.role || 2, // 1 = admin, 2 = customer
    createdAt: new Date(),
  };

  try {
    const docRef = await db.collection("users").add(newUser);
    return docRef.id;
  } catch (error) {
    console.error("Error adding user: ", error);
    throw error;
  }
};