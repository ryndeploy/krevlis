import { h, input, sleep, type Layer } from '../../core/stage';
import { applyI18n, t, type StringKey } from '../../i18n';
import type { Background, FigurePose } from '../../render/background';
import { audio } from '../../systems/audio';
import { buildLogo } from '../../ui/logo';

/**
 * Opening cinematic, rendered in real time (three.js corridor + DOM layers +
 * synthesized sound). Plays once when a new game starts; ESC twice skips.
 *
 *  0–8s    phone call at 4:12 a.m.            (black)
 *  8–20s   CCTV corridor, a figure vanishes   (3D, cctv camera)
 *  20–35s  case file: the five victims        (DOM over dimmed 3D)
 *  35–45s  tape recorder playback             (black)
 *  45–55s  the figure jumps closer at each dropped frame (3D, approach)
 *  55–64s  the sentence on the wall           (black)
 *  64–71s  the mirror                         (black)
 *  71–77s  logo                               (black)
 */
export class OpeningScene implements Layer {
  private root: HTMLElement;
  private black: HTMLElement;
  private skipEl: HTMLElement;
  private startedAt = 0;
  private skipped = false;
  private skipArmedUntil = 0;
  private stoppers: (() => void)[] = [];
  private timers: number[] = [];
  private onClick = () => this.requestSkip();

  constructor(
    private stage: HTMLElement,
    private bg: Background,
  ) {
    this.black = h('div', { class: 'op-black' });
    this.skipEl = h('div', { class: 'op-skip', i18n: 'op.skip' });
    this.root = h('div', { class: 'opening' }, [this.black, this.skipEl]);
  }

  /** Resolves when the opening has finished or was skipped. */
  async play(): Promise<void> {
    applyI18n(this.root);
    this.stage.append(this.root);
    input.push(this);
    this.root.addEventListener('click', this.onClick);
    this.startedAt = performance.now();
    try {
      await this.call();
      await this.cctv();
      await this.files();
      await this.tape();
      await this.approach();
      await this.wall();
      await this.mirror();
      await this.logo();
    } finally {
      await this.finish();
    }
  }

  // ------------------------------------------------------------------ shots

  private async call(): Promise<void> {
    const time = h('div', { class: 'op-call-time', text: t('op.time') });
    const who = h('div', { class: 'op-call-who', text: t('op.call') });
    const layer = this.layer('op-call', [time, who]);
    await this.until(0.8);
    this.stoppers.push(audio.phoneVibration());
    await this.until(1.6);
    time.classList.add('is-on');
    await this.until(3.6);
    who.classList.add('is-on');
    await this.until(7.4);
    layer.classList.add('is-out');
  }

  private async cctv(): Promise<void> {
    await this.until(8);
    if (this.skipped) return;
    this.bg.setCameraMode('cctv');
    this.bg.setFigure(-17, true);
    this.bg.setDim(1);
    this.bg.start();
    audio.startAmbience();
    const clock = h('span', { class: 'op-hud-clock' });
    const hud = this.layer('op-hud', [
      h('div', { class: 'op-hud-tl' }, [h('span', { class: 'rec-dot' }), h('span', { text: 'REC' })]),
      h('div', { class: 'op-hud-tr', text: t('op.cam') }),
      h('div', { class: 'op-hud-bl' }, [clock]),
      h('div', { class: 'op-hud-corners' }),
    ]);
    const base = new Date(2026, 1, 14, 4, 12, 31).getTime();
    const tick = () => {
      const d = new Date(base + (performance.now() - this.startedAt - 8000));
      const p = (n: number, l = 2) => String(n).padStart(l, '0');
      clock.textContent = `2026-02-14  ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(Math.floor(d.getMilliseconds() / 10))}`;
    };
    tick();
    this.timers.push(window.setInterval(tick, 50));
    this.cut(0);
    this.bg.glitch(0.8, 200);
    await this.until(15.6);
    // the figure is there… and then it is not
    this.bg.glitch(1, 320);
    audio.glitch(0.9);
    await this.until(15.75);
    this.bg.setFigure(-17, false);
    await this.until(19.6);
    this.cut(1);
    hud.remove();
  }

