/**
 * lib/introScene.ts
 *
 * Paints the intro's world on one canvas: asphalt, circuit, tyre marks, smoke,
 * car and the name. Each frame is a pure function of the clock, and everything
 * expensive (car layers, smoke puff, asphalt grain) is painted once up front.
 */
import { T, clamp01, smootherstep, settle, span } from '../hooks/useIntroClock';
import { CAR_BOX, CAR_LAYERS, FRONT_TYRE_BOX, FRONT_WHEEL } from './carArt';
import { buildDrive, type CarPose, type Drive } from './introDrive';
import {
  CAR_WIDTH,
  LC,
  REAR_AXLE_DIST,
  REAR_HALF_TRACK,
  fitScaleForBounds,
  getFitScreenCenterY,
  selectBestCircuitOrientation,
  type CircuitFitResult,
  type ScreenBox,
} from './introTrack';
import { NAME_GLYPHS, NAME_VIEW_H } from './nameGlyphs';
import { introContent } from './introContent';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mixLog = (a: number, b: number, t: number) => a * Math.pow(b / a, t);

// ─── Name layout ─────────────────────────────────────────────────────────────

const NAME = (() => {
  let x = 0;
  const letters = [...introContent.name].map((ch) => {
    const glyph = NAME_GLYPHS[ch] ?? { adv: 700, d: '' };
    const letter = { x, adv: glyph.adv, path: new Path2D(glyph.d) };
    x += glyph.adv;
    return letter;
  });
  return { letters, width: x };
})();

export interface NameLayout {
  left: number;
  top: number;
  width: number;
  height: number;
  roleTop: number;
  helloBottom: number;
}

export function layoutName(vw: number, vh: number): NameLayout {
  const portrait = vw < 640 || vw < vh;
  const pad = Math.max(16, Math.min(48, vw * 0.04));
  const height = Math.min(((vw - 2 * pad) * 0.94 * NAME_VIEW_H) / NAME.width, vw * 0.142, vh * 0.26);
  const width = (height * NAME.width) / NAME_VIEW_H;
  const top = vh * (portrait ? 0.24 : 0.39) - height * 0.6;
  return { left: (vw - width) / 2, top, width, height, roleTop: top + height * 1.12 + 10, helloBottom: top + height * 0.02 };
}

// ─── Pre-painted sprites ─────────────────────────────────────────────────────

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return [canvas, canvas.getContext('2d')!];
}

/** Full-size picture plus halved copies, so the car stays clean when it is small. */
type Sprite = HTMLCanvasElement[];

async function rasterise(svg: string, box: { w: number; h: number }, pxPerUnit: number): Promise<Sprite> {
  const w = Math.ceil(box.w * pxPerUnit), h = Math.ceil(box.h * pxPerUnit);
  const img = new Image();
  img.src = `data:image/svg+xml,${encodeURIComponent(svg.replace('<svg ', `<svg width="${w}" height="${h}" `))}`;
  await img.decode();
  const levels: Sprite = [];
  let source: CanvasImageSource = img;
  for (let k = 1; k === 1 || w / k >= 60; k *= 2) {
    const [canvas, ctx] = makeCanvas(w / k, h / k);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    levels.push(canvas);
    source = canvas;
  }
  return levels;
}

function pick(sprite: Sprite, screenWidth: number): HTMLCanvasElement {
  let k = 0;
  while (k < sprite.length - 1 && sprite[k + 1].width >= screenWidth) k++;
  return sprite[k];
}

function hash(i: number, seed: number): number {
  const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** A soft, uneven puff built from many faint blobs. */
function paintPuff(rgb: string): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(256, 256);
  for (let i = 0; i < 46; i++) {
    const a = hash(i, 1) * Math.PI * 2;
    const d = Math.sqrt(hash(i, 2)) * 62;
    const r = 26 + hash(i, 3) * 36;
    const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},0.10)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  return canvas;
}

