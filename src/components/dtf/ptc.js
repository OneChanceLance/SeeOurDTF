import React from 'react';
import { Button } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { auth } from '../../firebase'; 

export default function ProceedToCheckout({ images, previewImages, totalCanvasArea, totalCost, totalImages, pictures }) {
  const navigate = useNavigate();
  const params = new URLSearchParams(window.location.search);
  const sessionId = params.get('sessionId');

  const handleCheckout = () => {
    if (!auth.currentUser) {
      const returnUrl = window.location.href;
      navigate(`/login?returnUrl=${encodeURIComponent(returnUrl)}`);
      return;
    }
    console.log("Total cost:", totalCost);
    console.log("images:", images);
    console.log("previewImages:", previewImages);
    console.log("totalCanvasArea:", totalCanvasArea);
    console.log("pictures:", pictures);

  
    const totalSquareInches = typeof totalCanvasArea === 'number' ? totalCanvasArea : 0;
    const costPerInch = 0.04;


    const payload = {
      totalImages,
      totalSquareInches,
      costPerInch,
      totalCost,
      canvasImages: previewImages,
      pictures,
    };
    console.log("Navigating to checkout with payload:", payload);
    const checkoutPath = sessionId ? `/checkout?sessionId=${encodeURIComponent(sessionId)}` : '/checkout';
    navigate(checkoutPath, { state: payload });
  };

  return (
    <Button
      variant="contained"
      color="secondary"
      onClick={handleCheckout}
      style={{
        border: '2.5px solid #A7C667',
        color: '#A7C667',
        backgroundColor: 'transparent',
        padding: '0.3rem 2.2rem',
        borderRadius: '10px',
        fontSize: '1.1rem',
        fontWeight: 500,
        marginTop: '3rem',
        cursor: 'pointer',
        fontFamily: 'Anek Latin',
        transition: 'all 0.2s ease-in-out',
      }}
    >
      Proceed To Checkout
    </Button>
  );
}