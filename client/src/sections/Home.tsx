/**
 * sections/Home.tsx
 *
 * First section: name, role, what Teshome does, two buttons and the stat cards.
 * Its parts rise in one after another once the intro hands over (.home-reveal).
 */
import type { CSSProperties } from 'react';
import { CheckeredGrid } from '../components/CheckeredGrid';
import { fileUrl, type SiteContent } from '../lib/content';

const order = (i: number) => ({ '--order': i }) as CSSProperties;

export function Home({ site }: { site: SiteContent }) {
  return (
    <section id="home" className="home quiet-grid">
      <CheckeredGrid />

      <div className="home-text">
        <h1 className="home-name home-reveal" style={order(0)}>{site.name}</h1>
        <p className="home-role home-reveal" style={order(1)}>{site.role}</p>
        <p className="home-description home-reveal" style={order(2)}>{site.homeDescription}</p>

        <div className="home-actions home-reveal" style={order(3)}>
          <a className="button button-primary" href="#projects">View projects</a>
          {site.resume && <a className="button" href={fileUrl(site.resume)} download>Download resume</a>}
        </div>

        <ul className="home-stats">
          {site.stats.map(({ value, label }, i) => (
            <li key={label} className="blueprint-panel home-reveal" style={order(4 + i)}>
              <strong>{value}</strong> {label}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
