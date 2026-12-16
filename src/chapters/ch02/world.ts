import * as THREE from 'three';
import { LevelBuilder } from '../../game/level';
import type { Quality } from '../../systems/settings';
import { concreteTexture, floorTexture, tileTexture } from '../../render/textures';
import { makeTape, plainPaint, tapeTex } from '../ch01/props';
import { canvasTex, figure, rng, sign, snow } from './kit';
import { buildTenement, groundMats } from './tenement';

/**
 * CHAPTER 02, ACT 01: the spaces Aaron walks through after the scene. One scene, four zones; only the zone in use is
 * shown (the others are hidden, which also turns their lights off), and each zone has its own floor plan.
 *
 *   building  West Tenements stairwell (4F -> 1F) and the ground-floor lobby. Floors at y 0 / 3 / 6 / 9.
 *   street    In front of the tenement at 05:10: snow, the patrol car, Ellis and her car.
 *   car       Inside Ellis's car on the way to the station; the street outside slides past.
 *   station   Gravehill PD: the car park, the front desk, Homicide, the briefing room.
 *
 * Everything is code-built (the HANDOFF rule: stand-ins are marked). People are PLACEHOLDER figures until character
 * models exist.
 */

export type ZoneId = 'building' | 'street' | 'car' | 'station';

export interface FloorPatch {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: (x: number, z: number) => number;
}

export interface Zone {
  id: ZoneId;
  L: LevelBuilder;
  /** Floor height lookup for zones that are not flat (the stairwell); null = flat at 0. */
  floorAt: ((x: number, z: number, y: number) => number | null) | null;
  /** Ray targets and focus points by id. */
  anchors: Record<string, THREE.Object3D>;
  people: Record<string, THREE.Group>;
  bg: number;
  fog: number;
  fogDensity: number;
  /** Per-frame motion (snow, flashing lights, the street sliding past the car). */
  update(dt: number, t: number, eye: THREE.Vector3): void;
}

export interface CarRide {
  /** 0 parked .. 1 cruising: the street slides past at this fraction of full speed. */
  speed: number;
  /** Start a roadside landmark coming up ('ruby' | 'quik'), seconds before it passes. */
  landmark(id: 'ruby' | 'quik'): void;
}

export interface Ch02World {
  scene: THREE.Scene;
  flashlight: THREE.SpotLight;
  zones: Record<ZoneId, Zone>;
  ride: CarRide;
  /** Opens the briefing-room door (and takes it out of the floor plan). */
  openBriefDoor(): void;
  show(id: ZoneId): Zone;
  dispose(): void;
}

// ------------------------------------------------------------------ shared pieces

const RISE = 1.5 / 9;
const RUN = 2.8 / 9;

/** The building's floor heights. */
export const FLOOR_Y = { f1: 0, f2: 3, f3: 6, f4: 9 };
/** Where each zone starts (x, z, yaw, floor height). */
/** How far 307's block stands back from the pavement, across its snowy yard (2026-12-16, user request). */
const YARD = 8;

export const SPOTS = {
  stairs: { x: 1.2, z: 0.75, yaw: Math.PI, y: FLOOR_Y.f3 },
  lobby: { x: -5.4, z: 1.2, yaw: Math.PI / 2, y: 0 },
  street: { x: 0, z: 1.0 - YARD, yaw: Math.PI, y: 0 },
  streetCar: { x: 4.4, z: 3.4, yaw: Math.PI, y: 0 },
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

/** A parked or driven sedan, 4.8 m long along the group's local -Z (its front). */
function sedan(L: LevelBuilder, color: number, lightbar = false): { g: THREE.Group; bar: THREE.PointLight[] } {
  const g = new THREE.Group();
  const body = L.mat({ color, roughness: 0.35, metalness: 0.5 });
  const glass = L.mat({ color: 0x0b0f12, roughness: 0.1, metalness: 0.6 });
  const tyre = L.mat({ color: 0x0b0b0b, roughness: 0.9 });
  const snowMat = L.mat({ color: 0xbfc4c3, roughness: 1 });
  L.box([-0.92, 0.3, -2.4], [0.92, 0.85, 2.4], body, { parent: g });
  L.box([-0.82, 0.85, -0.9], [0.82, 1.4, 1.25], glass, { parent: g });
  L.box([-0.84, 1.4, -0.85], [0.84, 1.46, 1.2], body, { parent: g });
  L.box([-0.8, 1.46, -0.6], [0.8, 1.5, 1.0], snowMat, { parent: g, shadow: false });
  L.box([-0.9, 0.85, -2.35], [0.9, 0.88, -1.0], snowMat, { parent: g, shadow: false });
  for (const [x, z] of [
    [-0.85, -1.5],
    [0.85, -1.5],
    [-0.85, 1.5],
    [0.85, 1.5],
  ]) {
    const w = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 18)), tyre);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.33, z);
    g.add(w);
  }
  const tail = L.track(new THREE.MeshBasicMaterial({ color: 0x5a0d0b }));
  for (const x of [-0.7, 0.7]) L.box([x - 0.16, 0.62, 2.39], [x + 0.16, 0.72, 2.42], tail, { parent: g, shadow: false });
  const bar: THREE.PointLight[] = [];
  if (lightbar) {
    const red = L.track(new THREE.MeshBasicMaterial({ color: 0xff2a20 }));
    const blue = L.track(new THREE.MeshBasicMaterial({ color: 0x2a55ff }));
    L.box([-0.6, 1.5, 0.05], [-0.02, 1.62, 0.25], red, { parent: g, shadow: false });
    L.box([0.02, 1.5, 0.05], [0.6, 1.62, 0.25], blue, { parent: g, shadow: false });
    for (const [c, x] of [
      [0xff2a20, -0.4],
      [0x2a55ff, 0.4],
    ] as const) {
      const p = new THREE.PointLight(c, 0, 16, 1.6);
      p.position.set(x, 1.9, 0.15);
      g.add(p);
      bar.push(p);
    }
  }
  return { g, bar };
}

function lampPost(L: LevelBuilder, parent: THREE.Object3D, x: number, z: number, light: boolean, arm = 1, power = 7): THREE.PointLight | null {
  const pole = L.mat({ color: 0x2a2c2c, roughness: 0.6, metalness: 0.4 });
  L.box([x - 0.07, 0, z - 0.07], [x + 0.07, 5.2, z + 0.07], pole, { parent, shadow: false });
  L.box([x - 0.05, 5.1, z], [x + 0.05, 5.18, z + 0.9 * arm], pole, { parent, shadow: false });
  const lampMat = L.track(new THREE.MeshBasicMaterial({ color: light ? 0xffc27a : 0x2a2622 }));
  const head = L.box([x - 0.18, 4.98, z + 0.75 * arm - 0.22], [x + 0.18, 5.1, z + 0.75 * arm + 0.22], lampMat, { parent, shadow: false });
  head.userData.noRay = true;
  if (!light) return null;
  const p = new THREE.PointLight(0xffb36b, power, power > 7 ? 18 : 16, power > 7 ? 1.4 : 1.5);
  p.position.set(x, 4.8, z + 0.75 * arm);
  parent.add(p);
  return p;
}

