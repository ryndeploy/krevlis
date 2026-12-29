import { h, input, type Layer } from '../../core/stage';
import { applyI18n, t, type StringKey } from '../../i18n';
import { audio } from '../../systems/audio';
import { keyLabel, settings } from '../../systems/settings';
import { keyboardMap } from './keyboardMap';

/**
 * Investigation briefing shown after the opening of a new game:
 * controls, the two kinds of evidence, how to investigate, the core rule about faces, endings/saves.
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
    this.pages = [this.controlsPage(), this.evidencePage(), this.textPage('3', 'brief.p2.title', null, ['brief.p2.l1', 'brief.p2.esc', 'brief.p2.l2', 'brief.p2.l3']),
      this.textPage('4', 'brief.p3.title', 'brief.p3.lead', ['brief.p3.l1', 'brief.p3.l2', 'brief.p3.l3'], true),
      this.textPage('5', 'brief.p4.title', null, ['brief.p4.l1', 'brief.p4.l2', 'brief.p4.l3'])];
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
    // the case file's key, as the player has it set
    const file = this.root.querySelector('[data-i18n="brief.ev.file"]')!;
    file.textContent = t('brief.ev.file').replace('{key}', keyLabel(settings.get().controls.keys.caseBoard));
    this.stage.append(this.root);
    input.push(this);
    this.go(0, false);
    requestAnimationFrame(() => this.root.classList.add('is-on'));
    return new Promise((r) => (this.resolve = r));
  }

  // ------------------------------------------------------------------ pages

  private page(no: string, title: StringKey, body: (HTMLElement | null)[]): HTMLElement {
    return h('section', { class: 'brief-page' }, [
      h('div', { class: 'brief-no', text: `0${no} / 05` }),
      h('h2', { class: 'brief-title', i18n: title }),
      ...body,
    ]);
  }

  /** One keyboard with the player's own bindings lit (keyboardMap), and two notes the board cannot show. */
  private controlsPage(): HTMLElement {
    const keys = settings.get().controls.keys;
    const notes = h('div', { class: 'kb-notes' }, [
      // the on-screen hints for these two show only the first few times (earlyHint): this page keeps them
      h('p', {}, [h('b', { text: 'DRAG' }), h('span', { i18n: 'brief.drag' })]),
      h('p', {}, [h('b', { text: 'PHONE' }), h('span', { i18n: 'brief.phone' })]),
    ]);
    const page = this.page('1', 'brief.p1.title', [h('p', { class: 'brief-lead', i18n: 'brief.p1.lead' }), keyboardMap(keys), notes]);
    page.classList.add('brief-page--keys');
    return page;
  }

  /** The two kinds of evidence, side by side as the case file shows them (caseFile.ts), and the key that opens it. */
  private evidencePage(): HTMLElement {
    const kind = (opt: boolean, name: StringKey, count: string, fill: number, tag: StringKey, line: StringKey) =>
      h('div', { class: 'brief-ev' }, [
        h('div', { class: `case-sec is-active${opt ? ' case-sec--opt' : ''}` }, [
          h('span', { i18n: name }),
          h('b', { text: count }),
          h('div', { class: 'case-bar' }, [h('div', { class: 'case-bar-fill', style: { width: `${fill * 100}%` } })]),
        ]),
        h('strong', { i18n: tag }),
        h('p', { i18n: line }),
      ]);
    return this.page('2', 'brief.ev.title', [
      h('div', { class: 'brief-evs' }, [
        kind(false, 'case.req', '3 / 5', 3 / 5, 'brief.ev.reqTag', 'brief.ev.req'),
        kind(true, 'case.opt', '4 / 10', 4 / 10, 'brief.ev.optTag', 'brief.ev.opt'),
      ]),
      h('p', { class: 'brief-ev-file', i18n: 'brief.ev.file' }),
    ]);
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
