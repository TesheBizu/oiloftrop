/**
 * components/SectionShell.tsx
 *
 * Reusable wrapper for every page section.
 *
 * Props:
 *   id       – the anchor id (matches the nav link href)
 *   heading  – the section title shown as a placeholder h2
 *   children – optional additional content; defaults to a placeholder line
 */
import type { ReactNode } from 'react';

interface SectionShellProps {
  id: string;
  heading: string;
  /** 1-based index used for the section label (e.g. "01 / home") */
  index?: number;
  children?: ReactNode;
}

export function SectionShell({ id, heading, index = 1, children }: SectionShellProps) {
  return (
    <section
      id={id}
      className="
        quiet-grid
        min-h-screen
        flex flex-col justify-center
        px-6 md:px-16 lg:px-28
        py-24
      "
    >
      <p className="font-mono text-xs text-mute mb-3 tracking-widest uppercase">
        {String(index).padStart(2, '0')} / {id}
      </p>

      <h2
        className="
          text-3xl md:text-5xl font-bold tracking-tight
          text-text mb-4
        "
      >
        {heading}
      </h2>

      {/* Default placeholder or slotted content */}
      {children ?? (
        <p className="text-mute max-w-xl leading-relaxed">
          Placeholder — this section will be built in a later step.
        </p>
      )}
    </section>
  );
}
