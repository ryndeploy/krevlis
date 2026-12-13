import { h } from '../core/stage';
import { applyI18n, t } from '../i18n';
import { settings, keyLabel } from '../systems/settings';

export type Speaker = 'self' | 'radio' | 'phone' | 'tape' | 'noah';
export type ProgressTone = 'info' | 'block' | 'done';

const ICON_BAG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6V4.6C9 3.7 9.7 3 10.6 3h2.8c.9 0 1.6.7 1.6 1.6V6"/><path d="M6.5 8.5C6.5 7.1 7.6 6 9 6h6c1.4 0 2.5 1.1 2.5 2.5V19c0 1.1-.9 2-2 2h-7c-1.1 0-2-.9-2-2z"/><path d="M8.8 13.5h6.4v4H8.8z"/><path d="M10.5 10h3"/></svg>';
const ICON_FILE =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5V19c0 .6.4 1 1 1h14c.6 0 1-.4 1-1V8.5c0-.6-.4-1-1-1h-7.2L10 5.5H5c-.6 0-1 .4-1 1z"/><path d="M8 12h8M8 15.5h5"/></svg>';
const ICON_PHONE =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.8" width="10" height="18.4" rx="2"/><path d="M10.8 5.4h2.4"/><circle cx="12" cy="18.1" r=".7"/></svg>';

/**
 * In-game overlay: crosshair, interact prompt, subtitles, objective line,
 * short notices and the "click to look" hint. Pure DOM, no game logic.
 */
export class Hud {
  readonly root: HTMLElement;
  private dot: HTMLElement;
  private prompt: HTMLElement;
  private promptKey: HTMLElement;
  private promptVerb: HTMLElement;
  private promptName: HTMLElement;
  private sub: HTMLElement;
  private subWho: HTMLElement;
  private subText: HTMLElement;
  private objective: HTMLElement;
  private objectiveText: HTMLElement;
  private notices: HTMLElement;
  private lookHint: HTMLElement;
  private objTimer = 0;
  private prog: HTMLElement;
  private progCount: HTMLElement;
  private progPips: HTMLElement;
  private progMsg: HTMLElement;
  private progTimer = 0;
  private dock: HTMLElement;
  private dockCase: HTMLButtonElement;
  private dockInv: HTMLButtonElement;
  private dockPhone: HTMLButtonElement;
  /** Clicks on the HUD's own buttons (the game wires these). */
  onInventory: () => void = () => {};
  onCaseFile: () => void = () => {};
  onPhone: () => void = () => {};

  constructor(parent: HTMLElement) {
    this.dot = h('div', { class: 'g-dot' });
    this.promptKey = h('span', { class: 'g-key' });
    this.promptVerb = h('span', { class: 'g-verb' });
    this.promptName = h('span', { class: 'g-name' });
    this.prompt = h('div', { class: 'g-prompt' }, [this.promptKey, this.promptVerb, this.promptName]);
    this.subWho = h('span', { class: 'g-sub-who' });
    this.subText = h('span', { class: 'g-sub-text' });
    this.sub = h('div', { class: 'g-sub' }, [this.subWho, this.subText]);
    this.objectiveText = h('div', { class: 'g-obj-text' });
    this.objective = h('div', { class: 'g-obj' }, [h('div', { class: 'g-obj-label', i18n: 'game.objective' }), this.objectiveText]);
    this.notices = h('div', { class: 'g-notices' });
    this.lookHint = h('div', { class: 'g-look', i18n: 'game.clickToLook' });
    // investigation progress: counts only, never which item or where
    this.progCount = h('span', { class: 'g-prog-count' });
    this.progPips = h('div', { class: 'g-prog-pips' });
    this.progMsg = h('div', { class: 'g-prog-msg' });
    this.prog = h('div', { class: 'g-prog', role: 'status' }, [
      h('div', { class: 'g-prog-head' }, [h('span', { class: 'g-prog-label', i18n: 'prog.label' }), h('span', { class: 'g-prog-what', i18n: 'prog.required' }), this.progCount]),
      this.progPips,
      this.progMsg,
    ]);
    // INVENTORY and PHONE: two separate tools, side by side, bottom right
    const tool = (cls: string, icon: string, label: string) => {
      const b = h('button', { class: `g-tool ${cls}`, type: 'button' }) as HTMLButtonElement;
      b.innerHTML = icon;
      b.prepend(h('span', { class: 'g-tool-key' })); // the key, always shown above the icon
      b.append(h('span', { class: 'g-tool-name', i18n: label }), h('span', { class: 'g-tool-tip' }));
      return b;
    };
    this.dockCase = tool('g-tool--case', ICON_FILE, 'hud.caseFile');
    this.dockInv = tool('g-tool--inv', ICON_BAG, 'hud.inventory');
    this.dockPhone = tool('g-tool--phone', ICON_PHONE, 'hud.phone');
    this.dockCase.addEventListener('click', () => this.onCaseFile());
    this.dockInv.addEventListener('click', () => this.onInventory());
    this.dockPhone.addEventListener('click', () => this.onPhone());
    this.dock = h('div', { class: 'g-dock' }, [this.dockCase, this.dockInv, this.dockPhone]);
    this.root = h('div', { class: 'g-hud' }, [this.dot, this.prompt, this.objective, this.prog, this.notices, this.sub, this.lookHint, this.dock]);
    applyI18n(this.root);
    parent.append(this.root);
  }

