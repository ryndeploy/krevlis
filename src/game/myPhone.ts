import { h } from '../core/stage';
import { t } from '../i18n';
import { audio } from '../systems/audio';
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
 * The call notification over the game: while Aaron's phone rings, a card says who is calling; the call is
 * answered or declined on the phone itself (E takes the phone out, see onOpen), or declined straight away
 * with Q. On the line it shows the timer while the lines play, so he can keep looking around.
 * It only draws and takes keys; the chapter decides who calls, plays the lines and records the call.
 */
export class CallCard {
  private root: HTMLElement | null = null;
  private timerEl: HTMLElement | null = null;
  private started = 0;
  private tick = 0;
  private resolveRing: ((r: RingResult) => void) | null = null;
  private ringTimeout = 0;
  /** When the ring runs out (performance.now ms), so a pause can hold the rest of it. */
  private ringEndsAt = 0;
  /** performance.now when the game paused; 0 while running. */
  private pausedAt = 0;
  /** E while ringing: take the phone out (the chapter opens it on the incoming-call screen). */
  onOpen: (() => void) | null = null;
  /** Called when the player ends the call while on the line. */
  onEnd: () => void = () => {};
  /** False while the talk on the line is still running: it cannot be hung up on (2026-12-26, user request). */
  canEnd = true;
  state: 'idle' | 'ringing' | 'line' = 'idle';
  /** Who is calling or on the line. */
  caller: Caller | null = null;

  constructor(private stage: HTMLElement) {}

  ring(c: Caller): Promise<RingResult> {
    this.clear();
    this.state = 'ringing';
    this.caller = c;
    // no card over the game while it rings (2026-12-14, user request): the phone itself comes up on its
    // incoming-call screen (the chapter brings it up, closing whatever was open). Only the ring is kept here.
    return new Promise((res) => {
      this.resolveRing = res;
      this.armRing(RING_SECONDS * 1000);
    });
  }

  /** The old ringing card (who is calling, decline / take the phone out). Not shown any more; kept for reference. */
  ringCard(c: Caller): void {
    const answer = h('button', { class: 'call-btn call-btn--yes', type: 'button', text: t('call.open') });
    const decline = h('button', { class: 'call-btn call-btn--no', type: 'button', text: t('call.decline') });
    answer.addEventListener('click', () => (this.onOpen ? this.onOpen() : this.finishRing('answered')));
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
  }

  /** The phone was taken out while ringing: give the player the full ring to choose on it. */
  extendRing(): void {
    if (this.state !== 'ringing') return;
    this.armRing(RING_SECONDS * 1000);
  }

  private armRing(ms: number): void {
    clearTimeout(this.ringTimeout);
    this.ringEndsAt = performance.now() + ms;
    this.ringTimeout = this.pausedAt ? 0 : window.setTimeout(() => this.finishRing('missed'), ms);
  }

  /** The game paused: the ring stops counting down and the call timer stands still. */
  pause(): void {
    if (this.pausedAt) return;
    this.pausedAt = performance.now();
    clearTimeout(this.ringTimeout);
    this.ringTimeout = 0;
  }

  /** The game runs again: the ring and the call timer carry on from where they stood. */
  resume(): void {
    if (!this.pausedAt) return;
    const gap = performance.now() - this.pausedAt;
    this.pausedAt = 0;
    this.started += gap;
    if (this.state === 'ringing') this.armRing(Math.max(500, this.ringEndsAt + gap - performance.now()));
  }

  /** Answered on the phone. */
  answer(): void {
    this.finishRing('answered');
  }

  /** Declined on the phone. */
  decline(): void {
    this.finishRing('declined');
  }

  private finishRing(r: RingResult): void {
    if (this.state !== 'ringing' || !this.resolveRing) return;
    clearTimeout(this.ringTimeout);
    const res = this.resolveRing;
    this.resolveRing = null;
    if (r === 'answered') audio.phoneUi('open');
    else audio.phoneUi('close');
    if (r !== 'answered') this.clear();
    res(r);
  }

  /** Shows the in-call card (after an answered ring, or for an outgoing call). */
  connect(c: Caller, outgoing = false): void {
    this.clear();
    this.state = 'line';
    this.caller = c;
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
      if (!this.timerEl || this.pausedAt) return;
      const s = Math.floor((performance.now() - this.started) / 1000);
      this.timerEl.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }, 250);
  }

  /** Seconds since connect(). */
  get seconds(): number {
    return this.state === 'line' ? Math.round(((this.pausedAt || performance.now()) - this.started) / 1000) : 0;
  }

  /** The player hung up (the end button on the phone's call screen). */
  end(): void {
    this.endByPlayer();
  }

  private endByPlayer(): void {
    if (this.state !== 'line' || !this.canEnd) return;
    audio.phoneUi('close');
    this.onEnd();
  }

  hangup(): void {
    this.clear();
  }

  /** Keys for the card. Returns true when the key was used. */
  onKey(e: KeyboardEvent, interactKey: string): boolean {
    if (this.state === 'ringing') {
      if (e.code === interactKey || e.code === 'KeyE') {
        if (this.onOpen) this.onOpen();
        else this.finishRing('answered');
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
    this.caller = null;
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
