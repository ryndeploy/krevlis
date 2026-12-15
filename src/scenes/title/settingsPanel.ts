import { h, onHover } from '../../core/stage';
import { applyI18n, LANG_LABELS, t, type Lang, type StringKey } from '../../i18n';
import { audio } from '../../systems/audio';
import {
  GAME_ACTIONS,
  keyLabel,
  RENDER_SCALES,
  RESERVED_KEYS,
  settings,
  TEXT_SIZES,
  type GameAction,
  type Settings,
} from '../../systems/settings';
import { confirmDialog, toast } from '../../ui/dialog';
import { Panel } from '../../ui/panel';
import { setDisplayMode } from '../../platform';

type Tab = 'graphics' | 'audio' | 'controls' | 'access' | 'language';
const TABS: Tab[] = ['graphics', 'audio', 'controls', 'access', 'language'];

interface OptionRow {
  kind: 'option';
  label: StringKey;
  desc?: StringKey;
  values: { v: string | number | boolean; label: () => string }[];
  get: (s: Settings) => string | number | boolean;
  set: (v: string | number | boolean) => void;
}
interface SliderRow {
  kind: 'slider';
  label: StringKey;
  desc?: StringKey;
  min: number;
  max: number;
  step: number;
  get: (s: Settings) => number;
  set: (v: number) => void;
  format: (v: number) => string;
  extra?: () => HTMLElement;
}
interface KeyRow {
  kind: 'key';
  action: GameAction;
}
interface ButtonRow {
  kind: 'button';
  label: StringKey;
  run: () => void;
}
interface HeaderRow {
  kind: 'header';
  label: StringKey;
}
type Row = OptionRow | SliderRow | KeyRow | ButtonRow | HeaderRow;

/** Gap between slider ticks while dragging or holding an arrow key. */
const SLIDER_TICK_MS = 120;

export class SettingsPanel extends Panel {
  private tab: Tab = 'graphics';
  private rows: Row[] = [];
  private rowEls: HTMLElement[] = [];
  private index = 0;
  private listening: GameAction | null = null;
  /** The slider being dragged with the mouse; row hover is ignored meanwhile. */
  private dragging: HTMLInputElement | null = null;
  private sliderTickAt = 0;
  private tabsEl: HTMLElement;
  private listEl: HTMLElement;
  private unsub: () => void;

  constructor(
    parent: HTMLElement,
    private renderSizeFor: (scale: number) => { w: number; h: number },
  ) {
    super(parent, 'settings.title', null, 'FORM 09 — CONFIG', ['hint.nav', 'hint.adjust', 'hint.tab', 'hint.back']);
    this.root.classList.add('panel--wide');
    this.tabsEl = h('div', { class: 'tabs', role: 'tablist' });
    this.listEl = h('div', { class: 'rows' });
    this.body.append(this.tabsEl, this.listEl);
    this.renderTabs();
    this.renderRows();
    // keep fullscreen state honest if the user presses Esc/F11 in the browser
    this.unsub = settings.subscribe(() => this.refreshValues());
    this.onClose = () => this.unsub();
  }

  // -------------------------------------------------------------- building

