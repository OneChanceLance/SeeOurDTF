import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Typography,
  Box,
  Button,
  Paper,
  Chip,
  Divider,
  Grid,
  IconButton,
  Pagination,
} from "@mui/material";
import ReceiptIcon from "@mui/icons-material/Receipt";
import CalendarTodayIcon from "@mui/icons-material/CalendarToday";
import LocalAtmIcon from "@mui/icons-material/LocalAtm";
import { auth } from "../../firebase";
import InventoryIcon from "@mui/icons-material/Inventory";
import CloseIcon from "@mui/icons-material/Close";
import { stripePromise } from "../../stripe";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import ArtCard from "./artOrders/artCard";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "../../firebase";

const flag = (value) => String(value || '').toLowerCase() === 'true';

const STRIPE_TEST_MODE = flag(process.env.REACT_APP_STRIPE_TEST_MODE);
const USE_EMULATORS = flag(process.env.REACT_APP_USE_EMULATORS);
const FUNCTIONS_BASE_URL = (process.env.REACT_APP_FUNCTIONS_BASE_URL || '').replace(/\/$/, '');

const createEndpointList = (envUrl, suffix) => {
  const endpoints = [];
  if (USE_EMULATORS && FUNCTIONS_BASE_URL) {
    endpoints.push(`${FUNCTIONS_BASE_URL}/${suffix}`);
  }
  if (envUrl) {
    endpoints.push(envUrl);
  }
  return Array.from(new Set(endpoints.filter(Boolean)));
};

const PAYMENT_INTENT_ENDPOINTS = createEndpointList(
  process.env.REACT_APP_CREATE_PAYMENT_INTENT_URL,
  'createPaymentIntent'
);

const isEmulatorEndpoint = (url) =>
  USE_EMULATORS && FUNCTIONS_BASE_URL && typeof url === 'string' && url.startsWith(FUNCTIONS_BASE_URL);

