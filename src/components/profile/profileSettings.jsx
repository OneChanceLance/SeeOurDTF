import React from "react";
import { Typography, Box, Avatar, Paper, Button, Divider } from "@mui/material";

export default function ProfileSettings({ userData, handleLogout }) {
  function formatPhoneNumber(phone) {
    if (!phone) return "N/A";
    const cleaned = ("" + phone).replace(/\D/g, "");
    if (cleaned.length === 10) {
      const match = cleaned.match(/^(\d{3})(\d{3})(\d{4})$/);
      if (match) {
        return `(${match[1]}) ${match[2]}-${match[3]}`;
      }
    }
    return phone;
  }

  return (
    <Box
      sx={{
        display: "flex",
        justifyContent: "center",
        maxWidth: '800px',
        px: 2,
      }}
    >
      <Paper
        elevation={4}
        sx={{
          maxWidth: 700,
          width: "100%",
          p: 4,
          borderRadius: 4,
          background: "rgba(255, 255, 255, 0.85)",
          backdropFilter: "blur(8px)",
          boxShadow: "0px 4px 20px rgba(0, 0, 0, 0.1)",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
          <Avatar
            src={
              userData.email === "jakemaragos@gmail.com"
                ? "https://avatars.githubusercontent.com/u/50344757?v=4"
                : userData.profileImageURL || ""
            }
            sx={{ width: 100, height: 100 }}
          />
          <Box>
            <Typography
              variant="h5"
              fontFamily="Anek Latin"
              fontWeight="600"
              color="#5A6872"
            >
              {userData.firstName} {userData.lastName}
            </Typography>
            <Typography variant="body1" fontFamily="Anek Latin" color="#5A6872">
              {userData.email}
            </Typography>
            <Typography variant="body1" fontFamily="Anek Latin" color="#5A6872">
              {formatPhoneNumber(userData.phone)}
            </Typography>
          </Box>
        </Box>

        <Divider sx={{ my: 3 }} />

        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <Button variant="outlined" color="primary" size="medium">
            Edit Profile
          </Button>
          <Button variant="outlined" color="secondary" size="medium">
            Change Password
          </Button>
          <Button variant="contained" color="error" size="medium" onClick={handleLogout}>
            Logout
          </Button>
        </Box>
      </Paper>
    </Box>
  );
}
