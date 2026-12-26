/**
 * sections/Home.tsx
 *
 * First section: who Teshome is, how to get in touch, and the key facts.
 * Its parts rise in one after another once the intro hands over (.home-reveal).
 */
import type { CSSProperties } from 'react';
import { ParkedCar } from '../components/ParkedCar';
import { StatusBadge } from '../components/StatusBadge';
import { profile } from '../lib/profile';

const order = (i: number) => ({ '--order': i }) as CSSProperties;

export function Home() {
  return (
    <section id="home" className="home quiet-grid">
      <ParkedCar />

      <div className="home-text">
        <h1 className="home-name home-reveal" style={order(0)}>{profile.name}</h1>
        <div className="home-role home-reveal" style={order(1)}>
          <p>{profile.role}</p>
          {/* On wider screens the header shows this */}
          <div className="sm:hidden"><StatusBadge /></div>
        </div>
        <p className="home-bio home-reveal" style={order(2)}>{profile.bio}</p>

        <div className="home-actions home-reveal" style={order(3)}>
          <a className="button button-primary" href={`mailto:${profile.email}`}>Email me</a>
          <a className="button" href={profile.cv} download>Download CV</a>
          <a className="home-link" href={profile.github} target="_blank" rel="noreferrer">GitHub</a>
          <a className="home-link" href={profile.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
        </div>

        <dl className="home-facts home-reveal" style={order(4)}>
          {profile.facts.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