export default function ArtHistory({ userOrders }) {
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [imageDimensions, setImageDimensions] = useState({});
  const [searchTerm, setSearchTerm] = useState("");
  const [previewBg, setPreviewBg] = useState("transparent");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortOption, setSortOption] = useState("desc"); // 'desc' or 'asc'
  const [showStripeCheckout, setShowStripeCheckout] = useState(false);
  // Stripe custom card states
  const [cardError, setCardError] = useState(null);
  const [cardMounted, setCardMounted] = useState(false);
  // Stripe Payment Request Button states
  const [paymentRequest, setPaymentRequest] = useState(null);
  const [canMakePayment, setCanMakePayment] = useState(false);
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const ordersPerPage = 15;

  // Track total pages for all orders (not filtered)
  const totalPages = Math.ceil(userOrders.length / ordersPerPage);

  // Memoized filtered/sorted orders
  const filteredOrders = useMemo(() => {
    return [...userOrders]
      .filter(
        (order) =>
          order.id.toLowerCase().includes(searchTerm.toLowerCase()) &&
          (statusFilter ? order.status === statusFilter : true)
      )
      .sort((a, b) => {
        const aDate = a.createdAt?.toDate?.() ?? new Date(0);
        const bDate = b.createdAt?.toDate?.() ?? new Date(0);
        return sortOption === "desc" ? bDate - aDate : aDate - bDate;
      });
  }, [userOrders, searchTerm, statusFilter, sortOption]);

  const loadImageDimensions = (src, index) => {
    const image = new Image();
    image.onload = () => {
      setImageDimensions((prev) => ({
        ...prev,
        [index]: {
          width: image.naturalWidth,
          height: image.naturalHeight,
        },
      }));
    };
    image.src = src;
  };

  useEffect(() => {
    if (selectedOrder?.images?.length) {
      selectedOrder.images.forEach((img, i) => {
        const src = typeof img === "string" ? img : img?.url || "";
        loadImageDimensions(src, i);
      });
    }
  }, [selectedOrder]);

  const handleOpenDetails = (order) => {
    setSelectedOrder(order);
  };

  const handleCloseDetails = () => {
    setSelectedOrder(null);
  };

  // Mount Stripe card element and Payment Request Button when drawer opens
  useEffect(() => {
    const mountCard = async () => {
      const stripe = await stripePromise;
      const elements = stripe.elements();
      window.stripeInstance = stripe;
      window.stripeElements = elements;

      // Set up Payment Request for Apple Pay/Google Pay/etc.
      const pr = stripe.paymentRequest({
        country: "US",
        currency: "usd",
        total: {
          label: "Order Total",
          amount: selectedOrder?.total
            ? Math.round(selectedOrder.total * 100)
            : 1000,
        },
        requestPayerName: true,
        requestPayerEmail: true,
      });

      const result = await pr.canMakePayment();
      if (result) {
        setPaymentRequest(pr);
        setCanMakePayment(true);
        const paymentRequestElement = elements.create("paymentRequestButton", {
          paymentRequest: pr,
          style: {
            paymentRequestButton: {
              type: "default",
              theme: "light",
              height: "40px",
            },
          },
        });
        paymentRequestElement.mount("#payment-request-button");
      } else {
        setCanMakePayment(false);
      }

      // Mount individual Stripe elements
      const cardNumber = elements.create("cardNumber");
      const cardExpiry = elements.create("cardExpiry");
      const cardCvc = elements.create("cardCvc");
      const postalCode = elements.create("postalCode");

      cardNumber.mount("#card-number");
      cardExpiry.mount("#card-expiry");
      cardCvc.mount("#card-cvc");
      postalCode.mount("#card-zip");

      setCardMounted(true);
    };

    if (showStripeCheckout && !cardMounted) {
      mountCard();
    }
  }, [showStripeCheckout, cardMounted, selectedOrder]);

  // Helper function for payment success
  const handlePaymentSuccess = async () => {
    setShowStripeCheckout(false);

    // Update local state so UI changes right away
    setSelectedOrder((prev) => (prev ? { ...prev, status: "Paid" } : prev));

    // Update in Firestore
    try {
      const orderRef = doc(db, "artOrders", selectedOrder.id);
      await updateDoc(orderRef, { status: "Paid" });
      console.log(`Order ${selectedOrder.id} marked as Paid in Firestore`);
    } catch (err) {
      console.error("Failed to update order status in Firestore:", err);
    }
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "row",
        width: "100%",
        overflow: "hidden",
        position: "relative",
        minHeight: "70vh",
      }}
    >
      {/* Order List Panel */}

      <Box
        sx={{
          width: "100%",
          maxWidth: 800,
          transform: selectedOrder ? "translateX(-100%)" : "translateX(0)",
          transition: "transform 0.4s ease",
          px: 2,
          pt: 4,
          overflowY: "auto",
          maxHeight: "calc(80vh - 100px)",
        }}
      >
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, mb: 2, px: 2 }}>
          <input
            type="text"
            placeholder="Search by Order ID"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              padding: "8px 12px",
              borderRadius: "6px",
              border: "1px solid #ccc",
              fontFamily: "Anek Latin",
            }}
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              padding: "8px 12px",
              borderRadius: "6px",
              border: "1px solid #ccc",
              fontFamily: "Anek Latin",
            }}
          >
            <option value="">All</option>
            <option value="Pending">Pending</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
          <select
            value={sortOption}
            onChange={(e) => setSortOption(e.target.value)}
            style={{
              padding: "8px 12px",
              borderRadius: "6px",
              border: "1px solid #ccc",
              fontFamily: "Anek Latin",
            }}
          >
            <option value="desc">Newest First</option>
            <option value="asc">Oldest First</option>
          </select>
        </Box>
        {filteredOrders
          .slice((currentPage - 1) * ordersPerPage, currentPage * ordersPerPage)
          .map((order) => (
            <ArtCard
              key={order.id}
              onclick={() => {
                handleOpenDetails(order);
              }}
              order={order}
            />
          ))}
        <Box sx={{ display: "flex", justifyContent: "center", mt: 2 }}>
          <Pagination
            count={Math.ceil(filteredOrders.length / ordersPerPage)}
            page={currentPage}
            onChange={(e, value) => setCurrentPage(value)}
            color="primary"
          />
        </Box>
      </Box>

      {/* Detail Panel */}
      <Box
        sx={{
          flexShrink: 0,
          width: "-webkit-fill-available",
          maxWidth: 800,
          position: "absolute",
          right: 0,
          top: 0,
          bottom: 0,
          background: "#fff",
          transform: selectedOrder ? "translateX(0)" : "translateX(100%)",
          transition: "transform 0.4s ease",
          px: 3,
          py: 4,
          overflowY: "auto",
          boxShadow: selectedOrder ? "-4px 0 10px rgba(0,0,0,0.05)" : "none",
        }}
      >
        {selectedOrder && (
          <>
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                mb: 2,
              }}
            >
              <Typography variant="h5" fontWeight={600} color="#5A6872">
                Order Summary
              </Typography>
              <IconButton onClick={handleCloseDetails}>
                <CloseIcon />
              </IconButton>
            </Box>

            <Divider sx={{ mb: 2 }} />

            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                gap: 4,
                mb: 4,
              }}
            >
              {/* Left Column */}
              <Box>
                <Typography
                  variant="subtitle2"
                  color="text.secondary"
                  textAlign="left"
                  gutterBottom
                >
                  Order ID
                </Typography>
                <Typography
                  fontWeight={500}
                  fontSize="1.1rem"
                  textAlign={"left"}
                >
                  {selectedOrder.id}
                </Typography>
                <Box sx={{ mt: 2 }}>
                  <Typography
                    variant="subtitle2"
                    color="text.secondary"
                    textAlign="left"
                    gutterBottom
                  >
                    Created
                  </Typography>
                  <Typography fontSize="0.95rem" textAlign="left">
                    {selectedOrder.createdAt?.toDate?.().toLocaleString([], {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }) || "Unknown date"}
                  </Typography>
                </Box>
              </Box>

              {/* Right Column */}
              <Box>
                <Typography
                  fontWeight={600}
                  textTransform={"uppercase"}
                  fontFamily={"Anek Latin"}
                  fontSize="1rem"
                  bgcolor={
                    selectedOrder.status === "Pending"
                      ? "rgb(153, 153, 153)"
                      : selectedOrder.status === "Due"
                        ? "orange"
                        : selectedOrder.status === "In Progress"
                          ? "rgb(53, 126, 204)"
                          : selectedOrder.status === "Completed"
                            ? "rgb(135, 199, 119)"
                            : undefined
                  }
                  padding={0.5}
                  paddingX={1}
                  color="white"
                  borderRadius={2}
                >
                  {selectedOrder.status}
                </Typography>
                <Box sx={{ mt: 2 }}>
                  <Typography
                    variant="subtitle2"
                    color="text.secondary"
                    gutterBottom
                  >
                    Total Amount
                  </Typography>
                  <Typography
                    fontSize="1.1rem"
                    fontWeight={600}
                    color="#2e7d32"
                  >
                    {typeof selectedOrder.total === "number"
                      ? `$${selectedOrder.total.toFixed(2)}`
                      : "Pending"}
                  </Typography>
                  {selectedOrder.status === "Due" && (
                    <Button
                      onClick={() => setShowStripeCheckout(true)}
                      style={{
                        padding: 2,
                        marginTop: 10,
                        backgroundColor: "#94C940",
                        minWidth: "5rem",
                        color: "white",
                        borderRadius: "8px",
                        fontWeight: "1000",
                        fontFamily: "Anek Latin",
                        fontSize: "1.1rem",
                        textTransform: "uppercase",
                      }}
                    >
                      pay
                    </Button>
                  )}
                </Box>
              </Box>
            </Box>

            <Divider sx={{ my: 2 }} />

            <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
              {selectedOrder.images?.map((img, i) => {
                return (
                  <Paper
                    key={i}
                    elevation={1}
                    sx={{
                      p: 2,
                      background: "#f9f9f9",
                      borderRadius: 2,
                      borderLeft: "5px solid #94C940",
                      cursor: "pointer",
                    }}
                    onClick={() =>
                      setPreviewImage(
                        typeof img === "string" ? img : img?.url || ""
                      )
                    }
                  >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                      <img
                        src={typeof img === "string" ? img : img?.url || ""}
                        alt={img?.name || `Image ${i + 1}`}
                        style={{
                          width: 60,
                          height: 60,
                          objectFit: "cover",
                          borderRadius: 4,
                          border: "1px solid #ccc",
                        }}
                      />
                      <Box>
                        <Typography fontWeight={600}>
                          {img?.name || `Image ${i + 1}`}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          Size:
                          {imageDimensions[i]
                            ? `${(imageDimensions[i].width / 75).toFixed(2)}" × ${(imageDimensions[i].height / 75).toFixed(2)}"`
                            : "..."}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          Quantity: {img?.quantity || img?.count || 1}
                        </Typography>
                      </Box>
                    </Box>
                  </Paper>
                );
              })}
            </Box>

            {selectedOrder.status === "Completed" && (
              <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                {selectedOrder.response?.map((img, i) => {
                  return (
                    <Paper
                      key={i}
                      elevation={1}
                      sx={{
                        p: 2,
                        background: "#f9f9f9",
                        borderRadius: 2,
                        borderLeft: "5px solid #94C940",
                        cursor: "pointer",
                      }}
                      onClick={() => setPreviewImage(img.url)}
                    >
                      <Box
                        sx={{ display: "flex", alignItems: "center", gap: 2 }}
                      >
                        <img
                          src={img.url}
                          alt={img.name || `Image ${i + 1}`}
                          style={{
                            backgroundImage: `
      linear-gradient(45deg, #ccc 21%, transparent 25%),
      linear-gradient(-45deg, #ccc 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, #ccc 75%),
      linear-gradient(-45deg, transparent 75%, #ccc 75%)
    `,
                            backgroundSize: "20px 20px",
                            backgroundPosition:
                              "0 0, 0 10px, 10px -10px, -10px 0px",
                            width: 100,
                            height: "auto",
                            objectFit: "cover",
                            borderRadius: 4,
                            border: "1px solid #ccc",
                          }}
                        />
                        <Box
                          style={{
                            flexGrow: 1,
                          }}
                        >
                          <Typography
                            variant="subtitle2"
                            color="text.secondary"
                            textAlign="left"
                            gutterBottom
                          >
                            Name
                          </Typography>
                          <Typography
                            fontWeight={500}
                            textAlign="left"
                            color="#5A6872"
                          >
                            {img.name || `Image ${i + 1}`}
                          </Typography>
                          <Typography
                            variant="subtitle2"
                            color="text.secondary"
                            textAlign="left"
                            gutterBottom
                            mt={1}
                          >
                            Instructions
                          </Typography>
                          <Typography
                            fontWeight={500}
                            variant="body2"
                            color="#5A6872"
                            textAlign="left"
                          >
                            {img.instructions || 1}
                          </Typography>
                        </Box>
                        <button
                          type="button"
                          style={{
                            padding: "0.5rem 1rem",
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
                      </Box>
                    </Paper>
                  );
                })}
              </Box>
            )}
          </>
        )}
      </Box>

      {previewImage && (
        <dialog
          open={Boolean(previewImage)}
          style={{
            maxHeight: "90vh",
            width: "auto",
            display: "block",
            margin: "0 auto",
            borderRadius: "8px",
            background: previewBg,
          }}
        >
          <img
            src={previewImage}
            alt="Preview"
            style={{
              maxHeight: "90vh",
              width: "auto",
              display: "block",
              margin: "0 auto",
              borderRadius: "8px",
              background: "none", // clears background image & color
              backgroundColor: "transparent", // ensures transparency
            }}
          />

          <div
            sx={{
              display: "flex",
              gap: 1,
              justifyContent: "center",
              mb: 1,
              height: "2rem",
            }}
          >
            <button
              onClick={() => setPreviewBg("white")}
              style={{
                background: "white",
                color: "black",
                border: "hidden",
                fontWeight: 1000,
                fontFamily: "Anek Latin",
              }}
            >
              White BG
            </button>
            <button
              onClick={() => setPreviewBg("black")}
              style={{
                background: "black",
                color: "white",
                border: "hidden",
                fontWeight: 1000,
                fontFamily: "Anek Latin",
              }}
            >
              Black BG
            </button>
            <button
              onClick={() =>
                setPreviewBg(
                  `repeating-conic-gradient(#ccc 0% 25%, white 0% 50%) 50% / 20px 20px`
                )
              }
              style={{
                background: `repeating-conic-gradient(#ccc 0% 25%, white 0% 50%) 50% / 20px 20px`,
                border: "hidden",
                color: "black",
                fontWeight: 1000,
                fontFamily: "Anek Latin",
              }}
            >
              Checkered BG
            </button>
          </div>

          <button onClick={() => setPreviewImage(null)}>Close</button>
        </dialog>
      )}
      {/* Stripe Checkout Drawer */}
      {showStripeCheckout && (
        <Box
          sx={{
            position: "fixed",
            top: 0,
            right: 0,
            width: "400px",
            height: "100vh",
            backgroundColor: "#fff",
            boxShadow: "-4px 0 10px rgba(0,0,0,0.1)",
            transform: showStripeCheckout
              ? "translateX(0)"
              : "translateX(100%)",
            transition: "transform 0.3s ease-in-out",
            zIndex: 1300,
            padding: 3,
          }}
        >
          <Box sx={{ display: "flex", justifyContent: "space-between", mb: 2 }}>
            <Typography variant="h6" fontWeight={600}>
              Stripe Checkout
            </Typography>
            <IconButton onClick={() => setShowStripeCheckout(false)}>
              <CloseIcon />
            </IconButton>
          </Box>
          <Typography variant="body1" mb={2}>
            Enter your card information to pay{" "}
            <strong>${selectedOrder?.total?.toFixed(2)}</strong>
          </Typography>
          {/* Payment Request Button (Apple Pay, Google Pay, etc) */}
          {canMakePayment && (
            <div
              id="payment-request-button"
              style={{ marginBottom: "1.5rem" }}
            ></div>
          )}
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mb: 2 }}>
            <Box
              id="card-number"
              sx={{ border: "1px solid #ccc", borderRadius: 1, p: 1 }}
            />
            <Box sx={{ display: "flex", gap: 1 }}>
              <Box
                id="card-expiry"
                sx={{
                  flex: 1,
                  border: "1px solid #ccc",
                  borderRadius: 1,
                  p: 1,
                }}
              />
              <Box
                id="card-cvc"
                sx={{
                  flex: 1,
                  border: "1px solid #ccc",
                  borderRadius: 1,
                  p: 1,
                }}
              />
            </Box>
            <Box
              id="card-zip"
              sx={{ border: "1px solid #ccc", borderRadius: 1, p: 1 }}
            />
          </Box>
          {cardError && (
            <Typography color="error" variant="body2" mb={1}>
              {cardError}
            </Typography>
          )}
          <Button
            fullWidth
            variant="contained"
            style={{
              padding: 2,
              marginTop: 10,
              backgroundColor: "#94C940",
              minWidth: "5rem",
              color: "white",
              borderRadius: "8px",
              fontWeight: "1000",
              fontFamily: "Anek Latin",
              fontSize: "1.1rem",
              textTransform: "uppercase",
            }}
            onClick={async () => {
              setCardError(null);
              const stripe = window.stripeInstance;
              const elements = window.stripeElements;
              if (!stripe || !elements) {
                setCardError("Stripe has not loaded yet.");
                return;
              }
              const cardElement = elements.getElement("cardNumber");

              const { paymentMethod, error } = await stripe.createPaymentMethod(
                {
                  type: "card",
                  card: cardElement,
                }
              );

              if (error) {
                setCardError(error.message);
                return;
              }

              try {
                const currentUser = auth.currentUser;
                const token = !STRIPE_TEST_MODE && currentUser
                  ? await currentUser.getIdToken(true)
                  : null;
                if (!STRIPE_TEST_MODE && !token) {
                  setCardError("You must be signed in to complete payment.");
                  return;
                }
                const amountCents = Math.round(
                  Math.max(0, Number(selectedOrder?.total || 0)) * 100
                );

                if (!PAYMENT_INTENT_ENDPOINTS.length) {
                  setCardError('Payment service not configured. Please contact support.');
                  return;
                }

                let data = null;
                let lastError = null;
                for (const endpoint of PAYMENT_INTENT_ENDPOINTS) {
                  if (!token && !isEmulatorEndpoint(endpoint) && STRIPE_TEST_MODE) {
                    continue;
                  }
                  try {
                    const response = await fetch(endpoint, {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                        ...(STRIPE_TEST_MODE && isEmulatorEndpoint(endpoint)
                          ? { "X-Stripe-Test-Mode": "true" }
                          : {}),
                        ...(token ? { Authorization: `Bearer ${token}` } : {}),
                      },
                      body: JSON.stringify({ amount: amountCents }),
                    });

                    if (!response.ok) {
                      const text = await response.text();
                      throw new Error(text || `HTTP ${response.status}`);
                    }

                    data = await response.json();
                    if (data?.error) {
                      throw new Error(data.error);
                    }
                    break;
                  } catch (err) {
                    lastError = err;
                    console.warn('Payment intent request failed for', endpoint, err);
                  }
                }

                if (!data) {
                  setCardError(
                    lastError?.message || 'Unable to reach payment service. Please try again.'
                  );
                  return;
                }

                const confirmResult = await stripe.confirmCardPayment(
                  data.clientSecret,
                  {
                    payment_method: paymentMethod.id,
                  }
                );

                if (confirmResult.error) {
                  setCardError(confirmResult.error.message);
                } else if (confirmResult.paymentIntent.status === "succeeded") {
                  console.log(
                    "Payment succeeded:",
                    confirmResult.paymentIntent.id
                  );
                  handlePaymentSuccess();
                }
              } catch (err) {
                setCardError("Failed to create payment intent.");
                console.error(err);
              }
            }}
          >
            Submit Payment
          </Button>
        </Box>
      )}
    </Box>
  );
}
