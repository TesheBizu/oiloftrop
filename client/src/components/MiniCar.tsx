/**
 * components/MiniCar.tsx
 *
 * The intro's car reduced to the shapes that still read at about 25 px.
 * An SVG group in the same 560 x 220 box as intro/carArt.ts, nose to the right.
 */
import { BODY_OUTLINE } from '../intro/carArt';

export function MiniCar() {
  return (
    <>
      <g className="mini-car-dark">
        <rect x="52" y="6" width="84" height="48" rx="10" />
        <rect x="52" y="166" width="84" height="48" rx="10" />
        <rect x="406" y="8" width="80" height="42" rx="10" />
        <rect x="406" y="170" width="80" height="42" rx="10" />
        <rect x="6" y="36" width="44" height="148" rx="6" />
        <rect x="508" y="8" width="36" height="204" rx="8" />
        <path d="M95 50 V170 M446 46 V174" strokeWidth="14" />
      </g>
      <path className="mini-car-body" d={BODY_OUTLINE} />
      <ellipse cx="335" cy="110" rx="38" ry="21" fill="#0B0E12" />
      <circle cx="331" cy="110" r="13" fill="#F2EFE6" />
    </>
  );
}
