import * as THREE from 'three';
import { LevelBuilder } from '../game/level';
import type { Quality } from '../systems/settings';
import { concreteTexture, floorTexture, tileTexture } from '../render/textures';
import { makeTape, plainPaint, tapeTex } from '../chapters/ch01/props';
import { canvasTex, figure, rng, sign, snow } from './kit';
import { buildSedan, type Sedan } from './cars';
import { crossingTex, driftTex } from './grime';
import { audio } from '../systems/audio';
import { loadAssets } from '../game/assets';
import { buildTenement, groundMats } from './streetBlocks';
import { buildExterior, buildRecycling, ALLEY_Y } from './tenement/exterior';
import { ENTRANCE, MAIN_X, YARD as PLAN_YARD } from './tenement/plan';

/**
 * The world outside the West Tenements building, shared by every chapter (KREVLIS is one game): one scene, four
 * zones; only the zone in use is shown (the others are hidden, which also turns their lights off), and each zone has
 * its own floor plan.
 *
 *   building  given by the caller (buildWorld's second argument): the WEST TENEMENTS building (world/tenement), or
 *             CHAPTER 02's older lobby until that chapter is rebuilt.
 *   street    In front of the tenement: snow, the patrol car, Ellis and her car.
 *   car       Inside Ellis's car; the street outside slides past.
 *   station   Gravehill PD: the car park, the front desk, Homicide, the briefing room.
 *
 * Moved here from chapters/ch02/world.ts (2026-12-18, user request), names and paths only.
 * Everything is code-built (the HANDOFF rule: stand-ins are marked). People are PLACEHOLDER figures until character
 * models exist.
 */

export type ZoneId = 'building' | 'street' | 'car' | 'station';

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

