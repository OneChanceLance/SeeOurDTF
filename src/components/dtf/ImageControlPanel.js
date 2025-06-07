import React, { useState, useEffect, useRef } from 'react';
import { Box, Card, CardContent, Typography, TextField, Button, Divider, List, ListItem, ListItemText, ListItemAvatar, Avatar, Checkbox, FormControlLabel } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import IconButton from '@mui/material/IconButton';
import UploadButton from './UploadButton';
import ImageConfig from './ImageConfig';
import ArrangeButton from './ArrangeButton';



export default function ImageControlPanel({ images, setImages, onArrangeClick }) {


  const CANVAS_WIDTH = 22; // in inches
  const CANVAS_HEIGHT = 48; // assumed value, adjust as needed

  const updateImage = (index, key, value) => {


  const newImages = [...images];
  const orig = images[index];
  const originalImg = orig.image; // loaded Image() object

  if (key === 'scale') {
    // scale branch stays the same
    const scale = value;
    newImages[index] = {
      ...orig,
      scale,
      widthIn: (originalImg?.width || 100) * scale / 100,
      heightIn: (originalImg?.height || 100) * scale / 100,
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
        widthIn: newW,
        heightIn: newW * ratio,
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
        heightIn: newH,
        widthIn: newH * ratio,
      };
    }

  } else if (key === 'name') {
    newImages[index] = { ...orig, name: value };

  } else {
    // everything else (quantity, lockAspectRatio toggle, etc.)
    newImages[index] = { ...orig, [key]: value };
  }

  if (JSON.stringify(newImages[index]) !== JSON.stringify(images[index])) {
    setImages(newImages);
  }
};
  const arrangerRef = useRef();
  return (
    
    <Box sx={{ display: 'flex' }}>
      {/* Sidebar */}
      <Box sx={{ width: 240, p: 2, borderRight: '1px solid #ddd'}}>
          <div style={{ flex: 1, justifyContent: 'center', alignItems: 'center'  }}>
            <h1 style={{fontFamily: 'Anek Latin'}}>FILE MANAGER</h1>
            </div>
        <UploadButton onUpload={(newImages) => {
                setImages(prev => [...prev, ...newImages]);
                }}/>

        <List>
          {images.map((img, i) => (
            <ListItem key={i} sx={{ mb: 1 }}>
              <ListItemAvatar>
                <Avatar variant="square" src={img.src} sx={{ width: 40, height: 40 }} />
              </ListItemAvatar>
              <ListItemText primary={`Image ${i + 1}`} />
              <IconButton edge="end" onClick={() => {
                const updated = [...images];
                updated.splice(i, 1);
                setImages(updated);
              }}>
                <DeleteIcon />
              </IconButton>
            </ListItem>
          ))}
        </List>
      </Box>

      {/* Controls */}
      <Box sx={{ flexGrow: 1, p: 2 }}>
        {images.map((img, i) => (
          <ImageConfig
            key={i}
            img={img}
            index={i}
            CANVAS_WIDTH={CANVAS_WIDTH}
            CANVAS_HEIGHT={CANVAS_HEIGHT}
            updateImage={updateImage}
          />
        ))}
        <ArrangeButton onClick={onArrangeClick} />
      </Box>
              
    </Box>
  );
}