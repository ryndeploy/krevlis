import aaronIdUrl from '../assets/characters/aaron_id.jpg';
import { h } from '../core/stage';
import { tr } from './text';

/** Aaron's police ID: his ID photo, the department, name and number (the inventory's badge, the guard's check). */
export function idCardEl(cls = 'invw-idcard'): HTMLElement {
  return h('div', { class: cls }, [
    h('img', { class: 'invw-idcard-photo', src: aaronIdUrl, alt: '' }),
    h('div', { class: 'invw-idcard-text' }, [
      h('b', { text: 'GRAVEHILL PD' }),
      h('span', { text: 'HOMICIDE' }),
      h('strong', { text: 'AARON MILLER' }),
      h('span', { text: 'DETECTIVE · No. 4417' }),
    ]),
  ]);
}

/**
 * The ID held up to the booth's glass (2026-12-22, user request): the card large on screen so the player can look
 * at it, until a click or E / Enter / Space / ESC (or 6 s).
 */
export function showIdCard(parent: HTMLElement): Promise<void> {
  const root = h('div', { class: 'idshow' }, [
    idCardEl('invw-idcard idshow-card'),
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
