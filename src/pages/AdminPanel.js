import React, { useEffect, useState } from "react";
import { db } from "../firebase";
import { collection, query, orderBy, limit, onSnapshot, doc, getDoc } from "firebase/firestore";

function AdminPanel( ) {
  const [orders, setOrders] = useState([]);
  const [userDetails, setUserDetails] = useState({});

  useEffect(() => {
    const q = query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(4));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const recent = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setOrders(recent);

      const fetchUserDetails = async (ordersList) => {
        const newUserDetails = {};
        for (const order of ordersList) {
          const customerId = order.customerId;
          if (!newUserDetails[customerId]) {
            const docRef = doc(db, "users", customerId);
            const docSnap = await getDoc(docRef);
            if (docSnap.exists()) {
              newUserDetails[customerId] = docSnap.data();
            } else {
              newUserDetails[customerId] = { firstName: "Loading", lastName: "" };
            }
          }
        }
        setUserDetails(newUserDetails);
      };

      fetchUserDetails(recent);
    });

    return () => unsubscribe();
  }, []);

  return (
    <>
      <h2>Admin Settings</h2>
      <p>Manage passwords, seller details, and other administrative settings.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "20px", marginTop: "30px" }}>
        <div
          style={{
            border: "1px solid #ccc",
            padding: "10px",
            textAlign: "left",
            borderRadius: "8px",
            backgroundColor: "#f9f9f9",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            height: "400px",
            overflow: "hidden"
          }}
        >
          <h3 style={{ marginBottom: "10px" }}>Recently Received Orders</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "6px", justifyContent: "center" }}>
            {orders.map((order) => {
              const user = userDetails[order.customerId];
              const customerName = user ? `${user.firstName} ${user.lastName}` : "Loading";
              const status = order.status || "Pending";

              const statusColors = {
                Pending: "#f0ad4e",
                Downloaded: "#5bc0de",
                "In Progress": "#0275d8",
                Completed: "#5cb85c",
                Cancelled: "#d9534f",
                default: "#ccc",
              };

              return (
                <div
                  key={order.id}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    border: "1px solid #ddd",
                    borderRadius: "10px",
                    padding: "10px",
                    backgroundColor: "#fff",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontWeight: "bold" }}>{customerName}</span>
                    <span
                      style={{
                        backgroundColor: statusColors[status] || statusColors.default,
                        color: "#fff",
                        padding: "2px 8px",
                        borderRadius: "8px",
                        fontSize: "0.75rem",
                        fontWeight: "bold",
                      }}
                    >
                      {status}
                    </span>
                  </div>
                  <span style={{ fontSize: "0.85rem", color: "#555" }}>Order ID: {order.id.slice(0, 6)}</span>
                </div>
              );
            })}
          </div>

        </div>
        <div style={{ border: "1px solid #ccc", padding: "40px", textAlign: "center", borderRadius: "8px", backgroundColor: "#f9f9f9" }}>
          <h3>Seller Details</h3>
        </div>
        <div style={{ border: "1px solid #ccc", padding: "40px", textAlign: "center", borderRadius: "8px", backgroundColor: "#f9f9f9" }}>
          <h3>Password Settings</h3>
        </div>
        <div style={{ border: "1px solid #ccc", padding: "40px", textAlign: "center", borderRadius: "8px", backgroundColor: "#f9f9f9" }}>
          <h3>Other Settings</h3>
        </div>
      </div>
    </>
  );
}

export default AdminPanel;