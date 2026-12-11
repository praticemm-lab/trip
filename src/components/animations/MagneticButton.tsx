import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';

interface MagneticButtonProps {
  children: React.ReactNode;
  to?: string;
  href?: string;
  onClick?: () => void;
  className?: string;
  style?: React.CSSProperties;
  type?: 'button' | 'submit';
  disabled?: boolean;
  strength?: number;
}

export const MagneticButton: React.FC<MagneticButtonProps> = ({
  children,
  to,
  href,
  onClick,
  className = 'btn btn-primary',
  style,
  type = 'button',
  disabled = false,
  strength = 0.22,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: React.MouseEvent) => {
    if (disabled) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
    setOffset({ x: dx, y: dy });
  };

  const handleMouseLeave = () => setOffset({ x: 0, y: 0 });

  const wrapperStyle: React.CSSProperties = {
    display: style?.width === '100%' ? 'block' : 'inline-block',
    width: style?.width,
    transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
    transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={wrapperStyle}
    >
      {to ? (
        <Link to={to} className={className} style={style}>
          {children}
        </Link>
      ) : href ? (
        <a href={href} className={className} style={style}>
          {children}
        </a>
      ) : (
        <button type={type} onClick={onClick} className={className} style={style} disabled={disabled}>
          {children}
        </button>
      )}
    </div>
  );
};
