/**
 * components/ThemeToggle.tsx
 *
 * An accessible button that switches between "Night Race" (dark) and
 * "Day Race" (light) themes.
 *
 * Accessibility:
 *   - aria-pressed reflects the current state
 *   - Visible focus ring via global :focus-visible in global.css
 *   - Keyboard operable (button element, Enter / Space native)
 */
import { useTheme } from '../lib/ThemeContext';

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const isDark = theme === 'night';

  return (
    <button
      onClick={toggle}
      aria-pressed={isDark}
      aria-label={isDark ? 'Switch to Day Race theme' : 'Switch to Night Race theme'}
      className="
        flex items-center gap-1.5
        font-mono text-xs
        text-mute hover:text-accent
        border border-line
        rounded px-2.5 py-1
        transition-colors duration-200
        cursor-pointer
        select-none
      "
    >
      {/* Small icon: moon for dark, sun for light */}
      <span aria-hidden="true">{isDark ? '🌙' : '☀️'}</span>
      <span>{isDark ? 'Night Race' : 'Day Race'}</span>
    </button>
  );
}

