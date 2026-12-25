/**
 * hooks/useLapProgress.ts
 *
 * Turns scrolling into a lap of the circuit. Section i sits at i / count of the
 * lap, and the bottom of the page completes it. Values are eased frame by frame
 * so the car glides, except when the visitor prefers reduced motion.
 */
import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../lib/motion';

function lapTarget(sectionIds: string[]): number {
  const root = document.documentElement;
  const maxScroll = root.scrollHeight - root.clientHeight;
  if (maxScroll <= 0) return 0;

  const stops = sectionIds.map((id) => {
    const el = document.getElementById(id);
    const top = el ? el.getBoundingClientRect().top + window.scrollY : 0;
    return Math.min(top, maxScroll);
  });
  stops[0] = 0;
  stops.push(maxScroll);

  const y = Math.max(0, Math.min(window.scrollY, maxScroll));
  if (y >= maxScroll - 1) return 1;
  let i = 0;
  while (i < sectionIds.length - 1 && y >= stops[i + 1]) i++;
  const span = stops[i + 1] - stops[i];
  return (i + (span > 0 ? (y - stops[i]) / span : 0)) / sectionIds.length;
}

export function useLapProgress(sectionIds: string[], onChange: (lapFrac: number) => void): void {
  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; });

  useEffect(() => {
    let current = lapTarget(sectionIds);
    let target = current;
    let raf = 0;

    function step() {
      current += (target - current) * 0.14;
      if (Math.abs(target - current) < 0.0005) current = target;
      onChangeRef.current(current);
      raf = current === target ? 0 : requestAnimationFrame(step);
    }

    function handleScroll() {
      target = lapTarget(sectionIds);
      if (prefersReducedMotion()) {
        current = target;
        onChangeRef.current(current);
      } else if (!raf) {
        raf = requestAnimationFrame(step);
      }
    }

    onChangeRef.current(current);
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, [sectionIds]);
}