  private buildRows(): Row[] {
    const onOff = [
      { v: true, label: () => t('common.on') },
      { v: false, label: () => t('common.off') },
    ];
    switch (this.tab) {
      case 'graphics':
        return [
          {
            kind: 'option',
            label: 'settings.resolution',
            desc: 'settings.resolution.desc',
            values: RENDER_SCALES.map((v) => ({
              v,
              label: () => {
                const r = this.renderSizeFor(v);
                return `${Math.round(v * 100)}%  ·  ${r.w} × ${r.h}`;
              },
            })),
            get: (s) => s.graphics.renderScale,
            set: (v) => settings.update((s) => (s.graphics.renderScale = Number(v))),
          },
          {
            kind: 'option',
            label: 'settings.displayMode',
            values: [
              { v: 'windowed', label: () => t('settings.displayMode.windowed') },
              { v: 'fullscreen', label: () => t('settings.displayMode.fullscreen') },
            ],
            get: (s) => s.graphics.displayMode,
            set: (v) => void setDisplayMode(v as 'windowed' | 'fullscreen'),
          },
          {
            kind: 'option',
            label: 'settings.vsync',
            desc: 'settings.vsync.desc',
            values: [
              { v: 'on', label: () => t('settings.vsync.on') },
              { v: '60', label: () => t('settings.vsync.60') },
              { v: '30', label: () => t('settings.vsync.30') },
            ],
            get: (s) => s.graphics.vsync,
            set: (v) => settings.update((s) => (s.graphics.vsync = v as Settings['graphics']['vsync'])),
          },
          {
            kind: 'option',
            label: 'settings.quality',
            values: (['low', 'medium', 'high'] as const).map((v) => ({
              v,
              label: () => t(`settings.quality.${v}` as StringKey),
            })),
            get: (s) => s.graphics.quality,
            set: (v) => settings.update((s) => (s.graphics.quality = v as Settings['graphics']['quality'])),
          },
          {
            kind: 'slider',
            label: 'settings.brightness',
            desc: 'settings.brightness.desc',
            min: 0.5,
            max: 1.5,
            step: 0.05,
            get: (s) => s.graphics.brightness,
            set: (v) => settings.update((s) => (s.graphics.brightness = v)),
            format: (v) => `${Math.round(v * 100)}%`,
            extra: () =>
              h('div', { class: 'calib' }, [
                h('div', { class: 'calib-swatch calib-a' }),
                h('div', { class: 'calib-swatch calib-b' }, [h('span', { class: 'calib-mark' })]),
                h('div', { class: 'calib-swatch calib-c' }),
              ]),
          },
          { kind: 'button', label: 'common.reset', run: () => this.resetAll() },
        ];
      case 'audio': {
        const vol = (key: keyof Settings['audio'], label: StringKey): SliderRow => ({
          kind: 'slider',
          label,
          min: 0,
          max: 100,
          step: 5,
          get: (s) => s.audio[key],
          set: (v) => settings.update((s) => (s.audio[key] = v)),
          format: (v) => String(Math.round(v)),
        });
        return [
          vol('master', 'settings.master'),
          vol('music', 'settings.music'),
          vol('sfx', 'settings.sfx'),
          vol('ambience', 'settings.ambience'),
          vol('voice', 'settings.voice'),
          vol('phone', 'settings.phone'),
          { kind: 'button', label: 'common.reset', run: () => this.resetAll() },
        ];
      }
      case 'controls':
        return [
          {
            kind: 'slider',
            label: 'settings.sensitivity',
            min: 1,
            max: 20,
            step: 0.5,
            get: (s) => s.controls.sensitivity,
            set: (v) => settings.update((s) => (s.controls.sensitivity = v)),
            format: (v) => v.toFixed(1),
          },
          {
            kind: 'option',
            label: 'settings.invertY',
            values: onOff,
            get: (s) => s.controls.invertY,
            set: (v) => settings.update((s) => (s.controls.invertY = Boolean(v))),
          },
          {
            kind: 'slider',
            label: 'settings.fov',
            min: 60,
            max: 100,
            step: 1,
            get: (s) => s.controls.fov,
            set: (v) => settings.update((s) => (s.controls.fov = v)),
            format: (v) => `${Math.round(v)}°`,
          },
          { kind: 'header', label: 'settings.keys' },
          ...GAME_ACTIONS.map((action): KeyRow => ({ kind: 'key', action })),
          { kind: 'button', label: 'common.reset', run: () => this.resetAll() },
        ];
      case 'access':
        return [
          {
            kind: 'option',
            label: 'settings.textSize',
            desc: 'settings.textSize.desc',
            values: TEXT_SIZES.map((v) => ({ v, label: () => t(`settings.textSize.${v}` as StringKey) })),
            get: (s) => s.accessibility.textSize,
            set: (v) => settings.update((s) => (s.accessibility.textSize = v as Settings['accessibility']['textSize'])),
          },
          {
            kind: 'option',
            label: 'settings.vibration',
            desc: 'settings.vibration.desc',
            values: onOff,
            get: (s) => s.accessibility.vibration,
            set: (v) => settings.update((s) => (s.accessibility.vibration = Boolean(v))),
          },
        ];
      case 'language':
        return [
          {
            kind: 'option',
            label: 'settings.language',
            values: (['ko', 'en'] as Lang[]).map((v) => ({ v, label: () => LANG_LABELS[v] })),
            get: (s) => s.language,
            set: (v) => settings.update((s) => (s.language = v as Lang)),
          },
        ];
    }
  }

  private renderTabs(): void {
    this.tabsEl.replaceChildren(
      ...TABS.map((tab) => {
        const b = h('button', {
          class: `tab${tab === this.tab ? ' is-active' : ''}`,
          type: 'button',
          role: 'tab',
          i18n: `settings.tab.${tab}`,
        });
        b.addEventListener('click', () => this.switchTab(tab));
        return b;
      }),
    );
    applyI18n(this.tabsEl);
  }

