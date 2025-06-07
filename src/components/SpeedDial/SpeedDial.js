import React, { useState } from 'react';
import SpeedDial from '@mui/material/SpeedDial';
import SpeedDialAction from '@mui/material/SpeedDialAction';
import './SpeedDial.css';

const actions = [
  {
    icon: <div className="icon shirt-icon" />,
    name: 'Shirts',
    sx: { top: '-120px', left: '15px' },
  },
  {
    icon: <div className="icon pants-icon" />,
    name: 'Pants',
    sx: { top: '-20px', left: '145px' },
  },
  {
    icon: <div className="icon hats-icon" />,
    name: 'Hats',
    sx: { top: '-20px', left: '-110px' },
  },
  {
    icon: <div className="icon jackets-icon" />,
    name: 'Jackets',
    sx: { top: '140px', left: '90px' },
  },
  {
    icon: <div className="icon baby-icon" />,
    name: 'Babies',
    sx: { top: '140px', left: '-60px' },
  },
];

const ShareButtons = () => {
  const [open, setOpen] = useState(false);

  return (
    <div
      style={{ position: 'relative', width: '100%', height: '400px' }}
      onMouseLeave={() => {}}
    >
      <SpeedDial
        ariaLabel="Share Buttons"
        sx={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -7%)',
          '.MuiSpeedDial-fab': {
            width: 'unset',
            height: 'unset',
          },
        }}
        icon={<div className="icon add-icon">CREATE</div>}
        direction="down"
        open={open}
        onClick={() => setOpen(!open)}
        onClose={() => {}}
      >
        {actions.map((action) => (
          <SpeedDialAction
            key={action.name}
            icon={action.icon}
            tooltipTitle={action.name}
            FabProps={{
              sx: {
                position: 'absolute',
                ...action.sx,
                width: 'unset',
                height: 'unset',
              },
            }}
          />
        ))}
      </SpeedDial>
    </div>
  );
};

export default ShareButtons;