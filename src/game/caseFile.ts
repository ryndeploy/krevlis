import { h, onHover } from '../core/stage';
import { applyI18n, t, type StringKey } from '../i18n';
import { audio } from '../systems/audio';
import { settings } from '../systems/settings';
import { Panel } from '../ui/panel';
import { tr, type Tx } from './text';
import type { EvidenceDef, LogDef } from './types';

export type CaseTab = 'evidence' | 'log' | 'radio' | 'objectives' | 'record';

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
  /** Secured evidence, once each: required first, then optional, each in the order it was secured. */
  evidence(): EvidenceDef[];
  /** Every piece of evidence the chapter has so far (secured or not), for the required count and its unsecured rows. */
  allEvidence(): EvidenceDef[];
  evidenceTotal: number;
  photo(id: string): string | undefined;
  /** Game clock "HH:MM" when the evidence was secured. */
  evidenceAt(id: string): string | undefined;
  /** Secured evidence that bears on this one. */
  related(id: string): RelatedRef[];
  /** `chapter`: 1 unless said. */
  log(): (LogDef & { chapter?: number })[];
  /** What he looked at and thought of it, in that order: it is not to be looked at twice, so it is kept here. */
  seen?(): { name: Tx; text: Tx; chapter?: number }[];
  /** Radio traffic heard so far (a separate channel from the phone). */
  radio(): RadioEntry[];
  objective(): Tx | null;
  completed(): Tx[];
  /** CHAPTER 02 on: the filed case record, read only, or null while there is none (no tab then). */
  record?(): HTMLElement | null;
}

// the objective comes first: opening the file answers "what am I doing now" before "what have I found"
const TABS: { id: CaseTab; label: StringKey }[] = [
  { id: 'objectives', label: 'case.tab.objectives' },
  { id: 'evidence', label: 'case.tab.evidence' },
  { id: 'log', label: 'case.tab.log' },
  { id: 'radio', label: 'case.tab.radio' },
];

/**
 * The case file (Tab: evidence, J: log): what the scene gave up (read-only), the case log, the radio log and
 * the objectives. Aaron's own things are not here: they are the inventory, a window of its own (inventory.ts).
 * Keys: ↑↓ pick, Q/E tab, ENTER enlarge the photo (evidence), ESC / Tab / J or a click outside close.
 */
export class CaseFile extends Panel {
  private tab: CaseTab;
  private index = 0;
  /** Which section of the evidence is open: the reference (optional) one, or the required one. */
  private optional = false;
  private tabsEl: HTMLElement;
  private content: HTMLElement;
  private items: HTMLElement[] = [];
  private zoom: HTMLElement | null = null;

  constructor(
    parent: HTMLElement,
    private src: CaseSource,
    start: CaseTab = 'objectives',
  ) {
    super(parent, 'case.title', 'case.sub', 'CASE 0214-K', ['hint.nav', 'hint.tab', 'hint.zoom', 'hint.close']);
    this.root.classList.add('panel--wide', 'panel--case');
    this.outsideCloses = true;
    this.tab = start;
    this.tabsEl = h('div', { class: 'tabs', role: 'tablist' });
    this.content = h('div', { class: 'case-content' });
    this.body.append(this.tabsEl, this.content);
    this.renderTabs();
    this.render();
  }

  private renderTabs(): void {
    this.tabsEl.replaceChildren(
      ...this.tabs().map((tb) => {
        const el = h('button', { class: `tab${tb.id === this.tab ? ' is-active' : ''}`, type: 'button', role: 'tab', i18n: tb.label });
        el.addEventListener('click', () => this.setTab(tb.id));
        return el;
      }),
    );
    applyI18n(this.tabsEl);
  }

  /** The tabs this file has: the case record's only once one is filed. */
  private tabs(): { id: CaseTab; label: StringKey }[] {
    return this.src.record?.() ? [...TABS, { id: 'record', label: 'case.tab.record' }] : TABS;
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
    if (this.tab === 'evidence') this.renderEvidence();
    else if (this.tab === 'log') this.renderLog();
    else if (this.tab === 'radio') this.renderRadio();
    else if (this.tab === 'record') this.content.replaceChildren(this.src.record?.() ?? h('div'));
    else this.renderObjectives();
  }

  // ---------------------------------------------------------------- EVIDENCE

  /** The secured evidence as the lists show it: the required in the chapter's order, then the reference as it was found. */
  private found(): EvidenceDef[] {
    const got = this.src.evidence();
    return [...this.src.allEvidence().filter((d) => d.required && got.includes(d)), ...got.filter((d) => !d.required)];
  }