  private async files(): Promise<void> {
    await this.until(20);
    if (this.skipped) return;
    this.bg.setDim(0.18);
    this.black.style.opacity = '0.55';
    const keys: StringKey[] = ['op.v1', 'op.v2', 'op.v3', 'op.v4', 'op.v5'];
    const board = h('div', { class: 'op-board' });
    const layer = this.layer('op-files', [h('div', { class: 'op-files-title', text: t('op.files.title') }), board]);
    for (let i = 0; i < keys.length; i++) {
      await this.until(20.6 + i * 2.2);
      if (this.skipped) return;
      const card = h('div', { class: 'op-card' }, [
        h('div', { class: 'op-card-no', text: `0${i + 1}` }),
        h('div', { class: 'op-card-text', text: t(keys[i]) }),
        h('div', { class: 'op-card-note', text: t('op.note') }),
      ]);
      card.style.setProperty('--r', `${[-2.2, 1.6, -0.8, 2.4, -1.4][i]}deg`);
      board.append(card);
      requestAnimationFrame(() => card.classList.add('is-on'));
      audio.move();
    }
    await this.until(32.4);
    if (this.skipped) return;
    const stamp = h('div', { class: 'op-stamp', text: t('op.stamp') });
    layer.append(stamp);
    requestAnimationFrame(() => stamp.classList.add('is-on'));
    audio.boom();
    this.bg.glitch(0.7, 200);
    await this.until(34.8);
    this.cut(1);
    layer.remove();
  }

  private async tape(): Promise<void> {
    await this.until(35.2);
    if (this.skipped) return;
    const line = h('div', { class: 'op-sub', text: t('op.tapeLine') });
    const meter = h('div', { class: 'op-meter' }, Array.from({ length: 16 }, () => h('span')));
    const layer = this.layer('op-tape', [
      h('div', { class: 'op-recorder' }, [
        h('div', { class: 'op-reels' }, [h('div', { class: 'op-reel' }), h('div', { class: 'op-reel' })]),
        h('div', { class: 'op-tape-window' }),
        meter,
      ]),
      h('div', { class: 'op-tape-label', text: t('op.tapeLabel') }),
      line,
    ]);
    audio.recorder(8.6);
    const bars = [...meter.children] as HTMLElement[];
    this.timers.push(
      window.setInterval(() => {
        const lvl = Math.random() * 12 + 2;
        bars.forEach((b, i) => b.classList.toggle('is-on', i < lvl));
      }, 90),
    );
    await this.until(37.6);
    line.classList.add('is-on');
    await this.until(44.6);
    this.cut(1);
    layer.remove();
  }

  private async approach(): Promise<void> {
    await this.until(45);
    if (this.skipped) return;
    this.bg.setCameraMode('approach');
    this.bg.setLightsOut(false);
    this.bg.setDim(1);
    this.bg.setFigure(-22, true);
    this.bg.setFigurePose('stand');
    this.cut(0);
    this.stoppers.push(audio.riser(9.6));
    // it never walks: every dropped frame it is simply closer, in another pose
    const steps: [number, number, FigurePose][] = [
      [1.6, -18.4, 'stand'],
      [3.0, -15.0, 'tilt'],
      [4.2, -12.0, 'walk'],
      [5.3, -9.4, 'stand'],
      [6.2, -7.0, 'bow'],
      [7.0, -5.0, 'walk'],
      [7.7, -3.4, 'tilt'],
      [8.3, -2.0, 'bow'],
      [8.8, -0.9, 'stand'],
    ];
    for (let i = 0; i < steps.length; i++) {
      const [at, z, pose] = steps[i];
      await this.until(45 + at);
      if (this.skipped) return;
      const k = (i + 1) / steps.length;
      this.bg.glitch(0.35 + k * 0.6, 110 + k * 170);
      this.bg.setFigure(z, true);
      this.bg.setFigurePose(pose);
      audio.footstep(0.55 + k * 0.7);
    }
    await this.until(54.4);
    if (this.skipped) return;
    this.bg.setLightsOut(true);
    audio.boom();
    this.bg.glitch(1, 200);
    await this.until(54.8);
    this.cut(1);
  }

