import React, { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { BrandMark } from '@/components/common/BrandMark';
import { MagneticButton } from '@/components/animations/MagneticButton';
import { ScrollProgressBar } from '@/components/animations/ScrollProgressBar';
import { useAuth } from '@/features/auth/AuthContext';

interface PublicNavbarProps {
  transparentAtTop?: boolean;
}

export const PublicNavbar: React.FC<PublicNavbarProps> = ({ transparentAtTop = false }) => {
  const { user } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isTransparent = transparentAtTop && !scrolled;
  const startPlanningTo = user ? '/trips/new' : '/register';

  const navItems = [
    { to: '/', label: 'Home' },
    { to: '/explore', label: 'Explore' },
    { to: '/features', label: 'Features' },
    { to: '/about', label: 'About Us' },
    { to: '/contact', label: 'Contact' },
  ];

  return (
    <>
      <ScrollProgressBar />
      <header
        className="site-header"
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          zIndex: 50,
          backgroundColor: isTransparent ? 'transparent' : 'rgba(250, 249, 246, 0.9)',
          backdropFilter: isTransparent ? 'none' : 'blur(12px)',
          borderBottom: isTransparent ? '1px solid transparent' : '1px solid var(--color-border)',
          boxShadow: scrolled ? 'var(--shadow-sm)' : 'none',
          transition: 'background-color 240ms ease, backdrop-filter 240ms ease, border-color 240ms ease, box-shadow 240ms ease',
        }}
      >
        <div
          className="container"
          style={{
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1.5rem',
          }}
        >
          <Link to="/" style={{ textDecoration: 'none' }}>
            <span style={{ filter: isTransparent ? 'drop-shadow(0 1px 4px rgba(0,0,0,0.28))' : 'none' }}>
              <BrandMark size={28} />
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="desktop-nav" style={{ display: 'flex', alignItems: 'center', gap: '1.75rem' }}>
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
                style={({ isActive }) =>
                  isTransparent
                    ? {
                        color: isActive ? '#E8F0EF' : 'rgba(255, 255, 255, 0.92)',
                        borderBottomColor: isActive ? '#E8F0EF' : 'transparent',
                      }
                    : undefined
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="desktop-nav" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <MagneticButton
              to={user ? '/dashboard' : '/login'}
              className="btn btn-secondary btn-sm"
              style={{ borderRadius: '9999px' }}
            >
              {user ? 'Dashboard' : 'Login'}
            </MagneticButton>
            <MagneticButton
              to={startPlanningTo}
              className="btn btn-primary btn-sm"
              style={{
                borderRadius: '9999px',
                background: 'linear-gradient(135deg, #1f5c5b 0%, #2b7b79 100%)',
              }}
            >
              Start Planning
            </MagneticButton>
          </div>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="btn btn-ghost btn-sm mobile-menu-btn"
            style={{ color: isTransparent ? '#FFFFFF' : 'var(--color-text-primary)' }}
            onClick={() => setMobileOpen((v) => !v)}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {mobileOpen && (
          <div
            className="card"
            style={{
              margin: '0.5rem 1rem',
              padding: '1rem',
              display: 'grid',
              gap: '0.75rem',
              boxShadow: 'var(--shadow-md)',
            }}
          >
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
              >
                {item.label}
              </NavLink>
            ))}
            <div style={{ display: 'flex', gap: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid var(--color-border)' }}>
              <Link
                to={user ? '/dashboard' : '/login'}
                className="btn btn-secondary btn-sm"
                style={{ flex: 1, borderRadius: '9999px' }}
                onClick={() => setMobileOpen(false)}
              >
                {user ? 'Dashboard' : 'Login'}
              </Link>
              <Link
                to={startPlanningTo}
                className="btn btn-primary btn-sm"
                style={{ flex: 1, borderRadius: '9999px' }}
                onClick={() => setMobileOpen(false)}
              >
                Start Planning
              </Link>
            </div>
          </div>
        )}
      </header>
    </>
  );
};
