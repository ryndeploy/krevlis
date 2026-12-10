import { h, onHover } from '../core/stage';
import { applyI18n, t, type StringKey } from '../i18n';
import { audio } from '../systems/audio';
import { Panel } from '../ui/panel';
import { tr, type Tx } from './text';
import type { EvidenceDef, LogDef } from './types';

export type CaseTab = 'evidence' | 'log' | 'objectives';

/** What the case file reads from the running chapter. */
export interface CaseSource {
  evidence(): EvidenceDef[];
  evidenceTotal: number;
  photo(id: string): string | undefined;
  log(): LogDef[];
  objective(): Tx | null;
  completed(): Tx[];
}

const TABS: { id: CaseTab; label: StringKey }[] = [
  { id: 'evidence', label: 'case.tab.evidence' },
  { id: 'log', label: 'case.tab.log' },
  { id: 'objectives', label: 'case.tab.objectives' },
];

/**
 * The case file (Tab / J): secured evidence with full write-ups, the running
 * case log, and objectives with progress. Read-only — it shows real state.
 */
export class CaseFile extends Panel {
  private tab: CaseTab;
  private index = 0;
  private tabsEl: HTMLElement;
  private content: HTMLElement;
  private items: HTMLElement[] = [];

  constructor(
    parent: HTMLElement,
    private src: CaseSource,
    start: CaseTab = 'evidence',
  ) {
    super(parent, 'case.title', 'case.sub', 'CASE 0214-K', ['hint.nav', 'hint.tab', 'hint.close']);
    this.root.classList.add('panel--wide', 'panel--case');
    this.tab = start;
    this.tabsEl = h('div', { class: 'tabs', role: 'tablist' });
    this.content = h('div', { class: 'case-content' });
    this.body.append(this.tabsEl, this.content);
    this.renderTabs();
    this.render();
  }

  private renderTabs(): void {
    this.tabsEl.replaceChildren(
      ...TABS.map((tb) => {
        const el = h('button', { class: `tab${tb.id === this.tab ? ' is-active' : ''}`, type: 'button', i18n: tb.label });
        el.addEventListener('click', () => this.setTab(tb.id));
        return el;
      }),
    );
    applyI18n(this.tabsEl);
  }

  private setTab(tab: CaseTab): void {
    if (tab === this.tab) return;
    audio.move();
    this.tab = tab;
    this.index = 0;
    this.renderTabs();
    this.render();
  }

  private render(): void {
    this.items = [];
    if (this.tab === 'evidence') this.renderEvidence();
    else if (this.tab === 'log') this.renderLog();
    else this.renderObjectives();
  }

  private renderEvidence(): void {
    const list = this.src.evidence();
    const progress = h('div', { class: 'case-progress' }, [
      h('span', { text: t('case.progress') }),
      h('span', { class: 'case-progress-n', text: `${list.length} / ${this.src.evidenceTotal}` }),
      h('div', { class: 'case-bar' }, [h('div', { class: 'case-bar-fill', style: { width: `${(list.length / Math.max(1, this.src.evidenceTotal)) * 100}%` } })]),
    ]);
    if (list.length === 0) {
      this.content.replaceChildren(progress, h('p', { class: 'panel-note', text: t('case.none') }));
      return;
    }
    const detail = h('div', { class: 'case-detail' });
    const col = h('div', { class: 'case-list' });
    this.items = list.map((ev, i) => {
      const el = h('div', { class: 'case-item', role: 'button' }, [
        h('span', { class: 'case-no', text: ev.no }),
        h('span', { class: 'case-name', text: tr(ev.name) }),
        h('span', { class: 'case-sum', text: tr(ev.summary) }),
      ]);
      onHover(el, () => {
        if (i === this.index) return;
        audio.hover();
        this.focus(i, false, false);
      });
      el.addEventListener('click', () => this.focus(i, true, false));
      return el;
    });
    col.append(...this.items);
    this.content.replaceChildren(progress, h('div', { class: 'case-split' }, [col, detail]));
    this.index = Math.min(this.index, list.length - 1);
    this.focus(this.index, false);
  }

  private showDetail(ev: EvidenceDef): void {
    const detail = this.content.querySelector('.case-detail');
    if (!detail) return;
    const photo = this.src.photo(ev.id);
    detail.replaceChildren(
      h('div', { class: 'case-d-no', text: `${ev.no}  ·  ${t('inspect.evidence')}` }),
      h('h3', { class: 'case-d-name', text: tr(ev.name) }),
      ...(photo ? [h('img', { class: 'case-d-photo', src: photo, alt: '' })] : []),
      ...(ev.place ? [h('div', { class: 'case-d-place' }, [h('span', { text: t('evp.place') }), h('b', { text: tr(ev.place) })])] : []),
      ...tr(ev.detail)
        .split('\n')
        .map((p) => h('p', { text: p })),
    );
  }

  private renderLog(): void {
    const log = this.src.log();
    if (log.length === 0) {
      this.content.replaceChildren(h('p', { class: 'panel-note', text: t('case.logNone') }));
      return;
    }
    const wrap = h(
      'div',
      { class: 'case-log' },
      [...log].reverse().map((e) => h('div', { class: 'case-log-row' }, [h('span', { class: 'case-log-time', text: e.time }), h('span', { text: tr(e.text) })])),
    );
    this.content.replaceChildren(wrap);
  }

  private renderObjectives(): void {
    const cur = this.src.objective();
    const done = this.src.completed();
    this.content.replaceChildren(
      h('div', { class: 'case-obj' }, [
        h('div', { class: 'case-obj-label', text: t('case.current') }),
        h('div', { class: 'case-obj-cur', text: cur ? tr(cur) : '—' }),
        done.length ? h('div', { class: 'case-obj-label', text: t('case.done') }) : null,
        ...[...done].reverse().map((d) => h('div', { class: 'case-obj-done', text: tr(d) })),
      ]),
    );
  }

  private focus(i: number, sound: boolean, reveal = true): void {
    if (!this.items.length) return;
    if (sound && i !== this.index) audio.move();
    this.index = i;
    this.items.forEach((el, k) => el.classList.toggle('is-focused', k === i));
    if (this.tab === 'evidence') this.showDetail(this.src.evidence()[i]);
    if (reveal) this.reveal(this.items[i]);
  }

  /** Scroll only the list itself (scrollIntoView would also move the page). */
  private reveal(el: HTMLElement): void {
    const box = el.parentElement;
    if (!box) return;
    const top = el.offsetTop - box.offsetTop;
    const bottom = top + el.offsetHeight;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight;
  }

  onKey(e: KeyboardEvent): boolean {
    const n = this.items.length;
    const order = TABS.map((x) => x.id);
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        if (n) this.focus((this.index - 1 + n) % n, true);
        return true;
      case 'ArrowDown':
      case 'KeyS':
        if (n) this.focus((this.index + 1) % n, true);
        return true;
      case 'KeyQ':
      case 'ArrowLeft':
        this.setTab(order[(order.indexOf(this.tab) + 2) % 3]);
        return true;
      case 'KeyE':
      case 'ArrowRight':
        this.setTab(order[(order.indexOf(this.tab) + 1) % 3]);
        return true;
      case 'Escape':
      case 'Backspace':
      case 'Tab':
      case 'KeyJ':
        this.close();
        return true;
    }
    return true;
  }
}
