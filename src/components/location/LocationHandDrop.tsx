import React from 'react';
import curtainHandImg from '../../assets/curtain-hand.png';

interface LocationHandDropProps {
  visible: boolean;
}

/**
 * Photorealistic gripping hand micro-interaction that holds the top edge
 * of the page and pulls it upward like a curtain into its natural position.
 */
export const LocationHandDrop: React.FC<LocationHandDropProps> = ({ visible }) => {
  if (!visible) return null;

  return (
    <div
      className="pointer-events-none select-none absolute -top-24 sm:-top-28 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 z-30 flex flex-col items-center"
      aria-hidden="true"
    >
      <div className="gowar-hand-drop drop-shadow-[0_14px_22px_rgba(28,25,23,0.32)]">
        <img
          src={curtainHandImg}
          alt=""
          draggable={false}
          className="w-16 sm:w-20 h-auto object-contain select-none"
        />
      </div>
    </div>
  );
};
