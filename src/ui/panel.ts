import { h, input, type Layer } from '../core/stage';
import { applyI18n, type StringKey } from '../i18n';
import { audio } from '../systems/audio';

/**
 * A case-file styled side panel. Subclasses fill `body` and implement onKey.
 * Escape closes by default.
 */
export abstract class Panel implements Layer {
  readonly root: HTMLElement;
  protected body: HTMLElement;
  protected footer: HTMLElement;
  private closed = false;
  onClose: () => void = () => {};
  /** When true, a click outside the panel (on the game behind it) closes it. */
  protected outsideCloses = false;
  private readonly onOutside = (e: MouseEvent) => {
    if (e.button === 0 && e.target instanceof Node && !this.root.contains(e.target)) this.close();
  };

  constructor(
    protected parent: HTMLElement,
    title: StringKey,
    subtitle: StringKey | null,
    fileNo: string,
    hints: StringKey[],
  ) {
    this.body = h('div', { class: 'panel-body' });
    this.footer = h(
      'div',
      { class: 'panel-hints' },
      hints.map((k) => h('span', { i18n: k })),
    );
    const closeBtn = h('button', { class: 'panel-close', type: 'button', 'aria-label': 'close', text: '✕' });
    closeBtn.addEventListener('click', () => this.close());
    this.root = h('section', { class: 'panel', role: 'dialog' }, [
      h('header', { class: 'panel-head' }, [
        h('div', { class: 'panel-file', text: fileNo }),
        h('h2', { class: 'panel-title', i18n: title }),
        subtitle ? h('div', { class: 'panel-sub', i18n: subtitle }) : null,
        closeBtn,
      ]),
      this.body,
      this.footer,
    ]);
  }

  open(): void {
    applyI18n(this.root);
    this.parent.append(this.root);
    input.push(this);
    requestAnimationFrame(() => this.root.classList.add('is-open'));
    // on the next tick, so the click that opened it (a HUD icon) does not close it again
    if (this.outsideCloses) setTimeout(() => !this.closed && document.addEventListener('mousedown', this.onOutside), 0);
  }

  close(sound = true): void {
    if (this.closed) return;
    this.closed = true;
    document.removeEventListener('mousedown', this.onOutside);
    if (sound) audio.back();
    input.remove(this);
    this.root.classList.remove('is-open');
    setTimeout(() => this.root.remove(), 260);
    this.onClose();
  }

  abstract onKey(e: KeyboardEvent): boolean | void;
}