export interface World {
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

/** How far the main door stands back from the pavement, across the yard (design v2.6: z 12.4 to -3.25). */
export const YARD = PLAN_YARD;
/** Where Ellis stands on the pavement by her car (CHAPTER 02 talks to her there; CHAPTER 01 has her upstairs). */
export const STREET_ELLIS = { x: MAIN_X - 6.6, z: -3.25 - 3.3 } as const;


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

// ------------------------------------------------------------------ street (in front of the tenement)

function buildStreet(scene: THREE.Scene, quality: Quality): Zone {
  const L = new LevelBuilder();
  L.castShadows = quality !== 'low';
  scene.add(L.root);
  const anchors: Record<string, THREE.Object3D> = {};
  const people: Record<string, THREE.Group> = {};

  // Design v2.6, 9: the street turned round into the building's own coordinates. The yard is the L's inside (x west of
  // -10.45, z -3.25 to the front wall at 12.4), the pavement and the road south of it, the row across the road facing
  // the building. Things that stood in the old street keep their places, turned 180° about the old origin: R() below
  // (plan.ts streetToNew, the 'road' part).
  const R = (x: number, z: number): [number, number] => [MAIN_X - x, -3.25 - z];
  // the block across: its front this far south of the street's origin (z -3.25), so its yard (15.65 m, as ours) runs
  // from the far pavement's back edge (z -19.25) to its front wall; turned about the road's middle
  const OPP_FRONT = 19.25 + 15.65 - 3.25;
  const OPP_PIVOT = (12.4 + (-3.25 - OPP_FRONT)) / 2;
  const ground = groundMats(L);
  const snowMat = L.mat({ color: 0xa9aeac, roughness: 1 });
  const curb = L.mat({ color: 0x5c5f5c, roughness: 0.9 });
  const W0 = 14;
  const W1 = -60;
  const WIDTH = W0 - W1;
  // the yard (and the ground round the building's sides), a little paler: more snow on it
  const yard = ground.walk(WIDTH, 30.85) as THREE.MeshStandardMaterial;
  yard.color.set(0x8e9291);
  L.plane(W1, -3.25, W0, 27.6, 0.0, yard);
  // a path cleared from the pavement to the main door
  const path = ground.walk(1.8, 15.65) as THREE.MeshStandardMaterial;
  path.color.set(0x6f7372);
  L.plane(MAIN_X - 0.9, -3.25, MAIN_X + 0.9, 12.4, 0.004, path);
  // the back alley, half a metre lower (three steps down from the back door), a wall along its far side
  const alley = ground.walk(WIDTH, 4.4) as THREE.MeshStandardMaterial;
  alley.color.set(0x7a7e7d);
  L.plane(W1, 27.6, W0, 32, ALLEY_Y, alley);
  const alleyWall = L.mat({ color: 0x4a4744, roughness: 0.95 });
  L.box([W1, ALLEY_Y - 0.1, 32], [W0, 2.2, 32.3], alleyWall, { shadow: false });
  for (const [a, b] of [
    [7.95, W0],
    [W1, -50.9],
  ])
    L.box([a, ALLEY_Y - 0.1, 27.6], [b, 0.0, 27.75], curb, { shadow: false });
  // pavement, kerb, road, the far pavement (old street: 0..4, 4..12, 12..16)
  L.plane(W1, -7.25, W0, -3.25, 0.0, ground.walk(WIDTH, 4));
  L.box([W1, 0, -7.25], [W0, 0.12, -7.1], curb, { shadow: false });
  L.box([W1, 0, -7.1], [W0, 0.08, -6.75], snowMat, { shadow: false });
  L.plane(W1, -15.25, W0, -7.25, -0.02, ground.road(WIDTH, 8));
  // snow banked against both kerbs, grey with slush on its road side (world/grime.ts)
  const drift = driftTex(L);
  drift.repeat.set(WIDTH / 9, 1);
  const driftMat = L.mat({ map: drift, transparent: true, depthWrite: false, roughness: 0.95 });
  const decal = (x0: number, z0: number, x1: number, z1: number, y: number, mat: THREE.Material, turn: number) => {
    const across = turn % Math.PI === 0;
    const m = new THREE.Mesh(L.track(new THREE.PlaneGeometry(across ? x1 - x0 : z1 - z0, across ? z1 - z0 : x1 - x0)), mat);
    m.rotation.set(-Math.PI / 2, 0, turn);
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    m.receiveShadow = true;
    m.userData.noRay = true;
    L.root.add(m);
  };
  // the texture's v = 0 (solid snow) against the kerb: the near kerb at z -7.25, the far one at -15.25
  decal(W1, -7.95, W0, -7.25, -0.012, driftMat, 0);
  decal(W1, -15.25, W0, -14.55, -0.012, driftMat, Math.PI);
  // a zebra crossing a little east of the door, worn and snowed over; the bars lie along the traffic
  const crossMat = L.mat({ map: crossingTex(L), transparent: true, depthWrite: false, roughness: 0.6 });
  decal(-31.9, -15.1, -28.9, -7.4, -0.008, crossMat, Math.PI / 2);
  L.plane(W1, -19.25, W0, -15.25, 0.0, ground.walk(WIDTH, 4));
  L.surface(-51, 5, -19.45, 12.4, 'concrete');

  // WEST TENEMENTS itself: brick, its windows where its rooms are (world/tenement/exterior.ts)
  const n0 = L.root.children.length;
  const ext = buildExterior(L);
  const extNodes = L.root.children.slice(n0);
  // the row across the road (the photo blocks, world/streetBlocks.ts), turned to face the building
  const across = new THREE.Group();
  across.rotation.y = Math.PI;
  across.position.set(MAIN_X, 0, -3.25);
  L.root.add(across);
  // the photo blocks stand back either side of the copy of our building (below), level with its front
  for (const x of [-50, 52]) {
    const n0 = L.root.children.length;
    const c0 = L.colliders.length;
    buildTenement(L, { across: OPP_FRONT, x });
    for (const o of L.root.children.slice(n0)) across.add(o);
    L.colliders.length = c0;
  }
  L.colliders.push({ minX: W1, maxX: W0, minZ: -20.05, maxZ: -19.45 });
  // the way in (used only by CHAPTER 01's walk in, see chapters/ch01/approach.ts): the main door's outside face
  anchors.entrance = L.proxy([ENTRANCE.x, ENTRANCE.y, ENTRANCE.z - 0.02], [1.7, 2.3, 0.16]);
  const entryLight = new THREE.PointLight(0xe6d6b2, 3.2, 6, 1.6);
  entryLight.position.set(ext.canopy.x, 2.5, ext.canopy.z + 0.6);
  L.root.add(entryLight);
  // police tape from the door to two posts in the yard, and on along the yard: the same printed tape as 307's corridor
  const tapeMat = L.mat({ map: tapeTex(L), roughness: 0.45, metalness: 0, side: THREE.DoubleSide });
  const pole = L.mat({ color: 0x272828, roughness: 0.6 });
  const tz = 12.4 - 1.63;
  for (const x of [MAIN_X - 2.6, MAIN_X + 2.6]) L.box([x - 0.03, 0, tz - 0.03], [x + 0.03, 1.05, tz + 0.03], pole, { collide: true });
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
  tape(MAIN_X + 2.6, tz, MAIN_X + 1.0, 12.3);
  tape(MAIN_X - 2.6, tz, MAIN_X - 1.0, 12.3);
  tape(MAIN_X + 2.6, tz, MAIN_X + 6.5, tz);

  // the recycling bays (design v2.6, 9): along the west wing's yard wall, no roof
  const r0 = L.root.children.length;
  buildRecycling(L);
  const recNodes = L.root.children.slice(r0);

  // Across the road, set back across a yard of its own: a second block built the same as ours, turned half round about
  // the road's middle, so its front faces ours over the street. It is a copy for looking at only: no colliders, nothing
  // to aim at. buildWorld() adds a copy of the building's interior to it, so lit windows have rooms behind them.
  const opposite = new THREE.Group();
  opposite.rotation.y = Math.PI;
  opposite.position.set(2 * MAIN_X, 0, 2 * OPP_PIVOT);
  for (const o of [...extNodes, ...recNodes]) if (!(o instanceof THREE.Light)) opposite.add(lookOnly(o.clone(true)));
  // its yard, the ground round it and the far pavement's edge
  const oyard = ground.walk(WIDTH, 30.85) as THREE.MeshStandardMaterial;
  oyard.color.set(0x8e9291);
  opposite.add(lookOnly(L.plane(W1, -3.25, W0, 27.6, 0.0, oyard)));
  const opath = ground.walk(1.8, 15.65) as THREE.MeshStandardMaterial;
  opath.color.set(0x6f7372);
  opposite.add(lookOnly(L.plane(MAIN_X - 0.9, -3.25, MAIN_X + 0.9, 12.4, 0.004, opath)));
  const oLight = new THREE.PointLight(0xe6d6b2, 2.4, 6, 1.6);
  oLight.position.set(ext.canopy.x, 2.5, ext.canopy.z + 0.6);
  opposite.add(oLight);
  L.root.add(opposite);
  L.root.userData.opposite = opposite;

  // the patrol car, lights going; Ellis's unmarked sedan at the kerb (both turned with the street)
  const patrol = buildSedan(L, { paint: 0x111214, police: true, plate: 'GPD 27', snowy: true });
  const [px, pz] = R(-7.0, 5.4);
  patrol.g.position.set(px, 0, pz);
  patrol.g.rotation.y = -Math.PI / 2;
  L.root.add(patrol.g);
  L.colliders.push({ minX: px - 2.5, maxX: px + 2.5, minZ: pz - 1.0, maxZ: pz + 1.0 });
  anchors.patrol = L.proxy([px, 0.9, pz], [4.8, 1.6, 1.9]);
  const car = sedan(L, 0x2b2f33);
  const [cx, cz] = R(5.2, 5.2);
  car.g.position.set(cx, 0, cz);
  car.g.rotation.y = -Math.PI / 2;
  L.root.add(car.g);
  L.colliders.push({ minX: cx - 2.5, maxX: cx + 2.5, minZ: cz - 1.0, maxZ: cz + 1.0 });
  const [dx, dz] = R(4.6, 4.2);
  anchors.carDoor = L.proxy([dx, 0.95, dz], [1.1, 1.3, 0.25]);

  const ellis = figure(L, { coat: 0x3c3a36, pants: 0x1c1c20, hair: 0x2a1d14, height: 1.7, long: true, longHair: true });
  ellis.position.set(STREET_ELLIS.x, 0, STREET_ELLIS.z);
  ellis.rotation.y = Math.PI;
  L.root.add(ellis);
  people.ellis = ellis;
  L.colliders.push({ minX: STREET_ELLIS.x - 0.25, maxX: STREET_ELLIS.x + 0.25, minZ: STREET_ELLIS.z - 0.25, maxZ: STREET_ELLIS.z + 0.25 });
  anchors.ellisHead = new THREE.Object3D();
  anchors.ellisHead.position.set(STREET_ELLIS.x, 1.6, STREET_ELLIS.z);
  L.root.add(anchors.ellisHead);
  anchors.ellis = L.proxy([STREET_ELLIS.x, 1.0, STREET_ELLIS.z], [0.6, 1.8, 0.6]);

  // street lamps along both pavements (one across stays dead), the arms over the road
  for (const x of [11, 2, -8.45, -14.25, -21.25, -26.95, -39, -46.5]) lampPost(L, L.root, x, -6.85, true, -1, 11);
  for (const x of [-11.45, -23.95, -36]) lampPost(L, L.root, x, -15.65, true, 1, 11);
  lampPost(L, L.root, -17.95, -15.65, false, 1);
  const moon = new THREE.HemisphereLight(0x2e3a4c, 0x0c0d0e, 0.45);
  L.root.add(moon);

  // the street ends in the dark both ways; the yard's open east end has a low hedge line; no crossing the road
  L.colliders.push(
    { minX: 4.6, maxX: 5.0, minZ: -19.45, maxZ: -3.25 },
    { minX: -51.3, maxX: -50.9, minZ: -19.45, maxZ: 12.4 },
    { minX: -50.9, maxX: 4.6, minZ: -15.25, maxZ: -14.85 },
  );
  const fl = snow(L, 1100, 16, 8);
  L.root.add(fl.points);
  const traffic = passingTraffic(L);
  const signals = crossingSignals(L);
  const lens = patrol.g.userData.barLens as THREE.MeshStandardMaterial[];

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
      const redOn = phase === 0 || phase === 1;
      patrol.bar[0].intensity = redOn ? 9 : 0;
      patrol.bar[1].intensity = redOn ? 0 : 9;
      lens[0].emissiveIntensity = redOn ? 2.6 : 0.25;
      lens[1].emissiveIntensity = redOn ? 0.25 : 2.6;
      traffic.update(dt, eye);
      signals.update(t);
    },
  };
}

