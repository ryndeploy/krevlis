import aaronIdUrl from '../assets/characters/aaron_id.jpg';
import { h } from '../core/stage';
import { t } from '../i18n';
import { audio } from '../systems/audio';
import { keyLabel, settings } from '../systems/settings';
import { Panel } from '../ui/panel';
import { tr } from './text';
import type { InventoryItem } from './types';

/** What the inventory reads from the running chapter. */
export interface InventorySource {
  /** Aaron's own things, in carrying order. */
  items(): InventoryItem[];
  /** Uses an item. Returns true when the inventory should close (the item opens something else). */
  useItem(id: string): boolean;
}

/** The bag has a fixed number of slots, shown even when empty, like a real inventory. */
const COLS = 4;
const ROWS = 3;
const SLOTS = COLS * ROWS;
/** How long (ms) the pointer must rest on a slot before it becomes the selected one. */
const HOVER_DWELL = 250;

/**
 * Aaron's inventory (B): a window of its own, apart from the case file. A fixed grid of slots on the left
 * (empty ones too), the chosen item large on the right with its state, where and when it was picked up,
 * what it is, and the use button. Arrows / WASD move through the grid, ENTER or a double click uses,
 * B (the inventory key), ESC or a click outside closes.
 */
export class Inventory extends Panel {
  private index = 0;
  private slots: HTMLElement[] = [];
  private grid: HTMLElement;
  private detail: HTMLElement;
  private count: HTMLElement;

  constructor(
    parent: HTMLElement,
    private src: InventorySource,
  ) {
    super(parent, 'inv.title', 'inv.sub', 'INVENTORY', []);
    this.root.classList.add('panel--inv');
    this.outsideCloses = true;
    this.count = h('div', { class: 'invw-count' });
    this.grid = h('div', { class: 'invw-grid', role: 'grid' });
    this.detail = h('div', { class: 'invw-detail' });
    this.body.append(h('div', { class: 'invw' }, [h('div', { class: 'invw-left' }, [this.grid, this.count]), this.detail]));
    const k = settings.get().controls.keys;
    this.footer.replaceChildren(
      h('span', { text: t('inv.hintMove') }),
      h('span', { text: t('inv.hintUse') }),
      h('span', { text: `${keyLabel(k.inventory)} · ESC ${t('inv.hintClose')}` }),
    );
    this.render();
    // the battery drains while the window is open (game time runs): keep the slots and the detail in step
    this.timer = window.setInterval(() => this.refresh(), 400);
  }

  private timer = 0;
  /** What the detail currently shows for the focused item (redrawn when it changes). */
  private shown = '';

  override close(sound = true): void {
    window.clearInterval(this.timer);
    super.close(sound);
  }

  /** Re-reads the shared state: slot badges and gauges in place, the detail when its item changed. */
  private refresh(): void {
    const list = this.src.items();
    if (list.length !== this.slots.filter((s) => !s.classList.contains('is-empty')).length) {
      this.render();
      return;
    }
    list.forEach((it, i) => {
      const el = this.slots[i];
      const st = el.querySelector('.invw-slot-state');
      if (st && it.state) st.textContent = tr(it.state);
      const m = el.querySelector<HTMLElement>('.invw-slot-meter i');
      if (m && it.meter !== undefined) {
        m.style.width = `${it.meter}%`;
        m.parentElement!.classList.toggle('is-low', it.meter < 20 && it.meter >= 8);
        m.parentElement!.classList.toggle('is-critical', it.meter < 8);
      }
    });
    const cur = list[this.index];
    if (cur && sig(cur) !== this.shown) this.focus(this.index, false);
  }

  private render(): void {
    const list = this.src.items();
    this.slots = Array.from({ length: SLOTS }, (_, i) => {
      const it = list[i];
      if (!it) return h('div', { class: 'invw-slot is-empty', 'aria-hidden': 'true' });
      const el = h('div', { class: 'invw-slot', role: 'gridcell', title: tr(it.name) }, [
        h('span', { class: 'invw-slot-icon', html: ITEM_ICONS[it.id] ?? ITEM_ICONS.default }),
        h('span', { class: 'invw-slot-name', text: tr(it.name) }),
        it.state ? h('span', { class: 'invw-slot-state', text: tr(it.state) }) : null,
        it.meter !== undefined ? meterBar(it.meter, 'invw-slot-meter') : null,
      ]);
      // the pointer only selects a slot it rests on (HOVER_DWELL ms), never while a button is held: sweeping or
      // dragging across the bag left the selection and the big picture flicking from slot to slot
      let dwell = 0;
      el.addEventListener('mouseenter', (e) => {
        clearTimeout(dwell);
        if (e.buttons !== 0 || i === this.index) return;
        dwell = window.setTimeout(() => {
          if (i === this.index || !el.matches(':hover')) return;
          audio.hover();
          this.focus(i, false);
        }, HOVER_DWELL);
      });
      el.addEventListener('mouseleave', () => clearTimeout(dwell));
      el.addEventListener('click', () => this.focus(i, true));
      el.addEventListener('dblclick', () => this.useFocused());
      return el;
    });
    this.grid.replaceChildren(...this.slots);
    this.count.textContent = `${list.length} / ${SLOTS}`;
    this.index = Math.min(this.index, Math.max(0, list.length - 1));
    if (list.length) this.focus(this.index, false);
    else this.detail.replaceChildren(h('p', { class: 'invw-none', text: t('inv.none') }));
  }

