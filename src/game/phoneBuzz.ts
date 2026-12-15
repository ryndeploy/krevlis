import { settings } from '../systems/settings';

/**
 * Aaron's phone vibrating (Settings › Accessibility › Smartphone Vibration).
 *
 * Three layers, each optional:
 * 1. a real vibration through the Vibration API, where the device has a motor (phones; Chrome on Android).
 *    Desktop browsers either lack `navigator.vibrate` or accept it and do nothing; browsers that need a tap
 *    on the page first refuse quietly. Every call is guarded, so no browser shows an error.
 * 2. the phone on screen shakes (the `sp-buzz` class on `.sp-device`), when it is out;
 * 3. the caller's own fallback (the chapter shows a notice and plays the buzz sound).
 *
 * Each notification has a key; a key buzzes once only, so the same message never vibrates twice.
 */
export type BuzzKind = 'message' | 'chat' | 'call' | 'alert';

/** Vibration patterns in ms (on, off, on, ...). One ring cycle for a call; the caller repeats it while it rings. */
export const BUZZ_PATTERNS: Record<BuzzKind, number[]> = {
  message: [180, 100, 180],
  chat: [90, 70, 90, 70, 90],
  call: [320, 130, 320, 830],
  alert: [260],
};

const done = new Set<string>();

/** Whether the player has the phone's vibration on. */
export function vibrationOn(): boolean {
  return settings.get().accessibility.vibration;
}

/** The device's motor, if there is one; never throws. */
function motor(pattern: number[] | 0): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
  } catch {
    /* not allowed here (no tap on the page yet, or an embedded frame): the on-screen shake stands in */
  }
}

/** Shakes the phone on screen once, for about the length of the pattern. */
export function shake(device: Element | null | undefined, kind: BuzzKind): void {
  if (!device) return;
  const ms = BUZZ_PATTERNS[kind].reduce((a, b) => a + b, 0);
  device.classList.remove('sp-buzz');
  void (device as HTMLElement).offsetWidth; // restart the animation
  (device as HTMLElement).style.setProperty('--buzz-ms', `${Math.max(260, ms)}ms`);
  device.classList.add('sp-buzz');
  window.setTimeout(() => device.classList.remove('sp-buzz'), ms + 60);
}

/**
 * One notification buzz. Returns false (and does nothing) when this key already buzzed or vibration is off.
 * `device` is the phone on screen, when it is out.
 */
export function buzz(kind: BuzzKind, key: string, device?: Element | null): boolean {
  if (!claim(key)) return false;
  return vibrate(kind, device);
}

/** True the first time a key is seen (the notification is new), false after. */
export function claim(key: string): boolean {
  if (done.has(key)) return false;
  done.add(key);
  return true;
}

/** Vibrates now (motor + on-screen shake) if vibration is on. */
export function vibrate(kind: BuzzKind, device?: Element | null): boolean {
  if (!vibrationOn()) return false;
  motor(BUZZ_PATTERNS[kind]);
  shake(device, kind);
  return true;
}

/** Marks keys as already notified (what was there when the game loaded). */
export function markBuzzed(keys: Iterable<string>): void {
  for (const k of keys) done.add(k);
}

/** While a call rings: the motor runs the ring pattern over and over. Returns a stop function. */
export function ringBuzz(seconds: number): () => void {
  if (!vibrationOn()) return () => {};
  const cycle = BUZZ_PATTERNS.call;
  const n = Math.ceil((seconds * 1000) / cycle.reduce((a, b) => a + b, 0));
  motor(Array.from({ length: n }, () => cycle).flat());
  return () => motor(0);
}
