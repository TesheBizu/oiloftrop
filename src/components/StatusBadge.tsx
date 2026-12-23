/**
 * components/StatusBadge.tsx
 *
 * A small "open to work" label with a softly pulsing accent dot.
 * The pulse animation is CSS-based and respects prefers-reduced-motion
 * via the global rule in global.css that zeroes out animation durations.
 */

export function StatusBadge() {
  return (
    <span className="flex items-center gap-1.5 font-mono text-xs text-mute select-none">
      {/* Pulsing dot */}
      <span
        aria-hidden="true"
        className="
          relative flex h-2 w-2
        "
      >
        {/* Outer ring ping */}
        <span
          className="
            animate-ping
            absolute inline-flex h-full w-full rounded-full
            opacity-60
          "
          style={{ backgroundColor: 'var(--accent)' }}
        />
        {/* Solid inner dot */}
        <span
          className="relative inline-flex h-2 w-2 rounded-full"
          style={{ backgroundColor: 'var(--accent)' }}
        />
      </span>
      open to work
    </span>
  );
}

