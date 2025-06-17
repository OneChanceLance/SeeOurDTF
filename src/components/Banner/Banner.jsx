import { Box, Grid, Typography } from "@mui/material";
import placeholder from "../images/transfers-placeholder.png"; // Adjust the path as necessary

function Banner() {
  return (
    <Box sx={{ }}>
      <Grid container direction="row" sx={{ display: "row", alignItems: "center", justifyContent: "center" }}>
        {/* Left Column */}
        <Grid item  xs={6} md={6} sx={{ display: "grid", alignItems: "center", justifyContent: "center", bgcolor: "#9a9ca0", height: "381.56px"}}>
          <Typography
            variant="h6"
            component="div"
            sx={{
              fontFamily: "Anek Latin",
              fontSize: "2.5rem",
              fontWeight: "bold",
              textAlign: "center",
              color: "white",
              maxWidth: "500px",
              padding: "2rem",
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