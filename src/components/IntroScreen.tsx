/**
 * components/IntroScreen.tsx  –  "Pit Wall" portfolio
 *
 * Single-clock (useIntroClock) pure-function-of-t intro sequence (~15.8 s):
 *   1. Centered full-screen greetings (ሰላም, Bonjour, Hola, Hello) + FLIP dock
 *   2. Exact-centered close-up follow camera (1.5x car, pre-roll behind start strip, roll & shake)
 *   3. 8-layer exponential-falloff glowing orange line + car light pool + soft feathered floods
 *   4. C-shaped 100°+12° drift (9.00..10.00) with 48°->28° pose
 *   5. 4-tire continuous rubber-stamp canvas marks + 32-puff smoke
 *   6. Car & marks fade-out -> clean SVG glyph outline-to-fill finale + checkered exit
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { introContent } from '../lib/introContent';
import { pointer } from '../lib/pointer';
import { NAME_GLYPHS, NAME_VIEW_H } from '../lib/nameGlyphs';
import {
  W,
  LC,
  CAR_WIDTH,
  CAR_SCALE,
  CAR_OX,
  CAR_OY,
  REAR_AXLE_DIST,
  BOTTOM_SAFE_PX,
  selectBestCircuitOrientation,
  sampleSlide,
  evaluateDriftV3,
  buildAllFourTireMarks,
  fitScaleForBounds,
  getFitScreenCenterY,
  isPortraitViewport,
  type CircuitFitResult,
  type ScreenBox,
  type WorldBounds,
  type FourTireMarks,
  type TireStamp,
} from '../lib/introTrack';
import {
  useIntroClock,
  progress,
  linearProgress,
  lapDistFrac,
  smootherstep,
  easeOut,
  getStage,
  getDebugParams,
  T,
  type IntroStage,
} from '../hooks/useIntroClock';

// ─── Feature flags ────────────────────────────────────────────────────────────
const FLAGS = {
  greetingStage: true,
  nameLetters: true,
  cameraFollow: true,
  cameraRoll: true,
  floodlights: true,
  driftStop: true,
  showcase: true,
};

// ─── Precompute name glyph layout ─────────────────────────────────────────────
const NAME_CHARS = introContent.name.split('');
const NAME_LAYOUT = (() => {
  let x = 0;
  const items = NAME_CHARS.map(ch => {
    const g = NAME_GLYPHS[ch] ?? { adv: 700, d: '' };
    const item = { ch, x, adv: g.adv, d: g.d };
    x += g.adv;
    return item;
  });
  return { items, totalAdv: x };
})();

// ─── 8 geometric halo layers ──────────────────────────────────────────────────
const HALO_COUNT = 8;
const HALO_WIDTHS = Array.from({ length: HALO_COUNT }, (_, i) =>
  0.16 * W * Math.pow(1.4 / 0.16, i / (HALO_COUNT - 1)),
);
const HALO_ALPHAS_DARK = Array.from({ length: HALO_COUNT }, (_, i) =>
  0.34 * Math.exp(-0.55 * i),
);
const HALO_ALPHAS_LIGHT = HALO_ALPHAS_DARK.map(a => a * 0.60);

// ─── Utility ──────────────────────────────────────────────────────────────────

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function hasFinePointer(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(pointer: fine) and (hover: hover)').matches;
}
function checkReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function isDark(): boolean {
  if (typeof document === 'undefined') return true;
  const theme = document.documentElement.getAttribute('data-theme');
  return theme !== 'light' && theme !== 'day';
}

function segmentWord(text: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const seg = new (Intl as any).Segmenter(undefined, { granularity: 'grapheme' });
    return [...seg.segment(text)].map((s: { segment: string }) => s.segment);
  }
  return Array.from(text);
}

function hexLum(hex: string): number {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function contrastRatio(hex1: string, hex2: string): number {
  const l1 = hexLum(hex1);
  const l2 = hexLum(hex2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function lerpHexColor(hexA: string, hexB: string, t: number): string {
  const p = clamp(t, 0, 1);
  const a = hexA.replace('#', '');
  const b = hexB.replace('#', '');
  const r = Math.round(lerp(parseInt(a.slice(0, 2), 16), parseInt(b.slice(0, 2), 16), p));
  const g = Math.round(lerp(parseInt(a.slice(2, 4), 16), parseInt(b.slice(2, 4), 16), p));
  const bl = Math.round(lerp(parseInt(a.slice(4, 6), 16), parseInt(b.slice(4, 6), 16), p));
  return `rgb(${r},${g},${bl})`;
}

function softClamp(v: number, lo: number, hi: number, zone: number): number {
  if (hi <= lo) return (lo + hi) / 2;
  if (v < lo + zone) {
    const excess = lo + zone - v;
    return lo + zone - zone * (1 - Math.exp(-excess / Math.max(zone, 0.001)));
  }
  if (v > hi - zone) {
    const excess = v - (hi - zone);
    return hi - zone + zone * (1 - Math.exp(-excess / Math.max(zone, 0.001)));
  }
  return v;
}

const ROUTE_N = 600;
const SMOKE_POOL_SIZE = 32;
const TILE_COLOR_DARK = '#14181F';
const TILE_COLOR_LIGHT = '#F2EFE6';

const CAR_FADE_START = 10.70;
const CAR_FADE_END = 11.60;
const LIGHT_POOL_FADE_START = 10.80;
const LIGHT_POOL_FADE_END = 11.40;
const MARKS_FADE_START = 11.00;
const MARKS_FADE_END = 12.20;
const MARKS_FRONT_FADE_END = 11.95;
const MARKS_REAR_FADE_START = 11.15;

// ─── Precomputed Gaussian weights (heading only) ──────────────────────────────

function gaussW(x: number, sigma: number): number {
  return Math.exp(-0.5 * (x / sigma) ** 2);
}

const HEAD_DTS = [-0.12, -0.09, -0.06, -0.03, 0, 0.03, 0.06, 0.09, 0.12];
const HEAD_WTS = (() => {
  const w = HEAD_DTS.map(dt => gaussW(dt, 0.06));
  const s = w.reduce((a, b) => a + b, 0);
  return w.map(x => x / s);
})();

// ─── Route / Kinematics helpers ───────────────────────────────────────────────

function routeSample(table: Float32Array, frac: number): { x: number; y: number; angleDeg: number } {
  const idx = clamp(frac, 0, 1) * ROUTE_N;
  const lo = Math.floor(idx);
  const hi = Math.min(lo + 1, ROUTE_N);
  const t = idx - lo;
  const lo3 = lo * 3;
  const hi3 = hi * 3;
  return {
    x: table[lo3] + (table[hi3] - table[lo3]) * t,
    y: table[lo3 + 1] + (table[hi3 + 1] - table[lo3 + 1]) * t,
    angleDeg: table[lo3 + 2] + (table[hi3 + 2] - table[lo3 + 2]) * t,
  };
}

/**
 * Distance relative to the start strip (route distance 0 = strip).
 * Before launch: -PREROLL_DIST (-1.3 * LC).
 * At LAP_END (8.60): trackLen (back at strip).
 */
function routeDistFromStrip(
  tSec: number,
  trackLen: number,
  arcLen: number,
  slideLen: number,
  prerollDist: number,
): number {
  if (tSec <= T.LAP_START) return -prerollDist;
  if (tSec <= T.LAP_END) {
    const tau = (tSec - T.LAP_START) / (T.LAP_END - T.LAP_START);
    return lapDistFrac(clamp(tau, 0, 1)) * (trackLen + prerollDist) - prerollDist;
  }
  if (tSec <= T.EXIT_ARC_END) {
    const pArc = clamp((tSec - T.EXIT_ARC_START) / (T.EXIT_ARC_END - T.EXIT_ARC_START), 0, 1);
    return trackLen + pArc * arcLen;
  }
  if (tSec <= T.DRIFT_END) {
    const tauDrift = clamp((tSec - T.DRIFT_START) / (T.DRIFT_END - T.DRIFT_START), 0, 1);
    const { distFrac } = evaluateDriftV3(tauDrift, 1);
    return trackLen + arcLen + distFrac * slideLen;
  }
  return trackLen + arcLen + slideLen;
}

function routeTableFracFromDist(
  distFromStrip: number,
  trackLen: number,
  arcLen: number,
  slideLen: number,
  prerollDist: number,
): number {
  const totalTable = prerollDist + trackLen + arcLen + slideLen;
  if (totalTable <= 0) return 0;
  return clamp((distFromStrip + prerollDist) / totalTable, 0, 1);
}

function gaussHead(
  table: Float32Array,
  tSec: number,
  trackLen: number,
  arcLen: number,
  slideLen: number,
  prerollDist: number,
): { angleDeg: number; curvDegS: number } {
  if (tSec < T.LAP_START) return { angleDeg: routeSample(table, 0).angleDeg, curvDegS: 0 };
  const tClamped = clamp(tSec, T.LAP_START, T.DRIFT_END);
  const d0 = routeDistFromStrip(tClamped, trackLen, arcLen, slideLen, prerollDist);
  const baseAngle = routeSample(table, routeTableFracFromDist(d0, trackLen, arcLen, slideLen, prerollDist)).angleDeg;
  let wa = 0;
  for (let i = 0; i < HEAD_DTS.length; i++) {
    const t = clamp(tSec + HEAD_DTS[i], T.LAP_START, T.DRIFT_END);
    const d = routeDistFromStrip(t, trackLen, arcLen, slideLen, prerollDist);
    const a = routeSample(table, routeTableFracFromDist(d, trackLen, arcLen, slideLen, prerollDist)).angleDeg;
    let da = a - baseAngle;
    while (da > 180) da -= 360;
    while (da < -180) da += 360;
    wa += (baseAngle + da) * HEAD_WTS[i];
  }
  const DT = 0.06;
  const t1 = clamp(tSec + DT, T.LAP_START, T.DRIFT_END);
  const tm = clamp(tSec - DT, T.LAP_START, T.DRIFT_END);
  const a1 = routeSample(table, routeTableFracFromDist(routeDistFromStrip(t1, trackLen, arcLen, slideLen, prerollDist), trackLen, arcLen, slideLen, prerollDist)).angleDeg;
  const am = routeSample(table, routeTableFracFromDist(routeDistFromStrip(tm, trackLen, arcLen, slideLen, prerollDist), trackLen, arcLen, slideLen, prerollDist)).angleDeg;
  let dHead = a1 - am;
  while (dHead > 180) dHead -= 360;
  while (dHead < -180) dHead += 360;
  const curvDegS = dHead / (2 * DT);
  const driving =
    progress(tSec, T.LAP_START, T.LAP_START + 0.3) *
    (1 - progress(tSec, T.EXIT_ARC_START, T.DRIFT_START));
  const cornerSlip = clamp(curvDegS * 0.03, -4, 4) * driving;
  return { angleDeg: wa + cornerSlip, curvDegS };
}

/**
 * Part 1 & Part 3 Camera:
 * - Follow (t < 8.70): camera center is EXACTLY (carX, carY); NO behind offset, NO soft clamp.
 * - Pull-back (8.70..10.00): smootherstep to fit view.
 * - Roll: up to +/-1.8 deg around viewport center, returning to 0 by 10.00.
 * - Shake: at 9.00 (3 px, 16 Hz, 0.35 s decay).
 */
function computeCamV3(
  tSec: number,
  carX: number,
  carY: number,
  curvDegS: number,
  vw: number,
  vh: number,
  followCarFrac: number,
  parX: number,
  parY: number,
  bounds: WorldBounds,
  isPortrait: boolean,
  reducedMotion: boolean,
  circuitShrinkPct = 0,
): { cx: number; cy: number; z: number; screenCenterY: number; rollDeg: number; shakeX: number; shakeY: number } {
  const s0 = fitScaleForBounds(vw, vh, bounds, isPortrait, circuitShrinkPct);
  const zFollow = (followCarFrac * vw) / LC;
  const pPull = smootherstep(progress(tSec, T.CAM_PULL_START, T.CAM_PULL_END));

  const z = lerp(zFollow, s0, pPull);
  const contentCx = bounds.x + bounds.w / 2;
  const contentCy = bounds.y + bounds.h / 2;

  const zone = bounds.w * 0.06;
  const visHW = vw / (2 * s0);
  const visHH = vh / (2 * s0);
  const fitCx = softClamp(contentCx, bounds.x + visHW, bounds.x + bounds.w - visHW, zone);
  const fitCy = softClamp(contentCy, bounds.y + visHH, bounds.y + bounds.h - visHH, zone);

  const cx = lerp(carX, fitCx, pPull) - (parX / z) * pPull;
  const cy = lerp(carY, fitCy, pPull) - (parY / z) * pPull;
  const screenCenterY = lerp(vh / 2, getFitScreenCenterY(vh, isPortrait), pPull);

  let rollDeg = 0;
  if (FLAGS.cameraRoll && !reducedMotion && tSec >= T.LAP_START && tSec < T.CAM_PULL_END) {
    const rollEnv = progress(tSec, T.LAP_START, T.LAP_START + 0.35) * (1 - pPull);
    rollDeg = clamp(curvDegS * 0.012, -1.8, 1.8) * rollEnv;
  }

  let shakeX = 0, shakeY = 0;
  if (!reducedMotion && tSec >= T.DRIFT_START && tSec < T.DRIFT_START + 0.35) {
    const dtS = tSec - T.DRIFT_START;
    const amp = 3.0 * Math.exp(-8.5 * dtS);
    shakeX = amp * Math.sin(2 * Math.PI * 16 * dtS);
    shakeY = amp * 0.8 * Math.cos(2 * Math.PI * 16 * dtS);
  }

  return { cx, cy, z, screenCenterY, rollDeg, shakeX, shakeY };
}

function computeTrackLineOpacities(tSec: number): { core: number; halo: number } {
  if (tSec < T.LINE_DIM_START) return { core: 1, halo: 1 };
  if (tSec < T.LINE_DIM_END) {
    const pDim = smootherstep((tSec - T.LINE_DIM_START) / (T.LINE_DIM_END - T.LINE_DIM_START));
    const v = lerp(1, 0.35, pDim);
    return { core: v, halo: v };
  }
  if (tSec < T.LINE_FADE_END) {
    const pCore = smootherstep((tSec - T.LINE_FADE_START) / (T.LINE_FADE_END - T.LINE_FADE_START));
    const pHalo = smootherstep((tSec - T.LINE_FADE_START) / (T.LINE_FADE_END - T.LINE_FADE_START - 0.25));
    return {
      core: lerp(0.35, 0, clamp(pCore, 0, 1)),
      halo: lerp(0.35, 0, clamp(pHalo, 0, 1)),
    };
  }
  return { core: 0, halo: 0 };
}

