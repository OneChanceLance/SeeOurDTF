import React, { useState, useEffect, useRef } from 'react';
import {
  Typography,
  Box,
  Button,
  Paper,
  Chip,
  Divider,
  Grid,
  IconButton,
  FormControl,
  InputLabel,
  Select,
  MenuItem
} from '@mui/material';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import ReceiptIcon from '@mui/icons-material/Receipt';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import LocalAtmIcon from '@mui/icons-material/LocalAtm';
import InventoryIcon from '@mui/icons-material/Inventory';
import CloseIcon from '@mui/icons-material/Close';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import { getFirestore, collection, getDocs, getDoc, doc, updateDoc } from 'firebase/firestore';
import { event } from 'jquery';

import OrderDetails from '../components/Admin/Art/OrderDetails';

export default function ImagesPanel() {
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [editingStatus, setEditingStatus] = useState(false);

  const [imageDimensions, setImageDimensions] = useState({});

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortOption, setSortOption] = useState('desc'); // 'desc' or 'asc'

  const [artOrders, setArtOrders] = useState([]);
  const [customerData, setCustomerData] = useState(null);
  const db = getFirestore();

  useEffect(() => {
    const now = Date.now();
    localStorage.setItem("lastVisitedArtOrdersPage", now.toString());
  }, []);

  useEffect(() => {
    const fetchOrders = async () => {
      const snapshot = await getDocs(collection(db, 'artOrders'));
      const orders = await Promise.all(snapshot.docs.map(async docSnap => {
        const data = docSnap.data();
        let customerName = 'Unknown Customer';
        if (data.customerId) {
          try {
            const userSnap = await getDoc(doc(db, 'users', data.customerId));
            if (userSnap.exists()) {
              const userData = userSnap.data();
              customerName = userData.freshbooksClientId?.organization
                ? userData.freshbooksClientId.organization
                : `${userData.firstName || ''} ${userData.lastName || ''}`.trim();
            }
          } catch (err) {
            console.error("Failed to fetch user:", err);
          }
        }
        return { id: docSnap.id, ...data, customerName };
      }));
      setArtOrders(orders);
    };

    fetchOrders();
  }, []);

  const loadImageDimensions = (src, index) => {
    const image = new Image();
    image.onload = () => {
      setImageDimensions((prev) => ({
        ...prev,
        [index]: {
          width: image.naturalWidth,
          height: image.naturalHeight,
        }
      }));
    };
    image.src = src;
  };

  useEffect(() => {
    if (selectedOrder?.images?.length) {
      selectedOrder.images.forEach((img, i) => {
        loadImageDimensions(img, i);
      });
    }
  }, [selectedOrder]);

  const handleOpenDetails = async (order) => {
    if (order.customerId) {
      try {
        const userSnap = await getDoc(doc(db, 'users', order.customerId));
        if (userSnap.exists()) {
          setCustomerData(userSnap.data());
        } else {
          setCustomerData(null);
        }
      } catch (err) {
        console.error("Failed to fetch user data:", err);
        setCustomerData(null);
      }
    } else {
      setCustomerData(null);
    }

    setSelectedOrder(order);
  };

  const handleCloseDetails = () => {
    setSelectedOrder(null);
  };

  const handleStatusChange = async (eventOrId, maybeStatus) => {
    let orderId, newStatus;

    if (typeof eventOrId === 'object' && eventOrId.target) {
      // Called from <Select onChange>
      newStatus = eventOrId.target.value;
      orderId = selectedOrder.id;
    } else {
      // Called from a manual call like handleStatusChange(id, "Due")
      orderId = eventOrId;
      newStatus = maybeStatus;
    }

    if (!newStatus || !orderId) return;

    try {
      const orderRef = doc(db, 'artOrders', orderId);
      await updateDoc(orderRef, { status: newStatus });

      setSelectedOrder(prev => ({ ...prev, status: newStatus }));
      setArtOrders(prev =>
        prev.map(order =>
          order.id === orderId ? { ...order, status: newStatus } : order
        )
      );
    } catch (error) {
      console.error('Error updating status:', error);
    }
  };

  return (
    <>
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'row',
          width: '100%',
          overflow: 'hidden',
          position: 'relative',
          minHeight: '70vh'
        }}
      >
        {/* Order List Panel */}

        <Box
          sx={{
            width: '100%',
            maxWidth: 800,
            px: 2,
            pt: 4,
            overflowY: 'auto',
            maxHeight: 'calc(80vh - 100px)',
            flexShrink: 0,
          }}
        >
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 2, px: 2 }}>
            <input
              type="text"
              placeholder="Search by Order ID"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #ccc', fontFamily: 'Anek Latin' }}
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #ccc', fontFamily: 'Anek Latin' }}
            >
              <option value="">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Due">Due</option>
              <option value="Downloaded">Downloaded</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
            <select
              value={sortOption}
              onChange={(e) => setSortOption(e.target.value)}
              style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #ccc', fontFamily: 'Anek Latin' }}
            >
              <option value="desc">Newest First</option>
              <option value="asc">Oldest First</option>
            </select>
          </Box>
          {[...artOrders]
            .filter(order =>
              order.id.toLowerCase().includes(searchTerm.toLowerCase()) &&
              (statusFilter ? order.status === statusFilter : true)
            )
            .sort((a, b) => {
              const aDate = a.createdAt?.toDate?.() ?? new Date(0);
              const bDate = b.createdAt?.toDate?.() ?? new Date(0);
              return sortOption === 'desc' ? bDate - aDate : aDate - bDate;
            })
            .map(order => (
              <Paper
                key={order.id}
                elevation={4}
                sx={{
                  p: 2,
                  borderRadius: 2,
                  background: '#ffffff',
                  border: '1px solid #e0e0e0',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1.5,
                  mb: 2,
                  cursor: 'pointer'
                }}
                onClick={() => handleOpenDetails(order)}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center' }}>
                    <ReceiptIcon sx={{ mr: 1, color: '#5A6872' }} />
                    <Box>
                      <Typography fontWeight="500" color="#333">
                        Service ID: {order.id.slice(0, 8)}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ ml: 0.5, textAlign: 'left' }}>
                        Customer: {order.customerName || order.customerId || 'Unknown Customer'}
                      </Typography>
                    </Box>
                  </Box>
                  <Chip
                    label={order.status}
                    color={
                      order.status === 'Completed'
                        ? 'success'
                        : order.status === 'In Progress'
                          ? 'info'
                          : 'error'
                    }
                    sx={{ fontWeight: 600, fontSize: '0.75rem' }}
                  />
                </Box>

                <Divider />

                <Grid container spacing={1} flex={"space-between"} justifyContent="space-between">
                  <Grid item xs={12} sm={6}>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <CalendarTodayIcon fontSize="small" sx={{ mr: 1, color: '#5A6872' }} />
                      <Typography variant="body2" color="text.secondary">
                        {order.createdAt?.toDate?.().toLocaleString([], {
                          dateStyle: 'medium',
                          timeStyle: 'short'
                        }) || 'Unknown date'}
                      </Typography>
                    </Box>
                  </Grid>

                  <Grid item xs={12}>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <InventoryIcon fontSize="small" sx={{ mr: 1, color: '#5A6872' }} />
                      <Typography variant="body2">
                        Items: {order.attachments?.length || "N/A"}
                      </Typography>
                    </Box>
                  </Grid>

                </Grid>
              </Paper>
            ))}
          <Dialog open={!!previewImage} onClose={() => setPreviewImage(null)} maxWidth="md">
            <DialogContent sx={{ p: 0 }}>
              <img
                src={previewImage}
                alt="Preview"
                style={{
                  maxHeight: '90vh',
                  width: 'auto',
                  display: 'block',
                  margin: '0 auto',
                  borderRadius: '8px'
                }}
              />
            </DialogContent>
          </Dialog>

        </Box>
      </Box>
      {
        selectedOrder && (
          <OrderDetails
            selectedOrder={selectedOrder}
            setSelectedOrder={setSelectedOrder}
            handleCloseDetails={handleCloseDetails}
            handleStatusChange={handleStatusChange}
            db={db}
            customerData={customerData}
          />
        )
      }
    </>
  )
}