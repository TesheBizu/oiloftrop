/**
 * components/Cursor.tsx
 *
 * Custom cursor — renders only on fine-pointer + hover devices (not touch).
 *
 * Features:
 *  - Thin ring (36 px default) + T monogram SVG centered inside
 *  - Scroll-progress arc around the ring (stroke-dashoffset from scrollProgress)
 *  - Smooth lerp follow: ring @ 0.18, T @ 0.28 (leads slightly while moving)
 *  - At rest: both ring and T converge to the exact pointer position with zero drift
 *  - Cursor states: default | hover (56 px) | text (thin bar) | open (label)
 *  - Ring shrinks on pointer down, fades out when leaving window
 *  - Racing-line trail on a DPR-aware canvas overlay
 *  - Glow: --mx / --my CSS vars for the radial-gradient in global.css
 *  - Pauses rAF when tab hidden; passive listeners; pointer-events:none on all elements
 *  - prefers-reduced-motion: no lerp, no trail
 */
import { useEffect, useRef } from 'react';
import {
  pointer, scrollProgress,
  subscribeRaf, startRaf, startPointerTracking,
  lerp,
} from '../lib/pointer';

// ─── Constants ────────────────────────────────────────────────────────────────

const RING_DEFAULT = 36;
const RING_HOVER   = 56;
const LERP_RING    = 0.18;
const LERP_DOT     = 0.28;
const LERP_SIZE    = 0.14;
const TRAIL_LEN    = 24;
const EASE         = 'cubic-bezier(0.22, 1, 0.36, 1)';

const SVG_R = 26;
const CIRC  = 2 * Math.PI * SVG_R;

// ─── Fine-pointer guard ───────────────────────────────────────────────────────

function hasFinePointer() {
  return window.matchMedia('(pointer: fine) and (hover: hover)').matches;
}
function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// ─── Component ───────────────────────────────────────────────────────────────

export function Cursor() {
  if (!hasFinePointer()) return null;
  return <CursorInner />;
}

