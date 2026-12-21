import aaronIdUrl from '../assets/characters/aaron_id.jpg';
import { h } from '../core/stage';
import { tr } from './text';

/** Aaron's police ID (2026-12-22 redesign): a department credential, navy band with the star, photo, fields,
 * his signature, a strip of hologram foil. Used by the inventory's badge and the guard's check. */
export function idCardEl(cls = 'idc'): HTMLElement {
  const star =
    '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2l4.6 9.4 10.4 1.5-7.5 7.3 1.8 10.3L20 25.6l-9.3 4.9 1.8-10.3L5 12.9l10.4-1.5z" fill="#c9a24a" stroke="#7a5d1c" stroke-width="1"/><circle cx="20" cy="17.5" r="4.2" fill="#1d2f4f"/></svg>';
  const field = (k: string, v: string) => h('div', { class: 'idc-f' }, [h('span', { text: k }), h('b', { text: v })]);
  return h('div', { class: cls }, [
    h('div', { class: 'idc-band' }, [
      h('span', { class: 'idc-star', html: star }),
      h('div', { class: 'idc-dept' }, [h('b', { text: 'GRAVEHILL' }), h('span', { text: 'POLICE DEPARTMENT' })]),
    ]),
    h('div', { class: 'idc-body' }, [
      h('img', { class: 'idc-photo', src: aaronIdUrl, alt: '' }),
      h('div', { class: 'idc-fields' }, [
        field('NAME', 'AARON MILLER'),
        field('RANK', 'DETECTIVE'),
        field('DIVISION', 'HOMICIDE'),
        field('ID NO.', '4417'),
        h('div', { class: 'idc-sig', text: 'A. Miller' }),
      ]),
    ]),
    h('div', { class: 'idc-foot' }, [h('span', { text: 'OFFICIAL IDENTIFICATION' }), h('span', { class: 'idc-holo' })]),
  ]);
}

/**
 * The ID held up to the booth's glass (2026-12-22, user request): the card large on screen so the player can look
 * at it, until a click or E / Enter / Space / ESC (or 6 s).
 */
export function showIdCard(parent: HTMLElement): Promise<void> {
  const root = h('div', { class: 'idshow' }, [
    idCardEl('idc idshow-card'),
    h('div', { class: 'idshow-hint', text: tr({ ko: '클릭 · E 넘기기', en: 'Click · E to continue' }) }),
  ]);
  parent.append(root);
  requestAnimationFrame(() => root.classList.add('is-on'));
  return new Promise((res) => {
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      window.clearTimeout(t);
      window.removeEventListener('keydown', key, true);
      root.classList.remove('is-on');
      window.setTimeout(() => root.remove(), 250);
      res();
    };
    const key = (e: KeyboardEvent) => {
      if (['KeyE', 'Enter', 'Space', 'Escape'].includes(e.code)) (e.stopPropagation(), e.preventDefault(), end());
    };
    const t = window.setTimeout(end, 6000);
    window.addEventListener('keydown', key, true);
    root.addEventListener('mousedown', (e) => (e.stopPropagation(), end()));
  });
}
