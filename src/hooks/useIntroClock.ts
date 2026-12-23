/**
 * hooks/useIntroClock.ts
 *
 * Single Master Clock for the "Pit Wall" IntroScreen sequence – v6.
 *
 * Changes vs v5:
 *  - New T constants reflecting the Part 4 timeline (~12 s total).
 *  - greet1–greet4 timing constants, dock, floods, statusline, lights, launch,
 *    lap, pit, camera, name, role, glint, hint, interact, out, done.
 *  - getStage() updated to include 'greet' stage.
 *  - EXIT_BASE 11.20, EXIT_CAP 15.20 as specified.
 *  - Everything else preserved: frame delta cap, tab visibility, lapDistFrac,
 *    smootherstep, easeOut, easeIn, progress, linearProgress, etc.
 */

import { useEffect, useRef, useState, useCallback } from 'react';

export type IntroStage =
  | 'greet'
  | 'dock'
  | 'floods'
  | 'launch'
  | 'lap'
  | 'exitArc'
  | 'drift'
  | 'reveal'
  | 'name'
  | 'role'
  | 'glint'
  | 'showcase'
  | 'out'
  | 'done';

/** All timing constants in one object — Part 2 timeline (~15.8 s) */
export const T = {
  TOTAL: 15.80,

  // ── Greetings (enter 0.35, still 0.55, exit 0.25, overlap 0.15) ──
  GREET1_START:  0.10,
  GREET1_END:    1.35,  // ሰላም
  GREET2_START:  1.10,
  GREET2_END:    2.35,  // Bonjour
  GREET3_START:  2.10,
  GREET3_END:    3.35,  // Hola
  GREET4_START:  3.10,
  GREET4_END:    4.10,  // Hello (held until dock)

  GREET_LETTER_STAGGER_IN:  0.038,
  GREET_ENTER_DUR:          0.35,
  GREET_STILL_DUR:          0.55,
  GREET_LETTER_STAGGER_OUT: 0.025,
  GREET_EXIT_DUR:           0.25,
  GREET_OVERLAP:            0.15,

  // ── Docking ───────────────────────────────────────────────
  DOCK_START:    4.10,
  DOCK_END:      4.70,

  // ── World fade-in ─────────────────────────────────────────
  WORLD_FADE_IN_START: 4.40,
  WORLD_FADE_IN_END:   4.90,

  // ── Floodlights ───────────────────────────────────────────
  FLOODS_START:   4.30,
  FLOODS_END:     5.00,
  FLOODS_SETTLE:  8.70,
  FLOODS_OUT:     10.00,

  // ── Status line ───────────────────────────────────────────
  STATUS_START:      4.60,
  STATUS_PHRASE_0:   4.60,  // Initializing
  STATUS_PHRASE_1:   4.90,  // Warming tires
  STATUS_PHRASE_2:   5.20,  // Track ready
  STATUS_PHRASE_3:   5.40,  // Go
  STATUS_FADE_START: 5.90,
  STATUS_FADE_END:   6.30,

  // ── Launch ────────────────────────────────────────────────
  LAUNCH: 5.40,

  // ── Car lap on Canada circuit (3.2 s) ─────────────────────
  LAP_START: 5.40,
  LAP_END:   8.60,

  // ── Exit arc (into drift entry) ───────────────────────────
  EXIT_ARC_START: 8.60,
  EXIT_ARC_END:   9.00,

  // ── Drift stop under name (1.0 s) ─────────────────────────
  DRIFT_START: 9.00,
  DRIFT_END:   10.00,

  // ── Camera pull-back ──────────────────────────────────────
  CAM_PULL_START: 8.70,
  CAM_PULL_END:   10.00,

  // ── Reveal beat (full circuit at full glow) ───────────────
  REVEAL_START: 10.00,
  REVEAL_END:   10.50,

  // ── Track line dim & fade ─────────────────────────────────
  LINE_DIM_START:  10.50,
  LINE_DIM_END:    10.90, // dims to 35%
  LINE_FADE_START: 10.90,
  LINE_FADE_END:   11.90, // fades to 0

  // ── Name / role / glint ───────────────────────────────────
  NAME_START:  10.80,
  NAME_END:    12.00,
  ROLE_START:  11.70,
  ROLE_END:    12.40,
  GLINT_START: 12.00,
  GLINT_END:   12.60,

  // ── Final hold / watch-only showcase (2.4 s) ──────────────
  SHOWCASE_START:       12.60,
  SHOWCASE_END:         15.00,
  SHOWCASE_GLINT_START: 13.40,
  SHOWCASE_GLINT_END:   14.00,

  // ── Fixed exit ────────────────────────────────────────────
  EXIT_BASE:     15.00,
  EXIT_DURATION:  0.80,

  // ── Shockwave ─────────────────────────────────────────────
  SHOCK_DURATION: 0.90,

  // ── Color field stage transitions ─────────────────────────
  AMBER_WASH_START:  5.40,
  AMBER_WASH_END:    6.30,
  COLOR_SETTLE_END:  10.00,
  COLOR_FADE_START:  12.60,
  COLOR_FADE_END:    15.00,

  // ── Smoke particle lifetime ───────────────────────────────
  SMOKE_LIFETIME: 1.00,

  // ── Camera zoom multipliers ───────────────────────────────
  CAM_ZOOM_FOLLOW_DESKTOP: 4.5,
  CAM_ZOOM_FOLLOW_MOBILE:  4.0,
  CAM_ZOOM_FIT:            1.0,
} as const;

