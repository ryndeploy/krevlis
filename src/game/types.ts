import type * as THREE from 'three';
import type { Surface } from '../systems/audio';
import type { Tx } from './text';

/** Axis-aligned box on the floor plan the player cannot walk through. */
export interface Collider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /**
   * Optional height band (m). Without them the box blocks at every height, as before. With them it only blocks a
   * player whose body (floor height .. floor height + 1.8) overlaps the band: a wall of an upper floor no longer
   * stops someone walking underneath it (WEST TENEMENTS, design v1.1).
   */
  yMin?: number;
  yMax?: number;
  /** Set when an external 3D asset may replace this code-built collider. */
  fallbackFor?: string;
}

/** A floor region with its own footstep sound. */
export interface SurfaceZone extends Collider {
  surface: Surface;
}

/**
 * Kinds of interaction (2026-12-14, user request: not everything is "Examine").
 * - investigate (조사하기): a fixed thing or a trace in the room, looked at where it is (fridge, bed, calendar,
 *   furniture, TV, walls and marks). Opens the in-place inspect view.
 * - examine (살펴보기): a small hand-held thing lifted up and turned with the mouse (photo, ID card, letter,
 *   document, note, business card).
 * - pickup (줍기) / acquire (획득하기): something Aaron keeps. No inspect view, no camera move: taken at once into
 *   his gear or inventory, gone from the world, a short notice and a sound. pickup for loose consumables
 *   (spare batteries), acquire for equipment and keys.
 * - use (사용하기): an item already carried, used on this thing (a key in a door). Its own event, apart from taking it.
 * - check (확인하기): trying something without examining it (a locked door, a switch, the stairwell, a phone screen).
 * Logging evidence is not one of these: it is the inspect view's own action (E "log as evidence") and goes to the
 * case file, never to the inventory.
 */
export type InteractKind = 'investigate' | 'examine' | 'pickup' | 'acquire' | 'use' | 'check';

/**
 * Something the player can look at and press Interact on.
 * `hit` is the mesh (or invisible proxy) the center-screen ray tests against.
 */
export interface Interactable {
  id: string;
  name: Tx;
  hit: THREE.Object3D;
  /** What pressing Interact does to it, shown as the prompt's verb. Every interactable names its own. */
  kind: InteractKind;
  /** Hidden from the ray while false. */
  enabled?: () => boolean;
  /** Looked at already, with nothing more to get from it: named, but the key is not offered again (2027-01-02, user). */
  done?: () => boolean;
  onUse: () => void;
}

/** Evidence as the case file shows it. */
export interface EvidenceDef {
  id: string;
  no: string;
  name: Tx;
  /** Short line for the list. */
  summary: Tx;
  /** Where it was found. */
  place?: Tx;
  /** Full write-up for the detail view and the inspect panel. */
  detail: Tx;
  /**
   * Required to move on (see game/progress.ts). Only what the story cannot be
   * understood without; everything else is optional and never blocks progress.
   */
  required?: boolean;
}

export interface LogDef {
  id: string;
  time: string;
  text: Tx;
}

export interface ObjectiveDef {
  id: string;
  text: Tx;
}

/** One of Aaron's own things, as the INVENTORY tab shows it. */
export interface InventoryItem {
  id: string;
  name: Tx;
  summary: Tx;
  detail: Tx;
  /** Where it came from. */
  place: Tx;
  /** Game clock "HH:MM" when acquired. */
  at: string;
  used: number;
  usable: boolean;
  /** Button text when it differs from "Use" (e.g. "Turn off"). */
  useLabel?: Tx;
  /** Short state line (e.g. "On", "1 missed call"). */
  state?: Tx;
  /** A 0..100 gauge shown on the slot and in the detail (the flashlight battery). */
  meter?: number;
  /** Why it cannot be used now, when it differs from the general line. */
  noUseText?: Tx;
  /** Count shown on the slot (spare batteries). */
  count?: number;
}