function computeCarFade(tSec: number): { opacity: number; scale: number; visible: boolean } {
  if (tSec < T.WORLD_FADE_IN_START) return { opacity: 0, scale: 1, visible: false };
  if (tSec < T.WORLD_FADE_IN_END) {
    return {
      opacity: linearProgress(tSec, T.WORLD_FADE_IN_START, T.WORLD_FADE_IN_END),
      scale: 1,
      visible: true,
    };
  }
  if (tSec < CAR_FADE_START) return { opacity: 1, scale: 1, visible: true };
  if (tSec < CAR_FADE_END) {
    const p = smootherstep(linearProgress(tSec, CAR_FADE_START, CAR_FADE_END));
    return { opacity: lerp(1, 0, p), scale: lerp(1, 0.94, p), visible: true };
  }
  return { opacity: 0, scale: 0.94, visible: false };
}

function computeLightPoolState(tSec: number, dark: boolean): { opacity: number; visible: boolean } {
  const basePoolOp = dark ? 0.35 : 0.20;
  if (tSec < T.WORLD_FADE_IN_START || tSec >= LIGHT_POOL_FADE_END) {
    return { opacity: 0, visible: false };
  }
  if (tSec < T.WORLD_FADE_IN_END) {
    return {
      opacity: basePoolOp * linearProgress(tSec, T.WORLD_FADE_IN_START, T.WORLD_FADE_IN_END),
      visible: true,
    };
  }
  if (tSec < T.DRIFT_END) return { opacity: basePoolOp, visible: true };
  if (tSec < T.DRIFT_END + 0.5) {
    return { opacity: lerp(basePoolOp, 0.15, progress(tSec, T.DRIFT_END, T.DRIFT_END + 0.5)), visible: true };
  }
  if (tSec < LIGHT_POOL_FADE_START) return { opacity: 0.15, visible: true };
  const p = smootherstep(linearProgress(tSec, LIGHT_POOL_FADE_START, LIGHT_POOL_FADE_END));
  return { opacity: lerp(0.15, 0, p), visible: true };
}

function computeMarksFade(tSec: number): { frontAlpha: number; rearAlpha: number; visible: boolean } {
  if (tSec < MARKS_FADE_START) return { frontAlpha: 1, rearAlpha: 1, visible: true };
  if (tSec >= MARKS_FADE_END) return { frontAlpha: 0, rearAlpha: 0, visible: false };
  const pFront = smootherstep(linearProgress(tSec, MARKS_FADE_START, MARKS_FRONT_FADE_END));
  const pRear = smootherstep(linearProgress(tSec, MARKS_REAR_FADE_START, MARKS_FADE_END));
  return {
    frontAlpha: lerp(1, 0, pFront),
    rearAlpha: lerp(1, 0, pRear),
    visible: true,
  };
}

// ─── Greeting timing helpers ──────────────────────────────────────────────────

const GREET_STARTS = [
  T.GREET1_START,
  T.GREET2_START,
  T.GREET3_START,
  T.GREET4_START,
];

function greetWindow(idx: number): { enterStart: number; stillStart: number; exitStart: number; exitEnd: number } {
  const s = GREET_STARTS[idx];
  const enterEnd = s + T.GREET_ENTER_DUR;
  const exitStart = enterEnd + T.GREET_STILL_DUR;
  const exitEnd = exitStart + T.GREET_EXIT_DUR;
  return { enterStart: s, stillStart: enterEnd, exitStart, exitEnd };
}

// ─── IntroScreen component ────────────────────────────────────────────────────

