import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AppProviders } from '@/app/providers';
import { AppRouter } from '@/app/router';
import { PlaneTransition } from '@/components/animations/PlaneTransition';

gsap.registerPlugin(ScrollTrigger);

const ScrollResetHandler: React.FC = () => {
  const { pathname, search } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const id = window.requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });
    return () => window.cancelAnimationFrame(id);
  }, [pathname, search]);

  return null;
};

export const App: React.FC = () => {
  return (
    <AppProviders>
      <ScrollResetHandler />
      <PlaneTransition />
      <AppRouter />
    </AppProviders>
  );
};

export default App;
