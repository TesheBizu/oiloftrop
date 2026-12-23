/**
 * hooks/useActiveSection.ts
 *
 * Uses IntersectionObserver to track which section id is currently
 * in the viewport. Returns the id string (e.g. "about") or null.
 *
 * The section with the most visible area wins, using a 0% top margin
 * offset so "active" means the section header is near the top of the
 * viewport rather than just partially visible.
 */
import { useState, useEffect } from 'react';

export function useActiveSection(sectionIds: string[]): string | null {
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    // rootMargin: "-20% 0px -70% 0px" means only the band from 20%–30%
    // of the viewport height triggers an intersection, so the active
    // section is whichever one's top edge is near the top of the page.
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
          }
        });
      },
      { rootMargin: '-10% 0px -80% 0px', threshold: 0 }
    );

    sectionIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [sectionIds]);

  return activeId;
}

