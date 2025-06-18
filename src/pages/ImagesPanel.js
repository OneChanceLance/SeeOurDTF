import React, { useState, useEffect, useRef } from 'react';
import {
  Typography,
  Box,
  Button,
  Paper,
  Chip,
  Divider,
  Grid,
  IconButton
} from '@mui/material';
import ReceiptIcon from '@mui/icons-material/Receipt';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import LocalAtmIcon from '@mui/icons-material/LocalAtm';
import InventoryIcon from '@mui/icons-material/Inventory';
import CloseIcon from '@mui/icons-material/Close';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import { getFirestore, collection, getDocs, getDoc, doc, updateDoc } from 'firebase/firestore';

export default function ImagesPanel() {
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [editingStatus, setEditingStatus] = useState(false);

  const [imageDimensions, setImageDimensions] = useState({});

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortOption, setSortOption] = useState('desc'); // 'desc' or 'asc'

  const [artOrders, setArtOrders] = useState([]);
  const db = getFirestore();

  useEffect(() => {
    const fetchOrders = async () => {
      const snapshot = await getDocs(collection(db, 'artOrders'));
      const orders = await Promise.all(snapshot.docs.map(async docSnap => {
        const data = docSnap.data();
        let customerName = 'Unknown Customer';
        if (data.customerid) {
          try {
            const userSnap = await getDoc(doc(db, 'users', data.customerid));
            if (userSnap.exists()) {
              const userData = userSnap.data();
              customerName = `${userData.firstName || ''} ${userData.lastName || ''}`.trim();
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

  const handleOpenDetails = (order) => {
    setSelectedOrder(order);
  };

  const handleCloseDetails = () => {
    setSelectedOrder(null);
  };

  return (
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
            <option value="In Progress">In Progress</option>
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
        {selectedOrder && (
          <Box
            sx={{
              position: 'fixed',
              top: 0,
              left: 0,
              width: '100vw',
              height: '100vh',
              backgroundColor: 'rgba(0, 0, 0, 0.75)',
              zIndex: 1301,
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Box
              sx={{
                backgroundColor: '#ffffff',
                padding: '2.5rem 3rem',
                borderRadius: '12px',
                boxShadow: '0px 6px 30px rgba(0,0,0,0.4)',
                maxWidth: '700px',
                width: '90%',
                textAlign: 'left',
                fontFamily: 'Anek Latin',
                color: '#333',
                position: 'relative',
                maxHeight: '80vh',
                overflowY: 'auto',
              }}
            >
              <IconButton
                onClick={handleCloseDetails}
                sx={{ position: 'absolute', top: 8, right: 8 }}
              >
                <CloseIcon />
              </IconButton>

              <Typography variant="h5" fontWeight={600} color="#5A6872" mb={2}>
                🧾 Order Summary
              </Typography>

              <Divider sx={{ mb: 2 }} />

              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 4, mb: 4 }}>
                {/* Left Column */}
                <Box>
                  <Typography variant="subtitle2" color="text.secondary" gutterBottom>Order ID</Typography>
                  <Typography fontWeight={600} fontSize="1.1rem">{selectedOrder.id}</Typography>
                  <Box sx={{ mt: 2 }}>
                    <Typography variant="subtitle2" color="text.secondary" gutterBottom>Created</Typography>
                    <Typography fontSize="0.95rem">
                      {selectedOrder.createdAt?.toDate?.().toLocaleString([], {
                        dateStyle: 'medium',
                        timeStyle: 'short'
                      }) || 'Unknown date'}
                    </Typography>
                  </Box>
                </Box>

                {/* Right Column */}
                <Box>
                  {editingStatus ? (
                    <Box sx={{ mt: 1 }}>
                      <select
                        value={selectedOrder.status}
                        onChange={async (e) => {
                          const newStatus = e.target.value;
                          try {
                            const orderRef = doc(db, 'artOrders', selectedOrder.id);
                            await updateDoc(orderRef, { status: newStatus });
                            setSelectedOrder(prev => ({ ...prev, status: newStatus }));
                            setArtOrders(prev =>
                              prev.map(order =>
                                order.id === selectedOrder.id ? { ...order, status: newStatus } : order
                              )
                            );
                          } catch (error) {
                            console.error('Error updating status:', error);
                          }
                          setEditingStatus(false);
                        }}
                        style={{
                          padding: '8px 12px',
                          borderRadius: '6px',
                          fontFamily: 'Anek Latin',
                          fontWeight: 'bold',
                          border: '1px solid #ccc'
                        }}
                      >
                        <option value="Pending">Pending</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </Box>
                  ) : (
                    <Chip
                      label={selectedOrder.status}
                      color={
                        selectedOrder.status === 'Completed'
                          ? 'success'
                          : selectedOrder.status === 'In Progress'
                            ? 'info'
                            : selectedOrder.status === 'Downloaded'
                              ? 'warning'
                              : 'error'
                      }
                      sx={{ fontWeight: 600, cursor: 'pointer' }}
                      onClick={() => setEditingStatus(true)}
                    />
                  )}
              
                </Box>
              </Box>

              {selectedOrder.invoice?.pdfUrl && (
                <Box sx={{ mt: 4 }}>
                  <Button
                    variant="contained"
                    fullWidth
                    sx={{ backgroundColor: '#3f51b5' }}
                    onClick={() => window.open(selectedOrder.invoice.pdfUrl, '_blank')}
                  >
                    📄 View Invoice
                  </Button>
                </Box>
              )}
              {selectedOrder.attachments?.length > 0 && (
                <Box sx={{ mt: 4 }}>
                  <Typography variant="subtitle1" fontWeight={600} gutterBottom>
                    Uploaded Images
                  </Typography>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {selectedOrder.attachments.map((img, index) => (
                      <Box key={index} sx={{ display: 'flex', alignItems: 'center', gap: 2, border: '1px solid #ddd', borderRadius: 2, p: 2 }}>
                        <img
                          src={img.url}
                          alt={`Uploaded ${index + 1}`}
                          style={{ maxHeight: '80px', borderRadius: '4px' }}
                        />
                        <Box sx={{ flex: 1 }}>
                          <Typography variant="body2" color="text.secondary">
                            {img.instructions || 'No instructions'}
                          </Typography>
                        </Box>
                        <Button
                          variant="outlined"
                          onClick={() => {
                            fetch(img.url)
                              .then(response => response.blob())
                              .then(blob => {
                                const url = window.URL.createObjectURL(blob);
                                const link = document.createElement('a');
                                link.href = url;
                                link.download = `${img.name}`;
                                link.style.display = 'none';
                                                        document.body.appendChild(link);
                                link.click();
                                document.body.removeChild(link);
                                window.URL.revokeObjectURL(img.url);
                              });
                          }}
                        >
                          Download
                        </Button>
                      </Box>
                    ))}
                  </Box>
                </Box>
              )}
            </Box>
          </Box>


        )}
      </Box>
    </Box>
  );
}