function windowsTex(L: LevelBuilder, cols: number, rows: number, seed: number, litShare = 0.18): THREE.CanvasTexture {
  return canvasTex(L, 512, 512, (c) => {
    const r = rng(seed);
    c.fillStyle = '#2a2420';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 3000; i++) {
      const v = 20 + Math.floor(r() * 40);
      c.fillStyle = `rgba(${v},${v - 4},${v - 8},0.25)`;
      c.fillRect(r() * 512, r() * 512, 6, 3);
    }
    const cw = 512 / cols;
    const rh = 512 / rows;
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const lit = r() < litShare;
        c.fillStyle = lit ? `rgb(${190 + r() * 40},${150 + r() * 30},${90 + r() * 30})` : '#0c0f12';
        c.fillRect(x * cw + cw * 0.25, y * rh + rh * 0.22, cw * 0.5, rh * 0.5);
      }
  });
}

// ------------------------------------------------------------------ building: stairwell and lobby

function buildBuilding(scene: THREE.Scene, quality: Quality): Zone {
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
  // the back wall has a gap at x 0.2..1.0 for the basement corridor. Colliders have no height, so the gap piece is a
  // plain box (no collider): the corridor runs under it (its foot is at y 0, the corridor is at y -3) (2026-12-16)
  L.wall(0, 6, 0.2, 6, TOP, wallMat);
  L.wall(1.0, 6, 4.4, 6, TOP, wallMat);
  L.box([0.2, 0, 5.93], [1.0, TOP, 6.07], wallMat, { shadow: false });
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
  // and an elevator bank in the hall's back wall. The elevator is a waiting area + doors only; it does not run yet.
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
  // the back wall is open at x 0.2..1.0: the corridor from the lobby's BASEMENT door comes in there
  L.wall(0, 6, 0.2, 6, -B1, wallMat, 0.14, B1);
  L.wall(1.0, 6, 4.4, 6, -B1, wallMat, 0.14, B1);
  patches.push({ minX: 0, maxX: 4.4, minZ: 4.4, maxZ: 6, y: () => B1 });
  // elevator bank on the back wall (z 5.93 is the hall face): frame, doors, call button, floor indicator
  const elevIron = L.mat({ color: 0x5c5f5e, roughness: 0.4, metalness: 0.7 });
  const elevDoor = L.mat({ color: 0x8a8d8b, roughness: 0.35, metalness: 0.8 });
  L.box([1.1, B1, 5.86], [1.2, -0.8, 5.93], elevIron, { shadow: false });
  L.box([2.5, B1, 5.86], [2.6, -0.8, 5.93], elevIron, { shadow: false });
  L.box([1.1, -0.8, 5.86], [2.6, -0.7, 5.93], elevIron, { shadow: false });
  L.box([1.2, B1, 5.9], [2.5, -0.8, 5.92], elevDoor, { shadow: false });
  const callBtn = L.mat({ color: 0xc9a050, emissive: 0x3a2a08, roughness: 0.5 });
  L.box([2.8, -1.6, 5.9], [2.86, -1.5, 5.93], callBtn, { shadow: false });
  const indicator = L.mat({ color: 0x0a0a0a, emissive: 0xffa040, emissiveIntensity: 0.6, roughness: 0.6 });
  L.box([1.6, -0.55, 5.9], [2.1, -0.45, 5.93], indicator, { shadow: false });
  lamp(3.6, -2.5, 2.8, true);

  // ---- the basement corridor (2026-12-16, user request): the lobby's BASEMENT door (x -2.6..-1.7, in the lobby's south
  // wall z 5) opens onto a landing, a 10-step stair down to B1 (y -3), then a ~6 m corridor (z 8..9.6) that turns north
  // (x 0.2..1.0) into the B1 hall's back wall. The existing stair to B1 from the 1F landing is untouched.
  const CB = 8.0; // corridor's north line (the stair foot and the turn)
  const CE = 9.6; // corridor's south wall
  const stairTop = 5.6; // the landing's far edge: the stair starts here, at y 0
  const cRUN = (CB - stairTop) / 10;
  for (let i = 0; i < 10; i++) {
    const z0 = stairTop + i * cRUN;
    const top = -(i + 1) * B1_RISE;
    L.box([-2.6, top - 0.3, z0], [-1.7, top, z0 + cRUN], stepMat);
    L.box([-2.6, top - 0.01, z0], [-1.7, top + 0.005, z0 + 0.035], edge, { shadow: false });
  }
  // landing outside the door, level with the lobby floor
  L.box([-2.6, -0.22, 5.0], [-1.7, 0, stairTop], stepMat);
  patches.push({ minX: -2.6, maxX: -1.7, minZ: 5.0, maxZ: stairTop, y: () => 0 });
  patches.push({ minX: -2.6, maxX: -1.7, minZ: stairTop, maxZ: CB, y: (_x, z) => (B1 * (z - stairTop)) / (CB - stairTop) });
  // corridor floor (main leg x -2.6..1.0, z CB..CE; turn leg x 0.2..1.0, z 6..CB) at B1
  patches.push({ minX: -2.6, maxX: 1.0, minZ: CB, maxZ: CE, y: () => B1 });
  patches.push({ minX: 0.2, maxX: 1.0, minZ: 6, maxZ: CB, y: () => B1 });
  L.plane(-2.6, CB, 1.0, CE, B1, concreteDark);
  L.plane(0.2, 6, 1.0, CB, B1, concreteDark);
  L.box([-2.6, -0.22, CB], [1.0, 0, CE], ceilMat, { shadow: false });
  L.box([0.2, -0.22, 6], [1.0, 0, CB], ceilMat, { shadow: false });
  // corridor walls, collide on the floor's height: south wall, west end (beside the stair), north wall between stair
  // and turn, the turn's east wall and west wall
  L.wall(-2.6, CE, 1.0, CE, -B1, wallMat, 0.14, B1);
  L.wall(-2.6, CB, -2.6, CE, -B1, wallMat, 0.14, B1);
  L.wall(-1.7, CB, 0.2, CB, -B1, wallMat, 0.14, B1);
  L.wall(1.0, 6, 1.0, CB, -B1, wallMat, 0.14, B1);
  L.wall(0.2, 6, 0.2, CB, -B1, wallMat, 0.14, B1);
  lamp(-1.8, -0.45, CE - 0.6, true);
  lamp(0.6, -0.45, 7.0, true);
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
  // the lobby's south wall has the BASEMENT doorway at x -2.6..-1.7 (open: no wall, no collider), with a lintel above
  L.wall(-8, 5, -2.6, 5, LH, lobbyWall);
  L.wall(-1.7, 5, 0, 5, LH, lobbyWall);
  L.wall(-2.6, 5, -1.7, 5, LH - 2.05, lobbyWall, 0.14, 2.05);
  L.wall(0, -2, 0, 0, LH, lobbyWall);
  L.wall(0, 1.6, 0, 5, LH, lobbyWall);
  L.wall(-8, -2, -8, 5, LH, lobbyWall);
  for (const [a, b] of [
    [-2, 5],
  ]) {
    L.box([-7.96, 0, a], [-7.92, 1.0, b], lowerWall, { shadow: false });
    L.box([-8, 0, 4.92], [0, 1.0, 4.96], lowerWall, { shadow: false });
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

  // basement door, south wall, with the CAM 03 sticker
  // the door stands open, its leaf swung in along the lobby side of the doorway (hinge at x -1.7)
  L.box([-1.74, 0, 4.2], [-1.7, 2.05, 4.95], L.mat({ color: 0x2d2f2c, roughness: 0.6, metalness: 0.5 }));
  const cam = sign(L, 'CAM 03', 0.14, 0.06, { bg: '#c9bf9a', fg: '#1c1c1c' });
  cam.rotation.y = Math.PI;
  cam.position.set(-1.62, 1.75, 4.88);
  L.root.add(cam);
  const bsign = sign(L, 'BASEMENT', 0.5, 0.12, { bg: '#3a3a36', fg: '#c8c4b0' });
  bsign.rotation.y = Math.PI;
  bsign.position.set(-2.15, 2.2, 4.88);
  L.root.add(bsign);
  anchors.basement = L.proxy([-2.15, 1.05, 4.85], [1.0, 2.1, 0.14]);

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
  // radiator and a bench
  L.box([-4.2, 0.1, 4.75], [-3.0, 0.75, 4.9], iron, { collide: true });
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

// ------------------------------------------------------------------ street (in front of the tenement)

function buildStreet(scene: THREE.Scene, quality: Quality): Zone {
  const L = new LevelBuilder();
  L.castShadows = quality !== 'low';
  scene.add(L.root);
  const anchors: Record<string, THREE.Object3D> = {};
  const people: Record<string, THREE.Group> = {};

  // the ground: photographic snowy slabs and slushy asphalt, seamless tiles (tenement.ts, 2026-12-16)
  const ground = groundMats(L);
  const walk = ground.walk(32, 4);
  const road = ground.road(32, 8);
  const snowMat = L.mat({ color: 0xa9aeac, roughness: 1 });
  const curb = L.mat({ color: 0x5c5f5c, roughness: 0.9 });

  L.plane(-16, 0, 16, 4, 0.0, walk);
  // the yard between the pavement and the block: the same snowy slabs, a little paler (more snow on them)
  const yard = ground.walk(32, YARD + 0.4) as THREE.MeshStandardMaterial;
  yard.color.set(0x8e9291);
  L.plane(-16, -YARD - 0.4, 16, 0, 0.0, yard);
  L.box([-16, 0, 3.85], [16, 0.12, 4.0], curb, { shadow: false });
  L.plane(-16, 4, 16, 12, -0.02, road);
  L.plane(-16, 12, 16, 16, 0.0, walk);
  // a drift along the kerb (the one along the wall read as a white bar across the way in: gone, 2026-12-16)
  L.box([-16, 0, 3.5], [16, 0.08, 3.85], snowMat, { shadow: false });
  L.surface(-16, 16, -YARD - 0.4, 16, 'concrete');

  // the tenement (tenement.ts: the photo elevation with real ledges, canopy, steps, pipes; brick sides; neighbours;
  // shrubs) and the row across the street (facing -z). The front's collider runs the whole street.
  // 307's block bends like the photo; the street is a row of the same blocks: two more down each end on this side, three
  // straight ones facing it across the road (2026-12-16, user request: an apartment street)
  const ten = buildTenement(L, { bend: true, back: YARD });
  for (const x of [-40, 40]) buildTenement(L, { x, back: YARD });
  for (const x of [-38, 0, 38]) buildTenement(L, { across: 16.2, x });
  L.colliders.push({ minX: -16, maxX: 16, minZ: 16.2, maxZ: 16.8 });
  // the name on the canopy's front edge
  const tenSign = sign(L, 'WEST TENEMENTS', 2.2, 0.32, { bg: '#1c1e1c', fg: '#bdb7a2' });
  tenSign.position.set(0, ten.canopyY, ten.canopyZ + 0.01);
  L.root.add(tenSign);
  // the way in (used only by CHAPTER 01's walk in, see chapters/ch01/approach.ts)
  anchors.entrance = L.proxy([0, 1.15, -0.02 - YARD], [1.7, 2.3, 0.16]);
  const entryLight = new THREE.PointLight(0xe6d6b2, 3.2, 6, 1.6);
  entryLight.position.set(0, 2.5, 0.6 - YARD);
  L.root.add(entryLight);
  // police tape from the entrance to two posts: the same printed POLICE LINE / DO NOT CROSS tape as 307's corridor
  // (2026-12-16, user request), sagging between its ends
  const tapeMat = L.mat({ map: tapeTex(L), roughness: 0.45, metalness: 0, side: THREE.DoubleSide });
  const pole = L.mat({ color: 0x272828, roughness: 0.6 });
  const tz = 1.63 - YARD; // the posts stand in the yard, in front of the door
  for (const x of [-2.6, 2.6]) L.box([x - 0.03, 0, tz - 0.03], [x + 0.03, 1.05, tz + 0.03], pole, { collide: true });
  const tape = (x0: number, z0: number, x1: number, z1: number, y = 0.98) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const sag = Math.min(0.22, len * 0.035);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      pts.push(new THREE.Vector3(x0 + (x1 - x0) * t, y - sag * 4 * t * (1 - t), z0 + (z1 - z0) * t));
    }
    // the tape's flat side faces across its run
    const face = new THREE.Vector3(-(z1 - z0), 0, x1 - x0).normalize();
    const m = makeTape(L, tapeMat, pts, face, { twist: 0.15 });
    m.userData.noRay = true;
    L.root.add(m);
  };
  tape(-2.6, tz, -1.0, -0.1 - YARD);
  tape(2.6, tz, 1.0, -0.1 - YARD);
  tape(-2.6, tz, -6.5, tz);

  // the patrol car, lights going; Ellis's unmarked sedan at the kerb, facing -x
  const patrol = sedan(L, 0x161a22, true);
  patrol.g.position.set(-7.0, 0, 5.4);
  patrol.g.rotation.y = Math.PI / 2;
  L.root.add(patrol.g);
  L.colliders.push({ minX: -9.5, maxX: -4.5, minZ: 4.4, maxZ: 6.4 });
  anchors.patrol = L.proxy([-7.0, 0.9, 5.4], [4.8, 1.6, 1.9]);
  const car = sedan(L, 0x2b2f33);
  car.g.position.set(5.2, 0, 5.2);
  car.g.rotation.y = Math.PI / 2;
  L.root.add(car.g);
  L.colliders.push({ minX: 2.7, maxX: 7.7, minZ: 4.2, maxZ: 6.2 });
  anchors.carDoor = L.proxy([4.6, 0.95, 4.2], [1.1, 1.3, 0.25]);

  const ellis = figure(L, { coat: 0x3c3a36, pants: 0x1c1c20, hair: 0x2a1d14, height: 1.7, long: true, longHair: true });
  ellis.position.set(6.6, 0, 3.3);
  L.root.add(ellis);
  people.ellis = ellis;
  L.colliders.push({ minX: 6.35, maxX: 6.85, minZ: 3.05, maxZ: 3.55 });
  anchors.ellisHead = new THREE.Object3D();
  anchors.ellisHead.position.set(6.6, 1.6, 3.3);
  L.root.add(anchors.ellisHead);
  anchors.ellis = L.proxy([6.6, 1.0, 3.3], [0.6, 1.8, 0.6]);

  // street lamps, both sides (2026-12-16, user request: more light on the street; one across stays dead)
  for (const x of [-11, -5.2, 1.8, 7.5, 12]) lampPost(L, L.root, x, 3.6, true, -1, 11);
  for (const x of [-8, 4.5]) lampPost(L, L.root, x, 12.4, true, 1, 11);
  lampPost(L, L.root, -1.5, 12.4, false, 1);
  const moon = new THREE.HemisphereLight(0x2e3a4c, 0x0c0d0e, 0.45);
  L.root.add(moon);

  // the street ends in the dark both ways
  L.colliders.push({ minX: -14, maxX: -13.6, minZ: -YARD, maxZ: 16 }, { minX: 13.6, maxX: 14, minZ: -YARD, maxZ: 16 }, { minX: -14, maxX: 14, minZ: 11.6, maxZ: 12 });
  const fl = snow(L, 1100, 16, 8);
  L.root.add(fl.points);

  return {
    id: 'street',
    L,
    floorAt: null,
    anchors,
    people,
    bg: 0x05070a,
    fog: 0x07090c,
    fogDensity: 0.055,
    update(dt, t, eye) {
      fl.update(dt, eye);
      const phase = Math.floor(t * 3.2) % 4;
      patrol.bar[0].intensity = phase === 0 || phase === 1 ? 9 : 0;
      patrol.bar[1].intensity = phase === 2 || phase === 3 ? 9 : 0;
    },
  };
}

