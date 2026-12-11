import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, Compass } from 'lucide-react';
import { BrandMark } from '@/components/common/BrandMark';

export const PublicFooter: React.FC = () => {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer
      style={{
        position: 'relative',
        zIndex: 2,
        backgroundColor: 'var(--color-bg-secondary)',
        borderTop: '1px solid var(--color-border)',
        padding: '3.5rem 0 2.25rem',
        marginTop: 'auto',
      }}
    >
      <div className="container">
        <div
          className="footer-grid"
          style={{
            paddingBottom: '2.25rem',
            borderBottom: '1px solid var(--color-border-strong)',
          }}
        >
          <div>
            <BrandMark size={28} showSubtitle />
            <p className="text-muted" style={{ marginTop: '0.875rem', maxWidth: '340px', marginBottom: '0.85rem' }}>
              Editorial day-wise trip planning for India — real road routing, OCR screenshot extraction, INR cost estimates, and Google Authenticator security.
            </p>
            <span className="badge badge-amber text-mono">
              <Compass size={12} /> India (IN) · IST · INR ₹
            </span>
          </div>

          <div>
            <h4 className="eyebrow" style={{ margin: '0 0 0.75rem' }}>Explore</h4>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.45rem' }}>
              <li><Link to="/" className="text-muted" style={{ textDecoration: 'none' }}>Home</Link></li>
              <li><Link to="/explore" className="text-muted" style={{ textDecoration: 'none' }}>Explore Destinations</Link></li>
              <li><Link to="/features" className="text-muted" style={{ textDecoration: 'none' }}>Platform Features</Link></li>
              <li><Link to="/about" className="text-muted" style={{ textDecoration: 'none' }}>About Us</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="eyebrow" style={{ margin: '0 0 0.75rem' }}>Support &amp; Legal</h4>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.45rem' }}>
              <li><Link to="/contact" className="text-muted" style={{ textDecoration: 'none' }}>Contact</Link></li>
              <li><Link to="/privacy" className="text-muted" style={{ textDecoration: 'none' }}>Privacy Policy</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="eyebrow" style={{ margin: '0 0 0.75rem' }}>Account</h4>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.45rem' }}>
              <li><Link to="/login" className="text-muted" style={{ textDecoration: 'none' }}>Login</Link></li>
              <li><Link to="/register" className="text-muted" style={{ textDecoration: 'none' }}>Sign up</Link></li>
              <li style={{ paddingTop: '0.35rem' }}>
                <button type="button" onClick={scrollToTop} className="btn btn-secondary btn-sm" style={{ borderRadius: '9999px' }}>
                  <ArrowUp size={14} /> Back to top
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
            paddingTop: '1.25rem',
            fontSize: '0.8125rem',
            color: 'var(--color-text-secondary)',
          }}
        >
          <span>© 2026 RAAHI – Smart Travel Planner.</span>
          <span className="text-mono" style={{ fontSize: '0.75rem' }}>BCS586 · APS College of Engineering, Bengaluru</span>
        </div>
      </div>
    </footer>
  );
};
