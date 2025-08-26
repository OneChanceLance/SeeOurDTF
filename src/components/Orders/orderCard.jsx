import React from "react";
import {
  Card,
  CardContent,
  Typography,
  Box,
  IconButton,
  Chip,
} from "@mui/material";
import ArrowForwardIosIcon from "@mui/icons-material/ArrowForwardIos";

export default function OrderCard({ order, onClick, matchLabels = [] }) {
  const submissionDate =
    order.createdAt?.toDate?.().toLocaleDateString() ||
    new Date(order.createdAt).toLocaleDateString();
  const imageCount = order.images?.length || 0;

  // Define border color based on order status

  const borderColor =
    order.status === "Completed"
      ? " #94C940"
      : order.status === "Pending"
        ? " #FFA726"
        : order.status === "Cancelled"
          ? " #E57373"
          : order.status === "Downloaded"
            ? " #42A5F5"
            : " #42A5F5";

  return (
    <Box
      sx={{
        width: "100%",
        transition: "transform 0.5s ease-in-out",
        "&:hover": {
          transform: "translateX(2px)",
        },
      }}
    >
      <Card
        onClick={() => onClick(order)}
        sx={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-around",
          mb: 2,
          borderRadius: 3,
          boxShadow: 4,
          background: "linear-gradient(135deg, #ffffff, #f8f9fa)",
          borderLeft: `6px solid ${borderColor}`,
          cursor: "pointer",
          transition: "all 0.3s ease",
          "&:hover": {
            boxShadow: 6,
            transform: "translateY(-2px)",
            background: "linear-gradient(135deg, #f3fef3, #f9fbf9)",
          },
        }}
      >
        <CardContent sx={{ flex: 1 }}>
          <Typography
            variant="subtitle2"
            sx={{ color: "#888", fontSize: "0.85rem", textAlign: "left" }}
          >
            Submitted: {submissionDate}
          </Typography>

          <Typography
            variant="h6"
            sx={{
              fontWeight: 600,
              fontSize: "1.2rem",
              color: "rgb(84, 90, 93)",
              fontFamily: '"Anek Latin", sans-serif',
              textAlign: "left",
            }}
          >
            {order.customerName}
          </Typography>
          <Box sx={{ display: "flex", gap: 3, mt: 1 }}>
            <Chip
              size="small"
              label={order.status}
              variant="filled"
              style={{
                backgroundColor: `${borderColor}`,
                color: "white",
                fontFamily: "Anek Latin",
                fontWeight: 500,
              }}
            />
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <img
                src="https://img.icons8.com/fluency-systems-filled/24/image.png"
                alt="images"
                width={18}
                height={18}
              />
              <Typography
                variant="body2"
                sx={{ color: "#546e7a", fontSize: "0.9rem" }}
              >
                {imageCount} images
              </Typography>
            </Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <img
                src="https://img.icons8.com/ios-filled/24/barcode.png"
                alt="ID"
                width={16}
                height={16}
              />
              <Typography
                variant="body2"
                sx={{ color: "#546e7a", fontSize: "0.9rem" }}
              >
                {order.id}
              </Typography>
            </Box>
          </Box>
          {Array.isArray(matchLabels) && matchLabels.length > 0 && (
            <Box sx={{ mt: 1, display: "flex", gap: 0.5, flexWrap: "wrap" }}>
              {matchLabels.map((label, idx) => (
                <Chip key={idx} size="small" label={label} variant="outlined" />
              ))}
            </Box>
          )}
        </CardContent>
        <IconButton>
          <ArrowForwardIosIcon sx={{ color: "#94C940" }} />
        </IconButton>
      </Card>
    </Box>
  );
}