  setPrompt(verb: 'examine' | 'check' | null, name = ''): void {
    if (!verb) {
      this.prompt.classList.remove('is-on');
      this.dot.classList.remove('is-hot');
      return;
    }
    this.promptKey.textContent = keyLabel(settings.get().controls.keys.interact);
    this.promptVerb.textContent = t(verb === 'check' ? 'game.locked' : 'game.interact');
    this.promptName.textContent = name;
    this.prompt.classList.add('is-on');
    this.dot.classList.add('is-hot');
  }

  /** Subtitle line; `who` is the speaker label (empty for Aaron's thoughts). */
  showLine(speaker: Speaker, who: string, text: string): void {
    this.sub.dataset.speaker = speaker;
    this.subWho.textContent = who;
    this.subWho.hidden = !who;
    this.subText.textContent = text;
    this.sub.classList.add('is-on');
  }

  hideLine(): void {
    this.sub.classList.remove('is-on');
  }

  /** Shows the objective for a while; `pin` keeps it up. */
  setObjective(text: string, pin = false): void {
    this.objectiveText.textContent = text;
    this.objective.classList.remove('is-new');
    void this.objective.offsetWidth;
    this.objective.classList.add('is-on', 'is-new');
    clearTimeout(this.objTimer);
    if (!pin) this.objTimer = window.setTimeout(() => this.objective.classList.remove('is-on'), 7000);
  }

  peekObjective(): void {
    if (!this.objectiveText.textContent) return;
    this.objective.classList.add('is-on');
    clearTimeout(this.objTimer);
    this.objTimer = window.setTimeout(() => this.objective.classList.remove('is-on'), 3500);
  }

  notice(text: string, kind: 'evidence' | 'log' | 'save' = 'log'): void {
    const el = h('div', { class: `g-notice g-notice--${kind}`, text });
    this.notices.append(el);
    requestAnimationFrame(() => el.classList.add('is-on'));
    window.setTimeout(() => el.classList.remove('is-on'), 2600);
    window.setTimeout(() => el.remove(), 3200);
  }

  /**
   * The investigation progress panel: required evidence secured over the total,
   * with optional message lines. Shows for `ms` (0 = until hidden).
   */
  showProgress(have: number, total: number, lines: string[] = [], tone: ProgressTone = 'info', ms = 6000): void {
    this.progCount.textContent = `${have} / ${total}`;
    this.progPips.replaceChildren(...Array.from({ length: total }, (_, i) => h('i', { class: i < have ? 'is-have' : '' })));
    this.progMsg.replaceChildren(...lines.map((l) => h('div', { text: l })));
    this.prog.dataset.tone = tone;
    this.prog.classList.remove('is-new');
    void this.prog.offsetWidth;
    this.prog.classList.add('is-on', 'is-new');
    clearTimeout(this.progTimer);
    if (ms > 0) this.progTimer = window.setTimeout(() => this.prog.classList.remove('is-on'), ms);
  }

  hideProgress(): void {
    clearTimeout(this.progTimer);
    this.prog.classList.remove('is-on');
  }

  /** Shows or hides the INVENTORY / PHONE buttons; `phone` false while Aaron has no phone. */
  setDock(on: boolean, phone = true): void {
    this.dock.classList.toggle('is-on', on);
    this.dockPhone.hidden = !phone;
    const keys = settings.get().controls.keys;
    const tip = (b: HTMLElement, name: string, key: string) => {
      b.querySelector('.g-tool-tip')!.textContent = `${t(name as 'hud.phone')} · ${keyLabel(key)}`;
      b.querySelector('.g-tool-key')!.textContent = keyLabel(key);
      b.setAttribute('aria-label', `${t(name as 'hud.phone')} (${keyLabel(key)})`);
    };
    tip(this.dockCase, 'hud.caseFile', keys.caseBoard);
    tip(this.dockInv, 'hud.inventory', keys.inventory);
    tip(this.dockPhone, 'hud.phone', keys.phone);
  }

  setLookHint(on: boolean): void {
    this.lookHint.classList.toggle('is-on', on);
  }

  /** Hide crosshair and prompt (inspection, cutscenes). */
  setCrosshair(on: boolean): void {
    this.dot.classList.toggle('is-off', !on);
    if (!on) this.setPrompt(null);
  }

  dispose(): void {
    clearTimeout(this.objTimer);
    clearTimeout(this.progTimer);
    this.root.remove();
  }
}