/**
 * The crossing's two signal poles and the road markings (tools/blender/crossing_street.glb, built in this zone's
 * coordinates). Five in the morning: the amber flashers on each pole blink in turn, a second each, and throw a little
 * yellow light on the snow; the pedestrian heads keep their own slow cycle (red, then green, green blinking at the end).
 */
function crossingSignals(L: LevelBuilder): { update(t: number): void } {
  const mats: Record<string, THREE.MeshStandardMaterial> = {};
  // one amber light per pole, moved to whichever lamp is lit (two lights, not four)
  const glow = [
    { light: new THREE.PointLight(0xffb030, 0, 7, 1.6), x: -32.4, z: -6.95 },
    { light: new THREE.PointLight(0xffb030, 0, 7, 1.6), x: -28.4, z: -15.55 },
  ];
  for (const g of glow) L.root.add(g.light);
  void loadAssets([{ id: 'crossing', file: 'crossing_street.glb', placeholder: false }], {
    L,
    anchors: {},
    focus: {},
    bind: {
      crossing: (root) => {
        root.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (!m || !(o as THREE.Mesh).isMesh) return;
          if (m.name.startsWith('line_') || m.name === 'xsign') {
            m.transparent = true;
            m.depthWrite = false;
            m.polygonOffset = true;
            m.polygonOffsetFactor = -1;
            o.castShadow = false;
          }
          if (m.name === 'xsign') m.side = THREE.DoubleSide;
          if (m.name.startsWith('flash_')) m.emissive.set(0xffa020);
          if (m.name.startsWith('walk_')) {
            m.emissive.set(0xffffff);
            m.emissiveMap = m.map;
          }
          if (/^(flash|walk)_/.test(m.name)) {
            o.userData.noRay = true;
            mats[m.name] = m;
          }
        });
      },
    },
  });
  return {
    update(t) {
      const aOn = Math.floor(t) % 2 === 0;
      if (mats.flash_a) mats.flash_a.emissiveIntensity = aOn ? 3 : 0.05;
      if (mats.flash_b) mats.flash_b.emissiveIntensity = aOn ? 0.05 : 3;
      for (const g of glow) {
        g.light.position.set(g.x, 3.31, g.z + (aOn ? -0.3 : 0.3));
        g.light.intensity = 2.2;
      }
      // pedestrian cycle, 42 s: red 30 s, green 12 s (blinking for the last 4)
      const c = t % 42;
      const green = c >= 30 && (c < 38 || Math.floor(c * 2) % 2 === 0);
      if (mats.walk_red) mats.walk_red.emissiveIntensity = c < 30 ? 1.6 : 0.04;
      if (mats.walk_green) mats.walk_green.emissiveIntensity = green ? 1.6 : 0.04;
    },
  };
}

