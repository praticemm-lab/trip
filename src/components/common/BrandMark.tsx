import React from 'react';

interface BrandMarkProps {
  size?: number;
  showSubtitle?: boolean;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ size = 28, showSubtitle = false }) => {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.625rem' }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <rect width="32" height="32" rx="7" fill="#143E3D" />
        <path
          d="M8.5 22.5L13.5 9.5L18.5 18L23 11.5"
          stroke="#FAF9F6"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="23" cy="11.5" r="2.3" fill="#C68B3C" />
      </svg>
      <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.05 }}>
        <span
          className="font-heading"
          style={{
            fontSize: '1.25rem',
            fontWeight: 500,
            letterSpacing: '-0.02em',
            color: 'var(--color-text-primary)',
          }}
        >
          RAAHI
        </span>
        {showSubtitle && (
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.625rem',
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: 'var(--color-text-secondary)',
            }}
          >
            Smart Travel Planner
          </span>
        )}
      </span>
    </span>
  );
};
