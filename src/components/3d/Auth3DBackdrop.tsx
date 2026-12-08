import React, { Suspense, lazy } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';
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
  cardKey = 'auth-card',
}) => {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', padding: '1.5rem 2rem', position: 'relative', overflow: 'hidden' }}>
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          pointerEvents: 'none',
        }}
      >
        <Suspense fallback={<div style={{ width: '100%', height: '100%', background: '#112424' }} />}>
          <OneDayWorld mode="night" />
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
        <Link to="/" style={{ textDecoration: 'none', filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.3))' }}>
          <BrandMark size={28} />
        </Link>
        <Link
          to={backTo}
          className="btn btn-secondary btn-sm"
          style={{ borderRadius: '9999px', backgroundColor: 'rgba(255,255,255,0.9)' }}
        >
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
        <motion.div
          key={cardKey}
          initial={{ opacity: 0, rotateY: -8, y: 14 }}
          animate={{ opacity: 1, rotateY: 0, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          style={{ width: '100%', maxWidth, perspective: 1000 }}
        >
          <TiltCard
            maxTilt={2.5}
            className="card"
            style={{
              width: '100%',
              padding: '2rem',
              borderRadius: '24px',
              backgroundColor: 'rgba(255, 255, 255, 0.9)',
              backdropFilter: 'blur(14px)',
              border: '1px solid rgba(255, 255, 255, 0.6)',
              boxShadow: '0 20px 48px rgba(17, 36, 36, 0.35)',
            }}
          >
            {children}
          </TiltCard>
        </motion.div>
      </main>
    </div>
  );
};