  private renderRows(): void {
    this.rows = this.buildRows();
    this.rowEls = this.rows.map((row, i) => this.renderRow(row, i));
    this.listEl.replaceChildren(...this.rowEls);
    applyI18n(this.listEl);
    if (this.rows[this.index]?.kind === 'header' || this.index >= this.rows.length) this.index = 0;
    this.setIndex(this.index, false);
  }

  private renderRow(row: Row, i: number): HTMLElement {
    if (row.kind === 'header') return h('div', { class: 'row-header', i18n: row.label });

    const el = h('div', { class: `row row--${row.kind}` });
    onHover(el, () => {
      if (this.dragging || i === this.index || this.rows[i]?.kind === 'header') return;
      audio.hover();
      this.setIndex(i, false, false);
    });

    if (row.kind === 'button') {
      const b = h('button', { class: 'row-button', type: 'button', i18n: row.label });
      b.addEventListener('click', () => row.run());
      el.append(b);
      return el;
    }

    if (row.kind === 'key') {
      const label = h('div', { class: 'row-label', i18n: `key.${row.action}` });
      const val = h('button', { class: 'keycap', type: 'button' });
      val.addEventListener('click', () => this.listen(row.action));
      el.append(label, h('div', { class: 'row-control' }, [val]));
      this.fillValue(row, el);
      return el;
    }

    const label = h('div', { class: 'row-label' }, [
      h('span', { i18n: row.label }),
      row.desc ? h('small', { class: 'row-desc', i18n: row.desc }) : null,
    ]);

    if (row.kind === 'option') {
      const prev = h('button', { class: 'arrow', type: 'button', text: '‹', 'aria-label': 'previous' });
      const next = h('button', { class: 'arrow', type: 'button', text: '›', 'aria-label': 'next' });
      prev.addEventListener('click', () => this.adjust(row, -1));
      next.addEventListener('click', () => this.adjust(row, 1));
      el.append(label, h('div', { class: 'row-control' }, [prev, h('span', { class: 'row-value' }), next]));
    } else {
      const range = h('input', {
        type: 'range',
        min: row.min,
        max: row.max,
        step: row.step,
        class: 'slider',
      }) as HTMLInputElement;
      let last = Number(range.value);
      range.addEventListener('pointerdown', () => {
        this.dragging = range;
        last = row.get(settings.get());
        window.addEventListener('pointerup', () => (this.dragging = null), { once: true });
      });
      range.addEventListener('input', () => {
        const v = Number(range.value);
        row.set(v);
        if (v !== last) this.sliderTick();
        last = v;
      });
      // release: make sure the final value is the one stored
      range.addEventListener('change', () => {
        this.dragging = null;
        row.set(Number(range.value));
        this.refreshValues();
      });
      el.append(
        label,
        h('div', { class: 'row-control' }, [range, h('span', { class: 'row-value row-value--num' })]),
      );
      if (row.extra) el.append(row.extra());
    }
    this.fillValue(row, el);
    return el;
  }

  private fillValue(row: Row, el: HTMLElement): void {
    const s = settings.get();
    if (row.kind === 'option') {
      const cur = row.get(s);
      const found = row.values.find((v) => v.v === cur) ?? row.values[0];
      el.querySelector('.row-value')!.textContent = found.label();
    } else if (row.kind === 'slider') {
      const v = row.get(s);
      const range = el.querySelector<HTMLInputElement>('.slider')!;
      if (document.activeElement !== range) range.value = String(v);
      const pct = ((v - row.min) / (row.max - row.min)) * 100;
      range.style.setProperty('--fill', `${pct}%`);
      el.querySelector('.row-value')!.textContent = row.format(v);
      const calib = el.querySelector<HTMLElement>('.calib');
      if (calib) calib.style.filter = `brightness(${(v ** 2.5).toFixed(3)})`;
    } else if (row.kind === 'key') {
      const cap = el.querySelector('.keycap')!;
      const listening = this.listening === row.action;
      cap.textContent = listening ? t('settings.key.listening') : keyLabel(s.controls.keys[row.action]);
      cap.classList.toggle('is-listening', listening);
    }
  }

  private refreshValues(): void {
    this.rows.forEach((row, i) => this.fillValue(row, this.rowEls[i]));
  }

  // -------------------------------------------------------------- behaviour

  private setIndex(i: number, sound: boolean, reveal = true): void {
    if (this.rows[i]?.kind === 'header') return;
    if (sound && i !== this.index) audio.move();
    this.index = i;
    this.rowEls.forEach((el, k) => el.classList.toggle('is-focused', k === i));
    if (reveal) this.revealRow(this.rowEls[i]);
  }

