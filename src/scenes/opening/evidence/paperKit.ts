import { h } from '../../../core/stage';
import { bgImage, rng } from './assets';

const SVG = 'http://www.w3.org/2000/svg';

/** Film grain (a tiled noise texture, jittered) and dust & scratches over a shot. */
export function filmLayers(): [HTMLElement, HTMLElement] {
  const grain = h('div', { class: 'ev-grain' });
  bgImage(grain, 'grain');
  const dust = h('div', { class: 'ev-dust' });
  bgImage(dust, 'dust');
  return [grain, dust];
}

/** A handwritten note in pen; it writes itself in from left to right when `.is-hidden` is removed. */
export function scribble(text: string, cls = '', tone: 'pen' | 'red' | 'pencil' = 'pen'): HTMLElement {
  return h('div', { class: `ev-hand ev-hand-${tone} ${cls}`, text });
}

/**
 * A hand-drawn red underline under `target` (a span inside a document): a slightly
 * wobbling double stroke. It draws itself when `.is-hidden` is removed from the svg.
 */
export function underline(target: HTMLElement, seed: number): SVGSVGElement {
  const r = rng(seed * 31 + 5);
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'ev-underline');
  svg.setAttribute('viewBox', '0 0 100 12');
  svg.setAttribute('preserveAspectRatio', 'none');
  const stroke = (y0: number, w: number) => {
    const p = document.createElementNS(SVG, 'path');
    const y1 = y0 + (r() - 0.5) * 3;
    const y2 = y0 + (r() - 0.3) * 3;
    p.setAttribute('d', `M ${-2 + r() * 3} ${y0} C 30 ${y1}, 65 ${y2}, ${100 + r() * 4} ${y0 + (r() - 0.5) * 4}`);
    p.setAttribute('stroke-width', String(w));
    p.setAttribute('pathLength', '1');
    svg.append(p);
  };
  stroke(4, 1.9);
  stroke(8.5, 1.3);
  target.classList.add('ev-underlined');
  target.append(svg);
  return svg;
}

/** A blacked-out phrase: a marker bar with ragged ends that covers `chars` characters. */
export function redact(chars: number, seed = 1): HTMLElement {
  const r = rng(seed * 13 + 7);
  const el = h('span', { class: 'ev-redact' });
  el.style.width = `${chars * 0.92 + r() * 0.6}em`;
  el.style.transform = `rotate(${((r() - 0.5) * 1.2).toFixed(2)}deg)`;
  el.style.setProperty('--rl', `${(r() * 3).toFixed(1)}px`);
  el.style.setProperty('--rr', `${(r() * 4).toFixed(1)}px`);
  return el;
}

/** A small evidence number tag, the kind stapled to the corner of a print. */
export function evTag(no: string): HTMLElement {
  return h('div', { class: 'ev-tag' }, [h('span', { class: 'ev-tag-k', text: 'EVIDENCE' }), h('span', { class: 'ev-tag-no', text: no })]);
}

/** A sticky note with a handwritten line. */
export function postIt(text: string, cls = ''): HTMLElement {
  return h('div', { class: `ev-postit ${cls}` }, [h('span', { class: 'ev-hand ev-hand-pen', text })]);
}

/** A strip of clear tape holding a print down. */
export function tapeStrip(cls = ''): HTMLElement {
  return h('div', { class: `ev-tape-strip ${cls}` });
}
