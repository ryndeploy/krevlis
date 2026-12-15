import { settings } from '../systems/settings';

/**
 * Aaron's phone vibrating (Settings › Accessibility › Smartphone Vibration).
 *
 * The vibration is a sound: the buzz of a phone on silent (the caller plays it, audio.phoneBuzz /
 * phoneVibration). 2026-12-16, user correction: "진동은 진동음이지 핸드폰을 진동시키라는 소리가 아니었어" -
 * the phone on screen no longer shakes and the device's own motor (Vibration API) is no longer used.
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

/** One notification buzz: false when this key already buzzed or vibration is off (the caller plays the sound). */
export function buzz(key: string): boolean {
  if (!claim(key)) return false;
  return vibrate();
}

/** True the first time a key is seen (the notification is new), false after. */
export function claim(key: string): boolean {
  if (done.has(key)) return false;
  done.add(key);
  return true;
}

/** Whether to buzz now: vibration on. The buzz itself is the sound the caller plays. */
export function vibrate(): boolean {
  return vibrationOn();
}

/** Marks keys as already notified (what was there when the game loaded). */
export function markBuzzed(keys: Iterable<string>): void {
  for (const k of keys) done.add(k);
}


