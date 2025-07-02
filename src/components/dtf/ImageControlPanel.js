import React, { useState, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { Box, Card, CardContent, Typography, TextField, Button, Divider, List, ListItem, ListItemText, ListItemAvatar, Avatar, Checkbox, FormControlLabel, Dialog, DialogTitle, DialogContent, DialogActions, Alert } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import IconButton from '@mui/material/IconButton';
import UploadButton from './UploadButton';
import { auth } from '../../firebase';
import { getStorage, ref, listAll, getDownloadURL } from "firebase/storage";
import ClockIcon from '@mui/icons-material/AccessTime';
import ImageConfig from './ImageConfig';
import ArrangeButton from './ArrangeButton';

// Round a number to the nearest hundredth
const roundHundredth = num => Math.round(num * 100) / 100;

export default function ImageControlPanel({ images, setImages, onArrangeClick }) {


  const CANVAS_WIDTH = 22; // in inches
  const CANVAS_HEIGHT = 72; // assumed value, adjust as needed

  // Local buffer until Arrange is pressed
  const [localImages, setLocalImages] = useState(images);
  useEffect(() => {
    setLocalImages(images);
  }, [images]);

  // Arrange trigger after images state update
  const [shouldArrange, setShouldArrange] = useState(false);
  useEffect(() => {
    if (shouldArrange) {
      onArrangeClick();
      setShouldArrange(false);
    }
  }, [shouldArrange, onArrangeClick]);

  const [showRecent, setShowRecent] = useState(false);
  const [recentImages, setRecentImages] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showError, setShowError] = useState(false);

  useEffect(() => {
    const loadRecentImages = async () => {
      const user = auth.currentUser;
      if (!user) return;
      const storage = getStorage();
      const listRef = ref(storage, `pictures/${user.uid}`);
      try {
        const result = await listAll(listRef);
        const entries = await Promise.all(result.items.map(async (item) => {
          const url = await getDownloadURL(item);
          return { url, name: item.name };
        }));
        setRecentImages(entries);
      } catch (err) {
        console.error("Error loading recent uploads:", err);
      }
    };
    loadRecentImages();
  }, []);

  const updateImage = (index, key, value) => {


    const newImages = [...localImages];
    const orig = localImages[index];
    const originalImg = orig.image; // loaded Image() object

    if (key === 'scale') {
      // scale branch stays the same
      const scale = value;
      newImages[index] = {
        ...orig,
        scale,
        widthIn: roundHundredth((originalImg?.width || 100) * scale / 100),
        heightIn: roundHundredth((originalImg?.height || 100) * scale / 100),
      };

    } else if (key === 'widthIn' && orig.lockAspectRatio) {
      if (value === '') {
        // user cleared the field: blank out both
        newImages[index] = { ...orig, widthIn: '', heightIn: '' };
      } else {
        // compute height from original image aspect ratio
        const newW = value; // already a number coming in
        const ratio = (originalImg.height || 1) / (originalImg.width || 1);
        newImages[index] = {
          ...orig,
          widthIn: roundHundredth(newW),
          heightIn: roundHundredth(newW * ratio),
        };
      }

    } else if (key === 'heightIn' && orig.lockAspectRatio) {
      if (value === '') {
        // user cleared the field: blank out both
        newImages[index] = { ...orig, widthIn: '', heightIn: '' };
      } else {
        // compute width from original image aspect ratio
        const newH = value;
        const ratio = (originalImg.width || 1) / (originalImg.height || 1);
        newImages[index] = {
          ...orig,
          heightIn: roundHundredth(newH),
          widthIn: roundHundredth(newH * ratio),
        };
      }

    } else if (key === 'name') {
      newImages[index] = { ...orig, name: value };

    } else {
      // everything else (quantity, lockAspectRatio toggle, etc.)
      newImages[index] = { ...orig, [key]: value };
    }

    const next = newImages[index];
    const current = localImages[index];
    const keys = new Set([...Object.keys(next), ...Object.keys(current)]);
    const hasChanged = Array.from(keys).some(key => next[key] !== current[key]);

    if (hasChanged) {
      setLocalImages(newImages);
    }
  };
  const arrangerRef = useRef();
  return (
    <>
      {showError && (
        <Box sx={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          backgroundColor: 'rgba(0,0,0,0.4)',
          zIndex: 3000,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center'
        }}>
          <Box sx={{
            position: 'relative',
            backgroundColor: '#fff3cd',
            color: '#856404',
            border: '2px solid #ffeeba',
            padding: '1rem 2rem',
            borderRadius: '8px',
            fontSize: '1.2rem',
            fontFamily: 'Anek Latin',
            fontWeight: 'bold',
            boxShadow: '0px 4px 12px rgba(0,0,0,0.2)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center'
          }}>
            ⚠️ Please fill out all fields before arranging.
            <Button
              onClick={() => setShowError(false)}
              variant="contained"
              sx={{
                mt: 2,
                backgroundColor: '#856404',
                color: '#fff3cd',
                '&:hover': {
                  backgroundColor: '#6c4d03'
                }
              }}
            >
              Close
            </Button>
          </Box>
        </Box>
      )}
      <Box sx={{ display: 'flex' }}>
        {/* Sidebar */}
        <Box sx={{ width: 240, p: 2, borderRight: '1px solid #ddd' }}>
          <div style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <h1 style={{ fontFamily: 'Anek Latin' }}>FILE MANAGER</h1>
          </div>
          <UploadButton onUpload={(newImages) => {
            setLocalImages(prev => [...prev, ...newImages]);
          }} />
          <Button variant="text" startIcon={<ClockIcon />} sx={{
            mb: 1,
            backgroundColor: '#94C940',
            color: 'white',
            borderRadius: '8px',
            px: 3,
            py: 0,
            fontWeight: '1000',
            fontFamily: 'Anek Latin',
            fontSize: '1.4rem',
            textTransform: 'uppercase',
            '&:hover': {
              backgroundColor: '#94C940',
            }
          }} onClick={() => setShowRecent(true)}>Recent</Button>

          <List>
            {localImages.map((img, i) => (
              <ListItem key={i} sx={{ mb: 1 }}>
                <ListItemAvatar>
                  <Avatar variant="square" src={img.src} sx={{ width: 40, height: 40 }} />
                </ListItemAvatar>
                <ListItemText primary={`Image ${i + 1}`} />
                <IconButton edge="end" onClick={() => {
                  const updated = [...localImages];
                  updated.splice(i, 1);
                  setLocalImages(updated);
                }}>
                  <DeleteIcon />
                </IconButton>
              </ListItem>
            ))}
          </List>
        </Box>

        {/* Controls */}
        <Box sx={{ flexGrow: 1, p: 2, overflowY: 'auto', maxHeight: 'calc(70vh - 32px)' }}>
          {localImages.map((img, i) => (
            <ImageConfig
              key={i}
              img={img}
              index={i}
              CANVAS_WIDTH={CANVAS_WIDTH}
              CANVAS_HEIGHT={CANVAS_HEIGHT}
              updateImage={updateImage}
            />
          ))}
          <ArrangeButton onClick={() => {
            const allValid = localImages.every(img =>
              img.name && img.widthIn && img.heightIn && img.quantity
            );
            if (!allValid) {
              setShowError(true);
              return;
            }
            setShowError(false);
            // Update images state, then trigger arrange in effect
            flushSync(() => {
              setImages(localImages);
            });
            setShouldArrange(true);
          }} />
        </Box>

        <Dialog open={showRecent} onClose={() => setShowRecent(false)} maxWidth="md" fullWidth>
          <DialogTitle>Select Recent Images</DialogTitle>
          <DialogContent>
            <TextField
              fullWidth
              placeholder="Search by name"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              sx={{ mb: 2 }}
            />
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
              {recentImages
                .filter(entry => entry.name.toLowerCase().includes(searchQuery.toLowerCase()))
                .map((entry, idx) => (
                  <Box key={idx} component="img" src={entry.url} alt={entry.name}
                    sx={{ width: 100, height: 100, objectFit: 'cover', cursor: 'pointer', border: '1px solid #ccc' }}
                    onClick={() => {
                      const img = new Image();
                      img.crossOrigin = "anonymous";
                      img.onload = () => {
                        const widthIn = +(img.width / 300).toFixed(2);
                        const heightIn = +(img.height / 300).toFixed(2);
                        setLocalImages(prev => [...prev, {
                          src: entry.url,
                          name: entry.name,
                          fromRecent: true,
                          widthIn,
                          heightIn,
                          image: img
                        }]);
                        setShowRecent(false);
                      };
                      img.src = entry.url;
                    }}
                  />
                ))}
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setShowRecent(false)}>Close</Button>
          </DialogActions>
        </Dialog>
      </Box>
    </>
  );
}