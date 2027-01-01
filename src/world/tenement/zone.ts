import * as THREE from 'three';
import type { Quality } from '../../systems/settings';
import { gatherPictures, mergeLevel } from '../../game/mergeLevel';
import type { Zone } from '../world';
import { Person } from '../millScene';
import { HallChair } from './hallChair';
import type { Flat307 } from './flat307';
import { behindWalls } from './flatLight';
import { Storeys } from './storeys';
import { buildTenement, type TenementBuild } from './build';
import { FLOOR_IDS, LEVELS, type FloorId } from './plan';
import { isUnitKey, type DoorTable } from './units';

/** What a chapter asks of the building: the storeys built so far that it uses, and the doors it finds wedged open. */
export interface TenementZoneOpts {
  floors: FloorId[];
  /** Door ids (`<floor>:<door>`, e.g. '1F:stair') standing open in this chapter. */
  open?: string[];
  /** Both lifts out of order (contents.ts TenementContents.liftsOut). */
  liftsOut: boolean;
  /** Units and doors standing open in this ACT (units.ts); every other door locked. */
  doors?: DoorTable;
  /** Morning: daylight in the windows and, above ground, in the air (CHAPTER 02 ACT 04). */
  day?: boolean;
  /** B1's workshop and electrical room, with the caretaker in them (basement.ts). */
  basement?: boolean;
  /** The old guard in his chair in 1F's booth (the night of the case). */
  guard?: boolean;
  /** The unit whose door opens on its chain ('306'). */
  ajar?: string;
  /** Storeys without power: dead corridor tubes, no television behind a door (the night of the case: 3F). */
  dark?: FloorId[];
  /** The chair by 307 (hallChair.ts). */
  chair?: boolean;
  /** 307 itself, put up beforehand (flat307.ts): the ACT that goes in there makes it (Act.prepare). */
  flat?: Flat307;
  /** Doors that open while they are watched ('B1:stair'): drawn for themselves. */
  live?: string[];
}

/** Storeys drawn round the eye: its own, and one above and one below (the stairwell is always drawn). */
const NEAR = 1;

/**
 * The WEST TENEMENTS building as the world's 'building' zone (buildWorld's second argument): the storeys asked for
 * and the stairwell (B1 to the roof), merged for drawing, with a faint fill light, in the scene, hidden until shown.
 * Background and fog are the dark interior the walk in has always used (0x030404, fog 0x050606 at 0.06).
 */