function CursorInner() {
  const ringRef   = useRef<HTMLDivElement>(null);
  const dotRef    = useRef<HTMLDivElement>(null);
  const arcRef    = useRef<SVGCircleElement>(null);
  const labelRef  = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Mutable size tracker — never React state
  const ringSize       = useRef(RING_DEFAULT);
  const targetRingSize = useRef(RING_DEFAULT);
  const trail          = useRef<Array<{ x: number; y: number }>>([]);

  const reduced = prefersReducedMotion();

  useEffect(() => {
    const ring   = ringRef.current!;
    const dot    = dotRef.current!;
    const arc    = arcRef.current!;
    const label  = labelRef.current!;
    const canvas = canvasRef.current!;
    const ctx    = canvas.getContext('2d')!;
    let dpr = window.devicePixelRatio || 1;

    // ── Canvas resize ──────────────────────────────────────────────────────
    function resizeCanvas() {
      dpr = window.devicePixelRatio || 1;
      canvas.width         = window.innerWidth  * dpr;
      canvas.height        = window.innerHeight * dpr;
      canvas.style.width   = window.innerWidth  + 'px';
      canvas.style.height  = window.innerHeight + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas, { passive: true });

    // ── rAF callback ───────────────────────────────────────────────────────
    function frame() {
      // 1. READ ──────────────────────────────────────────────────────────────
      const { rawX, rawY, inside, pressed, cursorState, cursorLabel } = pointer;
      const prog = scrollProgress;

      const isText = cursorState === 'text';
      targetRingSize.current = isText ? 2
        : (cursorState === 'hover' || cursorState === 'open') ? RING_HOVER
        : RING_DEFAULT;

      // 2. LERP ──────────────────────────────────────────────────────────────
      const rt = reduced ? 1 : LERP_RING;
      const dt = reduced ? 1 : LERP_DOT;
      const st = reduced ? 1 : LERP_SIZE;

      pointer.ringX = lerp(pointer.ringX, rawX, rt);
      pointer.ringY = lerp(pointer.ringY, rawY, rt);
      pointer.dotX  = lerp(pointer.dotX,  rawX, dt);
      pointer.dotY  = lerp(pointer.dotY,  rawY, dt);

      // Snap to target at rest so ring and T center precisely on raw pointer
      if (Math.abs(pointer.ringX - rawX) < 0.05) pointer.ringX = rawX;
      if (Math.abs(pointer.ringY - rawY) < 0.05) pointer.ringY = rawY;
      if (Math.abs(pointer.dotX - rawX) < 0.05) pointer.dotX = rawX;
      if (Math.abs(pointer.dotY - rawY) < 0.05) pointer.dotY = rawY;

      ringSize.current = lerp(ringSize.current, targetRingSize.current, st);
      if (Math.abs(ringSize.current - targetRingSize.current) < 0.05) {
        ringSize.current = targetRingSize.current;
      }

      const r     = ringSize.current;
      const half  = r / 2;
      const scale = pressed ? 0.75 : 1;
      const opacity = inside ? 1 : 0;

      // 3. WRITE ─────────────────────────────────────────────────────────────
      // Ring center: (pointer.ringX, pointer.ringY)
      ring.style.transform = `translate3d(${pointer.ringX - half}px, ${pointer.ringY - half}px, 0) scale(${scale})`;
      ring.style.width     = `${r}px`;
      ring.style.height    = `${r}px`;
      ring.style.opacity   = isText ? '0' : String(opacity);
      ring.setAttribute('data-cursor-state', cursorState);

      // T monogram center: (pointer.dotX, pointer.dotY)
      // The 16x16 SVG has its visual midpoint at (8, 8), so translate3d(x - 8, y - 8, 0) centers it exactly
      dot.style.transform  = `translate3d(${pointer.dotX - 8}px, ${pointer.dotY - 8}px, 0)`;
      dot.style.opacity    = isText ? String(inside ? 0.6 : 0) : String(opacity);

      // Label for "open" or any data-cursor-label
      if ((cursorState === 'open' || cursorLabel) && inside) {
        label.textContent     = cursorLabel || 'open';
        label.style.opacity   = '1';
        label.style.transform = `translate3d(${pointer.ringX + half + 8}px, ${pointer.ringY - 8}px, 0)`;
      } else {
        label.style.opacity = '0';
      }

      // Scroll-progress arc: full ring = scrolled to bottom
      arc.style.strokeDashoffset = String(CIRC * (1 - prog));

      // Glow CSS vars for the radial-gradient in global.css
      document.documentElement.style.setProperty('--mx', `${rawX}px`);
      document.documentElement.style.setProperty('--my', `${rawY}px`);

      // 4. TRAIL (skipped for reduced-motion or before intro finishes) ───────
      const isIntroDone = document.documentElement.classList.contains('intro-done');
      if (!reduced && isIntroDone) {
        trail.current.push({ x: rawX, y: rawY });
        if (trail.current.length > TRAIL_LEN) trail.current.shift();

        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        if (trail.current.length > 1 && inside) {
          const accent = getComputedStyle(document.documentElement)
            .getPropertyValue('--accent').trim();
          for (let i = 1; i < trail.current.length; i++) {
            const a = i / trail.current.length;
            ctx.beginPath();
            ctx.moveTo(trail.current[i - 1].x, trail.current[i - 1].y);
            ctx.lineTo(trail.current[i].x,     trail.current[i].y);
            ctx.strokeStyle = hexToRgba(accent, a * 0.55);
            ctx.lineWidth   = 1.5 * a;
            ctx.lineCap     = 'round';
            ctx.stroke();
          }
        }
      } else if (!isIntroDone) {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    }

    const unsub   = subscribeRaf(frame);
    const cleanup = startPointerTracking();
    startRaf();

    return () => {
      unsub();
      cleanup();
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [reduced]);

  return (
    <>
      {/* Trail canvas — pointer-events:none so it never blocks clicks */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 9997 }}
      />

      {/* Ring + scroll-progress arc */}
      <div
        ref={ringRef}
        aria-hidden="true"
        style={{
          position: 'fixed', top: 0, left: 0,
          pointerEvents: 'none', zIndex: 9999,
          transition: `opacity 300ms ${EASE}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          width: RING_DEFAULT, height: RING_DEFAULT,
        }}
      >
        <svg
          viewBox="0 0 60 60" fill="none"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}
        >
          {/* Static thin ring border */}
          <circle cx="30" cy="30" r={SVG_R} stroke="var(--text)" strokeWidth="1" strokeOpacity="0.4" />
          {/* Scroll-progress arc — dashoffset driven in rAF. Rotated to 12 o'clock. */}
          <circle
            ref={arcRef}
            cx="30" cy="30" r={SVG_R}
            stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" fill="none"
            strokeDasharray={CIRC} strokeDashoffset={CIRC}
            transform="rotate(-90 30 30)"
          />
        </svg>
      </div>

      {/* T monogram — slightly faster follow than ring, centered at (pointer.dotX, pointer.dotY) */}
      <div
        ref={dotRef}
        aria-hidden="true"
        style={{
          position: 'fixed', top: 0, left: 0,
          pointerEvents: 'none', zIndex: 9999,
          transition: `opacity 300ms ${EASE}`,
          width: 16, height: 16,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        {/* T: horizontal bar + vertical stem */}
        <svg
          width="16" height="16" viewBox="0 0 16 16" fill="none"
          stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round"
        >
          <line x1="3" y1="4" x2="13" y2="4" />
          <line x1="8" y1="4" x2="8"  y2="13" />
        </svg>
      </div>

      {/* Cursor label (shown for "open" / data-cursor-label) */}
      <span
        ref={labelRef}
        aria-hidden="true"
        style={{
          position: 'fixed', top: 0, left: 0,
          pointerEvents: 'none', zIndex: 9999,
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: '10px', color: 'var(--accent)',
          opacity: 0, transition: `opacity 200ms ${EASE}`,
          whiteSpace: 'nowrap', userSelect: 'none',
        }}
      />
    </>
  );
}

// ─── Utility ─────────────────────────────────────────────────────────────────

function hexToRgba(color: string, alpha: number): string {
  const hex = color.replace('#', '');
  if (hex.length === 6) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(255, 176, 32, ${alpha})`;
}
