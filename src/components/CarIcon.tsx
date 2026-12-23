/**
 * components/CarIcon.tsx
 *
 * Original top-down open-wheel race car SVG.
 * Artwork facing right (+X direction).
 */

import type React from 'react';

interface CarIconProps {
  className?: string;
  style?: React.CSSProperties;
}

export function CarIcon({ className, style }: CarIconProps) {
  return (
    <svg
      viewBox="0 0 120 48"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
      style={{
        width: '100%',
        height: 'auto',
        display: 'block',
        overflow: 'visible',
        ...style,
      }}
    >
      <path className="car-line" d="M28 18 L30 12 M28 30 L30 36 M86 21 L89 13 M86 27 L89 35" />
      <rect className="car-dark" x="3" y="8" width="9" height="32" rx="1.5" />
      <rect className="car-body" x="2" y="6" width="11" height="3" rx="1" />
      <rect className="car-body" x="2" y="39" width="11" height="3" rx="1" />
      <path className="car-line" d="M12 24 H16" />
      <rect className="car-tire" x="18" y="1" width="22" height="12" rx="3.5" />
      <rect className="car-tire" x="18" y="35" width="22" height="12" rx="3.5" />
      <rect className="car-rim" x="23" y="4" width="12" height="6" rx="2" />
      <rect className="car-rim" x="23" y="38" width="12" height="6" rx="2" />
      <rect className="car-tire" x="80" y="3" width="19" height="10" rx="3" />
      <rect className="car-tire" x="80" y="35" width="19" height="10" rx="3" />
      <rect className="car-rim" x="84" y="5.5" width="11" height="5" rx="1.8" />
      <rect className="car-rim" x="84" y="37.5" width="11" height="5" rx="1.8" />
      <rect className="car-dark" x="106" y="9" width="9" height="30" rx="1.5" />
      <rect className="car-body" x="105" y="7" width="11" height="3" rx="1" />
      <rect className="car-body" x="105" y="38" width="11" height="3" rx="1" />
      <path
        className="car-body"
        strokeLinejoin="round"
        d="M14 20.5 L38 18 L44 13 L62 13 L68 18 L90 21.5 L108 23 L108 25 L90 26.5 L68 30 L62 35 L44 35 L38 30 L14 27.5 Z"
      />
      <path className="car-stripe" d="M22 24 H64" />
      <ellipse className="car-dark" cx="48" cy="24" rx="4.5" ry="3" />
      <ellipse className="car-dark" cx="72" cy="24" rx="6" ry="3.4" />
      <ellipse className="car-halo" cx="72" cy="24" rx="7.4" ry="4.8" />
    </svg>
  );
}
