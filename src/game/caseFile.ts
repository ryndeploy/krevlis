import { h, onHover } from '../core/stage';
import { applyI18n, t, type StringKey } from '../i18n';
import { audio } from '../systems/audio';
import { settings } from '../systems/settings';
import { Panel } from '../ui/panel';
import { tr, type Tx } from './text';
import type { EvidenceDef, InventoryItem, LogDef } from './types';

export type CaseTab = 'items' | 'evidence' | 'log' | 'radio' | 'objectives';

/** One radio transmission as it was heard: when, and its lines with who spoke. */
export interface RadioEntry {
  at: string;
  lines: { name?: Tx; text: Tx }[];
}

/** A piece of evidence linked to the one on screen, and what ties them. */
export interface RelatedRef {
  id: string;
  no: string;
  name: Tx;
  why: Tx;
}

/** What the case file reads from the running chapter. */
export interface CaseSource {
  /** Aaron's own things (INVENTORY). */
  items(): InventoryItem[];
  /** Uses an item. Returns true when the case file should close (the item opens something else). */
  useItem(id: string): boolean;
  evidence(): EvidenceDef[];
  evidenceTotal: number;
  photo(id: string): string | undefined;
  /** Game clock "HH:MM" when the evidence was secured. */
  evidenceAt(id: string): string | undefined;
  /** Secured evidence that bears on this one. */
  related(id: string): RelatedRef[];
  log(): LogDef[];
  /** Radio traffic heard so far (a separate channel from the phone). */
  radio(): RadioEntry[];
  objective(): Tx | null;
  completed(): Tx[];
}

const TABS: { id: CaseTab; label: StringKey }[] = [
  { id: 'items', label: 'case.tab.items' },
  { id: 'evidence', label: 'case.tab.evidence' },
  { id: 'log', label: 'case.tab.log' },
  { id: 'radio', label: 'case.tab.radio' },
  { id: 'objectives', label: 'case.tab.objectives' },
];

/**
 * The case file (Tab: evidence, I: inventory, J: log). Two separate lists: INVENTORY (Aaron's own things,
 * usable) and EVIDENCE (what the scene gave up, read-only). Plus the case log and objectives.
 * Keys: ↑↓ pick, Q/E tab, ENTER use (inventory) or enlarge the photo (evidence), ESC back.
 */
export class CaseFile extends Panel {
  private tab: CaseTab;
  private index = 0;
  private tabsEl: HTMLElement;
  private content: HTMLElement;
  private items: HTMLElement[] = [];
  private zoom: HTMLElement | null = null;

