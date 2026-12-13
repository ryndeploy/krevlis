/**
 * EQUIPMENT: what Aaron carries that works in real time, kept apart from the inventory list and the evidence.
 * One state shared by everything that shows it (the beam, the HUD chip, the inventory), saved with the game.
 *
 * The flashlight is still an inventory item (picked up, listed, usable there), but whether it is on, how much
 * battery it has and how many spare cells Aaron holds live here.
 */

export interface GearState {
  flashlight: {
    on: boolean;
    /** 0..100 */
    battery: number;
  };
  /** Spare cells carried. */
  spares: number;
  /** Spare-battery pickups in the world already taken (ids). */
  picked: string[];
}

export const GEAR = {
  /**
   * Battery used per second of game time with the beam on: a full cell lasts 30 minutes of light.
   * Tuned so a playthrough of the chapter needs one swap at most and never leaves the player in the dark
   * for long (a spare lies in the corridor and one in the bedroom).
   */
  drainPerSec: 100 / (30 * 60),
  /** Under this the HUD shows the percentage in amber and the beam starts to weaken. */
  low: 20,
  /** Under this the beam is weak and breathes slowly (no strobing). */
  critical: 8,
  /** How long a battery swap takes (ms): cap off and old cell out, then new cell in and cap on. */
  swapOutMs: 700,
  swapInMs: 650,
};

export function newGear(): GearState {
  return { flashlight: { on: true, battery: 100 }, spares: 0, picked: [] };
}

/** Brings a stored (or missing, pre-gear) value up to the current shape without losing what it holds. */
export function normalizeGear(raw: unknown): GearState {
  const g = newGear();
  if (!raw || typeof raw !== 'object') return g;
  const r = raw as Partial<GearState>;
  if (r.flashlight && typeof r.flashlight === 'object') {
    const b = Number(r.flashlight.battery);
    g.flashlight.battery = Number.isFinite(b) ? Math.max(0, Math.min(100, b)) : 100;
    g.flashlight.on = r.flashlight.on !== false && g.flashlight.battery > 0;
  }
  const s = Number(r.spares);
  g.spares = Number.isFinite(s) ? Math.max(0, Math.floor(s)) : 0;
  g.picked = Array.isArray(r.picked) ? r.picked.filter((x): x is string => typeof x === 'string') : [];
  return g;
}

export type BatteryStage = 'ok' | 'low' | 'critical' | 'empty';

export function batteryStage(b: number): BatteryStage {
  if (b <= 0) return 'empty';
  if (b < GEAR.critical) return 'critical';
  if (b < GEAR.low) return 'low';
  return 'ok';
}

/**
 * How bright the beam is for a battery level (1 = full). Steps down gently: full above 50 %, a little
 * dimmer to 20 %, clearly weaker under 20 %, weak under 8 %.
 */
export function beamLevel(b: number): number {
  if (b <= 0) return 0;
  if (b >= 50) return 1;
  if (b >= GEAR.low) return 0.88 + ((b - GEAR.low) / (50 - GEAR.low)) * 0.12;
  if (b >= GEAR.critical) return 0.62 + ((b - GEAR.critical) / (GEAR.low - GEAR.critical)) * 0.26;
  return 0.4 + (b / GEAR.critical) * 0.22;
}

/** Shown percentage: never "0 %" while there is still some light left. */
export function batteryPct(b: number): number {
  return b <= 0 ? 0 : Math.max(1, Math.round(b));
}