  /**
   * Scroll only the panel's own list. (scrollIntoView would also scroll every
   * ancestor — including the page around an embedded game — and shake the screen.)
   */
  private revealRow(el: HTMLElement | undefined): void {
    if (!el) return;
    const box = this.body;
    const top = el.offsetTop - box.offsetTop;
    const bottom = top + el.offsetHeight;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight;
  }

  private step(dir: 1 | -1): void {
    let i = this.index;
    for (let k = 0; k < this.rows.length; k++) {
      i = (i + dir + this.rows.length) % this.rows.length;
      if (this.rows[i].kind !== 'header') break;
    }
    this.setIndex(i, true);
  }

  private switchTab(tab: Tab): void {
    if (tab === this.tab) return;
    audio.move();
    this.tab = tab;
    this.index = 0;
    this.listening = null;
    this.renderTabs();
    this.body.scrollTop = 0;
    this.renderRows();
  }

  private adjust(row: Row, dir: 1 | -1): void {
    const s = settings.get();
    if (row.kind === 'option') {
      const i = row.values.findIndex((v) => v.v === row.get(s));
      const n = row.values.length;
      const next = row.values[(i + dir + n) % n];
      row.set(next.v);
      audio.move();
      if (row.label === 'settings.language') this.renderTabs();
    } else if (row.kind === 'slider') {
      const v = Math.min(row.max, Math.max(row.min, +(row.get(s) + dir * row.step).toFixed(3)));
      if (v !== row.get(s)) {
        row.set(v);
        this.sliderTick();
      }
    }
    this.refreshValues();
  }

  /** Slider feedback: the usual tick, at most once per SLIDER_TICK_MS while a value keeps changing. */
  private sliderTick(): void {
    const now = performance.now();
    if (now - this.sliderTickAt < SLIDER_TICK_MS) return;
    this.sliderTickAt = now;
    audio.move();
  }

  private listen(action: GameAction): void {
    this.listening = action;
    audio.select();
    this.refreshValues();
  }

  private bind(code: string): void {
    const action = this.listening!;
    this.listening = null;
    if (RESERVED_KEYS.has(code)) {
      audio.denied();
      this.refreshValues();
      return;
    }
    let swapped = false;
    settings.update((s) => {
      const prev = s.controls.keys[action];
      const other = GAME_ACTIONS.find((a) => a !== action && s.controls.keys[a] === code);
      if (other) {
        s.controls.keys[other] = prev;
        swapped = true;
      }
      s.controls.keys[action] = code;
    });
    audio.select();
    if (swapped) toast(this.root, t('settings.key.conflict'));
    this.refreshValues();
  }

  private async resetAll(): Promise<void> {
    const ok = await confirmDialog(this.parent, 'confirm.resetSettings.title', 'confirm.resetSettings.body');
    if (!ok) return;
    const wasFull = settings.get().graphics.displayMode;
    settings.reset();
    if (wasFull === 'fullscreen') void setDisplayMode('windowed');
    this.renderTabs();
    this.renderRows();
  }

  onKey(e: KeyboardEvent): boolean {
    if (this.listening) {
      if (e.code === 'Escape') {
        this.listening = null;
        audio.back();
        this.refreshValues();
      } else {
        this.bind(e.code);
      }
      return true;
    }
    const row = this.rows[this.index];
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        this.step(-1);
        return true;
      case 'ArrowDown':
      case 'KeyS':
        this.step(1);
        return true;
      case 'ArrowLeft':
      case 'KeyA':
        this.adjust(row, -1);
        return true;
      case 'ArrowRight':
      case 'KeyD':
        this.adjust(row, 1);
        return true;
      case 'KeyQ':
      case 'PageUp':
        this.switchTab(TABS[(TABS.indexOf(this.tab) + TABS.length - 1) % TABS.length]);
        return true;
      case 'KeyE':
      case 'PageDown':
      case 'Tab':
        this.switchTab(TABS[(TABS.indexOf(this.tab) + (e.shiftKey && e.code === 'Tab' ? TABS.length - 1 : 1)) % TABS.length]);
        return true;
      case 'Enter':
      case 'NumpadEnter':
      case 'Space':
        if (row.kind === 'key') this.listen(row.action);
        else if (row.kind === 'button') {
          audio.select();
          row.run();
        } else if (row.kind === 'option') this.adjust(row, 1);
        return true;
      case 'Escape':
      case 'Backspace':
        this.close();
        return true;
    }
    return false;
  }
}