/** Seamless asphalt grain: fine speckle, darker and lighter than the ground. */
function paintGrain(dark: boolean): HTMLCanvasElement {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);
  for (let i = 0; i < 15000; i++) {
    const x = hash(i, 4) * size, y = hash(i, 5) * size;
    const r = 0.45 + hash(i, 6) ** 4 * 1.3;
    const light = hash(i, 7) > 0.45;
    const a = 0.05 + hash(i, 8) * 0.13;
    ctx.fillStyle = light ? `rgba(255,250,240,${dark ? a * 0.7 : a * 2.2})` : `rgba(0,0,0,${dark ? a * 2 : a * 0.8})`;
    ctx.beginPath();
    for (const ox of x < 3 ? [0, size] : x > size - 3 ? [0, -size] : [0]) {
      for (const oy of y < 3 ? [0, size] : y > size - 3 ? [0, -size] : [0]) {
        ctx.moveTo(x + ox + r, y + oy);
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }
  return canvas;
}

function paintGlow(rgb: string): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (let i = 0; i <= 10; i++) {
    const p = i / 10;
    g.addColorStop(p, `rgba(${rgb},${((1 - p) ** 2.4).toFixed(4)})`);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return canvas;
}

// ─── Smoke ───────────────────────────────────────────────────────────────────

interface Puff {
  born: number;
  life: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  spin: number;
  alpha: number;
}

function planSmoke(drive: Drive): Puff[] {
  const puffs: Puff[] = [];
  const COUNT = 110;
  for (let i = 0; i < COUNT; i++) {
    const born = lerp(T.DRIFT_START - 0.05, T.DRIFT_END - 0.1, i / COUNT);
    const p = drive.poseAt(born);
    const strength = p.slip * clamp01(p.speed / 260);
    if (strength < 0.04) continue;
    const side = i % 2 ? 1 : -1;
    const cos = Math.cos(p.angle), sin = Math.sin(p.angle);
    const kick = p.speed * 0.16;
    const spread = (hash(i, 9) - 0.5) * 34;
    puffs.push({
      born,
      life: 1.1 + hash(i, 10) * 0.9,
      x: p.x - REAR_AXLE_DIST * cos - side * REAR_HALF_TRACK * sin,
      y: p.y - REAR_AXLE_DIST * sin + side * REAR_HALF_TRACK * cos,
      vx: -cos * kick - sin * spread,
      vy: -sin * kick + cos * spread,
      size: 0.75 + hash(i, 11) * 0.6,
      spin: (hash(i, 12) - 0.5) * 1.6,
      alpha: Math.min(1, strength * 1.3),
    });
  }
  return puffs;
}

const GLOW_LAYERS = 11;

// ─── Scene ───────────────────────────────────────────────────────────────────

export interface IntroScene {
  resize: () => void;
  /** `mapRect`: where the page's track map draws the circuit, once known */
  draw: (tSec: number, exit: { start: number; quick: boolean; mapRect: DOMRect | null }) => void;
  /** The circuit pose chosen for this screen */
  fit: () => CircuitFitResult;
}

export async function createIntroScene(canvas: HTMLCanvasElement, dark: boolean): Promise<IntroScene> {
  const ctx = canvas.getContext('2d')!;
  let dpr = Math.min(2, window.devicePixelRatio || 1);

  // Slow graphics: after a run of late frames, draw fewer pixels instead of
  // letting the motion stutter
  let lite = false;
  let lastDraw = 0;
  let late = 0;
  function watchFrameRate() {
    const now = performance.now();
    const gap = now - lastDraw;
    lastDraw = now;
    if (lite || gap > 250) return;
    late = gap > 24 ? late + 1 : Math.max(0, late - 0.5);
    if (late < 12) return;
    lite = true;
    dpr = Math.min(1, dpr);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
  }

  const colors = dark
    ? { text: '#E6EAF0', track: '255,122,26', hot: '255,214,170', smoke: '206,212,222', smokeAlpha: 0.62, rubber: '4,5,7', shadow: 0.7, pool: 0.34 }
    : { text: '#14181F', track: '232,99,10', hot: '255,160,80', smoke: '255,253,248', smokeAlpha: 0.95, rubber: '28,26,26', shadow: 0.42, pool: 0.2 };

  const follow = () => {
    const vw = window.innerWidth;
    return vw < 640 ? { rest: vw * 0.68, run: vw * 0.4 } : { rest: vw * 0.36, run: vw * 0.19 };
  };

  const carPxPerUnit = Math.min(3, (follow().rest * 1.08 * dpr) / CAR_BOX.w);
  const [chassis, frontTyre, lightUp, lightDown, shadow] = await Promise.all([
    rasterise(CAR_LAYERS.chassis, CAR_BOX, carPxPerUnit),
    rasterise(CAR_LAYERS.frontTyre, FRONT_TYRE_BOX, carPxPerUnit),
    rasterise(CAR_LAYERS.lightUp, CAR_BOX, carPxPerUnit),
    rasterise(CAR_LAYERS.lightDown, CAR_BOX, carPxPerUnit),
    rasterise(CAR_LAYERS.shadow, CAR_BOX, carPxPerUnit / 2),
  ]);
  const puff = paintPuff(colors.smoke);
  const grain = ctx.createPattern(paintGrain(dark), 'repeat')!;
  const pool = paintGlow(colors.track);
  const brakeGlow = paintGlow('255,58,32');

  let vw = 0, vh = 0;
  let fit!: CircuitFitResult;
  let drive!: Drive;
  let smoke: Puff[] = [];
  let name!: NameLayout;
  let trackPath!: Path2D;
  let glowPath!: Path2D;

  function resize() {
    vw = window.innerWidth;
    vh = window.innerHeight;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);

    name = layoutName(vw, vh);
    const nameBox: ScreenBox = { left: name.left, top: name.top, right: name.left + name.width, bottom: name.top + name.height };
    fit = selectBestCircuitOrientation(vw, vh, { ...nameBox, bottom: name.roleTop + 28 }, nameBox);
    drive = buildDrive(fit);
    smoke = planSmoke(drive);
    trackPath = new Path2D();
    drive.trackPts.forEach(([x, y], i) => (i ? trackPath.lineTo(x, y) : trackPath.moveTo(x, y)));
    glowPath = new Path2D();
    drive.trackPts.forEach(([x, y], i) => { if (i % 4 === 0) glowPath[i ? 'lineTo' : 'moveTo'](x, y); });
  }

  // ── Camera ────────────────────────────────────────────────────────────────
  function cameraAt(tSec: number) {
    const { rest, run } = follow();
    const push = lerp(0.93, 1.03, smootherstep(span(tSec, T.WORLD_START - 0.6, T.LAUNCH + 0.8)));
    const near = mixLog((rest * push) / LC, run / LC, smootherstep(span(tSec, T.LAUNCH, T.CAM_RUN_END)));
    const far = fitScaleForBounds(vw, vh, fit.bounds, fit.isPortrait, fit.circuitShrinkPct);
    const pull = smootherstep(span(tSec, T.CAM_PULL_START, T.CAM_PULL_END));
    const zoom = mixLog(near, far, pull);
    // Leave the car only as fast as the view widens, so it never slips off screen
    const reach = pull <= 0 ? 0 : (1 / zoom - 1 / near) / (1 / far - 1 / near);
    const focus = drive.focusAt(tSec);
    return {
      zoom,
      x: lerp(focus.x, fit.bounds.x + fit.bounds.w / 2, reach),
      y: lerp(focus.y, fit.bounds.y + fit.bounds.h / 2, reach),
      screenY: lerp(vh / 2, getFitScreenCenterY(vh, fit.isPortrait), pull),
      pull,
    };
  }

  // ── Layers ────────────────────────────────────────────────────────────────
  function drawAsphalt(tSec: number, zoom: number, pull: number, alpha: number) {
    if (alpha <= 0.01) return;
    // Smear the grain along the direction of travel, like a camera shutter would
    const a = drive.focusAt(tSec - 0.011), b = drive.focusAt(tSec + 0.011);
    const dx = b.x - a.x, dy = b.y - a.y;
    const taps = lite ? 1 : Math.min(5, 1 + Math.floor(Math.hypot(dx, dy) * zoom / 2.5));
    // Fast ground blurs away to almost nothing
    const blurred = 1 - 0.55 * clamp01((Math.hypot(dx, dy) * zoom) / 60);
    const x0 = -vw / zoom, size = (2 * Math.max(vw, vh)) / zoom;
    const scale = 0.26;
    for (let i = 0; i < taps; i++) {
      const f = taps === 1 ? 0 : i / (taps - 1) - 0.5;
      ctx.save();
      ctx.globalAlpha = (alpha * (1 - pull) * blurred) / taps ** 0.75;
      const c = drive.focusAt(tSec);
      ctx.translate(dx * f, dy * f);
      ctx.scale(scale, scale);
      ctx.fillStyle = grain;
      ctx.fillRect((c.x + x0) / scale, (c.y - size / 2) / scale, size / scale, size / scale);
      ctx.restore();
    }
  }

  function strokeTrack(zoom: number, painted: number, alpha: number, glow: number) {
    if (painted <= 0 || alpha <= 0.002) return;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (painted < drive.trackLen) ctx.setLineDash([painted, drive.trackLen * 2]);

    if (glow > 0.01) {
      // Many faint layers, so the falloff has no visible steps
      for (let i = 0; i < GLOW_LAYERS; i++) {
        const width = 6 + 46 * (i / (GLOW_LAYERS - 1)) ** 1.5;
        ctx.strokeStyle = `rgba(${colors.track},${0.055 * (1 - i / GLOW_LAYERS) ** 0.8 * alpha * glow})`;
        ctx.lineWidth = Math.max(width, (width * 0.3) / zoom);
        ctx.stroke(glowPath);
      }
    }
    ctx.strokeStyle = `rgba(${colors.track},${alpha})`;
    ctx.lineWidth = Math.max(4.2, 2.5 / zoom);
    ctx.stroke(trackPath);
    ctx.restore();
  }

  /** Fresh paint glows brighter just behind the car, then cools to orange. */
  function drawHotTail(zoom: number, painted: number, alpha: number) {
    const TAIL = 260;
    const end = Math.min(painted, drive.trackLen);
    const from = Math.max(0, painted - TAIL);
    if (alpha <= 0.01 || end <= from) return;
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.lineWidth = Math.max(2.2, 1.4 / zoom);
    const step = drive.trackStep * 3;
    for (let d = from; d < end; d += step) {
      const i = Math.floor(d / drive.trackStep);
      const j = Math.min(drive.trackPts.length - 1, i + 3);
      const heat = clamp01(1 - (painted - d) / TAIL);
      ctx.strokeStyle = `rgba(${colors.hot},${heat * heat * alpha})`;
      ctx.beginPath();
      ctx.moveTo(...drive.trackPts[i]);
      ctx.lineTo(...drive.trackPts[j]);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStartLine(alpha: number) {
    if (alpha <= 0.01) return;
    const sq = 0.115 * CAR_WIDTH;
    const rows = Math.round((fit.stripWidthMult * CAR_WIDTH) / sq);
    ctx.save();
    ctx.translate(fit.sfX, fit.sfY);
    ctx.rotate((fit.sfAngleDeg * Math.PI) / 180);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = (r + c) % 2 ? '#F2EFE6' : '#0C0F13';
        ctx.globalAlpha = alpha * 0.85;
        ctx.fillRect((c - 1) * sq, (r - rows / 2) * sq, sq + 0.05, sq + 0.05);
      }
    }
    ctx.restore();
  }

  function drawMarks(tSec: number, alpha: number) {
    const upto = Math.min(drive.marks[0].length - 1, Math.floor((tSec - drive.marksStart) * drive.marksRate));
    if (upto < 2 || alpha <= 0.01) return;
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    drive.marks.forEach((wheel, w) => {
      const width = (w < 2 ? 0.066 : 0.05) * LC;
      // Short overlapping runs keep the rubber continuous while its strength varies
      for (let i = 0; i < upto; i += 4) {
        const end = Math.min(upto, i + 4);
        const a = wheel[i].alpha * alpha;
        if (a < 0.02) continue;
        ctx.beginPath();
        ctx.moveTo(wheel[i].x, wheel[i].y);
        for (let k = i + 1; k <= end; k++) ctx.lineTo(wheel[k].x, wheel[k].y);
        ctx.strokeStyle = `rgba(${colors.rubber},${a * 0.22})`;
        ctx.lineWidth = width * 1.7;
        ctx.stroke();
        ctx.strokeStyle = `rgba(${colors.rubber},${a * 0.78})`;
        ctx.lineWidth = width;
        ctx.stroke();
      }
    });
    ctx.restore();
  }

  function drawSmoke(tSec: number, alpha: number) {
    if (alpha <= 0.01) return;
    ctx.save();
    for (const p of smoke) {
      const age = (tSec - p.born) / p.life;
      if (age <= 0 || age >= 1) continue;
      const drift = 1 - Math.exp(-3 * age);
      const size = p.size * LC * lerp(0.28, 1.15, settle(age * 0.9));
      ctx.globalAlpha = alpha * p.alpha * colors.smokeAlpha * Math.min(1, age * 7) * (1 - age) ** 1.6;
      ctx.save();
      ctx.translate(p.x + p.vx * drift, p.y + p.vy * drift);
      ctx.rotate(p.born * 40 + p.spin * age);
      ctx.drawImage(puff, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawCar(pose: CarPose, zoom: number, alpha: number) {
    if (alpha <= 0.005) return;
    const w = LC, h = (LC * CAR_BOX.h) / CAR_BOX.w;
    const unit = LC / CAR_BOX.w;
    const px = w * zoom * dpr;

    ctx.save();
    ctx.translate(pose.x, pose.y);

    // Light spilling onto the ground
    ctx.globalAlpha = alpha * colors.pool;
    const r = LC * 1.75;
    ctx.drawImage(pool, -r, -r, r * 2, r * 2);

    // The lamp overhead stays put, so the shadow's offset does not turn with the car
    ctx.save();
    ctx.translate(LC * 0.018, LC * 0.034);
    ctx.rotate(pose.angle);
    ctx.globalAlpha = alpha * colors.shadow;
    ctx.drawImage(pick(shadow, px), -w / 2, -h / 2, w, h);
    ctx.restore();

    ctx.rotate(pose.angle);

    if (pose.braking > 0.02) {
      const g = LC * 0.3;
      ctx.globalAlpha = alpha * pose.braking * 0.8;
      ctx.drawImage(brakeGlow, -w / 2 - g * 0.85, -g, g * 2, g * 2);
    }

    ctx.globalAlpha = alpha;
    const tw = FRONT_TYRE_BOX.w * unit, th = FRONT_TYRE_BOX.h * unit;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate((FRONT_WHEEL.x - CAR_BOX.w / 2) * unit, side * FRONT_WHEEL.y * unit);
      ctx.rotate(pose.steer);
      ctx.drawImage(pick(frontTyre, tw * zoom * dpr), -tw / 2, -th / 2, tw, th);
      ctx.restore();
    }
    ctx.drawImage(pick(chassis, px), -w / 2, -h / 2, w, h);

    // Reflections come from one fixed direction and slide across as the car turns
    const facing = Math.cos(pose.angle + 0.5);
    ctx.globalAlpha = alpha * (0.12 + 0.6 * clamp01(facing));
    ctx.drawImage(pick(lightUp, px), -w / 2, -h / 2, w, h);
    ctx.globalAlpha = alpha * (0.12 + 0.6 * clamp01(-facing));
    ctx.drawImage(pick(lightDown, px), -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  function drawName(tSec: number, leave: number) {
    if (tSec < T.NAME_START || leave >= 1) return;
    const p = span(tSec, T.NAME_START, T.NAME_END);
    const sweep = lerp(-0.12, 1.45, p + (smootherstep(p) - p) * 0.55);
    ctx.save();
    ctx.globalAlpha = 1 - leave;
    ctx.translate(name.left, name.top - leave * name.height * 0.08);
    const k = name.height / NAME_VIEW_H;
    ctx.scale(k, k);

    // One light passes over the whole word: ahead of it nothing, on its edge hot
    // orange, behind it the settled text colour.
    if (sweep < 1.4) {
      const g = ctx.createLinearGradient((sweep - 0.4) * NAME.width, 0, sweep * NAME.width, 0);
      g.addColorStop(0, colors.text);
      g.addColorStop(0.45, `rgb(${colors.hot})`);
      g.addColorStop(0.72, `rgb(${colors.track})`);
      g.addColorStop(1, `rgba(${colors.track},0)`);
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = colors.text;
    }
    for (const letter of NAME.letters) {
      const reached = (sweep - letter.x / NAME.width) / 0.42;
      const rise = (1 - settle(reached)) * NAME_VIEW_H * 0.09;
      ctx.save();
      // The gradient spans the word, so it must not move sideways with the letter
      ctx.translate(0, rise);
      const placed = new Path2D();
      placed.addPath(letter.path, new DOMMatrix([1, 0, 0, 1, letter.x, 0]));
      ctx.fill(placed, 'evenodd');
      ctx.restore();
    }
    ctx.restore();
  }

  return {
    resize,
    fit: () => fit,
    draw(tSec, exit) {
      watchFrameRate();
      const leaving = !exit.quick && tSec >= exit.start;
      const pExit = leaving ? clamp01((tSec - exit.start) / T.EXIT_DURATION) : 0;
      const travel = smootherstep(pExit);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);

      if (tSec >= T.WORLD_START) {
        const pose = drive.poseAt(tSec);
        const cam = cameraAt(tSec);
        const appear = smootherstep(span(tSec, T.WORLD_START, T.WORLD_END));
        const gone = Math.max(smootherstep(span(tSec, T.WORLD_FADE_START, T.WORLD_FADE_END)), smootherstep(pExit * 3));
        const world = appear * (1 - gone);

        const { bounds } = fit;
        let zoom = cam.zoom;
        let centerX = vw / 2 + (bounds.x + bounds.w / 2 - cam.x) * zoom;
        let centerY = cam.screenY + (bounds.y + bounds.h / 2 - cam.y) * zoom;
        if (travel > 0 && exit.mapRect) {
          const { left, top, width, height } = exit.mapRect;
          centerX = lerp(centerX, left + width / 2, travel);
          centerY = lerp(centerY, top + height / 2, travel);
          zoom = mixLog(zoom, width / bounds.w, travel);
        }

        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.scale(zoom, zoom);
        ctx.translate(-(bounds.x + bounds.w / 2), -(bounds.y + bounds.h / 2));

        drawAsphalt(tSec, zoom, cam.pull, world);
        drawStartLine(world);
        const painted = pose.dist - REAR_AXLE_DIST;
        // The circuit fades behind the name and lights up again to travel
        const line = Math.max(world, exit.mapRect ? smootherstep(pExit * 2.2) : 0);
        strokeTrack(zoom, painted, line, world);
        drawHotTail(zoom, painted, world);
        drawMarks(tSec, world);
        drawCar(pose, zoom, world);
        drawSmoke(tSec, world);
        ctx.restore();
      }

      drawName(tSec, smootherstep(pExit * 2.4));
    },
  };
}
