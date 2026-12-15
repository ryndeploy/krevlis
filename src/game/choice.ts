import { h, input, type Layer } from '../core/stage';
import { audio } from '../systems/audio';
import { tr, type Tx } from './text';

/**
 * A spoken choice (CHAPTER 02 on): two or three answers above the subtitles, picked with 1-3, the arrows and ENTER,
 * or the mouse. It waits as long as the player needs: no timer. ENTER does not skip it (it picks the one marked).
 * Resolves with the picked option's id.
 */
export class Choice implements Layer {
  private root: HTMLElement;
  private rows: HTMLElement[] = [];
  private index = 0;
  private done = false;
  private resolve!: (id: string) => void;

  constructor(
    private parent: HTMLElement,
    private options: { id: string; text: Tx }[],
  ) {
    this.root = h('div', { class: 'choice', role: 'listbox' });
    this.options.forEach((o, i) => {
      const row = h('button', { class: 'choice-row', type: 'button' }, [h('span', { class: 'choice-key', text: String(i + 1) }), h('span', { class: 'choice-text', text: tr(o.text) })]);
      row.addEventListener('mouseenter', () => this.mark(i));
      row.addEventListener('click', () => this.pick(i));
      this.rows.push(row);
      this.root.append(row);
    });
  }

  run(): Promise<string> {
    this.parent.append(this.root);
    input.push(this);
    this.mark(0, false);
    requestAnimationFrame(() => this.root.classList.add('is-on'));
    return new Promise((r) => (this.resolve = r));
  }

  private mark(i: number, sound = true): void {
    if (this.done) return;
    if (i !== this.index && sound) audio.hover();
    this.index = i;
    this.rows.forEach((r, j) => r.classList.toggle('is-on', j === i));
  }

  private pick(i: number): void {
    if (this.done) return;
    this.done = true;
    audio.select();
    this.rows[i].classList.add('is-picked');
    input.remove(this);
    this.root.classList.remove('is-on');
    setTimeout(() => this.root.remove(), 260);
    this.resolve(this.options[i].id);
  }

  /** Taken away without an answer (the chapter closing): resolves with ''. */
  cancel(): void {
    if (this.done) return;
    this.done = true;
    input.remove(this);
    this.root.remove();
    this.resolve('');
  }

  onKey(e: KeyboardEvent): boolean {
    if (e.repeat) return true;
    const n = Number(e.key);
    if (n >= 1 && n <= this.options.length) {
      this.pick(n - 1);
      return true;
    }
    if (e.code === 'ArrowUp' || e.code === 'KeyW') this.mark((this.index + this.options.length - 1) % this.options.length);
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') this.mark((this.index + 1) % this.options.length);
    else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') this.pick(this.index);
    // ESC, E and the rest do nothing here: the question is still open
    return true;
  }
}
