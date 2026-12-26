import { h, input, type Layer } from '../core/stage';
import { audio } from '../systems/audio';
import { tr, type Tx } from './text';

/**
 * The scene log at the guard booth (2026-12-16, user request): the paper comes up on screen, the earlier entries
 * already on it, Aaron's row fills in cell by cell in his hand, and he signs by drawing: hold the mouse (or a
 * finger on a touch screen) and drag in the signature box. [Clear] starts over; [Signed] is only on once the ink
 * is long enough to be a signature. ESC puts the log back unsigned.
 *
 * Opened on a signed log it is view-only: his row with the signature he drew, and [Close].
 *
 * Resolves with the signature as a small PNG data URL (a few KB, ink on transparent), or null (ESC / view-only).
 */

export interface LogRow {
  time: string;
  name: Tx;
  unit: Tx;
  purpose: Tx;
  /** A signature: a PNG data URL drawn by the player, or a name written in hand. */
  sign?: { img: string } | { hand: string };
  /** Whose handwriting fills the row (2026-12-16: every signer writes differently). Aaron's is the default, pen. */
  pen?: 'pen' | 'brush' | 'gaegu' | 'gamja';
}

export interface SignLogOptions {
  /** Rows already on the page, top to bottom. */
  rows: LogRow[];
  /** Aaron's row: written in as the page comes up (its `sign` is what he draws, or, view-only, what he drew). */
  mine: LogRow;
  /** True: nothing to sign (the log looked at again after signing). */
  readOnly?: boolean;
  /** Another paper on the same sheet (CHAPTER 02 ACT 02's custody form): its title, subtitle and column heads. */
  title?: Tx;
  sub?: Tx;
  cols?: Tx[];
}

const T = {
  title: { ko: '현장 출입 기록부', en: 'Scene log' },
  sub: { ko: '사건 0214-K · 서관 공동주택 307호 · 감식반 도착 전까지 3층 출입 통제', en: 'Case 0214-K · West Tenements 307 · 3rd floor closed until CSU' },
  cols: [
    { ko: '시각', en: 'Time' },
    { ko: '이름', en: 'Name' },
    { ko: '소속', en: 'Unit' },
    { ko: '용건', en: 'Purpose' },
    { ko: '서명', en: 'Signature' },
  ],
  here: { ko: '빈칸에 서명 (누른 채 끌기)', en: 'Sign in the blank box (hold and drag)' },
  clear: { ko: '지우기', en: 'Clear' },
  done: { ko: '서명 완료', en: 'Signed' },
  close: { ko: '닫기', en: 'Close' },
  short: { ko: '서명이 너무 짧습니다. 조금 더 길게 이어서 그려 주십시오.', en: 'Too short for a signature. Keep drawing a little longer.' },
  none: { ko: '빈칸에 먼저 서명해 주십시오.', en: 'Sign in the blank box first.' },
  hintSign: { ko: 'ESC 서명하지 않고 닫기', en: 'ESC put it back unsigned' },
  hintView: { ko: 'ESC · ENTER 닫기', en: 'ESC · ENTER close' },
} satisfies Record<string, Tx | Tx[]>;

/** The scene log's own headings, for a picture of it. */
export const LOG_TEXT = { title: T.title, sub: T.sub, cols: T.cols };

/** Ink length (CSS px) below which it is not taken as signed: a dot or a tick is not a signature. The page says so. */
const MIN_INK = 220;
/** The saved picture is scaled down to fit this (keeps it a few KB). */
const OUT_W = 240;
const OUT_H = 80;
const INK = '#1c2747';

/**
 * A line of handwriting as one span per letter, each a little off the line: a slight tilt, a lift or a drop, the
 * ink a touch lighter or heavier. Seeded by the text, so the same words always look the same. `hidden`: not on the
 * paper yet (writeIn draws them in).
 */
function handLetters(text: string, hidden: boolean): (HTMLElement | string)[] {
  let s = 0;
  for (const ch of text) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const letter = (ch: string) => {
    const el = h('span', { class: `sgn-ch${hidden ? ' is-hidden' : ''}`, text: ch });
    el.style.setProperty('--rot', `${((rnd() - 0.5) * 7).toFixed(1)}deg`);
    el.style.setProperty('--dy', `${((rnd() - 0.5) * 2.6).toFixed(1)}px`);
    el.style.setProperty('--ink', (0.78 + rnd() * 0.22).toFixed(2));
    return el;
  };
  // a word stays whole on its line; the space between words is a plain one, where the line may break
  const out: (HTMLElement | string)[] = [];
  text.split(' ').forEach((w, i) => {
    if (i) out.push(' ');
    if (w) out.push(h('span', { class: 'sgn-word' }, [...w].map(letter)));
  });
  return out;
}

