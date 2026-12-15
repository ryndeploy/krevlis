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
  /**
   * Aaron's power bank (2026-12-15): carried from the start, its own charge, and whether its cable is in the
   * flashlight's charging port. While connected it tops the flashlight up (see chargeStep).
   */
  bank: {
    /** 0..100 */
    charge: number;
    connected: boolean;
  };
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
  /** Flashlight % gained per second on the cable: empty to full in 90 s of game time. */
  chargePerSec: 100 / 90,
  /** Power-bank % spent for each 1 % the flashlight gains: a full bank gives about 1.7 full charges. */
  bankPerPct: 0.6,
  /** The bank's charge in a new game. */
  bankStart: 80,
};

export function newGear(): GearState {
  return { flashlight: { on: true, battery: 100 }, spares: 0, picked: [], bank: { charge: GEAR.bankStart, connected: false } };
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
  // saves from before the power bank get one at its starting charge, unplugged
  if (r.bank && typeof r.bank === 'object') {
    const c = Number(r.bank.charge);
    g.bank.charge = Number.isFinite(c) ? Math.max(0, Math.min(100, c)) : GEAR.bankStart;
    g.bank.connected = r.bank.connected === true && g.bank.charge > 0 && g.flashlight.battery < 100;
  }
  return g;
}

/** Why charging cannot start (null when it can). */
export function cannotCharge(g: GearState): 'bankEmpty' | 'full' | null {
  if (g.bank.charge <= 0) return 'bankEmpty';
  if (g.flashlight.battery >= 100) return 'full';
  return null;
}

/**
 * One step of charging over dt seconds: the flashlight gains what the rate, the room left in it and the
 * bank's charge allow, and the bank loses that times bankPerPct. Returns how it ended, if it did.
 * Works whether the beam is on or off (the drain is applied apart, so a lit flashlight charges more slowly).
 */
export function chargeStep(g: GearState, dt: number): 'full' | 'bankEmpty' | null {
  if (!g.bank.connected) return null;
  const f = g.flashlight;
  const add = Math.max(0, Math.min(dt * GEAR.chargePerSec, 100 - f.battery, g.bank.charge / GEAR.bankPerPct));
  f.battery = Math.min(100, f.battery + add);
  g.bank.charge = Math.max(0, g.bank.charge - add * GEAR.bankPerPct);
  if (g.bank.charge < 0.01) {
    g.bank.charge = 0;
    return 'bankEmpty';
  }
  if (f.battery >= 99.999) {
    f.battery = 100;
    return 'full';
  }
  return null;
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
