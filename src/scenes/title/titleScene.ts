import { h, input } from '../../core/stage';
import { ch02TestRecord } from '../../chapters/ch02/testState';
import { CH02_TEST } from '../../config';
import { openTabButton, tell } from '../../demo/demo';
import { applyI18n, onLangChange, type StringKey } from '../../i18n';
import type { Background } from '../../render/background';
import { softwareRendering } from '../../render/cctv';
import { audio } from '../../systems/audio';
import { createNewGame, latestSave, listSaves, savesArePersistent, type SaveRecord } from '../../systems/save';
import { confirmDialog } from '../../ui/dialog';
import { buildLogo } from '../../ui/logo';
import { MenuList } from '../../ui/menuList';
import type { Panel } from '../../ui/panel';
import { CreditsPanel } from './creditsPanel';
import { ExportPanel } from './exportPanel';
import { LoadPanel } from './loadPanel';
import { SettingsPanel } from './settingsPanel';

export interface TitleCallbacks {
  /** isNew: a fresh game (plays the opening and the briefing first). */
  start(rec: SaveRecord, isNew: boolean): void;
  exit(): void;
  /** Called after the first "press any key" (audio unlock, fullscreen, ...). */
  firstInteraction(): void;
}

const IDLE_STAGES = [45, 120, 240]; // seconds lingering on the title

export class TitleScene {
  readonly root: HTMLElement;
  private menu: MenuList;
  private logo: HTMLElement;
  private whisper: HTMLElement;
  private clockEl: HTMLElement;
  private timers: number[] = [];
  private idleStage = 0;
  private shownAt = 0;
  private busy = false;
  private offLang: () => void;
  private disposed = false;

  constructor(
    private stage: HTMLElement,
    private bg: Background,
    private cb: TitleCallbacks,
  ) {
    this.menu = new MenuList([
      { id: 'new', label: 'menu.new', onSelect: () => void this.newGame() },
      { id: 'continue', label: 'menu.continue', disabled: true, onSelect: () => void this.continueGame() },
      { id: 'load', label: 'menu.load', onSelect: () => this.openPanel(new LoadPanel(this.root, (r) => this.launch(r), () => this.refreshSaves())) },
      { id: 'export', label: 'menu.export', onSelect: () => this.openPanel(new ExportPanel(this.root, () => this.refreshSaves())) },
      { id: 'settings', label: 'menu.settings', onSelect: () => this.openPanel(new SettingsPanel(this.root, (s) => this.bg.renderSizeFor(s))) },
      { id: 'credits', label: 'menu.credits', onSelect: () => this.openCredits() },
      { id: 'exit', label: 'menu.exit', onSelect: () => void this.exit() },
    ]);

    this.logo = buildLogo();
    this.whisper = h('div', { class: 'whisper', i18n: 'idle.whisper' });
    this.clockEl = h('span', { class: 'hud-clock' });

    this.root = h('div', { class: 'title' }, [
      h('div', { class: 'hud hud--top' }, [
        h('div', { class: 'hud-left' }, [h('span', { class: 'rec-dot' }), h('span', { text: 'REC' }), h('span', { class: 'hud-sep' }), h('span', { i18n: 'hud.case' })]),
        h('div', { class: 'hud-right' }, [h('span', { i18n: 'hud.cam' }), h('span', { class: 'hud-sep' }), this.clockEl]),
      ]),
      h('div', { class: 'brand' }, [__DEMO__ ? h('div', { class: 'demo-badge', text: 'CHAPTER 01 DEMO' }) : null, this.logo, h('div', { class: 'logo-rule' }), h('div', { class: 'logo-sub', i18n: 'logo.sub' }), this.whisper]),
      h('div', { class: 'press' }, [h('div', { class: 'press-main', i18n: 'press.any' }), h('div', { class: 'press-sub', i18n: 'press.audio' }),
        // shown to everyone before the first click: turn on the browser's graphics acceleration, then lower the settings
        // (the game no longer drops the resolution on its own, 2026-12-15); a browser drawing without the graphics card
        // gets the first line in the warning colour
        h('div', { class: softwareRendering() ? 'press-tip press-warn' : 'press-tip', i18n: softwareRendering() ? 'press.gpu' : 'press.accel' }),
        h('div', { class: 'press-tip', i18n: 'press.perf' })]),
      h('div', { class: 'menu-wrap' }, [this.menu.el]),
      h('footer', { class: 'hud hud--bottom' }, [
        h('div', { class: 'hints' }, [h('span', { i18n: 'hint.nav' }), h('span', { i18n: 'hint.select' })]),
        h('div', { class: 'copy', text: '© 2026 은룡' }),
        h('div', { class: 'version', text: `v${__APP_VERSION__}${__DEMO__ ? ' · DEMO' : ''}` }),
      ]),
      __DEMO__ ? openTabButton() : null,
    ]);
    applyI18n(this.root);
    this.offLang = onLangChange(() => this.tickClock());
  }

