import { h, input, sleep, type Layer } from '../../core/stage';
import { t, type StringKey } from '../../i18n';
import { audio } from '../../systems/audio';
import { putSave, type SaveRecord } from '../../systems/save';
import { confirmDialog } from '../../ui/dialog';

/**
 * Prologue — "The Call". A text-only cold open that writes a real autosave.
 * The playable chapter will replace the closing card once it exists.
 */
export class PrologueScene implements Layer {
  private root: HTMLElement;
  private lines: HTMLElement;
  private startedAt = performance.now();
  private stopVibration: () => void = () => {};
  private disposed = false;
  private skip = false;
  private finished = false;

  constructor(
    private stage: HTMLElement,
    private save: SaveRecord,
    private onExit: () => void,
  ) {
    this.lines = h('div', { class: 'prologue-lines' });
    this.root = h('div', { class: 'prologue' }, [
      h('div', { class: 'prologue-time', i18n: 'prologue.time' }),
      this.lines,
      h('div', { class: 'prologue-footer' }, [h('span', { class: 'prologue-saved' }), h('span', { class: 'prologue-hint', text: t('prologue.continue') })]),
    ]);
    this.root.querySelector('.prologue-time')!.textContent = t('prologue.time');
  }

  async play(): Promise<void> {
    this.stage.append(this.root);
    input.push(this);
    await sleep(600);
    this.stopVibration = audio.phoneVibration();
    await this.wait(2600);
    this.root.querySelector('.prologue-time')!.classList.add('is-on');
    await this.wait(1400);

    const keys: StringKey[] = ['prologue.l1', 'prologue.l2', 'prologue.l3', 'prologue.l4'];
    for (const k of keys) {
      if (this.disposed) return;
      this.addLine(t(k));
      await this.wait(2600);
    }
    if (this.disposed) return;
    this.stopVibration();
    audio.glitch(0.8);
    this.addLine(t('prologue.l5'), 'is-key');
    await this.wait(3200);
    if (this.disposed) return;

    await this.autosave('the-call:end');
    this.addLine(t('chapter.prologue'), 'is-chapter');
    this.addLine(t('prologue.wip'), 'is-wip');
    this.finished = true;
  }

  private addLine(text: string, cls = ''): void {
    const el = h('p', { class: `prologue-line ${cls}`, text });
    this.lines.append(el);
    requestAnimationFrame(() => el.classList.add('is-on'));
  }

  /** Sleep that can be fast-forwarded with Enter/Space/click. */
  private async wait(ms: number): Promise<void> {
    const end = performance.now() + ms;
    while (performance.now() < end && !this.skip && !this.disposed) await sleep(50);
    this.skip = false;
  }

  private async autosave(scene: string): Promise<void> {
    const now = performance.now();
    this.save = {
      ...this.save,
      slot: 'auto',
      updatedAt: Date.now(),
      playTimeSec: this.save.playTimeSec + (now - this.startedAt) / 1000,
      state: { ...this.save.state, chapter: 'prologue', scene },
    };
    this.startedAt = now;
    await putSave(this.save);
    const badge = this.root.querySelector('.prologue-saved')!;
    badge.textContent = t('prologue.saved');
    badge.classList.add('is-on');
    setTimeout(() => badge.classList.remove('is-on'), 2400);
  }

  dispose(): void {
    this.disposed = true;
    this.stopVibration();
    input.remove(this);
    this.root.remove();
  }

  onKey(e: KeyboardEvent): boolean {
    if (e.code === 'Escape') {
      void (async () => {
        if (this.finished) {
          this.onExit();
          return;
        }
        const ok = await confirmDialog(this.stage, 'confirm.toTitle.title', 'confirm.toTitle.body');
        if (ok) this.onExit();
      })();
      return true;
    }
    if (['Enter', 'Space', 'NumpadEnter'].includes(e.code)) {
      this.skip = true;
      return true;
    }
    return false;
  }
}
