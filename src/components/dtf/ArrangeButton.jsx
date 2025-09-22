import React from 'react';
import { Button } from '@mui/material';

export default function ArrangeButton({ onClick }) {
  return (
    <Button
      onClick={onClick}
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
      PROCEED TO CHECKOUT
    </Button>
  );
}
