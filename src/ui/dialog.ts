import { h, input, type Layer, onHover } from '../core/stage';
import { t, type StringKey } from '../i18n';
import { audio } from '../systems/audio';

/** Modal yes/no confirmation. Resolves true for "yes". Defaults focus to "no". */
export function confirmDialog(parent: HTMLElement, title: StringKey, body: StringKey): Promise<boolean> {
  return new Promise((resolve) => {
    let focus = 1; // 0 = yes, 1 = no
    const yes = h('button', { class: 'dlg-btn', type: 'button', text: t('common.yes') });
    const no = h('button', { class: 'dlg-btn', type: 'button', text: t('common.no') });
    const btns = [yes, no];
    const setFocus = (i: number, sound = true) => {
      if (i !== focus && sound) audio.move();
      focus = i;
      btns.forEach((b, k) => b.classList.toggle('is-focused', k === i));
    };
    const root = h('div', { class: 'dialog-backdrop' }, [
      h('div', { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true' }, [
        h('div', { class: 'dialog-tag', text: 'NOTICE' }),
        h('h2', { class: 'dialog-title', text: t(title) }),
        h('p', { class: 'dialog-body', text: t(body) }),
        h('div', { class: 'dialog-actions' }, btns),
      ]),
    ]);
    const close = (v: boolean) => {
      input.remove(layer);
      root.classList.add('is-closing');
      setTimeout(() => root.remove(), 180);
      if (v) audio.select();
      else audio.back();
      resolve(v);
    };
    const layer: Layer = {
      onKey(e) {
        switch (e.code) {
          case 'ArrowLeft':
          case 'ArrowRight':
          case 'ArrowUp':
          case 'ArrowDown':
          case 'Tab':
          case 'KeyA':
          case 'KeyD':
            setFocus(focus === 0 ? 1 : 0);
            return true;
          case 'Enter':
          case 'NumpadEnter':
          case 'Space':
            close(focus === 0);
            return true;
          case 'Escape':
          case 'Backspace':
            close(false);
            return true;
        }
        return true; // modal: swallow everything else
      },
    };
    btns.forEach((b, i) => {
      onHover(b, () => {
        if (i === focus) return;
        audio.hover();
        setFocus(i, false);
      });
      b.addEventListener('click', () => close(i === 0));
    });
    setFocus(1, false);
    parent.append(root);
    input.push(layer);
  });
}

/** Small transient message at the bottom of a panel. */
export function toast(parent: HTMLElement, text: string, ms = 2600): void {
  const el = h('div', { class: 'toast', text });
  parent.append(el);
  setTimeout(() => el.classList.add('is-out'), ms);
  setTimeout(() => el.remove(), ms + 400);
}