export class SignLog implements Layer {
  private root: HTMLElement;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private doneBtn: HTMLButtonElement | null = null;
  private note: HTMLElement;
  /** Under the sheet, in clear type: why it cannot be filed yet (2026-12-26). */
  private tip = h('div', { class: 'sgn-here sgn-tip', role: 'status', 'aria-live': 'polite' });
  private table!: HTMLElement;
  private strokes: { x: number; y: number }[][] = [];
  private ink = 0;
  private drawing: number | null = null;
  private finished = false;
  private timers: number[] = [];
  private resolve!: (r: string | null) => void;

  constructor(
    private parent: HTMLElement,
    private o: SignLogOptions,
  ) {
    const head = h('div', { class: 'sgn-row sgn-row--head' }, (o.cols ?? T.cols).map((c) => h('span', { text: tr(c) })));
    const rows = o.rows.map((r) => this.row(r, false));
    const mine = this.row(o.mine, true);
    this.note = h('div', { class: 'sgn-note' });
    const btns: HTMLElement[] = [];
    if (!o.readOnly) {
      const clear = h('button', { class: 'sgn-btn', type: 'button', text: tr(T.clear) });
      clear.addEventListener('click', () => this.clear());
      this.doneBtn = h('button', { class: 'sgn-btn sgn-btn--main', type: 'button', text: tr(T.done) }) as HTMLButtonElement;
      // greyed but still pressed: a press on it says what is missing
      this.doneBtn.setAttribute('aria-disabled', 'true');
      this.doneBtn.addEventListener('click', () => this.complete());
      btns.push(clear, this.doneBtn);
    } else {
      const close = h('button', { class: 'sgn-btn sgn-btn--main', type: 'button', text: tr(T.close) });
      close.addEventListener('click', () => this.finish(null));
      btns.push(close);
    }
    this.root = h('div', { class: 'sgn', role: 'dialog', 'aria-label': tr(o.title ?? T.title) }, [
      h('div', { class: 'sgn-paper' }, [
        h('div', { class: 'sgn-title', text: tr(o.title ?? T.title) }),
        h('div', { class: 'sgn-sub', text: tr(o.sub ?? T.sub) }),
        (this.table = h('div', { class: 'sgn-table' }, [head, ...rows, mine])),
        this.note,
      ]),
      // how to sign, under the sheet in clear type (in the cell it was too faint to read; 2026-12-16, user request)
      ...(o.readOnly ? [] : [h('div', { class: 'sgn-here', text: tr(T.here) }), this.tip]),
      h('div', { class: 'sgn-foot' }, [h('span', { class: 'sgn-hint', text: tr(o.readOnly ? T.hintView : T.hintSign) }), h('div', { class: 'sgn-btns' }, btns)]),
    ]);
    // presses here are writing, not a look-around drag or a click that takes the mouse back into the game
    for (const ev of ['mousedown', 'pointerdown', 'touchstart'] as const) this.root.addEventListener(ev, (e) => e.stopPropagation());
  }

  /** One row of the log. Aaron's row (mine) writes itself in, cell by cell, unless the log is only looked at. */
  private row(r: LogRow, mine: boolean): HTMLElement {
    const cells = [r.time, tr(r.name), tr(r.unit), tr(r.purpose)].map((s) => {
      // every letter its own, a little off the line (2026-12-21: the row read as typed); Aaron's own row starts hidden
      // and is written in by writeIn. The letters sit in one line box inside the cell, grouped by word, so a long
      // purpose still goes onto a second line (as loose flex items they ran off the cell and were cut)
      // a long entry is written smaller, as a hand squeezes it into the box, so it stays in two lines
      return h('span', { class: `sgn-hand${s.length > 8 ? ' sgn-hand--long' : ''}`, 'data-text': s }, [h('span', { class: 'sgn-line' }, handLetters(s, mine && !this.o.readOnly))]);
    });
    let signCell: HTMLElement;
    if (mine && !this.o.readOnly) {
      this.canvas = h('canvas', { class: 'sgn-pad' }) as HTMLCanvasElement;
      signCell = h('span', { class: 'sgn-sign sgn-sign--pad' }, [this.canvas]);
    } else if (r.sign && 'img' in r.sign) {
      signCell = h('span', { class: 'sgn-sign' }, [h('img', { src: r.sign.img, alt: '' })]);
    } else signCell = h('span', { class: 'sgn-sign sgn-hand sgn-hand--sig', text: r.sign && 'hand' in r.sign ? r.sign.hand : '' });
    return h('div', { class: `sgn-row sgn-row--${r.pen ?? 'pen'}${mine ? ' sgn-row--mine' : ''}` }, [...cells, signCell]);
  }

