/**
 * hooks/useScrollProgress.ts
 *
 * Returns a number from 0 (top) to 1 (bottom) representing how far
 * the user has scrolled down the page.
 *
 * Not used visually in Step 1, but exported and ready for later steps.
 */
import { useState, useEffect } from 'react';

export function useScrollProgress(): number {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    function handleScroll() {
      const { scrollTop, scrollHeight, clientHeight } = document.documentElement;
      const scrollable = scrollHeight - clientHeight;
      // Avoid division by zero on very short pages
      setProgress(scrollable > 0 ? scrollTop / scrollable : 0);
    }

    window.addEventListener('scroll', handleScroll, { passive: true });
    // Set initial value in case page is already scrolled on mount
    handleScroll();

    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return progress;
}

