/**
 * lib/introDrive.ts
 *
 * How the car drives the intro. The whole run (grid, lap, exit, drift, stop) is
 * one continuous path with one speed profile, sampled into a table before the
 * intro starts, so nothing hitches where one part ends and the next begins:
 *
 *   1. Speed follows the corners: slower where the circuit bends, limited by how
 *      hard the car can accelerate and brake, and scaled so the lap takes
 *      exactly LAUNCH to DRIFT_START.
 *   2. Distance and slip angle are then smoothed over time.
 *   3. Position, heading, steering, tyre marks and camera all read that table.
 */
import { T, clamp01 } from '../hooks/useIntroClock';
import {
  LC,
  REAR_AXLE_DIST,
  REAR_HALF_TRACK,
  FRONT_AXLE_DIST,
  FRONT_HALF_TRACK,
  evaluateDriftV3,
  type CircuitFitResult,
} from './introTrack';

type Pt = [number, number];

const RATE = 120;          // table samples per second
const STEP = 2;            // path spacing, world units
const T0 = T.WORLD_START;  // table start
const T1 = T.WORLD_FADE_END + 0.5;
const MAX_TURN = 7;        // radians per second
const TICKS = Math.ceil((T1 - T0) * RATE) + 1;

export interface CarPose {
  x: number;
  y: number;
  /** Heading of the body, radians */
  angle: number;
  /** Front wheel angle relative to the body, radians */
  steer: number;
  /** World units per second */
  speed: number;
  /** 0 to 1 */
  braking: number;
  /** Sideways slide, 0 to 1 */
  slip: number;
  /** Distance driven past the start line (negative on the grid) */
  dist: number;
}

export interface TyreMark {
  x: number;
  y: number;
  alpha: number;
}

export interface Drive {
  /** Circuit length in world units */
  trackLen: number;
  /** Circuit centre line from the start line, one point every `trackStep` */
  trackPts: Pt[];
  trackStep: number;
  poseAt: (tSec: number) => CarPose;
  /** Where the follow camera looks: the car's path, smoothed and slightly ahead */
  focusAt: (tSec: number) => { x: number; y: number };
  /** Rubber laid by each wheel; sample i belongs to time marksStart + i / marksRate */
  marks: TyreMark[][];
  marksStart: number;
  marksRate: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Evenly spaced points along a polyline. */
function resample(pts: Pt[], step: number): { pts: Pt[]; step: number; length: number } {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const length = cum[cum.length - 1];
  const n = Math.max(2, Math.round(length / step));
  const out: Pt[] = [];
  let j = 0;
  for (let i = 0; i <= n; i++) {
    const d = (i / n) * length;
    while (j < cum.length - 2 && cum[j + 1] < d) j++;
    const f = (d - cum[j]) / (cum[j + 1] - cum[j] || 1);
    out.push([lerp(pts[j][0], pts[j + 1][0], f), lerp(pts[j][1], pts[j + 1][1], f)]);
  }
  return { pts: out, step: length / n, length };
}

/** Gaussian smoothing; values beyond the ends repeat the end value. */
function smooth(values: Float64Array, sigma: number): Float64Array {
  const r = Math.ceil(sigma * 3);
  const weights: number[] = [];
  for (let k = -r; k <= r; k++) weights.push(Math.exp(-(k * k) / (2 * sigma * sigma)));
  const total = weights.reduce((a, b) => a + b, 0);
  const last = values.length - 1;
  return values.map((_, i) => {
    let sum = 0;
    for (let k = -r; k <= r; k++) {
      sum += values[Math.max(0, Math.min(last, i + k))] * weights[k + r];
    }
    return sum / total;
  });
}

/** Reads a table at a fractional index. */
function at(values: Float64Array, idx: number): number {
  const i = Math.max(0, Math.min(values.length - 1.0001, idx));
  const lo = Math.floor(i);
  return lerp(values[lo], values[lo + 1], i - lo);
}

/**
 * Time at which each path sample is reached, from a standing start to the drift
 * entry speed. `cornerSpeed` is the most each sample can be taken at.
 */
function arrivalTimes(cornerSpeed: Float64Array, step: number, endSpeed: number, duration: number): Float64Array {
  const n = cornerSpeed.length;
  const speeds = new Float64Array(n);
  const times = new Float64Array(n);

  function solve(topSpeed: number): number {
    const accel = topSpeed * 1.25;
    const brake = topSpeed * 1.9;
    speeds[0] = 0;
    for (let i = 1; i < n; i++) {
      speeds[i] = Math.min(topSpeed, cornerSpeed[i], Math.sqrt(speeds[i - 1] ** 2 + 2 * accel * step));
    }
    speeds[n - 1] = Math.min(speeds[n - 1], endSpeed);
    for (let i = n - 2; i >= 0; i--) {
      speeds[i] = Math.min(speeds[i], Math.sqrt(speeds[i + 1] ** 2 + 2 * brake * step));
    }
    for (let i = 1; i < n; i++) times[i] = times[i - 1] + (2 * step) / (speeds[i - 1] + speeds[i]);
    return times[n - 1];
  }

  let slow = 50, fast = 20000;
  for (let i = 0; i < 40; i++) {
    const mid = (slow + fast) / 2;
    if (solve(mid) > duration) slow = mid; else fast = mid;
  }
  solve(fast);
  return times;
}

export function buildDrive(fit: CircuitFitResult): Drive {
  // ── Path: grid slot → start line → lap → exit curve → slide ────────────────
  const closed: Pt[] = [...fit.worldPts, fit.worldPts[0]];
  const track = resample(closed, STEP);
  const gridLen = (fit.prerollGapLc + 0.5) * LC;
  // The rear axle needs road behind the grid slot, the front axle beyond the stop
  const margin = REAR_AXLE_DIST + 8 * STEP;
  const lead = track.pts.slice(-Math.ceil((gridLen + margin) / track.step) - 1, -1);
  const end = fit.drift.samples[fit.drift.samples.length - 1];
  const endRad = (end.angleDeg * Math.PI) / 180;
  const runOff: Pt[] = [1, 2, 3].map((k) => [end.x + Math.cos(endRad) * k * 20, end.y + Math.sin(endRad) * k * 20]);
  const slide = fit.drift.samples.slice(1).map((s): Pt => [s.x, s.y]);
  const toDrift = [...lead, ...track.pts, ...fit.exitArcPts.slice(1)];
  const path = resample([...toDrift, ...slide, ...runOff], STEP);
  const startLine = lead.length * track.step;
  const gridAt = startLine - gridLen;                    // where the car waits
  const driftAt = resample(toDrift, STEP).length;        // where the slide begins
  const slideLen = path.length - 60 - driftAt;           // and how far it goes

  // Rounding the joints and the traced circuit's jitter; the line is drawn from
  // the same points, so car and line still agree.
  const px = smooth(Float64Array.from(path.pts, (p) => p[0]), 7);
  const py = smooth(Float64Array.from(path.pts, (p) => p[1]), 7);
  const n = px.length;

  const heading = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let h = Math.atan2(py[b] - py[a], px[b] - px[a]);
    if (i > 0) {
      while (h - heading[i - 1] > Math.PI) h -= 2 * Math.PI;
      while (h - heading[i - 1] < -Math.PI) h += 2 * Math.PI;
    }
    heading[i] = h;
  }
  const bend = smooth(
    heading.map((_, i) => (heading[Math.min(n - 1, i + 1)] - heading[Math.max(0, i - 1)]) / (2 * path.step)),
    8,
  );

