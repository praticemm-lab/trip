import React from 'react';

export const CartographyBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
        background:
          'radial-gradient(circle at 85% 15%, rgba(232, 240, 239, 0.7) 0%, transparent 45%), radial-gradient(circle at 12% 80%, rgba(250, 243, 228, 0.75) 0%, transparent 45%), #FAF9F6',
      }}
    >
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        style={{ opacity: 0.42 }}
      >
        <defs>
          <pattern id="raahi-grid" width="72" height="72" patternUnits="userSpaceOnUse">
            <path d="M 72 0 L 0 0 0 72" fill="none" stroke="#E7E5E0" strokeWidth="0.8" />
          </pattern>
        </defs>
        <rect width="1440" height="900" fill="url(#raahi-grid)" />
        <path
          d="M-40 620 Q 320 510 680 610 T 1480 540"
          fill="none"
          stroke="#D5D2CA"
          strokeWidth="1.2"
          strokeDasharray="6 6"
        />
        <path
          d="M-40 280 Q 420 190 860 290 T 1480 220"
          fill="none"
          stroke="#C68B3C"
          strokeOpacity="0.28"
          strokeWidth="1.2"
          strokeDasharray="4 6"
        />
        <circle cx="1180" cy="210" r="190" fill="none" stroke="#1F5C5B" strokeOpacity="0.12" strokeWidth="1" />
        <circle cx="1180" cy="210" r="120" fill="none" stroke="#1F5C5B" strokeOpacity="0.1" strokeWidth="1" />
      </svg>
    </div>
  );
};
