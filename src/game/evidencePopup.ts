import { h, input, type Layer } from '../core/stage';
import { t } from '../i18n';
import { audio } from '../systems/audio';
import { tr } from './text';
import type { EvidenceDef } from './types';

export type PopupResult = 'confirm' | 'close';

/**
 * "Evidence logged" record card shown right after something is entered into
 * the case file. The evidence is already saved when this opens; both buttons
 * (and ESC) only dismiss the card. Modal while open.
 */
export class EvidencePopup implements Layer {
  private root: HTMLElement | null = null;
  private resolve: ((r: PopupResult) => void) | null = null;

  constructor(private parent: HTMLElement) {}

  get isOpen(): boolean {
    return this.root !== null;
  }

  show(ev: EvidenceDef, photo: string | undefined): Promise<PopupResult> {
    const confirm = h('button', { class: 'evp-btn evp-btn--primary', type: 'button', text: t('evp.confirm') });
    const close = h('button', { class: 'evp-x', type: 'button', 'aria-label': t('evp.close'), title: t('evp.close'), text: '✕' });
    confirm.addEventListener('click', () => this.finish('confirm'));
    close.addEventListener('click', () => this.finish('close'));
    this.root = h('div', { class: 'evp', role: 'dialog', 'aria-modal': 'true' }, [
      h('div', { class: 'evp-card' }, [
        close,
        h('div', { class: 'evp-tag', text: `${t('evp.tag')}  ·  ${ev.no}` }),
        h('div', { class: 'evp-main' }, [
          photo ? h('img', { class: 'evp-photo', src: photo, alt: '' }) : null, // no picture: the words alone, never a black box
          h('div', { class: 'evp-text' }, [
            h('h3', { class: 'evp-name', text: tr(ev.name) }),
            ev.place ? h('div', { class: 'evp-place' }, [h('span', { text: t('evp.place') }), h('b', { text: tr(ev.place) })]) : null,
            h('p', { class: 'evp-sum', text: tr(ev.summary) }),
          ]),
        ]),
        h('div', { class: 'evp-foot' }, [h('span', { class: 'evp-hint', text: t('evp.hint') }), confirm]),
      ]),
    ]);
    this.parent.append(this.root);
    input.push(this);
    return new Promise((r) => (this.resolve = r));
  }

  private finish(r: PopupResult): void {
    if (!this.root) return;
    if (r === 'confirm') audio.select();
    else audio.back();
    input.remove(this);
    this.root.remove();
    this.root = null;
    const res = this.resolve;
    this.resolve = null;
    res?.(r);
  }

  onKey(e: KeyboardEvent): boolean {
    if (e.code === 'Escape' || e.code === 'Backspace') this.finish('close');
    else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') this.finish('confirm');
    return true; // modal
  }

  dispose(): void {
    if (this.root) {
      input.remove(this);
      this.root.remove();
      this.root = null;
    }
  }
}
