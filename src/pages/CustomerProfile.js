import React, { useEffect, useState } from 'react';
import { auth, db } from '../firebase';
import { doc, getDoc, collection, getDocs, query, where } from 'firebase/firestore';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { Typography, Box, CircularProgress } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { getStorage, ref, listAll, getDownloadURL } from 'firebase/storage';
import ProfileSettings from '../components/profile/profileSettings';
import OrderHistory from '../components/profile/orderHistory';
import ImageHistory from '../components/profile/imageHistory';
import NavButton from '../components/profile/navButton';
import { Collections, ColorLens, HistoryRounded, Image, Person, Receipt, ReceiptLong, ReceiptRounded, RequestQuote } from '@mui/icons-material';
import InvoiceHistory from '../components/profile/invoiceHistory';
import ArtHistory from '../components/profile/artRequests';

function CustomerProfile() {
  const [userData, setUserData] = useState(null);
  const [userOrders, setUserOrders] = useState([]);
  const [userPictures, setUserPictures] = useState([]);
  const [userInvoices, setInvoiceFiles] = useState([]);
  const [useArtOrders, setUserArtOrders] = useState([]);
  const [selectedPage, setSelectedPage] = useState("profile");
  const [loading, setLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState(null);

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
    const fetchArtOrders = async () => {
      if (userData?.uid) {
        const ordersRef = collection(db, 'artOrders');
        const q = query(ordersRef, where('customerId', '==', userData.uid));
        const snapshot = await getDocs(q);
        const orders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setUserArtOrders(orders);
      }
    };
    fetchArtOrders();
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

  // Fetch invoice files from Firebase Storage
  useEffect(() => {
    const fetchInvoices = async () => {
      if (userData?.uid) {
        const storage = getStorage();
        const invoiceRef = ref(storage, `invoices/${userData.uid}`);
        try {
          const result = await listAll(invoiceRef);
          const files = await Promise.all(result.items.map(async (item) => {
            const url = await getDownloadURL(item);
            return {
              name: item.name,
              url,
              time: item.name.match(/\d+/)?.[0] || ''
            };
          }));
          setInvoiceFiles(files.sort((a, b) => b.time.localeCompare(a.time)));
        } catch (error) {
          console.error('Error fetching invoices:', error);
        }
      }
    };
    fetchInvoices();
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
    <Box sx={{ display: "flex", height: "auto", bgcolor: "rgb(255,255,255)", marginX: "20%", marginTop: 2, }}>
      <Box sx={{ minWidth: 240, bgcolor: "rgb(255,255,255)", color: "white" }}>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
          {/* Left column */}
          <NavButton startIcon={<Person />} label={"Profile"} pageKey={"profile"} selectedPage={selectedPage} setSelectedPage={setSelectedPage} />
          <NavButton startIcon={<HistoryRounded />} label={"DTF Orders"} pageKey={"orders"} selectedPage={selectedPage} setSelectedPage={setSelectedPage} />
          <NavButton startIcon={<Collections />} label={"Image Gallery"} pageKey={"images"} selectedPage={selectedPage} setSelectedPage={setSelectedPage} />
          <NavButton startIcon={<ColorLens />} label={"Art Requests"} pageKey={"art"} selectedPage={selectedPage} setSelectedPage={setSelectedPage} />
          <NavButton startIcon={<RequestQuote />} label={"Invoices"} pageKey={"invoices"} selectedPage={selectedPage} setSelectedPage={setSelectedPage} />

        </Box>
      </Box>
      <Box sx={{ flexGrow: 1, p: 3, maxWidth: "832px" }}>
        {selectedPage === "profile" && (
          <Box>
            <ProfileSettings userData={userData} handleLogout={handleLogout} />
          </Box>
        )}
        {selectedPage === "orders" && (
          <OrderHistory userOrders={userOrders} />
        )}
        {selectedPage === "images" && (
          <ImageHistory userPictures={userPictures} selectedImage={selectedImage} setSelectedImage={setSelectedImage} />
        )}
        {selectedPage === "invoices" && (
          <InvoiceHistory userOrders={userOrders} />
        )}
        {selectedPage === "art" && (
          <ArtHistory userOrders={useArtOrders} />
        )}
      </Box>
    </Box>
  );
}

export default CustomerProfile;