  private renderEvidence(): void {
    // Two sections (2026-12-30, user choice). Required: every piece of the ACTs so far, the unsecured ones by number
    // only (the name would tell the player what to look for). Reference: the optional finds, counted the same way, but
    // only those found have a row.
    const list = this.found();
    const req = this.src.allEvidence().filter((d) => d.required);
    // the focusable rows (this.items) follow found() one for one, over both sections: ↓ past the last required one goes on into the reference
    this.items = list.map((ev, i) => this.row(ev, i));
    const at = new Map(list.map((e, i) => [e.id, i]));
    const reqHave = req.filter((d) => at.has(d.id)).length;
    const optHave = list.filter((d) => !d.required).length;
    const optAll = this.src.allEvidence().length - req.length;
    const sec = (opt: boolean, label: string, have: number, total: number) => {
      const el = h('button', { class: `case-sec${opt ? ' case-sec--opt' : ''}${opt === this.optional ? ' is-active' : ''}`, type: 'button', 'aria-pressed': String(opt === this.optional) }, [
        h('span', { text: label }),
        h('b', { text: `${have} / ${total}` }),
        h('div', { class: 'case-bar' }, [h('div', { class: 'case-bar-fill', style: { width: `${(have / Math.max(1, total)) * 100}%` } })]),
      ]);
      if (have >= total) el.dataset.full = '1';
      el.addEventListener('click', () => {
        if (opt === this.optional) return;
        audio.move();
        this.showSection(opt);
      });
      return el;
    };
    const secs = h('div', { class: 'case-secs' }, [
      sec(false, t('case.req'), reqHave, req.length),
      sec(true, t('case.opt'), optHave, optAll),
    ]);
    const col = h('div', { class: 'case-list' });
    if (this.optional) {
      col.append(h('p', { class: 'case-note', text: t('case.optNote') }));
      list.forEach((d, i) => !d.required && col.append(this.items[i]));
    } else
      for (const d of req) {
        const i = at.get(d.id);
        col.append(i !== undefined ? this.items[i] : h('div', { class: 'case-item is-missing', 'aria-disabled': 'true' }, [h('span', { class: 'case-no', text: d.no }), h('span', { class: 'case-name', text: t('case.missing') })]));
      }
    const none = !(this.optional ? optHave : reqHave);
    const detail = h('div', { class: 'case-detail' }, none ? [h('p', { class: 'panel-note', text: t(this.optional ? 'case.optNone' : 'case.none') })] : []);
    this.content.replaceChildren(secs, h('div', { class: 'case-split' }, [col, detail]));
    const here = (d?: EvidenceDef) => !!d && !d.required === this.optional;
    if (none) this.index = -1;
    else if (!here(list[this.index])) this.index = list.findIndex(here);
    if (!none) this.focus(this.index, false);
  }

  /** The other section of the evidence, from its first piece (or `index`). */
  private showSection(optional: boolean, index = -1): void {
    this.optional = optional;
    this.index = index;
    this.render();
  }

  /** One secured row in the list. */
  private row(ev: EvidenceDef, i: number): HTMLElement {
    {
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
      if (!ev.required) el.classList.add('case-item--opt');
      return el;
    }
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
    const i = this.found().findIndex((e) => e.id === id);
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
    const seen = this.src.seen?.() ?? [];
    if (log.length + seen.length === 0) {
      this.content.replaceChildren(h('p', { class: 'panel-note', text: t('case.logNone') }));
      return;
    }
    const wrap = h(
      'div',
      { class: 'case-log' },
      [
        // one CHAPTER under the other, the latest on top; in each the record, then what he looked at
        ...[2, 1].flatMap((n) => {
          const logs = log.filter((e) => (e.chapter ?? 1) === n).reverse();
          const looks = seen.filter((s) => (s.chapter ?? 1) === n).reverse();
          if (!logs.length && !looks.length) return [];
          return [
            h('h3', { class: 'case-chapter', text: `CHAPTER 0${n}` }),
            ...logs.map((e) => h('div', { class: 'case-log-row' }, [h('span', { class: 'case-log-time', text: e.time }), h('span', { text: tr(e.text) })])),
            looks.length ? h('div', { class: 'case-seen-head', text: t('case.seen') }) : null,
            ...looks.map((s) => h('div', { class: 'case-log-row case-seen' }, [h('b', { text: tr(s.name) }), h('span', { text: tr(s.text) })])),
          ];
        }),
      ],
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
    if (this.tab === 'evidence' && !this.found()[i].required !== this.optional) return this.showSection(!this.optional, i);
    this.items.forEach((el, k) => el.classList.toggle('is-focused', k === i));
    if (this.tab === 'evidence') this.showDetail(this.found()[i]);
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
    const order = this.tabs().map((x) => x.id);
    const cur = order.indexOf(this.tab);
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        if (n) this.focus(this.index < 1 ? n - 1 : this.index - 1, true);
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
        if (this.tab === 'evidence') {
          const ev = this.found()[this.index];
          if (ev) this.openZoom(ev);
        }
        return true;
      case 'Escape':
      case 'Backspace':
        this.close();
        return true;
    }
    return true;
  }
}