// ------------------------------------------------------------------ inside Ellis's car

function buildCar(scene: THREE.Scene, quality: Quality, ride: { speed: number; marks: Record<string, number> }): Zone {
  const L = new LevelBuilder();
  L.castShadows = quality !== 'low';
  scene.add(L.root);
  const anchors: Record<string, THREE.Object3D> = {};
  const people: Record<string, THREE.Group> = {};
  const trim = L.mat({ color: 0x1c1d1e, roughness: 0.8 });
  const dash = L.mat({ color: 0x141515, roughness: 0.7 });
  const seat = L.mat({ color: 0x2a2826, roughness: 0.95 });
  const roof = L.mat({ color: 0x3b3a37, roughness: 1 });
  const body = L.mat({ color: 0x2b2f33, roughness: 0.35, metalness: 0.5 });

  // cabin: floor, roof, doors, pillars (the car faces -z; Aaron sits on the right)
  L.box([-0.86, 0, -1.2], [0.86, 0.15, 1.8], trim, { shadow: false });
  L.box([-0.86, 1.42, -0.25], [0.86, 1.48, 1.7], roof, { shadow: false });
  for (const s of [-1, 1]) {
    L.box([s * 0.78, 0.15, -1.2], [s * 0.86, 0.95, 1.8], trim, { shadow: false });
    L.box([s * 0.76, 0.92, -0.75], [s * 0.86, 1.0, 1.7], dash, { shadow: false });
    // A pillar (leaning back), B pillar
    const a = L.box([s * 0.72, 0.95, -0.62], [s * 0.8, 1.5, -0.54], dash, { shadow: false });
    a.rotation.x = -0.75;
    a.position.z = -0.48;
    L.box([s * 0.76, 0.95, 0.45], [s * 0.86, 1.45, 0.6], trim, { shadow: false });
  }
  L.box([-0.86, 0.95, 1.65], [0.86, 1.45, 1.75], trim, { shadow: false });
  // dashboard, gauges, the radio's green glow
  L.box([-0.8, 0.55, -1.2], [0.8, 0.95, -0.7], dash, { shadow: false });
  const glow = L.track(new THREE.MeshBasicMaterial({ color: 0x3d6b52 }));
  const g1 = L.box([-0.55, 0.86, -0.705], [-0.22, 0.93, -0.7], glow, { shadow: false });
  g1.userData.noRay = true;
  const radio = L.track(new THREE.MeshBasicMaterial({ color: 0x5a8a3c }));
  const r1 = L.box([-0.1, 0.72, -0.705], [0.12, 0.76, -0.7], radio, { shadow: false });
  r1.userData.noRay = true;
  // the hood beyond the windscreen
  L.box([-0.9, 0.62, -3.3], [0.9, 0.86, -1.2], body, { shadow: false });
  // seats
  for (const x of [-0.38, 0.38]) {
    L.box([x - 0.26, 0.15, -0.05], [x + 0.26, 0.48, 0.48], seat, { shadow: false });
    L.box([x - 0.26, 0.48, 0.45], [x + 0.26, 1.18, 0.62], seat, { shadow: false });
    L.box([x - 0.13, 1.2, 0.5], [x + 0.13, 1.36, 0.6], seat, { shadow: false });
  }
  L.box([-0.78, 0.15, 1.05], [0.78, 0.5, 1.6], seat, { shadow: false });
  L.box([-0.78, 0.5, 1.5], [0.78, 1.15, 1.65], seat, { shadow: false });
  // steering wheel and Ellis
  const wheel = new THREE.Mesh(L.track(new THREE.TorusGeometry(0.19, 0.025, 8, 28)), dash);
  wheel.position.set(-0.38, 0.95, -0.5);
  wheel.rotation.x = -0.35;
  L.root.add(wheel);
  const ellis = figure(L, { coat: 0x3c3a36, pants: 0x1c1c20, hair: 0x2a1d14, height: 1.7, seated: true, longHair: true });
  ellis.position.set(-0.38, 0.48, 0.18);
  L.root.add(ellis);
  people.ellis = ellis;
  anchors.ellisHead = new THREE.Object3D();
  anchors.ellisHead.position.set(-0.38, 1.36, 0.18);
  L.root.add(anchors.ellisHead);
  // wipers
  const wiperMat = L.mat({ color: 0x0a0a0a, roughness: 0.6 });
  const wipers: THREE.Group[] = [];
  for (const x of [-0.55, 0.15]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.97, -0.82);
    pivot.rotation.x = -0.75;
    const arm = new THREE.Mesh(L.track(new THREE.BoxGeometry(0.62, 0.012, 0.012)), wiperMat);
    arm.position.x = 0.31;
    pivot.add(arm);
    L.root.add(pivot);
    wipers.push(pivot);
  }
  // cabin light: the dash and the street
  const cabin = new THREE.PointLight(0x8aa69a, 0.6, 2.4, 2);
  cabin.position.set(0, 0.95, -0.6);
  L.root.add(cabin);
  const head = new THREE.SpotLight(0xf3ead0, 26, 45, 0.5, 0.6, 1.2);
  head.position.set(0, 0.7, -3.3);
  head.target.position.set(0, -0.2, -22);
  L.root.add(head, head.target);

  // the road, and what slides past
  const asphalt = L.mat({ map: floorTexture(4, 60, 8), roughness: 0.85, color: 0x6a6c6a });
  const roadTex = asphalt.map!;
  L.plane(-6, -220, 6, 40, -0.15, asphalt);
  const verge = L.mat({ color: 0x8d9290, roughness: 1 });
  L.plane(-20, -220, -6, 40, -0.12, verge);
  L.plane(6, -220, 20, 40, -0.12, verge);
  const scroll = new THREE.Group();
  L.root.add(scroll);
  const LOOP = 256;
  type Mover = { o: THREE.Object3D; z: number };
  const movers: Mover[] = [];
  const lamps: THREE.Vector3[] = [];
  const r = rng(5);
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    lampPost(L, g, 0, 0, false, -1);
    g.position.set(7, -0.15, 0);
    scroll.add(g);
    movers.push({ o: g, z: -LOOP + i * 32 });
    lamps.push(g.position);
  }
  const blocks: THREE.Material[] = [L.mat({ map: windowsTex(L, 8, 6, 12, 0.12), roughness: 0.95 }), L.mat({ map: windowsTex(L, 10, 4, 33, 0.08), roughness: 0.95 })];
  for (let i = 0; i < 18; i++) {
    const g = new THREE.Group();
    const side = i % 2 ? 1 : -1;
    const w = 10 + r() * 10;
    const hgt = 5 + r() * 9;
    L.box([side * 9, 0, -w / 2], [side * (9 + 8), hgt, w / 2], blocks[i % 2], { parent: g, shadow: false });
    g.position.set(0, -0.15, 0);
    scroll.add(g);
    movers.push({ o: g, z: -LOOP + i * (LOOP / 18) + r() * 4 });
  }
  // landmarks: shown once, when the ride brings them up
  const marks: Record<string, THREE.Group> = {};
  {
    const g = new THREE.Group();
    const diner = L.mat({ color: 0x3a3530, roughness: 0.9 });
    L.box([8.5, 0, -7], [17, 4.2, 7], diner, { parent: g, shadow: false });
    const win = L.track(new THREE.MeshBasicMaterial({ color: 0xc9a670 }));
    const w = L.box([8.45, 0.9, -5.5], [8.5, 2.3, 5.5], win, { parent: g, shadow: false });
    w.userData.noRay = true;
    const neon = sign(L, "RUBY'S DINER", 4.2, 0.9, { bg: '#120607', fg: '#ff4f5e', glow: true, font: '700 150px "Cormorant Garamond", serif' });
    neon.rotation.y = -Math.PI / 2;
    neon.position.set(8.4, 3.2, 0);
    g.add(neon);
    const open = sign(L, 'OPEN 24 HRS', 1.6, 0.4, { bg: '#0d0606', fg: '#ffb04a', glow: true });
    open.rotation.y = -Math.PI / 2;
    open.position.set(8.4, 2.3, 3.8);
    g.add(open);
    const p = new THREE.PointLight(0xff5a5a, 6, 14, 1.4);
    p.position.set(7.6, 3, 0);
    g.add(p);
    g.visible = false;
    scroll.add(g);
    marks.ruby = g;
  }
  {
    const g = new THREE.Group();
    const shop = L.mat({ color: 0x2f3234, roughness: 0.9 });
    L.box([-16, 0, -8], [-9, 3.6, 8], shop, { parent: g, shadow: false });
    const win = L.track(new THREE.MeshBasicMaterial({ color: 0xd8e3e8 }));
    const w = L.box([-9.0, 0.3, -6.5], [-8.95, 2.6, 6.5], win, { parent: g, shadow: false });
    w.userData.noRay = true;
    const s = sign(L, 'QUIKSTOP', 3.4, 0.8, { bg: '#0b2a18', fg: '#e8f0d8', glow: true });
    s.rotation.y = Math.PI / 2;
    s.position.set(-8.9, 3.0, 0);
    g.add(s);
    const p = new THREE.PointLight(0xdfe8ff, 6, 14, 1.4);
    p.position.set(-7.6, 2.8, 0);
    g.add(p);
    // a canopy with two pumps
    L.box([-8, 4.2, -5], [-3.5, 4.4, 5], shop, { parent: g, shadow: false });
    g.visible = false;
    scroll.add(g);
    marks.quik = g;
  }
  // two lights travel with the nearest lamps
  const pass = [new THREE.PointLight(0xffb36b, 0, 14, 1.5), new THREE.PointLight(0xffb36b, 0, 14, 1.5)];
  pass.forEach((p) => L.root.add(p));
  const fl = snow(L, 700, 12, 4, 0.8);
  L.root.add(fl.points);
  const atCar = new THREE.Vector3(0, 0, -4);
  let wipe = 0;
  return {
    id: 'car',
    L,
    floorAt: null,
    anchors,
    people,
    bg: 0x05070a,
    fog: 0x07090c,
    fogDensity: 0.045,
    update(dt, t) {
      const v = 13 * ride.speed;
      for (const m of movers) {
        m.z += v * dt;
        if (m.z > 40) m.z -= LOOP;
        m.o.position.z = m.z;
      }
      for (const [id, g] of Object.entries(marks)) {
        const z = ride.marks[id];
        if (z === undefined) continue;
        ride.marks[id] = z + v * dt;
        g.visible = ride.marks[id] < 45;
        g.position.z = ride.marks[id];
      }
      roadTex.offset.y = (roadTex.offset.y + (v * dt) / (260 / 60)) % 1;
      // the two lamps nearest ahead / alongside light the cabin as they go by
      const near = [...lamps].sort((a, b) => Math.abs(a.z + 2) - Math.abs(b.z + 2)).slice(0, 2);
      near.forEach((p, i) => {
        pass[i].position.set(p.x - 0.75, 4.6, p.z);
        pass[i].intensity = 7 * Math.max(0, 1 - Math.abs(p.z + 2) / 30);
      });
      fl.update(dt, atCar, 0.1, v * 0.8);
      // wipers every 2.6 s
      wipe = (wipe + dt) % 2.6;
      const a = wipe < 1.1 ? Math.sin((wipe / 1.1) * Math.PI) * 1.9 : 0;
      wipers.forEach((w) => (w.rotation.z = a));
      // the road under the wheels
      L.root.position.y = ride.speed > 0 ? Math.sin(t * 13) * 0.003 * ride.speed : 0;
    },
  };
}

