import React from "react";
import { Paper, Typography, Grid, Box, Chip, Divider } from "@mui/material";
import { Paid, Receipt } from "@mui/icons-material";

export default function InvoiceHistory({ userOrders }) {
  return (
    <Box sx={{ maxWidth: "800px", padding: 2 }}>
      <Typography variant="h6" gutterBottom>
        Invoice History
      </Typography>
      <Box sx={{ maxHeight: "500px", overflowY: "auto" }}>
        <Grid container spacing={2}>
          {userOrders && userOrders.length > 0 ? (
            userOrders.map((order, index) => (
              <Paper
                elevation={4}
                sx={{
                  p: 2,
                  borderRadius: 2,
                  background: "#ffffff",
                  border: "1px solid #e0e0e0",
                  boxShadow: "0 2px 6px rgba(0,0,0,0.06)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 1,
                  height: "100%",
                  width: "100%",
                }}
              >
                <Box
                  sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center" }}>
                    <Receipt sx={{ mr: 1, color: "#5A6872" }} />
                    <Typography variant="subtitle1" sx={{ fontWeight: 500 }}>
                      Invoice ID: {order.invoice?.invoiceId || "N/A"}
                    </Typography>
                  </Box>
                  <Typography variant="body2" color="textSecondary">
                    Date:{" "}
                    {order.createdAt?.toDate?.().toLocaleString([], {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }) || "Unknown date"}
                  </Typography>

                  {/* <Chip
                    label={"Paid"}
                    color={
                      order.status === "Completed"
                        ? "success"
                        : order.status === "In Progress"
                        ? "info"
                        : order.status === "Downloaded"
                        ? "warning"
                        : "error"
                    }
                    sx={{ fontWeight: 600, fontSize: "0.75rem" }}
                  /> */}
                </Box>

                <Divider />
                <Box
                  sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <Typography
                    variant="body1"
                    sx={{ textAlign: "left", fontWeight: 500 }}
                  >
                    Total: ${order.total || "N/A"}
                  </Typography>
                  <a
                    href={order.invoice?.pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      color: "#1976d2",
                      textDecoration: "none",
                      fontWeight: "bold",
                    }}
                  >
                    View Invoice PDF
                  </a>
                </Box>
              </Paper>
            ))
          ) : (
            <Typography variant="body2" color="textSecondary">
              No invoices available.
            </Typography>
          )}
        </Grid>
      </Box>
    </Box>
  );
}
