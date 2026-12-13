import { h, onHover } from '../core/stage';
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
      ]);
      onHover(el, () => {
        if (i === this.index) return;
        audio.hover();
        this.focus(i, false);
      });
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
    const use = it.usable
      ? h('button', { class: 'invw-use', type: 'button', text: tr(it.useLabel ?? { ko: '사용', en: 'Use' }), onclick: () => this.useFocused() })
      : h('div', { class: 'invw-nouse', text: t('inv.noUse') });
    const parts: (HTMLElement | null)[] = [
      h('div', { class: 'invw-big', html: ITEM_ICONS[it.id] ?? ITEM_ICONS.default }),
      h('h3', { class: 'invw-name', text: tr(it.name) }),
      it.state ? h('div', { class: 'invw-state', text: tr(it.state) }) : null,
      h('p', { class: 'invw-sum', text: tr(it.summary) }),
      ...tr(it.detail)
        .split('\n')
        .filter(Boolean)
        .map((p) => h('p', { class: 'invw-text', text: p })),
      h('div', { class: 'invw-meta' }, [
        h('div', {}, [h('span', { text: t('inv.where') }), h('b', { text: tr(it.place) })]),
        h('div', {}, [h('span', { text: t('inv.when') }), h('b', { text: it.at || '—' })]),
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
export const ITEM_ICONS: Record<string, string> = {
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
