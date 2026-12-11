import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { MotionConfig } from 'motion/react';
import { AppProviders } from '@/app/providers';
import { AppRouter } from '@/app/router';

gsap.registerPlugin(ScrollTrigger);

if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
  window.history.scrollRestoration = 'manual';
}

const ScrollResetHandler: React.FC = () => {
  const { pathname, search } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    document.querySelectorAll<HTMLElement>('[data-scroll-container]').forEach((el) => {
      el.scrollTop = 0;
    });

    const id = window.requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });
    return () => window.cancelAnimationFrame(id);
  }, [pathname, search]);

  return null;
};

const PageFadeWrapper: React.FC = () => {
  const { pathname } = useLocation();
  return (
    <MotionConfig reducedMotion="user">
      <div key={pathname} className="page-fade-enter">
        <AppRouter />
      </div>
    </MotionConfig>
  );
};

export const App: React.FC = () => {
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = React.useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  return (
    <AppProviders>
      {gmpQuotaExceeded && (
        <div
          role="status"
          style={{
            backgroundColor: '#FFFBEB',
            borderBottom: '1px solid #FDE68A',
            color: '#78350F',
            padding: '10px 16px',
            fontSize: '0.85rem',
            textAlign: 'center',
            position: 'sticky',
            top: 0,
            zIndex: 1000,
            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
          }}
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                textDecoration: 'underline',
                fontWeight: 600,
                color: '#451A03',
              }}
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <ScrollResetHandler />
      <PageFadeWrapper />
    </AppProviders>
  );
};

export default App;
