import * as THREE from 'three';
import type { Quality } from '../../systems/settings';
import { mergeLevel } from '../../game/mergeLevel';
import type { Zone } from '../world';
import { buildTenement, type TenementBuild } from './build';
import type { FloorId } from './plan';

/** What a chapter asks of the building: the storeys built so far that it uses, and the doors it finds wedged open. */
export interface TenementZoneOpts {
  floors: FloorId[];
  /** Door ids (`<floor>:<door>`, e.g. '1F:stair') standing open in this chapter. */
  open?: string[];
  /** Both lifts out of order (contents.ts TenementContents.liftsOut). */
  liftsOut: boolean;
}

/**
 * The WEST TENEMENTS building as the world's 'building' zone (buildWorld's second argument): the storeys asked for
 * and the stairwell (B1 to the roof), merged for drawing, with a faint fill light, in the scene, hidden until shown.
 * Background and fog are the dark interior the walk in has always used (0x030404, fog 0x050606 at 0.06).
 */
export function buildTenementZone(scene: THREE.Scene, quality: Quality, opts: TenementZoneOpts): { zone: Zone; build: TenementBuild } {
  const tb = buildTenement({ floors: opts.floors, shadows: quality !== 'low', stair: true, liftsOut: opts.liftsOut });
  for (const id of opts.open ?? []) tb.propOpen(id);
  tb.L.root.add(new THREE.HemisphereLight(0x8a90a0, 0x1a1714, 0.35));
  const keep = [...tb.doors.flatMap((d) => d.leaves.map((l) => l.g)), ...Object.values(tb.anchors)];
  mergeLevel(tb.L.root, keep, (g) => tb.L.track(g));
  tb.L.root.visible = false;
  scene.add(tb.L.root);
  const zone: Zone = {
    id: 'building',
    L: tb.L,
    floorAt: tb.floorAt,
    anchors: tb.anchors,
    people: {},
    bg: 0x030404,
    fog: 0x050606,
    fogDensity: 0.06,
    update: (dt, t) => tb.update(dt, t),
  };
  return { zone, build: tb };
}