  private async wall(): Promise<void> {
    await this.until(55.6);
    if (this.skipped) return;
    const text = t('op.wall');
    const line = h('div', { class: 'op-wall-line' });
    const layer = this.layer('op-wall', [line]);
    for (const ch of [...text]) {
      if (this.skipped) return;
      const span = h('span', { text: ch === ' ' ? ' ' : ch });
      line.append(span);
      requestAnimationFrame(() => span.classList.add('is-on'));
      if (ch.trim()) audio.footstep(0.12);
      await sleep(ch === ' ' ? 120 : 210);
    }
    await this.until(63.6);
    layer.classList.add('is-out');
  }

  private async mirror(): Promise<void> {
    await this.until(64.4);
    if (this.skipped) return;
    const caption = h('div', { class: 'op-mirror-caption', text: t('op.mirror') });
    const layer = this.layer('op-mirror', [
      h('div', { class: 'op-mirror-frame' }, [h('div', { class: 'op-mirror-glass' }), h('div', { class: 'op-mirror-figure' })]),
      caption,
    ]);
    requestAnimationFrame(() => layer.classList.add('is-on'));
    await this.until(67);
    caption.classList.add('is-on');
    await this.until(70.4);
    layer.classList.add('is-glitch');
    audio.glitch(1);
    await this.until(70.9);
    layer.remove();
  }

  private async logo(): Promise<void> {
    await this.until(71.2);
    if (this.skipped) return;
    const logo = buildLogo('logo op-logo');
    const layer = this.layer('op-logo-wrap', [logo]);
    audio.boom();
    requestAnimationFrame(() => logo.classList.add('is-on', 'is-glitch'));
    await this.until(76);
    layer.classList.add('is-out');
    await this.until(77.4);
  }

  // ------------------------------------------------------------------ helpers

  private layer(cls: string, children: HTMLElement[]): HTMLElement {
    const el = h('div', { class: `op-layer ${cls}` }, children);
    this.root.insertBefore(el, this.skipEl);
    return el;
  }

  /** Hard cut: 1 = black, 0 = show the 3D corridor. */
  private cut(v: 0 | 1): void {
    this.black.style.opacity = String(v);
  }

  private elapsed(): number {
    return (performance.now() - this.startedAt) / 1000;
  }

  /** Waits until `sec` seconds into the opening (returns at once when skipped). */
  private async until(sec: number): Promise<void> {
    while (!this.skipped && this.elapsed() < sec) await sleep(Math.min(50, (sec - this.elapsed()) * 1000));
  }

  private requestSkip(): void {
    if (this.skipped) return;
    const now = performance.now();
    if (now < this.skipArmedUntil) {
      this.skipped = true;
      audio.back();
      return;
    }
    this.skipArmedUntil = now + 2500;
    this.skipEl.textContent = t('op.skipConfirm');
    this.skipEl.classList.add('is-armed');
    window.setTimeout(() => {
      if (this.skipped) return;
      this.skipEl.textContent = t('op.skip');
      this.skipEl.classList.remove('is-armed');
    }, 2500);
  }

  private async finish(): Promise<void> {
    this.stoppers.forEach((s) => s());
    this.timers.forEach((id) => clearInterval(id));
    input.remove(this);
    this.root.removeEventListener('click', this.onClick);
    this.cut(1);
    audio.stopAmbience(0.8);
    await sleep(this.skipped ? 500 : 200);
    this.bg.stop();
    this.bg.setLightsOut(false);
    this.root.remove();
  }

  onKey(e: KeyboardEvent): boolean {
    if (['Escape', 'Enter', 'Space', 'NumpadEnter'].includes(e.code)) this.requestSkip();
    return true;
  }
}