// ------------------------------------------------------------------ Gravehill PD

function buildStation(scene: THREE.Scene, quality: Quality): { zone: Zone; openDoor: () => void } {
  const L = new LevelBuilder();
  L.castShadows = quality !== 'low';
  scene.add(L.root);
  const anchors: Record<string, THREE.Object3D> = {};
  const people: Record<string, THREE.Group> = {};

  const lot = L.mat({ map: floorTexture(8, 8, 15), roughness: 0.85, color: 0x7a7d7b });
  const snowMat = L.mat({ color: 0xa9aeac, roughness: 1 });
  const facade = L.mat({ map: concreteTexture(6, 2, 55), roughness: 0.95, color: 0x9a9890 });
  const wall = L.mat({ map: plainPaint(L, '#8a8c82', 21, 4, 1), roughness: 0.92 });
  const wall2 = L.mat({ map: plainPaint(L, '#6e7468', 22, 4, 1), roughness: 0.92 });
  const floor = L.mat({ map: tileTexture(8, 6, 61), roughness: 0.55, color: 0xa7a7a0 });
  const carpet = L.mat({ map: floorTexture(10, 8, 71), roughness: 0.95, color: 0x5b6266 });
  const ceil = L.mat({ map: plainPaint(L, '#7d7f78', 23, 4, 4), roughness: 1 });
  const desk = L.mat({ color: 0x4a3c2e, roughness: 0.7 });
  const metal = L.mat({ color: 0x5b5f60, roughness: 0.5, metalness: 0.5 });
  const dark = L.mat({ color: 0x151617, roughness: 0.6 });
  const glass = L.mat({ color: 0x111820, roughness: 0.15, metalness: 0.4 });
  const H = 3.2;

  // ---------------- car park (z 0..22)
  L.plane(-13, 0, 13, 22, 0, lot);
  L.surface(-13, 13, 0, 22, 'concrete');
  const paint = L.track(new THREE.MeshBasicMaterial({ color: 0x6f7270 }));
  for (let i = -3; i <= 3; i++) {
    const m = L.box([i * 3 - 0.05, 0.005, 13], [i * 3 + 0.05, 0.01, 18.5], paint, { shadow: false });
    m.userData.noRay = true;
  }
  L.box([-13, 0, 21.4], [13, 0.4, 22], snowMat, { collide: true });
  L.box([-13, 0, 0.1], [-2.2, 0.12, 0.6], snowMat, { shadow: false });
  L.box([2.2, 0, 0.1], [13, 0.12, 0.6], snowMat, { shadow: false });
  L.colliders.push({ minX: -13.4, maxX: -13, minZ: 0, maxZ: 22 }, { minX: 13, maxX: 13.4, minZ: 0, maxZ: 22 });
  lampPost(L, L.root, -7, 10, true, 1);
  lampPost(L, L.root, 7, 10, true, 1);
  const car = sedan(L, 0x2b2f33);
  car.g.position.set(3, 0, 16.4);
  L.root.add(car.g);
  L.colliders.push({ minX: 2.05, maxX: 3.95, minZ: 14.0, maxZ: 18.8 });
  const parked = sedan(L, 0x1d2126);
  parked.g.position.set(-6, 0, 15.8);
  L.root.add(parked.g);
  L.colliders.push({ minX: -6.95, maxX: -5.05, minZ: 13.4, maxZ: 18.2 });
  const ellisLot = figure(L, { coat: 0x3c3a36, pants: 0x1c1c20, hair: 0x2a1d14, height: 1.7, long: true, longHair: true });
  ellisLot.position.set(1.6, 0, 14.6);
  ellisLot.rotation.y = Math.atan2(-(4.6 - 1.6), -(15.2 - 14.6));
  L.root.add(ellisLot);
  people.ellisLot = ellisLot;
  const sky = new THREE.HemisphereLight(0x2e3a4c, 0x0c0d0e, 0.4);
  L.root.add(sky);

  // ---------------- building shell: front wall at z 0 with the entrance (x -1.1 .. 1.1)
  L.wallWithGaps('x', 0, -12, 12, [[-1.1, 1.1]], 8, 2.6, facade);
  const pd = sign(L, 'GRAVEHILL POLICE DEPARTMENT', 6, 0.5, { bg: '#1a1b1a', fg: '#d2cdb8' });
  pd.position.set(0, 3.4, 0.09);
  L.root.add(pd);
  const porch = new THREE.PointLight(0xe9dfc6, 5, 9, 1.4);
  porch.position.set(0, 2.9, 1.2);
  L.root.add(porch);
  // windows along the front, a few lit
  const lit = L.track(new THREE.MeshBasicMaterial({ color: 0xbdb59a }));
  for (const x of [-9, -6, -3.5, 3.5, 6, 9]) {
    const on = x === -6 || x === 6;
    const m = L.box([x - 0.8, 1.0, 0.07], [x + 0.8, 2.3, 0.09], on ? lit : glass, { shadow: false });
    m.userData.noRay = true;
    const m2 = L.box([x - 0.8, 4.4, 0.07], [x + 0.8, 5.6, 0.09], x === 3.5 ? lit : glass, { shadow: false });
    m2.userData.noRay = true;
  }

  // ---------------- lobby (x -6..6, z -7..0)
  L.plane(-6, -7, 6, 0, 0, floor);
  L.plane(-6, -7, 6, 0, H, ceil, true);
  L.surface(-6, 6, -7, 0, 'tile');
  L.wall(-6, -7, -6, 0, H, wall);
  L.wall(6, -7, 6, 0, H, wall);
  L.wallWithGaps('x', -7, -6, 6, [[-1.1, 1.1]], H, 2.5, wall);
  // front desk and the sergeant
  L.box([0.9, 0, -4.4], [5.2, 1.1, -3.8], desk, { collide: true });
  L.box([0.9, 1.1, -4.5], [5.2, 1.16, -3.7], metal, { shadow: false });
  const sarge = figure(L, { coat: 0x1a2232, pants: 0x161a24, hair: 0x5a5148, height: 1.8 });
  sarge.position.set(3.0, 0, -5.2);
  sarge.rotation.y = Math.PI;
  L.root.add(sarge);
  people.sarge = sarge;
  anchors.sarge = L.proxy([3.0, 1.1, -5.0], [0.7, 1.9, 0.7]);
  anchors.sargeHead = new THREE.Object3D();
  anchors.sargeHead.position.set(3.0, 1.7, -5.2);
  L.root.add(anchors.sargeHead);
  const deskSign = sign(L, 'FRONT DESK', 1.4, 0.26, { bg: '#20221f', fg: '#c9c4ad' });
  deskSign.position.set(3.05, 2.45, -6.92);
  L.root.add(deskSign);
  // benches and a notice board
  L.box([-5.8, 0, -5.8], [-5.3, 0.46, -1.2], desk, { collide: true });
  const nb = sign(L, '', 2.0, 1.1, { bg: '#5b4a33', fg: '#d8d2bf', lines: ['MISSING', 'WANTED', 'COMMUNITY'] });
  nb.rotation.y = Math.PI / 2;
  nb.position.set(-5.92, 1.6, -3.5);
  L.root.add(nb);
  for (const z of [-2, -5]) {
    const p = new THREE.PointLight(0xe8e6d6, 4.2, 9, 1.4);
    p.position.set(0, H - 0.3, z);
    L.root.add(p);
    const tube = L.track(new THREE.MeshBasicMaterial({ color: 0xdedbc9 }));
    const m = L.box([-0.7, H - 0.05, z - 0.08], [0.7, H - 0.01, z + 0.08], tube, { shadow: false });
    m.userData.noRay = true;
  }

  // ---------------- Homicide bullpen (x -9..9, z -21..-7)
  L.plane(-9, -21, 9, -7, 0, carpet);
  L.plane(-9, -21, 9, -7, H, ceil, true);
  L.surface(-9, 9, -21, -7, 'wood');
  L.wall(-9, -21, -9, -7, H, wall2);
  L.wall(9, -21, 9, -7, H, wall2);
  L.wall(-9, -7, -6, -7, H, wall2);
  L.wall(6, -7, 9, -7, H, wall2);
  L.wallWithGaps('x', -21, -9, 9, [[-1.1, 1.1]], H, 2.3, wall2);
  const hom = sign(L, 'HOMICIDE', 1.4, 0.28, { bg: '#1c1f1d', fg: '#cfcab4' });
  hom.position.set(0, 2.7, -7.08);
  hom.rotation.y = Math.PI;
  L.root.add(hom);
  const homIn = sign(L, 'HOMICIDE', 1.4, 0.28, { bg: '#1c1f1d', fg: '#cfcab4' });
  homIn.position.set(0, 2.7, -7.2 + 0.0);
  L.root.add(homIn);
  homIn.position.z = -6.92;
  homIn.rotation.y = 0;
  // desks: two rows of three
  const screen = L.track(new THREE.MeshBasicMaterial({ color: 0x2b3a3a }));
  const makeDesk = (x: number, z: number, own = false) => {
    L.box([x - 0.8, 0.72, z - 0.42], [x + 0.8, 0.76, z + 0.42], desk);
    L.box([x - 0.78, 0, z - 0.4], [x - 0.7, 0.72, z + 0.4], desk, { shadow: false });
    L.box([x + 0.7, 0, z - 0.4], [x + 0.78, 0.72, z + 0.4], desk, { shadow: false });
    L.box([x + 0.25, 0.05, z - 0.4], [x + 0.7, 0.7, z + 0.35], metal, { shadow: false });
    L.colliders.push({ minX: x - 0.8, maxX: x + 0.8, minZ: z - 0.42, maxZ: z + 0.42 });
    L.box([x - 0.25, 0.76, z - 0.35], [x + 0.25, 0.79, z - 0.2], dark, { shadow: false });
    L.box([x - 0.03, 0.79, z - 0.3], [x + 0.03, 0.98, z - 0.26], dark, { shadow: false });
    const mon = L.box([x - 0.3, 0.98, z - 0.32], [x + 0.3, 1.34, z - 0.28], dark, { shadow: false });
    mon.userData.noRay = true;
    const sc = L.box([x - 0.27, 1.0, z - 0.279], [x + 0.27, 1.32, z - 0.275], own ? L.track(new THREE.MeshBasicMaterial({ color: 0x48655e })) : screen, { shadow: false });
    sc.userData.noRay = true;
    sc.rotation.y = 0;
    // chair (toward +z, where the detective sits)
    L.box([x - 0.24, 0.42, z + 0.55], [x + 0.24, 0.48, z + 1.0], dark, { shadow: false });
    L.box([x - 0.24, 0.48, z + 0.96], [x + 0.24, 1.0, z + 1.02], dark, { shadow: false });
    // paperwork
    const paper = L.mat({ color: 0xd4cfbd, roughness: 0.9 });
    L.box([x + 0.25, 0.76, z - 0.1], [x + 0.6, 0.8, z + 0.2], paper, { shadow: false });
  };
  // the monitors face +z: the desks' working side is +z
  for (const x of [-5, 4]) for (const z of [-10.5, -14, -17.5]) makeDesk(x, z, x === 4 && z === -10.5);
  anchors.mydesk = L.proxy([4, 0.95, -10.5], [1.6, 0.6, 0.9]);
  anchors.ellisdesk = L.proxy([4, 0.9, -14], [1.6, 0.5, 0.9]);
  const nameplate = sign(L, 'DET. A. MILLER', 0.42, 0.07, { bg: '#2a2520', fg: '#d6cfb6' });
  nameplate.position.set(3.3, 0.8, -10.06);
  nameplate.rotation.x = -0.35;
  L.root.add(nameplate);
  const nameplate2 = sign(L, 'DET. ELLIS', 0.42, 0.07, { bg: '#2a2520', fg: '#d6cfb6' });
  nameplate2.position.set(3.3, 0.8, -13.56);
  nameplate2.rotation.x = -0.35;
  L.root.add(nameplate2);
  // the case board on the west wall
  const boardTex = canvasTex(L, 1024, 512, (c) => {
    c.fillStyle = '#d9d8cf';
    c.fillRect(0, 0, 1024, 512);
    c.strokeStyle = '#5a5a55';
    c.lineWidth = 3;
    for (const x of [256, 512, 768]) {
      c.beginPath();
      c.moveTo(x, 20);
      c.lineTo(x, 492);
      c.stroke();
    }
    c.fillStyle = '#26272a';
    c.font = '700 34px "IBM Plex Mono", monospace';
    ['0131-K', '0203-K', '0209-R', '0214-K'].forEach((s, i) => c.fillText(s, 40 + i * 256, 60));
    const r = rng(9);
    for (let col = 0; col < 3; col++)
      for (let i = 0; i < 4; i++) {
        c.fillStyle = r() < 0.5 ? '#f0e6a8' : '#ffffff';
        c.fillRect(30 + col * 256 + r() * 60, 100 + i * 95 + r() * 20, 150, 70);
        c.strokeStyle = '#999';
        c.strokeRect(30 + col * 256 + r() * 60, 100 + i * 95 + r() * 20, 150, 70);
      }
  });
  const board = new THREE.Mesh(L.track(new THREE.PlaneGeometry(4, 2)), L.mat({ map: boardTex, roughness: 0.6 }));
  board.rotation.y = Math.PI / 2;
  board.position.set(-8.92, 1.6, -13.5);
  L.root.add(board);
  anchors.board = L.proxy([-8.85, 1.6, -13.5], [0.12, 2, 4]);
  // coffee corner
  L.box([-8.9, 0, -20.6], [-7.6, 0.9, -19.2], desk, { collide: true });
  L.box([-8.6, 0.9, -20.3], [-8.0, 1.35, -19.9], dark, { shadow: false });
  anchors.coffee = L.proxy([-8.3, 1.1, -20.1], [0.7, 0.6, 0.6]);
  // windows on the east wall: night
  const nightWin = L.track(new THREE.MeshBasicMaterial({ color: 0x0e1520 }));
  for (const z of [-10, -14, -18]) {
    const m = L.box([8.92, 1.0, z - 1], [8.94, 2.3, z + 1], nightWin, { shadow: false });
    m.userData.noRay = true;
  }
  // fluorescent ceiling
  for (const [x, z] of [
    [-4, -10],
    [4, -10],
    [-4, -15],
    [4, -15],
    [0, -19.5],
  ]) {
    const p = new THREE.PointLight(0xe2e6dc, 3.6, 9, 1.4);
    p.position.set(x, H - 0.3, z);
    L.root.add(p);
    const tube = L.track(new THREE.MeshBasicMaterial({ color: 0xdde2d6 }));
    const m = L.box([x - 0.7, H - 0.05, z - 0.1], [x + 0.7, H - 0.01, z + 0.1], tube, { shadow: false });
    m.userData.noRay = true;
  }

  // ---------------- briefing room (x -6..6, z -30..-21), its door shut until the record is filed
  L.plane(-6, -30, 6, -21, 0, carpet);
  L.plane(-6, -30, 6, -21, H, ceil, true);
  L.surface(-6, 6, -30, -21, 'wood');
  L.wall(-6, -30, -6, -21, H, wall);
  L.wall(6, -30, 6, -21, H, wall);
  L.wall(-6, -30, 6, -30, H, wall);
  const bsign = sign(L, 'BRIEFING', 1.0, 0.24, { bg: '#1c1f1d', fg: '#cfcab4' });
  bsign.position.set(0, 2.6, -20.92);
  L.root.add(bsign);
  const leafPivot = new THREE.Group();
  leafPivot.position.set(-1.1, 0, -21);
  L.box([0, 0, -0.04], [2.2, 2.28, 0.04], L.mat({ color: 0x4a3d30, roughness: 0.7 }), { parent: leafPivot });
  L.root.add(leafPivot);
  const doorCollider = { minX: -1.1, maxX: 1.1, minZ: -21.1, maxZ: -20.9 };
  L.colliders.push(doorCollider);
  anchors.briefdoor = L.proxy([0, 1.1, -20.85], [2.2, 2.2, 0.2]);
  // table, chairs, the screen
  L.box([-1.3, 0.72, -27.2], [1.3, 0.77, -23.4], desk, { collide: true });
  for (const z of [-26.4, -24.6]) {
    for (const x of [-1.75, 1.75]) {
      L.box([x - 0.22, 0.42, z - 0.22], [x + 0.22, 0.47, z + 0.22], dark, { shadow: false });
      L.box([x + (x < 0 ? -0.24 : 0.2), 0.47, z - 0.22], [x + (x < 0 ? -0.2 : 0.24), 0.95, z + 0.22], dark, { shadow: false });
    }
  }
  const screenTex = canvasTex(L, 1024, 576, (c) => {
    c.fillStyle = '#0c1a22';
    c.fillRect(0, 0, 1024, 576);
    c.fillStyle = '#c9d6d8';
    c.font = '700 64px "IBM Plex Mono", monospace';
    c.fillText('CASE 0214-K', 60, 120);
    c.font = '400 40px "IBM Plex Mono", monospace';
    c.fillText('NATHAN COLE, 41', 60, 210);
    c.fillText('WEST TENEMENTS #307', 60, 270);
    c.fillText('REPORTED 04:12', 60, 330);
  });
  const scr = new THREE.Mesh(L.track(new THREE.PlaneGeometry(3.2, 1.8)), L.track(new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false })));
  scr.position.set(0, 1.75, -29.92);
  scr.userData.noRay = true;
  L.root.add(scr);
  const screenLight = new THREE.PointLight(0x9fc0d0, 2.2, 7, 1.6);
  screenLight.position.set(0, 1.7, -29);
  L.root.add(screenLight);
  const p = new THREE.PointLight(0xe2e6dc, 3.2, 9, 1.4);
  p.position.set(0, H - 0.3, -25);
  L.root.add(p);
  // Helena at the screen, Maya at the table, Ellis by the wall with the coffee
  const helena = figure(L, { coat: 0x2a2c30, pants: 0x18191c, hair: 0x6b6158, height: 1.72, longHair: false });
  helena.position.set(0.6, 0, -28.6);
  L.root.add(helena);
  helena.rotation.y = Math.PI;
  people.helena = helena;
  anchors.helenaHead = new THREE.Object3D();
  anchors.helenaHead.position.set(0.6, 1.64, -28.6);
  L.root.add(anchors.helenaHead);
  const maya = figure(L, { coat: 0x4a4f55, pants: 0x202226, hair: 0x120f0e, height: 1.64, seated: true, longHair: true });
  maya.position.set(-1.75, 0.47, -25.5);
  maya.rotation.y = -Math.PI / 2;
  L.root.add(maya);
  people.maya = maya;
  const ellisIn = figure(L, { coat: 0x3c3a36, pants: 0x1c1c20, hair: 0x2a1d14, height: 1.7, long: true, longHair: true });
  ellisIn.position.set(3.4, 0, -23.2);
  ellisIn.rotation.y = Math.atan2(-(-1.2), -(-2.4));
  L.root.add(ellisIn);
  people.ellisIn = ellisIn;
  L.colliders.push({ minX: 0.3, maxX: 0.9, minZ: -28.9, maxZ: -28.3 }, { minX: 3.15, maxX: 3.65, minZ: -23.45, maxZ: -22.95 });
  // keeps the brief's people out of sight until it starts
  for (const g of [helena, maya, ellisIn]) g.visible = false;

  const fl = snow(L, 800, 14, 7);
  L.root.add(fl.points);

  let open = 0;
  let opening = false;
  const zone: Zone = {
    id: 'station',
    L,
    floorAt: null,
    anchors,
    people,
    bg: 0x05070a,
    fog: 0x07090b,
    fogDensity: 0.045,
    update(dt, _t, eye) {
      fl.points.visible = eye.z > -0.5;
      if (fl.points.visible) fl.update(dt, eye);
      if (opening && open < 1) {
        open = Math.min(1, open + dt * 1.2);
        leafPivot.rotation.y = -open * 1.45;
      }
    },
  };
  return {
    zone,
    openDoor: () => {
      opening = true;
      const i = L.colliders.indexOf(doorCollider);
      if (i >= 0) L.colliders.splice(i, 1);
    },
  };
}

