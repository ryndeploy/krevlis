/**
 * The game picture is always 16:9: the largest 16:9 rectangle that fits the container (#app), centred.
 * The 3D view and the 1920×1080 UI stage both sit on that rectangle, so framing and UI placement are the
 * same on every screen; whatever the container has beyond it is left outside the game: no letterbox element, nothing drawn there.
 */
export const DESIGN_W = 1920;
export const DESIGN_H = 1080;
/** The aspect the game was framed for: narrower windows zoom the 3D view out instead of cutting it. */
export const DESIGN_ASPECT = DESIGN_W / DESIGN_H;

/** The game container (#app). Its own box is measured, never the window: inside an embed or a preview
 *  frame the two can differ, and the game must fill exactly the area it was given. */
let host: HTMLElement | null = null;

/** The container's box in CSS pixels. */
function hostSize(): { w: number; h: number } {
  const r = host?.getBoundingClientRect();
  const w = r && r.width > 0 ? r.width : window.innerWidth;
  const h = r && r.height > 0 ? r.height : window.innerHeight;
  return { w: Math.max(1, w), h: Math.max(1, h) };
}

/** The 16:9 picture inside the container: size and offset in CSS pixels. */
export function frameRect(): { x: number; y: number; w: number; h: number } {
  const c = hostSize();
  // exact 16:9 in (possibly fractional) CSS pixels: rounding either side would bend the ratio
  const w = Math.max(16, Math.min(c.w, c.h * DESIGN_ASPECT));
  const h = w / DESIGN_ASPECT;
  return { x: Math.max(0, (c.w - w) / 2), y: Math.max(0, (c.h - h) / 2), w, h };
}

/** Size of the game picture in CSS pixels (always 16:9, see frameRect). */
export function frameSize(): { w: number; h: number } {
  const { w, h } = frameRect();
  return { w, h };
}

/** Fired on window when the container changed size (the renderer and cameras follow it). */
export const STAGE_RESIZE = 'stage-resize';

export function initStage(app: HTMLElement): void {
  host = app;
  let last = '';
  const fit = () => {
    const { x, y, w, h } = frameRect();
    const scale = Math.min(w / DESIGN_W, h / DESIGN_H);
    const root = document.documentElement.style;
    root.setProperty('--ui-scale', String(scale));
    root.setProperty('--frame-x', `${x}px`);
    root.setProperty('--frame-y', `${y}px`);
    root.setProperty('--frame-w', `${w}px`);
    root.setProperty('--frame-h', `${h}px`);
    // the stage in design pixels: 1920×1080 (the picture is 16:9, so this is exact up to rounding)
    root.setProperty('--stage-w', `${w / scale}px`);
    root.setProperty('--stage-h', `${h / scale}px`);
    const key = `${x},${y},${w}x${h}`;
    if (key !== last) {
      last = key;
      window.dispatchEvent(new Event(STAGE_RESIZE));
    }
  };
  fit();
  window.addEventListener('resize', fit);
  // the container can change size without the window doing so (an embedding page, a preview frame)
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(app);
  gateOutsideInput();
}

/**
 * True when a point (client CSS pixels, as on mouse events) lies inside the 16:9 picture. Half-open: a point on the
 * right or bottom edge is already outside, so nothing past the last drawn pixel counts.
 */
export function inFrame(clientX: number, clientY: number): boolean {
  const r = host?.getBoundingClientRect();
  const f = frameRect();
  const x = clientX - (r?.left ?? 0) - f.x;
  const y = clientY - (r?.top ?? 0) - f.y;
  return x >= 0 && y >= 0 && x < f.w && y < f.h;
}

/** Fired on window when the mouse leaves the 16:9 picture (hover and drags inside the game let go). */
export const FRAME_LEAVE = 'frame-leave';

/**
 * Game input only inside the picture (2026-12-14). Whatever the container shows beyond the 16:9 frame is not the
 * game: a press, click, double or right click, wheel turn or mouse move there is stopped on its way down (capture on
 * window, before any listener of the game sees it), so it cannot look around, drag, pick, inspect or press a game
 * button. The browser's own handling is left alone (no preventDefault): the page around the game still scrolls,
 * selects and opens its menus. While the pointer is locked the cursor is the game's, wherever the OS says it is.
 * Releases (mouseup / pointerup) and enter / leave pass: they only end things, and holding them back would leave
 * a drag or a hover stuck. Keys carry no position: they go to the game whenever it has focus, as before.
 */