  // ── Speed ─────────────────────────────────────────────────────────────────
  const from = Math.round(gridAt / path.step);
  const rearAt = REAR_AXLE_DIST / path.step, frontAt = FRONT_AXLE_DIST / path.step;
  const bodyHeading = heading.map((_, i) => {
    let h = Math.atan2(at(py, i + frontAt) - at(py, i - rearAt), at(px, i + frontAt) - at(px, i - rearAt));
    while (h - heading[i] > Math.PI) h -= 2 * Math.PI;
    while (h - heading[i] < -Math.PI) h += 2 * Math.PI;
    return h;
  });
  // Corners are taken at whatever speed turns the body no faster than MAX_TURN
  const cornerSpeed = smooth(
    bodyHeading.map((_, i) => {
      const rate = Math.abs(bodyHeading[Math.min(n - 1, i + 2)] - bodyHeading[Math.max(0, i - 2)]) / (4 * path.step);
      return Math.min(2000, Math.max(260, MAX_TURN / Math.max(1e-6, rate)));
    }),
    3,
  ).slice(from, Math.round(driftAt / path.step) + 1);
  const driftDur = T.DRIFT_END - T.DRIFT_START;
  const times = arrivalTimes(cornerSpeed, path.step, (2.4 * slideLen) / driftDur, T.DRIFT_START - T.LAUNCH);

  // ── Time tables ───────────────────────────────────────────────────────────
  const rawDist = new Float64Array(TICKS);
  const rawSlip = new Float64Array(TICKS);
  let j = 0;
  for (let i = 0; i < TICKS; i++) {
    const t = T0 + i / RATE;
    rawDist[i] = gridAt;
    if (t <= T.LAUNCH) continue;
    if (t < T.DRIFT_START) {
      const since = t - T.LAUNCH;
      while (j < cornerSpeed.length - 2 && times[j + 1] < since) j++;
      rawDist[i] = (from + j + clamp01((since - times[j]) / (times[j + 1] - times[j] || 1))) * path.step;
    } else {
      const { distFrac, betaDeg } = evaluateDriftV3(clamp01((t - T.DRIFT_START) / driftDur), fit.drift.turnDir);
      rawDist[i] = driftAt + distFrac * slideLen;
      rawSlip[i] = (betaDeg * Math.PI) / 180;
    }
  }
  const dist = smooth(rawDist, 0.07 * RATE);
  const slipAngle = smooth(rawSlip, 0.09 * RATE);

