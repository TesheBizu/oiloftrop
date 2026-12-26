/**
 * sections/Contact.tsx
 *
 * How to reach Teshome. The words live in lib/profile.ts.
 */
import { useEffect, useState } from 'react';
import { CheckeredGrid } from '../components/CheckeredGrid';
import { SectionShell } from '../components/SectionShell';
import { profile } from '../lib/profile';

export function Contact() {
  const [copyLabel, setCopyLabel] = useState('Copy address');

  useEffect(() => {
    if (copyLabel === 'Copy address') return;
    const timer = setTimeout(() => setCopyLabel('Copy address'), 2500);
    return () => clearTimeout(timer);
  }, [copyLabel]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(profile.email);
      setCopyLabel('Copied');
    } catch {
      setCopyLabel('Could not copy');
    }
  };

  return (
    <SectionShell id="contact" heading="Contact" index={6}>
      <div className="contact">
        <p className="contact-lead">{profile.contact}</p>
        <p className="contact-email"><a href={`mailto:${profile.email}`}>{profile.email}</a></p>

        <div className="home-actions">
          <a className="button button-primary" href={`mailto:${profile.email}`}>Email me</a>
          <button type="button" className="button" aria-live="polite" onClick={copy}>{copyLabel}</button>
        </div>
        <div className="contact-links">
          <a className="home-link" href={profile.cv} download>Download CV</a>
          <a className="home-link" href={profile.github} target="_blank" rel="noreferrer">GitHub</a>
          <a className="home-link" href={profile.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
        </div>
      </div>

      <CheckeredGrid />
    </SectionShell>
  );
}
