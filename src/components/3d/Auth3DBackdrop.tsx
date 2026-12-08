import React, { Suspense, lazy } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { BrandMark } from '@/components/common/BrandMark';
import { TiltCard } from '@/components/animations/TiltCard';

const OneDayWorld = lazy(() => import('@/components/3d/OneDayWorld'));

interface Auth3DBackdropProps {
  children: React.ReactNode;
  backTo?: string;
  backLabel?: string;
  maxWidth?: string;
  cardKey?: string;
}

export const Auth3DBackdrop: React.FC<Auth3DBackdropProps> = ({
  children,
  backTo = '/',
  backLabel = 'Back to Home',
  maxWidth = '420px',
}) => {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', padding: '1.5rem 2rem', position: 'relative' }}>
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          pointerEvents: 'none',
          opacity: 0.65,
        }}
      >
        <Suspense fallback={<div style={{ width: '100%', height: '100%', background: '#FAF9F6' }} />}>
          <OneDayWorld />
        </Suspense>
      </div>

      <header
        className="container"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: 0,
          position: 'relative',
          zIndex: 2,
        }}
      >
        <Link to="/" style={{ textDecoration: 'none' }}>
          <BrandMark size={28} />
        </Link>
        <Link to={backTo} className="btn btn-secondary btn-sm" style={{ borderRadius: '9999px' }}>
          <ArrowLeft size={16} /> {backLabel}
        </Link>
      </header>

      <main
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2rem 0',
          position: 'relative',
          zIndex: 2,
        }}
      >
        <div style={{ width: '100%', maxWidth }}>
          <TiltCard
            maxTilt={2.5}
            className="card"
            style={{
              width: '100%',
              padding: '2rem',
              borderRadius: '24px',
              backgroundColor: 'rgba(255, 255, 255, 0.92)',
              backdropFilter: 'blur(10px)',
              boxShadow: 'var(--shadow-lg)',
            }}
          >
            {children}
          </TiltCard>
        </div>
      </main>
    </div>
  );
};