  constructor(
    parent: HTMLElement,
    private src: CaseSource,
    start: CaseTab = 'evidence',
  ) {
    super(parent, 'case.title', 'case.sub', 'CASE 0214-K', ['hint.nav', 'hint.tab', 'hint.use', 'hint.close']);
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
        const el = h('button', { class: `tab${tb.id === this.tab ? ' is-active' : ''}`, type: 'button', role: 'tab', i18n: tb.label });
        el.addEventListener('click', () => this.setTab(tb.id));
        return el;
      }),
    );
    applyI18n(this.tabsEl);
  }

  private setTab(tab: CaseTab, index = 0): void {
    if (tab === this.tab && index === this.index) return;
    audio.move();
    this.closeZoom(false);
    this.tab = tab;
    this.index = index;
    this.renderTabs();
    this.render();
  }

  private render(): void {
    this.items = [];
    if (this.tab === 'items') this.renderItems();
    else if (this.tab === 'evidence') this.renderEvidence();
    else if (this.tab === 'log') this.renderLog();
    else if (this.tab === 'radio') this.renderRadio();
    else this.renderObjectives();
  }

  // ---------------------------------------------------------------- INVENTORY

  private renderItems(): void {
    const list = this.src.items();
    if (list.length === 0) {
      this.content.replaceChildren(h('p', { class: 'panel-note', text: t('inv.none') }));
      return;
    }
    const detail = h('div', { class: 'case-detail inv-detail' });
    const col = h('div', { class: 'case-list inv-grid' });
    this.items = list.map((it, i) => {
      const el = h('div', { class: 'inv-tile', role: 'button', title: tr(it.summary) }, [
        h('span', { class: 'inv-tile-icon', html: ITEM_ICONS[it.id] ?? ITEM_ICONS.default }),
        h('span', { class: 'inv-tile-name', text: tr(it.name) }),
        it.state && it.id === 'my_phone' ? h('i', { class: 'inv-tile-badge' }) : null,
      ]);
      onHover(el, () => {
        if (i === this.index) return;
        audio.hover();
        this.focus(i, false, false);
      });
      el.addEventListener('click', () => this.focus(i, true, false));
      el.addEventListener('dblclick', () => this.useFocused());
      return el;
    });
    col.append(...this.items);
    this.content.replaceChildren(h('div', { class: 'case-split' }, [col, detail]));
    this.index = Math.min(this.index, list.length - 1);
    this.focus(this.index, false);
  }

  private showItem(it: InventoryItem): void {
    const detail = this.content.querySelector('.case-detail');
    if (!detail) return;
    const useBtn = it.usable
      ? h('button', { class: 'inv-use', type: 'button', text: tr(it.useLabel ?? { ko: '사용', en: 'Use' }) })
      : h('div', { class: 'inv-nouse', text: t('inv.noUse') });
    if (it.usable) useBtn.addEventListener('click', () => this.useFocused());
    detail.replaceChildren(
      h('div', { class: 'case-d-no', text: `${t('inv.label')}  ·  ${tr(it.state ?? { ko: '소지 중', en: 'Carried' })}` }),
      h('h3', { class: 'case-d-name', text: tr(it.name) }),
      h('div', { class: 'inv-preview', html: ITEM_ICONS[it.id] ?? ITEM_ICONS.default }),
      h('div', { class: 'case-d-meta' }, [
        h('div', {}, [h('span', { text: t('inv.where') }), h('b', { text: tr(it.place) })]),
        h('div', {}, [h('span', { text: t('inv.when') }), h('b', { text: it.at || '—' })]),
        it.used ? h('div', {}, [h('span', { text: t('inv.used') }), h('b', { text: String(it.used) })]) : null,
      ]),
      ...tr(it.detail)
        .split('\n')
        .map((p) => h('p', { text: p })),
      useBtn,
    );
  }

  private useFocused(): void {
    if (this.tab !== 'items') return;
    const it = this.src.items()[this.index];
    if (!it) return;
    if (!it.usable) {
      audio.locked();
      return;
    }
    audio.select();
    if (this.src.useItem(it.id)) {
      this.close(false);
      return;
    }
    this.render();
  }

  // ---------------------------------------------------------------- EVIDENCE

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
    const at = this.src.evidenceAt(ev.id);
    const related = this.src.related(ev.id);
    let img: HTMLElement | null = null;
    if (photo) {
      img = h('button', { class: 'case-d-photo-btn', type: 'button', title: t('evp.zoom') }, [
        h('img', { class: 'case-d-photo', src: photo, alt: '' }),
        h('span', { class: 'case-d-photo-hint', text: t('evp.zoom') }),
      ]);
      img.addEventListener('click', () => this.openZoom(ev));
    }
    const rel = related.length
      ? h('div', { class: 'case-rel' }, [
          h('div', { class: 'case-rel-label', text: t('evp.related') }),
          ...related.map((r) => {
            const b = h('button', { class: 'case-rel-item', type: 'button' }, [
              h('span', { class: 'case-no', text: r.no }),
              h('span', { class: 'case-rel-name', text: tr(r.name) }),
              h('span', { class: 'case-rel-why', text: tr(r.why) }),
            ]);
            b.addEventListener('click', () => this.jumpTo(r.id));
            return b;
          }),
        ])
      : null;
    detail.replaceChildren(
      h('div', { class: 'case-d-no', text: `${ev.no}  ·  ${t('inspect.evidence')}` }),
      h('h3', { class: 'case-d-name', text: tr(ev.name) }),
      ...(img ? [img] : []),
      h('div', { class: 'case-d-meta' }, [
        ev.place ? h('div', {}, [h('span', { text: t('evp.place') }), h('b', { text: tr(ev.place) })]) : null,
        h('div', {}, [h('span', { text: t('evp.when') }), h('b', { text: at ?? '—' })]),
      ]),
      ...tr(ev.detail)
        .split('\n')
        .map((p) => h('p', { text: p })),
      ...(rel ? [rel] : []),
    );
  }

  /** Jump to a related piece of evidence in the list. */
  private jumpTo(id: string): void {
    const i = this.src.evidence().findIndex((e) => e.id === id);
    if (i < 0) return;
    audio.move();
    this.focus(i, false);
  }

  private openZoom(ev: EvidenceDef): void {
    const photo = this.src.photo(ev.id);
    if (!photo || this.zoom) return;
    audio.inspectOpen();
    this.zoom = h('div', { class: 'case-zoom', role: 'dialog' }, [
      h('img', { src: photo, alt: '' }),
      h('div', { class: 'case-zoom-cap' }, [h('span', { class: 'case-no', text: ev.no }), h('span', { text: tr(ev.name) }), h('span', { class: 'case-zoom-esc', text: t('hint.back') })]),
    ]);
    this.zoom.addEventListener('click', () => this.closeZoom());
    this.root.append(this.zoom);
    requestAnimationFrame(() => this.zoom?.classList.add('is-on'));
  }

  private closeZoom(sound = true): boolean {
    if (!this.zoom) return false;
    if (sound) audio.back();
    const z = this.zoom;
    this.zoom = null;
    z.classList.remove('is-on');
    setTimeout(() => z.remove(), 200);
    return true;
  }

  // ---------------------------------------------------------------- LOG / OBJECTIVES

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

  private renderRadio(): void {
    const list = this.src.radio();
    if (list.length === 0) {
      this.content.replaceChildren(h('p', { class: 'panel-note', text: t('case.radioNone') }));
      return;
    }
    this.content.replaceChildren(
      h(
        'div',
        { class: 'case-log case-radio' },
        [...list].reverse().map((r) =>
          h('div', { class: 'case-radio-row' }, [
            h('span', { class: 'case-log-time', text: r.at }),
            h(
              'div',
              { class: 'case-radio-lines' },
              r.lines.map((l) => h('p', {}, [l.name ? h('b', { text: tr(l.name) }) : null, h('span', { text: tr(l.text) })])),
            ),
          ]),
        ),
      ),
    );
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

  // ---------------------------------------------------------------- focus and keys

  private focus(i: number, sound: boolean, reveal = true): void {
    if (!this.items.length) return;
    if (sound && i !== this.index) audio.move();
    this.index = i;
    this.items.forEach((el, k) => el.classList.toggle('is-focused', k === i));
    if (this.tab === 'evidence') this.showDetail(this.src.evidence()[i]);
    else if (this.tab === 'items') this.showItem(this.src.items()[i]);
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

  /** A click outside the file (on the game behind it) puts it away. */
  private readonly onOutside = (e: MouseEvent) => {
    if (e.button === 0 && e.target instanceof Node && !this.root.contains(e.target)) this.close();
  };

  override open(): void {
    super.open();
    // on the next tick, so the click that opened it (the dock icon) does not close it again
    setTimeout(() => document.addEventListener('mousedown', this.onOutside), 0);
  }

  override close(sound = true): void {
    document.removeEventListener('mousedown', this.onOutside);
    super.close(sound);
  }

  onKey(e: KeyboardEvent): boolean {
    // the enlarged photo is a screen of its own: ESC (or anything) steps back from it first
    if (this.zoom) {
      if (['Escape', 'Backspace', 'Enter', 'NumpadEnter', 'Space', 'Tab'].includes(e.code)) this.closeZoom();
      return true;
    }
    // the key that opens the file (case board, notebook, inventory: whatever they are set to) also shuts it
    const k = settings.get().controls.keys;
    if (e.code === k.caseBoard || e.code === k.notebook || e.code === k.inventory) {
      this.close();
      return true;
    }
    const n = this.items.length;
    const order = TABS.map((x) => x.id);
    const cur = order.indexOf(this.tab);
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
        this.setTab(order[(cur + order.length - 1) % order.length]);
        return true;
      case 'KeyE':
      case 'ArrowRight':
        this.setTab(order[(cur + 1) % order.length]);
        return true;
      case 'Enter':
      case 'NumpadEnter':
      case 'Space':
        if (this.tab === 'items') this.useFocused();
        else if (this.tab === 'evidence') {
          const ev = this.src.evidence()[this.index];
          if (ev) this.openZoom(ev);
        }
        return true;
      case 'Escape':
      case 'Backspace':
      case 'Tab':
      case 'KeyJ':
      case 'KeyI':
        this.close();
        return true;
    }
    return true;
  }
}

