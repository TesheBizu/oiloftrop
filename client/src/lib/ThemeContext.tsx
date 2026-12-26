/**
 * lib/ThemeContext.tsx
 *
 * Provides the active theme and a toggle function to the whole app.
 * The initial theme is read from localStorage (set by the inline script
 * in index.html) so there is never a mismatch between the SSR-equivalent
 * attribute and React's state.
 */
import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { type Theme, readStoredTheme, writeStoredTheme, applyTheme } from './theme';

interface ThemeContextValue {
  theme: Theme;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/** Determine the initial theme: stored → night (ignores prefers-color-scheme). */
function getInitialTheme(): Theme {
  const stored = readStoredTheme();
  if (stored) return stored;
  return 'night';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Initialize from whatever the inline script already applied to <html>
  const [theme, setTheme] = useState<Theme>(getInitialTheme);

  useEffect(() => {
    // Keep the DOM attribute and localStorage in sync whenever theme changes
    applyTheme(theme);
    writeStoredTheme(theme);
  }, [theme]);

  function toggle() {
    setTheme((prev) => (prev === 'night' ? 'day' : 'night'));
  }

  return (
    <ThemeContext.Provider value={{ theme, toggle }}>
      {children}
    </ThemeContext.Provider>
  );
}

/** Consume the theme context. Throws if used outside ThemeProvider. */
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}

