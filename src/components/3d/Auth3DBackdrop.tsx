import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, Compass, MapPin, ShieldCheck } from 'lucide-react';
import { BrandMark } from '@/components/common/BrandMark';
import { CartographyBackdrop } from '@/components/3d/CartographyBackdrop';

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
  maxWidth = '460px',
  cardKey = 'auth-card',
}) => {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', padding: '1.5rem 2rem', position: 'relative' }}>
      <CartographyBackdrop />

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
          <BrandMark size={28} showSubtitle />
        </Link>
        <Link to={backTo} className="btn btn-secondary btn-sm" style={{ borderRadius: '9999px' }}>
          <ArrowLeft size={16} /> {backLabel}
        </Link>
      </header>

      <main
        className="container"
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2.5rem 0',
          position: 'relative',
          zIndex: 2,
        }}
      >
        <div className="auth-split-grid" style={{ width: '100%', maxWidth: '1040px' }}>
          {/* Editorial India Cartography Panel */}
          <aside
            style={{
              background: 'var(--gradient-teal)',
              color: '#FAF9F6',
              borderRadius: '20px',
              padding: '2.25rem',
              boxShadow: 'var(--shadow-lg)',
              display: 'grid',
              gap: '1.5rem',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span className="badge badge-amber text-mono">
                <Compass size={12} /> India Travel Workspace
              </span>
              <span className="text-mono" style={{ fontSize: '0.75rem', color: 'rgba(250,249,246,0.78)' }}>
                20.59° N · 78.96° E
              </span>
            </div>

            <div>
              <h2 className="h-1" style={{ margin: '0 0 0.75rem', color: '#FFFFFF' }}>
                Every mile mapped, every day structured.
              </h2>
              <p style={{ margin: 0, color: 'rgba(250, 249, 246, 0.85)', lineHeight: 1.6 }}>
                Sign in or register on RAAHI to calculate real road distances, extract places from travel screenshots, and build editable day-wise itineraries.
              </p>
            </div>

            <div style={{ display: 'grid', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '0.875rem', color: '#FAF3E4' }}>
                <MapPin size={16} style={{ flexShrink: 0, color: '#C68B3C' }} />
                <span>Car, Bike, Bus, Public transport &amp; Walking route comparison</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '0.875rem', color: '#FAF3E4' }}>
                <ShieldCheck size={16} style={{ flexShrink: 0, color: '#C68B3C' }} />
                <span>Protected by bcrypt hashing, TOTP 2FA, and 20-minute inactivity lock</span>
              </div>
            </div>

            <svg viewBox="0 0 360 44" width="100%" height="44" aria-hidden="true" style={{ opacity: 0.72 }}>
              <motion.path
                d="M 8 30 Q 95 6 180 24 T 352 16"
                fill="none"
                stroke="#C68B3C"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeDasharray={420}
                initial={{ strokeDashoffset: 420 }}
                animate={{ strokeDashoffset: 0 }}
                transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
              />
              <circle cx="8" cy="30" r="4" fill="#FAF3E4" />
              <circle cx="180" cy="24" r="4" fill="#C68B3C" />
              <circle cx="352" cy="16" r="4" fill="#FAF3E4" />
            </svg>
          </aside>

          {/* Form Container */}
          <motion.div
            key={cardKey}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            style={{ width: '100%', maxWidth, margin: '0 auto' }}
          >
            <div
              className="card"
              style={{
                width: '100%',
                padding: '2rem',
                borderRadius: '18px',
                backgroundColor: '#FFFFFF',
                boxShadow: 'var(--shadow-lg)',
              }}
            >
              {children}
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
};
