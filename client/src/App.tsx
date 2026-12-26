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
import { About } from './sections/About';
import { Contact } from './sections/Contact';
import { Experience } from './sections/Experience';
import { Home } from './sections/Home';
import { Projects } from './sections/Projects';
import { Skills } from './sections/Skills';
import { Cursor } from './components/Cursor';
import { IntroScreen } from './intro/IntroScreen';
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
          <Home />
          <About />
          <Skills />
          <Projects />
          <Experience />
          <Contact />
        </main>

        <TrackMap docked={!introPlaying} />
      </div>
    </>
  );
}
