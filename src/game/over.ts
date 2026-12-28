/** Smoothstep: eases a 0..1 share at both ends. */
export const smooth = (k: number): number => k * k * (3 - 2 * k);

/**
 * Calls `set` once a frame with the share (0..1) of `ms` gone by, ending on exactly 1. By the game's clock, not by
 * counting frames: at 15 frames a second a turn of the head takes as long as at 60. `next` waits for the next frame.
 */
export async function over(ms: number, now: () => number, next: () => Promise<void>, set: (k: number) => void, stopped: () => boolean): Promise<void> {
  const t0 = now();
  for (;;) {
    await next();
    if (stopped()) return;
    const k = Math.min(1, ((now() - t0) * 1000) / ms);
    set(k);
    if (k >= 1) return;
  }
}
