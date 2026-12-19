import * as THREE from 'three';
import { LevelBuilder } from '../../game/level';
import type { Quality } from '../../systems/settings';
import { concreteTexture, tileTexture } from '../../render/textures';
import { plainPaint } from '../ch01/props';
import { sign } from '../../world/kit';
import type { Zone } from '../../world/world';
import { lobbyBoard } from './lobbyBoard';

/**
 * CHAPTER 02's older West Tenements stairwell (4F -> 1F) and ground-floor lobby, in CHAPTER 02's own coordinates, and
 * where CHAPTER 02's checkpoints stand. Kept as it was until CHAPTER 02 is rebuilt on the shared building
 * (world/tenement); not a reference for new work. Moved out of chapters/ch02/world.ts unchanged (2026-12-18).
 */

export interface FloorPatch {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: (x: number, z: number) => number;
}

const RISE = 1.5 / 9;
const RUN = 2.8 / 9;

/** The building's floor heights. */
export const FLOOR_Y = { f1: 0, f2: 3, f3: 6, f4: 9 };
/** Where each zone starts (x, z, yaw, floor height). */
export const SPOTS = {
  stairs: { x: 1.2, z: 0.75, yaw: Math.PI, y: FLOOR_Y.f3 },
  lobby: { x: -5.4, z: 1.2, yaw: Math.PI / 2, y: 0 },
  // the street zone turned round into the building's coordinates (design v2.6, 9): out of the main door, and by Ellis's car
  street: { x: -19.45, z: 11.4, yaw: 0, y: 0 },
  streetCar: { x: -23.85, z: -6.65, yaw: 0, y: 0 },
  car: { x: 0.38, z: 0.22, yaw: 0, y: -0.47 },
  station: { x: 4.6, z: 15.2, yaw: 0, y: 0 },
  office: { x: 3.4, z: -8.6, yaw: 0, y: 0 },
  submitted: { x: 0, z: -18.5, yaw: 0, y: 0 },
};

function patchFloor(patches: FloorPatch[], tol = 0.75): (x: number, z: number, y: number) => number | null {
  return (x, z, y) => {
    let best: number | null = null;
    let bd = Infinity;
    for (const p of patches) {
      if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue;
      const py = p.y(x, z);
      const d = Math.abs(py - y);
      if (d < bd) {
        bd = d;
        best = py;
      }
    }
    return best !== null && bd <= tol ? best : null;
  };
}

