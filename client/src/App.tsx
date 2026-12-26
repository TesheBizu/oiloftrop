/**
 * App.tsx
 *
 * The public page: the intro, then the header and the sections on one page.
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
import { useContent } from './lib/content';
import { prefersReducedMotion } from './lib/motion';

export function App() {
  const { site } = useContent();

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
          <Home site={site} />
          <About />
          <Skills />
          <Projects />
          <Experience />
          <Contact />
        </main>
      </div>
    </>
  );
}
