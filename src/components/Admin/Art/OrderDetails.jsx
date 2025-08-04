import React, { useState, useEffect } from "react";
import { collection, addDoc, doc, updateDoc, getDoc } from "firebase/firestore";
import { getStorage, ref, uploadBytes, getDownloadURL } from "firebase/storage";
import "./OrderDetails.scss";

export default function OrderDetails({
  selectedOrder,
  handleCloseDetails,
  handleStatusChange,
  db,
  customerData,
  setSelectedOrder, // <-- make sure setSelectedOrder is passed as a prop
}) {
  const [localTotal, setLocalTotal] = useState(selectedOrder.total);
  const [completedImages, setCompletedImages] = useState(
    selectedOrder.completedAttachments || []
  );
  const [pendingCompletedImages, setPendingCompletedImages] = useState([]);

  useEffect(() => {
    setLocalTotal(selectedOrder.total);
    setCompletedImages(selectedOrder.response || []);
  }, [selectedOrder]);

  if (!selectedOrder) return null;

  return (
    <>
      <div
        className="overlay-backdrop"
        onClick={() => {
          setSelectedOrder("");
        }}
      />
      <div className="order">
        <span className="name">Order ID: {selectedOrder.id}</span>

        <hr
          style={{
            border: "none",
            borderTop: "1px solid #b8b8b8ff",
            margin: "0 0 0 0",
          }}
        />
        <div style={{ display: "flex", flexDirection: "row" }}>
          <div>
            <div style={{ padding: "8px 16px" }}>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                }}
              >
                <div style={{ paddingBottom: 8 }}>
                  <span style={{ color: "#666", fontSize: "0.95rem" }}>
                    Customer:
                  </span>
                  <div style={{ fontSize: "1rem", color: "#666" }}>
                    {customerData.freshbooksClientId?.organization
                      ? customerData.freshbooksClientId.organization
                      : `${customerData.firstName} ${customerData.lastName}`}
                  </div>
                </div>
                <div>
                  <span style={{ color: "#666", fontSize: "0.95rem" }}>
                    Created:
                  </span>
                  <div style={{ fontSize: "1rem", color: "#666" }}>
                    {selectedOrder.createdAt?.toDate?.().toLocaleString([], {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }) || "Unknown date"}
                  </div>
                </div>
              </div>
            </div>
            <hr
              style={{
                border: "none",
                borderTop: "1px solid #b8b8b8ff",
                margin: 0,
              }}
            />
            <div style={{ padding: "8px 16px" }}>
              <div
                style={{
                  display: "flex",
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 8 }}
                >
                  <div style={{ color: "#666", fontSize: "1rem" }}>
                    Total:{" "}
                    <span style={{ fontWeight: 600 }}>
                      {localTotal ? `$${localTotal.toFixed(2)}` : "No"}
                    </span>
                  </div>
                  <div style={{ color: "#666", fontSize: "1rem" }}>
                    Paid:{" "}
                    <span style={{ fontWeight: 600 }}>
                      {selectedOrder.status === "Paid" ? "Yes" : "No"}
                    </span>
                  </div>
                </div>
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 8 }}
                >
                  <button
                    style={{
                      backgroundColor: "rgba(156, 156, 156, 0)",
                      color: "#5A6872",
                      fontWeight: 600,
                      boxShadow: "none",
                      border: "1px solid #5A6872",
                      borderRadius: "4px",
                      padding: "6px 16px",
                      cursor: "pointer",
                      marginBottom: 4,
                    }}
                    onClick={async () => {
                      const input = window.prompt(
                        "Enter the total price for this order:"
                      );
                      if (!input) {
                        console.log("⛔ Price entry cancelled.");
                        return;
                      }

                      const parsed = parseFloat(input);
                      if (isNaN(parsed) || parsed <= 0) {
                        alert("Please enter a valid positive number.");
                        return;
                      }

                      try {
                        const orderRef = doc(db, "artOrders", selectedOrder.id);
                        await updateDoc(orderRef, {
                          total: parsed,
                          status: "Due",
                        });
                        const updatedSnap = await getDoc(orderRef);
                        if (updatedSnap.exists()) {
                          const updatedData = updatedSnap.data();
                          if (typeof setSelectedOrder === "function") {
                            setSelectedOrder((prev) => ({
                              ...prev,
                              ...updatedData,
                            }));
                            setLocalTotal(updatedData.total);
                          }
                        }
                        handleStatusChange(selectedOrder.id, "Due");

                        await addDoc(collection(db, "mail"), {
                          to: customerData.email,
                          message: {
                            subject:
                              "Your Order Quote Is Ready – See Our Designs",
                            html: `
          <div style="font-family: 'Anek Latin', sans-serif; background-color: #f5f7fa; padding: 40px;">
            <div style="max-width: 600px; margin: auto; background-color: white; border-radius: 10px; overflow: hidden; box-shadow: 0 5px 15px rgba(0,0,0,0.1);">
              <div style="background-color: #1e1e2f; padding: 20px; text-align: center;">
                <h1 style="color: #ffffff; margin: 0;">Quote Available</h1>
                <p style="color: #cfcfcf; margin: 5px 0 0;">Next Steps for Your Order</p>
              </div>
              <div style="padding: 30px;">
                <h2 style="color: #333;">🧾 A price has been set for your request!</h2>
                <p style="color: #777;">Have questions? Email us at <a href="mailto:cs@seeourdesigns.com">cs@seeourdesigns.com</a></p>
              </div>
              <div style="background-color: #f0f0f0; text-align: center; padding: 15px; font-size: 12px; color: #999;">
                &copy; ${new Date().getFullYear()} See Our Designs. All rights reserved.
              </div>
            </div>
          </div>
        `,
                          },
                        });

                        console.log(
                          "📨 Quote email added to Firestore mail queue"
                        );
                      } catch (error) {
                        console.error(
                          "Error setting price and sending email:",
                          error
                        );
                      }
                    }}
                  >
                    Set Price
                  </button>
                  <select
                    value={selectedOrder.status}
                    onChange={handleStatusChange}
                    style={{
                      color: "#5A6872",
                      borderRadius: "5px",
                      fontWeight: 600,
                      fontSize: "0.85rem",
                      width: "fit-content",
                      padding: "4px 12px",
                      border: "1px solid #ccc",
                    }}
                  >
                    <option value="Pending">PENDING</option>
                    <option value="Due">DUE</option>
                    <option value="Paid">PAID</option>
                    <option value="In Progress">IN PROGRESS</option>
                    <option value="Completed">COMPLETED</option>
                    <option value="Cancelled">CANCELLED</option>
                  </select>
                </div>
              </div>
            </div>
            <hr
              style={{
                border: "none",
                borderTop: "1px solid #b8b8b8ff",
                margin: 0,
              }}
            />
          </div>
          <div style={{ borderLeft: "1px solid #b8b8b8ff", height: "auto" }} />
          <div>
            {selectedOrder.attachments?.length > 0 && (
              <div style={{ paddingTop: 16, paddingBottom: 16 }}>
                <div
                  style={{
                    color: "#666",
                    fontWeight: 600,
                    marginBottom: "0.5rem",
                    marginLeft: 16,
                    marginRight: 16,
                  }}
                >
                  Uploaded Images
                </div>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 16,
                    maxHeight: "20rem",
                    overflowY: "scroll",
                  }}
                >
                  {selectedOrder.attachments.map((img, index) => (
                    <React.Fragment key={index}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 16,
                          marginLeft: 16,
                          marginRight: 16,
                          borderRadius: 8,
                        }}
                      >
                        <img
                          src={img.url}
                          alt={`Uploaded ${index + 1}`}
                          style={{ maxHeight: "80px", borderRadius: "4px" }}
                        />
                        <div style={{ flex: 1 }}>
                          <span style={{ color: "#666", fontSize: "0.95rem" }}>
                            {img.instructions || "No instructions"}
                          </span>
                        </div>
                        <button
                          style={{
                            backgroundColor: "#5A6872",
                            color: "#fff",
                            border: "none",
                            borderRadius: "4px",
                            padding: "6px 16px",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                          onClick={() => {
                            fetch(img.url)
                              .then((response) => response.blob())
                              .then((blob) => {
                                const url = window.URL.createObjectURL(blob);
                                const link = document.createElement("a");
                                link.href = url;
                                link.download = `${img.name}`;
                                link.style.display = "none";
                                document.body.appendChild(link);
                                link.click();
                                document.body.removeChild(link);
                                window.URL.revokeObjectURL(img.url);
                              });
                          }}
                        >
                          Download
                        </button>
                      </div>
                      <hr
                        style={{
                          border: "none",
                          borderTop: "1px solid #b8b8b8ff",
                          margin: "8px 0",
                        }}
                      />
                    </React.Fragment>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div style={{ borderLeft: "1px solid #b8b8b8ff", height: "auto" }} />
          <div>
            {selectedOrder.attachments?.length > 0 && (
              <div style={{ paddingTop: 16, paddingBottom: 16 }}>
                <span
                  style={{
                    color: "#666",
                    fontWeight: 600,
                    marginBottom: "0.5rem",
                    marginLeft: 16,
                    marginRight: 16,
                    fontSize: "1rem",
                  }}
                >
                  Upload Completed Images
                </span>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 16,
                    maxHeight: "20rem",
                    overflowY: "scroll",
                    marginLeft: 16,
                    marginRight: 16,
                  }}
                >
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={(e) => {
                      const files = Array.from(e.target.files);
                      if (!files.length) return;
                      setPendingCompletedImages((prev) => [...prev, ...files]);
                    }}
                  />
                  {/* Show already uploaded completed images */}
                  {completedImages.map((img, index) => (
                    <div
                      key={index}
                      style={{
                        display: "flex",
                        width: "auto",
                        height: "auto",
                        alignItems: "center",
                        gap: 16,
                        borderRadius: 8,
                      }}
                    >
                      <img
                        src={img.url}
                        alt={`Completed ${index + 1}`}
                        style={{ maxHeight: "80px", borderRadius: "4px" }}
                      />
                      <span style={{ color: "#666" }}>{img.name}</span>
                      <button
                        style={{
                          backgroundColor: "#5A6872",
                          color: "#fff",
                          border: "none",
                          borderRadius: "4px",
                          padding: "6px 16px",
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                        onClick={() => {
                          fetch(img.url)
                            .then((response) => response.blob())
                            .then((blob) => {
                              const url = window.URL.createObjectURL(blob);
                              const link = document.createElement("a");
                              link.href = url;
                              link.download = img.name;
                              document.body.appendChild(link);
                              link.click();
                              document.body.removeChild(link);
                              window.URL.revokeObjectURL(url);
                            });
                        }}
                      >
                        Download
                      </button>
                    </div>
                  ))}
                  {/* Show pending completed images */}
                  {pendingCompletedImages.map((file, index) => (
                    <div
                      key={`pending-${index}`}
                      style={{
                        display: "flex",
                        width: "auto",
                        height: "auto",
                        alignItems: "center",
                        gap: 16,
                        borderRadius: 8,
                        opacity: 0.7,
                      }}
                    >
                      <img
                        src={URL.createObjectURL(file)}
                        alt={`Pending ${file.name}`}
                        style={{ maxHeight: "80px", borderRadius: "4px" }}
                      />
                      <span style={{ color: "#666" }}>
                        {file.name}{" "}
                        <span style={{ color: "#a00" }}>(pending)</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            width: "100%",
            justifyContent: "right",
          }}
        >
          <input
            type="button"
            value="Send"
            style={{
              marginRight: "1rem",
              marginBottom: "1rem",
              padding: "0.5rem 1rem",
            }}
            onClick={async () => {
              if (!pendingCompletedImages.length) {
                alert("No pending completed images to upload.");
                return;
              }
              try {
                const storage = getStorage();
                const uploaded = [];
                for (const file of pendingCompletedImages) {
                  const storageRef = ref(
                    storage,
                    `artServices/${selectedOrder.id}/COMPLETED/${file.name}`
                  );
                  await uploadBytes(storageRef, file);
                  const url = await getDownloadURL(storageRef);
                  uploaded.push({ name: file.name, url });
                }
                const orderRef = doc(db, "artOrders", selectedOrder.id);
                const newCompleted = [...completedImages, ...uploaded];
                await updateDoc(orderRef, {
                  status: "Completed",
                  response: newCompleted,
                });
                setCompletedImages(newCompleted);
                setPendingCompletedImages([]);
                alert("Completed images uploaded and sent!");
              } catch (err) {
                alert("Error uploading completed images: " + err.message);
                console.error(err);
              }
            }}
          />
        </div>
      </div>
    </>
  );
}
