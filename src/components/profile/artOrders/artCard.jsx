import {
  CalendarToday,
  Inventory,
  LocalAtm,
  Receipt,
} from "@mui/icons-material";
import { Box, Chip, Divider, Grid, Paper, Typography } from "@mui/material";

export default function ArtCard({ onclick, order }) {
// Helper to render total/due
function renderTotal() {
    if (!order) return "N/A";
    if (order.status === "Due") {
        return typeof order.total === "number"
            ? `$${order.total.toFixed(2)} due`
            : order.total
            ? `${order.total} due`
            : "Due";
    }
    if (typeof order.total === "number") {
        return `$${order.total.toFixed(2)}`;
    }
    return order.total || "N/A";
}

return (
    <Paper
        key={order.id}
        elevation={4}
        sx={{
            p: 2,
            borderRadius: 2,
            background: "#ffffff",
            border: "1px solid #e0e0e0",
            boxShadow: "0 2px 6px rgba(0,0,0,0.06)",
            display: "flex",
            flexDirection: "column",
            gap: 1.5,
            mb: 2,
            cursor: "pointer",
            borderLeft:
                order.status === "Pending"
                    ? "4px solid rgb(153, 153, 153)"
                    : order.status === "Due"
                        ? "4px solid orange"
                        : order.status === "In Progress"
                            ? "4px solid rgb(53, 126, 204)"
                            : order.status === "Completed"
                                ? "4px solid rgb(135, 199, 119)"
                                : undefined,
        }}
        onClick={onclick}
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
                <Typography fontWeight="500" color="#333">
                    Order ID: {order.id}
                </Typography>
            </Box>
            <Typography
                fontWeight={600}
                textTransform={"uppercase"}
                fontFamily={"Anek Latin"}
                fontSize="1rem"
                bgcolor={
                    order.status === "Pending"
                        ? "rgb(153, 153, 153)"
                        : order.status === "Due"
                            ? "orange"
                            : order.status === "In Progress"
                                ? "rgb(53, 126, 204)"
                                : order.status === "Completed"
                                    ? "rgb(135, 199, 119)"
                                    : undefined
                }
                padding={0.5}
                px={1}
                color="white"
                borderRadius={2}
            >
                {order.status}
            </Typography>
        </Box>

        <Divider />

        <Grid
            container
            spacing={1}
            flex={"space-between"}
            justifyContent="space-between"
        >
            <Grid item xs={12} sm={6}>
                <Box sx={{ display: "flex", alignItems: "center" }}>
                    <CalendarToday fontSize="medium" sx={{ mr: 1, color: "#5A6872" }} />
                    <Typography fontFamily={"Anek Latin"} variant="body1" fontWeight={500} color="text.secondary">
                        {order.createdAt?.toDate?.().toLocaleString([], {
                            dateStyle: "medium",
                            timeStyle: "short",
                        }) || "Unknown date"}
                    </Typography>
                </Box>
            </Grid>

            <Grid item xs={12}>
                <Box sx={{ display: "flex", alignItems: "center" }}>
                    <Inventory fontSize="medium" sx={{ mr: 1, color: " #5A6872" }} />
                    <Typography fontFamily={"Anek Latin"} variant="body1" fontWeight={500} color="text.secondary">
                        Items: {order.attachments?.length || "N/A"}
                    </Typography>
                </Box>
            </Grid>
            <Grid item xs={12} sm={6}>
                <Box sx={{ display: "flex", alignItems: "center" }}>
                    <LocalAtm fontSize="medium" sx={{ mr: 1, color: " #5A6872" }} />
                    <Typography fontFamily={"Anek Latin"} variant="body1" fontWeight={500} color="text.secondary" >
                        {renderTotal()}
                    </Typography>
                </Box>
            </Grid>
        </Grid>
    </Paper>
);
}