// ------------------------------------------------------------------ the world

export function buildCh02(quality: Quality): Ch02World {
  const scene = new THREE.Scene();
  const ride = { speed: 0, marks: {} as Record<string, number> };
  const station = buildStation(scene, quality);
  const zones: Record<ZoneId, Zone> = {
    building: buildBuilding(scene, quality),
    street: buildStreet(scene, quality),
    car: buildCar(scene, quality, ride),
    station: station.zone,
  };
  const shadowSize = quality === 'high' ? 1024 : 512;
  const flashlight = new THREE.SpotLight(0xf1ead8, 14, 14, 0.42, 0.55, 1.4);
  flashlight.castShadow = quality !== 'low';
  flashlight.shadow.mapSize.set(shadowSize, shadowSize);
  flashlight.shadow.bias = -0.0006;
  flashlight.shadow.camera.near = 0.1;
  for (const z of Object.values(zones)) z.L.root.visible = false;
  return {
    scene,
    flashlight,
    zones,
    ride: {
      get speed() {
        return ride.speed;
      },
      set speed(v: number) {
        ride.speed = v;
      },
      landmark(id) {
        ride.marks[id] = -150;
      },
    },
    openBriefDoor: station.openDoor,
    show(id) {
      for (const z of Object.values(zones)) z.L.root.visible = z.id === id;
      const z = zones[id];
      scene.background = new THREE.Color(z.bg);
      scene.fog = new THREE.FogExp2(z.fog, z.fogDensity);
      return z;
    },
    dispose() {
      for (const z of Object.values(zones)) z.L.dispose();
    },
  };
}
