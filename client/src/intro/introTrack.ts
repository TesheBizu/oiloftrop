/**
 * intro/introTrack.ts
 *
 * Fits the Canada circuit to the screen, finds a drift that ends under the name
 * without leaving the screen, and builds the page's track map from the same
 * geometry. How the car moves along all this lives in intro/introDrive.ts.
 */

import { CIRCUIT_ASPECT, CIRCUIT_POINTS, CIRCUIT_START_INDEX } from './circuit';

export const W = 32;
export const LC = 2.4 * W; // Car length = 2.4 * W (76.8 wu)
export const CAR_WIDTH = 0.96 * W; // Car width = 0.96 * W (30.72 wu)
export const WORLD_W = 1000;
export const WORLD_H = 500;
// Axle and wheel positions of the car in intro/carArt.ts
export const REAR_AXLE_DIST = (188 / 560) * LC;
export const FRONT_AXLE_DIST = (168 / 560) * LC;
export const REAR_HALF_TRACK = (80 / 560) * LC;
export const FRONT_HALF_TRACK = (82 / 560) * LC;
export const BOTTOM_SAFE_PX = 56;

export interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface WorldBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SlideSample {
  s: number;
  u: number;
  x: number;
  y: number;
  angleDeg: number;
  curvature: number;
}

export interface SolverInfo {
  entryDistLc: number;
  entryAngOff: number;
  turnDir: 1 | -1;
  sweepDeg: number;
  radiusScale: number;
  lenScale: number;
  circuitShrinkPct: number;
  crossings: number;
  fallbackUsed: string;
}

export interface DriftSolution {
  entryX: number;
  entryY: number;
  entryAngleDeg: number;
  endX: number;
  endY: number;
  turnDir: 1 | -1;
  totalLen: number;
  turnDeg: number;
  flickDeg: number;
  minRadiusLc: number;
  maxRadiusLc: number;
  signChanges: number;
  flickChangeU: number;
  crossings: number;
  samples: SlideSample[];
  solver: SolverInfo;
}

