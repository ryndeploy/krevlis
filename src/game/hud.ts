import { h } from '../core/stage';
import { applyI18n, t } from '../i18n';
import { settings, keyLabel } from '../systems/settings';

export type Speaker = 'self' | 'radio' | 'phone' | 'tape' | 'noah';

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
    this.root = h('div', { class: 'g-hud' }, [this.dot, this.prompt, this.objective, this.notices, this.sub, this.lookHint]);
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
    this.root.remove();
  }
}
