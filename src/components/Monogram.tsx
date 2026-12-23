/**
 * components/Monogram.tsx
 *
 * A simple SVG monogram showing the letter "T".
 * Uses currentColor so it inherits the parent's text color automatically.
 */

export function Monogram() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      aria-label="Site home"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Outer square border */}
      <rect
        x="1"
        y="1"
        width="26"
        height="26"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeOpacity="0.6"
      />
      {/* Letter T */}
      <text
        x="14"
        y="20"
        textAnchor="middle"
        fontFamily="'Space Grotesk', sans-serif"
        fontWeight="700"
        fontSize="17"
        fill="currentColor"
      >
        T
      </text>
    </svg>
  );
}

