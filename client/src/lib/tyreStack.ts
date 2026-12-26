/**
 * lib/tyreStack.ts
 *
 * The 3D view of the skills: a stack of race tyres, one per category, with the
 * tool names running round the tread. Drag a tyre to spin it, click to pick it.
 * Loaded only when the visitor opens the 3D view, because it brings in three.js.
 */
import {
  AmbientLight,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  Scene,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface TyreSkill {
  area: string;
  tools: string[];
  /** Compound colour of the sidewall stripe */
  colour: string;
}

export interface TyreStack {
  select: (index: number) => void;
  dispose: () => void;
}

interface Options {
  skills: TyreSkill[];
  selected: number;
  reducedMotion: boolean;
  onSelect: (index: number) => void;
}

const RADIUS = 1.5;
const HEIGHT = 0.84;
const TREAD = 0.56;          // flat part of the tread that carries the words
const GAP = 0.05;
const RIM = 0.92;
const DRIFT_SPEED = 0.16;    // idle spin, radians per second
const GRAB = 0.0075;         // radians per dragged pixel
const TILT = 0.42;           // how far the camera looks down, radians
const DROP_TIME = 0.75;      // seconds for one tyre to land

/** Tyre outline from the rim over the shoulder and back, spun round the axle. */
function tyreProfile(): Vector2[] {
  const h = HEIGHT / 2;
  const shoulder = RADIUS - TREAD / 2 + 0.02;
  const pts = [new Vector2(RIM, -h * 0.78), new Vector2(RIM + 0.05, -h * 0.94)];
  const corner = (sign: 1 | -1) => {
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * (Math.PI / 2);
      const r = RADIUS - 0.16 + 0.16 * Math.sin(a);
      const y = TREAD / 2 + (h - TREAD / 2) * Math.cos(a);
      pts.push(new Vector2(r, sign * y));
    }
  };
  pts.push(new Vector2(shoulder, -h));
  corner(-1);
  const upper = pts.length;
  corner(1);
  pts.splice(upper, 11, ...pts.slice(upper).reverse());
  pts.push(new Vector2(shoulder, h), new Vector2(RIM + 0.05, h * 0.94), new Vector2(RIM, h * 0.78));
  return pts;
}

