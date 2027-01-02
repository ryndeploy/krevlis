import { h } from '../core/stage';
import { applyI18n, t } from '../i18n';
import { settings, keyLabel } from '../systems/settings';
import { earlyHint } from './earlyHint';
import type { InteractKind } from './types';

/** 'self': Aaron's thoughts and what he notices (text only, never voiced); 'aaron': what he says out loud (voiced). */
export type Speaker = 'self' | 'aaron' | 'radio' | 'phone' | 'tape' | 'noah' | 'npc';
// 'npc': someone in the same room (CHAPTER 02: Ellis in person, the station). Voiced through the room when the line has a recording.
export type ProgressTone = 'info' | 'block' | 'done';

const ICON_BAG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6V4.6C9 3.7 9.7 3 10.6 3h2.8c.9 0 1.6.7 1.6 1.6V6"/><path d="M6.5 8.5C6.5 7.1 7.6 6 9 6h6c1.4 0 2.5 1.1 2.5 2.5V19c0 1.1-.9 2-2 2h-7c-1.1 0-2-.9-2-2z"/><path d="M8.8 13.5h6.4v4H8.8z"/><path d="M10.5 10h3"/></svg>';
const ICON_TORCH =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 10h9l3-2h2v8h-2l-3-2h-9z"/><path d="M6.5 10v4"/><path class="g-gear-beam" d="M19.5 9.2l2-1.2M20 12h2M19.5 14.8l2 1.2"/></svg>';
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
  private prog: HTMLElement;
  private progCount: HTMLElement;
  private progPips: HTMLElement;
  private progMsg: HTMLElement;
  private progTimer = 0;
  private progClear = 0;
  /** The look hint is over for good once the arrival lines are through (2026-12-15, user request). */
  private lookHintRetired = false;
  /** The progress panel stays up between messages (pinProgress). */
  private progPinned = false;
  private dock: HTMLElement;
  private dockCase: HTMLButtonElement;
  private dockInv: HTMLButtonElement;
  private dockPhone: HTMLButtonElement;
  /** Clicks on the HUD's own buttons (the game wires these). */
  private gear: HTMLElement;
  private gearKey: HTMLElement;
  private gearCells: HTMLElement[];
  private gearPct: HTMLElement;
  private gearBank: HTMLElement;
  private gearState = '';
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
      // the message folds open and shut (grid rows), so the panel and its left line grow and shrink smoothly
      // instead of jumping a whole line at once (2026-12-15, user report)
      h('div', { class: 'g-prog-msgfold' }, [this.progMsg]),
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
    // FLASHLIGHT: on/off and battery, left of the dock (one state shared with the inventory, see game/gear.ts)
    this.gearKey = h('span', { class: 'g-tool-key' });
    this.gearCells = Array.from({ length: 5 }, () => h('i'));
    this.gearPct = h('span', { class: 'g-gear-pct' });
    const icon = h('span', { class: 'g-gear-icon' });
    icon.innerHTML = ICON_TORCH;
    this.gear = h('div', { class: 'g-gear', role: 'status' }, [
      this.gearKey,
      h('div', { class: 'g-gear-row' }, [icon, h('div', { class: 'g-gear-cells' }, this.gearCells), this.gearPct]),
      (this.gearBank = h('span', { class: 'g-gear-bank' })),
    ]);
    // top left: the objective, and the progress box under it with a gap. The box flows below the objective
    // (however many lines it has) instead of sitting at a fixed height; its slot folds to nothing while hidden.
    const progSlot = h('div', { class: 'g-prog-slot' }, [h('div', { class: 'g-prog-fold' }, [this.prog])]);
    const topLeft = h('div', { class: 'g-tl' }, [this.objective, progSlot]);
    this.root = h('div', { class: 'g-hud' }, [this.dot, this.prompt, topLeft, this.notices, this.sub, this.lookHint, this.gear, this.dock]);
    applyI18n(this.root);
    parent.append(this.root);
  }

  setPrompt(verb: InteractKind | null, name = '', seen = false): void {
    if (!verb) {
      this.prompt.classList.remove('is-on');
      this.dot.classList.remove('is-hot');
      return;
    }
    this.promptKey.textContent = keyLabel(settings.get().controls.keys.interact);
    this.promptVerb.textContent = seen ? t('game.seen') : t(`game.verb.${verb}`);
    this.promptName.textContent = name;
    this.prompt.classList.add('is-on');
    this.prompt.classList.toggle('is-seen', seen);
    this.dot.classList.toggle('is-hot', !seen);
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
  /** The objective stays on screen all game (2026-12-14, user request; it used to fade after 7 s). */
  setObjective(text: string): void {
    this.objectiveText.textContent = text;
    this.objective.classList.remove('is-new');
    void this.objective.offsetWidth;
    this.objective.classList.add('is-on', 'is-new');
  }

  /** No objective up (a stretch the story gives none for). */
  clearObjective(): void {
    this.objectiveText.textContent = '';
    this.objective.classList.remove('is-on', 'is-new');
  }

  /** The objective key: with the objective always up, it replays the objective's entrance to draw the eye. */
  peekObjective(): void {
    if (!this.objectiveText.textContent) return;
    this.setObjective(this.objectiveText.textContent);
  }

  notice(text: string, kind: 'evidence' | 'log' | 'save' | 'phone' = 'log'): void {
    if (this.held) {
      if (!this.held.notices.some((n) => n.text === text)) this.held.notices.push({ text, kind });
      return;
    }
    const el = h('div', { class: `g-notice g-notice--${kind}`, text });
    this.notices.append(el);
    requestAnimationFrame(() => el.classList.add('is-on'));
    window.setTimeout(() => el.classList.remove('is-on'), 2600);
    window.setTimeout(() => el.remove(), 3200);
  }

  /** What came while the picture was covered (Nathan's phone up before his eyes): null while it is not. */
  private held: { notices: { text: string; kind: 'evidence' | 'log' | 'save' | 'phone' }[]; progress?: () => void } | null = null;

  /** Keeps notices back while something covers the picture, and gives them when it is put away (2027-01-02, user). */
  hold(on: boolean): void {
    if (on) {
      this.held ??= { notices: [] };
      return;
    }
    const kept = this.held;
    this.held = null;
    for (const n of kept?.notices ?? []) this.notice(n.text, n.kind);
    kept?.progress?.();
  }

  /**
   * The investigation progress panel: required evidence secured over the total,
   * with optional message lines. Shows for `ms` (0 = until hidden).
   */
  showProgress(have: number, total: number, lines: string[] = [], tone: ProgressTone = 'info', ms = 6000): void {
    if (this.held) {
      this.held.progress = () => this.showProgress(have, total, lines, tone, ms);
      return;
    }
    this.progCount.textContent = `${have} / ${total}`;
    this.progPips.replaceChildren(...Array.from({ length: total }, (_, i) => h('i', { class: i < have ? 'is-have' : '' })));
    clearTimeout(this.progClear);
    this.progMsg.replaceChildren(...lines.map((l) => h('div', { text: l })));
    this.prog.classList.toggle('has-msg', lines.length > 0);
    this.prog.dataset.tone = tone;
    // every required item secured: the panel turns its 'complete' colour, whatever the message tone (2026-12-15, user request)
    this.prog.toggleAttribute('data-full', total > 0 && have >= total);
    this.prog.classList.remove('is-new');
    void this.prog.offsetWidth;
    this.prog.classList.add('is-on', 'is-new');
    clearTimeout(this.progTimer);
    if (ms > 0)
      this.progTimer = window.setTimeout(() => {
        if (!this.progPinned) {
          this.prog.classList.remove('is-on');
          return;
        }
        // pinned: the message goes, the count stays (in its resting colour)
        this.prog.classList.remove('has-msg');
        this.progClear = window.setTimeout(() => this.progMsg.replaceChildren(), 500);
        this.prog.dataset.tone = have >= total ? 'done' : 'info';
      }, ms);
  }

  /** Keeps the required-evidence count on screen (under the objective); later showProgress calls update it. */
  pinProgress(have: number, total: number): void {
    this.progPinned = true;
    this.showProgress(have, total, [], have >= total ? 'done' : 'info', 0);
    this.prog.classList.remove('is-new');
  }

  hideProgress(): void {
    this.progPinned = false;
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

  /**
   * The flashlight chip: hidden until Aaron has the flashlight. Shows ON/OFF, five battery cells and the
   * percentage; amber when low, a muted red when nearly flat (no blinking), "교체 중" while a cell is swapped.
   */
  setGear(v: { show: boolean; on: boolean; pct: number; stage: 'ok' | 'low' | 'critical' | 'empty'; swapping: boolean; key: string; spares: number; charging: boolean }): void {
    const sig = `${v.show}|${v.on}|${v.pct}|${v.stage}|${v.swapping}|${v.key}|${v.spares}|${v.charging}`;
    if (sig === this.gearState) return;
    this.gearState = sig;
    const g = this.gear;
    g.classList.toggle('is-on', v.show);
    g.classList.toggle('is-lit', v.on);
    g.classList.toggle('is-swap', v.swapping);
    g.dataset.stage = v.stage;
    this.gearKey.textContent = keyLabel(v.key);
    const lit = v.pct <= 0 ? 0 : Math.max(1, Math.ceil(v.pct / 20));
    this.gearCells.forEach((c, i) => c.classList.toggle('is-full', i < lit));
    this.gearPct.textContent = v.swapping ? t('gear.swapping') : `${v.on ? 'ON' : 'OFF'} ${v.pct}%`;
    // under the flashlight row: the cells left in the bag, and a plug mark while the power bank charges the phone
    g.classList.toggle('is-charge', v.charging);
    const cells = `${t('gear.cells')} ${v.spares}${t('gear.cellsUnit')}${v.charging ? ` · ${t('gear.chargingShort')}` : ''}`;
    this.gearBank.textContent = cells;
    const label = `${t('game.flashlight')} ${v.on ? 'ON' : 'OFF'} · ${t('gear.battery')} ${v.pct}% · ${cells}`;
    g.setAttribute('aria-label', label);
    g.title = label;
  }

  /** The look hint only in the first few play sessions; after that it is in the briefing's controls page. */
  private readonly lookHintEarly = earlyHint('look');

  /** always: show it past the first sessions too (after the pause menu, where the mouse is not taken back). */
  setLookHint(on: boolean, always = false): void {
    this.lookHint.classList.toggle('is-on', on && !this.lookHintRetired && (always || this.lookHintEarly));
  }

  /** Hides the look hint for the rest of the game (called when the arrival lines end; a loaded game never shows it). */
  retireLookHint(): void {
    this.lookHintRetired = true;
    this.lookHint.classList.remove('is-on');
  }

  /** A control hint at the bottom of the screen (where the look hint sits) for `ms`, e.g. "휴대폰 열기 [R]". */
  keyHint(text: string, ms = 4000): void {
    const el = h('div', { class: 'g-look g-keyhint', text });
    this.root.append(el);
    requestAnimationFrame(() => el.classList.add('is-on'));
    window.setTimeout(() => el.classList.remove('is-on'), ms);
    window.setTimeout(() => el.remove(), ms + 600);
  }

  /** Hide crosshair and prompt (inspection, cutscenes). */
  setCrosshair(on: boolean): void {
    this.dot.classList.toggle('is-off', !on);
    if (!on) this.setPrompt(null);
  }

  dispose(): void {
    clearTimeout(this.progTimer);
    clearTimeout(this.progClear);
    this.root.remove();
  }
}
