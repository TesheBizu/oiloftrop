/**
 * components/IntroScreen.tsx
 *
 * The "Pit Wall" intro: team radio, one lap of the circuit, a drift to a stop
 * and the name. One clock (useIntroClock) drives two painters:
 *   - lib/introScene.ts draws the world and the name on a canvas
 *   - this component moves the text and backdrop with opacity and transform only
 *
 * It ends by gliding the circuit onto the page's track map.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { introContent } from '../lib/introContent';
import { createIntroScene, layoutName, type IntroScene } from '../lib/introScene';
import { setTrackPose } from '../lib/trackPose';
import { T, clamp01, getStage, settle, smootherstep, span, useIntroClock } from '../hooks/useIntroClock';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const isDark = () => document.documentElement.dataset.theme !== 'day';

interface IntroScreenProps {
  onFinish: () => void;
}

export function IntroScreen({ onFinish }: IntroScreenProps) {
  const [isReady, setIsReady] = useState(false);

  const rootRef = useRef<HTMLElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const coolRef = useRef<HTMLDivElement>(null);
  const warmRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const callRefs = useRef<(HTMLParagraphElement | null)[]>([]);
  const helloRef = useRef<HTMLParagraphElement>(null);
  const roleRef = useRef<HTMLParagraphElement>(null);
  const roleRuleRef = useRef<HTMLSpanElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);

  const sceneRef = useRef<IntroScene | null>(null);

  const nowRef = useRef(0);
  const exitRef = useRef<{ start: number; quick: boolean; mapRect: DOMRect | null }>({
    start: T.EXIT_START,
    quick: false,
    mapRect: null,
  });

  // ── Layout: everything that depends on the window size ────────────────────
  const layout = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.resize();
    const { chosenRotation, chosenDirection } = scene.fit();
    setTrackPose({ rotation: chosenRotation, direction: chosenDirection });

    const name = layoutName(window.innerWidth, window.innerHeight);
    if (helloRef.current) {
      helloRef.current.style.left = `${name.left}px`;
      helloRef.current.style.top = `${name.helloBottom - helloRef.current.offsetHeight}px`;
    }
    if (roleRef.current) {
      roleRef.current.style.left = `${name.left}px`;
      roleRef.current.style.top = `${name.roleTop}px`;
    }
  }, []);

  // ── Prepare fonts and artwork before the clock starts ─────────────────────
  useEffect(() => {
    let cancelled = false;
    async function prepare() {
      const fonts = Promise.all([
        document.fonts.load('400 1em "Noto Sans Ethiopic"', introContent.hello),
        document.fonts.load('500 1em "Space Grotesk"'),
      ]).catch(() => undefined);
      const patience = new Promise((resolve) => setTimeout(resolve, 1500));
      const [scene] = await Promise.all([
        createIntroScene(canvasRef.current!, isDark()),
        Promise.race([fonts, patience]),
      ]);
      if (cancelled) return;
      sceneRef.current = scene;
      layout();
      setIsReady(true);
    }
    // If the artwork cannot be prepared, show the page instead of a blank screen
    prepare().catch(() => { if (!cancelled) onFinish(); });
    window.addEventListener('resize', layout);
    return () => {
      cancelled = true;
      window.removeEventListener('resize', layout);
    };
  }, [layout, onFinish]);

  // ── Scroll lock, released as the page is revealed ─────────────────────────
  useEffect(() => {
    // The intro leads into Home, so a refresh starts there, not mid-page
    history.scrollRestoration = 'manual';
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  // ── One frame ─────────────────────────────────────────────────────────────
  const handleTick = useCallback((tSec: number) => {
    nowRef.current = tSec;
    const exit = exitRef.current;
    const root = rootRef.current;
    if (!root) return;
    root.dataset.stage = getStage(tSec, exit.start);

    // Each call rises into focus while the previous one lifts away
    introContent.radioCalls.forEach((_, i) => {
      const el = callRefs.current[i];
      if (!el) return;
      const start = T.CALL_FIRST + i * T.CALL_EVERY;
      const leaveAt = start + T.CALL_EVERY - 0.08;
      const enter = settle(span(tSec, start, start + T.CALL_IN));
      const leave = smootherstep(span(tSec, leaveAt, leaveAt + T.CALL_OUT));
      const shown = enter * (1 - leave);
      el.style.visibility = shown > 0 ? 'visible' : 'hidden';
      if (shown <= 0) return;
      const blur = (1 - enter + leave) * 12;
      const y = (1 - enter - leave) * 0.24;
      el.style.opacity = shown.toFixed(4);
      el.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : 'none';
      el.style.transform = `translate(-50%, -50%) translateY(${y.toFixed(4)}em)`;
    });

    if (helloRef.current) {
      const p = settle(span(tSec, T.HELLO_START, T.HELLO_END));
      helloRef.current.style.opacity = p.toFixed(4);
      helloRef.current.style.transform = `translateY(${((1 - p) * 10).toFixed(2)}px)`;
    }

    // Ambient light: cool in the dark, warm once the car is running
    const warm = smootherstep(span(tSec, T.WORLD_START, T.LAUNCH + 1.2)) * lerp(1, 0.55, smootherstep(span(tSec, T.CAM_PULL_START, T.NAME_END)));
    if (warmRef.current) warmRef.current.style.opacity = warm.toFixed(4);
    if (coolRef.current) coolRef.current.style.opacity = lerp(1, 0.6, warm).toFixed(4);

    if (roleRef.current && roleRuleRef.current) {
      const p = settle(span(tSec, T.ROLE_START, T.ROLE_END));
      roleRef.current.style.opacity = p.toFixed(4);
      roleRef.current.style.transform = `translateY(${((1 - p) * 10).toFixed(2)}px)`;
      roleRuleRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
    }

    // Exit
    if (tSec >= exit.start) {
      if (!exit.mapRect) {
        // Measure with the scrollbar back in place, as the page will lay out
        document.body.style.overflow = '';
        exit.mapRect = document.querySelector('[data-track-map]')?.getBoundingClientRect() ?? null;
        document.body.style.overflow = 'hidden';
        if (skipRef.current) skipRef.current.style.visibility = 'hidden';
      }
      if (exit.quick) {
        root.style.opacity = (1 - smootherstep(span(tSec, exit.start, exit.start + T.QUICK_EXIT_DURATION))).toFixed(4);
      } else {
        const p = clamp01((tSec - exit.start) / T.EXIT_DURATION);
        const text = 1 - smootherstep(p * 2.4);
        for (const el of [helloRef.current, roleRef.current]) {
          if (el) el.style.opacity = text.toFixed(4);
        }
        if (backdropRef.current) backdropRef.current.style.opacity = (1 - smootherstep((p - 0.18) / 0.62)).toFixed(4);
      }
      // The page starts rising while the circuit is still travelling
      if (exit.quick || tSec >= exit.start + 0.42 * T.EXIT_DURATION) {
        document.documentElement.classList.add('intro-done');
        document.body.style.overflow = '';
      }
    }

    sceneRef.current?.draw(tSec, exit);
  }, []);

  const checkDone = useCallback((tSec: number) => {
    const { start, quick } = exitRef.current;
    return tSec >= start + (quick ? T.QUICK_EXIT_DURATION : T.EXIT_DURATION);
  }, []);

  const { debugInfo, isDebugActive } = useIntroClock({ isReady, onTick: handleTick, onFinish, checkDone });

  // ── Skip ──────────────────────────────────────────────────────────────────
  const handleSkip = useCallback(() => {
    const now = nowRef.current;
    if (now >= exitRef.current.start) return; // already leaving
    exitRef.current.start = now;
    exitRef.current.quick = now < T.CAM_PULL_END;
  }, []);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key !== 'Escape' && e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      handleSkip();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [handleSkip]);

  return (
    <aside ref={rootRef} role="status" aria-label="Loading portfolio" data-stage="radio" className="intro">
      <div className="sr-only">
        <h1>{introContent.name}</h1>
        <p>{introContent.roleLine}</p>
      </div>

      <div ref={backdropRef} aria-hidden="true" className="intro-backdrop">
        <div ref={coolRef} className="intro-cool" />
        <div ref={warmRef} className="intro-warm" />
        <div className="intro-vignette" />
      </div>

      <canvas ref={canvasRef} aria-hidden="true" className="intro-canvas" />

      <div aria-hidden="true">
        {introContent.radioCalls.map((call, i) => (
          <p key={call} ref={(el) => { callRefs.current[i] = el; }} className="intro-call">
            {call}
          </p>
        ))}
        <p ref={helloRef} className="intro-hello">{introContent.hello}</p>
        <p ref={roleRef} className="intro-role">
          <span ref={roleRuleRef} className="intro-role-rule" />
          {introContent.roleLine}
        </p>
      </div>

      <button ref={skipRef} type="button" onClick={handleSkip} className="intro-skip">
        Skip intro
      </button>

      {import.meta.env.DEV && isDebugActive && debugInfo && (
        <output className="intro-debug">{debugInfo.tSec.toFixed(2)} s · {debugInfo.stage}</output>
      )}
    </aside>
  );
}
