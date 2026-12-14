import { h, input, type Layer } from '../../core/stage';
import { applyI18n, t, type StringKey } from '../../i18n';
import { audio } from '../../systems/audio';
import { GAME_ACTIONS, keyLabel, settings } from '../../systems/settings';

/**
 * Investigation briefing shown after the opening of a new game:
 * controls, how to investigate, the core rule about faces, endings/saves.
 * Resolves when the player presses "Begin investigation".
 */
export class BriefingScene implements Layer {
  private root: HTMLElement;
  private pages: HTMLElement[] = [];
  private dots: HTMLElement[] = [];
  private prevBtn: HTMLButtonElement;
  private nextBtn: HTMLButtonElement;
  private index = 0;
  private resolve: () => void = () => {};
  private done = false;

  constructor(private stage: HTMLElement) {
    this.pages = [this.controlsPage(), this.textPage('2', 'brief.p2.title', null, ['brief.p2.l1', 'brief.p2.esc', 'brief.p2.l2', 'brief.p2.l3']),
      this.textPage('3', 'brief.p3.title', 'brief.p3.lead', ['brief.p3.l1', 'brief.p3.l2', 'brief.p3.l3'], true),
      this.textPage('4', 'brief.p4.title', null, ['brief.p4.l1', 'brief.p4.l2', 'brief.p4.l3'])];
    this.prevBtn = h('button', { class: 'brief-btn', type: 'button', i18n: 'brief.prev' });
    this.nextBtn = h('button', { class: 'brief-btn brief-btn--primary', type: 'button' });
    this.prevBtn.addEventListener('click', () => this.go(this.index - 1));
    this.nextBtn.addEventListener('click', () => this.next());
    this.dots = this.pages.map((_, i) => {
      const d = h('button', { class: 'brief-dot', type: 'button', 'aria-label': `page ${i + 1}` });
      d.addEventListener('click', () => this.go(i));
      return d;
    });
    this.root = h('div', { class: 'briefing' }, [
      h('div', { class: 'brief-sheet' }, [
        h('header', { class: 'brief-head' }, [
          h('div', { class: 'brief-file', i18n: 'brief.file' }),
          h('div', { class: 'brief-case', text: 'GPD-0214-K' }),
        ]),
        h('div', { class: 'brief-pages' }, this.pages),
        h('footer', { class: 'brief-foot' }, [
          h('div', { class: 'brief-dots' }, this.dots),
          h('div', { class: 'brief-actions' }, [this.prevBtn, this.nextBtn]),
        ]),
      ]),
      h('div', { class: 'brief-hint', i18n: 'brief.hint' }),
    ]);
  }

  play(): Promise<void> {
    applyI18n(this.root);
    this.stage.append(this.root);
    input.push(this);
    this.go(0, false);
    requestAnimationFrame(() => this.root.classList.add('is-on'));
    return new Promise((r) => (this.resolve = r));
  }

  // ------------------------------------------------------------------ pages

  private page(no: string, title: StringKey, body: (HTMLElement | null)[]): HTMLElement {
    return h('section', { class: 'brief-page' }, [
      h('div', { class: 'brief-no', text: `0${no} / 04` }),
      h('h2', { class: 'brief-title', i18n: title }),
      ...body,
    ]);
  }

  private controlsPage(): HTMLElement {
    const keys = settings.get().controls.keys;
    const rows = GAME_ACTIONS.map((a) =>
      h('div', { class: 'brief-key' }, [h('span', { class: 'keycap', text: keyLabel(keys[a]) }), h('span', { i18n: `key.${a}` })]),
    );
    rows.unshift(
      h('div', { class: 'brief-key' }, [h('span', { class: 'keycap', text: 'MOUSE' }), h('span', { i18n: 'brief.mouse' })]),
      // the on-screen hints for these two show only the first few times (earlyHint): this page keeps them
      h('div', { class: 'brief-key' }, [h('span', { class: 'keycap', text: 'DRAG' }), h('span', { i18n: 'brief.drag' })]),
    );
    rows.push(h('div', { class: 'brief-key' }, [h('span', { class: 'keycap', text: 'PHONE' }), h('span', { i18n: 'brief.phone' })]));
    // the number, title and lead stay put; only the key list scrolls when it is longer than the sheet
    const page = this.page('1', 'brief.p1.title', [h('p', { class: 'brief-lead', i18n: 'brief.p1.lead' }), h('div', { class: 'brief-keys' }, rows)]);
    page.classList.add('brief-page--keys');
    return page;
  }

  private textPage(no: string, title: StringKey, lead: StringKey | null, lines: StringKey[], warn = false): HTMLElement {
    return this.page(no, title, [
      lead ? h('p', { class: 'brief-lead', i18n: lead }) : null,
      h(
        'ol',
        { class: `brief-list${warn ? ' brief-list--warn' : ''}` },
        lines.map((k) => h('li', { i18n: k })),
      ),
    ]);
  }

  // ------------------------------------------------------------------ nav

  private go(i: number, sound = true): void {
    if (i < 0 || i >= this.pages.length) return;
    if (sound && i !== this.index) audio.move();
    this.index = i;
    this.pages.forEach((p, k) => p.classList.toggle('is-active', k === i));
    this.dots.forEach((d, k) => d.classList.toggle('is-active', k === i));
    this.prevBtn.style.visibility = i === 0 ? 'hidden' : 'visible';
    const last = i === this.pages.length - 1;
    this.nextBtn.textContent = t(last ? 'brief.start' : 'brief.next');
    this.nextBtn.classList.toggle('is-start', last);
  }

  private next(): void {
    if (this.index < this.pages.length - 1) this.go(this.index + 1);
    else this.finish();
  }

  private finish(): void {
    if (this.done) return;
    this.done = true;
    audio.select();
    input.remove(this);
    // fade the sheet into solid black: nothing behind the briefing may show
    this.root.classList.add('is-leaving');
    setTimeout(() => {
      this.root.remove();
      this.resolve();
    }, 700);
  }

  onKey(e: KeyboardEvent): boolean {
    switch (e.code) {
      case 'ArrowRight':
      case 'KeyD':
      case 'PageDown':
        this.go(this.index + 1);
        return true;
      case 'ArrowLeft':
      case 'KeyA':
      case 'PageUp':
        this.go(this.index - 1);
        return true;
      case 'Enter':
      case 'NumpadEnter':
      case 'Space':
        this.next();
        return true;
      case 'Escape':
        this.go(this.pages.length - 1);
        return true;
    }
    return true;
  }
}
