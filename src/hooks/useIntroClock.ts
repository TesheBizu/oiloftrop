/**
 * hooks/useIntroClock.ts
 *
 * Single master clock for the "Pit Wall" IntroScreen sequence, plus the timing
 * constants (T) and easing helpers that every intro layer reads.
 * Frame deltas are capped and hidden-tab time is skipped, so the car never jumps.
 */

import { useEffect, useRef, useState, useCallback } from 'react';

export type IntroStage = 'radio' | 'grid' | 'lap' | 'drift' | 'name' | 'exit' | 'done';

/** Every cue of the intro, in seconds. Neighbouring moves overlap on purpose. */
export const T = {
  // Team radio: Radio check, Loud and clear, Go go go
  CALL_FIRST: 0.10,
  CALL_EVERY: 0.62,
  CALL_IN:    0.50,
  CALL_OUT:   0.40,

  // The car comes out of the dark as the last call fades
  WORLD_START: 1.75,
  WORLD_END:   2.40,

  // Launch, one lap, drift to a stop
  LAUNCH:      2.20,
  DRIFT_START: 5.20,
  DRIFT_END: 6.20,

  // The camera eases back as the car gathers speed, then out to the full circuit
  CAM_RUN_END:    3.45,
  CAM_PULL_START: 4.50,
  CAM_PULL_END:   6.30,

  // Track, car and tyre marks dissolve together while the name lights up
  WORLD_FADE_START: 6.10,
  WORLD_FADE_END:   6.80,
  NAME_START:       5.95,
  NAME_END:         7.05,
  HELLO_START:      5.75,
  HELLO_END:        6.40,
  ROLE_START:       6.65,
  ROLE_END:         7.25,

  // The scene clears and the circuit glides onto the page's track map
  EXIT_START:    7.50,
  EXIT_DURATION: 1.00,
  /** Skipped before the full circuit was in view: a plain fade */
  QUICK_EXIT_DURATION: 0.45,
} as const;

// ─── Easing ──────────────────────────────────────────────────────────────────

export function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

/** 0 to 1 with zero velocity and acceleration at both ends, for things that travel */
export function smootherstep(x: number): number {
  const t = clamp01(x);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** 0 to 1 that starts at once and settles softly, for things that appear */
export function settle(x: number): number {
  return 1 - Math.pow(1 - clamp01(x), 4);
}

/** Linear 0 to 1 between two times */
export function span(tSec: number, start: number, end: number): number {
  return clamp01((tSec - start) / (end - start));
}

export function getStage(tSec: number, exitStart: number = T.EXIT_START): IntroStage {
  if (tSec >= exitStart + T.EXIT_DURATION) return 'done';
  if (tSec >= exitStart)     return 'exit';
  if (tSec >= T.NAME_START)  return 'name';
  if (tSec >= T.DRIFT_START) return 'drift';
  if (tSec >= T.LAUNCH)      return 'lap';
  if (tSec >= T.WORLD_START) return 'grid';
  return 'radio';
}

export interface DebugInfo {
  tSec:  number;
  stage: IntroStage;
}

export interface DebugParams {
  frozenT:    number | null;
  debugMode:  boolean;
}

export function getDebugParams(): DebugParams {
  if (!import.meta.env.DEV || typeof window === 'undefined') {
    return { frozenT: null, debugMode: false };
  }
  const params = new URLSearchParams(window.location.search);

  const introT    = params.get('introT');
  const frozenT   = introT    !== null && !isNaN(Number(introT))    ? Number(introT)    : null;

  const debugMode = params.get('introDebug') === '1' || frozenT !== null;
  return { frozenT, debugMode };
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export interface UseIntroClockOptions {
  isReady:   boolean;
  onTick:    (tSec: number) => void;
  onFinish:  () => void;
  /** Return true when the sequence is finished (checked each frame). */
  checkDone?: (tSec: number) => boolean;
}

export function useIntroClock({
  isReady,
  onTick,
  onFinish,
  checkDone,
}: UseIntroClockOptions) {
  const [debugState, setDebugState] = useState<DebugInfo | null>(null);

  const rafIdRef       = useRef<number>(0);
  const onTickRef      = useRef(onTick);
  const onFinishRef    = useRef(onFinish);
  const checkDoneRef   = useRef(checkDone);
  const isFinishedRef  = useRef(false);
  const currentTRef    = useRef(0);
  const lastNowRef     = useRef(0);    // 0 = "first frame, don't compute delta"
  const jumpTargetRef  = useRef<number | null>(null);

  onTickRef.current    = onTick;
  onFinishRef.current  = onFinish;
  checkDoneRef.current = checkDone;

  const debugParamsRef = useRef(getDebugParams());

  /** Jump to a specific t (used by Skip). */
  const jumpTo = useCallback((targetSec: number) => {
    if (!isFinishedRef.current) jumpTargetRef.current = targetSec;
  }, []);

  useEffect(() => {
    if (!isReady || isFinishedRef.current) return;

    const { frozenT, debugMode } = debugParamsRef.current;

    // ── Frozen mode (?introT=) ──────────────────────────────────────────────
    if (frozenT !== null) {
      currentTRef.current = frozenT;
      onTickRef.current(frozenT);
      if (debugMode) setDebugState({ tSec: frozenT, stage: getStage(frozenT) });
      return;
    }

    // ── Live loop ───────────────────────────────────────────────────────────
    lastNowRef.current = 0;
    let lastDebugUpdate = 0;

    function loop(now: number) {
      // Handle jump request
      if (jumpTargetRef.current !== null) {
        currentTRef.current = jumpTargetRef.current;
        lastNowRef.current  = now;
        jumpTargetRef.current = null;
      }

      // Frame delta capped at 50 ms (prevents jumps from GC / tab switches)
      const rawDelta = lastNowRef.current === 0 ? 0 : (now - lastNowRef.current) / 1000;
      const delta    = Math.min(rawDelta, 0.05);
      lastNowRef.current = now;
      currentTRef.current += delta;

      const tSec = currentTRef.current;
      onTickRef.current(tSec);

      if (debugMode && now - lastDebugUpdate > 100) {
        lastDebugUpdate = now;
        setDebugState({ tSec, stage: getStage(tSec) });
      }

      // Check done
      const done = checkDoneRef.current
        ? checkDoneRef.current(tSec)
        : tSec >= T.EXIT_START + T.EXIT_DURATION;

      if (!done) {
        rafIdRef.current = requestAnimationFrame(loop);
      } else {
        isFinishedRef.current = true;
        onFinishRef.current();
      }
    }

    rafIdRef.current = requestAnimationFrame(loop);

    // Tab visibility: when the tab becomes visible again, skip the gap so the
    // car does NOT jump forward.
    function onVisibility() {
      if (!document.hidden) lastNowRef.current = 0; // next frame delta = 0
    }
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = 0;
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isReady]);

  return {
    jumpTo,
    debugInfo:     debugState,
    isDebugActive: debugParamsRef.current.debugMode,
  };
}
