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
    <section style={{ padding: '3.5rem 0', position: 'relative', zIndex: 2 }}>
      <div className="container">
        <div
          className="card"
          style={{
            padding: '2.25rem 2.5rem',
            backgroundColor: 'rgba(255, 255, 255, 0.92)',
            backdropFilter: 'blur(10px)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1.5rem',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          <div style={{ maxWidth: '580px' }}>
            <span className="eyebrow">{eyebrow}</span>
            <h2 className="h-2" style={{ margin: '0.35rem 0 0.5rem' }}>{title}</h2>
            <p className="text-muted" style={{ margin: 0 }}>{description}</p>
          </div>
          <MagneticButton to={to} className="btn btn-pill-glow">
            <span>{ctaLabel}</span>
            <ArrowRight size={17} />
          </MagneticButton>
        </div>
      </div>
    </section>
  );
};
