import React, { useEffect, useState } from 'react';
import { auth, db } from '../firebase';
import { doc, getDoc, collection, getDocs, query, where } from 'firebase/firestore';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { Typography, Box, CircularProgress, Grid, Button, Avatar, Paper, Accordion, AccordionSummary, AccordionDetails } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { getStorage, ref, listAll, getDownloadURL } from 'firebase/storage';

function CustomerProfile() {
  const [userData, setUserData] = useState(null);
  const [userOrders, setUserOrders] = useState([]);
  const [userPictures, setUserPictures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tabIndex, setTabIndex] = useState(0);
  const [selectedImage, setSelectedImage] = useState(null);
  const handleTabChange = (event, newValue) => setTabIndex(newValue);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        if (userDoc.exists()) {
          setUserData({ uid: user.uid, ...userDoc.data() });
        }
        setLoading(false);
      } else {
        setUserData(null);
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const fetchOrders = async () => {
      if (userData?.uid) {
        const ordersRef = collection(db, 'orders');
        const q = query(ordersRef, where('customerId', '==', userData.uid));
        const snapshot = await getDocs(q);
        const orders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setUserOrders(orders);
      }
    };
    fetchOrders();
  }, [userData]);

  useEffect(() => {
    const fetchUserPictures = async () => {
      if (userData?.uid) {
        const storage = getStorage();
        const userRef = ref(storage, `pictures/${userData.uid}`);
        try {
          const result = await listAll(userRef);
          const sortedItems = result.items.sort((a, b) => a.name.localeCompare(b.name));
          const pictureURLs = await Promise.all(sortedItems.map(item => getDownloadURL(item)));
          setUserPictures(pictureURLs);
        } catch (error) {
          console.error('Error fetching user pictures:', error);
        }
      }
    };
    fetchUserPictures();
  }, [userData]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!userData) {
    return (
      <Box sx={{ p: 4 }}>
        <Typography variant="h6">User not found or not logged in.</Typography>
      </Box>
    );
  }

  const handleLogout = () => {
    signOut(auth).then(() => {
      window.location.href = '/login';
    }).catch((error) => {
      console.error('Logout error:', error);
    });
  };

  return (
    <Box sx={{ width: 'auto', height: '100%', border: '3px solid #94C940', borderRadius: 3, boxShadow: '5', margin: 3, padding: 1 }}>
      <Grid container spacing={3} sx={{ height: '100%' }}>
        {/* Left column */}
        <Grid item xs={12} md={4} sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* Profile Info */}
          <Paper elevation={3} sx={{ p: 3, borderRadius: 3 }}>
            <Typography variant="h4" gutterBottom fontFamily={"Anek Latin"} fontWeight="500" color='#5A6872'>Profile Info</Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
              <Avatar
                src={
                  userData.email === 'jakemaragos@gmail.com'
                    ? 'https://avatars.githubusercontent.com/u/50344757?v=4'
                    : (userData.profileImageURL || '')
                }
                sx={{ width: 100, height: 100 }}
              />
              <Typography variant="body1" fontFamily={"Anek Latin"} fontWeight="500" color='#5A6872'><strong>Name:</strong> {userData.firstName} {userData.lastName}</Typography>
              <Typography variant="body1" fontFamily={"Anek Latin"} fontWeight="500" color='#5A6872'><strong>Email:</strong> {userData.email}</Typography>
              <Typography variant="body1" fontFamily={"Anek Latin"} fontWeight="500" color='#5A6872'><strong>Phone:</strong> {userData.phone || 'N/A'}</Typography>
            </Box>
          </Paper>

          {/* Settings */}
          <Paper elevation={3} sx={{ p: 3, borderRadius: 3 }}>
            <Typography variant="h5" gutterBottom fontFamily={"Anek Latin"} fontWeight="500" color='#5A6872'>Settings</Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Button variant="outlined">Change Address</Button>
              <Button variant="outlined">Change Password</Button>
              <Button variant="contained" color="error" onClick={handleLogout}>Logout</Button>
            </Box>
          </Paper>
        </Grid>

        {/* Orders */}
        <Grid item xs={12} md={8}>
          <Paper elevation={3} sx={{ p: 3, borderRadius: 3, height: 'auto', overflowY: 'auto' }}>
            <Typography variant="h4" gutterBottom fontFamily={"Anek Latin"} fontWeight="500" color='#5A6872'>Order History</Typography>
            {userOrders.map(order => (
              <Accordion key={order.id} sx={{ mb: 2, backgroundColor: '#ffffff' }}>
                <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                    <Box style={{textAlign: "left"}}>
                      <Typography sx={{ fontWeight: 'bold' }}>Order ID: {order.id.slice(0, 6)}</Typography>
                      <Typography sx={{ fontSize: '0.9rem', color: 'text.secondary' }}>
                        Date: {order.date || 'N/A'}
                      </Typography>
                    </Box>
                    <Box
                      sx={{
                        px: 2,
                        py: 0.5,
                        borderRadius: '20px',
                        backgroundColor:
                          order.status === 'Completed' ? '#C8E6C9' :
                            order.status === 'In Progress' ? '#FFF9C4' :
                              '#FFCDD2',
                        fontSize: '0.8rem',
                        fontWeight: 500,
                        alignSelf: 'center'
                      }}
                    >
                      {order.status}
                    </Box>
                  </Box>
                </AccordionSummary>
                <AccordionDetails style={{textAlign: "left"}}>
                  <Typography variant="body2"><strong>Customer ID:</strong> {order.customerId}</Typography>
                  <Typography variant="body2"><strong>Total:</strong> {order.total || 'N/A'}</Typography>
                  <Typography variant="body2"><strong>Items:</strong> {Array.isArray(order.items) ? order.items.join(', ') : 'N/A'}</Typography>
                </AccordionDetails>
              </Accordion>
            ))}
          </Paper>
        </Grid>
        {/* Images */}
        <Grid item xs={12} md={8} style={{ width:'25rem'}}>
          <Paper elevation={3} sx={{ p: 3, borderRadius: 3, height: 'auto', overflowY: 'auto' }}>
            <Typography variant="h4" gutterBottom fontFamily={"Anek Latin"} fontWeight="500" color='#5A6872'>Images</Typography>
            <Grid container spacing={0} direction="row" gap={1}>
              {userPictures.map((url, index) => (
                <Grid item xs={4} sm={3} md={2} key={index} style={{textAlign: "left", width: 'auto'}}>
                  <Box onClick={() => setSelectedImage(url)} sx={{ height: 'auto', cursor: 'pointer' }}>
                    <img src={url} alt={`Uploaded ${index}`} style={{ width: '5rem', borderRadius: 6 }} />
                  </Box>
                </Grid>
              ))}
            </Grid>
            {selectedImage && (
              <Box
                onClick={() => setSelectedImage(null)}
                sx={{
                  position: 'fixed',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  backgroundColor: 'rgba(0, 0, 0, 0.8)',
                  p: 2,
                  borderRadius: 2,
                  zIndex: 1300,
                  cursor: 'pointer'
                }}
              >
                <img src={selectedImage} alt="Enlarged view" style={{ maxWidth: '80vw', maxHeight: '80vh', borderRadius: 8 }} />
              </Box>
            )}
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
}

export default CustomerProfile;