function gateOutsideInput(): void {
  let inside = true;
  const gate = (e: Event) => {
    if (document.pointerLockElement) return;
    const m = e as MouseEvent;
    if (typeof m.clientX !== 'number') return;
    // a click made by a key (the game's own el.click(), Enter on a focused button) carries no position: it says (0, 0),
    // which is outside the picture in nearly every window. Held back, Q could not hang up a call (2026-12-25)
    if (e.type === 'click' && m.detail === 0) return;
    const ok = inFrame(m.clientX, m.clientY);
    if (e.type === 'mousemove' || e.type === 'pointermove') {
      if (inside && !ok) window.dispatchEvent(new Event(FRAME_LEAVE));
      inside = ok;
    }
    if (!ok) e.stopImmediatePropagation();
  };
  for (const t of ['pointerdown', 'mousedown', 'click', 'dblclick', 'auxclick', 'contextmenu', 'wheel', 'pointermove', 'mousemove']) {
    window.addEventListener(t, gate, { capture: true, passive: true });
  }
}

// ------------------------------------------------------------ input layers

export interface Layer {
  /** Return true when the key was consumed. */
  onKey(e: KeyboardEvent): boolean | void;
}

class InputStack {
  private stack: Layer[] = [];
  private anyKeyHandlers: ((e: Event) => void)[] = [];

  constructor() {
    window.addEventListener('keydown', (e) => {
      const top = this.stack[this.stack.length - 1];
      if (!top) return;
      if (top.onKey(e)) e.preventDefault();
    });
  }

  push(layer: Layer): void {
    this.stack.push(layer);
  }

  remove(layer: Layer): void {
    const i = this.stack.lastIndexOf(layer);
    if (i >= 0) this.stack.splice(i, 1);
  }

  isTop(layer: Layer): boolean {
    return this.stack[this.stack.length - 1] === layer;
  }

  /** One-shot "any key / click" listener used by press-any-key screens. */
  onceAny(fn: () => void): () => void {
    let done = false;
    const handler = (e: Event) => {
      if (done) return;
      if (e instanceof KeyboardEvent && ['Tab', 'F11', 'F12', 'Alt', 'Meta'].includes(e.key)) return;
      done = true;
      // the key that dismisses the prompt must not also reach the next layer
      e.stopImmediatePropagation();
      e.preventDefault();
      cleanup();
      fn();
    };
    const cleanup = () => {
      window.removeEventListener('keydown', handler, true);
      window.removeEventListener('pointerdown', handler, true);
      this.anyKeyHandlers = this.anyKeyHandlers.filter((h) => h !== handler);
    };
    window.addEventListener('keydown', handler, true);
    window.addEventListener('pointerdown', handler, true);
    this.anyKeyHandlers.push(handler);
    return cleanup;
  }
}

export const input = new InputStack();

// ------------------------------------------------------------ dom helpers

type Props = Record<string, unknown> & { class?: string; i18n?: string; text?: string };

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  children: (Node | string | null | undefined | false)[] = [],
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k === 'i18n') el.dataset.i18n = String(v);
    else if (k === 'text') el.textContent = String(v);
    // static markup written in this codebase only (line-art icons); never pass user or save text here
    else if (k === 'html') el.innerHTML = String(v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, String(v));
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c);
  }
  return el;
}

export function fade(el: HTMLElement, to: 0 | 1, ms = 600): Promise<void> {
  el.style.transition = `opacity ${ms}ms ease`;
  el.style.pointerEvents = to === 1 ? 'all' : 'none';
  // force style flush so the transition runs
  void el.offsetWidth;
  el.style.opacity = String(to);
  return new Promise((r) => setTimeout(r, ms));
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ hover
// A wheel scroll slides list items under a still cursor, and the browser
// reports that as the mouse entering them. Only a real hand movement
// (screen position changed) should move focus or play the move tick.
let lastX = NaN;
let lastY = NaN;
let lastRealMove = -Infinity;
window.addEventListener(
  'mousemove',
  (e) => {
    if (e.screenX === lastX && e.screenY === lastY) return;
    lastX = e.screenX;
    lastY = e.screenY;
    lastRealMove = performance.now();
  },
  { capture: true, passive: true },
);

/** mouseenter that ignores items scrolled under a still cursor. */
export function onHover(el: HTMLElement, fn: () => void): void {
  el.addEventListener('mouseenter', () => {
    if (performance.now() - lastRealMove < 150) fn();
  });
}
