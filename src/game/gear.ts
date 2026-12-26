import type { PhoneState } from '../systems/save';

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
   * Aaron's power bank (2026-12-15): carried from the start, its own charge, and whether its cable is in his phone
   * (2026-12-26; before that `connected` meant the flashlight, which now runs on cells only). See phoneStep.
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
  /** Phone % gained per second on the cable: empty to full in three minutes of game time. */
  chargePerSec: 100 / 180,
  /** Power-bank % spent for each 1 % the phone gains: a full bank gives about 1.7 full charges. */
  bankPerPct: 0.6,
  /** The bank's charge in a new game. */
  bankStart: 80,
  /** Power-bank % gained per second of a drive: full from empty well before CHAPTER 02's ride is over. */
  bankDrivePerSec: 100 / 100,
  /** Aaron's phone when the story opens (aaronPhoneData.ts shows the same figure). */
  phoneStart: 61,
  /** Phone % used per second in the hand (1 % in 40 s), and in the pocket (1 % in four minutes). */
  phoneUsePerSec: 1 / 40,
  phoneIdlePerSec: 1 / 240,
  /** Under this the phone is said to be running low. It never dies: at 1 % it goes on working, so no call is lost. */
  phoneLow: 15,
};

/** Marks in `picked` the one cell given to a save that would otherwise be left without light (see lastCell). */
const LAST_CELL = 'last_cell';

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
    // always loaded unplugged: a stored `true` may come from when the cable went into the flashlight
  }
  return g;
}

/** Aaron's phone, 1..100. The save holds what was used since the story opened (`drain`); charging takes it below 0. */
export function phoneLevel(p: PhoneState): number {
  return Math.max(1, Math.min(100, GEAR.phoneStart - (p.drain ?? 0)));
}

/** Why charging cannot start (null when it can). */
export function cannotCharge(g: GearState, p: PhoneState): 'bankEmpty' | 'full' | null {
  if (g.bank.charge <= 0) return 'bankEmpty';
  if (phoneLevel(p) >= 100) return 'full';
  return null;
}

/**
 * One step of the phone's battery over dt seconds: what it uses, in the hand or in the pocket, and what the bank gives
 * it while plugged in (the bank loses that times bankPerPct). Returns what there is to say, if anything.
 */
export function phoneStep(g: GearState, p: PhoneState, dt: number, inHand: boolean): 'full' | 'bankEmpty' | 'low' | null {
  const was = phoneLevel(p);
  let now = Math.max(1, was - dt * (inHand ? GEAR.phoneUsePerSec : GEAR.phoneIdlePerSec));
  let end: 'full' | 'bankEmpty' | 'low' | null = null;
  if (g.bank.connected) {
    const add = Math.max(0, Math.min(dt * GEAR.chargePerSec, 100 - now, g.bank.charge / GEAR.bankPerPct));
    now += add;
    g.bank.charge = Math.max(0, g.bank.charge - add * GEAR.bankPerPct);
    if (g.bank.charge < 0.01) {
      g.bank.charge = 0;
      end = 'bankEmpty';
    } else if (now >= 99.999) {
      now = 100;
      end = 'full';
    }
    if (end) g.bank.connected = false;
  } else if (was >= GEAR.phoneLow && now < GEAR.phoneLow) end = 'low';
  p.drain = GEAR.phoneStart - now;
  return end;
}

/** The bank fills up in a moving car. */
export function driveStep(g: GearState, dt: number): void {
  g.bank.charge = Math.min(100, g.bank.charge + dt * GEAR.bankDrivePerSec);
}

/**
 * One cell, once in a game, for a flashlight nearly out with no spare in the bag and none left to find here: a save
 * from when the power bank kept the flashlight going must not leave him in the dark. True when it was given.
 */
export function lastCell(g: GearState, moreHere: boolean): boolean {
  if (moreHere || g.spares > 0 || g.flashlight.battery >= GEAR.low || g.picked.includes(LAST_CELL)) return false;
  g.picked.push(LAST_CELL);
  g.spares = 1;
  return true;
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