export function buildBuilding(scene: THREE.Scene, quality: Quality): Zone {
  const L = new LevelBuilder();
  let doorTick: (dt: number, eye: THREE.Vector3) => void = () => {};
  L.castShadows = quality !== 'low';
  scene.add(L.root);
  const anchors: Record<string, THREE.Object3D> = {};
  const people: Record<string, THREE.Group> = {};

  const wallMat = L.mat({ map: concreteTexture(2, 3, 31), roughness: 0.95 });
  const lowerWall = L.mat({ map: plainPaint(L, '#4d5a52', 5, 2, 1), roughness: 0.9 });
  const stepMat = L.mat({ map: concreteTexture(1, 1, 17), roughness: 0.9 });
  const edge = L.mat({ color: 0x2b2b29, roughness: 0.6, metalness: 0.3 });
  const rail = L.mat({ color: 0x3a2d22, roughness: 0.6 });
  const iron = L.mat({ color: 0x1d1f1f, roughness: 0.5, metalness: 0.6 });
  const doorMat = L.mat({ color: 0x41382c, roughness: 0.75 });
  const lobbyFloor = L.mat({ map: tileTexture(4, 4, 9), roughness: 0.6 });
  const lobbyWall = L.mat({ map: plainPaint(L, '#7a7d6f', 8, 3, 1), roughness: 0.92 });
  const ceilMat = L.mat({ map: plainPaint(L, '#55574f', 12, 3, 3), roughness: 1 });

  // four storeys, every one 3 m with the same flights (2026-12-16, user request: the building has a 4th floor)
  const TOP = 12;
  // the lobby's ceiling height (moved up here from the lobby section so the shaft walls can split at it)
  const LH = 3.2;
  // shaft walls (x 0..4.4, z 0..6), one tall slab each, the lobby opening cut at the bottom of the west wall
  L.wall(4.4, 0, 4.4, 6, TOP, wallMat);
  L.wall(0, 6, 4.4, 6, TOP, wallMat);
  // the shaft's west wall between the lobby's wall (z 1.6..5, up to the lobby ceiling LH) is split at LH: two solid
  // faces in the same plane flicker (z-fight), so the shaft starts above the lobby's ceiling there (2026-12-16, user report)
  L.wall(0, 5, 0, 6, TOP, wallMat);
  L.wall(0, 1.6, 0, 5, TOP - LH, wallMat, 0.14, LH);
  L.wall(0, 0, 0, 1.6, TOP - 2.3, wallMat, 0.14, 2.3);
  // north wall with a door on each floor (x 0.7 .. 1.7)
  for (const F of [0, 3, 6, 9]) {
    L.wall(0, 0, 0.7, 0, 3, wallMat, 0.14, F);
    L.wall(1.7, 0, 4.4, 0, 3, wallMat, 0.14, F);
    L.wall(0.7, 0, 1.7, 0, 0.9, wallMat, 0.14, F + 2.1);
  }
  L.plane(0, 0, 4.4, 6, TOP, ceilMat, true);
  // painted lower band on the shaft walls, per floor
  // the east wall's band follows the floor it stands on, one unbroken strip (2026-12-16, user photo: it was flat per
  // floor and broke off where the flight goes down): flat along each floor landing (z 0..1.6), sloping down with the
  // flight (z 1.6..4.4, 1.5 m drop), flat again along the mid landing (z 4.4..6)
  const BAND = 1.1;
  /** A slab along a flight (z 1.6..4.4), h tall: at z 1.6 its foot is at y16, at z 4.4 at y44 (1.5 m apart). */
  const sloped = (x0: number, x1: number, y16: number, y44: number, h: number, mat: THREE.Material, shadow = false) => {
    const lo = Math.min(y16, y44);
    const s = L.box([x0, lo, 1.6], [x1, lo + 1.5 + h, 4.4], mat, { shadow });
    const pos = (s.geometry as THREE.BufferGeometry).attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      // the end whose foot is the higher one: lift its foot; the other end: drop its top
      const high = (pos.getZ(i) < 0) === (y16 > y44);
      if (high && pos.getY(i) < 0) pos.setY(i, pos.getY(i) + 1.5);
      if (!high && pos.getY(i) > 0) pos.setY(i, pos.getY(i) - 1.5);
    }
    pos.needsUpdate = true;
    s.geometry.computeVertexNormals();
    return s;
  };
  const slopeBand = (x0: number, x1: number, y16: number, y44: number) => sloped(x0, x1, y16, y44, BAND, lowerWall);
  // and on the north wall (inner face z 0.07), either side of each floor's door (x 0.7..1.7): the band now goes
  // all the way round the shaft (2026-12-16, user request)
  for (const F of [0, 3, 6, 9]) {
    L.box([0.07, F, 0.07], [0.7, F + BAND, 0.11], lowerWall, { shadow: false });
    L.box([1.7, F, 0.07], [4.33, F + BAND, 0.11], lowerWall, { shadow: false });
  }
  for (const F of [0, 3, 6, 9]) {
    L.box([4.32, F, 0], [4.36, F + BAND, 1.6], lowerWall, { shadow: false });
    if (F === 0) continue;
    slopeBand(4.32, 4.36, F, F - 1.5);
    L.box([4.32, F - 1.5, 4.4], [4.36, F - 1.5 + BAND, 6], lowerWall, { shadow: false });
  }
  // the west wall (inner face x 0.07) the same way, along the flights that climb from each floor to the mid landing
  // above it (2026-12-16, user photo: this wall had no band at all). The ground floor's landing there is the lobby
  // opening, so the flat landing pieces run from 2F up.
  for (const F of [0, 3, 6, 9]) {
    if (F > 0) L.box([0.07, F, 0], [0.11, F + BAND, 1.6], lowerWall, { shadow: false });
    if (F === 9) continue;
    slopeBand(0.07, 0.11, F, F + 1.5);
    L.box([0.07, F + 1.5, 4.4], [0.11, F + 1.5 + BAND, 5.89], lowerWall, { shadow: false });
  }
  // the back wall (z 6) is met by the mid landings, not the floors: its band runs at their height, so it no longer
  // cuts across the landing windows (2026-12-16, user photo)
  for (const y of [0, 1.5, 4.5, 7.5]) L.box([0, y, 5.89], [4.4, y + 1.1, 5.93], lowerWall, { shadow: false });

  const patches: FloorPatch[] = [];
  const landing = (F: number, minX: number) => {
    L.box([0, F - 0.22, 0], [4.4, F, 1.6], stepMat);
    patches.push({ minX, maxX: 4.4, minZ: 0, maxZ: 1.6, y: () => F });
  };
  const mid = (y: number) => {
    L.box([0, y - 0.22, 4.4], [4.4, y, 6], stepMat);
    patches.push({ minX: 0.3, maxX: 4.4, minZ: 4.4, maxZ: 6, y: () => y });
  };
  // flight A: from a floor landing down (+z) to the mid landing, east half
  const flightA = (F: number) => {
    for (let i = 0; i < 9; i++) {
      const z0 = 1.6 + i * RUN;
      const top = F - (i + 1) * RISE;
      L.box([2.3, top - 0.32, z0], [4.4, top, z0 + RUN], stepMat);
      L.box([2.3, top - 0.01, z0], [4.4, top + 0.005, z0 + 0.035], edge, { shadow: false });
    }
    // a smooth sloped slab under the steps, so from below the flight reads as one soffit, not a staircase of box
    // bottoms (2026-12-16, user request). Its foot runs 0.42 m under the nosing line, below every step's bottom.
    sloped(2.3, 4.4, F - RISE - 0.42, F - RISE - 1.92, 0.22, stepMat, true);
    patches.push({ minX: 2.3, maxX: 4.4, minZ: 1.6, maxZ: 4.4, y: (_x, z) => F - (1.5 * (z - 1.6)) / 2.8 });
  };
  // flight B: from the mid landing down (-z) to the next floor, west half
  const flightB = (F: number) => {
    for (let i = 0; i < 9; i++) {
      const z1 = 4.4 - i * RUN;
      const top = F - 1.5 - (i + 1) * RISE;
      L.box([0, top - 0.32, z1 - RUN], [2.1, top, z1], stepMat);
      L.box([0, top - 0.01, z1 - 0.035], [2.1, top + 0.005, z1], edge, { shadow: false });
    }
    sloped(0, 2.1, F - 3 - RISE - 0.42, F - 1.5 - RISE - 0.42, 0.22, stepMat, true);
    patches.push({ minX: 0.3, maxX: 2.1, minZ: 1.6, maxZ: 4.4, y: (_x, z) => F - 3 + (1.5 * (z - 1.6)) / 2.8 });
  };
  landing(9, 0.33);
  landing(6, 0.33);
  landing(3, 0.33);
  landing(0, 0);
  mid(7.5);
  mid(4.5);
  mid(1.5);
  flightA(9);
  flightA(6);
  flightA(3);
  flightB(9);
  flightB(6);
  flightB(3);
  // the divider between the flights, and its rail
  // at the 4F landing its top is level with the landing rail's top (9.98), so the two meet at one height
  // full height up to the 3F landing; above it, between the flights to 4F, its top runs down the slope of the upper
  // flight (9.98 at the 4F landing, 1.5 m lower at the mid landing), so no flat edge hangs over the stairs (2026-12-16,
  // user photo)
  L.box([2.1, -0.2, 1.6], [2.3, 6, 4.4], wallMat, { collide: true });
  {
    const top = L.box([2.1, 6, 1.6], [2.3, 9.98, 4.4], wallMat);
    const pos = (top.geometry as THREE.BufferGeometry).attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0 && pos.getZ(i) > 0) pos.setY(i, pos.getY(i) - 1.5);
    pos.needsUpdate = true;
    top.geometry.computeVertexNormals();
  }
  // the handrails on the divider's faces; the top pair has none, the sloped top is its rail
  for (const F of [6, 3]) {
    const r = L.box([2.12, F + 0.62, 1.6], [2.28, F + 0.7, 4.4], rail, { shadow: false });
    r.rotation.x = Math.atan2(1.5, 2.8);
    r.position.y = F - 0.75 + 0.95;
  }
  // the top landing (4F) edge over the flight below: a rail. 3F has none now: its flight goes on up
  // a low wall of the divider's own concrete and thickness (0.2 m), not iron and wood (2026-12-16, user request)
  // from the west wall's face (x 0.07) across the divider's end (to x 2.3), standing on the landing slab's edge
  // (z 1.4..1.6, flush with the divider's start) and running down over the slab's own edge, so no gap shows at either
  // end or under it and the two walls meet in one corner (2026-12-16, user photo)
  L.box([0.07, 9 - 0.22, 1.4], [2.3, 9.98, 1.6], wallMat);

  // floor doors: 3F is the scene's corridor (closed behind him), 2F a wired-glass door with a lit hallway beyond
  const door = (F: number, glass: boolean, id: string) => {
    const leaf = L.box([0.72, F, -0.06], [1.68, F + 2.08, -0.02], doorMat);
    if (glass) {
      const lit = L.track(new THREE.MeshBasicMaterial({ color: 0x9aa58f }));
      const pane = L.box([1.0, F + 1.2, -0.015], [1.4, F + 1.8, -0.005], lit, { shadow: false });
      pane.userData.noRay = true;
      // wire mesh over the pane
      const wire = sign(L, '', 0.4, 0.6, { bg: 'rgba(0,0,0,0)' });
      wire.position.set(1.2, F + 1.5, 0);
      L.root.add(wire);
    }
    const handle = L.box([1.52, F + 0.98, 0.0], [1.6, F + 1.02, 0.06], iron, { shadow: false });
    handle.userData.noRay = true;
    anchors[id] = L.proxy([1.2, F + 1.05, 0.05], [1.0, 2.1, 0.12]);
    return leaf;
  };
  door(9, false, 'door4f');
  door(6, false, 'door3f');
  door(3, true, 'door2f');
  const n4 = sign(L, '4', 0.32, 0.32, { bg: '#24302a', fg: '#c9cdb8' });
  n4.position.set(2.2, 11.1, 0.08);
  L.root.add(n4);
  const n3 = sign(L, '3', 0.32, 0.32, { bg: '#24302a', fg: '#c9cdb8' });
  n3.position.set(2.2, 8.1, 0.08);
  L.root.add(n3);
  const n2 = sign(L, '2', 0.32, 0.32, { bg: '#24302a', fg: '#c9cdb8' });
  n2.position.set(2.2, 5.1, 0.08);
  L.root.add(n2);
  const n1 = sign(L, '1 — LOBBY', 0.9, 0.3, { bg: '#24302a', fg: '#c9cdb8' });
  n1.position.set(2.6, 2.4, 0.08);
  L.root.add(n1);

  // small windows on the mid landings: night and snow
  // the pane stands 5 cm proud of the wall face (z 5.93), not 1 cm, so the two no longer flicker through each other
  // in stripes from a distance; a frame on all four sides and a sill under it (2026-12-16, user photo)
  for (const y of [7.5, 4.5, 1.5]) {
    const night = L.track(new THREE.MeshBasicMaterial({ color: 0x0e1622 }));
    const w = L.box([1.4, y + 1.2, 5.88], [3.0, y + 2.0, 5.9], night, { shadow: false });
    w.userData.noRay = true;
    L.box([1.34, y + 1.14, 5.86], [3.06, y + 1.2, 5.93], edge, { shadow: false });
    L.box([1.34, y + 2.0, 5.87], [3.06, y + 2.05, 5.93], edge, { shadow: false });
    L.box([1.34, y + 1.2, 5.87], [1.4, y + 2.0, 5.93], edge, { shadow: false });
    L.box([3.0, y + 1.2, 5.87], [3.06, y + 2.0, 5.93], edge, { shadow: false });
  }

  // wall lamps: 3F's is dead, the 3F-2F mid landing flickers, the rest work
  const lamps: { light: THREE.PointLight; base: number; flicker: boolean; mat: THREE.MeshBasicMaterial }[] = [];
  const lamp = (x: number, y: number, z: number, on: boolean, flicker = false) => {
    const mat = L.track(new THREE.MeshBasicMaterial({ color: on ? 0xe8dcc0 : 0x262421 }));
    const m = L.box([x - 0.16, y - 0.07, z - 0.05], [x + 0.16, y + 0.07, z + 0.05], mat, { shadow: false });
    m.userData.noRay = true;
    if (!on) return;
    const light = new THREE.PointLight(0xe9dcbf, 4.2, 7.5, 1.6);
    light.position.set(x, y - 0.15, z > 3 ? z - 0.3 : z + 0.3);
    L.root.add(light);
    lamps.push({ light, base: 4.2, flicker, mat });
  };
  lamp(2.6, 9 + 2.4, 0.08, true);
  lamp(2.2, 7.5 + 2.2, 5.88, true);
  lamp(2.6, 6 + 2.4, 0.08, false);

  // ---- basement B1 (2026-12-16, user request): under the stair void, reached by a down-stair from the 1F landing.
  // Hall x 0..4.4, z 4.4..6 at y -3 (under the mid landing), a 10-step stair in the east void (x 2.3..4.4, z 1.6..4.4),
  // and the elevator (below) in the hall's back corner, beside the stair foot.
  const B1 = -3;
  const B1_RISE = -B1 / 10; // 0.3 m per step
  const B1_RUN = 2.8 / 10;
  const concreteDark = L.mat({ color: 0x3a3d3b, roughness: 0.95 });
  const basementStair = (): void => {
    for (let i = 0; i < 10; i++) {
      const z0 = 1.6 + i * B1_RUN;
      const top = -(i + 1) * B1_RISE;
      L.box([2.3, top - 0.3, z0], [4.4, top, z0 + B1_RUN], stepMat);
      L.box([2.3, top - 0.01, z0], [4.4, top + 0.005, z0 + 0.035], edge, { shadow: false });
    }
    patches.push({ minX: 2.3, maxX: 4.4, minZ: 1.6, maxZ: 4.4, y: (_x, z) => (B1 * (z - 1.6)) / 2.8 });
  };
  basementStair();
  // the stair's west side (the divider down to the basement floor) and its east wall
  L.box([2.1, B1, 1.6], [2.3, -0.2, 4.4], wallMat, { collide: true });
  L.wall(4.4, 1.6, 4.4, 4.4, -B1, wallMat, 0.14, B1);
  // solid footing under the flight B side (no void beside the basement stair)
  // no collider: colliders have no height, so a collide box here would stop the player at the foot of flight B
  L.box([0, B1, 1.6], [2.1, -0.3, 4.4], wallMat, { shadow: false });
  // hall: floor, ceiling (the underside of the mid landing's void), walls
  L.plane(0, 4.4, 4.4, 6, B1, concreteDark);
  L.wall(0, 4.4, 0, 6, -B1, wallMat, 0.14, B1);
  L.wall(4.4, 4.4, 4.4, 6, -B1, wallMat, 0.14, B1);
  L.wall(0, 6, 4.4, 6, -B1, wallMat, 0.14, B1);
  patches.push({ minX: 0, maxX: 4.4, minZ: 4.4, maxZ: 6, y: () => B1 });
  // ---- elevator, B1 (2026-12-16, user request): a real lift set in the hall's back corner, its doors facing the stair's
  // foot and the waiting space. The shaft is built out from the back wall (z 5.45..5.93), so the doors stand clear of
  // the wall face and read from the stair. The doors stay shut: the lift does not run yet (no call or floor change).
  // Group 'elevator_b1' holds every part; a Blender model can replace the group's children, keeping the door plane
  // (z 5.45) and the floor line (y -3) where they are. Colliders are the shaft's footprint, so the doors block the way.
  {
    const elev = new THREE.Group();
    elev.name = 'elevator_b1';
    L.root.add(elev);
    const shaftMat = L.mat({ color: 0x5a5d5c, roughness: 0.85 });
    const steel = L.mat({ color: 0x9aa09e, roughness: 0.35, metalness: 0.7 });
    const doorMat = L.mat({ color: 0xa9adab, roughness: 0.3, metalness: 0.85 });
    const dark = L.mat({ color: 0x1d1f1e, roughness: 0.5, metalness: 0.4 });
    const DZ = 5.45; // door plane, facing the lobby of the hall
    const SX0 = 0.9;
    const SX1 = 2.8;
    const DX0 = 1.35;
    const DX1 = 2.35;
    const TOP = -0.8; // door head: 2.2 m above the floor (y -3)
    // the shaft: a solid block with the door opening cut into its front face
    L.box([SX0, B1, DZ], [DX0, -0.4, 5.93], shaftMat, { parent: elev });
    L.box([DX1, B1, DZ], [SX1, -0.4, 5.93], shaftMat, { parent: elev });
    L.box([DX0, TOP, DZ], [DX1, -0.4, 5.93], shaftMat, { parent: elev });
    L.box([SX0, -0.4, DZ], [SX1, -0.34, 5.93], shaftMat, { parent: elev, shadow: false });
    L.colliders.push({ minX: SX0, maxX: SX1, minZ: DZ, maxZ: 5.93 });
    // steel door frame, standing proud of the shaft face
    L.box([DX0 - 0.08, B1, DZ - 0.05], [DX0, TOP, DZ], steel, { parent: elev });
    L.box([DX1, B1, DZ - 0.05], [DX1 + 0.08, TOP, DZ], steel, { parent: elev });
    L.box([DX0 - 0.08, TOP, DZ - 0.05], [DX1 + 0.08, TOP + 0.1, DZ], steel, { parent: elev });
    // the two closed door leaves, with the seam between them
    L.box([DX0, B1 + 0.01, DZ - 0.03], [1.845, TOP - 0.02, DZ], doorMat, { parent: elev });
    L.box([1.855, B1 + 0.01, DZ - 0.03], [DX1, TOP - 0.02, DZ], doorMat, { parent: elev });
    L.box([1.845, B1, DZ - 0.035], [1.855, TOP, DZ - 0.02], dark, { parent: elev, shadow: false });
    // floor indicator above the door head, lit
    const indicator = L.mat({ color: 0x0a0a0a, emissive: 0xffa040, emissiveIntensity: 0.7, roughness: 0.6 });
    L.box([1.75, TOP + 0.12, DZ - 0.05], [1.95, TOP + 0.22, DZ - 0.04], indicator, { parent: elev, shadow: false });
    // call panel on the right jamb: UP and DOWN
    L.box([2.48, -1.9, DZ - 0.01], [2.62, -1.2, DZ + 0.01], dark, { parent: elev, shadow: false });
    const callBtn = L.mat({ color: 0xc9a050, emissive: 0x3a2a08, roughness: 0.5 });
    L.box([2.52, -1.48, DZ + 0.01], [2.58, -1.4, DZ + 0.03], callBtn, { parent: elev, shadow: false });
    L.box([2.52, -1.68, DZ + 0.01], [2.58, -1.6, DZ + 0.03], callBtn, { parent: elev, shadow: false });
    // a light over the waiting space in front of the doors
    lamp(1.85, -0.5, 4.95, true);
  }
  lamp(3.6, -2.5, 2.8, true);

  lamp(2.2, 4.5 + 2.2, 5.88, true, true);
  lamp(2.6, 3 + 2.4, 0.08, true);
  lamp(2.2, 1.5 + 2.2, 5.88, true);
  lamp(2.6, 0 + 2.4, 0.08, true);

  // ---------------------------------------------------------------- lobby (x -8..0, z -2..5)
  L.plane(-8, -2, 0, 5, 0, lobbyFloor);
  L.plane(-8, -2, 0, 5, LH, ceilMat, true);
  L.surface(-8, 0, -2, 5, 'tile');
  L.surface(0, 4.4, 0, 6, 'concrete');
  L.wall(-8, -2, 0, -2, LH, lobbyWall);
  // the lobby's south wall is whole: the basement is not reached from the apartment lobby (2026-12-16, user request)
  L.wall(-8, 5, 0, 5, LH, lobbyWall);
  L.wall(0, -2, 0, 0, LH, lobbyWall);
  L.wall(0, 1.6, 0, 5, LH, lobbyWall);
  L.wall(-8, -2, -8, 5, LH, lobbyWall);
  for (const [a, b] of [
    [-2, 5],
  ]) {
    L.box([-7.96, 0, a], [-7.92, 1.0, b], lowerWall, { shadow: false });
    // the south wall's lower band is gone: the notice board takes that wall (2026-12-16, user request)
  }
  patches.push({ minX: -8, maxX: 0.0001, minZ: -2, maxZ: 5, y: () => 0 });

  // front door: double, glass upper panes showing the street (west wall, z 0.6 .. 2.2)
  const night = L.track(new THREE.MeshBasicMaterial({ color: 0x18222c }));
  for (const [z0, z1] of [
    [0.6, 1.38],
    [1.42, 2.2],
  ]) {
    L.box([-7.95, 0, z0], [-7.9, 2.2, z1], doorMat, { shadow: false });
    const p = L.box([-7.9, 1.1, z0 + 0.12], [-7.88, 2.0, z1 - 0.12], night, { shadow: false });
    p.userData.noRay = true;
  }
  anchors.front = L.proxy([-7.85, 1.1, 1.4], [0.12, 2.2, 1.6]);
  const exit = sign(L, 'EXIT', 0.5, 0.18, { bg: '#2a0606', fg: '#ff5a43', glow: true });
  exit.rotation.y = Math.PI / 2;
  exit.position.set(-7.88, 2.45, 1.4);
  L.root.add(exit);

  // mailboxes on the north wall (6 x 3), 307 hangs a little open
  const brass = L.mat({ color: 0x6b5a35, roughness: 0.45, metalness: 0.7 });
  const boxFace = L.mat({ color: 0x55513f, roughness: 0.5, metalness: 0.6 });
  L.box([-5.2, 0.85, -2.0], [-2.4, 1.95, -1.82], boxFace, { collide: true });
  const nums = ['101', '102', '103', '104', '105', '106', '201', '202', '203', '204', '205', '206', '301', '302', '303', '305', '306', '307'];
  nums.forEach((n, i) => {
    const col = i % 6;
    const row = Math.floor(i / 6);
    const x0 = -5.15 + col * 0.46;
    const y1 = 1.9 - row * 0.35;
    const open = n === '307';
    const d = L.box([x0, y1 - 0.31, -1.82], [x0 + 0.42, y1, -1.8], brass, { shadow: false });
    if (open) {
      d.rotation.x = -0.35;
      d.position.z += 0.06;
      d.position.y -= 0.02;
      const mail = L.mat({ color: 0xd8d2c0, roughness: 0.9 });
      L.box([x0 + 0.05, y1 - 0.29, -1.9], [x0 + 0.37, y1 - 0.08, -1.83], mail, { shadow: false });
      anchors.mailbox = L.proxy([x0 + 0.21, y1 - 0.15, -1.78], [0.46, 0.36, 0.12]);
    }
    const tag = sign(L, n, 0.16, 0.06, { bg: '#d9d3bf', fg: '#222' });
    tag.position.set(x0 + 0.21, y1 - 0.05, -1.795);
    L.root.add(tag);
  });
  const notice = sign(L, '', 0.6, 0.8, {
    bg: '#cfc8b4',
    fg: '#2b2a26',
    lines: ['NOTICE', 'BOILER CHECK', 'FEB 16', '— SUPT.'],
  });
  notice.position.set(-6.0, 1.55, -1.92);
  L.root.add(notice);
  // the residents' notice board on the south wall, where the basement door was (2026-12-16)
  lobbyBoard(L);


  // the guard booth by the front door (2026-12-16, user request: no officer standing in the lobby). A small dark
  // room in the south-west corner, glass on the lobby side; the guard is only a shape behind the glass, lit from
  // behind by a monitor. A slot under the glass passes papers; the scene log sticks half out of it. The booth is
  // closed: one collider, no way in.
  const wood = L.mat({ color: 0x3a2f24, roughness: 0.7 });
  // the booth's west edge stands just off the lobby's west wall face (x -7.92); at -7.95 its corner sat inside the wall
  // (2026-12-16, user photo: the top left corner clipped the wall)
  const BX0 = -7.9;
  const BX1 = -6.2;
  const BZ0 = 3.0;
  const BZ1 = 4.92;
  const BH = 2.45;
  const boothWall = L.mat({ color: 0x4a4d48, roughness: 0.85 });
  const boothTrim = L.mat({ color: 0x2c2e2b, roughness: 0.6, metalness: 0.3 });
  // ---- the booth shell (2026-12-16, user request: rebuild the counter window from scratch, like an apartment
  // guard room). The front is a solid 0.1 m wall with ONE framed opening in its middle; the glass sits only inside
  // that opening. West and back faces close the booth floor to ceiling; the east face and roof join them.
  // the window opening: 0.8 m wide, centred on the front (booth centre x -7.05), sill at 1.0 m, head at 1.95 m
  const WX0 = -7.45;
  const WX1 = -6.65;
  const WY0 = 1.0;
  const WY1 = 1.95;
  // the talk/paper gap: the lower part of the opening has no glass, the transom bar sits on top of it
  const GAP_TOP = 1.21;
  const FZ = BZ0 + 0.1; // inner face of the front wall
  // the guard's own door, in the east face (toward the lobby), 0.8 m wide, clear of the desk (2026-12-16 brief)
  const DOOR_Z0 = 3.45;
  const DOOR_Z1 = 4.25;
  const DESK_X1 = BX0 + 0.95; // the desk stands against the west wall only, so the east half stays a walkway
  // colliders have no height, so the booth is walled by pieces and the room between them is walkable: the shelf out
  // front, the front, west and back walls, the east wall either side of the doorway, and the desk
  L.colliders.push({ minX: WX0 - 0.12, maxX: WX1 + 0.12, minZ: BZ0 - 0.32, maxZ: BZ0 });
  L.colliders.push({ minX: BX0 - 0.05, maxX: BX1 + 0.1, minZ: BZ0 - 0.02, maxZ: FZ });
  L.colliders.push({ minX: -8, maxX: BX0 + 0.04, minZ: BZ0, maxZ: BZ1 + 0.08 });
  L.colliders.push({ minX: -8, maxX: BX1 + 0.1, minZ: BZ1 - 0.04, maxZ: BZ1 + 0.08 });
  L.colliders.push({ minX: BX1 - 0.04, maxX: BX1 + 0.1, minZ: BZ0, maxZ: DOOR_Z0 });
  L.colliders.push({ minX: BX1 - 0.04, maxX: BX1 + 0.1, minZ: DOOR_Z1, maxZ: BZ1 });
  L.colliders.push({ minX: BX0, maxX: DESK_X1, minZ: BZ1 - 0.62, maxZ: BZ1 - 0.1 });
  // front wall: left and right piers full height, the wall under the sill and over the head of the opening
  L.box([BX0, 0, BZ0], [WX0, BH, FZ], boothWall);
  L.box([WX1, 0, BZ0], [BX1, BH, FZ], boothWall);
  L.box([WX0, 0, BZ0], [WX1, WY0, FZ], boothWall);
  L.box([WX0, WY1, BZ0], [WX1, BH, FZ], boothWall);
  // roof up to the lobby ceiling, east face, west face (between the booth and the lobby's west wall) and back face,
  // all 0.1 m thick except the back (0.08 m, it meets the lobby's back wall at z 5), all floor to ceiling
  L.box([-8, BH, BZ0], [BX1 + 0.1, LH - 0.01, BZ1], boothWall);
  // east face, cut by the guard's door (head at 2.05 m)
  L.box([BX1, 0, BZ0], [BX1 + 0.1, LH - 0.01, DOOR_Z0], boothWall);
  L.box([BX1, 0, DOOR_Z1], [BX1 + 0.1, LH - 0.01, BZ1], boothWall);
  L.box([BX1, 2.05, DOOR_Z0], [BX1 + 0.1, LH - 0.01, DOOR_Z1], boothWall);
  L.box([-8, 0, BZ0], [BX0, LH - 0.01, BZ1 + 0.08], boothWall);
  L.box([-8, 0, BZ1], [BX1 + 0.1, LH - 0.01, BZ1 + 0.08], boothWall);
  // the frame round the opening: a dark casing 5 cm wide on the lobby face, standing 2 cm proud of the wall
  const CW = 0.05;
  L.box([WX0 - CW, WY0, BZ0 - 0.02], [WX0, WY1 + CW, BZ0], boothTrim);
  L.box([WX1, WY0, BZ0 - 0.02], [WX1 + CW, WY1 + CW, BZ0], boothTrim);
  L.box([WX0, WY1, BZ0 - 0.02], [WX1, WY1 + CW, BZ0], boothTrim);
  // the sash inside the opening: a transom bar over the talk gap, mid-depth in the wall, tight to both jambs
  L.box([WX0, GAP_TOP, BZ0 + 0.03], [WX1, GAP_TOP + 0.04, BZ0 + 0.07], boothTrim);
  // the counter shelf under the opening: 1.04 m wide, 0.42 m deep (0.32 m out into the lobby, the rest is the
  // sill through the wall), on two brackets
  const shelfMat = L.mat({ color: 0x8b8a84, roughness: 0.55 });
  const SH = WY0 + 0.03; // shelf top
  L.box([WX0 - 0.12, WY0 - 0.02, BZ0 - 0.32], [WX1 + 0.12, SH, FZ], shelfMat);
  for (const x of [WX0 - 0.06, WX1 + 0.03]) L.box([x, WY0 - 0.2, BZ0 - 0.26], [x + 0.03, WY0 - 0.02, BZ0], boothTrim);
  // and inside: the same shelf carries on through the wall as the guard's receiving counter, 0.36 m deep, same top
  L.box([WX0 - 0.12, WY0 - 0.02, FZ], [WX1 + 0.12, SH, FZ + 0.36], shelfMat);
  for (const x of [WX0 - 0.06, WX1 + 0.03]) L.box([x, WY0 - 0.2, FZ], [x + 0.03, WY0 - 0.02, FZ + 0.3], boothTrim);
  // the glass: a reflection, not a window. Unlit pale streaks over a dark tint, so from the lobby it reads as the
  // lobby's own light on the pane and the room behind stays a dark blur (nobody is modelled in there).
  const glare = document.createElement('canvas');
  glare.width = 256;
  glare.height = 256;
  const gc = glare.getContext('2d')!;
  const base = gc.createLinearGradient(0, 0, 0, 256);
  base.addColorStop(0, '#3a4448');
  base.addColorStop(1, '#151b1e');
  gc.fillStyle = base;
  gc.fillRect(0, 0, 256, 256);
  for (const [x, w, a] of [[40, 46, 0.22], [120, 14, 0.16], [168, 70, 0.12], [-30, 20, 0.1]] as const) {
    const s = gc.createLinearGradient(x, 0, x + w, 0);
    s.addColorStop(0, 'rgba(200,214,218,0)');
    s.addColorStop(0.5, `rgba(200,214,218,${a})`);
    s.addColorStop(1, 'rgba(200,214,218,0)');
    gc.save();
    gc.transform(1, 0, -0.45, 1, 60, 0);
    gc.fillStyle = s;
    gc.fillRect(x, 0, w, 256);
    gc.restore();
  }
  const glareTex = L.track(new THREE.CanvasTexture(glare));
  glareTex.colorSpace = THREE.SRGBColorSpace;
  const glassMat = L.track(new THREE.MeshBasicMaterial({ map: glareTex, transparent: true, opacity: 0.86, depthWrite: false }));
  // one pane, inside the opening only: jamb to jamb, from the transom bar up to the head, no gap at any edge
  {
    const pane = L.box([WX0, GAP_TOP + 0.04, BZ0 + 0.045], [WX1, WY1, BZ0 + 0.055], glassMat, { shadow: false });
    pane.userData.noRay = true;
    pane.renderOrder = 2;
  }
  // inside: dark floor and back wall, a desk, the monitor that lights the guard from behind
  const dark = L.mat({ color: 0x15161a, roughness: 0.95 });
  L.box([BX0, 0, FZ], [BX1, 0.01, BZ1], dark, { shadow: false });
  // its own inner walls (the lobby's pale plaster would show through the glass), dark, and a low ceiling
  L.box([BX0, 0.01, BZ1 - 0.04], [BX1, BH, BZ1], dark, { shadow: false });
  L.box([BX0, 0.01, BZ0 + 0.1], [BX0 + 0.04, BH, BZ1], dark, { shadow: false });
  L.box([BX1 - 0.04, 0.01, BZ0 + 0.1], [BX1, BH, DOOR_Z0], dark, { shadow: false });
  L.box([BX1 - 0.04, 0.01, DOOR_Z1], [BX1, BH, BZ1], dark, { shadow: false });
  L.box([BX1 - 0.04, 2.05, DOOR_Z0], [BX1, BH, DOOR_Z1], dark, { shadow: false });
  // the door: a casing on the lobby face, and the leaf, hinged at DOOR_Z0 and standing open 90 degrees into the lobby
  L.box([BX1 + 0.1, 0, DOOR_Z0 - 0.05], [BX1 + 0.12, 2.1, DOOR_Z0], boothTrim, { shadow: false });
  L.box([BX1 + 0.1, 0, DOOR_Z1], [BX1 + 0.12, 2.1, DOOR_Z1 + 0.05], boothTrim, { shadow: false });
  L.box([BX1 + 0.1, 2.05, DOOR_Z0 - 0.05], [BX1 + 0.12, 2.1, DOOR_Z1 + 0.05], boothTrim, { shadow: false });
  // the leaf: a group whose origin is the hinge line (at DOOR_Z0, in the wall's middle), so a Blender GLB of the leaf
  // can replace the boxes as the group's child with its origin on the hinge. Closed it fills the doorway and has a
  // collider; open it swings 90 degrees out into the lobby and the collider goes. The booth is the guard's: the
  // detective finds it locked, so it starts (and for him stays) closed; open()/close() are there for the guard later.
  {
    const hinge = new THREE.Group();
    hinge.name = 'booth_door';
    hinge.position.set(BX1 + 0.05, 0, DOOR_Z0);
    L.root.add(hinge);
    const leafMat = L.mat({ color: 0x3d3f3b, roughness: 0.6, metalness: 0.4 });
    L.box([-0.02, 0.01, 0.01], [0.02, 2.03, DOOR_Z1 - DOOR_Z0 - 0.01], leafMat, { parent: hinge });
    L.box([0.02, 0.98, DOOR_Z1 - DOOR_Z0 - 0.14], [0.06, 1.02, DOOR_Z1 - DOOR_Z0 - 0.06], boothTrim, { parent: hinge, shadow: false });
    // three collider states, none tied to the leaf's mesh (so a GLB leaf changes nothing here): shut, the doorway;
    // open, the leaf standing out along the lobby wall; swinging, the doorway AND the whole quarter the leaf sweeps,
    // so nobody walks through it or gets caught mid-swing. The end state only goes in once the swing has finished.
    const W = DOOR_Z1 - DOOR_Z0;
    const shut = { minX: BX1 - 0.04, maxX: BX1 + 0.1, minZ: DOOR_Z0, maxZ: DOOR_Z1 };
    const ajar = { minX: BX1 + 0.05, maxX: BX1 + 0.05 + W, minZ: DOOR_Z0 - 0.03, maxZ: DOOR_Z0 + 0.03 };
    const sweep = { minX: BX1 + 0.05, maxX: BX1 + 0.05 + W, minZ: DOOR_Z0, maxZ: DOOR_Z1 };
    const use = (on: { minX: number }[]) => {
      for (const c of [shut, ajar, sweep]) {
        const i = L.colliders.indexOf(c);
        if (i >= 0) L.colliders.splice(i, 1);
      }
      for (const c of on) L.colliders.push(c as typeof shut);
    };
    let angle = 0; // 0 shut, 1 open (90 degrees)
    let target = 0;
    let eyeX = 0;
    let eyeZ = 0;
    use([shut]);
    // a swing starts only if nobody stands where the leaf will pass (player radius 0.3 around the sweep)
    const go = (to: number): boolean => {
      if (to === target) return true;
      if (eyeX > sweep.minX - 0.3 && eyeX < sweep.maxX + 0.3 && eyeZ > sweep.minZ - 0.3 && eyeZ < sweep.maxZ + 0.3) return false;
      target = to;
      use([shut, sweep]);
      return true;
    };
    doorTick = (dt, eye) => {
      eyeX = eye.x;
      eyeZ = eye.z;
      if (angle === target) return;
      angle = target > angle ? Math.min(target, angle + dt / 0.9) : Math.max(target, angle - dt / 0.9);
      const e = angle * angle * (3 - 2 * angle); // ease in and out
      hinge.rotation.y = (Math.PI / 2) * e;
      if (angle === target) use([target === 1 ? ajar : shut]);
    };
    anchors.boothDoor = L.proxy([BX1 + 0.1, 1.05, (DOOR_Z0 + DOOR_Z1) / 2], [0.2, 2.1, W]);
    // the guard's door: the detective only ever gets the 'locked' note; these are for a guard scene later
    anchors.boothDoor.userData.door = {
      open: () => go(1),
      close: () => go(0),
      isOpen: () => angle === 1,
      isMoving: () => angle !== target,
    };
  }
  L.box([BX0, BH - 0.04, BZ0 + 0.1], [BX1, BH, BZ1], dark, { shadow: false });
  // the desk against the west wall (the monitor and its housing are gone, 2026-12-16 brief); on it papers, a file
  // box and a desk phone; a small desk lamp lights the room from inside
  L.box([BX0, 0, BZ1 - 0.62], [DESK_X1, 0.76, BZ1 - 0.1], wood);
  {
    // the desk's things in one group ('desk_props'), so one Blender GLB can stand in for all of them
    const props = new THREE.Group();
    props.name = 'desk_props';
    L.root.add(props);
    const paper = L.mat({ color: 0xd9d5c6, roughness: 0.9 });
    const fileBox = L.mat({ color: 0x5a4a34, roughness: 0.8 });
    const phone = L.mat({ color: 0x1c1d1f, roughness: 0.5 });
    L.box([-7.6, 0.76, BZ1 - 0.5], [-7.39, 0.79, BZ1 - 0.2], paper, { parent: props, shadow: false });
    L.box([-7.86, 0.76, BZ1 - 0.5], [-7.66, 1.02, BZ1 - 0.16], fileBox, { parent: props, shadow: false });
    L.box([-7.3, 0.76, BZ1 - 0.45], [-7.1, 0.82, BZ1 - 0.25], phone, { parent: props, shadow: false });
    L.box([-7.27, 0.82, BZ1 - 0.44], [-7.13, 0.85, BZ1 - 0.26], phone, { parent: props, shadow: false });
    const glow = new THREE.PointLight(0xffd9a0, 0.9, 2.8, 2);
    glow.position.set(-7.2, 1.15, BZ1 - 0.3);
    L.root.add(glow);
  }
  // the guard's chair (2026-12-16, user request): on the window side of the desk, facing the desk (+z), with its
  // back toward the window. Seat at 0.46 m, 0.5 m back from the desk's front (z 4.30), so it does not touch the desk.
  {
    const chairMat = L.mat({ color: 0x33363b, roughness: 0.7 });
    const cx = -7.42;
    const cz = 3.95; // seat centre
    // one group ('guard_chair'), origin on the floor under the seat centre, facing +z: a Blender GLB with the same
    // origin and facing drops in as its child. Its collider is the footprint.
    const chair = new THREE.Group();
    chair.name = 'guard_chair';
    chair.position.set(cx, 0, cz);
    L.root.add(chair);
    L.colliders.push({ minX: cx - 0.22, maxX: cx + 0.22, minZ: cz - 0.23, maxZ: cz + 0.21 });
    L.box([-0.22, 0.44, -0.21], [0.22, 0.5, 0.21], chairMat, { parent: chair, shadow: false }); // seat
    L.box([-0.22, 0.5, -0.23], [0.22, 0.95, -0.19], chairMat, { parent: chair, shadow: false }); // back rest
    L.box([-0.03, 0.12, -0.03], [0.03, 0.44, 0.03], chairMat, { parent: chair, shadow: false }); // column
    L.box([-0.2, 0.02, -0.2], [0.2, 0.05, 0.2], chairMat, { parent: chair, shadow: false }); // foot ring
    L.box([-0.03, 0.05, -0.03], [0.03, 0.12, 0.03], chairMat, { parent: chair, shadow: false }); // hub
    // for sitting later: where the hips go, facing the desk (+z); kept clear: the desk 0.14 m ahead of the seat's
    // front edge, the window counter 0.26 m behind the back rest, the aisle to the door on the east side
    anchors.guardSeat = new THREE.Object3D();
    anchors.guardSeat.position.set(cx, 0.5, cz);
    anchors.guardSeat.rotation.y = Math.PI;
    L.root.add(anchors.guardSeat);
  }
  // the guard: no model for now (2026-12-16, user request); he is a voice from behind the glass. guardHead is
  // where he would sit, for the turn toward him when he speaks.
  // the scene log, an A4 sheet (0.21 x 0.297 m), on the shelf and pushed half in under the transom bar; signed, it
  // slides on in through the talk gap
  const page = L.mat({ color: 0xd9d5c6, roughness: 0.9 });
  const logPaper = L.box([-7.155, SH, BZ0 - 0.2], [-6.945, SH + 0.003, BZ0 + 0.097], page, { shadow: false });
  logPaper.rotation.y = 0.05;
  logPaper.userData.noRay = true;
  anchors.logPaper = logPaper;
  anchors.scene_log = L.proxy([-7.05, SH + 0.05, BZ0 - 0.12], [0.5, 0.2, 0.4]);
  anchors.guardHead = new THREE.Object3D();
  anchors.guardHead.position.set(-7.05, 1.38, BZ0 + 0.95);
  L.root.add(anchors.guardHead);
  // a bench
  // a lobby bench against the west wall (2026-12-16, user request: it read as a plain box): slatted seat, two end
  // frames, a back rail on the wall side. One collider for the footprint; the slats and frame are only looks.
  {
    const bx0 = -7.8;
    const bx1 = -7.3;
    const bz0 = -1.6;
    const bz1 = 0.2;
    const bench = new THREE.Group();
    L.root.add(bench);
    const slat = 0.3;
    const gap = 0.0375;
    for (let i = 0; i < 5; i++) {
      const z = bz0 + 0.075 + i * (slat + gap);
      L.box([bx0 + 0.02, 0.42, z], [bx1 - 0.02, 0.45, z + slat], wood, { parent: bench, shadow: false });
    }
    // end frames: a leg at each corner, a stretcher under the seat
    for (const z of [bz0 + 0.04, bz1 - 0.09]) {
      for (const x of [bx0 + 0.03, bx1 - 0.08]) {
        L.box([x, 0, z], [x + 0.05, 0.42, z + 0.05], wood, { parent: bench, shadow: false });
      }
      L.box([bx0 + 0.03, 0.3, z + 0.01], [bx1 - 0.03, 0.34, z + 0.04], wood, { parent: bench, shadow: false });
    }
    // back: two posts on the wall side and two rails between them
    for (const z of [bz0 + 0.04, bz1 - 0.09]) {
      L.box([bx0 + 0.01, 0.45, z], [bx0 + 0.06, 0.92, z + 0.05], wood, { parent: bench, shadow: false });
    }
    for (const y of [0.62, 0.84]) {
      L.box([bx0 + 0.01, y, bz0 + 0.04], [bx0 + 0.04, y + 0.05, bz1 - 0.04], wood, { parent: bench, shadow: false });
    }
    L.colliders.push({ minX: bx0, maxX: bx1, minZ: bz0, maxZ: bz1 });
  }

  // lobby lights: two ceiling panels
  for (const x of [-5.6, -2.4]) {
    const mat = L.track(new THREE.MeshBasicMaterial({ color: 0xd9d6c4 }));
    const m = L.box([x - 0.5, LH - 0.04, 1.2], [x + 0.5, LH - 0.01, 1.8], mat, { shadow: false });
    m.userData.noRay = true;
    const p = new THREE.PointLight(0xe8e2cf, 4.5, 9, 1.4);
    p.position.set(x, LH - 0.3, 1.5);
    L.root.add(p);
  }
  const hemi = new THREE.HemisphereLight(0x323a40, 0x0a0a09, 0.25);
  L.root.add(hemi);

  const floorAt = patchFloor(patches);
  // a collider for the shaft's north wall and the lobby's door wall (the doors stay closed)
  L.colliders.push({ minX: 0, maxX: 4.4, minZ: -0.3, maxZ: 0 });

  return {
    id: 'building',
    L,
    floorAt,
    anchors,
    people,
    bg: 0x030404,
    fog: 0x050606,
    fogDensity: 0.06,
    update(dt, t, eye) {
      doorTick(dt, eye);
      for (const l of lamps) {
        if (!l.flicker) continue;
        const k = Math.sin(t * 37) > 0.93 || Math.sin(t * 2.3 + Math.sin(t * 11)) > 0.97 ? 0.15 : 1;
        l.light.intensity = l.base * 0.55 * k;
        l.mat.color.setHex(k < 1 ? 0x403a30 : 0xc9bea6);
      }
    },
  };
}
