import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export const SunMoonProgress: React.FC = () => {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const update = () => {
      const top = window.scrollY || document.documentElement.scrollTop;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, Math.max(0, top / max)) : 0);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  const isNight = progress > 0.72;

  return (
    <div
      aria-label={`Day progression ${Math.round(progress * 100)}%`}
      style={{
        position: 'fixed',
        right: '1.25rem',
        top: '50%',
        transform: 'translateY(-50%)',
        zIndex: 45,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '0.5rem',
        padding: '0.625rem 0.45rem',
        borderRadius: '9999px',
        backgroundColor: 'rgba(15, 20, 42, 0.36)',
        backdropFilter: 'blur(10px)',
        border: '1px solid rgba(255, 255, 255, 0.2)',
      }}
    >
      <Sun size={14} style={{ color: '#FFD1A1' }} />
      <div
        style={{
          width: '4px',
          height: '110px',
          borderRadius: '9999px',
          backgroundColor: 'rgba(255, 255, 255, 0.2)',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: `${progress * 100}%`,
            background: 'linear-gradient(180deg, #FFD1A1 0%, #1FA97A 50%, #4DF0C8 100%)',
            borderRadius: '9999px',
          }}
        />
      </div>
      <div
        style={{
          width: '22px',
          height: '22px',
          borderRadius: '9999px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: isNight ? '#1B2A5E' : '#FF9E7D',
          color: '#FFFFFF',
          transition: 'background-color 300ms ease',
        }}
      >
        {isNight ? <Moon size={12} /> : <Sun size={12} />}
      </div>
    </div>
  );
};