  /** @param skipPress go straight to the menu (returning from game / exit). */
  async show(skipPress: boolean): Promise<void> {
    this.stage.append(this.root);
    this.bg.setDim(1);
    this.tickClock();
    this.every(1000, () => this.tickClock());
    await this.refreshSaves();
    requestAnimationFrame(() => this.root.classList.add('is-visible'));

    if (skipPress) {
      this.revealMenu();
    } else {
      this.root.classList.add('is-pressing');
      input.onceAny(() => {
        this.cb.firstInteraction();
        audio.select();
        this.bg.glitch(0.8, 220);
        this.revealMenu();
      });
    }
  }

  private revealMenu(): void {
    this.root.classList.remove('is-pressing');
    this.root.classList.add('is-menu');
    input.push(this.menu);
    this.shownAt = performance.now();
    this.scheduleGlitch();
    this.every(1000, () => this.checkIdle());
  }

  dispose(): void {
    this.disposed = true;
    this.timers.forEach((id) => {
      clearTimeout(id);
      clearInterval(id);
    });
    this.timers = [];
    this.offLang();
    input.remove(this.menu);
    this.root.remove();
  }

  // ---------------------------------------------------------- ambience fx

  private every(ms: number, fn: () => void): void {
    this.timers.push(window.setInterval(fn, ms));
  }

  private tickClock(): void {
    // CCTV timestamp frozen to the night of the first murder, but the seconds run.
    const base = new Date(2026, 1, 14, 4, 12, 0).getTime();
    const d = new Date(base + (this.shownAt ? performance.now() - this.shownAt : 0));
    const pad = (n: number) => String(n).padStart(2, '0');
    this.clockEl.textContent = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}  ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  private scheduleGlitch(): void {
    const id = window.setTimeout(() => {
      if (this.disposed) return;
      const strong = Math.random() < 0.25;
      this.bg.glitch(strong ? 0.9 : 0.45, strong ? 260 : 140);
      audio.glitch(strong ? 0.6 : 0.3);
      this.logo.classList.remove('is-glitch');
      void this.logo.offsetWidth;
      this.logo.classList.add('is-glitch');
      if (this.idleStage >= 3 && Math.random() < 0.5) {
        this.whisper.classList.add('is-on');
        setTimeout(() => this.whisper.classList.remove('is-on'), 240);
      }
      this.scheduleGlitch();
    }, 7000 + Math.random() * 11000);
    this.timers.push(id);
  }

  private checkIdle(): void {
    const sec = (performance.now() - this.shownAt) / 1000;
    const stage = IDLE_STAGES.filter((s) => sec >= s).length;
    if (stage > this.idleStage) {
      this.idleStage = stage;
      this.bg.setIdleStage(stage);
      this.root.dataset.idle = String(stage);
    }
  }

  // ---------------------------------------------------------- menu actions

  private async refreshSaves(): Promise<void> {
    const any = (await listSaves()).length > 0;
    if (__DEMO__ && !savesArePersistent()) tell('save');
    this.menu.setDisabled('continue', !any);
    if (any && !this.root.classList.contains('is-menu')) this.menu.focusId('continue');
  }

  private openPanel(panel: Panel): void {
    this.root.classList.add('has-panel');
    this.bg.setDim(0.45);
    this.bg.setParallax(false);
    panel.onClose = ((prev) => () => {
      prev();
      this.root.classList.remove('has-panel');
      this.bg.setDim(1);
      this.bg.setParallax(true);
    })(panel.onClose);
    panel.open();
  }

  private openCredits(): void {
    this.root.classList.add('has-credits');
    this.bg.setDim(0.25);
    this.bg.setParallax(false);
    new CreditsPanel(this.root, () => {
      this.root.classList.remove('has-credits');
      this.bg.setDim(1);
      this.bg.setParallax(true);
    });
  }

  /** Confirmation over the title: the background holds still while it is open. */
  private async confirm(title: StringKey, body: StringKey): Promise<boolean> {
    this.bg.setParallax(false);
    try {
      return await confirmDialog(this.root, title, body);
    } finally {
      this.bg.setParallax(true);
    }
  }

  private async newGame(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      // test builds only (config.ts): a new game starts CHAPTER 02 as if CHAPTER 01 had just ended (no opening)
      if (!__DEMO__ && CH02_TEST) this.launch(ch02TestRecord());
      // a new game writes nothing: saved slots stay as they are until the player saves over one
      else this.launch(await createNewGame(), true);
    } finally {
      this.busy = false;
    }
  }

  private async continueGame(): Promise<void> {
    const rec = await latestSave();
    if (rec) this.launch(rec);
    else {
      audio.denied();
      await this.refreshSaves();
    }
  }

  private launch(rec: SaveRecord, isNew = false): void {
    input.remove(this.menu);
    this.bg.glitch(1, 400);
    audio.glitch(1);
    this.cb.start(rec, isNew);
  }

  private async exit(): Promise<void> {
    const ok = await this.confirm('confirm.exit.title', 'confirm.exit.body');
    if (ok) {
      input.remove(this.menu);
      this.cb.exit();
    }
  }
}

