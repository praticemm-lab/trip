import React, { useEffect, useState } from 'react';

export const PlaneRouteLoader: React.FC<{ ready: boolean }> = ({ ready }) => {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => setVisible(false), 380);
    return () => window.clearTimeout(t);
  }, [ready]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 95,
        background: 'linear-gradient(180deg, #2B2D6E 0%, #5B3E7A 55%, #FF9E7D 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '1rem',
        opacity: ready ? 0 : 1,
        transition: 'opacity 360ms ease-out',
        pointerEvents: ready ? 'none' : 'auto',
      }}
    >
      <svg width="88" height="88" viewBox="0 0 88 88" fill="none">
        <circle
          cx="44"
          cy="44"
          r="34"
          stroke="rgba(255, 209, 161, 0.28)"
          strokeWidth="2.5"
        />
        <circle
          cx="44"
          cy="44"
          r="34"
          stroke="#FFD1A1"
          strokeWidth="2.5"
          strokeDasharray="214"
          strokeDashoffset="65"
          strokeLinecap="round"
        >
          <animateTransform
            attributeName="transform"
            type="rotate"
            from="0 44 44"
            to="360 44 44"
            dur="1.4s"
            repeatCount="indefinite"
          />
        </circle>
        <path
          d="M44 26L48 41L60 45L48 49L44 62L40 49L28 45L40 41L44 26Z"
          fill="#FAF9F6"
        >
          <animateTransform
            attributeName="transform"
            type="rotate"
            from="0 44 44"
            to="360 44 44"
            dur="2.8s"
            repeatCount="indefinite"
          />
        </path>
      </svg>
      <span
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: '0.75rem',
          letterSpacing: '0.16em',
          textTransform: 'uppercase',
          color: '#FFD1A1',
        }}
      >
        Preparing Journey
      </span>
    </div>
  );
};
