/**
 * On-screen key hints are for the first few times only (2026-12-14): after that they live in the
 * 수사 지침서 (the briefing's controls page). Counted per device in localStorage, not in the save,
 * so a new save on the same machine does not bring them back.
 */
const PREFIX = 'krevlis_hint_';

/** Counts one more showing of `key` and says whether it is still one of the first `times`. */
export function earlyHint(key: string, times = 3): boolean {
  try {
    const n = Number(localStorage.getItem(PREFIX + key)) || 0;
    if (n >= times) return false;
    localStorage.setItem(PREFIX + key, String(n + 1));
    return true;
  } catch {
    return true; // no storage: keep showing it rather than never
  }
}
