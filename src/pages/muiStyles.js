export const styles = {
    sidebar: {
      width: "250px",
      backgroundColor: "#f4f4f4",
      padding: "1rem",
    },
    nav: {
      display: "flex",
      flexDirection: "column",
      gap: "1rem",
    },
    mainContent: {
      flex: 1,
      padding: "2rem",
      overflowY: "auto",
      transition: "all 0.3s ease",
    },
    orderCard: {
      marginBottom: "1rem",
      padding: "1rem",
    },
    imageContainer: {
      display: "flex",
      gap: "10px",
      overflowX: "auto",
      marginTop: "10px",
    },
    imagePreview: {
      width: 120,
      height: 120,
      objectFit: "cover",
      borderRadius: "4px",
      border: "1px solid #ccc",
    },
    userCard: {
      background: "#fff",
      border: "1px solid #ccc",
      borderRadius: "8px",
      boxShadow: "0 2px 5px rgba(0,0,0,0.1)",
      padding: "1rem",
      width: "300px",
    },
    userInfo: {
      margin: "0.25rem 0",
    },
  };