/**
 * Line drawings of Aaron's things, in the case-file style (thin strokes, currentColor). Used for the list
 * and, larger, as the item preview.
 */
const ITEM_ICONS: Record<string, string> = {
  my_phone:
    '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="20" y="6" width="24" height="52" rx="4"/><line x1="28" y1="11" x2="36" y2="11"/><rect x="23" y="15" width="18" height="34"/><circle cx="32" cy="53" r="1.6"/></svg>',
  flashlight:
    '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M10 26h26l8-6h8v24h-8l-8-6H10z"/><line x1="18" y1="26" x2="18" y2="38"/><rect x="24" y="29" width="6" height="6"/><path d="M54 24l6-4M56 32h6M54 40l6 4" stroke-width="1.2"/></svg>',
  keys:
    '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="18" cy="18" r="9"/><circle cx="18" cy="18" r="3"/><path d="M24 24l22 22M38 38l4-4M42 42l4-4"/><path d="M14 27l-2 26h6l2-8h4v-4h-4l2-12"/></svg>',
  notebook:
    '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="16" y="8" width="34" height="48"/><line x1="22" y1="8" x2="22" y2="56"/><line x1="27" y1="20" x2="44" y2="20"/><line x1="27" y1="27" x2="44" y2="27"/><line x1="27" y1="34" x2="40" y2="34"/><path d="M12 14h6M12 24h6M12 34h6M12 44h6"/></svg>',
  badge:
    '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="8" y="14" width="48" height="36" rx="2"/><rect x="13" y="20" width="14" height="18"/><circle cx="20" cy="26" r="3.5"/><path d="M15 37c1-4 9-4 10 0"/><line x1="32" y1="22" x2="50" y2="22"/><line x1="32" y1="29" x2="48" y2="29"/><line x1="32" y1="36" x2="44" y2="36"/><path d="M41 43l3 2 3-2v-4l-3-1-3 1z"/></svg>',
  default:
    '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="14" y="14" width="36" height="36"/></svg>',
};
