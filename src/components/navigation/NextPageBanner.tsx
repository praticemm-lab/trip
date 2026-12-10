import React from 'react';
import { ArrowRight } from 'lucide-react';
import { MagneticButton } from '@/components/animations/MagneticButton';

interface NextPageBannerProps {
  eyebrow: string;
  title: string;
  description: string;
  to: string;
  ctaLabel: string;
}

export const NextPageBanner: React.FC<NextPageBannerProps> = ({
  eyebrow,
  title,
  description,
  to,
  ctaLabel,
}) => {
  return (
    <section style={{ padding: '3rem 0 4rem', position: 'relative', zIndex: 2 }}>
      <div className="container">
        <div
          style={{
            padding: '2.5rem',
            borderRadius: '18px',
            background: 'var(--gradient-teal)',
            color: '#FFFFFF',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1.5rem',
            boxShadow: 'var(--shadow-lg)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
          }}
        >
          <div style={{ maxWidth: '600px' }}>
            <span
              className="eyebrow"
              style={{ color: '#FAF3E4', display: 'inline-block', marginBottom: '0.35rem' }}
            >
              {eyebrow}
            </span>
            <h2 className="h-2" style={{ margin: '0 0 0.5rem', color: '#FFFFFF' }}>{title}</h2>
            <p style={{ margin: 0, color: 'rgba(250, 249, 246, 0.86)', fontSize: '0.95rem' }}>{description}</p>
          </div>
          <MagneticButton
            to={to}
            className="btn"
            style={{
              borderRadius: '9999px',
              backgroundColor: '#FAF3E4',
              color: '#143E3D',
              padding: '0.85rem 1.75rem',
              fontWeight: 600,
              boxShadow: '0 8px 20px rgba(20, 62, 61, 0.25)',
            }}
          >
            <span>{ctaLabel}</span>
            <ArrowRight size={17} />
          </MagneticButton>
        </div>
      </div>
    </section>
  );
};
