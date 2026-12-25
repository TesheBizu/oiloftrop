/**
 * components/SkillTyres.tsx
 *
 * The 3D view of the skills: a category list beside the tyre stack drawn by
 * lib/tyreStack.ts. The list does everything the 3D picture does, so the view
 * also works with a keyboard or a screen reader.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { prefersReducedMotion } from '../lib/motion';
import { profile } from '../lib/profile';
import type { TyreStack } from '../lib/tyreStack';

const { skills } = profile;

export function SkillTyres({ onUnavailable }: { onUnavailable: () => void }) {
  const [selected, setSelected] = useState(0);
  const [isReady, setIsReady] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<TyreStack | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const { createTyreStack } = await import('../lib/tyreStack');
      if (cancelled || !hostRef.current) return;
      const stack = await createTyreStack(hostRef.current, {
        skills,
        selected: 0,
        reducedMotion: prefersReducedMotion(),
        onSelect: setSelected,
      });
      if (cancelled) {
        stack.dispose();
        return;
      }
      stackRef.current = stack;
      setIsReady(true);
    }
    load().catch(() => { if (!cancelled) onUnavailable(); });
    return () => {
      cancelled = true;
      stackRef.current?.dispose();
      stackRef.current = null;
    };
  }, [onUnavailable]);

  useEffect(() => { stackRef.current?.select(selected); }, [selected, isReady]);

  return (
    <div className="skill-tyres">
      <ul className="skill-tyres-list">
        {skills.map(({ area, tools, proof, colour }, i) => (
          <li key={area} style={{ '--compound': colour } as CSSProperties}>
            <button type="button" aria-expanded={i === selected} onClick={() => setSelected(i)}>
              <span className="compound" aria-hidden="true" />
              {area}
            </button>
            {i === selected && (
              <div className="skill-tyres-detail">
                <p>{tools.join(', ')}</p>
                <p className="skill-proof">{proof}</p>
              </div>
            )}
          </li>
        ))}
      </ul>

      <div className="skill-tyres-stage" aria-hidden="true">
        <div ref={hostRef} className="skill-tyres-canvas" data-cursor="open" data-cursor-label="Drag" />
        <p>{isReady ? 'Drag a tyre to spin it. Click one to pull it out.' : 'Loading the 3D view…'}</p>
      </div>
    </div>
  );
}
