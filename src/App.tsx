/**
 * App.tsx
 *
 * Root component. Renders the sticky Header and six full-height sections.
 * No router — navigation is anchor-based with smooth scroll.
 *
 * Global overlays:
 *   <Cursor> — custom cursor + trail canvas + glow vars
 */
import { useCallback, useLayoutEffect, useState } from 'react';
import { Header } from './components/Header';
import { SectionShell } from './components/SectionShell';
import { Cursor } from './components/Cursor';
import { IntroScreen } from './components/IntroScreen';
import { TrackMap } from './components/TrackMap';
import { prefersReducedMotion } from './lib/motion';

export function App() {
  // The intro plays on every load, unless the visitor's device asks for less motion
  const [introPlaying, setIntroPlaying] = useState(() => !prefersReducedMotion());

  useLayoutEffect(() => {
    if (!introPlaying) document.documentElement.classList.add('intro-done');
  }, [introPlaying]);

  const handleIntroFinish = useCallback(() => setIntroPlaying(false), []);

  return (
    <>
      {/* Intro sequence overlay */}
      {introPlaying && <IntroScreen onFinish={handleIntroFinish} />}

      {/* Global cursor overlay (pointer-events: none) */}
      <Cursor />

      {/* The page is not focusable while the intro covers it */}
      <div inert={introPlaying}>
        <Header />

        <main>
          <SectionShell id="home" heading="Pit Wall" index={1}>
            <p className="text-mute max-w-xl leading-relaxed text-lg">
              Race-engineer precision meets software craftsmanship.
              Scroll down to explore the control room.
            </p>
          </SectionShell>

          <SectionShell id="about"      heading="About"      index={2} />
          <SectionShell id="skills"     heading="Skills"     index={3} />
          <SectionShell id="projects"   heading="Projects"   index={4} />
          <SectionShell id="experience" heading="Experience" index={5} />
          <SectionShell id="contact"    heading="Contact"    index={6} />
        </main>

        <TrackMap docked={!introPlaying} />
      </div>
    </>
  );
}