  /** The rest of the sheet is the same ruled grid, empty, down to the bottom margin (a real log is a full page). */
  private fillBlank(): void {
    const paper = this.table.parentElement as HTMLElement;
    const bottom = paper.clientHeight - parseFloat(getComputedStyle(paper).paddingBottom) - this.note.offsetHeight - 8;
    const blank = () => h('div', { class: 'sgn-row sgn-row--blank' }, [0, 1, 2, 3, 4].map(() => h('span')));
    for (let i = 0; i < 40; i++) {
      const last = this.table.lastElementChild as HTMLElement;
      if (last.offsetTop + last.offsetHeight * 2 > bottom) break;
      this.table.append(blank());
    }
  }

  run(): Promise<string | null> {
    this.parent.append(this.root);
    this.fillBlank();
    input.push(this);
    requestAnimationFrame(() => this.root.classList.add('is-on'));
    if (!this.o.readOnly) {
      this.setupPad();
      this.writeIn();
    }
    return new Promise((r) => (this.resolve = r));
  }

  /**
   * Aaron's row, a cell at a time, a letter at a time (the pen goes on to the next cell when one is done). Each letter
   * is drawn, not stamped (2026-12-21, user request: "쓰는 모션"): the ink runs across it left to right while the
   * letter's time lasts, so the pen is seen moving along the line.
   */
  private writeIn(): void {
    const cells = [...this.root.querySelectorAll<HTMLElement>('.sgn-row--mine .sgn-hand')];
    // a letter every 170 ms, a pause between cells (2026-12-16: was 55 ms, too fast)
    const PER = 170;
    let at = 600;
    for (const c of cells) {
      const letters = [...c.querySelectorAll<HTMLElement>('.sgn-ch')];
      letters.forEach((l, i) => {
        // a space or a dot goes quicker than a full letter
        const dur = /\s|[.,:·\-]/.test(l.textContent ?? '') ? PER * 0.4 : PER * 0.9;
        l.style.animationDuration = `${dur}ms`;
        this.timers.push(window.setTimeout(() => l.classList.add('is-writing'), at + i * PER));
      });
      // the pen on the paper while the cell is written (recorded, 2026-12-22)
      const len = (letters.length * PER) / 1000;
      this.timers.push(window.setTimeout(() => audio.pen(len), at));
      at += letters.length * PER + 650;
    }
  }

  private setupPad(): void {
    const cv = this.canvas!;
    const fit = () => {
      // drawing is in the canvas's own CSS pixels (the stage may be scaled to the window on top of that)
      const dpr = Math.min(2, window.devicePixelRatio || 1) * Math.max(1, cv.getBoundingClientRect().width / Math.max(1, cv.clientWidth));
      cv.width = Math.max(1, Math.round(cv.clientWidth * dpr));
      cv.height = Math.max(1, Math.round(cv.clientHeight * dpr));
      this.ctx = cv.getContext('2d');
      this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.redraw();
    };
    requestAnimationFrame(fit);
    const at = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      // the stage is scaled to the window: map the pointer back to the canvas's own CSS pixels
      return { x: ((e.clientX - r.left) / r.width) * cv.clientWidth, y: ((e.clientY - r.top) / r.height) * cv.clientHeight };
    };
    cv.addEventListener('pointerdown', (e) => {
      if (this.finished || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      cv.setPointerCapture(e.pointerId);
      this.drawing = e.pointerId;
      this.strokes.push([at(e)]);
      this.root.classList.add('is-inked');
      this.redraw();
    });
    cv.addEventListener('pointermove', (e) => {
      if (this.drawing !== e.pointerId) return;
      const s = this.strokes[this.strokes.length - 1];
      const p = at(e);
      const q = s[s.length - 1];
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < 0.8) return;
      s.push(p);
      this.ink += d;
      this.drawSegment(q, p);
      this.refresh();
    });
    const up = (e: PointerEvent) => {
      if (this.drawing !== e.pointerId) return;
      this.drawing = null;
      this.refresh();
      if (this.ink < MIN_INK) this.say(T.short);
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.style.touchAction = 'none';
  }