/** Tool names repeated round the tread as often as they fit, evenly spaced. */
function treadTexture(tools: string[], colour: string, anisotropy: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4096;
  canvas.height = Math.round((4096 * TREAD) / (2 * Math.PI * RADIUS));
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;

  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, width, height * 0.05);
  ctx.fillRect(0, height * 0.95, width, height * 0.05);

  ctx.font = `700 ${Math.round(height * 0.56)}px "Space Grotesk", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F4F1E8';
  const widths = tools.map((tool) => ctx.measureText(tool).width);
  const lap = widths.reduce((sum, w) => sum + w + height * 0.75, 0);
  const laps = Math.max(1, Math.floor(width / lap));
  const gap = (width - laps * widths.reduce((a, b) => a + b, 0)) / (laps * tools.length);
  let x = gap / 2;
  for (let lapNo = 0; lapNo < laps; lapNo++) {
    tools.forEach((tool, i) => {
      ctx.fillText(tool, x, height * 0.52);
      x += widths[i] + gap;
    });
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/** Soft round shadow under the stack. */
function shadowTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const fade = ctx.createRadialGradient(128, 128, 40, 128, 128, 128);
  fade.addColorStop(0, 'rgba(0,0,0,0.55)');
  fade.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 256, 256);
  return new CanvasTexture(canvas);
}

const settle = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 4);

export async function createTyreStack(host: HTMLElement, options: Options): Promise<TyreStack> {
  const { skills, reducedMotion, onSelect } = options;
  await document.fonts.load('700 1em "Space Grotesk"').catch(() => undefined);

  // Throws when WebGL is unavailable; the caller falls back to the grid
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const canvas = renderer.domElement;
  host.append(canvas);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.55;
  room.dispose();
  pmrem.dispose();
  const key = new DirectionalLight('#FFF1DC', 2.4);
  key.position.set(-3, 5, 5);
  const edge = new DirectionalLight('#FF8A28', 2.2);
  edge.position.set(5, 1.5, -3);
  scene.add(key, edge, new AmbientLight('#8FA6C8', 0.5));

  const camera = new PerspectiveCamera(26, 1, 0.1, 60);

  // ── Tyres ─────────────────────────────────────────────────────────────────
  const tyreShape = new LatheGeometry(tyreProfile(), 96);
  const treadShape = new CylinderGeometry(RADIUS + 0.004, RADIUS + 0.004, TREAD, 96, 1, true);
  const stripeShape = new TorusGeometry(1.2, 0.03, 10, 96).rotateX(Math.PI / 2);
  const rimShape = new CylinderGeometry(RIM + 0.01, RIM + 0.01, HEIGHT * 0.7, 64, 1, true);
  const dishShape = new CylinderGeometry(RIM, RIM * 0.92, 0.06, 64);
  const spokeShape = new CylinderGeometry(0.045, 0.075, RIM - 0.12, 10).rotateZ(Math.PI / 2).translate(RIM / 2 + 0.04, 0, 0);
  const hubShape = new CylinderGeometry(0.17, 0.2, 0.16, 32);
  const nutShape = new CylinderGeometry(0.09, 0.09, 0.1, 6);

  const rimMetal = new MeshStandardMaterial({ color: '#2A313B', metalness: 0.9, roughness: 0.32, side: 2 });
  const spokeMetal = new MeshStandardMaterial({ color: '#59636F', metalness: 0.95, roughness: 0.28 });
  const nutMetal = new MeshStandardMaterial({ color: '#FFB020', metalness: 0.6, roughness: 0.3 });

  const stackHeight = skills.length * HEIGHT + (skills.length - 1) * GAP;
  const tyres = skills.map(({ tools, colour }, i) => {
    const group = new Group();
    const rubber = new MeshStandardMaterial({ color: '#15181C', roughness: 0.62, metalness: 0.05 });
    const band = new MeshStandardMaterial({
      map: treadTexture(tools, colour, renderer.capabilities.getMaxAnisotropy()),
      transparent: true, roughness: 0.6, emissive: new Color('#FFFFFF'), emissiveIntensity: 0.25,
    });
    band.emissiveMap = band.map;
    const stripe = new MeshStandardMaterial({ color: colour, roughness: 0.5, emissive: new Color(colour), emissiveIntensity: 0.2 });

    const body = new Mesh(tyreShape, rubber);
    body.userData.index = i;
    const top = new Mesh(stripeShape, stripe);
    top.position.y = HEIGHT / 2 - 0.012;
    const bottom = top.clone();
    bottom.position.y = -top.position.y;
    const dish = new Mesh(dishShape, rimMetal);
    const hub = new Mesh(hubShape, spokeMetal);
    hub.position.y = 0.12;
    const nut = new Mesh(nutShape, nutMetal);
    nut.position.y = 0.23;
    group.add(body, new Mesh(treadShape, band), top, bottom, new Mesh(rimShape, rimMetal), dish, hub, nut);
    for (let s = 0; s < 10; s++) {
      const spoke = new Mesh(spokeShape, spokeMetal);
      spoke.position.y = 0.09;
      spoke.rotation.y = (s / 10) * Math.PI * 2;
      group.add(spoke);
    }
    scene.add(group);
    return {
      group, rubber, band, stripe,
      home: stackHeight / 2 - HEIGHT / 2 - i * (HEIGHT + GAP),
      spin: -Math.PI / 2 + 0.35 + i * 0.5,
      speed: 0,
      drift: (i % 2 ? -1 : 1) * DRIFT_SPEED,
      out: 0,       // 0 in the stack, 1 pulled out
      shift: 0,     // room made for the pulled-out tyre
      dim: 0,
    };
  });

  const shadowMap = shadowTexture();
  const shadow = new Mesh(new CircleGeometry(2.5, 48), new MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -stackHeight / 2 - 0.16;
  scene.add(shadow);

  // ── Size ──────────────────────────────────────────────────────────────────
  function resize() {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // Fits the stack plus the room a pulled-out tyre needs, both ways
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const distance = Math.max((stackHeight + 1.35) / 2 / half, 3.9 / 2 / half / camera.aspect) + RADIUS;
    camera.position.set(0, Math.sin(TILT) * distance, Math.cos(TILT) * distance);
    camera.lookAt(0, -0.05, 0);
    camera.updateProjectionMatrix();
    draw(0);
  }

  // ── Frame ─────────────────────────────────────────────────────────────────
  let selected = options.selected;
  let clock = reducedMotion ? 99 : 0;
  let dragging = -1;

  function draw(dt: number) {
    clock += dt;
    const ease = reducedMotion ? 1 : 1 - Math.exp(-dt * 7);
    tyres.forEach((tyre, i) => {
      const isOut = i === selected;
      tyre.out += ((isOut ? 1 : 0) - tyre.out) * ease;
      tyre.shift += ((isOut ? 0 : i < selected ? 0.16 : -0.16) - tyre.shift) * ease;
      tyre.dim += ((isOut ? 0 : 1) - tyre.dim) * ease;

      if (dragging !== i) {
        const idle = reducedMotion ? 0 : tyre.drift;
        tyre.speed += (idle - tyre.speed) * (1 - Math.exp(-dt * 1.6));
        tyre.spin += tyre.speed * dt;
      }
      // The bottom tyre lands first
      const landed = settle((clock - (skills.length - 1 - i) * 0.11) / DROP_TIME);
      tyre.group.position.set(0, tyre.home + tyre.shift + (1 - landed) * 5, tyre.out * 0.95);
      tyre.group.rotation.y = tyre.spin - (1 - landed) * 2.5;
      tyre.band.opacity = 1 - tyre.dim * 0.22;
      tyre.stripe.emissiveIntensity = 0.2 + tyre.out * 0.5;
    });
    renderer.render(scene, camera);
  }

  let raf = 0;
  let last = 0;
  let onScreen = false;
  function frame(now: number) {
    draw(Math.min(0.05, (now - last) / 1000));
    last = now;
    raf = requestAnimationFrame(frame);
  }
  function updateRunning() {
    const run = onScreen && !document.hidden;
    if (run && !raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    } else if (!run && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  // ── Pointer: drag spins one tyre, a plain click picks it ──────────────────
  const raycaster = new Raycaster();
  const bodies = tyres.map(({ group }) => group.children[0]);
  function tyreAt(e: PointerEvent): number {
    const box = canvas.getBoundingClientRect();
    const point = new Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
    raycaster.setFromCamera(point, camera);
    return raycaster.intersectObjects(bodies)[0]?.object.userData.index ?? -1;
  }
  let lastX = 0, lastTime = 0, moved = 0;
  function down(e: PointerEvent) {
    dragging = tyreAt(e);
    if (dragging < 0) return;
    canvas.setPointerCapture(e.pointerId);
    lastX = e.clientX;
    lastTime = e.timeStamp;
    moved = 0;
  }
  function move(e: PointerEvent) {
    if (dragging < 0) return;
    const dx = e.clientX - lastX;
    const dt = Math.max(1, e.timeStamp - lastTime) / 1000;
    const tyre = tyres[dragging];
    tyre.spin += dx * GRAB;
    tyre.speed += (Math.max(-9, Math.min(9, (dx * GRAB) / dt)) - tyre.speed) * 0.4;
    moved += Math.abs(dx);
    lastX = e.clientX;
    lastTime = e.timeStamp;
  }
  function up(e: PointerEvent) {
    if (dragging < 0) return;
    const tyre = tyres[dragging];
    if (e.timeStamp - lastTime > 80 || reducedMotion) tyre.speed = 0; // held still before letting go
    else if (Math.abs(tyre.speed) > 0.3) tyre.drift = Math.sign(tyre.speed) * DRIFT_SPEED;
    if (e.type === 'pointerup' && moved < 5) onSelect(dragging);
    dragging = -1;
  }
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(host);
  const viewObserver = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    updateRunning();
  });
  viewObserver.observe(host);
  document.addEventListener('visibilitychange', updateRunning);
  resize();

  return {
    select(index) {
      selected = index;
    },
    dispose() {
      cancelAnimationFrame(raf);
      sizeObserver.disconnect();
      viewObserver.disconnect();
      document.removeEventListener('visibilitychange', updateRunning);
      scene.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        object.geometry.dispose();
        object.material.map?.dispose();
        object.material.dispose();
      });
      environment.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
