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

export default function OrderHistory({ userOrders, selectedOrderId, onOrderOpen, onOrderClose }) {
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);

  const [imageDimensions, setImageDimensions] = useState({});

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortOption, setSortOption] = useState('desc'); // 'desc' or 'asc'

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
        const src = typeof img === 'string' ? img : img?.url || '';
        loadImageDimensions(src, i);
      });
    }
  }, [selectedOrder]);

  const handleOpenDetails = (order) => {
    setSelectedOrder(order);
    if (onOrderOpen) onOrderOpen(order.id);
  };

  const handleCloseDetails = () => {
    setSelectedOrder(null);
    if (onOrderClose) onOrderClose();
  };

  // Open the detail panel if a matching selectedOrderId is present in URL
  useEffect(() => {
    if (!selectedOrderId) return;
    const order = (userOrders || []).find((o) => String(o.id) === String(selectedOrderId));
    if (order) setSelectedOrder(order);
  }, [selectedOrderId, userOrders]);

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
          transform: selectedOrder ? 'translateX(-100%)' : 'translateX(0)',
          transition: 'transform 0.4s ease',
          px: 2,
          pt: 4,
          overflowY: 'auto',
          maxHeight: 'calc(80vh - 100px)'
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
        {[...userOrders]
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
                  <Typography fontWeight="500" color="#333">
                    Order ID: {order.id.slice(0, 8)}
                  </Typography>
                </Box>
                <Chip
                  label={order.status}
                  color={
                    order.status === 'Completed'
                      ? 'success'
                      : order.status === 'In Progress'
                      ? 'info'
                      : order.status === 'Downloaded'
                      ? 'warning'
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
                     Canvasses: {order.images?.length || "N/A"}
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Box sx={{ display: 'flex', alignItems: 'center' }}>
                    <LocalAtmIcon fontSize="small" sx={{ mr: 1, color: '#5A6872' }} />
                    <Typography variant="body2">
                      Total: <strong>${order.total || '0.00'}</strong>
                    </Typography>
                  </Box>
                </Grid>
              </Grid>
            </Paper>
          ))}
      </Box>

      {/* Detail Panel */}
      <Box
        sx={{
          flexShrink: 0,
          width: '-webkit-fill-available',
          maxWidth: 800,
          position: 'absolute',
          right: 0,
          top: 0,
          bottom: 0,
          background: '#fff',
          transform: selectedOrder ? 'translateX(0)' : 'translateX(100%)',
          transition: 'transform 0.4s ease',
          px: 3,
          py: 4,
          overflowY: 'auto',
          boxShadow: selectedOrder ? '-4px 0 10px rgba(0,0,0,0.05)' : 'none'
        }}
      >
        {selectedOrder && (
          <>
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                mb: 2
              }}
            >
              <Typography variant="h5" fontWeight={600} color="#5A6872">
                🧾 Order Summary
              </Typography>
              <IconButton onClick={handleCloseDetails}>
                <CloseIcon />
              </IconButton>
            </Box>

            <Divider sx={{ mb: 2 }} />

            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 4, mb: 4 }}>
              {/* Left Column */}
              <Box>
                <Typography variant="subtitle2" color="text.secondary" textAlign="left" gutterBottom>Order ID</Typography>
                <Typography fontWeight={600} fontSize="1.1rem">{selectedOrder.id}</Typography>
                <Box sx={{ mt: 2 }}>
                  <Typography variant="subtitle2" color="text.secondary" textAlign="left" gutterBottom>Created</Typography>
                  <Typography fontSize="0.95rem" textAlign="left">
                    {selectedOrder.createdAt?.toDate?.().toLocaleString([], {
                      dateStyle: 'medium',
                      timeStyle: 'short'
                    }) || 'Unknown date'}
                  </Typography>
                </Box>
              </Box>

              {/* Right Column */}
              <Box>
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
                  sx={{ fontWeight: 600 }}
                />
                <Box sx={{ mt: 4}}>
                  <Typography variant="subtitle2" color="text.secondary" gutterBottom>Total Amount</Typography>
                  <Typography fontSize="1.1rem" fontWeight={600} color="#2e7d32">
                    ${selectedOrder.total || '0.00'}
                  </Typography>
                </Box>
              </Box>
            </Box>

            <Divider sx={{ my: 2 }} />

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {selectedOrder.images?.map((img, i) => {
                return (
                <Paper
                  key={i}
                  elevation={1}
                  sx={{
                    p: 2,
                    background: '#f9f9f9',
                    borderRadius: 2,
                    borderLeft: '5px solid #94C940',
                    cursor: 'pointer'
                  }}
                  onClick={() => setPreviewImage(img)}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <img
                      src={img}
                      alt={img.name || `Image ${i + 1}`}
                      style={{
                        width: 60,
                        height: 60,
                        objectFit: 'cover',
                        borderRadius: 4,
                        border: '1px solid #ccc'
                      }}
                    />
                    <Box>
                      <Typography fontWeight={600}>
                        {img.name || `Image ${i + 1}`}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Size: 
                        {imageDimensions[i]
                          ? `${(imageDimensions[i].width / 300).toFixed(2)}" × ${(imageDimensions[i].height / 300).toFixed(2)}"`
                          : '...'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Quantity: {img.quantity || 1}
                      </Typography>
                    </Box>
                  </Box>
                </Paper>
                )
              })}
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
          </>
        )}
      </Box>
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
  );
}
