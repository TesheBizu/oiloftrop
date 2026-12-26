/**
 * sections/Skills.tsx
 *
 * Skills by category, shown as a grid of cards or as a 3D stack of tyres.
 * Two buttons switch between them. The words live in lib/profile.ts.
 */
import { useCallback, useState, type CSSProperties } from 'react';
import { SectionShell } from '../components/SectionShell';
import { SkillTyres } from './SkillTyres';
import { profile } from '../lib/profile';

type View = 'grid' | '3d';

const VIEWS: { id: View; label: string }[] = [
  { id: 'grid', label: 'Grid' },
  { id: '3d', label: '3D' },
];

export function Skills() {
  const [view, setView] = useState<View>('grid');
  const [no3d, setNo3d] = useState(false);

  const handleUnavailable = useCallback(() => {
    setNo3d(true);
    setView('grid');
  }, []);

  return (
    <SectionShell id="skills" heading="Skills" index={3}>
      <div className="skill-views" role="group" aria-label="Skills view">
        {VIEWS.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={view === id} disabled={id === '3d' && no3d} onClick={() => setView(id)}>
            {label}
          </button>
        ))}
        {no3d && <p role="status">The 3D view isn’t available in this browser.</p>}
      </div>

      {view === '3d' ? (
        <SkillTyres onUnavailable={handleUnavailable} />
      ) : (
        <ul className="skill-grid">
          {profile.skills.map(({ area, tools, proof, colour }) => (
            <li key={area} style={{ '--compound': colour } as CSSProperties}>
              <h3><span className="compound" aria-hidden="true" />{area}</h3>
              <ul className="skill-chips">
                {tools.map((tool) => <li key={tool}>{tool}</li>)}
              </ul>
              <p className="skill-proof">{proof}</p>
            </li>
          ))}
        </ul>
      )}
    </SectionShell>
  );
}
