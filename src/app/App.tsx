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
  return (
    <AppProviders>
      <ScrollResetHandler />
      <PageFadeWrapper />
    </AppProviders>
  );
};

export default App;
