import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box
} from '@mui/material';
import { auth } from '../../firebase';
import { getStorage, ref, listAll, getDownloadURL } from 'firebase/storage';

export default function RecentUploadsDialog({ open, onClose, onSelect }) {
  const [recentImages, setRecentImages] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');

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
    if (open) loadRecentImages();
  }, [open]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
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
                sx={{
                  width: 100,
                  height: 100,
                  objectFit: 'cover',
                  cursor: 'pointer',
                  border: '1px solid #ccc'
                }}
                onClick={() => {
                  const img = new Image();
                  img.crossOrigin = "anonymous";
                  img.onload = () => {
                    const widthIn = +(img.width / 300).toFixed(2);
                    const heightIn = +(img.height / 300).toFixed(2);
                    onSelect({
                      src: entry.url,
                      name: entry.name,
                      fromRecent: true,
                      widthIn,
                      heightIn,
                      image: img
                    });
                    onClose();
                  };
                  img.src = entry.url;
                }}
              />
            ))}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}