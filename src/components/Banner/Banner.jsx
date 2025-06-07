import { Box, Grid, Typography } from "@mui/material";
import placeholder from "../images/transfers-placeholder.png"; // Adjust the path as necessary

function Banner() {
  return (
    <Box sx={{ backgroundColor: "#B0B0B0" }}>
      <Grid container direction="row">
        {/* Left Column */}
        <Grid item  xs={6} md={6} sx={{ display: "flex", alignItems: "center", justifyContent: "center", bgcolor: "#9a9ca0" }}>
          <Typography
            variant="h6"
            component="div"
            sx={{
              fontWeight: "bold",
              textAlign: "center",
              color: "white",
              maxWidth: "auto",
            }}
          >
            One-Stop Shop for all your Direct-to-Film transfer needs!
          </Typography>
        </Grid>

        {/* Right Column */}
        <Grid item xs={6} md={6} sx={{ position: "relative", textAlign: "center", bgcolor: "#fff" }}>
          <Box
            component="img"
            src={placeholder}
            alt="DTF Product Example"
            sx={{ width: "35rem", height: "auto" }}
          />
        </Grid>
      </Grid>
    </Box>
  );
}

export default Banner;