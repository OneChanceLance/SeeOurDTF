import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { auth, db } from '../firebase';
import { doc, getDoc, collection, getDocs, query, where } from 'firebase/firestore';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { getStorage, ref, listAll, getDownloadURL } from 'firebase/storage';
import ProfileSettings from '../components/profile/profileSettings';
import OrderHistory from '../components/profile/orderHistory';
import ImageHistory from '../components/profile/imageHistory';
import InvoiceHistory from '../components/profile/invoiceHistory';
import ArtHistory from '../components/profile/artRequests';
import { HiOutlineUserCircle, HiOutlineClock, HiOutlinePhoto, HiOutlinePaintBrush, HiOutlineDocumentText } from 'react-icons/hi2';
import './CustomerProfile.scss';

const pages = [
  { name: 'Profile', valueKey: 'profile', Icon: HiOutlineUserCircle },
  { name: 'DTF Orders', valueKey: 'orders', Icon: HiOutlineClock },
  { name: 'Images', valueKey: 'images', Icon: HiOutlinePhoto },
  { name: 'Art Requests', valueKey: 'art', Icon: HiOutlinePaintBrush },
  { name: 'Invoices', valueKey: 'invoices', Icon: HiOutlineDocumentText },
];

function CustomerProfile() {
  const [userData, setUserData] = useState(null);
  const [userOrders, setUserOrders] = useState([]);
  const [userPictures, setUserPictures] = useState([]);
  const [userInvoices, setInvoiceFiles] = useState([]); // kept for future use if needed
  const [useArtOrders, setUserArtOrders] = useState([]);
  const [selectedPage, setSelectedPage] = useState('profile');
  const location = useLocation();
  const navigate = useNavigate();
  const [selectedOrderId, setSelectedOrderId] = useState('');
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
        const qy = query(ordersRef, where('customerId', '==', userData.uid));
        const snapshot = await getDocs(qy);
        const orders = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setUserOrders(orders);
      }
    };
    fetchOrders();
  }, [userData]);

  useEffect(() => {
    const fetchArtOrders = async () => {
      if (userData?.uid) {
        const ordersRef = collection(db, 'artOrders');
        const qy = query(ordersRef, where('customerId', '==', userData.uid));
        const snapshot = await getDocs(qy);
        const orders = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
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
          const pictureURLs = await Promise.all(sortedItems.map((item) => getDownloadURL(item)));
          setUserPictures(pictureURLs);
        } catch (error) {
          console.error('Error fetching user pictures:', error);
        }
      }
    };
    fetchUserPictures();
  }, [userData]);

  // Fetch invoice files (kept for parity; not displayed directly here)
  useEffect(() => {
    const fetchInvoices = async () => {
      if (userData?.uid) {
        const storage = getStorage();
        const invoiceRef = ref(storage, `invoices/${userData.uid}`);
        try {
          const result = await listAll(invoiceRef);
          const files = await Promise.all(
            result.items.map(async (item) => {
              const url = await getDownloadURL(item);
              return {
                name: item.name,
                url,
                time: item.name.match(/\d+/)?.[0] || '',
              };
            })
          );
          setInvoiceFiles(files.sort((a, b) => b.time.localeCompare(a.time)));
        } catch (error) {
          console.error('Error fetching invoices:', error);
        }
      }
    };
    fetchInvoices();
  }, [userData]);

  // Sync selected page and order with URL
  useEffect(() => {
    const path = location.pathname || '';
    const afterProfile = path.startsWith('/profile') ? path.slice('/profile'.length) : path;
    const parts = afterProfile.split('/').filter(Boolean);
    if (parts[0] === 'orders') {
      setSelectedPage('orders');
      setSelectedOrderId(parts[1] || '');
    } else if (parts[0] === 'images') {
      setSelectedPage('images');
      setSelectedOrderId('');
    } else if (parts[0] === 'art') {
      setSelectedPage('art');
      setSelectedOrderId('');
    } else if (parts[0] === 'invoices') {
      setSelectedPage('invoices');
      setSelectedOrderId('');
    } else {
      setSelectedPage('profile');
      setSelectedOrderId('');
    }
  }, [location.pathname]);

  const handleLogout = () => {
    signOut(auth)
      .then(() => {
        window.location.href = '/login';
      })
      .catch((error) => {
        console.error('Logout error:', error);
      });
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
        <div className="spinner" aria-label="Loading" />
      </div>
    );
  }

  if (!userData) {
    return (
      <div style={{ padding: '1.5rem' }}>
        <h3>User not found or not logged in.</h3>
      </div>
    );
  }

  // Navigation helpers
  const goTo = (segment) => {
    if (segment === 'orders') navigate('/profile/orders');
    else if (segment === 'images') navigate('/profile/images');
    else if (segment === 'art') navigate('/profile/art');
    else if (segment === 'invoices') navigate('/profile/invoices');
    else navigate('/profile');
  };

  return (
    <div className="admin-container">
      <nav className="sidebar">
        <div className="nav-list">
          {pages.map(({ name, valueKey, Icon }) => (
            <button
              key={valueKey}
              className={`nav-item ${selectedPage === valueKey ? 'active' : ''}`}
              onClick={() => goTo(valueKey)}
            >
              <span className="nav-icon">{Icon ? <Icon /> : null}</span>
              <span>{name}</span>
            </button>
          ))}
          <button className="nav-item" onClick={handleLogout}>
            <span className="nav-icon">{/* sign out icon optional */}</span>
            <span>Logout</span>
          </button>
        </div>
      </nav>

      <div className="main-content">
        {selectedPage === 'profile' && (
          <div className="ao-card">
            <div className="ao-card__header">
              <div className="ao-card__title">Profile</div>
            </div>
            <ProfileSettings userData={userData} handleLogout={handleLogout} />
          </div>
        )}

        {selectedPage === 'orders' && (
          <div className="ao-card">
            <div className="ao-card__header">
              <div className="ao-card__title">DTF Orders</div>
            </div>
            <OrderHistory
              userOrders={userOrders}
              selectedOrderId={selectedOrderId}
              onOrderOpen={(id) => navigate(`/profile/orders/${id}`)}
              onOrderClose={() => navigate('/profile/orders')}
            />
          </div>
        )}

        {selectedPage === 'images' && (
          <div className="ao-card">
            <ImageHistory
              userPictures={userPictures}
              selectedImage={selectedImage}
              setSelectedImage={setSelectedImage}
            />
          </div>
        )}

        {selectedPage === 'art' && (
          <div className="ao-card">
            <div className="ao-card__header">
              <div className="ao-card__title">Art Requests</div>
            </div>
            <ArtHistory userOrders={useArtOrders} />
          </div>
        )}

        {selectedPage === 'invoices' && (
          <div className="ao-card">
            <div className="ao-card__header">
              <div className="ao-card__title">Invoices</div>
            </div>
            <InvoiceHistory userOrders={userOrders} />
          </div>
        )}
      </div>
    </div>
  );
}

export default CustomerProfile;
