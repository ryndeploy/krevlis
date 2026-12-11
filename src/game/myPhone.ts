import { h, onHover } from '../core/stage';
import { t } from '../i18n';
import { audio } from '../systems/audio';
import type { CallEntry } from '../systems/save';
import { Panel } from '../ui/panel';
import { tr, type Tx } from './text';

/** Who is calling, as the call card shows it. */
export interface Caller {
  id: string;
  name: Tx;
  sub: Tx;
  number: string;
}

export type RingResult = 'answered' | 'missed' | 'declined';

/** Seconds the phone rings before the call counts as missed. */
const RING_SECONDS = 14;

/**
 * Aaron's phone on screen: the incoming-call card (answer / decline) and the in-call card (timer, end).
 * It only draws and takes keys; the chapter decides who calls, plays the lines and records the call.
 * Keys while ringing: E answer, Q (or Backspace) decline. On the line: Q (or Backspace) ends the call.
 * The buttons can be clicked too whenever the mouse is free.
 */
export class CallCard {
  private root: HTMLElement | null = null;
  private timerEl: HTMLElement | null = null;
  private started = 0;
  private tick = 0;
  private resolveRing: ((r: RingResult) => void) | null = null;
  private ringTimeout = 0;
  /** Called when the player ends the call while on the line. */
  onEnd: () => void = () => {};
  state: 'idle' | 'ringing' | 'line' = 'idle';

  constructor(private stage: HTMLElement) {}

  ring(c: Caller): Promise<RingResult> {
    this.clear();
    this.state = 'ringing';
    const answer = h('button', { class: 'call-btn call-btn--yes', type: 'button', text: t('call.answer') });
    const decline = h('button', { class: 'call-btn call-btn--no', type: 'button', text: t('call.decline') });
    answer.addEventListener('click', () => this.finishRing('answered'));
    decline.addEventListener('click', () => this.finishRing('declined'));
    this.root = h('div', { class: 'call-card is-ringing', role: 'alertdialog' }, [
      h('div', { class: 'call-label', text: t('call.incoming') }),
      h('div', { class: 'call-name', text: tr(c.name) }),
      h('div', { class: 'call-sub', text: `${tr(c.sub)}  ·  ${c.number}` }),
      h('div', { class: 'call-btns' }, [decline, answer]),
      h('div', { class: 'call-keys', text: t('call.keysRing') }),
    ]);
    this.stage.append(this.root);
    requestAnimationFrame(() => this.root?.classList.add('is-on'));
    return new Promise((res) => {
      this.resolveRing = res;
      this.ringTimeout = window.setTimeout(() => this.finishRing('missed'), RING_SECONDS * 1000);
    });
  }

  private finishRing(r: RingResult): void {
    if (this.state !== 'ringing' || !this.resolveRing) return;
    clearTimeout(this.ringTimeout);
    const res = this.resolveRing;
    this.resolveRing = null;
    if (r === 'answered') audio.select();
    else audio.back();
    if (r !== 'answered') this.clear();
    res(r);
  }

  /** Shows the in-call card (after an answered ring, or for an outgoing call). */
  connect(c: Caller, outgoing = false): void {
    this.clear();
    this.state = 'line';
    const end = h('button', { class: 'call-btn call-btn--no', type: 'button', text: t('call.end') });
    end.addEventListener('click', () => this.endByPlayer());
    this.timerEl = h('span', { class: 'call-timer', text: '00:00' });
    this.root = h('div', { class: 'call-card is-line' }, [
      h('div', { class: 'call-label' }, [h('span', { text: outgoing ? t('call.s.outgoing') : t('call.onLine') }), this.timerEl]),
      h('div', { class: 'call-name', text: tr(c.name) }),
      h('div', { class: 'call-sub', text: `${tr(c.sub)}  ·  ${c.number}` }),
      h('div', { class: 'call-btns' }, [end]),
      h('div', { class: 'call-keys', text: t('call.keysLine') }),
    ]);
    this.stage.append(this.root);
    requestAnimationFrame(() => this.root?.classList.add('is-on'));
    this.started = performance.now();
    this.tick = window.setInterval(() => {
      if (!this.timerEl) return;
      const s = Math.floor((performance.now() - this.started) / 1000);
      this.timerEl.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }, 250);
  }

  /** Seconds since connect(). */
  get seconds(): number {
    return this.state === 'line' ? Math.round((performance.now() - this.started) / 1000) : 0;
  }

