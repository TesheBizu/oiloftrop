/**
 * sections/Projects.tsx
 *
 * One card per project: a picture, a short description, and buttons to the
 * live demo and the source code. The content lives in lib/profile.ts.
 */
import { SectionShell } from '../components/SectionShell';
import { profile } from '../lib/profile';

export function Projects() {
  return (
    <SectionShell id="projects" heading="Projects" index={4}>
      <ul className="projects">
        {profile.projects.map(({ name, kind, text, image, demo, source }) => (
          <li key={name} className="project">
            <div className="project-picture">
              {image ? (
                <img src={`${import.meta.env.BASE_URL}${image}`} alt={`Screenshot of ${name}`} loading="lazy" />
              ) : (
                <p>Picture coming soon</p>
              )}
            </div>

            <div className="project-body">
              <h3>{name}</h3>
              <p className="project-kind">{kind}</p>
              <p className="project-text">{text}</p>

              <div className="project-buttons">
                {demo ? (
                  <a className="button button-primary" href={demo} target="_blank" rel="noreferrer" aria-label={`Live demo of ${name}`}>
                    Live demo
                  </a>
                ) : (
                  <button type="button" className="button" disabled title="Not online yet">Live demo</button>
                )}
                <a className="button" href={source} target="_blank" rel="noreferrer" aria-label={`Source of ${name} on GitHub`}>
                  Source
                </a>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}
