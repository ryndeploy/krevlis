import { h } from '../../core/stage';
import { GAME_ACTIONS, keyLabel, type GameAction } from '../../systems/settings';

/**
 * The controls page as one keyboard (2026-12-15, user request: "키보드창 하나"): a compact board, the arrow keys and a
 * mouse, drawn as keycaps. The keys the game uses light up with what they do written under the letter; they come
 * from the player's own bindings (settings › controls), so a rebound key shows where it now is. A binding the board
 * does not draw (F5, the numpad…) is listed beside it. Esc is fixed (menu / back), never rebindable.
 *
 * Read-only: this draws the bindings, it never listens for keys (the game's one input system stays the only one).
 */

/** [code, label, width in key units]. An empty code is a blank key (drawn, never lit). */
type Cap = [string, string, number?];

const ROWS: Cap[][] = [
  [['Escape', 'Esc'], ['Digit1', '1'], ['Digit2', '2'], ['Digit3', '3'], ['Digit4', '4'], ['Digit5', '5'], ['Digit6', '6'], ['Digit7', '7'], ['Digit8', '8'], ['Digit9', '9'], ['Digit0', '0']],
  [['Tab', 'Tab', 1.5], ['KeyQ', 'Q'], ['KeyW', 'W'], ['KeyE', 'E'], ['KeyR', 'R'], ['KeyT', 'T'], ['KeyY', 'Y'], ['KeyU', 'U'], ['KeyI', 'I'], ['KeyO', 'O'], ['KeyP', 'P']],
  [['CapsLock', 'Caps', 1.75], ['KeyA', 'A'], ['KeyS', 'S'], ['KeyD', 'D'], ['KeyF', 'F'], ['KeyG', 'G'], ['KeyH', 'H'], ['KeyJ', 'J'], ['KeyK', 'K'], ['KeyL', 'L']],
  [['ShiftLeft', 'Shift', 2.25], ['KeyZ', 'Z'], ['KeyX', 'X'], ['KeyC', 'C'], ['KeyV', 'V'], ['KeyB', 'B'], ['KeyN', 'N'], ['KeyM', 'M'], ['ShiftRight', 'Shift', 1.75]],
  [['ControlLeft', 'Ctrl', 1.5], ['AltLeft', 'Alt', 1.25], ['Space', 'Space', 6], ['AltRight', 'Alt', 1.25], ['ControlRight', 'Ctrl', 1.5]],
];
/** The inverted T: an empty slot, ↑, empty; then ← ↓ →. */
const ARROWS: Cap[][] = [
  [['', ''], ['ArrowUp', '↑'], ['', '']],
  [['ArrowLeft', '←'], ['ArrowDown', '↓'], ['ArrowRight', '→']],
];

export function keyboardMap(keys: Record<GameAction, string>): HTMLElement {
  // which actions sit on each key (one key may carry more than one)
  const on = new Map<string, GameAction[]>();
  for (const a of GAME_ACTIONS) on.set(keys[a], [...(on.get(keys[a]) ?? []), a]);
  const drawn = new Set([...ROWS, ...ARROWS].flat().map(([c]) => c));

  const cap = ([code, label, w = 1]: Cap): HTMLElement => {
    if (!code) return h('span', { class: 'kb-key kb-key--blank', style: `--w:${w}` });
    const acts = on.get(code) ?? [];
    const fixed = code === 'Escape';
    const lit = acts.length > 0 || fixed;
    return h('span', { class: `kb-key${lit ? ' is-lit' : ''}${fixed ? ' is-fixed' : ''}`, style: `--w:${w}` }, [
      h('b', { text: label }),
      lit ? h('small', fixed ? { i18n: 'brief.kb.esc' } : {}, fixed ? [] : acts.map((a) => h('span', { i18n: `key.${a}` }))) : null,
    ]);
  };
  const rows = (list: Cap[][], cls: string) => h('div', { class: cls }, list.map((r) => h('div', { class: 'kb-row' }, r.map(cap))));

  // bindings the board does not draw (F-keys, the numpad, Enter…)
  const extra = GAME_ACTIONS.filter((a) => !drawn.has(keys[a]));
  const mouse = h('div', { class: 'kb-mouse' }, [
    h('div', { class: 'kb-mouse-body' }, [h('i', { class: 'kb-mouse-l' }), h('i', { class: 'kb-mouse-r' })]),
    h('small', { i18n: 'brief.kb.mouse' }),
  ]);
  return h('div', { class: 'kb' }, [
    h('div', { class: 'kb-board' }, [
      rows(ROWS, 'kb-main'),
      h('div', { class: 'kb-side' }, [rows(ARROWS, 'kb-arrows'), mouse]),
    ]),
    extra.length
      ? h('div', { class: 'kb-extra' }, extra.map((a) => h('span', { class: 'kb-key is-lit', style: '--w:1.5' }, [h('b', { text: keyLabel(keys[a]) }), h('small', {}, [h('span', { i18n: `key.${a}` })])])))
      : null,
  ]);
}
