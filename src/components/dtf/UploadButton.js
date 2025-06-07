import React from 'react';
import { Button } from '@mui/material';

const UploadArrowIcon = () => (
  <svg
    width="25"
    height="25"
    viewBox="0 0 64 64"
    fill="white"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path d="M26 48h12V28h14L32 6 12 28h14v20z" />
    <rect x="10" y="52" width="44" height="6" rx="3" ry="3" />
  </svg>
);

export default function UploadButton({ onUpload }) {
  return (
    <Button
      component="label"
      variant="contained"
      startIcon={<UploadArrowIcon />}
      sx={{
        mb:1,
        backgroundColor: '#A7C667',
        color: 'white',
        borderRadius: '8px',
        px: 3,
        py: 0,
        fontWeight: '1000',
        fontFamily: 'Anek Latin',
        fontSize: '1.4rem',
        textTransform: 'uppercase',
        '&:hover': {
          backgroundColor: '#A7C667',
        }
      }}
    >
      Upload
      <input
        type="file"
        hidden
        accept="image/*"
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files);
          const newImages = [];

          files.forEach(file => {
            const reader = new FileReader();
            reader.onload = () => {
              const img = new Image();
              img.onload = () => {
                const newImage = {
                  src: reader.result,
                  image: img,
                  quantity: 1,
                  widthIn: img.width / 100,
                  heightIn: img.height / 100,
                  scale: 1,
                  lockAspectRatio: true,
                };
                newImages.push(newImage);
                if (newImages.length === files.length) {
                  onUpload(newImages);
                }
              };
              img.src = reader.result;
            };
            reader.readAsDataURL(file);
          });
        }}
      />
    </Button>
  );
}