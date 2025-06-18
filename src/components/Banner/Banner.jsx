import { Box, Typography } from "@mui/material";
import placeholder from "../images/transfers-placeholder.png"; // Adjust the path as necessary

function Banner() {
  return (
    <Box sx={{ display: "flex", justifyContent: "center", py: 4,  }}>
      <Box
        sx={{
          display: "flex",
          flexDirection: "row",
          width: "80%",
          maxWidth: "1200px",
          height: "400px",
          border: "4px solid rgb(73, 84, 93)",
          borderRadius: "12px",
          boxShadow: "0 4px 12px rgba(0, 0, 0, 0.84)",
          overflow: "hidden",
          
        }}
      >
        {/* Left Text Column */}
        <Box
          sx={{
            flex: 0.8,
            minWidth: 0,
            backgroundColor: "#5A6872",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "2rem"
          }}
        >
          <Typography
            variant="h4"
            sx={{
              fontFamily: "Anek Latin",
              fontWeight: "bold",
              color: "white",
              textAlign: "center",
              fontSize: "2.2rem",
              maxWidth: "100%"
            }}
          >
            One-Stop Shop for all your Direct-to-Film transfer needs!
          </Typography>
        </Box>

        {/* Right Image Column */}
        <Box
          sx={{
            flex: 1.2,
            minWidth: 0,
            backgroundColor: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "0rem"
          }}
        >
          <Box
            component="img"
            src={placeholder}
            alt="DTF Product Example"
            sx={{
              width: "100%",
              height: "100%",
              objectFit: "cover"
            }}
          />
        </Box>
      </Box>
    </Box>
  );
}

export default Banner;