  private endByPlayer(): void {
    if (this.state !== 'line') return;
    audio.back();
    this.onEnd();
  }

  hangup(): void {
    this.clear();
  }

  /** Keys for the card. Returns true when the key was used. */
  onKey(e: KeyboardEvent, interactKey: string): boolean {
    if (this.state === 'ringing') {
      if (e.code === interactKey || e.code === 'KeyE') {
        this.finishRing('answered');
        return true;
      }
      if (e.code === 'KeyQ' || e.code === 'Backspace') {
        this.finishRing('declined');
        return true;
      }
    } else if (this.state === 'line' && (e.code === 'KeyQ' || e.code === 'Backspace')) {
      this.endByPlayer();
      return true;
    }
    return false;
  }

  private clear(): void {
    clearTimeout(this.ringTimeout);
    clearInterval(this.tick);
    this.timerEl = null;
    this.state = 'idle';
    const r = this.root;
    this.root = null;
    if (r) {
      r.classList.remove('is-on');
      setTimeout(() => r.remove(), 220);
    }
  }

  dispose(): void {
    if (this.resolveRing) this.finishRing('missed');
    this.clear();
  }
}

/** What the call-history screen reads from the chapter. */
export interface CallLogSource {
  calls(): CallEntry[];
  caller(id: string): Caller | undefined;
  /** Whether this caller can be called back now (the story still waits on that call). */
  canCallBack(id: string): boolean;
  callBack(id: string): void;
}

/** Aaron's phone opened from the inventory: the call history, with "call back" where it matters. */
export class CallLogPanel extends Panel {
  private rows: HTMLElement[] = [];
  private index = 0;
  private actions: (() => void)[] = [];

  constructor(
    parent: HTMLElement,
    private src: CallLogSource,
  ) {
    super(parent, 'call.title', 'call.sub', 'PHONE', ['hint.nav', 'hint.select', 'hint.back']);
    this.root.classList.add('panel--call');
    this.render();
  }

  private render(): void {
    const calls = [...this.src.calls()].reverse();
    this.rows = [];
    this.actions = [];
    if (!calls.length) {
      this.body.replaceChildren(h('p', { class: 'panel-note', text: t('call.none') }));
      return;
    }
    const offered = new Set<string>();
    const list = h('div', { class: 'call-log' });
    calls.forEach((c) => {
      const who = this.src.caller(c.who);
      const back = !offered.has(c.who) && this.src.canCallBack(c.who);
      if (back) offered.add(c.who);
      const btn = back ? h('button', { class: 'call-back', type: 'button', text: t('call.back') }) : null;
      const row = h('div', { class: `call-row call-row--${c.status}`, role: 'button' }, [
        h('span', { class: 'call-row-time', text: c.at }),
        h('span', { class: 'call-row-name', text: who ? tr(who.name) : c.who }),
        h('span', { class: 'call-row-status', text: t(`call.s.${c.status}` as 'call.s.missed') + (c.dur ? `  ${fmt(c.dur)}` : '') }),
        btn,
      ]);
      const i = this.rows.length;
      const act = back ? () => this.doCallBack(c.who) : () => {};
      btn?.addEventListener('click', (e) => {
        e.stopPropagation();
        act();
      });
      row.addEventListener('click', () => this.focus(i));
      onHover(row, () => this.focus(i));
      this.rows.push(row);
      this.actions.push(act);
      list.append(row);
    });
    this.body.replaceChildren(list);
    this.focus(Math.min(this.index, this.rows.length - 1));
  }

  private doCallBack(who: string): void {
    audio.select();
    // set what follows first: closing runs the chapter's after-panel step
    this.src.callBack(who);
    this.close(false);
  }

  private focus(i: number): void {
    if (i < 0) return;
    if (i !== this.index) audio.hover();
    this.index = i;
    this.rows.forEach((r, k) => r.classList.toggle('is-focused', k === i));
  }

  onKey(e: KeyboardEvent): boolean {
    const n = this.rows.length;
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        if (n) this.focus((this.index - 1 + n) % n);
        return true;
      case 'ArrowDown':
      case 'KeyS':
        if (n) this.focus((this.index + 1) % n);
        return true;
      case 'Enter':
      case 'NumpadEnter':
      case 'Space':
        this.actions[this.index]?.();
        return true;
      case 'Escape':
      case 'Backspace':
        this.close();
        return true;
    }
    return true;
  }
}

function fmt(s: number): string {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
