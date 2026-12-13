import type * as THREE from 'three';
import type { Surface } from '../systems/audio';
import type { Tx } from './text';

/** Axis-aligned box on the floor plan the player cannot walk through. */
export interface Collider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Set when an external 3D asset may replace this code-built collider. */
  fallbackFor?: string;
}

/** A floor region with its own footstep sound. */
export interface SurfaceZone extends Collider {
  surface: Surface;
}

/**
 * Something the player can look at and press Interact on.
 * `hit` is the mesh (or invisible proxy) the center-screen ray tests against.
 */
export interface Interactable {
  id: string;
  name: Tx;
  hit: THREE.Object3D;
  /** Prompt verb override (e.g. "Check" for a locked door). */
  verb?: 'examine' | 'check';
  /** Hidden from the ray while false. */
  enabled?: () => boolean;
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
