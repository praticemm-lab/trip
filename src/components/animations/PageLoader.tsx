import React, { useEffect, useState } from 'react';
import { BrandMark } from '@/components/common/BrandMark';

export const PageLoader: React.FC<{ durationMs?: number }> = ({ durationMs = 550 }) => {
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const t1 = window.setTimeout(() => setFading(true), durationMs);
    const t2 = window.setTimeout(() => setVisible(false), durationMs + 320);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [visible, durationMs]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        backgroundColor: 'var(--color-bg)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '1rem',
        opacity: fading ? 0 : 1,
        transition: 'opacity 320ms cubic-bezier(0.22, 1, 0.36, 1)',
        pointerEvents: fading ? 'none' : 'auto',
      }}
    >
      <BrandMark size={36} showSubtitle />
      <div
        style={{
          width: '140px',
          height: '2px',
          backgroundColor: 'var(--color-border)',
          borderRadius: '9999px',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: fading ? '100%' : '65%',
            height: '100%',
            backgroundColor: 'var(--color-accent)',
            transition: `width ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`,
          }}
        />
      </div>
    </div>
  );
};
