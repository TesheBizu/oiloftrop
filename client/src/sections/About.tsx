/**
 * sections/About.tsx
 *
 * Who Teshome is in a few sentences, beside a timeline drawn as a stretch of
 * track. The words live in lib/profile.ts.
 */
import { SectionShell } from '../components/SectionShell';
import { profile } from '../lib/profile';

export function About() {
  const { paragraphs, timeline } = profile.about;
  return (
    <SectionShell id="about" heading="About" index={2}>
      <div className="about">
        <div className="about-text">
          {paragraphs.map((text) => <p key={text}>{text}</p>)}
        </div>

        <ol className="timeline">
          {timeline.map(({ when, what, detail }) => (
            <li key={when}>
              <p className="timeline-when">{when}</p>
              <p className="timeline-what">{what}</p>
              <p className="timeline-detail">{detail}</p>
            </li>
          ))}
        </ol>
      </div>
    </SectionShell>
  );
}