  private drawSegment(a: { x: number; y: number }, b: { x: number; y: number }): void {
    const c = this.ctx;
    if (!c) return;
    c.strokeStyle = INK;
    c.lineWidth = 2.1;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  }

  private redraw(): void {
    const c = this.ctx;
    const cv = this.canvas;
    if (!c || !cv) return;
    c.clearRect(0, 0, cv.width, cv.height);
    for (const s of this.strokes) {
      if (s.length === 1) {
        c.fillStyle = INK;
        c.beginPath();
        c.arc(s[0].x, s[0].y, 1.1, 0, Math.PI * 2);
        c.fill();
      }
      for (let i = 1; i < s.length; i++) this.drawSegment(s[i - 1], s[i]);
    }
  }

  private refresh(): void {
    const ok = this.ink >= MIN_INK;
    this.doneBtn?.setAttribute('aria-disabled', String(!ok));
    if (ok) this.say(null);
  }

  /** The line under the sheet: it takes the place of how to sign. */
  private say(s: Tx | null): void {
    this.tip.textContent = s ? tr(s) : '';
    this.root.classList.toggle('is-told', !!s);
  }

  private clear(): void {
    audio.back();
    this.strokes = [];
    this.ink = 0;
    this.root.classList.remove('is-inked');
    this.say(null);
    this.redraw();
    this.refresh();
  }

  private complete(): void {
    if (this.finished) return;
    if (this.ink < MIN_INK) {
      audio.locked();
      this.say(this.ink > 0 ? T.short : T.none);
      return;
    }
    audio.select();
    this.finish(this.picture());
  }

  /** The ink, cropped to what was drawn and scaled into OUT_W x OUT_H, as a PNG data URL. */
  private picture(): string {
    const pts = this.strokes.flat();
    const pad = 4;
    const minX = Math.min(...pts.map((p) => p.x)) - pad;
    const minY = Math.min(...pts.map((p) => p.y)) - pad;
    const w = Math.max(...pts.map((p) => p.x)) + pad - minX;
    const hgt = Math.max(...pts.map((p) => p.y)) + pad - minY;
    const k = Math.min(1, OUT_W / w, OUT_H / hgt);
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(w * k));
    out.height = Math.max(1, Math.round(hgt * k));
    const c = out.getContext('2d')!;
    c.strokeStyle = INK;
    c.fillStyle = INK;
    c.lineWidth = Math.max(1.2, 2.1 * k);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const s of this.strokes) {
      c.beginPath();
      s.forEach((p, i) => (i ? c.lineTo((p.x - minX) * k, (p.y - minY) * k) : c.moveTo((p.x - minX) * k, (p.y - minY) * k)));
      if (s.length === 1) c.arc((s[0].x - minX) * k, (s[0].y - minY) * k, 1, 0, Math.PI * 2);
      c.stroke();
    }
    return out.toDataURL('image/png');
  }

  private finish(r: string | null): void {
    if (this.finished) return;
    this.finished = true;
    this.timers.forEach((t) => clearTimeout(t));
    input.remove(this);
    this.root.classList.remove('is-on');
    setTimeout(() => this.root.remove(), 260);
    this.resolve(r);
  }

  /** Taken away (the chapter closing): resolves with null. */
  cancel(): void {
    this.finish(null);
  }

  onKey(e: KeyboardEvent): boolean {
    if (e.repeat) return true;
    if (e.code === 'Escape') {
      audio.back();
      this.finish(null);
      return true;
    }
    const enter = e.code === 'Enter' || e.code === 'NumpadEnter';
    if (this.o.readOnly) {
      if (enter || e.code === 'KeyE') this.finish(null);
    } else if (enter) this.complete();
    else if (e.code === 'Backspace' || e.code === 'Delete') this.clear();
    return true;
  }
}
