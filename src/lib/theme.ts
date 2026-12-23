/**
 * lib/theme.ts
 *
 * Theme type definitions and helpers used by ThemeContext and ThemeToggle.
 * Keeping them in /lib keeps the context file focused on React logic.
 */

export type Theme = 'night' | 'day';

export const STORAGE_KEY = 'pit-wall-theme';

/** Read the current theme from localStorage, with a fallback. */
export function readStoredTheme(): Theme | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'night' || stored === 'day') return stored;
    if (stored === 'dark') return 'night';
    if (stored === 'light') return 'day';
  } catch {
    // localStorage may be blocked (private browsing, security policies)
  }
  return null;
}

/** Persist the user's theme choice to localStorage. */
export function writeStoredTheme(theme: Theme): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // ignore write errors — the in-memory state still works
  }
}

/** Apply data-theme to <html>, which the CSS variables listen to. */
export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.style.colorScheme = theme === 'day' ? 'light' : 'dark';
}

