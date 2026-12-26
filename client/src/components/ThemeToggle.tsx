/**
 * components/ThemeToggle.tsx
 *
 * Switches between the dark and the light theme.
 */
import { useTheme } from '../lib/ThemeContext';

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const isDark = theme === 'night';

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? 'Switch to the light theme' : 'Switch to the dark theme'}
      className="
        flex items-center gap-1.5
        font-mono text-xs
        text-mute hover:text-accent
        border border-line
        rounded px-2.5 min-h-8
        transition-colors duration-200
        cursor-pointer
        select-none
      "
    >
      <span aria-hidden="true">{isDark ? '🌙' : '☀️'}</span>
      <span>{isDark ? 'Dark' : 'Light'}</span>
    </button>
  );
}
