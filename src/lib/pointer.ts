/**
 * lib/pointer.ts
 *
 * Shared rAF loop + pointer state for the entire app.
 *
 * Key design decisions:
 *  - ONE shared requestAnimationFrame loop, started once, paused on tab hide.
 *  - Pointer and scroll state live in plain mutable objects — never React state —
 *    so there are ZERO re-renders per mousemove.
 *  - Consumers call subscribeRaf(cb) to hook into the loop, and
 *    startPointerTracking() to attach window listeners (idempotent).
 *  - All DOM writes happen inside rAF callbacks (write phase after read phase)
 *    to avoid layout thrash.
 */

// ─── Lerp ────────────────────────────────────────────────────────────────────

/** Linear interpolation. */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// ─── Shared pointer position ─────────────────────────────────────────────────

export interface PointerStore {
  rawX: number;
  rawY: number;
  ringX: number;  // smoothed (lerp 0.18)
  ringY: number;
  dotX:  number;  // faster follow (lerp 0.28)
  dotY:  number;
  inside: boolean;
  pressed: boolean;
  cursorState: string;  // "default" | "hover" | "text" | "open" | custom
  cursorLabel: string;  // text from data-cursor-label
}

export const pointer: PointerStore = {
  rawX: -300, rawY: -300,
  ringX: -300, ringY: -300,
  dotX:  -300, dotY:  -300,
  inside: false,
  pressed: false,
  cursorState: 'default',
  cursorLabel: '',
};

// ─── Scroll state (updated each rAF tick) ────────────────────────────────────

/** Scroll progress 0..1 */
export let scrollProgress = 0;

function updateScroll() {
  const { scrollTop, scrollHeight, clientHeight } = document.documentElement;
  const scrollable = scrollHeight - clientHeight;
  scrollProgress = scrollable > 0 ? scrollTop / scrollable : 0;
}

// ─── rAF loop ────────────────────────────────────────────────────────────────

type RafCallback = (timestamp: number) => void;
const rafCallbacks = new Set<RafCallback>();
let rafId  = 0;
let running = false;

function tick(ts: number) {
  updateScroll();
  for (const cb of rafCallbacks) cb(ts);
  if (running) rafId = requestAnimationFrame(tick);
}

/** Start the shared rAF loop (idempotent). */
export function startRaf(): void {
  if (running) return;
  running = true;
  rafId = requestAnimationFrame(tick);
}

/** Stop the loop (e.g. when tab is hidden). */
export function stopRaf(): void {
  if (!running) return;
  running = false;
  cancelAnimationFrame(rafId);
}

/** Register a per-frame callback. Returns an unsubscribe function. */
export function subscribeRaf(cb: RafCallback): () => void {
  rafCallbacks.add(cb);
  return () => rafCallbacks.delete(cb);
}

// ─── Pointer event tracking ───────────────────────────────────────────────────

/** Walk up the DOM from target to find the cursor context. */
function resolveCursorState(target: Element | null): { state: string; label: string } {
  if (!target) return { state: 'default', label: '' };
  let el: Element | null = target;
  while (el && el !== document.documentElement) {
    const dc  = el.getAttribute('data-cursor');
    const lbl = el.getAttribute('data-cursor-label') ?? '';
    if (dc) return { state: dc, label: lbl };

    const tag = el.tagName.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      return { state: 'text', label: '' };
    }
    if (tag === 'a' || tag === 'button' || el.getAttribute('role') === 'button') {
      return { state: 'hover', label: lbl };
    }
    el = el.parentElement;
  }
  return { state: 'default', label: '' };
}

let pointerTrackingStarted = false;

/**
 * Attach global pointer listeners exactly once.
 * Returns a cleanup function; call on app unmount.
 */
export function startPointerTracking(): () => void {
  if (pointerTrackingStarted) return () => {};
  pointerTrackingStarted = true;

  function onMove(e: MouseEvent) {
    pointer.rawX   = e.clientX;
    pointer.rawY   = e.clientY;
    pointer.inside = true;
    const target = document.elementFromPoint(e.clientX, e.clientY);
    const { state, label } = resolveCursorState(target);
    pointer.cursorState = state;
    pointer.cursorLabel = label;
  }
  function onDown()  { pointer.pressed = true; }
  function onUp()    { pointer.pressed = false; }
  function onLeave() { pointer.inside  = false; }
  function onEnter() { pointer.inside  = true; }

  window.addEventListener('mousemove', onMove,  { passive: true });
  window.addEventListener('mousedown', onDown,  { passive: true });
  window.addEventListener('mouseup',   onUp,    { passive: true });
  document.documentElement.addEventListener('mouseleave', onLeave, { passive: true });
  document.documentElement.addEventListener('mouseenter', onEnter, { passive: true });

  function onVisibility() {
    if (document.hidden) stopRaf(); else startRaf();
  }
  document.addEventListener('visibilitychange', onVisibility);

  return () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mousedown', onDown);
    window.removeEventListener('mouseup',   onUp);
    document.documentElement.removeEventListener('mouseleave', onLeave);
    document.documentElement.removeEventListener('mouseenter', onEnter);
    document.removeEventListener('visibilitychange', onVisibility);
    pointerTrackingStarted = false;
    stopRaf();
  };
}
