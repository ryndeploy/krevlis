import type * as THREE from 'three';
import type { Gap, Rooms } from '../../render/doorways';
import { MIRROR_SEES } from './mirror';

/**
 * 307 and its corridor for doorways.ts, in the widened flat's metres (scene.ts, widenFlat). The flat's doors stand open
 * for good; the bathroom's can be found shut once, which only hides more.
 */
type Room = 'hall' | 'living' | 'bed' | 'bath' | 'street';
const FRONT: Gap = { axis: 'x', at: -1.1, from: 2.5, to: 3.5 };
const DIVIDER: Gap = { axis: 'z', at: 1.0, from: -3.4, to: -2.5 };
const BATH: Gap = { axis: 'x', at: -8.0, from: 2.5, to: 3.3 };
const WINDOW: Gap = { axis: 'z', at: -3.0, from: -8.6, to: -7.2 };
/** Everything hangs off the living room, but the street, which is past the bedroom. */
const TO_LIVING: Record<Room, Gap[]> = { hall: [FRONT], living: [], bed: [DIVIDER], bath: [BATH], street: [WINDOW, DIVIDER] };

const RECT: [Room, number, number, number, number][] = [
  ['hall', -1.1, 99, -99, 99],
  ['bed', -10.2, -1.1, -3.0, 1.0],
  ['bath', -10.2, -8.0, 1.0, 3.6],
  ['living', -8.0, -1.1, 1.0, 7.0],
  ['living', -10.2, -8.0, 3.6, 7.0],
  ['street', -99, -1.1, -99, -3.0],
];

export const FLAT_ROOMS: Rooms = {
  of: (b) => RECT.filter(([, x0, x1, z0, z1]) => b.max.x > x0 && b.min.x < x1 && b.max.z > z0 && b.min.z < z1).map(([r]) => r),
  eye: (p) => RECT.find(([, x0, x1, z0, z1]) => p.x >= x0 && p.x < x1 && p.z >= z0 && p.z < z1)?.[0] ?? null,
  ways(from, to) {
    const a = TO_LIVING[from as Room];
    const b = TO_LIVING[to as Room];
    // the gaps both have are not gone through (bedroom to street: only the window)
    return [[...a.filter((g) => !b.includes(g)), ...b.filter((g) => !a.includes(g))]];
  },
  stays: (e, b) => e.x < -7.5 && e.z > 0.9 && b.intersectsBox(MIRROR_SEES),
};

/** The street behind the bedroom window: its panorama is far wider than the window, but only the window shows it. */
export const STREET_ROOMS: Rooms = { ...FLAT_ROOMS, of: (_b: THREE.Box3) => ['street'], stays: undefined };
