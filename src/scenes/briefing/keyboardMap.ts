import { h } from '../../core/stage';
import { GAME_ACTIONS, keyLabel, type GameAction } from '../../systems/settings';

/**
 * The controls page as one keyboard (2026-12-15, user request: "키보드창 하나"): a whole tenkeyless board (2026-12-16:
 * every key, Enter included, and the Ins/Home/PgUp block over the arrows so no gap is left), and a mouse beside it.
 * Enter, like Esc, has a fixed meaning (select / next) when no action is bound to it. The keys the game uses light up with what they do written under the letter; they come
 * from the player's own bindings (settings › controls), so a rebound key shows where it now is. A binding the board
 * does not draw (F5, the numpad…) is listed beside it. Esc is fixed (menu / back), never rebindable.
 *
 * Read-only: this draws the bindings, it never listens for keys (the game's one input system stays the only one).
 */

/** [code, label, width in key units]. An empty code is a blank key (drawn, never lit). */
type Cap = [string, string, number?];

/** Every row is 15 units wide, so the right edge lines up like a real board. */
const ROWS: Cap[][] = [
  [['Escape', 'Esc'], ['Digit1', '1'], ['Digit2', '2'], ['Digit3', '3'], ['Digit4', '4'], ['Digit5', '5'], ['Digit6', '6'], ['Digit7', '7'], ['Digit8', '8'], ['Digit9', '9'], ['Digit0', '0'], ['Minus', '-'], ['Equal', '='], ['Backspace', 'Back', 2]],
  [['Tab', 'Tab', 1.5], ['KeyQ', 'Q'], ['KeyW', 'W'], ['KeyE', 'E'], ['KeyR', 'R'], ['KeyT', 'T'], ['KeyY', 'Y'], ['KeyU', 'U'], ['KeyI', 'I'], ['KeyO', 'O'], ['KeyP', 'P'], ['BracketLeft', '['], ['BracketRight', ']'], ['Backslash', '\\', 1.5]],
  [['CapsLock', 'Caps', 1.75], ['KeyA', 'A'], ['KeyS', 'S'], ['KeyD', 'D'], ['KeyF', 'F'], ['KeyG', 'G'], ['KeyH', 'H'], ['KeyJ', 'J'], ['KeyK', 'K'], ['KeyL', 'L'], ['Semicolon', ';'], ['Quote', "'"], ['Enter', 'Enter', 2.25]],
  [['ShiftLeft', 'Shift', 2.25], ['KeyZ', 'Z'], ['KeyX', 'X'], ['KeyC', 'C'], ['KeyV', 'V'], ['KeyB', 'B'], ['KeyN', 'N'], ['KeyM', 'M'], ['Comma', ','], ['Period', '.'], ['Slash', '/'], ['ShiftRight', 'Shift', 2.75]],
  [['ControlLeft', 'Ctrl', 1.5], ['MetaLeft', 'Win', 1.25], ['AltLeft', 'Alt', 1.25], ['Space', 'Space', 6.5], ['AltRight', 'Alt', 1.25], ['ContextMenu', 'Menu', 1.25], ['ControlRight', 'Ctrl', 2]],
];
/** Beside the main block, row for row: Ins/Home/PgUp and Del/End/PgDn, a blank row, then the inverted T. */
const ARROWS: Cap[][] = [
  [['Insert', 'Ins'], ['Home', 'Home'], ['PageUp', 'PgUp']],
  [['Delete', 'Del'], ['End', 'End'], ['PageDown', 'PgDn']],
  [['', ''], ['', ''], ['', '']],
  [['', ''], ['ArrowUp', '↑'], ['', '']],
  [['ArrowLeft', '←'], ['ArrowDown', '↓'], ['ArrowRight', '→']],
];
/** Keys with a fixed meaning shown when no action is bound to them: Esc (menu / back), Enter (select / next). */
const FIXED: Record<string, 'brief.kb.esc' | 'brief.kb.enter'> = { Escape: 'brief.kb.esc', Enter: 'brief.kb.enter' };

export function keyboardMap(keys: Record<GameAction, string>): HTMLElement {
  // which actions sit on each key (one key may carry more than one)
  const on = new Map<string, GameAction[]>();
  for (const a of GAME_ACTIONS) on.set(keys[a], [...(on.get(keys[a]) ?? []), a]);
  const drawn = new Set([...ROWS, ...ARROWS].flat().map(([c]) => c));

  const cap = ([code, label, w = 1]: Cap): HTMLElement => {
    if (!code) return h('span', { class: 'kb-key kb-key--blank', style: `--w:${w}` });
    const acts = on.get(code) ?? [];
    const fixed = acts.length === 0 ? FIXED[code] : undefined;
    const lit = acts.length > 0 || !!fixed;
    const cls = fixed ? (code === 'Escape' ? ' is-fixed' : ' is-sys') : '';
    return h('span', { class: `kb-key${lit ? ' is-lit' : ''}${cls}`, style: `--w:${w}` }, [
      h('b', { text: label }),
      lit ? h('small', fixed ? { i18n: fixed } : {}, fixed ? [] : acts.map((a) => h('span', { i18n: `key.${a}` }))) : null,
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
    h('div', { class: 'kb-board' }, [rows(ROWS, 'kb-main'), rows(ARROWS, 'kb-arrows'), mouse]),
    extra.length
      ? h('div', { class: 'kb-extra' }, extra.map((a) => h('span', { class: 'kb-key is-lit', style: '--w:1.5' }, [h('b', { text: keyLabel(keys[a]) }), h('small', {}, [h('span', { i18n: `key.${a}` })])])))
      : null,
  ]);
}
