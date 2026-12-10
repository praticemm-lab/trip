import React, { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { BrandMark } from '@/components/common/BrandMark';
import { MagneticButton } from '@/components/animations/MagneticButton';
import { ScrollProgressBar } from '@/components/animations/ScrollProgressBar';
import { useAuth } from '@/features/auth/AuthContext';

export const PublicNavbar: React.FC = () => {
  const { user } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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
          backgroundColor: scrolled ? 'rgba(250, 249, 246, 0.92)' : 'rgba(250, 249, 246, 0.72)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid var(--color-border)',
          boxShadow: scrolled ? 'var(--shadow-sm)' : 'none',
          transition: 'background-color 200ms ease, box-shadow 200ms ease',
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
            <BrandMark size={30} showSubtitle />
          </Link>

          <nav aria-label="Primary navigation" className="desktop-nav" style={{ display: 'flex', alignItems: 'center', gap: '1.85rem' }}>
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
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
              style={{ borderRadius: '9999px' }}
            >
              Start Planning
            </MagneticButton>
          </div>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="btn btn-ghost btn-sm mobile-menu-btn"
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
