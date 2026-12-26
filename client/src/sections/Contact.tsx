/**
 * sections/Contact.tsx
 *
 * How to reach Teshome, and the end of the lap: the car crosses the finish
 * line when the section comes into view. The words live in lib/profile.ts.
 */
import { useEffect, useRef, useState } from 'react';
import { CarArt } from '../components/ParkedCar';
import { SectionShell } from '../components/SectionShell';
import { profile } from '../lib/profile';

export function Contact() {
  const finishRef = useRef<HTMLDivElement>(null);
  const [waiting, setWaiting] = useState(true);
  const [copyLabel, setCopyLabel] = useState('Copy address');

  useEffect(() => {
    const view = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      view.disconnect();
      setWaiting(false);
    }, { threshold: 0.6 });
    view.observe(finishRef.current!);
    return () => view.disconnect();
  }, []);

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

      <div ref={finishRef} className="finish" data-waiting={waiting || undefined} aria-hidden="true">
        <div className="finish-line" />
        <div className="finish-car car-art"><CarArt /></div>
      </div>
    </SectionShell>
  );
}