/**
 * Cars that sometimes pass on the road in front of the building (design v2.7, 8): a street at five in the morning in
 * the snow, so one every 20 to 40 seconds, slowly (about 25 km/h), lamps on, with the hiss of wet tyres. They keep to
 * the far lanes of the road (the parked patrol car and Ellis's car stand in the near lane), come out of the dark past
 * one end of the street and go into it past the other. The player cannot step onto the road, so nothing meets them.
 * Decoration only: no line, evidence or choice.
 */
function passingTraffic(L: LevelBuilder): { update(dt: number, eye: THREE.Vector3): void } {
  const FROM = 22;
  const TO = -68;
  const SPEED = 7;
  const CROSS_X = -30.4;
  const paints = [0x2b2d30, 0x5a5e62, 0x1d2a3a, 0x4a1e1e, 0x8a8c88];
  const pool: Sedan[] = paints.slice(0, 2).map((paint, k) => {
    const car = buildSedan(L, { paint, lit: true, plate: k ? 'KR 5583' : 'GH 2091' });
    car.g.visible = false;
    L.root.add(car.g);
    return car;
  });
  interface Run {
    car: Sedan;
    x: number;
    dir: 1 | -1;
    sound: { set(level: number, pan: number): void; stop(): void };
    seen: number;
  }
  const runs: Run[] = [];
  let wait = 6 + Math.random() * 10;
  // the sound stops if this zone stops being updated (the player went indoors)
  let lastSeen = 0;
  window.setInterval(() => {
    if (performance.now() - lastSeen > 400) for (const r of runs) r.sound.set(0, 0);
  }, 250);
  return {
    update(dt, eye) {
      lastSeen = performance.now();
      wait -= dt;
      if (wait <= 0) {
        wait = 20 + Math.random() * 20;
        const car = pool.find((c) => !c.g.visible);
        if (car) {
          const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
          // one lane each way: heading +x in the near lane (kept to the centre line, clear of the parked cars),
          // heading -x in the far lane
          const z = dir === 1 ? -10.4 : -13.25;
          const paint = paints[Math.floor(Math.random() * paints.length)];
          ((car.g.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial).color.set(paint);
          car.g.position.set(dir === 1 ? TO : FROM, 0, z);
          car.g.rotation.y = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
          car.g.visible = true;
          runs.push({ car, x: car.g.position.x, dir, sound: audio.passingCar(), seen: 0 });
        }
      }
      for (let i = runs.length - 1; i >= 0; i--) {
        const r = runs[i];
        // ease off to about half speed over the last dozen metres before the crossing, pick up again past it
        const ahead = (CROSS_X - r.x) * r.dir;
        const slow = ahead > -3 && ahead < 14 ? Math.sin(Math.PI * (ahead + 3) / 17) : 0;
        const v = SPEED * (1 - 0.5 * slow);
        r.x += r.dir * v * dt;
        r.car.g.position.x = r.x;
        const d = Math.hypot(r.x - eye.x, r.car.g.position.z - eye.z);
        const near = Math.max(0, 1 - d / 40);
        r.sound.set(near * near * (v / SPEED), 0);
        if ((r.dir === 1 && r.x > FROM) || (r.dir === -1 && r.x < TO)) {
          r.sound.stop();
          r.car.g.visible = false;
          runs.splice(i, 1);
        }
      }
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

/** Marks a copy as scenery: never aimed at (noRay), never casting shadows (they would cost a second building's worth). */
function lookOnly<T extends THREE.Object3D>(o: T): T {
  o.traverse((n) => {
    n.userData.noRay = true;
    (n as THREE.Mesh).castShadow = false;
  });
  return o;
}

/** True when the object and every node above it are shown (a hidden zone or group hides what is in it). */
export function shownChain(o: THREE.Object3D | null): boolean {
  for (let n = o; n; n = n.parent) if (!n.visible) return false;
  return true;
}

// ------------------------------------------------------------------ the world

/** The building zone: built first after the station, into the same scene, like the other zones. */
export type BuildingZone = (scene: THREE.Scene, quality: Quality) => Zone;

export function buildWorld(quality: Quality, buildBuilding: BuildingZone): World {
  const scene = new THREE.Scene();
  const ride = { speed: 0, marks: {} as Record<string, number> };
  const station = buildStation(scene, quality);
  const zones: Record<ZoneId, Zone> = {
    building: buildBuilding(scene, quality),
    street: buildStreet(scene, quality),
    car: buildCar(scene, quality, ride),
    station: station.zone,
  };
  // the block across the road gets a copy of the building's rooms behind its windows (lights left out: scenery only)
  const opposite = zones.street.L.root.userData.opposite as THREE.Group | undefined;
  if (opposite) {
    const rooms = zones.building.L.root.clone(true);
    const lights: THREE.Object3D[] = [];
    rooms.traverse((n) => {
      if (n instanceof THREE.Light) lights.push(n);
    });
    for (const n of lights) n.removeFromParent();
    rooms.visible = true;
    opposite.add(lookOnly(rooms));
  }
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