export function buildTenementZone(scene: THREE.Scene, quality: Quality, opts: TenementZoneOpts): { zone: Zone; build: TenementBuild } {
  const tb = buildTenement({ floors: opts.floors, shadows: quality !== 'low', stair: true, liftsOut: opts.liftsOut, doors: opts.doors, day: opts.day, basement: opts.basement, ajar: opts.ajar, flat: !!opts.flat, dark: opts.dark });
  for (const id of opts.open ?? []) tb.propOpen(id);
  for (const [key, st] of Object.entries(opts.doors ?? {})) if (st === 'open') tb.propOpen(isUnitKey(key) ? (tb.units[key] ?? '') : key);
  const fill = new THREE.HemisphereLight(0x8a90a0, 0x1a1714, 0.35);
  if (opts.day) {
    fill.color.set(0xaeb8bf);
    fill.groundColor.set(0x4a4743);
  }
  tb.L.root.add(fill);
  const apart = new Set([...(opts.live ?? []), ...(opts.ajar ? [tb.units[opts.ajar]] : [])]);
  // (2026-12-26, less lag) no door of the building moves in the game: those standing open were turned just above, the
  // rest are locked. Their parts join the storey's own and are merged with it (eight draw calls a door until now, on
  // three storeys at once). An ACT that opens one while it is watched has to leave that door out here
  for (const d of tb.doors) for (const l of d.leaves) {
    if (apart.has(d.id)) continue;
    l.g.parent!.updateWorldMatrix(true, false);
    l.g.updateMatrixWorld(true);
    for (const c of [...l.g.children]) if ((c as THREE.Mesh).isMesh && !c.children.length) l.g.parent!.attach(c);
  }
  const keep = Object.values(tb.anchors);
  // (2026-12-26, less lag) the door numbers and signs on one sheet: one material, not one each
  gatherPictures(tb.L.root, (d) => tb.L.track(d));
  mergeLevel(tb.L.root, keep, (g) => tb.L.track(g), true, true);
  // the caretaker, in B1's own group: drawn with it
  const walt = !__DEMO__ && opts.basement ? new Person(tb.L, 'walt.glb', 5) : null;
  if (walt) {
    walt.reach = 0.95; // bent over his bench, he has to lift his head to look at someone
    tb.floors.B1!.add(walt.group);
  }
  // the lobby's guard, seated at his desk behind the glass (룡 2026-12-28)
  const guard = opts.guard && tb.floors['1F'] ? new Person(tb.L, 'guard.glb', 5) : null;
  if (guard) {
    const at = tb.anchors.guardSeat;
    guard.reach = 0.9; // bent over his papers: he has to lift his head to look at someone
    guard.group.position.set(at.position.x, at.position.y - 0.5, at.position.z);
    guard.group.rotation.y = at.rotation.y;
    tb.floors['1F']!.add(guard.group);
  }
  const chair = !__DEMO__ && opts.chair && tb.floors['3F'] ? new HallChair(tb.L, tb.floors['3F']) : undefined;
  const flat = __DEMO__ ? undefined : opts.flat;
  if (flat) {
    // the corridor's lamps stop at its walls, and its own do (flatLight.ts)
    tb.floors['3F']!.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) for (const x of [m.material].flat()) if ((x as THREE.MeshStandardMaterial).isMeshStandardMaterial) behindWalls(x, flat.light);
    });
    tb.floors['3F']!.add(flat.group);
    flat.joined(tb.L.colliders);
    tb.L.surfaces.unshift(...flat.surfaces);
    Object.assign(tb.anchors, flat.anchors);
    tb.L.track(flat);
  }
  tb.L.root.visible = false;
  scene.add(tb.L.root);
  // the storeys in view differ in how many lamps they have; dark ones make up the number, so it is the same everywhere. A
  // changed number has every shader of the building made again: the game stopped on the stairs (2026-12-24)
  const lampsOf = (g?: THREE.Object3D): number => {
    let n = 0;
    g?.traverse((o) => void ((o as THREE.PointLight).isPointLight && n++));
    return n;
  };
  const lampsAt = FLOOR_IDS.map((_, here) => FLOOR_IDS.reduce((n, f, i) => n + (Math.abs(i - here) <= NEAR ? lampsOf(tb.floors[f]) : 0), 0));
  const most = Math.max(...lampsAt);
  const spares = Array.from({ length: most }, () => {
    const p = new THREE.PointLight(0, 0, 0.01);
    p.position.y = -500;
    tb.L.root.add(p);
    return p;
  });
  const storeys = new Storeys(tb.floors, tb.L.root.getObjectByName('stair'));
  const zone: Zone = {
    id: 'building',
    L: tb.L,
    floorAt: tb.floorAt,
    anchors: tb.anchors,
    people: walt ? { walt: walt.group } : {},
    building: tb,
    walt: walt ?? undefined,
    guard: guard ?? undefined,
    chair,
    flat,
    bg: 0x030404,
    fog: opts.day ? 0x2a2e30 : 0x050606,
    fogDensity: opts.day ? 0.022 : 0.06,
    update: (dt, t, eye) => {
      // draw only the storeys round the eye (2026-12-20): each storey is its own group (merging keeps to it), so
      // hiding one takes its walls, doors and lights out of the frame
      const here = Math.round((eye.y - 1.6 - LEVELS.B1) / 3);
      FLOOR_IDS.forEach((f, i) => {
        const g = tb.floors[f];
        if (g) g.visible = Math.abs(i - here) <= NEAR;
      });
      storeys.update(eye);
      flat?.update(dt, eye);
      const short = most - (lampsAt[here] ?? 0);
      spares.forEach((p, i) => (p.visible = i < short));
      // by day some of it reaches the corridors; the basement keeps its lamps only
      if (opts.day) fill.intensity = 0.3 + 4.5 * THREE.MathUtils.clamp((eye.y - 0.2) / 1.6, 0, 1);
      walt?.update(dt);
      if (tb.floors['1F']?.visible) guard?.update(dt);
      tb.update(dt, t);
    },
  };
  return { zone, build: tb };
}
