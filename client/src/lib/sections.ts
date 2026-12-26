/**
 * lib/sections.ts
 *
 * The page sections in order. The header nav and the track map both read this.
 */
export const SECTIONS = [
  { id: 'home',       label: 'Home' },
  { id: 'about',      label: 'About' },
  { id: 'skills',     label: 'Skills' },
  { id: 'projects',   label: 'Projects' },
  { id: 'experience', label: 'Experience' },
  { id: 'contact',    label: 'Contact' },
] as const;

export const SECTION_IDS: string[] = SECTIONS.map((s) => s.id);
