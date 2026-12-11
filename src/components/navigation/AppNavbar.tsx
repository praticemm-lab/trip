import React, { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Bell, Plus, ShieldCheck, Settings, User as UserIcon, LogOut, ChevronDown, Menu, X } from 'lucide-react';
import { BrandMark } from '@/components/common/BrandMark';
import { useAuth } from '@/features/auth/AuthContext';
import { tripService } from '@/services/tripService';
import { getInitials } from '@/utils/format';

interface AppNavbarProps {
  unreadCount?: number;
}

export const AppNavbar: React.FC<AppNavbarProps> = ({ unreadCount }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fetchedUnread, setFetchedUnread] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (unreadCount !== undefined || !user) return;
    let cancelled = false;
    tripService
      .listNotifications()
      .then((items) => {
        if (!cancelled) {
          setFetchedUnread(items.filter((n) => !n.is_read).length);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [unreadCount, user]);

  const effectiveUnread = unreadCount ?? fetchedUnread;

  const navItems = [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/trips', label: 'My Trips' },
    { to: '/nearby', label: 'Nearby Places' },
  ];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="site-header" style={{ height: '64px' }}>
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '2rem' }}>
          <Link to="/dashboard" style={{ textDecoration: 'none' }}>
            <BrandMark size={26} />
          </Link>

          <nav aria-label="Application navigation" className="desktop-nav" style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <Link to="/trips/new" className="btn btn-primary btn-sm desktop-nav">
            <Plus size={16} />
            <span>Create trip</span>
          </Link>

          <Link
            to="/notifications"
            aria-label={`Notifications (${effectiveUnread} unread)`}
            className="btn btn-secondary btn-sm"
            style={{ position: 'relative', padding: '0.5rem' }}
          >
            <Bell size={18} />
            {effectiveUnread > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: '-5px',
                  right: '-5px',
                  minWidth: '18px',
                  height: '18px',
                  padding: '0 4px',
                  borderRadius: '9999px',
                  backgroundColor: 'var(--color-accent)',
                  color: '#fff',
                  fontSize: '0.6875rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {effectiveUnread}
              </span>
            )}
          </Link>

          <div ref={menuRef} className="desktop-nav" style={{ position: 'relative' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              style={{ paddingLeft: '0.375rem', paddingRight: '0.625rem' }}
            >
              <span
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '9999px',
                  backgroundColor: 'var(--color-accent-tint)',
                  color: 'var(--color-accent)',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {getInitials(user?.full_name || 'Raahi')}
              </span>
              <span>{user?.full_name || 'Traveller'}</span>
              <ChevronDown size={14} />
            </button>

            {menuOpen && (
              <div
                className="card animate-enter"
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 'calc(100% + 0.5rem)',
                  width: '230px',
                  padding: '0.5rem',
                  boxShadow: 'var(--shadow-md)',
                  zIndex: 50,
                }}
              >
                <div
                  style={{
                    padding: '0.5rem 0.625rem',
                    borderBottom: '1px solid var(--color-border)',
                    marginBottom: '0.375rem',
                  }}
                >
                  <div style={{ fontSize: '0.8125rem', fontWeight: 500 }}>{user?.full_name}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>{user?.email}</div>
                  {user?.totp_enabled && (
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        marginTop: '0.375rem',
                        fontSize: '0.7rem',
                        color: 'var(--color-success)',
                      }}
                    >
                      <ShieldCheck size={12} /> 2FA Protected
                    </div>
                  )}
                </div>

                <Link
                  to="/profile"
                  className="btn btn-ghost btn-sm"
                  style={{ width: '100%', justifyContent: 'flex-start' }}
                  onClick={() => setMenuOpen(false)}
                >
                  <UserIcon size={15} /> Profile
                </Link>
                <Link
                  to="/settings"
                  className="btn btn-ghost btn-sm"
                  style={{ width: '100%', justifyContent: 'flex-start' }}
                  onClick={() => setMenuOpen(false)}
                >
                  <Settings size={15} /> Security & Settings
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ width: '100%', justifyContent: 'flex-start', color: 'var(--color-error)' }}
                  onClick={handleLogout}
                >
                  <LogOut size={15} /> Sign out
                </button>
              </div>
            )}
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
      </div>

      {mobileOpen && (
        <div
          className="card"
          style={{
            margin: '0.5rem 1rem',
            padding: '1rem',
            display: 'grid',
            gap: '0.65rem',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}
          <Link
            to="/profile"
            onClick={() => setMobileOpen(false)}
            className="nav-link"
          >
            Profile
          </Link>
          <Link
            to="/settings"
            onClick={() => setMobileOpen(false)}
            className="nav-link"
          >
            Security &amp; Settings
          </Link>
          <div style={{ display: 'flex', gap: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid var(--color-border)' }}>
            <Link
              to="/trips/new"
              className="btn btn-primary btn-sm"
              style={{ flex: 1 }}
              onClick={() => setMobileOpen(false)}
            >
              <Plus size={15} /> Create trip
            </Link>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ flex: 1, color: 'var(--color-error)' }}
              onClick={() => {
                setMobileOpen(false);
                handleLogout();
              }}
            >
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