  const speed = smooth(dist.map((_, i) => (dist[Math.min(TICKS - 1, i + 1)] - dist[Math.max(0, i - 1)]) * RATE * 0.5), 4);
  const accel = smooth(speed.map((_, i) => (speed[Math.min(TICKS - 1, i + 1)] - speed[Math.max(0, i - 1)]) * RATE * 0.5), 8);
  const topSpeed = speed.reduce((a, b) => Math.max(a, b), 1);

  // Both axles stay on the path, as on a real car: the body cuts tight corners
  // and turns smoothly through them.
  const wheelbase = REAR_AXLE_DIST + FRONT_AXLE_DIST;
  const carX = new Float64Array(TICKS), carY = new Float64Array(TICKS), travel = new Float64Array(TICKS);
  for (let i = 0; i < TICKS; i++) {
    const rear = (dist[i] - REAR_AXLE_DIST) / path.step, front = (dist[i] + FRONT_AXLE_DIST) / path.step;
    const rx = at(px, rear), ry = at(py, rear), fx = at(px, front), fy = at(py, front);
    carX[i] = lerp(rx, fx, REAR_AXLE_DIST / wheelbase);
    carY[i] = lerp(ry, fy, REAR_AXLE_DIST / wheelbase);
    let h = Math.atan2(fy - ry, fx - rx);
    if (i > 0) {
      while (h - travel[i - 1] > Math.PI) h -= 2 * Math.PI;
      while (h - travel[i - 1] < -Math.PI) h += 2 * Math.PI;
    }
    travel[i] = h;
  }
  const curve = smooth(dist.map((d) => at(bend, d / path.step)), 9);

  const maxSteer = 0.5;
  // Into the corner on the lap, against the slide in the drift
  const steer = curve.map((k, i) =>
    maxSteer * Math.tanh((Math.atan(wheelbase * k) * 1.5 - slipAngle[i] * 0.72) / maxSteer),
  );

  const focusX = smooth(carX, 0.085 * RATE);
  const focusY = smooth(carY, 0.085 * RATE);
  const LEAD = 0.025 * RATE;

  function poseAt(tSec: number): CarPose {
    const i = (tSec - T0) * RATE;
    const beta = at(slipAngle, i);
    return {
      x: at(carX, i),
      y: at(carY, i),
      angle: at(travel, i) + beta,
      steer: at(steer, i),
      speed: at(speed, i),
      braking: clamp01((-at(accel, i) / topSpeed - 0.15) * 1.1),
      slip: clamp01(Math.abs(beta) / 0.8),
      dist: at(dist, i) - startLine,
    };
  }

  // ── Tyre marks ────────────────────────────────────────────────────────────
  const marksStart = T.DRIFT_START - 0.25;
  const marksRate = 240;
  const marksCount = Math.ceil((T.DRIFT_END + 0.1 - marksStart) * marksRate);
  const wheels = [
    { along: -REAR_AXLE_DIST, across: -REAR_HALF_TRACK, strength: 1 },
    { along: -REAR_AXLE_DIST, across: REAR_HALF_TRACK, strength: 1 },
    { along: FRONT_AXLE_DIST, across: -FRONT_HALF_TRACK, strength: 0.4 },
    { along: FRONT_AXLE_DIST, across: FRONT_HALF_TRACK, strength: 0.4 },
  ];
  const marks = wheels.map(({ along, across, strength }) =>
    Array.from({ length: marksCount }, (_, i): TyreMark => {
      const p = poseAt(marksStart + i / marksRate);
      const cos = Math.cos(p.angle), sin = Math.sin(p.angle);
      return {
        x: p.x + along * cos - across * sin,
        y: p.y + along * sin + across * cos,
        alpha: strength * clamp01(p.slip * 1.5) * clamp01(p.speed / 60),
      };
    }),
  );

  // The visible line uses the same rounded points as the car
  const first = Math.round(startLine / path.step);
  const count = Math.round(track.length / path.step);
  const trackPts = Array.from({ length: count + 1 }, (_, i): Pt => [px[first + i], py[first + i]]);

  return {
    trackLen: track.length,
    trackPts,
    trackStep: path.step,
    poseAt,
    focusAt: (tSec) => {
      const i = (tSec - T0) * RATE + LEAD;
      return { x: at(focusX, i), y: at(focusY, i) };
    },
    marks,
    marksStart,
    marksRate,
  };
}