export function IntroScreen() {
  const [isReady, setIsReady] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [reducedMotion] = useState(checkReducedMotion);

  // ── Root & background
  const rootRef = useRef<HTMLElement>(null);
  const prevStageRef = useRef<IntroStage>('greet');
  const colorFieldRef = useRef<HTMLDivElement>(null);
  const vignetteRef = useRef<HTMLDivElement>(null);
  const grainRef = useRef<HTMLDivElement>(null);
  const floodRefs = useRef<(HTMLDivElement | null)[]>([]);
  const spotlightRef = useRef<HTMLDivElement>(null);
  const shockwaveRef = useRef<HTMLDivElement>(null);

  // ── World layers (line SVG -> rubber marks canvas -> car SVG)
  const worldLineGroupRef = useRef<SVGGElement>(null);
  const worldCarGroupRef = useRef<SVGGElement>(null);
  const lineOpacityRef = useRef<SVGGElement>(null);
  const carOpacityRef = useRef<SVGGElement>(null);
  const marksCanvasRef = useRef<HTMLCanvasElement>(null);
  const marksCacheKeyRef = useRef<string>('');

  // ── Single glowing orange circuit line
  const fitRef = useRef<CircuitFitResult | null>(null);
  const followCarFracRef = useRef<number>(0.24);
  const trackLineGroupRef = useRef<SVGGElement>(null);
  const trackHaloRefs = useRef<(SVGPathElement | null)[]>([]);
  const trackCoreRef = useRef<SVGPathElement>(null);
  const trackHighlightRef = useRef<SVGPathElement>(null);
  const trackPathRef = useRef<SVGPathElement>(null);
  const exitArcPathRef = useRef<SVGPathElement>(null);
  const slidePathRef = useRef<SVGPathElement>(null);
  const sfGroupRef = useRef<SVGGElement>(null);

  // ── 4-tire marks data
  const marksDataRef = useRef<FourTireMarks | null>(null);

  // ── Car + Light pool
  const carMoveRef = useRef<SVGGElement>(null);
  const carFadeRef = useRef<SVGGElement>(null);
  const carRotateRef = useRef<SVGGElement>(null);
  const lightPoolRef = useRef<SVGCircleElement>(null);
  const brakeLightRef = useRef<SVGRectElement>(null);
  const brakeGlowRef = useRef<SVGCircleElement>(null);
  const trailRef = useRef<SVGGElement>(null);

  // ── Smoke (32 puffs)
  const smokeRefs = useRef<(SVGCircleElement | null)[]>([]);

  // ── Greeting stage (0, 1, 2) + single persistent Hello (3)
  const greetStageRef = useRef<HTMLDivElement>(null);
  const greetSlotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const greetLetterRefs = useRef<HTMLSpanElement[][]>([[], [], [], []]);
  const helloElRef = useRef<HTMLDivElement>(null);
  const helloMetricsRef = useRef<{
    srcW: number;
    srcH: number;
    targetScale: number;
    dockLeft: number;
    dockTop: number;
    measured: boolean;
  }>({ srcW: 180, srcH: 80, targetScale: 0.2, dockLeft: 24, dockTop: 24, measured: false });

  // ── Docked ", I'm"
  const greetDockedRef = useRef<HTMLDivElement>(null);
  const greetImRef = useRef<HTMLSpanElement>(null);

  // ── Name / role / bloom / SVG glyphs
  const contentRef = useRef<HTMLDivElement>(null);
  const textAreaRef = useRef<HTMLDivElement>(null);
  const nameBlockRef = useRef<HTMLDivElement>(null);
  const nameHeadingRef = useRef<HTMLDivElement>(null);
  const nameBloomRef = useRef<HTMLDivElement>(null);
  const letterGroupRefs = useRef<(SVGGElement | null)[]>([]);
  const letterPathRefs = useRef<(SVGPathElement | null)[]>([]);
  const fillStop1Refs = useRef<(SVGStopElement | null)[]>([]);
  const fillStop2Refs = useRef<(SVGStopElement | null)[]>([]);
  const fillStop3Refs = useRef<(SVGStopElement | null)[]>([]);
  const glintRectRef = useRef<SVGRectElement>(null);
  const glintGradRef = useRef<SVGLinearGradientElement>(null);
  const roleLineRef = useRef<HTMLDivElement>(null);

  // ── Status & Skip
  const statusLineRef = useRef<HTMLDivElement>(null);
  const statusTextRef = useRef<HTMLSpanElement>(null);
  const statusDotsRef = useRef<HTMLSpanElement>(null);
  const skipBtnRef = useRef<HTMLButtonElement>(null);

  // ── Checkered exit canvas
  const checkerCanvasRef = useRef<HTMLCanvasElement>(null);

  // ── Route measurement
  const trackLengthRef = useRef<number>(2200);
  const exitArcLengthRef = useRef<number>(120);
  const slideLengthRef = useRef<number>(400);
  const prerollDistRef = useRef<number>(0.85 * LC);
  const routeTableRef = useRef<Float32Array | null>(null);

  // ── Spotlight layout
  const spotSizeRef = useRef(0);
  const spotHalfRef = useRef(0);

  // ── Status crossfade state
  const prevPhraseIdxRef = useRef(-1);
  const phraseChangeTimeRef = useRef(0);

  // ── Exit
  const exitStartRef = useRef<number>(T.EXIT_BASE);
  const isDoneRef = useRef(false);

  // ── Parallax smooth state
  const parBlobRef = useRef({ x: 0, y: 0 });
  const parFloodRef = useRef({ x: 0, y: 0 });
  const parNameRef = useRef({ x: 0, y: 0 });

  // ── Previous t
  const prevTRef = useRef(0);

  // ── Perf recorder
  const perfEnabledRef = useRef(false);
  const frameTimesRef = useRef<number[]>([]);
  const longFramesRef = useRef<{ t: number; stage: string; dur: number }[]>([]);
  const lastPerfNowRef = useRef(0);

  // ── Pre-segmented graphemes
  const greetSegs = useRef<string[][]>(
    introContent.greetings.map(g => segmentWord(g)),
  );

  // ─── Scroll lock ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isDone) document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, [isDone]);

  // ─── Dev params ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const { frozenExit } = getDebugParams();
    if (frozenExit !== null) exitStartRef.current = frozenExit;
    perfEnabledRef.current = new URLSearchParams(window.location.search).get('introPerf') === '1';
  }, []);

  // ─── Spotlight geometry ────────────────────────────────────────────────────
  const computeSpotlight = useCallback(() => {
    const vw = window.innerWidth || 1366;
    const vh = window.innerHeight || 650;
    const size = Math.max(vw, vh) * 3;
    const half = size / 2;
    spotSizeRef.current = size;
    spotHalfRef.current = half;
    const innerPx = 22 * Math.min(vw, vh) * 0.01;
    const innerPct = ((innerPx / half) * 100).toFixed(2);
    const dark = isDark();
    const dimC = dark ? 'rgba(0,0,20,0.5)' : 'rgba(10,30,80,0.18)';
    const grad = `radial-gradient(circle at 50% 50%, transparent 0%, transparent ${innerPct}%, ${dimC} 100%)`;
    if (spotlightRef.current) {
      spotlightRef.current.style.width = `${size}px`;
      spotlightRef.current.style.height = `${size}px`;
      spotlightRef.current.style.background = grad;
    }
  }, []);

  // ─── Measure Hello FLIP metrics ────────────────────────────────────────────
  const measureHelloMetrics = useCallback(() => {
    const helloEl = helloElRef.current;
    const dockedEl = greetDockedRef.current;
    if (!helloEl || !dockedEl) return;
    const prevTransform = helloEl.style.transform;
    helloEl.style.transform = 'none';
    const hRect = helloEl.getBoundingClientRect();
    helloEl.style.transform = prevTransform;

    const dRect = dockedEl.getBoundingClientRect();
    const srcFont = parseFloat(getComputedStyle(helloEl).fontSize) || 100;
    const dstFont = parseFloat(getComputedStyle(dockedEl).fontSize) || 20;
    const targetScale = dstFont / srcFont;

    if (hRect.width > 0 && hRect.height > 0) {
      helloMetricsRef.current = {
        srcW: hRect.width,
        srcH: hRect.height,
        targetScale,
        dockLeft: dRect.left,
        dockTop: dRect.top,
        measured: true,
      };
      if (greetImRef.current) {
        greetImRef.current.style.marginLeft = `${(hRect.width * targetScale).toFixed(2)}px`;
      }
    }
  }, []);

  // ─── Measure name + role boxes ─────────────────────────────────────────────
  const measureNameAndRole = useCallback((): { roleBox: ScreenBox | null; nameBox: ScreenBox | null } => {
    const nameEl = nameHeadingRef.current;
    const roleEl = roleLineRef.current;
    if (!nameEl || !roleEl) return { roleBox: null, nameBox: null };
    const nr = nameEl.getBoundingClientRect();
    const rr = roleEl.getBoundingClientRect();
    if (nr.width === 0 || nr.height === 0) return { roleBox: null, nameBox: null };
    const nameBox: ScreenBox = { left: nr.left, top: nr.top, right: nr.right, bottom: nr.bottom };
    const roleBox: ScreenBox = {
      left: Math.min(nr.left, rr.left),
      top: Math.min(nr.top, rr.top),
      right: Math.max(nr.right, rr.right),
      bottom: Math.max(nr.bottom, rr.bottom),
    };
    return { roleBox, nameBox };
  }, []);

  // ─── Build Canada circuit, pre-roll route table, 4-tire marks & follow zoom ─
  const rebuildTrackAndRoute = useCallback(() => {
    const vw = window.innerWidth || 1366;
    const vh = window.innerHeight || 650;
    const isPortrait = isPortraitViewport(vw, vh);

    if (textAreaRef.current) {
      if (isPortrait) {
        textAreaRef.current.style.height = '38dvh';
        textAreaRef.current.style.margin = '0';
        textAreaRef.current.style.paddingBottom = '0';
      } else {
        textAreaRef.current.style.height = 'auto';
        textAreaRef.current.style.margin = 'auto 0';
        textAreaRef.current.style.paddingBottom = '18vh';
      }
    }

    const { roleBox, nameBox } = measureNameAndRole();
    const fit = selectBestCircuitOrientation(vw, vh, roleBox, nameBox);
    fitRef.current = fit;

    const trackEl = trackPathRef.current;
    const arcEl = exitArcPathRef.current;
    const slideEl = slidePathRef.current;
    if (!trackEl || !arcEl || !slideEl) return;

    trackEl.setAttribute('d', fit.trackPathD);
    arcEl.setAttribute('d', fit.exitArcPathD);
    slideEl.setAttribute('d', fit.slidePathD);

    const lineEls = [
      ...trackHaloRefs.current,
      trackCoreRef.current,
      trackHighlightRef.current,
    ];
    for (const el of lineEls) {
      if (el) el.setAttribute('d', fit.trackPathD);
    }

    const tLen = trackEl.getTotalLength();
    const aLen = arcEl.getTotalLength();
    const sLen = slideEl.getTotalLength();
    if (tLen <= 0) return;

    trackLengthRef.current = tLen;
    exitArcLengthRef.current = aLen;
    slideLengthRef.current = sLen;

    for (const el of lineEls) {
      if (el) {
        el.style.strokeDasharray = `${tLen} ${tLen}`;
        el.style.strokeDashoffset = `${tLen}`;
      }
    }

    if (sfGroupRef.current) {
      sfGroupRef.current.setAttribute(
        'transform',
        `translate(${fit.sfX.toFixed(2)},${fit.sfY.toFixed(2)}) rotate(${fit.sfAngleDeg.toFixed(2)})`,
      );
    }

    // Build 4-tire marks
    marksDataRef.current = buildAllFourTireMarks(arcEl, fit.drift);
    marksCacheKeyRef.current = '';

    // Build unified arc-length route table starting at -prerollDist
    const prerollDist = (fit.prerollGapLc + 0.5) * LC;
    prerollDistRef.current = prerollDist;
    const totalTable = prerollDist + tLen + aLen + sLen;
    const table = new Float32Array((ROUTE_N + 1) * 3);

    function sampleSegment(dFromPreRoll: number): { x: number; y: number } {
      const d = dFromPreRoll - prerollDist;
      try {
        if (d < 0) {
          const pt = trackEl!.getPointAtLength(clamp(tLen + d, 0, tLen));
          return { x: pt.x, y: pt.y };
        } else if (d <= tLen) {
          const pt = trackEl!.getPointAtLength(clamp(d, 0, tLen));
          return { x: pt.x, y: pt.y };
        } else if (d <= tLen + aLen) {
          const pt = arcEl!.getPointAtLength(clamp(d - tLen, 0, aLen));
          return { x: pt.x, y: pt.y };
        } else {
          const pt = slideEl!.getPointAtLength(clamp(d - tLen - aLen, 0, sLen));
          return { x: pt.x, y: pt.y };
        }
      } catch {
        return { x: fit.sfX, y: fit.sfY };
      }
    }

    for (let i = 0; i <= ROUTE_N; i++) {
      const frac = i / ROUTE_N;
      const pt = sampleSegment(frac * totalTable);
      table[i * 3] = pt.x;
      table[i * 3 + 1] = pt.y;
      table[i * 3 + 2] = 0;
    }

    let prevAngle = fit.sfAngleDeg;
    for (let i = 0; i <= ROUTE_N; i++) {
      const j1 = Math.min(i + 5, ROUTE_N);
      const jm = Math.max(i - 5, 0);
      const x1 = table[j1 * 3], y1 = table[j1 * 3 + 1];
      const xm = table[jm * 3], ym = table[jm * 3 + 1];
      let angle = Math.atan2(y1 - ym, x1 - xm) * (180 / Math.PI);
      while (angle - prevAngle > 180) angle -= 360;
      while (angle - prevAngle < -180) angle += 360;
      table[i * 3 + 2] = angle;
      prevAngle = angle;
    }

    routeTableRef.current = table;

    // Part 3: Adjust followCarFrac (0.24 up to 0.32 on desktop; 0.50 on < 640px)
    // so visible circuit fraction <= 30% (40% in last 12% of lap)
    if (vw < 640) {
      followCarFracRef.current = 0.50;
    } else {
      let chosenFrac = 0.24;
      for (let cand = 0.24; cand <= 0.321; cand += 0.02) {
        const zCand = (cand * vw) / LC;
        const visHW = vw / (2 * zCand);
        const visHH = vh / (2 * zCand);
        let ok = true;
        for (let t = T.LAP_START; t <= T.LAP_END; t += 0.15) {
          const d = routeDistFromStrip(t, tLen, aLen, sLen, prerollDist);
          const pt = routeSample(table, routeTableFracFromDist(d, tLen, aLen, sLen, prerollDist));
          const paintedIdx = Math.floor(clamp((d - REAR_AXLE_DIST) / tLen, 0, 1) * fit.worldPts.length);
          let visCount = 0;
          for (let k = 0; k < paintedIdx; k++) {
            const [wx, wy] = fit.worldPts[k];
            if (Math.abs(wx - pt.x) <= visHW && Math.abs(wy - pt.y) <= visHH) visCount++;
          }
          const lapTau = (t - T.LAP_START) / (T.LAP_END - T.LAP_START);
          const lim = lapTau >= 0.88 ? 0.40 : 0.30;
          if (visCount / fit.worldPts.length > lim) {
            ok = false;
            break;
          }
        }
        chosenFrac = +cand.toFixed(2);
        if (ok) break;
      }
      followCarFracRef.current = chosenFrac;
    }
  }, [measureNameAndRole]);

  // ─── Font preload + initial layout readiness ───────────────────────────────
  useEffect(() => {
    if (isDone) return;
    let timeoutId: number | null = null;
    let fontsDone = false;

    function checkReady() {
      if (!fontsDone) return;
      if (trackPathRef.current && exitArcPathRef.current && slidePathRef.current) {
        measureHelloMetrics();
        rebuildTrackAndRoute();
        setIsReady(true);
        return;
      }
      requestAnimationFrame(checkReady);
    }

    const onFontsDone = () => {
      fontsDone = true;
      if (timeoutId) clearTimeout(timeoutId);
      checkReady();
    };

    const loads: Promise<FontFaceSet | void>[] = [];
    if (document.fonts?.load) {
      loads.push(document.fonts.load('400 1em "Noto Sans Ethiopic"', 'ሰላም').then(() => {}));
    }
    if (document.fonts?.ready) {
      loads.push(document.fonts.ready.then(() => {}));
    }

    if (loads.length > 0) {
      Promise.all(loads).then(onFontsDone).catch(onFontsDone);
      timeoutId = window.setTimeout(onFontsDone, 1500);
    } else {
      fontsDone = true;
      checkReady();
    }

    return () => { if (timeoutId) clearTimeout(timeoutId); };
  }, [isDone, measureHelloMetrics, rebuildTrackAndRoute]);

  // ─── After isReady: spotlight, audit, perf ─────────────────────────────────
  useEffect(() => {
    if (!isReady) return;
    computeSpotlight();

    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__introAudit = () => {
        const table = routeTableRef.current;
        const fit = fitRef.current;
        const md = marksDataRef.current;
        if (!table || !fit || !md) return 'Route table not built yet — wait for isReady.';

        const tl = trackLengthRef.current;
        const al = exitArcLengthRef.current;
        const sl = slideLengthRef.current;
        const pr = prerollDistRef.current;
        const ES = T.EXIT_BASE;

        const STEP = 0.01;
        const steps = Math.round(ES / STEP);
        const violations: string[] = [];

        // (a) Car centered within 1.5% of viewport center from 4.40 to 8.70
        const vw = 1366, vh = 650;
        for (let t = T.WORLD_FADE_IN_START; t < T.CAM_PULL_START; t += 0.1) {
          const d = routeDistFromStrip(t, tl, al, sl, pr);
          const pt = routeSample(table, routeTableFracFromDist(d, tl, al, sl, pr));
          const { curvDegS } = gaussHead(table, t, tl, al, sl, pr);
          const cam = computeCamV3(t, pt.x, pt.y, curvDegS, vw, vh, followCarFracRef.current, 0, 0, fit.bounds, fit.isPortrait, false, fit.circuitShrinkPct);
          const scx = vw / 2 + (pt.x - cam.cx) * cam.z;
          const scy = cam.screenCenterY + (pt.y - cam.cy) * cam.z;
          if (Math.abs(scx - vw / 2) > 0.015 * vw || Math.abs(scy - vh / 2) > 0.015 * vh) {
            violations.push(`t=${t.toFixed(2)} car not centered: (${scx.toFixed(1)},${scy.toFixed(1)})`);
          }
        }

        // (b) Pre-roll: strip ahead of nose at t=5.0, painting begins at strip
        const d50 = routeDistFromStrip(5.0, tl, al, sl, pr);
        const paint50 = Math.max(0, d50 - REAR_AXLE_DIST);
        if (d50 >= 0 || paint50 > 0) {
          violations.push(`t=5.0 pre-roll invalid: dist=${d50.toFixed(1)}, paint=${paint50.toFixed(1)}`);
        }

        // (c) Car length == 2.4*W
        const carLenWu = 120 * CAR_SCALE;
        if (Math.abs(carLenWu - 2.4 * W) > 0.5) {
          violations.push(`Car length ${carLenWu.toFixed(2)} != 2.4*W`);
        }

        // (d) Drift containment & geometry across all 5 viewports + 125% zoom
        const checkVps: [number, number, string][] = [
          [1366, 650, '1366x650'],
          [1536, 730, '1536x730'],
          [1920, 1080, '1920x1080'],
          [768, 1024, '768x1024'],
          [360, 740, '360x740'],
          [Math.round(1366 / 1.25), Math.round(650 / 1.25), '1366x650@125%'],
        ];
        const vpReport: string[] = [];
        for (const [tvw, tvh, lbl] of checkVps) {
          const f2 = selectBestCircuitOrientation(tvw, tvh, null, null);
          const z2 = fitScaleForBounds(tvw, tvh, f2.bounds, f2.isPortrait, f2.circuitShrinkPct);
          const scY2 = getFitScreenCenterY(tvh, f2.isPortrait);
          const db = f2.driftBoxScreen;
          let outCount = 0;
          for (const pt of f2.drift.samples) {
            const sx = tvw / 2 + (pt.x - f2.cx) * z2;
            const sy = scY2 + (pt.y - f2.cy) * z2;
            if (sx < tvw * 0.04 || sx > tvw * 0.96 || sy < tvh * 0.04 || sy > tvh * 0.96) outCount++;
            if (sx < db.left - 2 || sx > db.right + 2 || sy < db.top - 2 || sy > db.bottom + 2) outCount++;
          }
          if (outCount > 0) violations.push(`${lbl}: ${outCount} drift samples outside DRIFT BOX / 4% padding`);
          vpReport.push(`${lbl}: slide=${(f2.drift.totalLen / LC).toFixed(2)}Lc (${(f2.drift.totalLen * z2).toFixed(0)}px) cross=${f2.drift.crossings} fb=${f2.drift.solver.fallbackUsed}`);
        }

        const dInfo = fit.drift;
        if (dInfo.minRadiusLc < 2.1 || dInfo.maxRadiusLc > 3.8) {
          violations.push(`Drift radius [${dInfo.minRadiusLc.toFixed(2)}, ${dInfo.maxRadiusLc.toFixed(2)}] out of range`);
        }
        if (dInfo.turnDeg < 90 || dInfo.turnDeg > 110) {
          violations.push(`Drift turn ${dInfo.turnDeg}° outside [90, 110]`);
        }
        if (dInfo.signChanges !== 1 || dInfo.flickChangeU < 0.88) {
          violations.push(`Curvature signChanges=${dInfo.signChanges} at u=${dInfo.flickChangeU.toFixed(2)}`);
        }
        const rlLc = md.rearLeftLen / LC;
        const rrLc = md.rearRightLen / LC;
        if (Math.min(rlLc, rrLc) < 4.0 || Math.max(rlLc, rrLc) > 6.5) {
          violations.push(`Rear mark lengths [${rlLc.toFixed(2)}, ${rrLc.toFixed(2)}] Lc out of range`);
        }

        let peakBeta = 0;
        for (let k = 0; k <= 100; k++) {
          peakBeta = Math.max(peakBeta, Math.abs(evaluateDriftV3(k / 100, dInfo.turnDir).betaDeg));
        }
        const restBeta = Math.abs(evaluateDriftV3(1, dInfo.turnDir).betaDeg);
        if (peakBeta < 44 || peakBeta > 52) violations.push(`Peak beta ${peakBeta.toFixed(1)}° outside [44, 52]`);
        if (restBeta < 26 || restBeta > 32) violations.push(`Rest beta ${restBeta.toFixed(1)}° outside [26, 32]`);

        // (e) Marks continuity, front alpha <= 0.5 * rear alpha
        let maxGap = 0;
        for (let i = 1; i < md.rearLeft.length; i++) {
          const g = Math.hypot(md.rearLeft[i].x - md.rearLeft[i - 1].x, md.rearLeft[i].y - md.rearLeft[i - 1].y);
          if (g > maxGap) maxGap = g;
        }
        if (maxGap > 0.04 * LC * 1.25) {
          violations.push(`Rear mark gap ${maxGap.toFixed(2)} > 1.25 * spacing`);
        }
        const maxFrontA = Math.max(0, ...md.frontLeft.map(s => s.alpha));
        const maxRearA = Math.max(0.01, ...md.rearLeft.map(s => s.alpha));
        if (maxFrontA > 0.5 * maxRearA + 0.02) {
          violations.push(`Front alpha ${maxFrontA.toFixed(2)} > 0.5 * rear (${(0.5 * maxRearA).toFixed(2)})`);
        }

        // (f) Smoke puff count check at t = 9.3, 9.6, 9.9, 10.2
        for (const tSm of [9.3, 9.6, 9.9, 10.2]) {
          let activePuffs = 0;
          const lt = T.SMOKE_LIFETIME;
          for (let i = 0; i < SMOKE_POOL_SIZE; i++) {
            const seed = i * (lt / SMOKE_POOL_SIZE);
            const phase = ((tSm - T.LAP_START + seed) % lt) / lt;
            const birthT = tSm - phase * lt;
            if (birthT >= T.DRIFT_START && birthT <= T.DRIFT_END) {
              const tauD = clamp((birthT - T.DRIFT_START) / (T.DRIFT_END - T.DRIFT_START), 0, 1);
              const { slipNorm } = evaluateDriftV3(tauD, dInfo.turnDir);
              const a = 0.28 * Math.max(0.45, slipNorm) * (1 - phase);
              if (a > 0.05) activePuffs++;
            }
          }
          if (activePuffs < 8) violations.push(`t=${tSm}: only ${activePuffs} smoke puffs with alpha > 0.05 (need >= 8)`);
        }

        // (g) Reveal, line dim, glow, status contrast, overflow
        if (computeTrackLineOpacities(10.25).core < 0.99) violations.push('Reveal beat not at full opacity');
        if (computeTrackLineOpacities(T.LINE_FADE_END).core > 1e-4) violations.push('Line not faded by 11.90s');
        if (contrastRatio('#9AA0AA', '#0A0D12') < 4.5) violations.push('Status contrast < 4.5:1');
        if (document.documentElement.scrollWidth > window.innerWidth) violations.push('Horizontal overflow');

        // (h) Car fade-out (10.70..11.60), light pool (10.80..11.40), marks (11.00..12.20), smoke/wisp, hierarchy & final hold
        let prevCarOp = computeCarFade(10.80).opacity;
        for (let t = 10.80; t <= T.TOTAL + 1e-6; t += 0.05) {
          const cf = computeCarFade(t);
          if (cf.opacity > prevCarOp + 1e-6) {
            violations.push(`t=${t.toFixed(2)}: car opacity increased (${prevCarOp.toFixed(3)} -> ${cf.opacity.toFixed(3)})`);
          }
          prevCarOp = cf.opacity;
          if (t >= CAR_FADE_END && (cf.opacity > 1e-4 || cf.visible)) {
            violations.push(`t=${t.toFixed(2)}: car not hidden after 11.60 (op=${cf.opacity.toFixed(3)}, visible=${cf.visible})`);
          }
          if (t >= LIGHT_POOL_FADE_END) {
            const lp = computeLightPoolState(t, true);
            if (lp.opacity > 1e-4 || lp.visible) {
              violations.push(`t=${t.toFixed(2)}: light pool not hidden after 11.40`);
            }
          }
          if (t >= MARKS_FADE_END) {
            const mf = computeMarksFade(t);
            if (mf.frontAlpha > 1e-4 || mf.rearAlpha > 1e-4 || mf.visible) {
              violations.push(`t=${t.toFixed(2)}: marks not cleared/hidden after 12.20`);
            }
          }
          if (t >= MARKS_FADE_END && t <= T.DRIFT_END + T.SMOKE_LIFETIME) {
            violations.push(`t=${t.toFixed(2)}: smoke still alive after 12.20`);
          }
        }
        const firstFillStart = T.NAME_START + 0.35;
        if (computeCarFade(firstFillStart).opacity > 0.50 + 1e-4) {
          violations.push(`Hierarchy: car opacity ${computeCarFade(firstFillStart).opacity.toFixed(3)} > 0.50 at first letter fill (t=${firstFillStart.toFixed(2)})`);
        }
        // Final hold (12.60..15.00): only non-text allowed are color field, bloom, floodlights, grain
        for (const tHold of [12.60, 13.50, 14.90]) {
          const cf = computeCarFade(tHold);
          const lp = computeLightPoolState(tHold, true);
          const mf = computeMarksFade(tHold);
          const tlOp = computeTrackLineOpacities(tHold);
          if (cf.visible || lp.visible || mf.visible || tlOp.core > 1e-4 || tHold < T.DRIFT_END + T.SMOKE_LIFETIME) {
            violations.push(`t=${tHold.toFixed(2)}: drift artifact still visible in final hold`);
          }
        }

        const summary = [
          `Follow car=${(followCarFracRef.current * 100).toFixed(0)}% vw (${(followCarFracRef.current * vw).toFixed(0)}px) | CarLc=${LC.toFixed(1)}wu (2.4×W)`,
          `Drift: R=[${dInfo.minRadiusLc.toFixed(2)},${dInfo.maxRadiusLc.toFixed(2)}]Lc turn=${dInfo.turnDeg}° flick=${dInfo.flickDeg}° rearMarks=[${rlLc.toFixed(2)},${rrLc.toFixed(2)}]Lc cross=${dInfo.crossings} fb=${dInfo.solver.fallbackUsed}`,
          `Pose: peakBeta=${peakBeta.toFixed(1)}° restBeta=${restBeta.toFixed(1)}° | MaxStampGap=${(maxGap / LC).toFixed(3)}Lc`,
          ...vpReport,
        ].join('\n');

        return violations.length === 0
          ? `PASS — 0 violations in ${steps} steps\n${summary}`
          : `FAIL — ${violations.length} violation(s):\n${violations.slice(0, 20).join('\n')}\n${summary}`;
      };

      (window as unknown as Record<string, unknown>).__introPerf = () => {
        const times = frameTimesRef.current;
        if (!times.length) return { error: 'No data — add ?introPerf=1 and play the intro.' };
        const sorted = [...times].sort((a, b) => a - b);
        const p50 = sorted[Math.floor(sorted.length * 0.50)];
        const p95 = sorted[Math.floor(sorted.length * 0.95)];
        const p99 = sorted[Math.floor(sorted.length * 0.99)];
        return {
          frames: times.length,
          p50: +p50.toFixed(2),
          p95: +p95.toFixed(2),
          p99: +p99.toFixed(2),
          over24: times.filter(t => t > 24).length,
          over50: times.filter(t => t > 50).length,
          longFrames: longFramesRef.current,
        };
      };
    }
  }, [isReady, computeSpotlight]);

  // ─── Finish handler ────────────────────────────────────────────────────────
  const handleFinish = useCallback(() => {
    isDoneRef.current = true;
    document.documentElement.classList.add('intro-done');
    document.body.style.overflow = '';
    setIsDone(true);
  }, []);

  const checkDone = useCallback((tSec: number) => {
    return tSec >= exitStartRef.current + T.EXIT_DURATION;
  }, []);

  // ─── Skip handler ──────────────────────────────────────────────────────────
  const jumpToRef = useRef<(t: number) => void>(() => {});
  const handleSkip = useCallback(() => {
    exitStartRef.current = prevTRef.current;
    jumpToRef.current(prevTRef.current);
  }, []);

  // ─── Keyboard handler ──────────────────────────────────────────────────────
  useEffect(() => {
    if (isDone) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleSkip();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isDone, handleSkip]);

  // ─── Resize handler ────────────────────────────────────────────────────────
  useEffect(() => {
    const onResize = () => {
      const canvas = checkerCanvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(window.innerWidth * dpr);
        canvas.height = Math.round(window.innerHeight * dpr);
        canvas.style.width = `${window.innerWidth}px`;
        canvas.style.height = `${window.innerHeight}px`;
      }
      marksCacheKeyRef.current = '';
      computeSpotlight();
      measureHelloMetrics();
      rebuildTrackAndRoute();
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, [computeSpotlight, measureHelloMetrics, rebuildTrackAndRoute]);

  // ─── Draw all-4-tire marks & braking lines on DPR-aware canvas ─────────────
  const drawMarksCanvas = useCallback(
    (
      pBrake: number,
      tauDrift: number,
      txCam: number,
      tyCam: number,
      z: number,
      rollDeg: number,
      shakeX: number,
      shakeY: number,
      dark: boolean,
      frontFadeAlpha = 1,
      rearFadeAlpha = 1,
    ) => {
      const canvas = marksCanvasRef.current;
      const md = marksDataRef.current;
      if (!canvas || !md) return;

      const visible = (pBrake > 0 || tauDrift > 0) && (frontFadeAlpha > 0.001 || rearFadeAlpha > 0.001);
      const key = `${visible ? 1 : 0}|${pBrake.toFixed(3)}|${tauDrift.toFixed(3)}|${frontFadeAlpha.toFixed(3)}|${rearFadeAlpha.toFixed(3)}|${txCam.toFixed(1)}|${tyCam.toFixed(1)}|${z.toFixed(3)}|${rollDeg.toFixed(2)}|${shakeX.toFixed(1)}|${dark ? 1 : 0}`;
      if (key === marksCacheKeyRef.current) return;
      marksCacheKeyRef.current = key;

      if (!visible) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
        canvas.style.display = 'none';
        return;
      }

      canvas.style.display = '';
      const dpr = window.devicePixelRatio || 1;
      const vw = window.innerWidth || 1366;
      const vh = window.innerHeight || 650;
      const targetW = Math.round(vw * dpr);
      const targetH = Math.round(vh * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        canvas.style.width = `${vw}px`;
        canvas.style.height = `${vh}px`;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.scale(dpr, dpr);
      ctx.save();
      ctx.translate(txCam + shakeX, tyCam + shakeY);
      if (rollDeg !== 0) ctx.rotate((rollDeg * Math.PI) / 180);
      ctx.scale(z, z);

      // 1. Short thin braking lines over last 0.8 * Lc before slide
      if (pBrake > 0 && rearFadeAlpha > 0.001) {
        const drawBrake = (pts: [number, number][]) => {
          const n = Math.floor(pBrake * (pts.length - 1));
          if (n < 1) return;
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i <= n; i++) ctx.lineTo(pts[i][0], pts[i][1]);
          ctx.strokeStyle = '#06080B';
          ctx.globalAlpha = 0.30 * rearFadeAlpha;
          ctx.lineWidth = 0.03 * LC;
          ctx.lineCap = 'round';
          ctx.stroke();
        };
        drawBrake(md.brakeLeft);
        drawBrake(md.brakeRight);
      }

      // 2. 4-tire continuous rubber stamps (rim -> soft wide -> core)
      if (tauDrift > 0) {
        const drawTire = (stamps: TireStamp[], fadeMult: number) => {
          if (fadeMult <= 0.001) return;
          if (dark) {
            ctx.fillStyle = '#FFFFFF';
            for (let i = 0; i < stamps.length; i++) {
              const st = stamps[i];
              if (st.tau > tauDrift) break;
              ctx.globalAlpha = 0.10 * Math.min(1, st.alpha * 1.2) * fadeMult;
              ctx.beginPath();
              ctx.arc(st.x, st.y, st.radius + 1 / z, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          // Soft wide pass
          ctx.fillStyle = '#06080B';
          for (let i = 0; i < stamps.length; i++) {
            const st = stamps[i];
            if (st.tau > tauDrift) break;
            ctx.globalAlpha = st.alpha * 0.25 * fadeMult;
            ctx.beginPath();
            ctx.arc(st.x, st.y, st.radius * 1.6, 0, Math.PI * 2);
            ctx.fill();
          }
          // Core pass
          for (let i = 0; i < stamps.length; i++) {
            const st = stamps[i];
            if (st.tau > tauDrift) break;
            ctx.globalAlpha = st.alpha * fadeMult;
            ctx.beginPath();
            ctx.arc(st.x, st.y, st.radius, 0, Math.PI * 2);
            ctx.fill();
          }
        };

        drawTire(md.rearLeft, rearFadeAlpha);
        drawTire(md.rearRight, rearFadeAlpha);
        drawTire(md.frontLeft, frontFadeAlpha);
        drawTire(md.frontRight, frontFadeAlpha);
      }

      ctx.restore();
    },
    [],
  );

  // ─── Reduced-motion fallback ───────────────────────────────────────────────
  useEffect(() => {
    if (!reducedMotion || !isReady || isDone) return;
    if (lineOpacityRef.current) lineOpacityRef.current.style.opacity = '0';
    if (carOpacityRef.current) carOpacityRef.current.style.opacity = '1';
    if (carFadeRef.current) {
      carFadeRef.current.style.opacity = '0';
      carFadeRef.current.style.display = 'none';
    }
    if (lightPoolRef.current) {
      lightPoolRef.current.style.opacity = '0';
      lightPoolRef.current.style.display = 'none';
    }
    smokeRefs.current.forEach(c => { if (c) c.style.display = 'none'; });
    drawMarksCanvas(0, 0, 0, 0, 1, 0, 0, 0, isDark(), 0, 0);

    greetSlotRefs.current.forEach(el => { if (el) el.style.display = 'none'; });
    if (helloElRef.current) {
      const hm = helloMetricsRef.current;
      helloElRef.current.style.opacity = '1';
      helloElRef.current.style.transform = `translate3d(${hm.dockLeft.toFixed(2)}px,${hm.dockTop.toFixed(2)}px,0) scale(${hm.targetScale.toFixed(5)})`;
    }
    if (greetDockedRef.current) greetDockedRef.current.style.opacity = '1';
    if (greetImRef.current) greetImRef.current.style.opacity = '1';

    NAME_LAYOUT.items.forEach((_, idx) => {
      const g = letterGroupRefs.current[idx];
      const p = letterPathRefs.current[idx];
      if (g) g.setAttribute('transform', 'translate(0,0) scale(1)');
      if (p) {
        p.setAttribute('fill', 'var(--text)');
        p.setAttribute('stroke-opacity', '0');
      }
    });
    if (roleLineRef.current) {
      roleLineRef.current.style.opacity = '1';
      roleLineRef.current.style.transform = 'translateY(0)';
      roleLineRef.current.style.letterSpacing = '0.08em';
    }
    if (nameBloomRef.current) {
      nameBloomRef.current.style.opacity = '0.45';
      nameBloomRef.current.style.transform = 'scale(1)';
    }

    const tHold = window.setTimeout(() => {
      handleFinish();
    }, 1000);
    return () => clearTimeout(tHold);
  }, [reducedMotion, isReady, isDone, handleFinish, drawMarksCanvas]);

  // ─── Checkered canvas helper ───────────────────────────────────────────────
  function drawCheckerCanvas(canvas: HTMLCanvasElement, tSec: number, exitStart: number) {
    const dpr = window.devicePixelRatio || 1;
    const W2 = window.innerWidth || 1366;
    const H2 = window.innerHeight || 650;
    if (canvas.width !== Math.round(W2 * dpr) || canvas.height !== Math.round(H2 * dpr)) {
      canvas.width = Math.round(W2 * dpr);
      canvas.height = Math.round(H2 * dpr);
      canvas.style.width = `${W2}px`;
      canvas.style.height = `${H2}px`;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(dpr, dpr);

    const tileSize = clamp(W2 * 0.05, 48, 72);
    const cols = Math.ceil(W2 / tileSize) + 1;
    const rows = Math.ceil(H2 / tileSize) + 1;
    const totalDiag = cols + rows;
    const waveDur = 0.25;
    const tileDur = 0.15;
    const tLocal = tSec - exitStart;
    const tMid = T.EXIT_DURATION / 2;

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const diag = col + row;
        const delay = (diag / totalDiag) * waveDur;
        ctx.fillStyle = (col + row) % 2 === 0 ? TILE_COLOR_DARK : TILE_COLOR_LIGHT;
        let scale = 0;
        if (tLocal < tMid) {
          const lt = tLocal - delay;
          if (lt >= 0) scale = clamp(easeOut(lt / tileDur), 0, 1);
        } else {
          const lt = tLocal - tMid - delay;
          scale = lt >= 0 ? clamp(1 - easeOut(lt / tileDur), 0, 1) : 1;
        }
        if (scale <= 0) continue;
        const cx = (col + 0.5) * tileSize;
        const cy = (row + 0.5) * tileSize;
        const half = (tileSize / 2 + 0.5) * scale;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillRect(-half, -half, half * 2, half * 2);
        ctx.restore();
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ─── Master tick ───────────────────────────────────────────────────────────
  const handleTick = useCallback((tSec: number) => {
    if (perfEnabledRef.current) {
      const now = performance.now();
      if (lastPerfNowRef.current > 0) {
        const dur = now - lastPerfNowRef.current;
        frameTimesRef.current.push(dur);
        if (dur > 24) {
          longFramesRef.current.push({ t: +tSec.toFixed(3), stage: prevStageRef.current, dur: +dur.toFixed(2) });
        }
      }
      lastPerfNowRef.current = now;
    }

    const dt = Math.max(0, tSec - prevTRef.current);
    prevTRef.current = tSec;
    const expK = dt > 0 ? 1 - Math.exp(-dt * 10) : 0.15;

    const exitStart = exitStartRef.current;
    const stage = getStage(tSec, exitStart);
    if (stage !== prevStageRef.current) {
      prevStageRef.current = stage;
      rootRef.current?.setAttribute('data-stage', stage);
    }

    const viewW = window.innerWidth || 1366;
    const viewH = window.innerHeight || 650;
    const dark = isDark();
    const trackHex = dark ? '#FF7A1A' : '#E8630A';
    const textHex = dark ? '#E6EAF0' : '#14181F';

    const table = routeTableRef.current;
    const fit = fitRef.current;
    const trackLen = trackLengthRef.current;
    const arcLen = exitArcLengthRef.current;
    const slideLen = slideLengthRef.current;
    const prerollDist = prerollDistRef.current;

    // ── 1. World fade-in ─────────────────────────────────────────────────────
    const pWorld = tSec < T.WORLD_FADE_IN_START ? 0
      : tSec >= T.WORLD_FADE_IN_END ? 1
      : linearProgress(tSec, T.WORLD_FADE_IN_START, T.WORLD_FADE_IN_END);
    if (lineOpacityRef.current) lineOpacityRef.current.style.opacity = `${pWorld}`;
    if (carOpacityRef.current) carOpacityRef.current.style.opacity = `${pWorld}`;

    // ── 2. Greetings 0..2 & single Hello (3) with FLIP dock ──────────────────
    if (FLAGS.greetingStage) {
      for (let gi = 0; gi < 3; gi++) {
        const slotEl = greetSlotRefs.current[gi];
        if (!slotEl) continue;
        const w = greetWindow(gi);
        if (tSec < w.enterStart || tSec >= w.exitEnd) {
          slotEl.style.display = 'none';
          continue;
        }
        slotEl.style.display = 'flex';
        const letters = greetLetterRefs.current[gi];
        const nLetters = letters.length;
        const riseDur = Math.max(0.12, T.GREET_ENTER_DUR - Math.max(0, nLetters - 1) * T.GREET_LETTER_STAGGER_IN);
        const exitDur = Math.max(0.10, T.GREET_EXIT_DUR - Math.max(0, nLetters - 1) * T.GREET_LETTER_STAGGER_OUT);

        for (let li = 0; li < nLetters; li++) {
          const span = letters[li];
          if (!span) continue;
          if (tSec < w.exitStart) {
            const lStart = w.enterStart + li * T.GREET_LETTER_STAGGER_IN;
            const pRise = clamp((tSec - lStart) / riseDur, 0, 1);
            const eased = easeOut(pRise);
            const rise = (1 - eased) * 115;
            const pFill = clamp((tSec - (lStart + riseDur * 0.45)) / (riseDur * 0.55), 0, 1);
            span.style.transform = `translateY(${rise.toFixed(2)}%)`;
            span.style.color = pFill >= 1 ? 'var(--text)' : 'var(--accent)';
            span.style.opacity = '1';
          } else {
            const lStart = w.exitStart + li * T.GREET_LETTER_STAGGER_OUT;
            const pExit = clamp((tSec - lStart) / exitDur, 0, 1);
            const eased = easeOut(pExit);
            span.style.transform = `translateY(${(-115 * eased).toFixed(2)}%)`;
            span.style.color = 'var(--text)';
            span.style.opacity = `${1 - eased}`;
          }
        }
      }

      const helloEl = helloElRef.current;
      if (helloEl) {
        if (tSec < T.GREET4_START) {
          helloEl.style.opacity = '0';
          helloEl.style.visibility = 'hidden';
        } else {
          helloEl.style.visibility = 'visible';
          helloEl.style.opacity = '1';
          if (!helloMetricsRef.current.measured) measureHelloMetrics();
          const hm = helloMetricsRef.current;
          const centerX = (viewW - hm.srcW) / 2;
          const centerY = (viewH - hm.srcH) / 2;
          const pDock = tSec < T.DOCK_START ? 0
            : tSec >= T.DOCK_END ? 1
            : smootherstep((tSec - T.DOCK_START) / (T.DOCK_END - T.DOCK_START));

          const curX = lerp(centerX, hm.dockLeft, pDock);
          const curY = lerp(centerY, hm.dockTop, pDock);
          const curScale = lerp(1, hm.targetScale, pDock);
          helloEl.style.transform = `translate3d(${curX.toFixed(2)}px,${curY.toFixed(2)}px,0) scale(${curScale.toFixed(5)})`;

          const hLetters = greetLetterRefs.current[3];
          const nH = hLetters.length;
          const riseDurH = Math.max(0.12, T.GREET_ENTER_DUR - Math.max(0, nH - 1) * T.GREET_LETTER_STAGGER_IN);
          for (let li = 0; li < nH; li++) {
            const span = hLetters[li];
            if (!span) continue;
            const lStart = T.GREET4_START + li * T.GREET_LETTER_STAGGER_IN;
            const pRise = clamp((tSec - lStart) / riseDurH, 0, 1);
            const eased = easeOut(pRise);
            const rise = (1 - eased) * 115;
            const pFill = clamp((tSec - (lStart + riseDurH * 0.45)) / (riseDurH * 0.55), 0, 1);
            span.style.transform = `translateY(${rise.toFixed(2)}%)`;
            span.style.color = pFill >= 1 ? 'var(--text)' : 'var(--accent)';
            span.style.opacity = '1';
          }
        }
      }

      const dockedEl = greetDockedRef.current;
      const imEl = greetImRef.current;
      if (dockedEl && imEl) {
        if (tSec >= T.DOCK_END) {
          dockedEl.style.opacity = '1';
          const pIm = clamp((tSec - T.DOCK_END) / 0.3, 0, 1);
          imEl.style.opacity = `${easeOut(pIm)}`;
        } else {
          dockedEl.style.opacity = '0';
          imEl.style.opacity = '0';
        }
      }
    }

    // ── 3. Car world position & C-shaped drift pose (48° -> 28°) ─────────────
    let carX = fit ? fit.sfX : 500;
    let carY = fit ? fit.sfY : 380;
    let carAngle = fit ? fit.sfAngleDeg : 180;
    let curvDegS = 0;

    if (table && fit) {
      if (tSec < T.DRIFT_START) {
        const d = routeDistFromStrip(tSec, trackLen, arcLen, slideLen, prerollDist);
        const pt = routeSample(table, routeTableFracFromDist(d, trackLen, arcLen, slideLen, prerollDist));
        const gh = gaussHead(table, tSec, trackLen, arcLen, slideLen, prerollDist);
        carX = pt.x;
        carY = pt.y;
        carAngle = gh.angleDeg;
        curvDegS = gh.curvDegS;
      } else {
        const tauDrift = clamp((tSec - T.DRIFT_START) / (T.DRIFT_END - T.DRIFT_START), 0, 1);
        const { distFrac, betaDeg, wobbleDeg } = evaluateDriftV3(tauDrift, fit.drift.turnDir);
        const pt = sampleSlide(fit.drift, distFrac);
        carX = pt.x;
        carY = pt.y;
        carAngle = pt.angleDeg + betaDeg + (reducedMotion ? 0 : wobbleDeg);
      }
    }

    // ── 4. Parallax (name max 12px) ──────────────────────────────────────────
    const postNameActive = tSec >= T.NAME_END && stage !== 'out' && stage !== 'done';
    if (hasFinePointer() && postNameActive && pointer.inside && !reducedMotion) {
      const nx = viewW > 0 ? pointer.rawX / viewW - 0.5 : 0;
      const ny = viewH > 0 ? pointer.rawY / viewH - 0.5 : 0;
      const tb = { x: nx * 40, y: ny * 40 };
      const tf = { x: nx * 20, y: ny * 20 };
      const tn = { x: clamp(nx * 24, -12, 12), y: clamp(ny * 24, -12, 12) };
      parBlobRef.current.x += (tb.x - parBlobRef.current.x) * expK;
      parBlobRef.current.y += (tb.y - parBlobRef.current.y) * expK;
      parFloodRef.current.x += (tf.x - parFloodRef.current.x) * expK;
      parFloodRef.current.y += (tf.y - parFloodRef.current.y) * expK;
      parNameRef.current.x += (tn.x - parNameRef.current.x) * expK;
      parNameRef.current.y += (tn.y - parNameRef.current.y) * expK;
    } else {
      const dk = expK * 0.5;
      parBlobRef.current.x *= 1 - dk;
      parBlobRef.current.y *= 1 - dk;
      parFloodRef.current.x *= 1 - dk;
      parFloodRef.current.y *= 1 - dk;
      parNameRef.current.x *= 1 - dk;
      parNameRef.current.y *= 1 - dk;
    }

    // ── 5. Exact-centered follow camera -> pull-back -> reveal ───────────────
    let screenCarX = viewW / 2;
    let screenCarY = viewH / 2;
    let curZ = 1;
    let txCam = 0, tyCam = 0, rollDeg = 0, shakeX = 0, shakeY = 0;

    if (fit) {
      const cam = computeCamV3(
        tSec,
        carX,
        carY,
        curvDegS,
        viewW,
        viewH,
        followCarFracRef.current,
        0,
        0,
        fit.bounds,
        fit.isPortrait,
        reducedMotion,
        fit.circuitShrinkPct,
      );

      curZ = cam.z;
      txCam = viewW / 2 - cam.cx * curZ;
      tyCam = cam.screenCenterY - cam.cy * curZ;
      rollDeg = cam.rollDeg;
      shakeX = cam.shakeX;
      shakeY = cam.shakeY;

      const worldTf = `translate3d(${(txCam + shakeX).toFixed(3)}px,${(tyCam + shakeY).toFixed(3)}px,0) rotate(${rollDeg.toFixed(3)}deg) scale(${curZ.toFixed(5)})`;
      if (worldLineGroupRef.current) worldLineGroupRef.current.style.transform = worldTf;
      if (worldCarGroupRef.current) worldCarGroupRef.current.style.transform = worldTf;

      screenCarX = carX * curZ + txCam + shakeX;
      screenCarY = carY * curZ + tyCam + shakeY;
    }

    // ── 6. Car SVG transform, fade-out & light pool ──────────────────────────
    const carFade = computeCarFade(tSec);
    if (carMoveRef.current && carRotateRef.current) {
      carMoveRef.current.setAttribute('transform', `translate(${carX.toFixed(3)},${carY.toFixed(3)})`);
      carRotateRef.current.setAttribute(
        'transform',
        `rotate(${carAngle.toFixed(3)}) scale(${carFade.scale.toFixed(4)})`,
      );
    }
    if (carFadeRef.current) {
      carFadeRef.current.style.opacity = `${carFade.opacity.toFixed(3)}`;
      carFadeRef.current.style.display = carFade.visible ? '' : 'none';
    }
    const poolState = computeLightPoolState(tSec, dark);
    if (lightPoolRef.current) {
      lightPoolRef.current.style.opacity = `${poolState.opacity.toFixed(3)}`;
      lightPoolRef.current.style.display = poolState.visible ? '' : 'none';
    }

    // ── 7. Glowing orange line (painting begins at strip, pre-roll unpainted) ─
    const carDistFromStrip = routeDistFromStrip(tSec, trackLen, arcLen, slideLen, prerollDist);
    const paintDistance = Math.max(0, carDistFromStrip - REAR_AXLE_DIST);
    const mainPainted = clamp(paintDistance, 0, trackLen);
    const dashOffset = (trackLen - mainPainted).toFixed(2);
    const { core: lineCoreOp, halo: lineHaloOp } = computeTrackLineOpacities(tSec);
    const breath = reducedMotion ? 1 : 1 + 0.08 * Math.sin(tSec * ((2 * Math.PI) / 2.4));

    if (trackLineGroupRef.current) {
      trackLineGroupRef.current.style.visibility = mainPainted > 0 && lineCoreOp > 0 ? '' : 'hidden';
    }
    const coreWidthWu = Math.min(8 / curZ, Math.max(2.5 / curZ, 0.12 * W));
    if (trackCoreRef.current) {
      trackCoreRef.current.style.strokeDashoffset = dashOffset;
      trackCoreRef.current.style.strokeWidth = `${coreWidthWu.toFixed(3)}`;
      trackCoreRef.current.style.opacity = `${lineCoreOp.toFixed(3)}`;
    }
    if (trackHighlightRef.current) {
      trackHighlightRef.current.style.strokeDashoffset = dashOffset;
      trackHighlightRef.current.style.strokeWidth = `${(coreWidthWu * 0.38).toFixed(3)}`;
      trackHighlightRef.current.style.opacity = `${(0.85 * lineCoreOp).toFixed(3)}`;
    }
    const alphas = dark ? HALO_ALPHAS_DARK : HALO_ALPHAS_LIGHT;
    for (let i = 0; i < HALO_COUNT; i++) {
      const hEl = trackHaloRefs.current[i];
      if (!hEl) continue;
      hEl.style.strokeDashoffset = dashOffset;
      hEl.style.opacity = `${(alphas[i] * lineHaloOp * breath).toFixed(3)}`;
    }
    if (sfGroupRef.current) sfGroupRef.current.style.opacity = `${lineCoreOp.toFixed(3)}`;

    // ── 8. 4-tire rubber marks & braking lines on canvas ─────────────────────
    const arcDist = clamp(carDistFromStrip - trackLen, 0, arcLen);
    const brakeStartDist = Math.max(0, arcLen - 0.8 * LC);
    const pBrake = arcDist <= brakeStartDist ? 0 : clamp((arcDist - brakeStartDist) / (0.8 * LC), 0, 1);
    const tauDrift = tSec < T.DRIFT_START ? 0 : tSec >= T.DRIFT_END ? 1 : (tSec - T.DRIFT_START) / (T.DRIFT_END - T.DRIFT_START);
    const marksFade = computeMarksFade(tSec);
    drawMarksCanvas(pBrake, tauDrift, txCam, tyCam, curZ, rollDeg, shakeX, shakeY, dark, marksFade.frontAlpha, marksFade.rearAlpha);

    // ── 9. Trail dots ────────────────────────────────────────────────────────
    const trackEl = trackPathRef.current;
    const trailEl = trailRef.current;
    if (trailEl && trackEl && table && tSec >= T.LAP_START && tSec < T.DRIFT_END) {
      const offsets = [18, 32, 48, 66, 86];
      const circles = trailEl.children;
      for (let i = 0; i < circles.length; i++) {
        const circle = circles[i] as SVGCircleElement;
        const d = carDistFromStrip - offsets[i];
        if (d > 0 && d <= trackLen) {
          try {
            const pt = trackEl.getPointAtLength(d);
            circle.setAttribute('cx', `${pt.x}`);
            circle.setAttribute('cy', `${pt.y}`);
            circle.style.display = '';
          } catch {
            circle.style.display = 'none';
          }
        } else {
          circle.style.display = 'none';
        }
      }
    } else if (trailEl) {
      Array.from(trailEl.children).forEach(c => ((c as SVGElement).style.display = 'none'));
    }

    // ── 10. Brake light & glow ───────────────────────────────────────────────
    const brakeEl = brakeLightRef.current;
    let brake = 0.25;
    if (tSec >= T.LAP_START && tSec < T.EXIT_ARC_START && table) {
      brake = lerp(0.25, 0.9, clamp(Math.abs(curvDegS) / 140, 0, 1));
    } else if (tSec >= T.EXIT_ARC_START && tSec < T.DRIFT_START) {
      brake = 0.80;
    } else if (tSec >= T.DRIFT_START && tSec <= T.DRIFT_END) {
      brake = 1.0;
    }
    if (brakeEl) brakeEl.style.setProperty('--brake', `${brake.toFixed(3)}`);
    if (brakeGlowRef.current) {
      brakeGlowRef.current.style.opacity = `${clamp((brake - 0.35) * 1.2, 0, 0.85).toFixed(3)}`;
    }

    // ── 11. 32-puff smoke (0.06 -> 0.40 * Lc, peak 0.28/0.34, 1.0 s) ─────────
    const smokePool = smokeRefs.current;
    if (trackEl && tSec >= T.LAP_START && tSec < T.DRIFT_END + T.SMOKE_LIFETIME && !reducedMotion && table && fit) {
      const lt = T.SMOKE_LIFETIME;
      const halfTrack = (19 / 48) * CAR_WIDTH;

      for (let i = 0; i < smokePool.length; i++) {
        const circle = smokePool[i];
        if (!circle) continue;
        const seed = i * (lt / smokePool.length);
        const phase = ((tSec - T.LAP_START + seed) % lt) / lt;
        const birthT = tSec - phase * lt;

        if (birthT < T.LAP_START || birthT > T.DRIFT_END) {
          circle.style.display = 'none';
          continue;
        }

        const inDrift = birthT >= T.DRIFT_START && birthT <= T.DRIFT_END;
        const windX = 0.24 * LC * phase;
        const windY = -0.14 * LC * phase;

        if (inDrift) {
          const tauD = clamp((birthT - T.DRIFT_START) / (T.DRIFT_END - T.DRIFT_START), 0, 1);
          const { distFrac, betaDeg, slipNorm } = evaluateDriftV3(tauD, fit.drift.turnDir);
          const pt = sampleSlide(fit.drift, distFrac);
          const rad = ((pt.angleDeg + betaDeg) * Math.PI) / 180;
          const side = i % 2 === 0 ? -halfTrack : halfTrack;
          const wx = pt.x - REAR_AXLE_DIST * Math.cos(rad) - side * Math.sin(rad) + windX;
          const wy = pt.y - REAR_AXLE_DIST * Math.sin(rad) + side * Math.cos(rad) + windY;
          circle.setAttribute('cx', `${wx.toFixed(2)}`);
          circle.setAttribute('cy', `${wy.toFixed(2)}`);
          circle.setAttribute('r', `${lerp(0.03 * LC, 0.20 * LC, easeOut(phase)).toFixed(2)}`);
          const peakSmoke = dark ? 0.28 : 0.34;
          const alpha = peakSmoke * Math.max(0.45, slipNorm) * (1 - phase);
          circle.style.opacity = `${alpha.toFixed(3)}`;
          circle.style.display = '';
        } else if (birthT < T.EXIT_ARC_START) {
          const dB = routeDistFromStrip(birthT, trackLen, arcLen, slideLen, prerollDist);
          const birthPt = routeSample(table, routeTableFracFromDist(dB, trackLen, arcLen, slideLen, prerollDist));
          const ahead = routeSample(table, routeTableFracFromDist(routeDistFromStrip(birthT + 0.04, trackLen, arcLen, slideLen, prerollDist), trackLen, arcLen, slideLen, prerollDist));
          const behind = routeSample(table, routeTableFracFromDist(routeDistFromStrip(birthT - 0.04, trackLen, arcLen, slideLen, prerollDist), trackLen, arcLen, slideLen, prerollDist));
          const dx = ahead.x - behind.x, dy = ahead.y - behind.y;
          const straight = Math.abs(dx) / (Math.hypot(dx, dy) + 0.001);
          if (straight >= 0.80) {
            circle.style.display = 'none';
            continue;
          }
          circle.setAttribute('cx', `${(birthPt.x + windX * 0.5).toFixed(2)}`);
          circle.setAttribute('cy', `${(birthPt.y + windY * 0.5).toFixed(2)}`);
          circle.setAttribute('r', `${lerp(0.03 * LC, 0.16 * LC, easeOut(phase)).toFixed(2)}`);
          circle.style.opacity = `${((dark ? 0.18 : 0.22) * (1 - phase)).toFixed(3)}`;
          circle.style.display = '';
        } else {
          circle.style.display = 'none';
        }
      }
    } else {
      smokePool.forEach(c => { if (c) c.style.display = 'none'; });
    }

    // ── 12. Three drifting color blobs & greeting vignette ───────────────────
    if (vignetteRef.current) {
      const vigFade = tSec < T.WORLD_FADE_IN_START ? 1
        : tSec >= T.WORLD_FADE_IN_END ? 0
        : 1 - linearProgress(tSec, T.WORLD_FADE_IN_START, T.WORLD_FADE_IN_END);
      vignetteRef.current.style.opacity = `${vigFade.toFixed(3)}`;
    }

    const cfEl = colorFieldRef.current;
    if (cfEl && !reducedMotion) {
      const bx = (parBlobRef.current.x / viewW) * 100;
      const by = (parBlobRef.current.y / viewH) * 100;
      const b1x = 30 + 20 * Math.sin(tSec * 0.11) + bx;
      const b1y = 25 + 15 * Math.cos(tSec * 0.09) + by;
      const b2x = 55 + 18 * Math.cos(tSec * 0.13) + bx;
      const b2y = 60 + 12 * Math.sin(tSec * 0.08) + by;
      const b3x = 75 + 15 * Math.sin(tSec * 0.07 + 1) + bx;
      const b3y = 40 + 20 * Math.cos(tSec * 0.12 + 2) + by;

      let coolAmt: number, amberAmt: number;
      if (tSec < T.WORLD_FADE_IN_START) {
        coolAmt = dark ? 0.20 : 0.18;
        amberAmt = 0.06;
      } else if (tSec < T.LAUNCH) {
        const pPrep = linearProgress(tSec, T.WORLD_FADE_IN_START, T.LAUNCH);
        coolAmt = lerp(dark ? 0.20 : 0.18, 1.0, pPrep);
        amberAmt = lerp(0.06, 0.25, pPrep);
      } else if (tSec < T.AMBER_WASH_END) {
        const pW = linearProgress(tSec, T.LAUNCH, T.AMBER_WASH_END);
        coolAmt = lerp(1.0, 0.6, pW);
        amberAmt = lerp(0.25, 1.0, pW);
      } else if (tSec < T.COLOR_SETTLE_END) {
        coolAmt = 0.6;
        amberAmt = 0.7;
      } else if (tSec < T.COLOR_FADE_END) {
        const pF = linearProgress(tSec, T.COLOR_FADE_START, T.COLOR_FADE_END);
        coolAmt = lerp(0.6, 0.15, pF);
        amberAmt = lerp(0.7, 0.15, pF);
      } else {
        coolAmt = 0.08;
        amberAmt = 0.08;
      }

      const coolC = dark
        ? `rgba(42,75,124,${(0.55 * coolAmt).toFixed(3)})`
        : `rgba(30,70,140,${(0.20 * coolAmt).toFixed(3)})`;
      const amberC = dark
        ? `rgba(255,176,32,${(0.30 * amberAmt).toFixed(3)})`
        : `rgba(180,95,6,${(0.22 * amberAmt).toFixed(3)})`;
      const mixC = dark
        ? `rgba(140,120,70,${(0.20 * (coolAmt + amberAmt) / 2).toFixed(3)})`
        : `rgba(80,100,100,${(0.12 * (coolAmt + amberAmt) / 2).toFixed(3)})`;

      cfEl.style.background = [
        `radial-gradient(circle 90vmax at ${b1x.toFixed(2)}% ${b1y.toFixed(2)}%, ${coolC}, transparent 70%)`,
        `radial-gradient(circle 90vmax at ${b2x.toFixed(2)}% ${b2y.toFixed(2)}%, ${amberC}, transparent 70%)`,
        `radial-gradient(circle 90vmax at ${b3x.toFixed(2)}% ${b3y.toFixed(2)}%, ${mixC}, transparent 70%)`,
      ].join(', ');
    }

    // ── 13. Feathered floodlights ────────────────────────────────────────────
    if (FLAGS.floodlights) {
      const floodPositions = [8, 24, 40, 60, 78];
      floodRefs.current.forEach((el, idx) => {
        if (!el) return;
        const onTime = T.FLOODS_START + idx * ((T.FLOODS_END - T.FLOODS_START) / 5);
        if (tSec < onTime) {
          el.style.opacity = '0';
          return;
        }
        const pOn = progress(tSec, onTime, onTime + 0.3);
        let baseOpacity = pOn * 0.7;
        if (tSec >= T.LAUNCH) {
          const pDrop = progress(tSec, T.LAUNCH, T.CAM_PULL_START);
          const pPull = progress(tSec, T.CAM_PULL_START, T.CAM_PULL_END);
          baseOpacity = lerp(lerp(0.7, 0.45, pDrop), 0.10, pPull);
        }
        if (tSec >= T.SHOWCASE_START && tSec <= T.SHOWCASE_END && !reducedMotion) {
          baseOpacity += 0.04 * (0.5 + 0.5 * Math.sin(tSec * Math.PI * 0.8 + idx * 0.5));
        }
        const fpx = parFloodRef.current.x;
        el.style.opacity = `${clamp(baseOpacity, 0, 1).toFixed(3)}`;
        el.style.transform = `translateX(${fpx.toFixed(2)}px) rotate(${((floodPositions[idx] - 44) * 0.15).toFixed(2)}deg)`;
      });
    }

    // ── 14. Spotlight ────────────────────────────────────────────────────────
    const spotEl = spotlightRef.current;
    if (spotEl && spotSizeRef.current > 0) {
      let dimOpacity = 0;
      if (tSec >= T.WORLD_FADE_IN_START && tSec < T.CAM_PULL_START) {
        const pIn = linearProgress(tSec, T.WORLD_FADE_IN_START, T.WORLD_FADE_IN_END);
        dimOpacity = (dark ? 0.5 : 0.18) * pIn;
      } else if (tSec >= T.CAM_PULL_START && tSec < T.CAM_PULL_END) {
        dimOpacity = lerp(dark ? 0.5 : 0.18, 0, progress(tSec, T.CAM_PULL_START, T.CAM_PULL_END));
      }
      spotEl.style.opacity = `${dimOpacity.toFixed(3)}`;
      const half = spotHalfRef.current;
      spotEl.style.transform = `translate3d(${(screenCarX - half).toFixed(2)}px,${(screenCarY - half).toFixed(2)}px,0)`;
    }

    // ── 15. Shockwave ────────────────────────────────────────────────────────
    const shockEl = shockwaveRef.current;
    if (shockEl) {
      const relT = tSec - T.LAUNCH;
      if (relT >= 0 && relT < T.SHOCK_DURATION && !reducedMotion) {
        const frac = relT / T.SHOCK_DURATION;
        const size = frac * Math.max(viewW, viewH) * 1.5;
        shockEl.style.display = '';
        shockEl.style.width = `${size}px`;
        shockEl.style.height = `${size}px`;
        shockEl.style.opacity = `${lerp(0.5, 0, frac).toFixed(3)}`;
        shockEl.style.borderWidth = `${lerp(2, 0.5, frac).toFixed(2)}px`;
        shockEl.style.borderRadius = '50%';
        shockEl.style.left = `${screenCarX - size / 2}px`;
        shockEl.style.top = `${screenCarY - size / 2}px`;
      } else {
        shockEl.style.display = 'none';
      }
    }

    // ── 16. Status line ──────────────────────────────────────────────────────
    const statusEl = statusLineRef.current;
    const statusText = statusTextRef.current;
    const statusDots = statusDotsRef.current;
    if (statusEl) {
      if (tSec < T.STATUS_START || tSec >= T.STATUS_FADE_END) {
        statusEl.style.opacity = '0';
      } else {
        const phrases = introContent.statusPhrases;
        const times = [T.STATUS_PHRASE_0, T.STATUS_PHRASE_1, T.STATUS_PHRASE_2, T.STATUS_PHRASE_3];
        let phraseIdx = 0;
        for (let i = times.length - 1; i >= 0; i--) {
          if (tSec >= times[i]) { phraseIdx = i; break; }
        }
        if (phraseIdx !== prevPhraseIdxRef.current) {
          prevPhraseIdxRef.current = phraseIdx;
          phraseChangeTimeRef.current = tSec;
        }
        const tSwap = tSec - phraseChangeTimeRef.current;
        const XFADE = 0.22;
        let phrAlpha = 1;
        if (tSwap < XFADE) {
          phrAlpha = 1 - Math.abs(tSwap / XFADE - 0.5) * 2;
          if (tSwap >= XFADE / 2 && statusText) statusText.textContent = phrases[phraseIdx];
        } else if (statusText) {
          statusText.textContent = phrases[phraseIdx];
        }

        const fadeOut = progress(tSec, T.STATUS_FADE_START, T.STATUS_FADE_END);
        statusEl.style.opacity = `${(1 - fadeOut).toFixed(3)}`;
        if (statusText) statusText.style.opacity = `${phrAlpha.toFixed(3)}`;

        if (statusDots) {
          if (phraseIdx === 0) {
            statusDots.textContent = '.'.repeat(Math.floor((tSec * 3) % 3) + 1);
            statusDots.style.display = '';
          } else {
            statusDots.style.display = 'none';
          }
        }
      }
    }

    // ── 17. Clean SVG Name Finale ────────────────────────────────────────────
    const inShowcase = FLAGS.showcase && !reducedMotion && tSec >= T.SHOWCASE_START && tSec <= T.SHOWCASE_END;
    const pShow = inShowcase ? clamp((tSec - T.SHOWCASE_START) / (T.SHOWCASE_END - T.SHOWCASE_START), 0, 1) : 0;
    const showEnv = inShowcase ? Math.min(1, pShow * 6) * Math.min(1, (1 - pShow) * 6) : 0;

    if (nameHeadingRef.current) {
      const pBlock = progress(tSec, T.NAME_START, T.NAME_END);
      const blockScale = lerp(1.04, 1.0, pBlock);
      nameHeadingRef.current.style.transform = `scale(${blockScale.toFixed(4)})`;
    }

    if (nameBloomRef.current) {
      if (tSec < T.NAME_START) {
        nameBloomRef.current.style.opacity = '0';
      } else {
        const pIn = progress(tSec, T.NAME_START, T.NAME_END);
        const pSettle = progress(tSec, T.NAME_END, T.GLINT_END);
        let bloomOp = lerp(0, 0.85, pIn);
        bloomOp = lerp(bloomOp, 0.45, pSettle);
        if (inShowcase) {
          bloomOp += 0.22 * Math.sin(Math.PI * pShow);
        }
        const bloomScale = lerp(0.75, 1.08, pIn) - 0.08 * pSettle;
        nameBloomRef.current.style.opacity = `${clamp(bloomOp, 0, 1).toFixed(3)}`;
        nameBloomRef.current.style.transform = `scale(${bloomScale.toFixed(4)})`;
      }
    }

    NAME_LAYOUT.items.forEach((_, idx) => {
      const gEl = letterGroupRefs.current[idx];
      const pEl = letterPathRefs.current[idx];
      const s1 = fillStop1Refs.current[idx];
      const s2 = fillStop2Refs.current[idx];
      const s3 = fillStop3Refs.current[idx];
      if (!gEl || !pEl) return;

      const riseStart = T.NAME_START + idx * 0.055;
      const riseEnd = riseStart + 0.42;
      const wipeStart = T.NAME_START + 0.35 + idx * 0.055;
      const wipeDur = 0.28;
      const settleStart = wipeStart + wipeDur;
      const settleDur = 0.45;

      const pRise = progress(tSec, riseStart, riseEnd);
      const pWipe = linearProgress(tSec, wipeStart, wipeStart + wipeDur) * 1.12;
      const pSettle = smootherstep(linearProgress(tSec, settleStart, settleStart + settleDur));

      const riseUnits = (1 - pRise) * NAME_VIEW_H * 1.15;
      const letterScale = lerp(0.94, 1.0, pRise);

      let breathePx = 0;
      if (inShowcase) {
        const wave = 0.5 - 0.5 * Math.cos(2 * Math.PI * ((tSec - T.SHOWCASE_START) / 3.0 - idx * 0.09));
        breathePx = -16 * showEnv * wave;
      }

      const npx = parNameRef.current.x * 6;
      const npy = parNameRef.current.y * 6 + breathePx;
      gEl.setAttribute(
        'transform',
        `translate(${npx.toFixed(1)},${(riseUnits + npy).toFixed(1)}) scale(${letterScale.toFixed(4)})`,
      );

      if (pSettle >= 1) {
        pEl.setAttribute('fill', 'var(--text)');
        pEl.setAttribute('stroke-opacity', '0');
      } else {
        pEl.setAttribute('fill', `url(#iNameFill-${idx})`);
        pEl.setAttribute('stroke-opacity', pRise > 0.01 ? `${(1 - pSettle).toFixed(3)}` : '0');
        const curColor = pSettle > 0 ? lerpHexColor(trackHex, textHex, pSettle) : trackHex;
        if (s1 && s2 && s3) {
          const offLead = clamp(pWipe * 100 - 6, 0, 100);
          const offTrail = clamp(pWipe * 100, 0, 100);
          s1.setAttribute('stop-color', curColor);
          s2.setAttribute('stop-color', curColor);
          s2.setAttribute('offset', `${offLead.toFixed(1)}%`);
          s3.setAttribute('offset', `${offTrail.toFixed(1)}%`);
        }
      }
    });

    // ── 18. Glyph-clipped continuous orange glint ────────────────────────────
    const glintRect = glintRectRef.current;
    const glintGrad = glintGradRef.current;
    if (glintRect && glintGrad) {
      let glintOpacity = 0;
      let shiftPct = -30;
      if (!reducedMotion) {
        if (tSec >= T.GLINT_START && tSec <= T.GLINT_END) {
          shiftPct = lerp(-30, 130, linearProgress(tSec, T.GLINT_START, T.GLINT_END));
          glintOpacity = 0.90;
        } else if (FLAGS.showcase && tSec >= T.SHOWCASE_GLINT_START && tSec <= T.SHOWCASE_GLINT_END) {
          shiftPct = lerp(-30, 130, linearProgress(tSec, T.SHOWCASE_GLINT_START, T.SHOWCASE_GLINT_END));
          glintOpacity = 0.65;
        }
      }
      if (glintOpacity <= 0.001) {
        glintRect.style.display = 'none';
        glintRect.style.opacity = '0';
      } else {
        glintRect.style.display = '';
        glintRect.style.opacity = `${glintOpacity.toFixed(3)}`;
        const shiftX = (shiftPct / 100) * NAME_LAYOUT.totalAdv;
        glintGrad.setAttribute('gradientTransform', `translate(${shiftX.toFixed(1)},0) rotate(10 ${NAME_LAYOUT.totalAdv / 2} ${NAME_VIEW_H / 2})`);
      }
    }

    // ── 19. Role line ────────────────────────────────────────────────────────
    const roleEl = roleLineRef.current;
    if (roleEl) {
      const pRole = progress(tSec, T.ROLE_START, T.ROLE_END);
      roleEl.style.opacity = `${pRole.toFixed(3)}`;
      roleEl.style.transform = `translateY(${((1 - pRole) * 6).toFixed(2)}px)`;
      roleEl.style.letterSpacing = `${lerp(0.28, 0.08, pRole).toFixed(4)}em`;
    }

    // ── 20. Content overlay opacity at exit ──────────────────────────────────
    const contentEl = contentRef.current;
    if (contentEl) {
      const pFade = progress(tSec, exitStart, exitStart + T.EXIT_DURATION / 2);
      contentEl.style.opacity = `${(1 - pFade).toFixed(3)}`;
    }

    // ── 21. Checkered canvas exit ────────────────────────────────────────────
    const canvas = checkerCanvasRef.current;
    if (canvas && tSec >= exitStart) {
      drawCheckerCanvas(canvas, tSec, exitStart);
    } else if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, [measureHelloMetrics, reducedMotion, drawMarksCanvas]);

  const onTickPatchRef = useRef(handleTick);
  onTickPatchRef.current = handleTick;

  const { debugInfo, isDebugActive, jumpTo } = useIntroClock({
    isReady: isReady && !reducedMotion,
    onTick: useCallback((t: number) => { onTickPatchRef.current(t); }, []),
    onFinish: handleFinish,
    checkDone,
  });

  jumpToRef.current = jumpTo;

  if (isDone) return null;

  const floodPositions = [8, 24, 40, 60, 78];
  const dark = isDark();
  const sfStripLen = (fitRef.current?.stripWidthMult ?? 1.5) * CAR_WIDTH;
  const sfSq = 0.1 * CAR_WIDTH;
  const sfRows = Math.round(sfStripLen / sfSq);

  return (
    <aside
      ref={rootRef}
      aria-label="Loading portfolio"
      role="status"
      data-stage="greet"
      style={{
        position: 'fixed', inset: 0,
        width: '100%', height: '100dvh',
        backgroundColor: 'var(--bg)',
        zIndex: 9900, overflow: 'hidden',
        boxSizing: 'border-box', userSelect: 'none',
      }}
    >
      {/* SR */}
      <div className="sr-only">
        <h1>{introContent.name}</h1>
        <p>{introContent.roleLine}</p>
      </div>

      {/* Z 9900: three drifting color blobs */}
      <div
        ref={colorFieldRef}
        aria-hidden="true"
        style={{
          position: 'fixed', inset: 0, zIndex: 9900,
          pointerEvents: 'none', willChange: 'background',
        }}
      />

      {/* Soft neutral vignette for greetings */}
      <div
        ref={vignetteRef}
        aria-hidden="true"
        style={{
          position: 'fixed', inset: 0, zIndex: 9900,
          pointerEvents: 'none',
          background: dark
            ? 'radial-gradient(circle at 50% 50%, transparent 45%, rgba(0,0,0,0.22) 100%)'
            : 'radial-gradient(circle at 50% 50%, transparent 45%, rgba(0,0,0,0.06) 100%)',
        }}
      />

      {/* Z 9901: grain */}
      <div
        ref={grainRef}
        aria-hidden="true"
        className="intro-grain"
        style={{
          position: 'fixed', inset: 0, zIndex: 9901,
          pointerEvents: 'none',
          opacity: dark ? 0.05 : 0.04,
        }}
      />

      {/* Z 9902: soft feathered floodlights */}
      {floodPositions.map((left, idx) => (
        <div
          key={idx}
          ref={el => { floodRefs.current[idx] = el; }}
          aria-hidden="true"
          style={{
            position: 'fixed', top: '-4%', left: `${left}%`,
            width: '18%', height: '75%',
            zIndex: 9902, pointerEvents: 'none', opacity: 0,
            transformOrigin: 'top center',
            background: dark
              ? 'linear-gradient(to bottom, rgba(255,236,200,0.28) 0%, rgba(255,236,200,0.08) 45%, transparent 70%)'
              : 'linear-gradient(to bottom, rgba(240,200,120,0.16) 0%, rgba(240,200,120,0.04) 45%, transparent 70%)',
            maskImage: 'linear-gradient(to right, transparent, black 30%, black 70%, transparent)',
            WebkitMaskImage: 'linear-gradient(to right, transparent, black 30%, black 70%, transparent)',
            willChange: 'transform, opacity',
          }}
        />
      ))}

      {/* Z 9903a: Glowing orange single-line circuit + start strip (behind car) */}
      <svg
        aria-hidden="true"
        style={{
          position: 'fixed', inset: 0, width: '100%', height: '100%',
          zIndex: 9903, overflow: 'visible',
          pointerEvents: 'none',
        }}
      >
        <g ref={worldLineGroupRef} style={{ willChange: 'transform' }}>
          <g ref={lineOpacityRef} style={{ opacity: 0, willChange: 'opacity' }}>
            <g ref={trackLineGroupRef} style={{ visibility: 'hidden' }}>
              {Array.from({ length: HALO_COUNT }, (_, idx) => {
                const i = HALO_COUNT - 1 - idx;
                return (
                  <path
                    key={i}
                    ref={el => { trackHaloRefs.current[i] = el; }}
                    d=""
                    fill="none"
                    stroke="var(--track)"
                    strokeWidth={HALO_WIDTHS[i]}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    shapeRendering="geometricPrecision"
                  />
                );
              })}
              <path ref={trackCoreRef} d="" fill="none" stroke="var(--track)" strokeWidth={0.12 * W} strokeLinecap="round" strokeLinejoin="round" shapeRendering="geometricPrecision" />
              <path ref={trackHighlightRef} d="" fill="none" stroke="#FFB86C" strokeWidth={0.045 * W} strokeLinecap="round" strokeLinejoin="round" shapeRendering="geometricPrecision" />
            </g>

            {/* Thin checkered start strip: length 1.5 * carWidth, 2 rows of ~0.1 * carWidth squares */}
            <g ref={sfGroupRef}>
              {Array.from({ length: sfRows }, (_, r) => (
                <g key={r}>
                  {[0, 1].map(c => (
                    <rect
                      key={c}
                      x={(c - 1) * sfSq}
                      y={-sfStripLen / 2 + r * sfSq}
                      width={sfSq}
                      height={sfSq}
                      fill={(r + c) % 2 === 0 ? '#14181F' : '#F2EFE6'}
                      opacity={0.92}
                    />
                  ))}
                </g>
              ))}
            </g>

            {/* Hidden measurement paths */}
            <path ref={trackPathRef} d="" fill="none" stroke="none" />
            <path ref={exitArcPathRef} d="" fill="none" stroke="none" />
            <path ref={slidePathRef} d="" fill="none" stroke="none" />
          </g>
        </g>
      </svg>

      {/* Z 9903b: DPR-aware screen-space 4-tire rubber marks canvas */}
      <canvas
        ref={marksCanvasRef}
        aria-hidden="true"
        style={{
          position: 'fixed', inset: 0,
          width: '100%', height: '100%',
          zIndex: 9903, pointerEvents: 'none',
        }}
      />

      {/* Z 9904a: Car (1.5x) + Light Pool + 32-puff Smoke SVG */}
      <svg
        aria-hidden="true"
        style={{
          position: 'fixed', inset: 0, width: '100%', height: '100%',
          zIndex: 9904, overflow: 'visible',
          pointerEvents: 'none',
        }}
      >
        <defs>
          <filter id="iCarShadow" x="-80%" y="-80%" width="260%" height="260%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.5" floodOpacity="0.4" />
          </filter>
          <linearGradient id="car-shade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".30" />
            <stop offset=".45" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity=".32" />
          </linearGradient>
          <radialGradient id="iLightPool" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--track)" stopOpacity="0.9" />
            <stop offset="45%" stopColor="var(--track)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--track)" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="iBrakeGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.95" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="iSmokeDark" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgb(220,225,235)" stopOpacity="0.95" />
            <stop offset="45%" stopColor="rgb(220,225,235)" stopOpacity="0.45" />
            <stop offset="100%" stopColor="rgb(220,225,235)" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="iSmokeLight" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgb(120,112,105)" stopOpacity="0.95" />
            <stop offset="45%" stopColor="rgb(120,112,105)" stopOpacity="0.45" />
            <stop offset="100%" stopColor="rgb(120,112,105)" stopOpacity="0" />
          </radialGradient>
        </defs>

        <g ref={worldCarGroupRef} style={{ willChange: 'transform' }}>
          <g ref={carOpacityRef} style={{ opacity: 0, willChange: 'opacity' }}>
            {/* 32-puff radial-gradient tire smoke */}
            <g aria-hidden="true">
              {Array.from({ length: SMOKE_POOL_SIZE }, (_, i) => (
                <circle
                  key={i}
                  ref={el => { smokeRefs.current[i] = el; }}
                  r={4}
                  fill={dark ? 'url(#iSmokeDark)' : 'url(#iSmokeLight)'}
                  opacity={0}
                  style={{ display: 'none' }}
                />
              ))}
            </g>

            {/* Trail */}
            <g ref={trailRef} opacity={0.4}>
              {[3.5, 2.8, 2.1, 1.4, 0.8].map((r, i) => (
                <circle key={i} r={r} fill="var(--track)" style={{ display: 'none' }} />
              ))}
            </g>

            {/* Car (2.4 * W) + Light Pool (3.2 * Lc / 1.5) */}
            <g ref={carMoveRef}>
              <circle
                ref={lightPoolRef}
                cx={0}
                cy={0}
                r={(3.2 * LC) / 1.5}
                fill="url(#iLightPool)"
                style={{ opacity: dark ? 0.35 : 0.20 }}
              />
              <g ref={carFadeRef} style={{ opacity: 0, willChange: 'opacity' }}>
                <g ref={carRotateRef} filter="url(#iCarShadow)">
                <g transform={`scale(${CAR_SCALE.toFixed(5)}) translate(${CAR_OX},${CAR_OY})`}>
                  <circle ref={brakeGlowRef} cx={1.5} cy={24} r={10} fill="url(#iBrakeGlow)" style={{ opacity: 0 }} />
                  <path className="car-line" d="M28 18 L31 12 M28 30 L31 36 M86 21 L89 13 M86 27 L89 35" />
                  <rect className="car-dark" x="3" y="8" width="9" height="32" rx="1.5" />
                  <path className="car-hi" d="M5.5 9 V39" />
                  <rect className="car-body" x="2" y="6" width="11" height="3" rx="1" />
                  <rect className="car-body" x="2" y="39" width="11" height="3" rx="1" />
                  <path className="car-line" d="M12 24 H16" />
                  <path className="car-dark" d="M13 19 L17 20 L17 28 L13 29 Z" />
                  <rect ref={brakeLightRef} className="car-brake" x="0" y="21" width="3" height="6" rx="1" />
                  <rect className="car-tire" x="18" y="1" width="22" height="12" rx="3.5" />
                  <rect className="car-tire" x="18" y="35" width="22" height="12" rx="3.5" />
                  <rect className="car-tire" x="80" y="3" width="19" height="10" rx="3" />
                  <rect className="car-tire" x="80" y="35" width="19" height="10" rx="3" />
                  <path className="car-hi" d="M21 7 H37 M21 41 H37 M83 8 H96 M83 40 H96" />
                  <rect className="car-rim" x="23" y="4" width="12" height="6" rx="2" />
                  <rect className="car-rim" x="23" y="38" width="12" height="6" rx="2" />
                  <rect className="car-rim" x="84" y="5.5" width="11" height="5" rx="1.8" />
                  <rect className="car-rim" x="84" y="37.5" width="11" height="5" rx="1.8" />
                  <path className="car-body" strokeLinejoin="round" d="M14 20.5 L38 18 L44 13 L62 13 L68 18 L90 21.5 L108 23 L108 25 L90 26.5 L68 30 L62 35 L44 35 L38 30 L14 27.5 Z" />
                  <path fill="url(#car-shade)" strokeLinejoin="round" d="M14 20.5 L38 18 L44 13 L62 13 L68 18 L90 21.5 L108 23 L108 25 L90 26.5 L68 30 L62 35 L44 35 L38 30 L14 27.5 Z" />
                  <rect className="car-dark" x="60" y="14" width="6" height="3" rx="1" />
                  <rect className="car-dark" x="60" y="31" width="6" height="3" rx="1" />
                  <path className="car-vent" d="M46 16 H54 M46 18.5 H54 M46 29.5 H54 M46 32 H54" />
                  <path className="car-stripe" d="M22 24 H64" />
                  <ellipse className="car-dark" cx="48" cy="24" rx="4.5" ry="3" />
                  <ellipse className="car-dark" cx="72" cy="24" rx="6" ry="3.4" />
                  <circle className="car-helmet" cx="72" cy="24" r="2.5" />
                  <path className="car-helmetstripe" d="M70.2 24 H73.8" />
                  <ellipse className="car-halo" cx="72" cy="24" rx="7.4" ry="4.8" />
                  <path className="car-halo" d="M79 24 H84" />
                  <rect className="car-dark" x="106" y="9" width="9" height="30" rx="1.5" />
                  <path className="car-hi" d="M111 10 V38" />
                  <rect className="car-body" x="105" y="7" width="11" height="3" rx="1" />
                  <rect className="car-body" x="105" y="38" width="11" height="3" rx="1" />
                </g>
              </g>
              </g>
            </g>
          </g>
        </g>
      </svg>

      {/* Z 9904b: spotlight */}
      <div
        ref={spotlightRef}
        aria-hidden="true"
        style={{
          position: 'fixed', top: 0, left: 0,
          zIndex: 9904, pointerEvents: 'none',
          opacity: 0, willChange: 'transform, opacity',
        }}
      />

      {/* Z 9905: shockwave */}
      <div
        ref={shockwaveRef}
        aria-hidden="true"
        style={{
          position: 'fixed', display: 'none',
          borderStyle: 'solid', borderColor: 'var(--accent)',
          zIndex: 9905, pointerEvents: 'none',
          willChange: 'width, height, opacity',
        }}
      />

      {/* Z 9906: Centered full-screen greetings (0, 1, 2) */}
      {FLAGS.greetingStage && (
        <div
          ref={greetStageRef}
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            height: '100dvh',
            zIndex: 9906,
            pointerEvents: 'none',
            display: 'grid',
            placeItems: 'center',
            textAlign: 'center',
          }}
        >
          {[0, 1, 2].map(gi => {
            const isEthiopic = gi === 0;
            const segs = greetSegs.current[gi] ?? [];
            return (
              <div
                key={gi}
                ref={el => { greetSlotRefs.current[gi] = el; }}
                data-intro-greeting={gi}
                style={{
                  gridArea: '1 / 1',
                  display: 'none',
                  justifyContent: 'center',
                  alignItems: 'center',
                  fontSize: 'clamp(3.5rem, 14vw, 11rem)',
                  lineHeight: 1.15,
                  paddingInline: '6vw',
                  fontFamily: isEthiopic ? '"Noto Sans Ethiopic", sans-serif' : '"Space Grotesk", sans-serif',
                  fontWeight: isEthiopic ? 400 : 500,
                  color: 'var(--text)',
                }}
              >
                {segs.map((seg, li) => (
                  <span
                    key={li}
                    style={{
                      display: 'inline-block',
                      overflow: 'hidden',
                      padding: '0.12em 0',
                    }}
                  >
                    <span
                      ref={el => {
                        if (el) greetLetterRefs.current[gi][li] = el;
                      }}
                      style={{
                        display: 'inline-block',
                        transform: 'translateY(115%)',
                        color: 'var(--accent)',
                        willChange: 'transform, color',
                      }}
                    >
                      {seg}
                    </span>
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {/* Z 9906: name / role + docked greeting content overlay */}
      <div
        ref={contentRef}
        aria-hidden="true"
        style={{
          position: 'fixed', inset: 0, zIndex: 9906,
          pointerEvents: 'none',
          display: 'grid',
          gridTemplateRows: 'auto 1fr',
          gridTemplateColumns: 'minmax(0,1fr)',
          height: '100dvh', width: '100%', maxWidth: '100%',
          overflow: 'hidden', boxSizing: 'border-box',
          paddingLeft: 'clamp(16px,4vw,48px)',
          paddingRight: 'clamp(16px,4vw,48px)',
          paddingTop: 'clamp(16px,4vh,48px)',
          paddingBottom: `${BOTTOM_SAFE_PX + 12}px`,
          willChange: 'opacity',
        }}
      >
        {/* Single persistent Hello element */}
        <div
          ref={helloElRef}
          data-intro-hello="true"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            transformOrigin: '0 0',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            fontSize: 'clamp(3.5rem, 14vw, 11rem)',
            lineHeight: 1.15,
            fontFamily: '"Space Grotesk", sans-serif',
            fontWeight: 500,
            color: 'var(--text)',
            opacity: 0,
            visibility: 'hidden',
            whiteSpace: 'nowrap',
            willChange: 'transform, opacity',
          }}
        >
          {(greetSegs.current[3] ?? []).map((seg, li) => (
            <span
              key={li}
              style={{
                display: 'inline-block',
                overflow: 'hidden',
                padding: '0.12em 0',
              }}
            >
              <span
                ref={el => {
                  if (el) greetLetterRefs.current[3][li] = el;
                }}
                style={{
                  display: 'inline-block',
                  transform: 'translateY(115%)',
                  color: 'var(--accent)',
                  willChange: 'transform, color',
                }}
              >
                {seg}
              </span>
            </span>
          ))}
        </div>

        {/* Top-left docked anchor for ", I’m" */}
        <div
          ref={greetDockedRef}
          style={{
            display: 'flex', alignItems: 'center',
            fontFamily: '"Space Grotesk", sans-serif',
            fontWeight: 500,
            fontSize: 'clamp(1.1rem,1.6vw,1.5rem)',
            lineHeight: 1.15,
            color: 'var(--text)',
            opacity: 0,
            marginTop: '0.5rem',
            padding: '0.12em 0',
            willChange: 'opacity',
            whiteSpace: 'nowrap',
          }}
        >
          <span
            ref={greetImRef}
            style={{
              color: 'var(--mute)',
              opacity: 0,
              willChange: 'opacity',
              paddingLeft: 0,
            }}
          >
            , I’m
          </span>
        </div>

        {/* Name + role */}
        <div
          ref={textAreaRef}
          style={{
            display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center',
            margin: 'auto 0', width: '100%', maxWidth: '100%',
            minWidth: 0, overflow: 'visible',
            containerType: 'inline-size',
          }}
        >
          <div
            ref={nameBlockRef}
            style={{
              display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
              width: 'fit-content', maxWidth: '100%', position: 'relative',
            }}
          >
            {/* Soft --track orange radial bloom behind name */}
            <div
              ref={nameBloomRef}
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: '-45% -25%',
                pointerEvents: 'none',
                opacity: 0,
                background: dark
                  ? 'radial-gradient(ellipse at 50% 50%, rgba(255,122,26,0.22) 0%, rgba(255,122,26,0.08) 45%, transparent 72%)'
                  : 'radial-gradient(ellipse at 50% 50%, rgba(232,99,10,0.14) 0%, rgba(232,99,10,0.05) 45%, transparent 72%)',
                willChange: 'opacity, transform',
              }}
            />

            {/* Clean overlap-free SVG glyph outlines + --track wipe + glyph-clipped glint */}
            <div
              ref={nameHeadingRef}
              className="intro-name-heading"
              style={{
                position: 'relative',
                userSelect: 'none',
                willChange: 'transform',
              }}
            >
              <svg
                aria-hidden="true"
                viewBox={`0 0 ${NAME_LAYOUT.totalAdv} ${NAME_VIEW_H}`}
                style={{
                  height: '1em',
                  width: `${(NAME_LAYOUT.totalAdv / NAME_VIEW_H).toFixed(4)}em`,
                  maxWidth: '100%',
                  display: 'block',
                  overflow: 'visible',
                }}
              >
                <defs>
                  {NAME_LAYOUT.items.map((item, idx) => (
                    <clipPath key={`mask-${idx}`} id={`iNameMask-${idx}`}>
                      <rect x={item.x - 40} y={-80} width={item.adv + 80} height={NAME_VIEW_H + 160} />
                    </clipPath>
                  ))}
                  {NAME_LAYOUT.items.map((_, idx) => (
                    <linearGradient key={`fill-${idx}`} id={`iNameFill-${idx}`} x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop ref={el => { fillStop1Refs.current[idx] = el; }} offset="0%" stopColor="var(--track)" />
                      <stop ref={el => { fillStop2Refs.current[idx] = el; }} offset="0%" stopColor="var(--track)" />
                      <stop ref={el => { fillStop3Refs.current[idx] = el; }} offset="0%" stopColor="transparent" stopOpacity="0" />
                    </linearGradient>
                  ))}
                  <clipPath id="iNameGlintClip">
                    {NAME_LAYOUT.items.map((item, idx) => (
                      <path key={`gc-${idx}`} d={item.d} transform={`translate(${item.x},0)`} />
                    ))}
                  </clipPath>
                  <linearGradient
                    ref={glintGradRef}
                    id="iNameGlintGrad"
                    gradientUnits="userSpaceOnUse"
                    x1="0"
                    y1="0"
                    x2={NAME_LAYOUT.totalAdv * 0.28}
                    y2="0"
                  >
                    <stop offset="0%" stopColor="var(--track)" stopOpacity="0" />
                    <stop offset="32%" stopColor="var(--track)" stopOpacity="0.85" />
                    <stop offset="50%" stopColor="#FFD2A0" stopOpacity="0.95" />
                    <stop offset="68%" stopColor="var(--track)" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="var(--track)" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {NAME_LAYOUT.items.map((item, idx) => (
                  <g key={idx} clipPath={`url(#iNameMask-${idx})`}>
                    <g transform={`translate(${item.x},0)`}>
                      <g ref={el => { letterGroupRefs.current[idx] = el; }}>
                        <path
                          ref={el => { letterPathRefs.current[idx] = el; }}
                          d={item.d}
                          fill={`url(#iNameFill-${idx})`}
                          fillRule="evenodd"
                          stroke="var(--text)"
                          strokeWidth={2}
                          vectorEffect="non-scaling-stroke"
                          strokeLinejoin="round"
                          strokeMiterlimit={2}
                          paintOrder="stroke fill"
                          strokeOpacity={0}
                        />
                      </g>
                    </g>
                  </g>
                ))}

                <rect
                  ref={glintRectRef}
                  x={0}
                  y={0}
                  width={NAME_LAYOUT.totalAdv}
                  height={NAME_VIEW_H}
                  fill="url(#iNameGlintGrad)"
                  clipPath="url(#iNameGlintClip)"
                  style={{ display: 'none', opacity: 0, pointerEvents: 'none' }}
                />
              </svg>
            </div>

            {/* Role line */}
            <div
              ref={roleLineRef}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.75rem',
                marginTop: '0.45em',
                opacity: 0, transform: 'translateY(6px)',
                letterSpacing: '0.28em',
                minHeight: 'clamp(1.5rem,2.5vh,2rem)',
                position: 'relative',
                willChange: 'opacity, transform, letter-spacing',
              }}
            >
              <span style={{ width: '28px', height: '1px', background: 'var(--mute)', flexShrink: 0 }} aria-hidden="true" />
              <span style={{
                fontFamily: 'Space Grotesk, sans-serif', fontWeight: 300,
                color: 'var(--mute)', whiteSpace: 'nowrap',
                fontSize: 'clamp(0.9rem,1.3vw,1.15rem)',
              }}>
                {introContent.roleLine}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Z 9907: status line */}
      <div
        ref={statusLineRef}
        aria-hidden="true"
        style={{
          position: 'fixed',
          bottom: `${BOTTOM_SAFE_PX + 8}px`,
          left: 'clamp(16px,4vw,48px)',
          zIndex: 9907, pointerEvents: 'none',
          display: 'flex', alignItems: 'center', gap: '0.25em',
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: 'clamp(0.8rem,1vw,0.95rem)',
          color: 'var(--text)',
          opacity: 0,
          willChange: 'opacity',
        }}
      >
        <span ref={statusTextRef} style={{ opacity: 0.78 }}>Initializing</span>
        <span ref={statusDotsRef} className="intro-status-dots" style={{ opacity: 0.78 }} />
        <span className="intro-status-caret" aria-hidden="true" />
      </div>

      {/* Z 9908: Skip button */}
      <button
        ref={skipBtnRef}
        type="button"
        onClick={handleSkip}
        style={{
          position: 'fixed',
          bottom: 'clamp(12px,2vh,20px)',
          right: 'clamp(16px,3vw,32px)',
          zIndex: 9908,
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: '0.8rem',
          color: 'var(--mute)',
          padding: '0.3rem 0.75rem',
          borderRadius: '4px',
          border: '1px solid var(--line)',
          background: 'var(--panel)',
          cursor: 'pointer', pointerEvents: 'auto',
          outline: 'none',
          willChange: 'opacity',
        }}
        onFocus={e => { (e.target as HTMLButtonElement).style.boxShadow = '0 0 0 2px var(--accent)'; }}
        onBlur={e => { (e.target as HTMLButtonElement).style.boxShadow = 'none'; }}
        aria-label="Skip introduction"
      >
        [ESC] SKIP
      </button>

      {/* Z 9909: checkered canvas */}
      <canvas
        ref={checkerCanvasRef}
        aria-hidden="true"
        style={{
          position: 'fixed', inset: 0,
          width: '100%', height: '100%',
          zIndex: 9909, pointerEvents: 'none',
        }}
      />

      {/* Dev debug HUD + DRIFT BOX overlay */}
      {import.meta.env.DEV && isDebugActive && debugInfo && (
        <>
          {fitRef.current && (
            <div
              aria-hidden="true"
              style={{
                position: 'fixed',
                left: `${fitRef.current.driftBoxScreen.left}px`,
                top: `${fitRef.current.driftBoxScreen.top}px`,
                width: `${fitRef.current.driftBoxScreen.right - fitRef.current.driftBoxScreen.left}px`,
                height: `${fitRef.current.driftBoxScreen.bottom - fitRef.current.driftBoxScreen.top}px`,
                border: '1.5px dashed rgba(34,211,238,0.8)',
                zIndex: 9910,
                pointerEvents: 'none',
              }}
            />
          )}
          <div
            aria-hidden="true"
            style={{
              position: 'fixed', bottom: '16px', left: '16px',
              zIndex: 9910, pointerEvents: 'none',
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: '0.72rem', padding: '4px 10px',
              borderRadius: '4px',
              background: 'rgba(0,0,0,0.9)', color: 'var(--accent)',
              border: '1px solid rgba(255,176,32,0.4)',
            }}
          >
            <span>t: {debugInfo.tSec.toFixed(2)}s</span>
            <span style={{ margin: '0 6px', color: 'var(--mute)' }}>|</span>
            <span style={{ fontWeight: 700, color: 'var(--text)', textTransform: 'uppercase' }}>
              {debugInfo.stage}
            </span>
            {fitRef.current && (
              <span style={{ marginLeft: '8px', color: '#22D3EE' }}>
                dir={fitRef.current.drift.turnDir} R={fitRef.current.drift.solver.radiusScale} sweep={fitRef.current.drift.turnDeg}° fb={fitRef.current.drift.solver.fallbackUsed}
              </span>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
