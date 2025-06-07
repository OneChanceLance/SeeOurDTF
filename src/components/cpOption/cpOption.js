import React from 'react';
import './cpOption.css';

const CpOption = ({ onSelect }) => {
  return (
    <div className="cp-container">
      <div
        className="cp-option cp-dtf"
        data-info="Print on film, then heat press to fabric."
        onClick={() => onSelect('dtf')}
      >
        DIRECT TO FILM
      </div>
      <div
        className="cp-option cp-dtg"
        data-info="Print directly onto garment."
        onClick={() => onSelect('dtg')}
      >
        DIRECT TO GARMENT
      </div>
    </div>
  );
};

export default CpOption;