// ─── Easing helpers ────────────────────────────────────────────────────────────

/** smootherstep: C2-continuous 0→1, Perlin / Ken Perlin variant */
export function smootherstep(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Classic cubic ease-out */
export function easeOut(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/** Classic cubic ease-in */
export function easeIn(t: number): number {
  return t * t * t;
}

/** Returns normalised progress in [0, 1] with cubic ease-out */
export function progress(tSec: number, startSec: number, endSec: number): number {
  if (tSec <= startSec) return 0;
  if (tSec >= endSec)   return 1;
  return easeOut((tSec - startSec) / (endSec - startSec));
}

/** Linear progress in [0, 1] without easing */
export function linearProgress(tSec: number, startSec: number, endSec: number): number {
  if (tSec <= startSec) return 0;
  if (tSec >= endSec)   return 1;
  return (tSec - startSec) / (endSec - startSec);
}

// ─── C2 speed profile for the lap (built once at module load) ─────────────────

/** Normalised lap speed as a function of tau ∈ [0,1]. */
function lapSpeedNorm(tau: number): number {
  const up   = smootherstep(tau / 0.12);
  const down = smootherstep((tau - 0.92) / 0.08);
  return up * (1 - down);
}

const LAP_N = 1000;
const _lapTable = (() => {
  const dt = 1 / LAP_N;
  const t  = new Float64Array(LAP_N + 1);
  let cum = 0;
  for (let i = 0; i < LAP_N; i++) {
    t[i] = cum;
    cum += lapSpeedNorm(i / LAP_N) * dt;
  }
  t[LAP_N] = cum;
  const total = cum;
  if (total > 0) for (let i = 0; i <= LAP_N; i++) t[i] /= total;
  return t;
})();

/** Maps normalised lap time tau ∈ [0,1] → track distance fraction ∈ [0,1]. */
export function lapDistFrac(tau: number): number {
  const idx = Math.max(0, Math.min(tau * LAP_N, LAP_N));
  const lo  = Math.floor(idx);
  const hi  = Math.min(lo + 1, LAP_N);
  const t   = idx - lo;
  return _lapTable[lo] + (_lapTable[hi] - _lapTable[lo]) * t;
}

/** Returns dominant stage at time t (exitStart defaults to EXIT_BASE for
 *  static tooling; IntroScreen always passes its live exitStartRef). */
export function getStage(tSec: number, exitStart: number = T.EXIT_BASE): IntroStage {
  if (tSec >= exitStart + T.EXIT_DURATION) return 'done';
  if (tSec >= exitStart)             return 'out';
  if (tSec >= T.SHOWCASE_START)      return 'showcase';
  if (tSec >= T.GLINT_START)         return 'glint';
  if (tSec >= T.ROLE_START)          return 'role';
  if (tSec >= T.NAME_START)          return 'name';
  if (tSec >= T.REVEAL_START)        return 'reveal';
  if (tSec >= T.DRIFT_START)         return 'drift';
  if (tSec >= T.EXIT_ARC_START)      return 'exitArc';
  if (tSec >= T.LAP_START)           return 'lap';
  if (tSec >= T.DOCK_START)          return 'dock';
  return 'greet';
}

export interface DebugInfo {
  tSec:  number;
  stage: IntroStage;
}

export interface DebugParams {
  frozenT:    number | null;
  frozenExit: number | null;
  debugMode:  boolean;
}

export function getDebugParams(): DebugParams {
  if (!import.meta.env.DEV || typeof window === 'undefined') {
    return { frozenT: null, frozenExit: null, debugMode: false };
  }
  const params = new URLSearchParams(window.location.search);

  const introT    = params.get('introT');
  const frozenT   = introT    !== null && !isNaN(Number(introT))    ? Number(introT)    : null;

  const introExit = params.get('introExit');
  const frozenExit = introExit !== null && !isNaN(Number(introExit)) ? Number(introExit) : null;

  const debugMode = params.get('introDebug') === '1' || frozenT !== null || frozenExit !== null;
  return { frozenT, frozenExit, debugMode };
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
        : tSec >= T.EXIT_BASE + T.EXIT_DURATION;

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
