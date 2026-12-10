import { h, input, type Layer, onHover } from '../core/stage';
import type { StringKey } from '../i18n';
import { audio } from '../systems/audio';

export interface MenuItem {
  id: string;
  label: StringKey;
  disabled?: boolean;
  onSelect: () => void;
}

/**
 * Vertical list navigable by keyboard (↑↓/W S, Enter) and mouse (hover/click).
 * Disabled items are skipped by keyboard navigation and refuse selection.
 */
export class MenuList implements Layer {
  el: HTMLElement;
  private buttons: HTMLButtonElement[] = [];
  private index = 0;
  onBack: (() => void) | null = null;

  constructor(
    private items: MenuItem[],
    className = 'menu',
  ) {
    this.el = h('nav', { class: className, role: 'menu' });
    this.render();
  }

  private render(): void {
    this.el.replaceChildren();
    this.buttons = this.items.map((item, i) => {
      const b = h(
        'button',
        {
          class: 'menu-item',
          role: 'menuitem',
          'aria-disabled': item.disabled ? 'true' : undefined,
          'data-id': item.id,
          type: 'button',
        },
        [h('span', { class: 'menu-band' }), h('span', { class: 'menu-label', i18n: item.label, 'data-text': '' })],
      );
      // Mouse only reaches the menu while it is the active layer: with a panel
      // or dialog open on top, the player has to go back first.
      onHover(b, () => {
        if (!item.disabled && input.isTop(this) && i !== this.index) {
          audio.hover();
          this.focus(i, false);
        }
      });
      b.addEventListener('click', () => {
        if (input.isTop(this)) this.activate(i);
      });
      return b;
    });
    this.el.append(...this.buttons);
    const first = this.items.findIndex((it) => !it.disabled);
    this.focus(first < 0 ? 0 : first, false);
  }

  setDisabled(id: string, disabled: boolean): void {
    const i = this.items.findIndex((it) => it.id === id);
    if (i < 0) return;
    this.items[i].disabled = disabled;
    if (disabled) this.buttons[i].setAttribute('aria-disabled', 'true');
    else this.buttons[i].removeAttribute('aria-disabled');
    if (disabled && this.index === i) this.step(1, false);
  }

  focus(i: number, sound: boolean): void {
    if (i === this.index && this.buttons[i]?.classList.contains('is-focused')) return;
    this.buttons.forEach((b) => b.classList.remove('is-focused', 'is-glitching'));
    this.index = i;
    const b = this.buttons[i];
    if (!b) return;
    b.classList.add('is-focused');
    // brief glitch on focus; re-trigger the animation
    void b.offsetWidth;
    b.classList.add('is-glitching');
    if (sound) audio.move();
  }

  focusId(id: string): void {
    const i = this.items.findIndex((it) => it.id === id && !it.disabled);
    if (i >= 0) this.focus(i, false);
  }

  private step(dir: 1 | -1, sound = true): void {
    const n = this.items.length;
    for (let k = 1; k <= n; k++) {
      const i = (this.index + dir * k + n) % n;
      if (!this.items[i].disabled) {
        this.focus(i, sound);
        return;
      }
    }
  }

  private activate(i: number): void {
    const item = this.items[i];
    if (!item) return;
    if (item.disabled) {
      audio.denied();
      return;
    }
    this.focus(i, false);
    audio.select();
    item.onSelect();
  }

  onKey(e: KeyboardEvent): boolean {
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        this.step(-1);
        return true;
      case 'ArrowDown':
      case 'KeyS':
        this.step(1);
        return true;
      case 'Enter':
      case 'NumpadEnter':
      case 'Space':
        this.activate(this.index);
        return true;
      case 'Escape':
      case 'Backspace':
        if (this.onBack) {
          audio.back();
          this.onBack();
          return true;
        }
        return false;
    }
    return false;
  }
}
