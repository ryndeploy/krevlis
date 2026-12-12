import { h } from '../../../core/stage';
import { getLang } from '../../../i18n';
import './evidence.css';

// Pre-made images for the opening's evidence shots (generated stills + baked textures).
import cassette from '../../../assets/opening/cassette.jpg';
import folder from '../../../assets/opening/folder.jpg';
import paper from '../../../assets/opening/paper.jpg';
import wall from '../../../assets/opening/wall.jpg';
import grain from '../../../assets/opening/grain.jpg';
import dust from '../../../assets/opening/dust.png';
import ink from '../../../assets/opening/ink.jpg';
import v1 from '../../../assets/opening/v1.jpg';
import v2 from '../../../assets/opening/v2.jpg';
import v3 from '../../../assets/opening/v3.jpg';
import v4 from '../../../assets/opening/v4.jpg';
import v5 from '../../../assets/opening/v5.jpg';
import cctv1 from '../../../assets/opening/cctv1.jpg';
import cctv2 from '../../../assets/opening/cctv2.jpg';
import scene1 from '../../../assets/opening/scene1.jpg';
import hand from '../../../assets/opening/hand.jpg';
import nails from '../../../assets/opening/nails.jpg';
import family from '../../../assets/opening/family.jpg';

export const IMG = { cassette, folder, paper, wall, grain, dust, ink, v1, v2, v3, v4, v5, cctv1, cctv2, scene1, hand, nails, family };
export type ImgKey = keyof typeof IMG;

const cache = new Map<string, Promise<HTMLImageElement | null>>();

/** Loads (once) and decodes an image; resolves null when it fails, never rejects. */
export function loadImg(key: ImgKey): Promise<HTMLImageElement | null> {
  const src = IMG[key];
  let p = cache.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = src;
    });
    cache.set(src, p);
  }
  return p;
}

/** Starts loading every opening image in the background. */
export function preloadOpeningImages(): void {
  for (const k of Object.keys(IMG) as ImgKey[]) void loadImg(k);
}

export const ko = () => getLang() === 'ko';

/** What the opening's timeline lends a shot: its clock, and whether ESC skipped it. */
export interface ShotCtx {
  /** Waits until `sec` seconds into the opening (returns at once when skipped). */
  until(sec: number): Promise<void>;
  /** Seconds since the opening started. */
  now(): number;
  readonly skipped: boolean;
}

/** Runs `fn` every animation frame until the returned stop is called. */
export function everyFrame(fn: (t: number) => void): () => void {
  let raf = 0;
  let timer = 0;
  let live = true;
  // whichever comes first: the next animation frame, or a 50 ms timer when the
  // host throttles frames (an embedded or partly hidden page)
  const tick = () => {
    if (!live) return;
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    fn(performance.now());
    schedule();
  };
  const schedule = () => {
    raf = requestAnimationFrame(tick);
    timer = window.setTimeout(tick, 50);
  };
  schedule();
  return () => {
    live = false;
    cancelAnimationFrame(raf);
    clearTimeout(timer);
  };
}

/** Adds `cls` on the next frame (or shortly after, if frames are throttled) so its transition runs. */
export function nextFrameAdd(el: Element, cls: string): void {
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    el.classList.add(cls);
  };
  requestAnimationFrame(go);
  setTimeout(go, 60);
}

/**
 * A photograph on a document. If the file is missing, the print is replaced by a
 * blank grey print stamped "사진 누락" — a stand-in that still belongs in a case file.
 */
export function photo(key: ImgKey, cls = ''): HTMLElement {
  const frame = h('div', { class: `ev-photo ${cls}` });
  const img = h('img', { alt: '', draggable: 'false' });
  img.addEventListener('error', () => {
    img.remove();
    frame.classList.add('is-missing');
    frame.append(h('span', { class: 'ev-missing', text: ko() ? '사진 누락' : 'PHOTO MISSING' }));
  });
  img.src = IMG[key];
  frame.append(img);
  return frame;
}

/** Sets a background image with a flat colour already underneath, and flags the element when it fails. */
export function bgImage(el: HTMLElement, key: ImgKey): void {
  el.style.backgroundImage = `url("${IMG[key]}")`;
  void loadImg(key).then((im) => {
    if (!im) el.classList.add('is-missing');
  });
}

/** Deterministic pseudo-random sequence, so every playthrough lays the papers out the same way. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Typewritten text: each character is its own span with a slightly different
 * ink density and baseline, the way a worn ribbon strikes unevenly.
 */
export function typed(text: string, seed = 1): HTMLElement {
  const r = rng(seed);
  const el = h('span', { class: 'ev-typed' });
  for (const ch of [...text]) {
    if (ch === ' ') {
      el.append(' ');
      continue;
    }
    const s = h('span', { text: ch });
    s.style.opacity = (0.62 + r() * 0.38).toFixed(2);
    const dy = (r() - 0.5) * 1.6;
    if (Math.abs(dy) > 0.3) s.style.top = `${dy.toFixed(1)}px`;
    el.append(s);
  }
  return el;
}
