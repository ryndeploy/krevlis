/**
 * The whole game (3D background + UI) lives in one fixed 16:9 frame (#app),
 * letterboxed inside the window like a PC game in windowed mode. The UI is
 * authored on a 1920×1080 canvas and uniformly scaled to that frame.
 */
export const DESIGN_W = 1920;
export const DESIGN_H = 1080;

/** Current size of the 16:9 game frame in CSS pixels. */
export function frameSize(): { w: number; h: number } {
  const w = Math.min(window.innerWidth, (window.innerHeight * DESIGN_W) / DESIGN_H);
  return { w: Math.floor(w), h: Math.floor((w * DESIGN_H) / DESIGN_W) };
}

export function initStage(app: HTMLElement): void {
  const fit = () => {
    const { w, h } = frameSize();
    app.style.width = `${w}px`;
    app.style.height = `${h}px`;
    document.documentElement.style.setProperty('--ui-scale', String(w / DESIGN_W));
  };
  fit();
  window.addEventListener('resize', fit);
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
