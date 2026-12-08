import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Plane } from 'lucide-react';

export const PlaneTransition: React.FC = () => {
  const { pathname } = useLocation();
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setActive(true);
    const t = window.setTimeout(() => setActive(false), 520);
    return () => window.clearTimeout(t);
  }, [pathname]);

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 85,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: '38%',
          left: 0,
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          color: '#FAF9F6',
          backgroundColor: 'rgba(31, 92, 91, 0.92)',
          padding: '0.5rem 0.9rem',
          borderRadius: '9999px',
          boxShadow: '0 8px 24px rgba(28, 28, 30, 0.25)',
          animation: 'planeCrossScreen 500ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
        }}
      >
        <Plane size={18} />
      </div>
    </div>
  );
};
