import React, { useRef, useState } from 'react';

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  maxTilt?: number;
  glowOnHover?: boolean;
}

export const TiltCard: React.FC<TiltCardProps> = ({
  children,
  className = 'card',
  style,
  maxTilt = 6,
  glowOnHover = true,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, hovered: false });

  const handleMouseMove = (e: React.MouseEvent) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: -py * maxTilt * 2,
      ry: px * maxTilt * 2,
      hovered: true,
    });
  };

  const handleMouseLeave = () => setTilt({ rx: 0, ry: 0, hovered: false });

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={className}
      style={{
        ...style,
        transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(${tilt.hovered ? '-4px' : '0px'})`,
        transition: tilt.hovered
          ? 'transform 140ms ease-out, box-shadow 220ms ease, border-color 220ms ease'
          : 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 260ms ease, border-color 260ms ease',
        boxShadow:
          tilt.hovered && glowOnHover
            ? '0 14px 32px rgba(31, 92, 91, 0.12), 0 0 0 1px rgba(31, 92, 91, 0.25)'
            : style?.boxShadow,
        willChange: 'transform',
      }}
    >
      {children}
    </div>
  );
};