  private focus(i: number, sound: boolean): void {
    const list = this.src.items();
    const it = list[i];
    if (!it) return;
    if (sound && i !== this.index) audio.move();
    this.index = i;
    this.slots.forEach((el, k) => el.classList.toggle('is-focused', k === i));
    this.shown = sig(it);
    const use = it.usable
      ? h('button', { class: 'invw-use', type: 'button', text: tr(it.useLabel ?? { ko: '사용', en: 'Use' }), onclick: () => this.useFocused() })
      : h('div', { class: 'invw-nouse', text: it.noUseText ? tr(it.noUseText) : t('inv.noUse') });
    const parts: (HTMLElement | null)[] = [
      // the police ID shows the card itself, Aaron's ID photo on it (2026-12-21); everything else its icon
      it.id === 'badge'
        ? h('div', { class: 'invw-idcard' }, [
            h('img', { class: 'invw-idcard-photo', src: aaronIdUrl, alt: '' }),
            h('div', { class: 'invw-idcard-text' }, [
              h('b', { text: 'GRAVEHILL PD' }),
              h('span', { text: 'HOMICIDE' }),
              h('strong', { text: 'AARON MILLER' }),
              h('span', { text: 'DETECTIVE · No. 4417' }),
            ]),
          ])
        : h('div', { class: 'invw-big', html: ITEM_ICONS[it.id] ?? ITEM_ICONS.default }),
      h('h3', { class: 'invw-name', text: tr(it.name) }),
      it.state ? h('div', { class: 'invw-state', text: tr(it.state) }) : null,
      h('p', { class: 'invw-sum', text: tr(it.summary) }),
      ...tr(it.detail)
        .split('\n')
        .filter(Boolean)
        .map((p) => h('p', { class: 'invw-text', text: p })),
      it.meter !== undefined
        ? h('div', { class: 'invw-battery' }, [h('span', { text: t('gear.battery') }), meterBar(it.meter, 'invw-detail-meter'), h('b', { text: `${it.meter}%` })])
        : null,
      h('div', { class: 'invw-meta' }, [
        h('div', {}, [h('span', { text: t('inv.where') }), h('b', { text: tr(it.place) })]),
        it.at ? h('div', {}, [h('span', { text: t('inv.when') }), h('b', { text: it.at })]) : null,
        it.used ? h('div', {}, [h('span', { text: t('inv.used') }), h('b', { text: String(it.used) })]) : null,
      ]),
      use,
    ];
    this.detail.replaceChildren(...parts.filter((x): x is HTMLElement => x !== null));
  }

  private useFocused(): void {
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

  onKey(e: KeyboardEvent): boolean {
    const n = this.src.items().length;
    const k = settings.get().controls.keys;
    if (e.code === k.inventory || e.code === 'Escape' || e.code === 'Backspace') {
      this.close();
      return true;
    }
    const move = (d: number) => {
      if (!n) return;
      const next = this.index + d;
      if (next >= 0 && next < n) this.focus(next, true);
    };
    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        move(-1);
        return true;
      case 'ArrowRight':
      case 'KeyD':
        move(1);
        return true;
      case 'ArrowUp':
      case 'KeyW':
        move(-COLS);
        return true;
      case 'ArrowDown':
      case 'KeyS':
        move(COLS);
        return true;
      case 'Enter':
      case 'NumpadEnter':
      case 'Space':
        this.useFocused();
        return true;
    }
    return true;
  }
}

/**
 * Line drawings of Aaron's things (thin strokes, currentColor). Used in the slots and, larger, as the preview.
 */
/** Signature of what the detail shows for an item; a change redraws it. */
function sig(it: InventoryItem): string {
  return `${it.id}|${it.state ? tr(it.state) : ''}|${it.usable}|${it.meter ?? ''}|${it.count ?? ''}`;
}

/** A thin battery gauge (0..100); amber under 20, muted red under 8. */
function meterBar(v: number, cls: string): HTMLElement {
  const tone = v < 8 ? ' is-critical' : v < 20 ? ' is-low' : '';
  return h('span', { class: `invw-meter ${cls}${tone}` }, [h('i', { style: { width: `${v}%` } })]);
}

export const ITEM_ICONS: Record<string, string> = {
  // the power bank: a flat block with four charge dots and a short cable
  power_bank:
    '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="12" y="14" width="26" height="40" rx="4"/><circle cx="20" cy="46" r="1.4"/><circle cx="25" cy="46" r="1.4"/><circle cx="30" cy="46" r="1.4"/><path d="M27 22l-5 8h6l-5 8"/><path d="M25 14V9c0-3 3-4 6-4h12c4 0 6 3 6 7v10"/><rect x="45" y="22" width="8" height="8" rx="1.5"/></svg>',
  spare_battery:
    '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="10" y="22" width="40" height="20" rx="3"/><rect x="50" y="27" width="4" height="10"/><line x1="36" y1="22" x2="36" y2="42"/><path d="M18 32h8M22 28v8"/></svg>',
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