export interface CircuitFitResult {
  /** Curve from the start line into the drift, start and end included */
  exitArcPts: [number, number][];
  sfX: number;
  sfY: number;
  sfAngleDeg: number;
  bounds: WorldBounds;
  cx: number;
  cy: number;
  isPortrait: boolean;
  chosenRotation: TrackRotation;
  chosenDirection: 1 | -1;
  clearancePx: number;
  sfBottomFrac: number;
  circuitShrinkPct: number;
  driftBoxScreen: ScreenBox;
  prerollGapLc: number;
  stripWidthMult: number;
  drift: DriftSolution;
  worldPts: [number, number][];
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function smootherstep(x: number): number {
  const t = clamp(x, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function isPortraitViewport(vw: number, vh: number): boolean {
  return vw < 640 || vw < vh;
}

export function getBottomBandPx(vh: number, isPortrait: boolean): number {
  return isPortrait ? Math.max(BOTTOM_SAFE_PX, vh * 0.10) : Math.max(BOTTOM_SAFE_PX, vh * 0.16);
}

export function fitScaleForBounds(
  vw: number,
  vh: number,
  bounds: WorldBounds,
  isPortrait: boolean,
  shrinkPct = 0,
): number {
  const pad = Math.max(16, Math.min(vw, vh) * 0.04);
  const bottomBand = getBottomBandPx(vh, isPortrait);
  const shrinkMult = 1 - shrinkPct / 100;
  if (isPortrait) {
    const availW = vw - 2 * pad;
    const availH = Math.max(120, vh * 0.56 - bottomBand - pad * 0.5);
    return Math.max(0.3, Math.min(availW / bounds.w, availH / bounds.h) * shrinkMult);
  }
  return Math.max(
    0.35,
    Math.min(
      (vw - 2 * pad) / bounds.w,
      (vh - pad - bottomBand) / bounds.h,
    ) * shrinkMult,
  );
}

export function getFitScreenCenterY(vh: number, isPortrait: boolean): number {
  const pad = Math.max(16, vh * 0.04);
  const bottomBand = getBottomBandPx(vh, isPortrait);
  if (isPortrait) {
    const topEdge = vh * 0.40;
    const botEdge = vh - bottomBand - pad * 0.25;
    return (topEdge + botEdge) / 2;
  }
  return (pad + (vh - bottomBand)) / 2;
}

export function computeDriftBoxScreen(
  vw: number,
  vh: number,
  nameBox: ScreenBox,
  roleBox: ScreenBox,
  carLenPx: number,
  isPortrait: boolean,
): ScreenBox {
  const padX = vw * 0.04;
  const padY = vh * 0.04;
  const bottomBand = getBottomBandPx(vh, isPortrait);
  const left = Math.max(padX, nameBox.left);
  const right = Math.min(vw - padX, nameBox.right);
  const top = Math.max(padY, roleBox.bottom + 1.0 * carLenPx);
  const bottom = Math.min(vh - padY, vh - bottomBand + 0.5 * carLenPx);
  return {
    left,
    top,
    right: Math.max(left + carLenPx * 2, right),
    bottom: Math.max(top + carLenPx * 1.5, bottom),
  };
}

function rotateNormPt(nx: number, ny: number, rot: TrackRotation): [number, number] {
  const A = CIRCUIT_ASPECT;
  switch (rot) {
    case 0: return [nx, ny];
    case 90: return [1 - ny, nx];
    case 180: return [A - nx, 1 - ny];
    case 270: return [ny, A - nx];
  }
}

/**
 * The traced centre line with its jitter and sharpest kinks rounded off, so the
 * car can flow through every corner. The intro and the track map share it.
 */
const CIRCUIT: [number, number][] = (() => {
  const SIGMA = 20;
  const reach = SIGMA * 3;
  const n = CIRCUIT_POINTS.length;
  return CIRCUIT_POINTS.map((_, i) => {
    let x = 0, y = 0, total = 0;
    for (let k = -reach; k <= reach; k++) {
      const w = Math.exp(-(k * k) / (2 * SIGMA * SIGMA));
      const p = CIRCUIT_POINTS[(i + k + n) % n];
      x += p[0] * w;
      y += p[1] * w;
      total += w;
    }
    return [x / total, y / total];
  });
})();

export type TrackRotation = 0 | 90 | 180 | 270;

/** Place the circuit, turned by `rot`, inside the 1000 x 500 world box. */
function layoutCircuit(rot: TrackRotation): { pts: [number, number][]; bounds: WorldBounds } {
  const upright = rot === 0 || rot === 180;
  const rw = upright ? CIRCUIT_ASPECT : 1;
  const rh = upright ? 1 : CIRCUIT_ASPECT;
  const marginX = 50, marginY = 36;
  const scale = Math.min((WORLD_W - 2 * marginX) / rw, (WORLD_H - 2 * marginY) / rh);
  const ox = (WORLD_W - rw * scale) / 2;
  const oy = (WORLD_H - rh * scale) / 2;
  return {
    pts: CIRCUIT.map(([nx, ny]) => {
      const [rx, ry] = rotateNormPt(nx, ny, rot);
      return [ox + rx * scale, oy + ry * scale];
    }),
    bounds: { x: ox - W, y: oy - W, w: rw * scale + 2 * W, h: rh * scale + 2 * W },
  };
}

/** Reorder circuit points so they run from the start line in driving direction. */
function orderFromStart(pts: [number, number][], dir: 1 | -1): [number, number][] {
  const n = pts.length;
  return pts.map((_, k) => pts[(((CIRCUIT_START_INDEX + dir * k) % n) + n) % n]);
}

function closedPathD(pts: [number, number][]): string {
  return pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(2)},${y.toFixed(2)}`).join(' ') + ' Z';
}

/** The circuit as the page's track map draws it: same world box as the intro. */
export function buildTrackMap(rot: TrackRotation, dir: 1 | -1) {
  const { pts, bounds } = layoutCircuit(rot);
  const ordered = orderFromStart(pts, dir);

  const cum = [0];
  for (let i = 1; i <= ordered.length; i++) {
    const a = ordered[i - 1], b = ordered[i % ordered.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[ordered.length];

  /** Position and heading at a fraction (0 to 1) of the lap. */
  function pointAt(frac: number): { x: number; y: number; angleDeg: number } {
    const target = clamp(frac, 0, 1) * total;
    let i = 1;
    while (i < ordered.length && cum[i] < target) i++;
    const a = ordered[i - 1], b = ordered[i % ordered.length];
    const f = (target - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    return {
      x: lerp(a[0], b[0], f),
      y: lerp(a[1], b[1], f),
      angleDeg: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI,
    };
  }

  return { pathD: closedPathD(ordered), bounds, pointAt };
}

function segIntersect(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): boolean {
  const ccw = (p1x: number, p1y: number, p2x: number, p2y: number, p3x: number, p3y: number) =>
    (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
  return (
    ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
    ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
  );
}

/**
 * Integrate a compact C-shaped slide (radius 3.4->2.4 Lc * radiusScale,
 * sweeping sweepDeg in turnDir, followed by a 12° counter-steer flick in last 10%).
 */
function buildCShapedSlide(
  entryX: number,
  entryY: number,
  entryAngleDeg: number,
  turnDir: 1 | -1,
  sweepDeg: number,
  radiusScale: number,
  lenScale: number,
): Omit<DriftSolution, 'crossings' | 'solver'> {
  const N = 160;
  const kStart = 1 / (3.4 * radiusScale * LC);
  const kEnd = 1 / (2.4 * radiusScale * LC);
  const mainTurnRad = (sweepDeg * Math.PI) / 180;
  const mainLen = (mainTurnRad / (0.5 * (kStart + kEnd))) * lenScale;
  const flickTurnRad = (12 * Math.PI) / 180;
  const flickLen = (flickTurnRad / (0.5 * kEnd)) * lenScale;
  const totalLen = mainLen + flickLen;

  // Adjust curvature magnitudes if lenScale < 1 so sweepDeg & flickDeg remain exact
  const kMult = 1 / lenScale;

  const samples: SlideSample[] = [];
  let x = entryX;
  let y = entryY;
  let theta = (entryAngleDeg * Math.PI) / 180;
  const ds = totalLen / N;

  let signChanges = 0;
  let prevSign = 0;
  let flickChangeU = 0.90;

  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const s = u * totalLen;
    let k = 0;
    if (s <= mainLen) {
      k = turnDir * lerp(kStart, kEnd, s / mainLen) * kMult;
    } else {
      const p = (s - mainLen) / flickLen;
      k = -turnDir * kEnd * kMult * Math.sin(Math.PI * clamp(p, 0, 1));
    }

    const curSign = Math.abs(k) > 1e-6 ? Math.sign(k) : 0;
    if (curSign !== 0 && prevSign !== 0 && curSign !== prevSign) {
      signChanges++;
      flickChangeU = u;
    }
    if (curSign !== 0) prevSign = curSign;

    samples.push({
      s,
      u,
      x,
      y,
      angleDeg: (theta * 180) / Math.PI,
      curvature: k,
    });

    if (i < N) {
      const sNext = ((i + 0.5) / N) * totalLen;
      let kMid = 0;
      if (sNext <= mainLen) {
        kMid = turnDir * lerp(kStart, kEnd, sNext / mainLen) * kMult;
      } else {
        kMid = -turnDir * kEnd * kMult * Math.sin(Math.PI * clamp((sNext - mainLen) / flickLen, 0, 1));
      }
      const thetaMid = theta + 0.5 * kMid * ds;
      x += Math.cos(thetaMid) * ds;
      y += Math.sin(thetaMid) * ds;
      theta += kMid * ds;
    }
  }

  return {
    entryX,
    entryY,
    entryAngleDeg,
    endX: x,
    endY: y,
    turnDir,
    totalLen,
    turnDeg: sweepDeg,
    flickDeg: 12,
    minRadiusLc: 2.4 * radiusScale,
    maxRadiusLc: 3.4 * radiusScale,
    signChanges,
    flickChangeU,
    samples,
  };
}

export function sampleSlide(drift: DriftSolution, distFrac: number): SlideSample {
  const idx = clamp(distFrac, 0, 1) * (drift.samples.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.min(lo + 1, drift.samples.length - 1);
  const t = idx - lo;
  const a = drift.samples[lo];
  const b = drift.samples[hi];
  let da = b.angleDeg - a.angleDeg;
  while (da > 180) da -= 360;
  while (da < -180) da += 360;
  return {
    s: lerp(a.s, b.s, t),
    u: lerp(a.u, b.u, t),
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    angleDeg: a.angleDeg + da * t,
    curvature: lerp(a.curvature, b.curvature, t),
  };
}

export function evaluateDriftV3(
  tauRaw: number,
  turnDir: 1 | -1,
): {
  distFrac: number;
  betaDeg: number;
  slipNorm: number;
} {
  const tau = clamp(tauRaw, 0, 1);
  const distFrac = 1 - Math.pow(1 - tau, 2.4);

  let betaMag = 0;
  if (tau < 0.25) {
    betaMag = 48 * smootherstep(tau / 0.25);
  } else if (tau < 0.60) {
    betaMag = lerp(48, 40, smootherstep((tau - 0.25) / 0.35));
  } else {
    betaMag = lerp(40, 28, smootherstep((tau - 0.60) / 0.40));
  }

  return {
    distFrac,
    betaDeg: turnDir * betaMag,
    slipNorm: clamp(betaMag / 48, 0, 1),
  };
}

function solveDriftForCircuit(
  sfX: number,
  sfY: number,
  sfAngleDeg: number,
  rotPts: [number, number][],
  cx: number,
  cy: number,
  z: number,
  scY: number,
  vw: number,
  vh: number,
  nameBox: ScreenBox,
  roleBox: ScreenBox,
  driftBox: ScreenBox,
  lenScale: number,
  circuitShrinkPct: number,
  fallbackUsed: string,
): { drift: DriftSolution; exitArcPts: [number, number][]; fullyContained: boolean } {
  const nameW = Math.max(120, nameBox.right - nameBox.left);
  const targetLeftSX = nameBox.left + 0.50 * nameW;
  const targetRightSX = nameBox.left + 0.70 * nameW;
  const boxH = Math.max(20, driftBox.bottom - driftBox.top);
  const targetMinSY = driftBox.top + 0.55 * boxH;
  const targetMaxSY = driftBox.top + 0.70 * boxH;
  const targetMidSY = (targetMinSY + targetMaxSY) * 0.5;

  const padL = vw * 0.04;
  const padR = vw * 0.96;
  const padT = vh * 0.04;
  const padB = vh * 0.96;

  // Smoke max extent in world units (~0.2 * LC + wind)
  const smokeMarginWu = 0.28 * LC;
  const carHalfDiagPx = Math.hypot(0.5 * LC, 0.5 * CAR_WIDTH) * z;

  let bestScore = -Infinity;
  let bestContained = false;
  let bestDrift: DriftSolution | null = null;
  let bestExit: [number, number][] = [];

  const sfRad = (sfAngleDeg * Math.PI) / 180;

  for (const turnDir of [1, -1] as const) {
    for (const distMult of [0.5, 0.9, 1.4, 2.0]) {
      for (const angOff of [-75, -50, -25, 0, 25, 50, 75, 95]) {
        for (const sweepDeg of [98, 104, 108]) {
          for (const radiusScale of [0.95, 1.02, 1.1]) {
            const entryAng = sfAngleDeg + angOff;
            const eRad = (entryAng * Math.PI) / 180;
            const ex = sfX + Math.cos(sfRad + (angOff * 0.5 * Math.PI) / 180) * (distMult * LC);
            const ey = sfY + Math.sin(sfRad + (angOff * 0.5 * Math.PI) / 180) * (distMult * LC);

            const slide = buildCShapedSlide(ex, ey, entryAng, turnDir, sweepDeg, radiusScale, lenScale);

            // Check every sample for DRIFT BOX + 4% viewport padding containment
            let maxOverflow = 0;
            let lowestSY = -Infinity;
            for (let i = 0; i < slide.samples.length; i += 4) {
              const pt = slide.samples[i];
              const sx = vw / 2 + (pt.x - cx) * z;
              const sy = scY + (pt.y - cy) * z;
              const marginPx = carHalfDiagPx * 0.85 + smokeMarginWu * z * 0.4;
              lowestSY = Math.max(lowestSY, sy + marginPx);
              const ovL = Math.max(0, Math.max(driftBox.left, padL) - (sx - marginPx));
              const ovR = Math.max(0, (sx + marginPx) - Math.min(driftBox.right, padR));
              const ovT = Math.max(0, Math.max(driftBox.top, padT) - (sy - marginPx));
              const ovB = Math.max(0, (sy + marginPx) - Math.min(driftBox.bottom, padB));
              maxOverflow = Math.max(maxOverflow, ovL, ovR, ovT, ovB);
            }

            const endSX = vw / 2 + (slide.endX - cx) * z;
            const endSY = scY + (slide.endY - cy) * z;
            const inBandX = endSX >= targetLeftSX && endSX <= targetRightSX;
            const distBandX = endSX < targetLeftSX ? targetLeftSX - endSX : endSX > targetRightSX ? endSX - targetRightSX : 0;
            const clearRole = endSY - roleBox.bottom;
            const clearSkip = vh - BOTTOM_SAFE_PX - endSY;
            const minClear = Math.min(clearRole, clearSkip);

            const contained = maxOverflow <= 1 && minClear >= 1.5 * LC * z;
            const scoreUncrossed =
              (contained ? 50000 : -maxOverflow * 200) +
              (inBandX ? 6000 : -distBandX * 30) +
              (minClear >= 1.5 * LC * z ? 3000 : (minClear - 1.5 * LC * z) * 40) -
              Math.abs(endSY - targetMidSY) * 6 -
              Math.max(0, lowestSY - driftBox.bottom) * 50;
            // Counting crossings is the slow part, and it can only lower the score
            if (scoreUncrossed <= bestScore) continue;

            let crossings = 0;
            for (let i = 0; i < slide.samples.length - 4; i += 4) {
              const a = slide.samples[i];
              const b = slide.samples[i + 4];
              for (let j = 0; j < rotPts.length - 8; j += 8) {
                const p1 = rotPts[j];
                const p2 = rotPts[j + 8];
                if (segIntersect(a.x, a.y, b.x, b.y, p1[0], p1[1], p2[0], p2[1])) {
                  crossings++;
                }
              }
            }
            const score = scoreUncrossed - crossings * 2000;

            if (score > bestScore) {
              bestScore = score;
              bestContained = contained;
              bestDrift = {
                ...slide,
                crossings,
                solver: {
                  entryDistLc: distMult,
                  entryAngOff: angOff,
                  turnDir,
                  sweepDeg,
                  radiusScale,
                  lenScale,
                  circuitShrinkPct,
                  crossings,
                  fallbackUsed,
                },
              };

              const handle = Math.max(16, (distMult * LC) * 0.42);
              const c1x = sfX + Math.cos(sfRad) * handle;
              const c1y = sfY + Math.sin(sfRad) * handle;
              const c2x = ex - Math.cos(eRad) * handle;
              const c2y = ey - Math.sin(eRad) * handle;
bestExit = Array.from({ length: 49 }, (_, i): [number, number] => {
                const u = i / 48, v = 1 - u;
                const b0 = v * v * v, b1 = 3 * v * v * u, b2 = 3 * v * u * u, b3 = u * u * u;
                return [
                  b0 * sfX + b1 * c1x + b2 * c2x + b3 * ex,
                  b0 * sfY + b1 * c1y + b2 * c2y + b3 * ey,
                ];
              });
            }
          }
        }
      }
    }
  }

  const d = bestDrift!;
  return { drift: d, exitArcPts: bestExit, fullyContained: bestContained };
}

export function selectBestCircuitOrientation(
  vw: number,
  vh: number,
  nameRoleBox: ScreenBox | null,
  nameOnlyBox: ScreenBox | null,
): CircuitFitResult {
  const isPortrait = isPortraitViewport(vw, vh);

  const fallbackRoleBox: ScreenBox = isPortrait
    ? { left: vw * 0.08, top: vh * 0.10, right: vw * 0.92, bottom: vh * 0.34 }
    : { left: vw * 0.21, top: vh * 0.22, right: vw * 0.79, bottom: vh * 0.44 };
  const infield = nameRoleBox ?? fallbackRoleBox;
  const nameBox = nameOnlyBox ?? infield;

  const rotations: TrackRotation[] = isPortrait ? [0] : [0, 90, 180, 270];
  const directions: (1 | -1)[] = [1, -1];

  // Pick best rotation & direction first
  let bestScore = -Infinity;
  let bestRot: TrackRotation = isPortrait ? 0 : 90;
  let bestDir: 1 | -1 = 1;
  let bestRotPts: [number, number][] = [];
  let bestBounds: WorldBounds = { x: 0, y: 0, w: 900, h: 460 };
  let bestSfX = 0, bestSfY = 0, bestSfAng = 0, bestClear = 0, bestSfBot = 0;

  for (const rot of rotations) {
    const { pts: rotPts, bounds } = layoutCircuit(rot);
    const cx = bounds.x + bounds.w / 2;
    const cy = bounds.y + bounds.h / 2;
    const z = fitScaleForBounds(vw, vh, bounds, isPortrait, 0);
    const scY = getFitScreenCenterY(vh, isPortrait);
    const [sfX, sfY] = rotPts[CIRCUIT_START_INDEX];
    const sfBottomFrac = (scY + (sfY - cy) * z) / vh;

    let minClear = Infinity;
    for (let i = 0; i < rotPts.length; i += 4) {
      const sx = vw / 2 + (rotPts[i][0] - cx) * z;
      const sy = scY + (rotPts[i][1] - cy) * z;
      const dx = Math.max(infield.left - sx, 0, sx - infield.right);
      const dy = Math.max(infield.top - sy, 0, sy - infield.bottom);
      minClear = Math.min(minClear, Math.hypot(dx, dy));
    }

    for (const dir of directions) {
      const nPts = rotPts.length;
      const [nx2, ny2] = rotPts[(CIRCUIT_START_INDEX + dir + nPts) % nPts];
      const [px2, py2] = rotPts[(CIRCUIT_START_INDEX - dir + nPts) % nPts];
      const sfAngleDeg = Math.atan2(ny2 - py2, nx2 - px2) * (180 / Math.PI);
      const score = (isPortrait ? 0 : (sfBottomFrac >= 0.70 ? 10000 : 0)) + minClear * 10 + (rot === 90 && !isPortrait ? 200 : 0) + (dir === 1 ? 20 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestRot = rot;
        bestDir = dir;
        bestRotPts = rotPts;
        bestBounds = bounds;
        bestSfX = sfX;
        bestSfY = sfY;
        bestSfAng = sfAngleDeg;
        bestClear = minClear;
        bestSfBot = sfBottomFrac;
      }
    }
  }

  const ordered = orderFromStart(bestRotPts, bestDir);

  // Run solver with exact fallback order:
  // 1) nominal (lenScale=1.0, shrink=0%)
  // 2) shorten slide down to min 4 Lc (lenScale=0.85, 0.75)
  // 3) shrink circuit in 2% steps up to 12%
  const attempts: [number, number, string][] = [
    [1.0, 0, 'none'],
    [0.90, 0, 'shorten-slide-0.90'],
    [0.82, 0, 'shorten-slide-0.82'],
    [0.82, 4, 'circuit-shrink-4%'],
    [0.82, 8, 'circuit-shrink-8%'],
    [0.82, 12, 'circuit-shrink-12%'],
  ];

  const cx = bestBounds.x + bestBounds.w / 2;
  const cy = bestBounds.y + bestBounds.h / 2;
  const scY = getFitScreenCenterY(vh, isPortrait);

  let finalSolved: ReturnType<typeof solveDriftForCircuit> | null = null;
  let finalShrink = 0;
  let finalDriftBox: ScreenBox = { left: 0, top: 0, right: vw, bottom: vh };

  for (const [lenScale, shrinkPct, fbLabel] of attempts) {
    const z = fitScaleForBounds(vw, vh, bestBounds, isPortrait, shrinkPct);
    const driftBox = computeDriftBoxScreen(vw, vh, nameBox, infield, LC * z, isPortrait);
    const solved = solveDriftForCircuit(
      bestSfX, bestSfY, bestSfAng, ordered, cx, cy, z, scY, vw, vh, nameBox, infield, driftBox, lenScale, shrinkPct, fbLabel,
    );
    finalSolved = solved;
    finalShrink = shrinkPct;
    finalDriftBox = driftBox;
    if (solved.fullyContained) break;
  }

  // Part 6: check start strip visibility at follow zoom
  const zFollow = ((vw < 640 ? 0.50 : 0.24) * vw) / LC;
  let prerollGapLc = 0.35;
  let stripWidthMult = 1.5;
  const stripHalfScreen = 0.5 * stripWidthMult * CAR_WIDTH * zFollow;
  const noseOffsetScreen = (prerollGapLc + 0.5) * LC * zFollow;
  if (noseOffsetScreen + stripHalfScreen > Math.min(vw, vh) * 0.44) {
    prerollGapLc = 0.15;
    stripWidthMult = 1.2;
  }

  return {
    exitArcPts: finalSolved!.exitArcPts,
    sfX: bestSfX,
    sfY: bestSfY,
    sfAngleDeg: bestSfAng,
    bounds: bestBounds,
    cx,
    cy,
    isPortrait,
    chosenRotation: bestRot,
    chosenDirection: bestDir,
    clearancePx: bestClear,
    sfBottomFrac: bestSfBot,
    circuitShrinkPct: finalShrink,
    driftBoxScreen: finalDriftBox,
    prerollGapLc,
    stripWidthMult,
    drift: finalSolved!.drift,
    worldPts: ordered,
  };
}
