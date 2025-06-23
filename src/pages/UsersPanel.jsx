import React, { useEffect, useState } from "react";
import { db } from "../firebase";
import { collection, getDocs, setDoc, doc } from "firebase/firestore";
import { getStorage, ref, uploadBytes, getDownloadURL } from "firebase/storage";
import {
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Typography,
  Box,
  CircularProgress,
  TextField,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import UserCard from "../components/cards/userCard";

function UsersPanel() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

const fetchUsers = async () => {
  try {
    const querySnapshot = await getDocs(collection(db, "users"));
    const usersData = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    // Sort users by last name (assuming name is "First Last")
    usersData.sort((a, b) => {
      const getLastName = name => (name || "").split(" ").slice(-1)[0].toLowerCase();
      return getLastName(a.name).localeCompare(getLastName(b.name));
    });
    setUsers(usersData);
  } catch (error) {
    console.error("Error fetching users:", error);
  } finally {
    setLoading(false);
  }
};

useEffect(() => {
  fetchUsers();
}, []);


  if (loading) {
    return (
      <Box display="flex" justifyContent="center" mt={4}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box p={3} boxSizing="border-box" display="flex" flexDirection="column" sx={{fontFamily: "Anek Latin"}} >
      <Typography variant="h4" gutterBottom>
        Users Panel
      </Typography>
      <Box mb={2}>
        <TextField
          label="Search"
          variant="outlined"
          size="small"
          fullWidth
          value={searchTerm}
          sx={{
            borderRadius: 5,
            backgroundColor: "rgb(216, 216, 216)",
            "& .MuiOutlinedInput-notchedOutline": {
              border: "0px solid #000",
            },
          }}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </Box>
      <Box flex={1} overflow="auto" sx={{maxHeight: "50vh", overflowY: "auto",}}>
        {users.filter(user => {
          const fullName = `${(user.firstName || "").toLowerCase()} ${(user.lastName || "").toLowerCase()}`;
          const organization = (user.freshbooksClientId?.organization || "").toLowerCase();
          const term = searchTerm.toLowerCase();
          return fullName.includes(term) || organization.includes(term);
        }).map(user => (
          <UserCard user={user} key={user.id} />
        ))}
      </Box>
    </Box>
  );
}

export default UsersPanel;