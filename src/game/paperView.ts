import { h, input, type Layer } from '../core/stage';
import { audio } from '../systems/audio';
import { tr, type Tx } from './text';

/**
 * A paper in the world, brought up on screen to read (design v2.6: "살펴보기로 읽을 수 있게"). Read only: nothing to
 * write or take. Two kinds:
 * - 'table': a ruled page with five columns (the parcel ledger), in the scene log's look (game/signLog.ts, .sgn).
 * - 'note': a single handwritten sheet (the notices taped on the lifts).
 *
 * ESC, ENTER or E puts it back. Resolves when it is closed.
 */

export interface PaperRow {
  cells: string[];
  pen?: 'pen' | 'brush' | 'gaegu' | 'gamja';
  /** A signature scribble drawn after the cells (its seed shapes it), for a signed column with no name in it. */
  scribble?: number;
}

/** A hasty signature: a few loops and a tail, one stroke of ink, the same every time for the same seed. */
function scribble(seed: number): SVGSVGElement {
  let s = seed >>> 0 || 1;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  let x = 6 + r() * 8;
  let d = `M${x.toFixed(1)} ${(22 + r() * 6).toFixed(1)}`;
  const loops = 3 + Math.floor(r() * 3);
  for (let i = 0; i < loops; i++) {
    const nx = x + 14 + r() * 12;
    d += ` C${(x + 4).toFixed(1)} ${(2 + r() * 8).toFixed(1)} ${(nx + 6).toFixed(1)} ${(4 + r() * 8).toFixed(1)} ${nx.toFixed(1)} ${(20 + r() * 10).toFixed(1)}`;
    x = nx;
  }
  d += ` Q${(x + 10).toFixed(1)} ${(34 + r() * 4).toFixed(1)} ${(x + 26 + r() * 14).toFixed(1)} ${(18 + r() * 8).toFixed(1)}`;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 160 40');
  svg.setAttribute('class', 'paper-scribble');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  svg.append(path);
  return svg;
}

export type PaperSpec =
  | { kind: 'table'; title: Tx; sub?: Tx; cols: Tx[]; rows: PaperRow[] }
  | { kind: 'note'; text: string }
  | { kind: 'envelope'; address: string[]; postmark: string; noSender: boolean };

const T = {
  close: { ko: '닫기', en: 'Close' },
  hint: { ko: 'ESC · ENTER 닫기', en: 'ESC · ENTER close' },
} satisfies Record<string, Tx>;

export class PaperView implements Layer {
  private root: HTMLElement;
  private table: HTMLElement | null = null;
  private finished = false;
  private resolve!: () => void;

  constructor(
    private parent: HTMLElement,
    spec: PaperSpec,
  ) {
    const close = h('button', { class: 'sgn-btn sgn-btn--main', type: 'button', text: tr(T.close) });
    close.addEventListener('click', () => this.finish());
    let paper: HTMLElement;
    if (spec.kind === 'table') {
      const head = h('div', { class: 'sgn-row sgn-row--head' }, spec.cols.map((c) => h('span', { text: tr(c) })));
      const rows = spec.rows.map((r) =>
        h('div', { class: `sgn-row sgn-row--${r.pen ?? 'pen'}` }, [
          ...r.cells.map((c) => h('span', { class: 'sgn-hand', text: c })),
          ...(r.scribble === undefined ? [] : [h('span', { class: 'sgn-sign' }, [scribble(r.scribble)])]),
        ]),
      );
      paper = h('div', { class: 'sgn-paper' }, [
        h('div', { class: 'sgn-title', text: tr(spec.title) }),
        ...(spec.sub ? [h('div', { class: 'sgn-sub', text: tr(spec.sub) })] : []),
        (this.table = h('div', { class: 'sgn-table' }, [head, ...rows])),
      ]);
    } else if (spec.kind === 'note') {
      paper = h('div', { class: 'sgn-paper paper-note' }, [h('div', { class: 'paper-note__text', text: spec.text })]);
    } else {
      // its front: the corner where a sender would go left empty, a stamp cancelled by the postmark, the address by hand
      paper = h('div', { class: 'sgn-paper paper-env' }, [
        ...(spec.noSender ? [] : [h('div', { class: 'paper-env__from' })]),
        h('div', { class: 'paper-env__stamp' }),
        h('div', { class: 'paper-env__mark' }, [h('span', { text: spec.postmark })]),
        h('div', { class: 'paper-env__to' }, spec.address.map((l) => h('div', { text: l }))),
      ]);
    }
    const size = spec.kind === 'note' ? ' sgn--note' : spec.kind === 'envelope' ? ' sgn--env' : '';
    this.root = h('div', { class: `sgn${size}`, role: 'dialog' }, [
      paper,
      h('div', { class: 'sgn-foot' }, [h('span', { class: 'sgn-hint', text: tr(T.hint) }), h('div', { class: 'sgn-btns' }, [close])]),
    ]);
    for (const ev of ['mousedown', 'pointerdown', 'touchstart'] as const) this.root.addEventListener(ev, (e) => e.stopPropagation());
  }

  /** The rest of a ledger page is the same ruled grid, empty, down to the bottom margin. */
  private fillBlank(): void {
    if (!this.table) return;
    const paper = this.table.parentElement as HTMLElement;
    const bottom = paper.clientHeight - parseFloat(getComputedStyle(paper).paddingBottom) - 8;
    const blank = () => h('div', { class: 'sgn-row sgn-row--blank' }, [0, 1, 2, 3, 4].map(() => h('span')));
    for (let i = 0; i < 40; i++) {
      const last = this.table.lastElementChild as HTMLElement;
      if (last.offsetTop + last.offsetHeight * 2 > bottom) break;
      this.table.append(blank());
    }
  }

  run(): Promise<void> {
    this.parent.append(this.root);
    this.fillBlank();
    input.push(this);
    requestAnimationFrame(() => this.root.classList.add('is-on'));
    return new Promise((r) => (this.resolve = r));
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    input.remove(this);
    this.root.classList.remove('is-on');
    setTimeout(() => this.root.remove(), 260);
    this.resolve();
  }

  /** Taken away (the chapter closing). */
  cancel(): void {
    this.finish();
  }

  onKey(e: KeyboardEvent): boolean {
    if (e.repeat) return true;
    if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'KeyE') {
      audio.back();
      this.finish();
    }
    return true;
  }
}
