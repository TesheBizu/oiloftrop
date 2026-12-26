/**
 * components/CheckeredGrid.tsx
 *
 * The page's grid turning into a checkered flag: squares fill in towards the
 * right edge of a section (towards the bottom on narrow screens), light moves
 * over them like over cloth, and squares near the pointer light up. Decorative.
 * It sits behind the words of a section and stands still for reduced motion.
 */
import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../lib/motion';

const CELL = 64; // the size of the squares in the page's grid, see body in global.css
const NARROW = 1024; // below this the flag lies along the bottom, as in global.css
const NARROW_ROWS = 3.2;
const GLOW_TIME = 0.55; // seconds for a lit square to fade to about a third

interface Square {
  x: number;
  y: number;
  /** 0 where the flag begins, 1 at its edge */
  depth: number;
  filled: boolean;
  glow: number;
}

/** The same scattered value between 0 and 1 for the same square every time */
function scatter(column: number, row: number): number {
  const value = Math.sin(column * 127.1 + row * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function CheckeredGrid() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const root = document.documentElement;
    const still = prefersReducedMotion();

    let squares: Square[] = [];
    let width = 0;
    let height = 0;
    let flagColour = '';
    let glowColour = '';
    let strength = 0;
    let inView = false;
    let shownAt = 0; // 0 until the page is shown and the section is in view
    let before = 0;
    let frame = 0;

    function draw(now: number) {
      const age = still ? Infinity : (now - shownAt) / 1000;
      const drift = still ? 0 : now / 1000;
      ctx.clearRect(0, 0, width, height);
      for (const { x, y, depth, filled, glow } of squares) {
        // The squares come in from the edge of the flag
        const shown = Math.min(1, Math.max(0, (age - (1 - depth) * 0.9) / 0.6));
        if (shown === 0) continue;
        if (filled) {
          const fold = 0.62 + 0.38 * Math.sin(x * 0.011 + y * 0.006 - drift * 0.9);
          ctx.globalAlpha = shown * strength * depth * fold;
          ctx.fillStyle = flagColour;
          ctx.fillRect(x + 1, y + 1, CELL - 1, CELL - 1);
        }
        if (glow > 0.01) {
          ctx.globalAlpha = shown * glow * 0.9;
          ctx.fillStyle = glowColour;
          ctx.fillRect(x + 1, y + 1, CELL - 1, CELL - 1);
        }
      }
      ctx.globalAlpha = 1;
    }

    function tick(now: number) {
      const fade = Math.exp(-Math.min(0.1, (now - before) / 1000) / GLOW_TIME);
      before = now;
      for (const square of squares) square.glow *= fade;
      draw(now);
      frame = requestAnimationFrame(tick);
    }

    /** Runs only while the section is on screen */
    function update() {
      const run = inView && root.classList.contains('intro-done');
      if (run && shownAt === 0) shownAt = performance.now();
      if (still) {
        draw(0);
      } else if (run && !frame) {
        before = performance.now();
        frame = requestAnimationFrame(tick);
      } else if (!run && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    }

    function layout() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const density = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      ctx.setTransform(density, 0, 0, density, 0, 0);

      // Line the squares up with the grid behind the page
      const box = canvas.getBoundingClientRect();
      const left = (((root.clientWidth - CELL) / 2 - box.left) % CELL) - CELL;
      const top = -((box.top + window.scrollY) % CELL);
      const narrow = window.innerWidth < NARROW;

      squares = [];
      for (let row = 0; top + row * CELL < height; row += 1) {
        for (let column = 0; left + column * CELL < width; column += 1) {
          const x = left + column * CELL;
          const y = top + row * CELL;
          const depth = narrow
            ? 1 - (height - y - CELL / 2) / (NARROW_ROWS * CELL)
            : ((x + CELL / 2) / width - 0.58) / 0.42;
          if (depth <= 0) continue;
          const filled = (column + row) % 2 === 0 && scatter(column, row) < depth * 1.7;
          squares.push({ x, y, depth: Math.min(1, depth), filled, glow: 0 });
        }
      }
      if (still || frame) draw(performance.now());
    }

    function readColours() {
      const style = getComputedStyle(root);
      flagColour = style.getPropertyValue('--text');
      glowColour = style.getPropertyValue('--accent');
      strength = Number(style.getPropertyValue('--flag-strength'));
    }

    function onRootChange() {
      readColours();
      update();
    }

    function onMove(event: PointerEvent) {
      if (!frame) return;
      const box = canvas.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      for (const square of squares) {
        const distance = Math.hypot(square.x + CELL / 2 - x, square.y + CELL / 2 - y);
        square.glow = Math.max(square.glow, 1 - distance / (CELL * 1.6));
      }
    }

    readColours();
    layout();
    const sizes = new ResizeObserver(layout);
    sizes.observe(canvas);
    const view = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    }, { threshold: 0.15 });
    view.observe(canvas);
    const changes = new MutationObserver(onRootChange);
    changes.observe(root, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    window.addEventListener('pointermove', onMove, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      view.disconnect();
      changes.disconnect();
      window.removeEventListener('pointermove', onMove);
    };
  }, []);

  return <canvas ref={canvasRef} className="checkered-grid" aria-hidden="true" />;
}
