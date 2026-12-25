/**
 * lib/motion.ts
 *
 * Whether the visitor asked their device for reduced motion.
 */
export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
