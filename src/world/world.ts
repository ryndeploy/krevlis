import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import aaronIdUrl from '../assets/characters/aaron_id.jpg';
import helenaIdUrl from '../assets/characters/helena_id.jpg';
import ellisIdUrl from '../assets/characters/ellis_id.jpg';
import tomIdUrl from '../assets/characters/tom_id.jpg';
import benIdUrl from '../assets/characters/ben_id.jpg';
import { LevelBuilder } from '../game/level';
import type { Quality } from '../systems/settings';
import { StillShadows } from '../render/lighter';
import { Sight, STATION_SIGHT } from '../render/sight';
import { makeTape, tapeTex } from '../chapters/ch01/props';
import { roadside, type Roadside, type RoadsideKind } from './roadside';
import { cornerStore } from './cornerStore';
import { buildCabin, CABIN_AIR, type Cabin } from './cabin';
import { CELLS_AT, supplyCabinet } from './supplyCabinet';
import { canvasTex, figure, keepOut, rng, sign, sleet, snow } from './kit';
import { dressPerson } from './person';
import { stationMat, stationDoorMat } from './stationTex';
import { buildSedan, CarLights, type Sedan } from './cars';
import { crossingTex, driftTex } from './grime';
import { audio, type Weather } from '../systems/audio';
import type { Tx } from '../game/text';
import { setDoorOpen, swingDoors, type SwingDoor, type TenementBuild } from './tenement/build';

/** A door of the station: its anchor is `door:<id>` in the station's anchors. */
export interface StationDoor extends SwingDoor {
  id: string;
  name: Tx;
  locked: boolean;
  /** The lever handles (one each side of every solid leaf); glass doors have none. */
  levers: THREE.Group[];
  /** Counts 1 -> 0 while the levers are pressed down and let go (0.45 s): set on every use, locked or not. */
  press: number;
}
import { loadAssets } from '../game/assets';
import type { MillScene, Person } from './millScene';
import type { Flat307 } from './tenement/flat307';
import type { HallChair } from './tenement/hallChair';
import { buildSawmill } from './sawmill';
import { loadStationModel } from './stationModel';
import { buildTenement, groundMats } from './streetBlocks';
import { buildExterior, buildRecycling, ALLEY_Y, STOOP, STOOP_AREA, yardFloor } from './tenement/exterior';
import { buildStreetProps } from './streetProps';
import { gatherPictures, HungParts, LONG_SIGNS, mergeDecals, mergeLevel, mergeScenery, onePass } from '../game/mergeLevel';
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
 *   sawmill   Gravehill Sawmill (sawmill.ts), built for CHAPTER 02 ACT 03 only: when it starts there, or on the way in from ACT 02.
 *
 * Moved here from chapters/ch02/world.ts (2026-12-18, user request), names and paths only.
 * Everything is code-built (the HANDOFF rule: stand-ins are marked). People are PLACEHOLDER figures until character
 * models exist.
 */

export type ZoneId = 'building' | 'street' | 'car' | 'station' | 'sawmill';

export interface Zone {
  id: ZoneId;
  L: LevelBuilder;
  /** Floor height lookup for zones that are not flat (the stairwell); null = flat at 0. */
  floorAt: ((x: number, z: number, y: number) => number | null) | null;
  /** Ray targets and focus points by id. */
  anchors: Record<string, THREE.Object3D>;
  people: Record<string, THREE.Group>;
  /** The tenement's own parts, for an ACT that moves some of them ('building' only). */
  building?: TenementBuild;
  /** The caretaker, where the ACT has him ('building' only). */
  walt?: Person;
  /** The lobby's guard in his booth, where the chapter has him ('building' only). */
  guard?: Person;
  /** The chair in 3F's corridor, where the chapter has it (hallChair.ts). */
  chair?: HallChair;
  /** Flat 307, where the ACT goes into it (tenement/flat307.ts). */
  flat?: Flat307;
  /** What comes down on someone standing here (the eye): null under a roof, on a dry day, or in a place with no sky. */
  sky?: (eye: THREE.Vector3) => Weather | null;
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
  /** One pass of the wipers, now: called with their sound, so that the two keep time. */
  wipe(): void;
  /** Something only the inside mirror shows, in the car (null: nothing more), and where that mirror hangs. */
  behind(o: THREE.Object3D | null): void;
  readonly mirror: THREE.Vector3;
}

export interface World {
  scene: THREE.Scene;
  flashlight: THREE.SpotLight;
  zones: Record<ZoneId, Zone>;
  ride: CarRide;
  /** Opens the briefing-room door (and takes it out of the floor plan). */
  openBriefDoor(): void;
  /** CHAPTER 02 ACT 02's weather (C-03), at the station only: the car park's fall, the Homicide windows, the sky. Snow is how the station always was. */
  setStationWeather(w: Weather): void;
  /** The same weather over the sawmill's yard. */
  setSawmillWeather(w: Weather): void;
  /** The same weather over the tenement's street, where it stands by day. */
  setStreetWeather(w: Weather): void;
  /** That street at noon: the sun due south, over the road (CHAPTER 02 ACT 05). */
  setStreetNoon(): void;
  /** The tenement and its street put up anew by day, in place of those of the night (CHAPTER 02 ACT 04). */
  newDay(building: BuildingZone): void;
  /** The station's dawn by the story's clock, minutes after midnight (05:15 = 315 .. 07:00 = 420). */
  setStationTime(minutes: number): void;
  /** The station's doors (설계안 경찰서): open ones swing about their hinge; locked ones stay shut. Not saved. */
  stationDoors: StationDoor[];
  /** The sawmill's doors (their anchors are `door:<id>` too), and the hand on one: false when it is locked. */
  sawmillDoors: StationDoor[];
  /** ACT 03's people and Nathan's locker (null while the sawmill is not built). */
  mill: MillScene | null;
  useSawmillDoor(d: StationDoor): boolean;
  /** Builds the sawmill if this world has none yet (the drive there from ACT 02); resolves when its models are in. */
  addSawmill(): Promise<void>;
  /** Opens or shuts a door; false (nothing happens) when it is locked. */
  useStationDoor(d: StationDoor): boolean;
  show(id: ZoneId): Zone;
  /**
   * Takes places off the graphics card (their meshes and pictures; everything stays in the game's own memory, and goes
   * back up by itself should one be shown again). Until 2026-12-26 every place ever seen stayed there to the end.
   */
  rest(ids: ZoneId[]): void;
  dispose(): void;
}

// ------------------------------------------------------------------ shared pieces

/** How far the main door stands back from the pavement, across the yard (design v2.6: z 12.4 to -3.25). */
export const YARD = PLAN_YARD;
/** Where Ellis stands on the pavement by her car (CHAPTER 02 talks to her there; CHAPTER 01 has her upstairs). */
export const STREET_ELLIS = { x: MAIN_X - 6.6, z: -3.25 - 3.3 } as const;


const lampHeads = new WeakMap<LevelBuilder, { lit?: THREE.Material; dead?: THREE.Material }>();

function lampPost(L: LevelBuilder, parent: THREE.Object3D, x: number, z: number, light: boolean, arm = 1, power = 7): THREE.PointLight | null {
  const pole = L.mat({ color: 0x2a2c2c, roughness: 0.6, metalness: 0.4 });
  L.box([x - 0.07, 0, z - 0.07], [x + 0.07, 5.2, z + 0.07], pole, { parent, shadow: false });
  L.box([x - 0.05, 5.1, z], [x + 0.05, 5.18, z + 0.9 * arm], pole, { parent, shadow: false });
  const heads = (lampHeads.get(L) ?? lampHeads.set(L, {}).get(L))!; // every lamp's glass alike: they go into one mesh
  const lampMat = (heads[light ? 'lit' : 'dead'] ??= L.track(new THREE.MeshBasicMaterial({ color: light ? 0xffc27a : 0x2a2622 })));
  const head = L.box([x - 0.18, 4.98, z + 0.75 * arm - 0.22], [x + 0.18, 5.1, z + 0.75 * arm + 0.22], lampMat, { parent, shadow: false });
  head.userData.noRay = true;
  if (!light) return null;
  const p = new THREE.PointLight(0xffb36b, power, power > 7 ? 18 : 16, power > 7 ? 1.4 : 1.5);
  p.position.set(x, 4.8, z + 0.75 * arm);
  parent.add(p);
  return p;
}

// ------------------------------------------------------------------ street (in front of the tenement)

/** `day`: a February morning (CHAPTER 02 ACT 04): lamps out, the patrol car quiet, Ellis inside, the pool car at the kerb. */
function buildStreet(scene: THREE.Scene, quality: Quality, townOf: (L: LevelBuilder) => Roadside, day = false): Zone & { setWeather(w: Weather): void; noon(): void } {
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
  const W0 = 36;
  const W1 = -86;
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
  // (2026-12-22) snowier, with the trodden strip down its middle: thin, grey snow where people walk
  const pave = ground.walk(WIDTH, 4) as THREE.MeshStandardMaterial;
  pave.color.set(0x8a8e8d);
  L.plane(W1, -7.25, W0, -3.25, 0.0, pave);
  const trod = ground.walk(WIDTH, 1.2) as THREE.MeshStandardMaterial;
  trod.color.set(0x676b6a);
  L.plane(W1, -5.75, W0, -4.55, 0.003, trod);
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
  const ext = buildExterior(L, day);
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
    // (2026-12-24, less lag) scenery: one mesh per material, each block for itself
    const block = new THREE.Group();
    across.add(block);
    for (const o of L.root.children.slice(n0)) block.add(o);
    mergeScenery(block, (g) => L.track(g));
    L.colliders.length = c0;
  }
  // (2026-12-26, user) the ends of the street: stand-in buildings of other kinds past our own block and the one across
  {
    const town = townOf(L);
    const ends = new THREE.Group();
    for (const [kind, x, far, seed] of [['shops2', 20.4, false, 3], ['garage', -63, false, 4], ['house', 19, true, 5], ['house', 29.5, true, 9], ['offices', -63.5, true, 7]] as const) {
      const { mesh } = town.build(kind, 1, seed);
      mesh.position.set(x, 0, far ? -19.4 : -3.05);
      mesh.rotation.y = far ? Math.PI / 2 : -Math.PI / 2;
      ends.add(mesh);
    }
    mergeScenery(ends, (g) => L.track(g));
    L.root.add(ends);
  }
  // the corner store, in the yard of the block across, its front on the far pavement (2026-12-28, user)
  const store = cornerStore(L, day);
  store.position.set(-9.5, 0, -19.5);
  L.root.add(store);
  L.colliders.push({ minX: W1, maxX: W0, minZ: -20.05, maxZ: -19.45 });
  // the way in (used only by CHAPTER 01's walk in, see chapters/ch01/approach.ts): the main door's outside face
  anchors.entrance = L.proxy([ENTRANCE.x, ENTRANCE.y + STOOP, ENTRANCE.z - 0.02], [1.7, 2.3, 0.16]);
  const entryLight = new THREE.PointLight(0xe6d6b2, 3.2, 6, 1.6);
  entryLight.position.set(ext.canopy.x, 2.5 + STOOP, ext.canopy.z + 0.6);
  if (!day) L.root.add(entryLight);
  // police tape from the door to two posts in the yard, and on along the yard: the same printed tape as 307's corridor
  const tapeMat = L.mat({ map: tapeTex(L), roughness: 0.45, metalness: 0, side: THREE.DoubleSide });
  const pole = L.mat({ color: 0x272828, roughness: 0.6 });
  const tz = 12.4 - 1.63;
  for (const x of [MAIN_X - 2.6, MAIN_X + 2.6]) L.box([x - 0.03, 0, tz - 0.03], [x + 0.03, 1.05, tz + 0.03], pole, { collide: true });
  const tape = (x0: number, z0: number, x1: number, z1: number, y = 0.98, y1 = y) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const sag = Math.min(0.22, len * 0.035);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      pts.push(new THREE.Vector3(x0 + (x1 - x0) * t, y + (y1 - y) * t - sag * 4 * t * (1 - t), z0 + (z1 - z0) * t));
    }
    // the tape's flat side faces across its run
    const face = new THREE.Vector3(-(z1 - z0), 0, x1 - x0).normalize();
    const m = makeTape(L, tapeMat, pts, face, { twist: 0.15 });
    m.userData.noRay = true;
    L.root.add(m);
  };
  // tied to the stoop's railing posts at the landing (the door is up the steps now)
  tape(MAIN_X + 2.6, tz, STOOP_AREA.x1 - 0.04, STOOP_AREA.zLanding + 0.02, 0.98, STOOP + 0.86);
  tape(MAIN_X - 2.6, tz, STOOP_AREA.x0 + 0.04, STOOP_AREA.zLanding + 0.02, 0.98, STOOP + 0.86);
  tape(MAIN_X + 2.6, tz, MAIN_X + 6.5, tz);

  // the recycling bays (design v2.6, 9): along the west wing's yard wall, no roof
  const r0 = L.root.children.length;
  buildRecycling(L);
  const recNodes = L.root.children.slice(r0);
  // the hydrant, benches, snow banks (world/streetProps.ts)
  // (only where the street is seen: the block's width and a little either side)
  buildStreetProps(L, -52, 8);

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
  oLight.position.set(ext.canopy.x, 2.5 + STOOP, ext.canopy.z + 0.6);
  if (!day) opposite.add(oLight);
  L.root.add(opposite);
  L.root.userData.opposite = opposite;

  // the patrol car, lights going; Ellis's unmarked sedan at the kerb (both turned with the street)
  const patrol = buildSedan(L, { paint: 0x111214, police: true, plate: 'GPD 12', snowy: true });
  const [px, pz] = R(-7.0, 5.4);
  patrol.g.position.set(px, 0, pz);
  patrol.g.rotation.y = -Math.PI / 2;
  L.root.add(patrol.g);
  L.colliders.push({ minX: px - 2.5, maxX: px + 2.5, minZ: pz - 1.0, maxZ: pz + 1.0 });
  anchors.patrol = L.proxy([px, 0.9, pz], [4.8, 1.6, 1.9]);
  // Ellis's unmarked car: the same detailed saloon as the patrol car (2026-12-20: the old box car had no textures)
  const car = buildSedan(L, { paint: 0x2b2f33, plate: 'GH 4471', snowy: true });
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
  mergeScenery(ellis, (g) => L.track(g)); // the stand-in moves no limb: one mesh, not thirteen
  ellis.visible = !day;
  if (!day) L.colliders.push({ minX: STREET_ELLIS.x - 0.25, maxX: STREET_ELLIS.x + 0.25, minZ: STREET_ELLIS.z - 0.25, maxZ: STREET_ELLIS.z + 0.25 });
  anchors.ellisHead = new THREE.Object3D();
  anchors.ellisHead.position.set(STREET_ELLIS.x, 1.6, STREET_ELLIS.z);
  L.root.add(anchors.ellisHead);
  anchors.ellis = L.proxy([STREET_ELLIS.x, 1.0, STREET_ELLIS.z], [0.6, 1.8, 0.6]);

  // street lamps along both pavements (one across stays dead), the arms over the road
  for (const x of [11, 2, -8.45, -14.25, -21.25, -26.95, -39, -46.5]) lampPost(L, L.root, x, -6.85, !day, -1, 11);
  for (const x of [-11.45, -23.95, -36]) lampPost(L, L.root, x, -15.65, !day, 1, 11);
  lampPost(L, L.root, -17.95, -15.65, false, 1);
  const moon = new THREE.HemisphereLight(0x2e3a4c, 0x0c0d0e, 0.45);
  L.root.add(moon);
  // by day the car he came in, between the other two
  const pool = day ? buildSedan(L, { paint: 0x1d2126, plate: 'GPD 27' }) : null;
  if (pool) {
    pool.g.position.set(-18.55, 0, -8.5);
    pool.g.rotation.y = -Math.PI / 2;
    L.root.add(pool.g);
    L.colliders.push({ minX: -21.05, maxX: -16.05, minZ: -9.5, maxZ: -7.5 });
  }

  // the street ends in the dark both ways; the yard's open east end has a low hedge line; no crossing the road
  L.colliders.push(
    { minX: 4.6, maxX: 5.0, minZ: -19.45, maxZ: -3.25 },
    { minX: -51.3, maxX: -50.9, minZ: -19.45, maxZ: 12.4 },
    { minX: -50.9, maxX: 4.6, minZ: -15.25, maxZ: -14.85 },
  );
  const fl = snow(L, 1100, 16, 8);
  L.root.add(fl.points);
  const drops = day ? sleet(L) : null;
  if (drops) L.root.add(drops.lines);
  if (day) {
    // no lamp burns, and what glowed so as to be made out at night is seen by the sky now
    const seen = new Set<THREE.Material>();
    const lamps: THREE.Object3D[] = [];
    L.root.traverse((o) => {
      if ((o as THREE.PointLight).isPointLight) lamps.push(o);
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!m || Array.isArray(m) || seen.has(m)) return;
      seen.add(m);
      if (m.emissive && m.emissiveIntensity) m.emissiveIntensity *= 0.1;
    });
    for (const o of lamps) o.removeFromParent();
  }
  const traffic = passingTraffic(L, day);
  const signals = crossingSignals(L, day);
  const lens = patrol.g.userData.barLens as THREE.MeshStandardMaterial[];
  // (2026-12-22, less lag) everything that never moves and is never used becomes one mesh per material. Left alone:
  // the cars (parked and passing), Ellis, the interaction anchors, and whatever mergeLevel itself keeps (hidden,
  // tagged, transparent). The block across the road is merged in buildWorld, once its rooms are in.
  gatherPictures(L.root, (d) => L.track(d), LONG_SIGNS); // the notices and plates, on a few sheets (2026-12-28)
  mergeLevel(L.root, [patrol.g, car.g, ...(pool ? [pool.g] : []), ellis, ...Object.values(anchors)], (g) => L.track(g), true, true);

  // the sun low in the south-east, on the building's front; its shadow is drawn once, and again when all is in
  const sun = new THREE.DirectionalLight(0xe2dccd, 1);
  let redraw = [0.1, 4];
  if (day) {
    sun.position.set(12, 26, -34);
    sun.target.position.set(-19, 0, 0);
    sun.castShadow = quality !== 'low';
    sun.shadow.mapSize.setScalar(quality === 'high' ? 4096 : 2048);
    const cam = sun.shadow.camera;
    cam.left = -36;
    cam.right = 36;
    cam.bottom = -24;
    cam.top = 24;
    cam.near = 4;
    cam.far = 90;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.05;
    sun.shadow.autoUpdate = false;
    L.root.add(sun, sun.target);
  }
  const SKY: Record<Weather, { sky: number; skyCol: number; sun: number; sunCol: number; air: number; fog: number }> = {
    snow: { sky: 5.4, skyCol: 0xc2ccd4, sun: 1.6, sunCol: 0xe4e8ea, air: 0xb0b8bd, fog: 0.014 },
    sleet: { sky: 4.2, skyCol: 0xa8b5bf, sun: 0.7, sunCol: 0xc6d0d8, air: 0x8a9399, fog: 0.02 },
    overcast: { sky: 4.2, skyCol: 0xb8c6d4, sun: 5.5, sunCol: 0xffdcae, air: 0xb6bdc0, fog: 0.01 },
  };

  let now: Weather = 'snow';
  const zone: Zone & { setWeather(w: Weather): void; noon(): void } = {
    noon() {
      sun.position.set(-19, 30, -36);
      redraw = [0.1];
    },
    sky: () => (day ? now : 'snow'),
    id: 'street',
    L,
    setWeather(w) {
      now = w;
      if (!day) return;
      const k = SKY[w];
      moon.intensity = k.sky;
      moon.color.set(k.skyCol);
      moon.groundColor.set(0x8a8c8e);
      sun.intensity = k.sun;
      sun.color.set(k.sunCol);
      zone.bg = zone.fog = k.air;
      zone.fogDensity = k.fog;
      fl.points.visible = w === 'snow';
      drops!.lines.visible = w === 'sleet';
    },
    // the yard is level but for the stoop up to the main door (tenement/exterior.ts)
    floorAt: (x, z) => yardFloor(x, z),
    anchors,
    people,
    bg: 0x05070a,
    fog: 0x07090c,
    fogDensity: 0.055,
    update(dt, t, eye) {
      if (fl.points.visible) fl.update(dt, eye);
      if (day) {
        if (drops!.lines.visible) drops!.update(dt, eye);
        redraw = redraw.map((s) => s - dt);
        if (redraw.some((s) => s <= 0)) {
          redraw = redraw.filter((s) => s > 0);
          sun.shadow.needsUpdate = true;
        }
        traffic.update(dt, eye);
        signals.update(t);
        return;
      }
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
  zone.setWeather('snow');
  return zone;
}

/**
 * The crossing's two signal poles and the road markings (tools/blender/crossing_street.glb, built in this zone's
 * coordinates). Five in the morning: the amber flashers on each pole blink in turn, a second each, and throw a little
 * yellow light on the snow; the pedestrian heads keep their own slow cycle (red, then green, green blinking at the end).
 */
function crossingSignals(L: LevelBuilder, day = false): { update(t: number): void } {
  const mats: Record<string, THREE.MeshStandardMaterial> = {};
  // one amber light per pole, moved to whichever lamp is lit (two lights, not four)
  const glow = [
    { light: new THREE.PointLight(0xffb030, 0, 7, 1.6), x: -32.4, z: -6.95 },
    { light: new THREE.PointLight(0xffb030, 0, 7, 1.6), x: -28.4, z: -15.55 },
  ];
  if (!day) for (const g of glow) L.root.add(g.light);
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
        mergeScenery(root, (g) => L.track(g)); // the lamps blink by their materials: nothing in it moves
        // the painted lines and the signs, each colour one mesh (2026-12-27: 20 meshes, each drawn twice)
        const flat: THREE.Mesh[] = [];
        root.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh && /^(line_|xsign)/.test((m.material as THREE.Material).name)) flat.push(m);
        });
        mergeDecals(flat, (g) => L.track(g));
        onePass(root);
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
 * Where a thing with lamps waits when it is not about: far below, never hidden. Hiding a lamp changes how many shine, and
 * every shader of the place is made again for the new number: the game stopped each time a car came by (2026-12-24).
 */
const AWAY = -500;

/**
 * Cars that sometimes pass on the road in front of the building (design v2.7, 8): a street at five in the morning in
 * the snow, so one every 20 to 40 seconds, slowly (about 25 km/h), lamps on, with the hiss of wet tyres. They keep to
 * the far lanes of the road (the parked patrol car and Ellis's car stand in the near lane), come out of the dark past
 * one end of the street and go into it past the other. The player cannot step onto the road, so nothing meets them.
 * Decoration only: no line, evidence or choice.
 */
function passingTraffic(L: LevelBuilder, day = false): { update(dt: number, eye: THREE.Vector3): void } {
  const FROM = 34;
  const TO = -84;
  // (2026-12-22, user request: too slow) about 47 km/h on a snowy street, easing to half at the crossing
  const SPEED = 13;
  const CROSS_X = -30.4;
  const paints = [0x2b2d30, 0x5a5e62, 0x1d2a3a, 0x4a1e1e, 0x8a8c88];
  // (2026-12-22, user request: more traffic) up to six cars about, one every 2-4 s
  const pool: Sedan[] = [...paints, paints[0]].map((paint, k) => {
    const car = buildSedan(L, { paint, repaint: true, lit: !day, plate: k ? 'KR 5583' : 'GH 2091' });
    car.g.position.y = AWAY;
    L.root.add(car.g);
    return car;
  });
  interface Run {
    car: Sedan;
    x: number;
    dir: 1 | -1;
    sound: { set(level: number, pan: number): void; stop(): void };
    seen: number;
    /** the recorded pass-by is playing for this car (the synthesised one stays silent) */
    rec: boolean;
  }
  const runs: Run[] = [];
  const lamps = day ? null : new CarLights(L.root, 2);
  // both ways in turn, uneven, but never more than two in a row the same way (2026-12-27, user)
  let last: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  let same = 0;
  // the moon (2026-12-22, user request): a pale disc with a faint halo, high over the road and the block across it (seen turning back from the door), behind the falling snow.
  // The camera sees only 60 m, so it rides along with the eye at 50 m, always in the same part of the sky.
  const MOON_DIR = new THREE.Vector3(0.35, 0.77, -0.53).normalize();
  const moonTex = (() => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const c = cv.getContext('2d')!;
    const halo = c.createRadialGradient(128, 128, 20, 128, 128, 128);
    halo.addColorStop(0, 'rgba(200,210,220,0.35)');
    halo.addColorStop(1, 'rgba(200,210,220,0)');
    c.fillStyle = halo;
    c.fillRect(0, 0, 256, 256);
    const disc = c.createRadialGradient(118, 118, 4, 128, 128, 30);
    disc.addColorStop(0, '#eef1f2');
    disc.addColorStop(0.85, '#c9cfd2');
    disc.addColorStop(1, 'rgba(190,198,204,0)');
    c.fillStyle = disc;
    c.beginPath();
    c.arc(128, 128, 30, 0, Math.PI * 2);
    c.fill();
    // a few darker seas
    c.fillStyle = 'rgba(120,128,136,0.35)';
    for (const [x, y, r] of [[118, 120, 8], [136, 132, 6], [124, 140, 5], [138, 116, 4]]) {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
    const t = L.track(new THREE.CanvasTexture(cv));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const moonSprite = new THREE.Sprite(L.track(new THREE.SpriteMaterial({ map: moonTex, fog: false, depthWrite: false, transparent: true })));
  moonSprite.scale.set(9, 9, 1);
  moonSprite.renderOrder = -1;
  moonSprite.userData.noRay = true;
  if (!day) L.root.add(moonSprite);
  let wait = 1 + Math.random() * 2;
  // the sound stops if this zone stops being updated (the player went indoors)
  let lastSeen = 0;
  window.setInterval(() => {
    if (performance.now() - lastSeen > 400) for (const r of runs) r.sound.set(0, 0);
  }, 250);
  return {
    update(dt, eye) {
      lastSeen = performance.now();
      moonSprite.position.copy(eye).addScaledVector(MOON_DIR, 50);
      wait -= dt;
      if (wait <= 0) {
        wait = 2 + Math.random() * 2;
        const car = pool.find((c) => c.g.position.y === AWAY);
        if (car) {
          const dir: 1 | -1 = same >= 2 || Math.random() < 0.5 ? (last === 1 ? -1 : 1) : last;
          same = dir === last ? same + 1 : 1;
          last = dir;
          // one lane each way: heading +x in the near lane (kept to the centre line, clear of the parked cars),
          // heading -x in the far lane
          const z = dir === 1 ? -10.4 : -13.25;
          const paint = paints[Math.floor(Math.random() * paints.length)];
          (car.g.userData.paint as THREE.MeshStandardMaterial).color.set(paint);
          car.g.position.set(dir === 1 ? TO : FROM, 0, z);
          car.g.rotation.y = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
          // the recording, timed so that it is loudest as the car passes the player (about; the car slows at the crossing)
          const x0 = car.g.position.x;
          const tNear = ((eye.x - x0) * dir) / SPEED;
          const across = Math.abs(z - eye.z);
          const rec = tNear > 0.5 && across < 40 && audio.carPass(tNear, Math.max(0.15, 1 - across / 40), 0);
          runs.push({ car, x: x0, dir, sound: audio.passingCar(), seen: 0, rec });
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
        r.sound.set(r.rec ? 0 : 0.6 * near * near * (v / SPEED), 0);
        if ((r.dir === 1 && r.x > FROM) || (r.dir === -1 && r.x < TO)) {
          r.sound.stop();
          r.car.g.position.y = AWAY;
          runs.splice(i, 1);
        }
      }
      lamps?.update(dt, runs.map((r) => r.car.g), eye);
    },
  };
}

// ------------------------------------------------------------------ inside Ellis's car

/** Metres of road one repeat of its picture covers. */
const ROAD_REPEAT = 20;

/** A salted two-lane road in the snow, 12 m wide: bare wet wheel tracks, slush between and beside them, worn lines. */
function roadTex(L: LevelBuilder): THREE.CanvasTexture {
  const W = 1024;
  const H = 2048;
  const r = rng(303);
  const X = (x: number) => ((x + 6) / 12) * W;
  const t = canvasTex(L, W, H, (c) => {
    c.fillStyle = '#26282a';
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 26000; i++) {
      const v = 26 + r() * 46;
      c.fillStyle = `rgba(${v},${v + 1},${v + 3},0.5)`;
      c.fillRect(r() * W, r() * H, 1 + r() * 2.4, 1 + r() * 3);
    }
    // the lines, broken where the plough and the years have worn them
    const line = (x: number, w: number, colour: string) => {
      for (let y = 0; y < H; y += 6) {
        if (r() < 0.12) continue;
        c.globalAlpha = 0.5 + r() * 0.4;
        c.fillStyle = colour;
        c.fillRect(X(x) + r() * 1.5, y, (w / 12) * W, 6);
      }
      c.globalAlpha = 1;
    };
    line(-2.02, 0.11, '#a8842e');
    line(-1.8, 0.11, '#a8842e');
    line(1.86, 0.11, '#a9aaa6');
    line(-5.6, 0.11, '#a9aaa6');
    // slush: thick on the shoulders, thin between the tracks; every blob is drawn again a length on, so it repeats clean
    const tracks = [-4.6, -3.1, -0.78, 0.78];
    for (let i = 0; i < 15000; i++) {
      const x = -6 + r() * 12;
      const near = Math.min(...tracks.map((k) => Math.abs(x - k)));
      const out = Math.max(0, Math.abs(x + 1.9) - 3.9) / 2;
      if (r() > (near < 0.24 ? 0.05 : Math.min(0.9, 0.16 + (near - 0.24) * 0.4)) + out) continue;
      const v = 118 + r() * 60;
      c.fillStyle = `rgba(${v},${v + 3},${v + 6},${0.1 + r() * 0.3 + out * 0.3})`;
      const [y, a, b] = [r() * H, 3 + r() * 11, 5 + r() * 26];
      for (const dy of [-H, 0, H]) {
        if (y + dy < -40 || y + dy > H + 40) continue;
        c.beginPath();
        c.ellipse(X(x), y + dy, a, b, (r() - 0.5) * 0.2, 0, 7);
        c.fill();
      }
    }
  });
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 260 / ROAD_REPEAT);
  t.userData.live = true; // it runs under the car: its repeat is not to be worked into a mesh (mergeLevel)
  return t;
}

function buildCar(scene: THREE.Scene, quality: Quality, ride: { speed: number; marks: Record<string, number> }, townOf: (L: LevelBuilder) => Roadside): Zone & { wipe(): void; cabin: Cabin } {
  const L = new LevelBuilder();
  L.castShadows = quality !== 'low';
  scene.add(L.root);
  const anchors: Record<string, THREE.Object3D> = {};
  const people: Record<string, THREE.Group> = {};
  // the cabin itself (cabin.ts), seen from Aaron's seat: act01's spawn in the car, eyes 1.62 m above his feet
  const cabinParts = buildCabin(L, scene, 0x2b2f33, new THREE.Vector3(0.38, 1.15, 0.2));
  anchors.glove = L.proxy([0.435, 0.745, -0.71], [0.4, 0.2, 0.05]);
  anchors.glove.userData.box = cabinParts.glove;
  const ellis = figure(L, { coat: 0x3c3a36, pants: 0x1c1c20, hair: 0x2a1d14, height: 1.7, seated: true, longHair: true });
  ellis.position.set(-0.38, 0.48, 0.18);
  L.root.add(ellis);
  people.ellis = ellis;
  mergeScenery(ellis, (g) => L.track(g)); // as in the street: one mesh
  anchors.ellisHead = new THREE.Object3D();
  anchors.ellisHead.position.set(-0.38, 1.36, 0.18);
  L.root.add(anchors.ellisHead);
  // cabin light: the dash and the street
  const cabin = new THREE.PointLight(0x8aa69a, 0.75, 2.6, 2);
  cabin.position.set(0, 0.95, -0.6);
  L.root.add(cabin);
  // what little light the snow outside gives everything in the car, so that no side of it is pitch black
  L.root.add(new THREE.HemisphereLight(0x8fa0aa, 0x4a5054, 1.5));
  // the headlights: two dipped beams that lie on the road ahead, the nearer verge caught in their edge
  for (const x of [-0.62, 0.62]) {
    const head = new THREE.SpotLight(0xfff0d6, 620, 80, 0.42, 0.85, 1.2);
    // a little over the lamps themselves, or the beam only grazes the road and lights nothing on it
    head.position.set(x, 1.35, -3.45);
    head.target.position.set(x * 1.6 + 0.35, -1.1, -24);
    L.root.add(head, head.target);
  }

  // their own tail lamps on the snow behind, which is what the mirrors have to show
  const tail = new THREE.SpotLight(0xffa890, 520, 60, 0.75, 0.9, 1.3);
  tail.position.set(0, 1.3, 2.7);
  tail.target.position.set(0, -1.2, 16);
  L.root.add(tail, tail.target);

  // the road, and what slides past: he drives in the right-hand lane, the double yellow line on Ellis's side
  const asphalt = L.mat({ map: roadTex(L), roughness: 0.82 });
  const lane = asphalt.map!;
  L.plane(-6, -220, 6, 40, -0.15, asphalt);
  const verge = L.mat({ color: 0x8d9290, roughness: 1 });
  L.plane(-44, -220, -6, 40, -0.12, verge);
  L.plane(6, -220, 44, 40, -0.12, verge);
  const scroll = new THREE.Group();
  L.root.add(scroll);
  const LOOP = 256;
  /** `side` and `half` (its length) are a building's: it makes way for a landmark. */
  type Mover = { o: THREE.Object3D; z: number; side?: 1 | -1; half?: number };
  const movers: Mover[] = [];
  const lamps: THREE.Vector3[] = [];
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    lampPost(L, g, 0, 0, false, -1);
    mergeScenery(g, (d) => L.track(d));
    g.position.set(7, -0.15, 0);
    scroll.add(g);
    movers.push({ o: g, z: -LOOP + i * 32 });
    lamps.push(g.position);
  }
  // (2026-12-26, user) the town going by: stand-in buildings of many kinds (roadside.ts), each side its own row that
  // fills the loop, gaps between them
  const town = townOf(L);
  const rows: [1 | -1, RoadsideKind[]][] = [
    [1, ['shops2', 'house', 'garage', 'flats', 'house', 'warehouse', 'shops3', 'lot', 'church', 'offices', 'house']],
    [-1, ['warehouse', 'shops3', 'tower', 'house', 'offices', 'shops2', 'house', 'flats', 'garage', 'lot', 'house']],
  ];
  for (const [side, kinds] of rows) {
    const row = kinds.map((k, i) => town.build(k, side, side * 40 + 60 + i));
    const gap = (LOOP - row.reduce((n, b) => n + b.len, 0)) / row.length;
    let z = -LOOP + 40;
    for (const { mesh, len } of row) {
      mesh.position.set(side * 9, -0.15, 0);
      scroll.add(mesh);
      movers.push({ o: mesh, z: z + len / 2, side, half: len / 2 });
      z += len + gap;
    }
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
    g.position.y = AWAY;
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
    g.position.y = AWAY;
    scroll.add(g);
    marks.quik = g;
  }
  // two lights travel with the nearest lamps
  const pass = [new THREE.PointLight(0xffb36b, 0, 14, 1.5), new THREE.PointLight(0xffb36b, 0, 14, 1.5)];
  pass.forEach((p) => L.root.add(p));
  // the car ahead: its tail lights and, close up, its back in the beams. It keeps its distance and leaves them behind
  // when Ellis slows to turn in
  const lead = new THREE.Group();
  {
    const c = buildSedan(L, { paint: 0x4a3a34, plate: 'GH 7730', snowy: true });
    c.g.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.emissive?.getHex() === 0xff2010) m.emissiveIntensity = 2.4;
    });
    lead.add(c.g);
    lead.position.y = -0.15;
    L.root.add(lead);
    mergeScenery(lead, (g) => L.track(g));
  }
  // the other way: cars come toward them on the far side of the double yellow line (2026-12-27, user: all of it went one
  // way), now one alone, now two close together. Their lamps are what the dark shows of them first
  const haloTex = canvasTex(L, 64, 64, (c) => {
    const r = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,246,226,1)');
    r.addColorStop(0.18, 'rgba(255,240,210,0.55)');
    r.addColorStop(0.5, 'rgba(255,232,196,0.12)');
    r.addColorStop(1, 'rgba(255,232,196,0)');
    c.fillStyle = r;
    c.fillRect(0, 0, 64, 64);
  });
  // the glare round both lamps, one mesh: it comes through the snow before the car does
  const haloGeo = (() => {
    const quads = [-0.62, 0.62].map((x) => new THREE.PlaneGeometry(1.5, 1.5).rotateY(Math.PI).translate(x, 0.72, -2.55));
    const geo = L.track(mergeGeometries(quads)!);
    quads.forEach((q) => q.dispose());
    return geo;
  })();
  const oncoming = [0x5a5e62, 0x4a1e1e].map((paint, i) => {
    const c = buildSedan(L, { paint, repaint: true, lit: true, plate: i ? 'KR 3075' : 'GH 6612' });
    c.g.rotation.y = Math.PI;
    c.g.position.set(-3.85, AWAY, 0);
    const glare = L.track(new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    const halo = new THREE.Mesh(haloGeo, glare);
    halo.userData.noRay = true;
    c.g.add(halo);
    L.root.add(c.g);
    return { g: c.g, glare, z: 0, on: false };
  });
  const theirs = new CarLights(L.root, 1, 0.2);
  const beside = new THREE.Vector3(-3.85, 0, -6);
  let next = 5;
  let ahead = -16;
  let was = 0;
  const fl = snow(L, 850, 16, 4, 0.8);
  keepOut(fl.points, [CABIN_AIR]);
  L.root.add(fl.points);
  const atCar = new THREE.Vector3(0, 0, -4);
  return {
    id: 'car',
    L,
    floorAt: null,
    anchors,
    people,
    bg: 0x05070a,
    fog: 0x07090c,
    fogDensity: 0.045,
    wipe: cabinParts.wipe,
    cabin: cabinParts,
    update(dt, t) {
      const v = 13 * ride.speed;
      for (const m of movers) {
        m.z += v * dt;
        if (m.z > 40) {
          m.z -= LOOP;
          m.o.visible = true;
        }
        // where a landmark stands, no other building does
        if (m.side) for (const [id, side] of [['ruby', 1], ['quik', -1]] as const) {
          const at = ride.marks[id];
          if (at !== undefined && at < -100 && m.side === side && Math.abs(m.z - at) < m.half! + 9.5) m.o.visible = false;
        }
        m.o.position.z = m.z;
      }
      for (const [id, g] of Object.entries(marks)) {
        const z = ride.marks[id];
        if (z === undefined) continue;
        ride.marks[id] = z + v * dt;
        g.position.y = ride.marks[id] < 45 ? 0 : AWAY;
        g.position.z = ride.marks[id];
      }
      lane.offset.y = (lane.offset.y + (v * dt) / ROAD_REPEAT) % 1;
      // the two lamps nearest ahead / alongside light the cabin as they go by
      const near = [...lamps].sort((a, b) => Math.abs(a.z + 2) - Math.abs(b.z + 2)).slice(0, 2);
      near.forEach((p, i) => {
        pass[i].position.set(p.x - 0.75, 4.6, p.z);
        pass[i].intensity = 7 * Math.max(0, 1 - Math.abs(p.z + 2) / 30);
      });
      fl.update(dt, atCar, 0.1, v * 0.8);
      // level with them once both are moving; it was already going when they pull out, and goes on when they slow
      if (was === 0 && ride.speed > 0) ahead = -13;
      was = ride.speed;
      if (ride.speed > 0) ahead -= (1 - ride.speed) * 13 * dt;
      lead.position.z = ahead + Math.sin(t * 0.21) * 1.8 - 3;
      lead.position.x = Math.sin(t * 0.33) * 0.12;
      lead.visible = ride.speed > 0 && ahead > -75;
      // at their own 47 km/h and his together; standing still, he is passed at theirs
      if (ride.speed > 0) next -= dt;
      if (next <= 0) {
        const car = oncoming.find((c) => !c.on);
        next = Math.random() < 0.3 ? 1.6 : 6 + Math.random() * 7;
        if (car) {
          car.on = true;
          car.z = -120;
          (car.g.userData.paint as THREE.MeshStandardMaterial).color.setHex([0x2b2d30, 0x5a5e62, 0x1d2a3a, 0x4a1e1e, 0x8a8c88][Math.floor(Math.random() * 5)]);
          audio.carPass(118 / (13 + v), 0.45, -0.5);
        }
      }
      for (const c of oncoming) {
        if (!c.on) continue;
        c.z += (13 + v) * dt;
        c.on = c.z < 45;
        c.g.position.y = c.on ? -0.15 : AWAY;
        c.g.position.z = c.z;
        // out of the dark at 58 m (the picture ends at 60), and thinner close by, where the lamps themselves are seen
        c.glare.opacity = THREE.MathUtils.smoothstep(c.z, -58, -34) * (1 - 0.6 * THREE.MathUtils.smoothstep(c.z, -26, -8));
      }
      theirs.update(dt, oncoming.filter((c) => c.on).map((c) => c.g), beside);
      cabinParts.update(dt, t, ride.speed, 0.2 + 0.05 * (pass[0].intensity + pass[1].intensity));
      // the road under the wheels
      L.root.position.y = ride.speed > 0 ? Math.sin(t * 13) * 0.003 * ride.speed : 0;
    },
  };
}

// ------------------------------------------------------------------ Gravehill PD

function buildStation(
  scene: THREE.Scene,
  quality: Quality,
): { zone: Zone; openDoor: () => void; setWeather: (w: Weather) => void; setTime: (minutes: number) => void; doors: StationDoor[]; useDoor: (d: StationDoor) => boolean } {
  const L = new LevelBuilder();
  L.castShadows = quality !== 'low';
  scene.add(L.root);
  const anchors: Record<string, THREE.Object3D> = {};
  const people: Record<string, THREE.Group> = {};

  const lot = stationMat(L, 'asphalt', { roughness: 0.9 });
  const snowMat = L.mat({ color: 0xa9aeac, roughness: 1 });
  const facade = stationMat(L, 'facade', { roughness: 0.95 });
  // walls: ivory paint over block, the lower metre light green (설계안 6. 재질)
  const wall = stationMat(L, 'paint', { low: 0xb4cba8 });
  const floor = stationMat(L, 'lobby', { roughness: 0.6 });
  const ceil = stationMat(L, 'ceil', { roughness: 1 });
  const desk = L.mat({ color: 0x4a3c2e, roughness: 0.7 });
  const metal = L.mat({ color: 0x5b5f60, roughness: 0.5, metalness: 0.5 });
  const dark = L.mat({ color: 0x151617, roughness: 0.6 });
  const glass = L.mat({ color: 0x111820, roughness: 0.15, metalness: 0.4 });
  // 2026-12-20 (룡 approved the two-storey design, step ②): the station's own coordinates. The origin is the middle of
  // the front door's outer sill, +z north (into the building), -x east, y up, metres. Floor x 14..-14, z 0..20.
  // 1F floor 0 (ceiling 4.5), 2F floor 5.0 (ceiling 9.5), the parapet top 10.9. The lobby (x 4..-4, z 0..9) is open to
  // 9.5. Locked rooms are empty shells behind locked doors. Walls and doors carry a height band (Collider.yMin/yMax),
  // so a 1F wall never stops someone upstairs and the other way round.
  const F2 = 5.0;
  const supplies = supplyCabinet(L);
  const H1 = 5.0; // 1F walls run up to the slab (the ceiling hides the top 0.5)
  const H2 = 4.5;
  const TOP = 10.9;
  const lino = stationMat(L, 'lino', { roughness: 0.7 });
  // the solid doors: painted steel (2026-12-21, door.jpg, the station's own texture), laid on each leaf so it turns with it
  const doorWood = stationDoorMat(L);
  const doorGlass = L.mat({ color: 0x1a232b, roughness: 0.1, metalness: 0.5, transparent: true, opacity: 0.45 });
  const alu = L.mat({ color: 0x8c9092, roughness: 0.4, metalness: 0.7 });

  // ---------------- the car park and the front yard (설계안 7, 9; step ⑥). The ground outside lies 0.45 m under the
  // building's floor: three steps of 0.15 and a ramp climb to the wide landing at the front door (floor 0), so
  // nothing inside the building moves. The lot is z -2..-22 (the snowbank at -24).
  const G = -0.45;
  const yard = new THREE.Group();
  yard.position.y = G;
  L.root.add(yard);
  L.plane(-18, -24, 16, 0, G, lot);
  L.surface(-18, 16, -24, 0, 'concrete');
  const paint = L.track(new THREE.MeshBasicMaterial({ color: 0x6f7270 }));
  for (let i = 0; i <= 9; i++) {
    const x = -14.6 + i * 2.8;
    if (x > -4 && x < 4) continue; // the drive up to the steps
    const m = L.box([x - 0.05, 0.005, -15], [x + 0.05, 0.01, -9], paint, { parent: yard, shadow: false });
    m.userData.noRay = true;
  }
  L.box([-18, 0, -24], [16, 0.4, -23.4], snowMat, { parent: yard, collide: true });
  // the lot's edges: west and east, and from there to the building's corners
  L.colliders.push(
    { minX: 16, maxX: 16.4, minZ: -24, maxZ: 0.4 },
    { minX: -18.4, maxX: -18, minZ: -24, maxZ: 0.4 },
    { minX: 14.3, maxX: 16, minZ: 0, maxZ: 0.4 },
    { minX: -18, maxX: -14.3, minZ: 0, maxZ: 0.4 },
  );
  for (const [x0, x1] of [
    [14.3, 16],
    [-18, -14.3],
  ])
    L.box([x0, 0, 0], [x1, 0.5, 0.4], snowMat, { parent: yard, shadow: false });
  // sodium lamps (12,-5) (-5,-19) (-13,-5); the far one throws the car park's one shadow
  lampPost(L, yard, 12, -5, true, -1);
  const farLamp = lampPost(L, yard, -5, -19, true, 1);
  if (farLamp && L.castShadows) {
    farLamp.castShadow = true;
    farLamp.shadow.mapSize.set(512, 512);
    farLamp.shadow.bias = -0.002;
  }
  lampPost(L, yard, -13, -5, true, -1);
  // Ellis's car (ACT 01 arrives in it) x -6..-8.2, z -14..-9.5; the pool car (ACT 02 leaves in it) x 8..10.2, z -11..-6.5
  const parked = buildSedan(L, { paint: 0x2b2f33, plate: 'GH 4471', snowy: true });
  parked.g.position.set(-7.1, 0, -11.75);
  yard.add(parked.g);
  L.colliders.push({ minX: -8.2, maxX: -6.0, minZ: -14.15, maxZ: -9.35 });
  const pool = buildSedan(L, { paint: 0x1d2126, plate: 'GPD 27', snowy: true });
  pool.g.position.set(9.1, 0, -8.75);
  yard.add(pool.g);
  L.colliders.push({ minX: 8.0, maxX: 10.2, minZ: -11.15, maxZ: -6.35 });
  // two patrol cars, their light bars dark (no light of their own)
  const patrols: THREE.Group[] = [];
  for (const x of [-11.3, -14.1]) {
    const pc = buildSedan(L, { paint: 0x111214, police: true, plate: x < -12 ? 'GPD 31' : 'GPD 19', snowy: true });
    pc.g.position.set(x, 0, -11.75);
    for (const p of pc.bar) p.removeFromParent();
    yard.add(pc.g);
    patrols.push(pc.g);
    L.colliders.push({ minX: x - 1.1, maxX: x + 1.1, minZ: -14.15, maxZ: -9.35 });
  }
  const ellisLot = figure(L, { coat: 0x3c3a36, pants: 0x1c1c20, hair: 0x2a1d14, height: 1.7, long: true, longHair: true });
  ellisLot.position.set(-5.5, 0, -13.0);
  ellisLot.rotation.y = Math.PI;
  yard.add(ellisLot);
  people.ellisLot = ellisLot;
  const sky = new THREE.HemisphereLight(0x2e3a4c, 0x0c0d0e, 0.4);
  L.root.add(sky);

  // the landing (x -4..4, z -2..0, floor 0), three steps down to the ground, the ramp on the west side (x 4..5.5,
  // 1:12, z -0.2 down to -5.6); blue-grey steel rails
  const steps = L.mat({ color: 0xa7a296, roughness: 0.9 });
  const railMat = L.mat({ color: 0x55697a, roughness: 0.4, metalness: 0.6 });
  L.box([-4, G, -2], [4, 0, -0.29], steps); // its back runs 2 cm into the brick, never in the brick's face
  L.box([-4, G, -2.3], [4, -0.15, -2], steps);
  L.box([-4, G, -2.6], [4, -0.3, -2.3], steps);
  // snow along each step's nose
  for (const [z, y] of [
    [-2.0, 0],
    [-2.3, -0.15],
    [-2.6, -0.3],
  ])
    L.box([-4, y - 0.005, z], [4, y + 0.012, z + 0.06], snowMat, { shadow: false });
  {
    const len = Math.hypot(5.4, 0.45);
    const ramp = new THREE.Mesh(L.track(new THREE.BoxGeometry(1.5, 0.1, len)), steps);
    ramp.position.set(4.78, -0.225 - 0.05, -2.9);
    ramp.rotation.x = -Math.atan2(0.45, 5.4);
    ramp.receiveShadow = true;
    L.root.add(ramp);
  }
  const railLine = (x0: number, z0: number, y0: number, x1: number, z1: number, y1: number) => {
    const a = new THREE.Vector3(x0, y0 + 0.95, z0);
    const b = new THREE.Vector3(x1, y1 + 0.95, z1);
    const bar = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.025, 0.025, a.distanceTo(b), 8)), railMat);
    bar.position.copy(a).add(b).multiplyScalar(0.5);
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    L.root.add(bar);
    const n = Math.max(2, Math.round(a.distanceTo(b) / 1.2) + 1);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      const y = y0 + (y1 - y0) * t;
      L.box([x - 0.02, y, z - 0.02], [x + 0.02, y + 0.95, z + 0.02], railMat, { shadow: false });
    }
  };
  // the steps' two hand rails, the landing's east edge, the ramp's two sides
  railLine(-2.6, -0.6, 0, -2.6, -2.6, -0.3);
  railLine(2.6, -0.6, 0, 2.6, -2.6, -0.3);
  railLine(-3.95, -0.4, 0, -3.95, -2.6, -0.3);
  railLine(5.52, -0.3, 0, 5.52, -5.6, G);
  // between the landing and the ramp: open from z -1.5 to the piers (-0.62), the way on to the ramp
  railLine(4.02, -1.5, G * (1.3 / 5.4), 4.02, -5.6, G);
  L.colliders.push(
    { minX: -4.05, maxX: -3.85, minZ: -2.65, maxZ: -0.31 },
    { minX: 5.47, maxX: 5.6, minZ: -5.6, maxZ: -0.31 },
    { minX: 3.95, maxX: 4.08, minZ: -5.6, maxZ: -1.5 },
    // the entrance tower's two piers
    { minX: 2.6, maxX: 4.05, minZ: -0.62, maxZ: -0.31 },
    { minX: -4.05, maxX: -2.6, minZ: -0.62, maxZ: -0.31 },
  );
  /** Height of the ground outside at (x, z): the landing, the steps, the ramp, else the yard. */
  const yardY = (x: number, z: number): number => {
    if (x > -4 && x < 4 && z > -2.0) return 0;
    if (x > -4 && x < 4 && z > -2.3) return -0.15;
    if (x > -4 && x < 4 && z > -2.6) return -0.3;
    if (x >= 3.95 && x <= 5.6 && z > -5.6) return G * Math.min(1, Math.max(0, (-0.2 - z) / 5.4));
    return G;
  };
  // planting beds under snow either side of the steps (the flag poles stand in the west one), bare trees in the east
  const bed = L.mat({ color: 0xb9bebd, roughness: 1 });
  L.box([5.6, G, -3.2], [13.8, G + 0.3, -0.29], bed, { collide: true });
  L.box([-13.8, G, -3.2], [-4.05, G + 0.3, -0.29], bed, { collide: true });
  const bark = L.mat({ color: 0x2d2723, roughness: 1 });
  for (const [tx, tz, s] of [
    [-7, -1.8, 1],
    [-11, -1.6, 0.85],
  ]) {
    const trunk = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.08 * s, 0.13 * s, 3.2 * s, 7)), bark);
    trunk.position.set(tx, G + 0.3 + 1.6 * s, tz);
    L.root.add(trunk);
    const r = rng(Math.round(tx * 10));
    for (let i = 0; i < 9; i++) {
      const len = (0.8 + r() * 1.0) * s;
      const br = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.015, 0.045, len, 5)), bark);
      const a = r() * Math.PI * 2;
      const tilt = 0.5 + r() * 0.6;
      const y = G + 0.3 + (1.8 + r() * 1.3) * s;
      br.position.set(tx + Math.cos(a) * Math.sin(tilt) * len * 0.5, y + Math.cos(tilt) * len * 0.5, tz + Math.sin(a) * Math.sin(tilt) * len * 0.5);
      br.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)));
      L.root.add(br);
    }
  }
  // the yard's own street lamp, east of the steps
  lampPost(L, yard, -3.4, -4.2, true, 1, 5);
  // flag poles (x 11, 9): the US flag and the city's own (made up: a white hill and a lamp on dark green, GRAVEHILL)
  const flagTex = (us: boolean) =>
    canvasTex(L, 256, 160, (c) => {
      if (us) {
        for (let i = 0; i < 13; i++) {
          c.fillStyle = i % 2 ? '#e8e4dc' : '#9b2a2a';
          c.fillRect(0, (i * 160) / 13, 256, 160 / 13 + 1);
        }
        c.fillStyle = '#22305a';
        c.fillRect(0, 0, 104, 86);
        c.fillStyle = '#e8e4dc';
        for (let y = 0; y < 9; y++) for (let x = 0; x < (y % 2 ? 5 : 6); x++) c.fillRect(8 + x * 17 + (y % 2) * 8, 6 + y * 9, 3, 3);
      } else {
        c.fillStyle = '#23402f';
        c.fillRect(0, 0, 256, 160);
        c.fillStyle = '#e6e2d6';
        c.beginPath();
        c.moveTo(30, 120);
        c.quadraticCurveTo(128, 30, 226, 120);
        c.closePath();
        c.fill();
        c.fillStyle = '#d9b55a';
        c.fillRect(124, 52, 8, 26);
        c.fillStyle = '#e6e2d6';
        c.font = '700 20px "IBM Plex Mono", monospace';
        c.textAlign = 'center';
        c.fillText('GRAVEHILL', 128, 148);
      }
    });
  const poleMat = L.mat({ color: 0xb8bcbc, roughness: 0.4, metalness: 0.7 });
  for (const [px, us] of [
    [11, true],
    [9, false],
  ] as const) {
    const pole = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.04, 0.06, 8, 8)), poleMat);
    pole.position.set(px, G + 0.3 + 4, -1.8);
    L.root.add(pole);
    const f = new THREE.Mesh(L.track(new THREE.PlaneGeometry(1.6, 1.0, 8, 1)), L.mat({ map: flagTex(us), roughness: 0.9, side: THREE.DoubleSide }));
    // hanging slack in the still dawn: a little sag
    const pos = f.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) - ((pos.getX(i) + 0.8) / 1.6) ** 2 * 0.25);
    f.geometry.computeVertexNormals();
    f.position.set(px - 0.82, G + 0.3 + 7.4, -1.8);
    f.rotation.y = Math.PI;
    L.root.add(f);
  }

  /**
   * A wall on a storey: along x at z = at ('x') or along z at x = at ('z'), from a to b, openings `gaps` (doorH high,
   * a lintel above), from `base` up `h`. Its collider only blocks a body on that storey.
   */
  const W = (axis: 'x' | 'z', at: number, a: number, b: number, gaps: [number, number][], base: number, h: number, mat: THREE.Material = wall, t = 0.14, doorH = 2.1) => {
    const seg = (p: number, q: number, y0: number, hh: number, col: boolean) => {
      if (q - p < 0.01 || hh < 0.01) return;
      const min: [number, number, number] = axis === 'x' ? [p, y0, at - t / 2] : [at - t / 2, y0, p];
      const max: [number, number, number] = axis === 'x' ? [q, y0 + hh, at + t / 2] : [at + t / 2, y0 + hh, q];
      const m = L.box(min, max, mat, { shadow: false });
      m.castShadow = true;
      // a 1F wall's band ends at the 1F ceiling (4.5), not the slab (5.0): the player's floor height eases toward 5.0
      // and may sit a hair under it upstairs, where a band to 5.0 would still stop him
      if (col) L.colliders.push({ minX: min[0], maxX: max[0], minZ: min[2], maxZ: max[2], yMin: y0, yMax: y0 + hh === H1 ? 4.5 : y0 + hh });
    };
    let cur = a;
    for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) {
      seg(cur, g0, base, h, true);
      seg(g0, g1, base + doorH, h - doorH, false);
      cur = g1;
    }
    seg(cur, b, base, h, true);
  };

  // ---------------- the outer walls: brick outside, full height to the parapet (step ⑥ dresses the facade), painted inside
  // the front: the glass wall's opening x -2.6..2.6 up to 9.5 (the tower's glass fills it)
  W('x', -0.16, -14.3, 14.3, [[-2.6, 2.6]], 0, TOP, facade, 0.3, 9.5);
  W('x', 20.16, -14.3, 14.3, [[-1.6, -0.4]], 0, TOP, facade, 0.3);
  W('z', 14.16, 0, 20, [], 0, TOP, facade, 0.3);
  W('z', -14.16, 0, 20, [], 0, TOP, facade, 0.3);
  // the paint inside (no collider of its own: the brick stops the body)
  const lining = (axis: 'x' | 'z', at: number, a: number, b: number, gaps: [number, number][], base: number, h: number, doorH = 2.1) => {
    const n = L.colliders.length;
    W(axis, at, a, b, gaps, base, h, wall, 0.02, doorH);
    L.colliders.length = n;
  };
  lining('x', 0.02, 4, 14, [], 0, H1);
  lining('x', 0.02, -14, -4, [], 0, H1);
  lining('x', 0.02, 4, 14, [], F2, H2);
  lining('x', 0.02, -14, -4, [], F2, H2);
  lining('x', 0.02, -4, 4, [[-2.6, 2.6]], 0, 9.5, 9.5);
  lining('x', 19.98, -14, 14, [[-1.6, -0.4]], 0, H1);
  lining('x', 19.98, -14, 14, [], F2, H2);
  for (const x of [13.98, -13.98]) {
    lining('z', x, 0, 20, [], 0, H1);
    lining('z', x, 0, 20, [], F2, H2);
  }
  // ---------------- the facade (설계안 7, step ⑥): dark brick, a light stone base to 0.8, beige stone bands under and
  // over each floor's windows, a 0.9 parapet to 10.9 capped by stone that stands out 0.15 with snow on it, tall
  // windows with white frames and a cross bar; the entrance tower of stone over the lobby (x 4..-4, to 13.3) with
  // its glass wall. Boxes and textures for now: a Blender GLB may replace them (station's own origin and names).
  {
    const stone = stationMat(L, 'stone', { roughness: 0.9 });
    const OUT = 0.31; // the brick's outer face, off each wall line
    const P = 0.05; // how far a band stands out of the brick
    /** A band round the building from y0 to y1, standing out `d`; the front leaves out the tower (x -4..4). */
    const band = (y0: number, y1: number, d: number, m: THREE.Material = stone, tower = true) => {
      const o = OUT + d;
      // each band's back runs 2 cm into the brick (I): its back face is never in the brick's face (2026-12-20)
      const I = 0.02;
      for (const [a, b] of tower ? [[4, 14.31 + d], [-14.31 - d, -4]] : [[-14.31 - d, 14.31 + d]]) L.box([a, y0, -o], [b, y1, -OUT + I], m, { shadow: false });
      L.box([-14.31 - d, y0, 20 + OUT - I], [14.31 + d, y1, 20 + o], m, { shadow: false });
      L.box([14 + OUT - I, y0, -OUT], [14 + o, y1, 20 + OUT], m, { shadow: false });
      L.box([-14 - o, y0, -OUT], [-14 - OUT + I, y1, 20 + OUT], m, { shadow: false });
    };
    band(-0.45, 0.8, 0.03);
    for (const y of [0.8, 3.35, F2 + 0.8, F2 + 3.35]) band(y, y + 0.18, P);
    // the parapet's stone coping (out 0.15) and the snow lying on it
    band(TOP, TOP + 0.14, 0.15, stone, false);
    band(TOP + 0.14, TOP + 0.2, 0.12, snowMat, false);
    // windows: 1.2 x 2.35 at x ±6.5, ±9.5, ±12.5 on each floor, the glass by what is inside (dark, lit, the lab's blue)
    const frame = L.mat({ color: 0xe4e2da, roughness: 0.6 });
    const dark = L.track(new THREE.MeshBasicMaterial({ color: 0x0e1318 }));
    const litCool = L.track(new THREE.MeshBasicMaterial({ color: 0x6f7268 }));
    const litWarm = L.track(new THREE.MeshBasicMaterial({ color: 0x7a6040 }));
    const lab = L.track(new THREE.MeshBasicMaterial({ color: 0x1c2a34 }));
    const glassFor = (x: number, up: boolean) => {
      if (!up) return x < -5 && x > -8 ? lab : dark; // 1F: patrol, the lab, evidence storage (all shut)
      if (x === 12.5) return litWarm; // the evidence intake's bulb
      if (x === 6.5 || x === 9.5) return litCool; // the briefing room
      if (x < -8) return litCool; // the kitchen
      return dark; // records
    };
    for (const fy of [0, F2])
      for (const x of [6.5, 9.5, 12.5, -6.5, -9.5, -12.5]) {
        const y0 = fy + 0.98;
        const y1 = y0 + 2.35;
        const z = -OUT;
        const g = L.box([x - 0.6, y0, z - 0.012], [x + 0.6, y1, z - 0.002], glassFor(x, fy > 0), { shadow: false });
        g.userData.noRay = true;
        for (const [a, b, c, d] of [
          [x - 0.66, y0 - 0.04, x - 0.58, y1 + 0.04],
          [x + 0.58, y0 - 0.04, x + 0.66, y1 + 0.04],
          [x - 0.66, y0 - 0.04, x + 0.66, y0 + 0.04],
          [x - 0.66, y1 - 0.04, x + 0.66, y1 + 0.04],
          [x - 0.03, y0, x + 0.03, y1],
          [x - 0.6, y0 + 1.45, x + 0.6, y0 + 1.51],
        ])
          L.box([a, b, z - 0.05], [c, d, z - 0.01], frame, { shadow: false });
      }
    // the entrance tower: two stone piers either side of the glass, stone over it to 13.3, and its own coping
    const TZ = -0.62;
    L.box([2.6, -0.45, TZ], [4.05, 13.3, -OUT], stone);
    L.box([-4.05, -0.45, TZ], [-2.6, 13.3, -OUT], stone);
    L.box([-2.6, 9.5, TZ], [2.6, 13.3, -OUT], stone);
    L.box([-4.05, TOP, -OUT], [4.05, 13.3, 9.2], stone);
    L.box([-4.2, 13.3, TZ - 0.15], [4.2, 13.45, 9.35], stone, { shadow: false });
    L.box([-4.15, 13.45, TZ - 0.1], [4.15, 13.51, 9.3], snowMat, { shadow: false });
    // the recess's sides and head (the glass sits back at the door line, z 0)
    L.box([2.55, 0, TZ], [2.6, 9.5, 0], stone, { shadow: false });
    L.box([-2.6, 0, TZ], [-2.55, 9.5, 0], stone, { shadow: false });
    L.box([-2.6, 9.45, TZ], [2.6, 9.5, 0], stone, { shadow: false });
    // the glass wall: blue-grey steel in a grid, the doors in its foot (the lobby's light shows through)
    const grid = L.mat({ color: 0x4e6274, roughness: 0.4, metalness: 0.6 });
    const pane = L.mat({ color: 0x223040, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.28 });
    for (const [a, b] of [
      [-2.6, -1],
      [1, 2.6],
    ]) {
      const p = L.box([a, 0, -0.01], [b, 2.4, 0.01], pane, { shadow: false });
      p.userData.noRay = true;
      L.colliders.push({ minX: a, maxX: b, minZ: -0.08, maxZ: 0.08, yMin: 0, yMax: 3 });
    }
    const up = L.box([-2.6, 2.4, -0.01], [2.6, 9.45, 0.01], pane, { shadow: false });
    up.userData.noRay = true;
    for (const x of [-2.6, -1.0, 1.0, 2.6]) L.box([x - 0.04, 0, -0.06], [x + 0.04, 9.45, 0.02], grid, { shadow: false });
    for (const x of [-1.8, 0, 1.8]) L.box([x - 0.03, 2.4, -0.05], [x + 0.03, 9.45, 0.02], grid, { shadow: false });
    for (const y of [2.4, 3.9, 5.0, 6.5, 8.0]) L.box([-2.6, y - 0.04, -0.06], [2.6, y + 0.04, 0.02], grid, { shadow: false });
    // GRAVEHILL / POLICE DEPARTMENT, two lines on the tower's stone (measured to fit: kit.ts sign)
    // drawn self-lit and dim (as if a floodlight below caught it): unlit at 11 m it sank into the night
    const pd = sign(L, '', 6.6, 1.5, { bg: '#4f4a3e', fg: '#ddd6c2', lines: ['GRAVEHILL', 'POLICE DEPARTMENT'], glow: true });
    pd.position.set(0, 11.4, TZ - 0.01);
    pd.rotation.y = Math.PI;
    L.root.add(pd);
    // the tall wall lights either side of the doors, on, warm white
    const sconce = L.track(new THREE.MeshBasicMaterial({ color: 0xf2e3c4 }));
    for (const x of [3.3, -3.3]) {
      L.box([x - 0.1, 1.9, TZ - 0.1], [x + 0.1, 3.3, TZ], L.mat({ color: 0x202224, roughness: 0.5 }), { shadow: false });
      const s = L.box([x - 0.06, 2.0, TZ - 0.11], [x + 0.06, 3.2, TZ - 0.09], sconce, { shadow: false });
      s.userData.noRay = true;
      const p = new THREE.PointLight(0xf2e3c4, 3.5, 7, 1.6);
      p.position.set(x, 2.6, TZ - 0.5);
      L.root.add(p);
    }
    // the badge on the front wall (x -8): a round seal made for Gravehill, not any real force's
    const badgeTex = canvasTex(L, 256, 256, (c) => {
      c.fillStyle = '#1d2128';
      c.beginPath();
      c.arc(128, 128, 126, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#b89a55';
      c.lineWidth = 6;
      c.beginPath();
      c.arc(128, 128, 116, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(128, 128, 78, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = '#b89a55';
      c.font = '700 22px "IBM Plex Mono", monospace';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const ring = (text: string, start: number, dir: number) => {
        const step = 0.165;
        [...text].forEach((ch, i) => {
          const a = start + dir * (i - (text.length - 1) / 2) * step;
          c.save();
          c.translate(128 + Math.cos(a) * 97, 128 + Math.sin(a) * 97);
          c.rotate(a + (dir > 0 ? Math.PI / 2 : -Math.PI / 2));
          c.fillText(ch, 0, 0);
          c.restore();
        });
      };
      ring('GRAVEHILL', -Math.PI / 2, 1);
      ring('POLICE', Math.PI / 2, -1);
      // a hill and a lamp in the middle
      c.beginPath();
      c.moveTo(70, 150);
      c.quadraticCurveTo(128, 80, 186, 150);
      c.closePath();
      c.fill();
      c.fillRect(124, 92, 8, 40);
      c.fillRect(116, 86, 24, 8);
    });
    const badge = new THREE.Mesh(L.track(new THREE.CircleGeometry(0.75, 40)), L.mat({ map: badgeTex, roughness: 0.5, metalness: 0.3 }));
    badge.position.set(-8, 2.2, -OUT - 0.04);
    badge.rotation.y = Math.PI;
    L.root.add(badge);
    // small cameras high on the front corners
    const cam = L.mat({ color: 0xd9d9d4, roughness: 0.5 });
    for (const x of [14.1, -14.1]) {
      L.box([x - 0.06, 9.9, -OUT - 0.25], [x + 0.06, 10.0, -OUT], cam, { shadow: false });
      L.box([x - 0.08, 9.78, -OUT - 0.42], [x + 0.08, 9.92, -OUT - 0.18], cam, { shadow: false });
    }
  }

  // ---------------- floors and ceilings
  L.plane(-4, 0, 4, 9, 0, floor);
  L.surface(-4, 4, 0, 9, 'tile');
  for (const [x0, z0, x1, z1] of [
    [4, 0, 14, 9],
    [-14, 0, -4, 9],
    [-14, 9, 14, 20],
  ]) {
    L.plane(x0, z0, x1, z1, 0, lino);
    L.surface(x0, x1, z0, z1, 'tile');
  }
  // 1F ceiling (4.5): not over the lobby (open to 9.5) nor the stairwell
  for (const [x0, z0, x1, z1] of [
    [4, 0, 14, 11],
    [-14, 0, -4, 11],
    [-4, 9, 4, 11],
    [2.3, 11, 14, 20],
    [-14, 11, -2.3, 20],
    [-2.3, 17, 2.3, 20],
  ])
    L.plane(x0, z0, x1, z1, 4.5, ceil, true);
  // 2F floor (5.0): not over the lobby nor the stairwell's flights (the strip z 11..11.5 is the 2F stair landing)
  for (const [x0, z0, x1, z1] of [
    [4, 0, 14, 9],
    [-14, 0, -4, 9],
    [-14, 9, 14, 11.5],
    [2.3, 11.5, 14, 20],
    [-14, 11.5, -2.3, 20],
    [-2.3, 17, 2.3, 20],
  ]) {
    // 3 mm over the slab line: the 1F walls run up to 5.0 exactly, and their tops flickered through the floor as a
    // white line (2026-12-20). The 1F ceiling under it is drawn once, by the loop above (it was drawn twice here).
    L.plane(x0, z0, x1, z1, F2 + 0.003, lino);
  }
  // under the 2F stair landing (z 11..11.5): filled solid from the lintel back to the landing's edge (2026-12-21, below)
  // the slab's edge round the lobby void
  L.box([-4, 4.5, 8.95], [4, F2, 9.0], wall, { shadow: false });
  L.plane(-14, 0, 14, 20, 9.5, ceil, true);

  // ---------------- doors (shared swing from the tenement: tenement/build.ts setDoorOpen / swingDoors)
  // which way each leaf opens (step ④): an 'x' wall's dir -1 swings north (+z), +1 south; a 'z' wall's +1 swings
  // west (+x), -1 east. Room doors open into the room; the two front pairs open outward (toward the car park).
  const doors: StationDoor[] = [];
  /**
   * A door in a wall: `axis` the wall's run ('x': along x at z = at; 'z': along z at x = at), the opening a..b
   * (a < b), standing on floor `y`. `dir` is the way the leaf turns (+1 / -1). Double doors hang a leaf at each jamb.
   */
  const doorFrame = L.mat({ color: 0x3b4044, roughness: 0.6, metalness: 0.3 });
  const hingeM = L.mat({ color: 0x8a8c88, roughness: 0.35, metalness: 0.8 });
  const door = (id: string, name: Tx, axis: 'x' | 'z', at: number, a: number, b: number, o: { locked?: boolean; double?: boolean; glass?: boolean; dir?: 1 | -1; h?: number; y?: number } = {}) => {
    const h = o.h ?? 2.1;
    const y = o.y ?? 0;
    const w = b - a;
    const leaves: StationDoor['leaves'] = [];
    const levers: THREE.Group[] = [];
    const turn = axis === 'x' ? 0 : -Math.PI / 2;
    const leaf = (hinge: number, len: number, flip: boolean, dir: number) => {
      const g = new THREE.Group();
      g.position.set(axis === 'x' ? hinge : at, y, axis === 'x' ? at : hinge);
      const base = turn + (flip ? Math.PI : 0);
      g.rotation.y = base;
      // the leaf fills its opening (a few mm of play): the stops on the frame cover what is left (2026-12-20, light
      // showed through a 1-2 cm gap and the bare wall end)
      // a pair meets in the middle with 1 mm between (0.5 mm each), no strip over it: the leaves never overlap
      const lw = o.double ? len - 0.0005 : len - 0.004;
      if (o.glass) {
        L.box([0, 0, -0.025], [0.07, h - 0.01, 0.025], alu, { parent: g, shadow: false });
        L.box([lw - 0.07, 0, -0.025], [lw, h - 0.01, 0.025], alu, { parent: g, shadow: false });
        L.box([0.07, 0, -0.025], [lw - 0.07, 0.2, 0.025], alu, { parent: g, shadow: false });
        L.box([0.07, h - 0.09, -0.025], [lw - 0.07, h - 0.01, 0.025], alu, { parent: g, shadow: false });
        const pane = L.box([0.07, 0.2, -0.006], [lw - 0.07, h - 0.09, 0.006], doorGlass, { parent: g, shadow: false });
        pane.userData.noRay = true;
      } else {
        L.box([0, 0.005, -0.0225], [lw, h - 0.008, 0.0225], doorWood, { parent: g, shadow: true });
        // a lever handle each side (2026-12-21): a round rose on the face and an arm reaching back toward the hinge;
        // the arm turns about the rose's spindle (local z), so pressing it swings its free end down
        // not on the lifts (sliding doors) or the 1 m counter gate (pushed, no handle)
        if (h >= 1.5 && !id.startsWith('lift')) for (const sd of [1, -1]) {
          const rose = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 16)), alu);
          rose.rotation.x = Math.PI / 2;
          rose.position.set(lw - 0.09, 1.0, sd * 0.0285);
          rose.userData.noRay = true;
          g.add(rose);
          const lv = new THREE.Group();
          lv.position.set(lw - 0.09, 1.0, sd * 0.0345);
          L.box([-0.008, -0.008, sd > 0 ? 0 : -0.045], [0.008, 0.008, sd > 0 ? 0.045 : 0], alu, { parent: lv, shadow: false });
          L.box([-0.125, -0.009, sd > 0 ? 0.037 : -0.055], [0.008, 0.009, sd > 0 ? 0.055 : -0.037], alu, { parent: lv, shadow: false });
          lv.traverse((k) => (k.userData.noRay = true));
          g.add(lv);
          levers.push(lv);
        }
      }
      L.root.add(g);
      leaves.push({ g, base, dir });
    };
    const d0 = o.dir ?? 1;
    if (o.double) {
      leaf(a, w / 2, false, d0);
      leaf(b, w / 2, true, -d0);
    } else leaf(a, w, false, d0);
    // a low gate (under 1.5 m, the counter's) stands in the open, not in a wall: no stops or sill, which drew a frame
    // round nothing (2026-12-21); instead a steel post at each side, floor to just over the gate, carrying the leaf's
    // two hinges (룡: it floated with nothing holding it). Its collider below still stops a body while it is shut.
    if (h < 1.5) {
      const postM = L.mat({ color: 0x2c2f31, roughness: 0.5, metalness: 0.6 });
      for (const [u0, u1, hx] of [[a - 0.045, a - 0.005, a], [b + 0.005, b + 0.045, b]] as const) {
        L.box(axis === 'x' ? [u0, y, at - 0.02] : [at - 0.02, y, u0], axis === 'x' ? [u1, y + h + 0.06, at + 0.02] : [at + 0.02, y + h + 0.06, u1], postM, { collide: true, shadow: true });
        if (!o.double && hx === b) continue;
        for (const hy of [0.15, h - 0.15]) {
          const hg = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 10)), hingeM);
          hg.position.set(axis === 'x' ? hx : at, y + hy, axis === 'x' ? at : hx);
          hg.userData.noRay = true;
          L.root.add(hg);
        }
      }
    }
    if (h >= 1.5) {
    // the frame (2026-12-20): a lining over the wall's thickness (both jambs and the head), a stop strip on the side the
    // leaves close against (they overlap it 2 cm, so no light passes round a shut door from any angle), a strip
    // where two leaves meet, a sill under the 8 mm gap, and three hinges on each leaf's turning axis
    {
      const T = 0.15; // a touch over the wall (0.14), so the lining covers its ends
      const s = axis === 'x' ? d0 : -d0; // the side (along the wall's normal) the leaves close against
      const P = (u0: number, u1: number, y0: number, y1: number, n0: number, n1: number, m: THREE.Material) =>
        L.box(axis === 'x' ? [u0, y0, at + n0] : [at + n0, y0, u0], axis === 'x' ? [u1, y1, at + n1] : [at + n1, y1, u1], m, { shadow: false });
      const frameM = o.glass ? alu : doorFrame;
      // the lining lies over the wall's end faces and 3 mm proud of them (never in the same plane as the wall)
      const k = 0.02, e = 0.003;
      if (h >= 1.5) {
        P(a - k, a + e, y, y + h + k, -T / 2, T / 2, frameM);
        P(b - e, b + k, y, y + h + k, -T / 2, T / 2, frameM);
        P(a - k, b + k, y + h - e, y + h + k, -T / 2, T / 2, frameM);
      }
      // stops: 2.5 cm into the opening, between the leaf's face and 4 cm out
      const n0 = s > 0 ? 0.0235 : -0.045, n1 = s > 0 ? 0.045 : -0.0235;
      P(a, a + 0.025, y, y + h, n0, n1, frameM);
      P(b - 0.025, b, y, y + h, n0, n1, frameM);
      P(a, b, y + h - 0.025, y + h, n0, n1, frameM);
      // the sill: the 8 mm under the leaves shows a threshold, not the room behind
      P(a, b, y, y + 0.006, -T / 2, T / 2, frameM);
      // hinges on the axis each leaf turns about (x = a, and x = b for the second leaf)
      for (const hx of o.double ? [a, b] : [a])
        for (const hy of [0.22, h / 2, h - 0.22]) {
          const hg = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.03, 0.03, 0.11, 10)), hingeM);
          hg.position.set(axis === 'x' ? hx : at, y + hy, axis === 'x' ? at : hx);
          hg.userData.noRay = true;
          L.root.add(hg);
        }
    }
    }
    const band = { yMin: y, yMax: y + h };
    const collider = axis === 'x' ? { minX: a, maxX: b, minZ: at - 0.08, maxZ: at + 0.08, ...band } : { minX: at - 0.08, maxX: at + 0.08, minZ: a, maxZ: b, ...band };
    L.colliders.push(collider);
    const c = (a + b) / 2;
    anchors[`door:${id}`] = L.proxy(axis === 'x' ? [c, y + 1.05, at] : [at, y + 1.05, c], axis === 'x' ? [w, 2.1, 0.24] : [0.24, 2.1, w]);
    doors.push({ id, name, locked: !!o.locked, open: false, t: 0, leaves, collider, levers, press: 0 });
  };
  const up = { y: F2 };

  // ================================================================ 1F
  // the front: two pairs of glass doors, the outer in the front wall, the inner 2.4 m in (a vestibule between)
  door('front_out', { ko: '정문', en: 'Front door' }, 'x', 0, -1, 1, { double: true, glass: true, h: 2.4, dir: 1 });
  // the vestibule, x 2..-2 (설계안 lobby addition 2026-12-20), a rubber mat on its floor
  W('x', 2.4, -2, 2, [[-1, 1]], 0, 2.4, alu, 0.14, 2.4);
  W('z', -2, 0, 2.4, [], 0, 2.4, glass, 0.06);
  W('z', 2, 0, 2.4, [], 0, 2.4, glass, 0.06);
  L.box([-1.7, 0, 0.15], [1.7, 0.012, 2.3], L.mat({ color: 0x161718, roughness: 0.95 }), { shadow: false });
  door('front_in', { ko: '정문 안쪽 문', en: 'Inner front door' }, 'x', 2.4, -1, 1, { double: true, glass: true, h: 2.4, dir: 1 });
  door('back', { ko: '뒷문', en: 'Back door' }, 'x', 20, -1.6, -0.4, { locked: true });
  // behind the back door: a strip of yard and a block wall, so nothing past the door is empty (2026-12-20)
  L.plane(-15, 20, 15, 24, 0, lot);
  L.box([-15, 0, 24], [15, 2.2, 24.25], L.mat({ color: 0x55585a, roughness: 0.95 }), { shadow: false });
  L.box([-2.4, 0, 20.07], [0.4, 0.12, 21.2], L.mat({ color: 0x6b6d6b, roughness: 0.95 }), { shadow: false });
  // south of the corridor: patrol 14..4, the lobby 4..-4, analysis -4..-9, evidence storage -9..-14
  // the lobby's west wall (x 4) has the statement room's door at z 3..4
  W('z', 4, 0, 9, [[3, 4]], 0, H1);
  for (const x of [-4, -9]) W('z', x, 0, 9, [], 0, H1);
  // the statement room, x 4..7, z 0..5, cut from the front of the patrol room
  W('x', 5, 4, 7, [], 0, H1);
  W('z', 7, 0, 5, [], 0, H1);
  door('statement', { ko: '진술실', en: 'Statement room' }, 'z', 4, 3, 4, { dir: 1 });
  W('x', 9, -14, 14, [[-11.5, -10.5], [-7, -6], [2.6, 3.6], [6, 7]], 0, H1);
  door('patrol', { ko: '순찰팀', en: 'Patrol' }, 'x', 9, 6, 7, { locked: true });
  door('staff', { ko: '직원 문', en: 'Staff door' }, 'x', 9, 2.6, 3.6, { dir: 1 });
  door('analysis', { ko: '분석실', en: 'Lab' }, 'x', 9, -7, -6, { locked: true });
  door('evidence', { ko: '증거 보관실', en: 'Evidence storage' }, 'x', 9, -11.5, -10.5, { locked: true });
  // north of the corridor: interview / observation 14..9, men 9..6.5, women 6.5..4, janitor 4..2.3, the stairwell
  // 2.3..-2.3 (open), the lift -2.3..-4.5 (doors only), holding -4.5..-14
  // the stair's mouth (x -2.3..2.3) is cut 2.6 m high, not a door's 2.1 (2026-12-21, 룡: room over his head), so the
  // wall is two runs either side of it and its lintel is laid by hand
  const MOUTH = 2.6;
  W('x', 11, -14, -2.3, [[-9.2, -8], [-3.9, -2.9]], 0, H1);
  W('x', 11, 2.3, 14, [[2.65, 3.65], [4.7, 5.7], [7.2, 8.2], [10.5, 11.5]], 0, H1);
  L.box([-2.3, MOUTH, 10.93], [2.3, H1, 11.07], wall, { shadow: false });
  door('interview', { ko: '면담실', en: 'Interview 1' }, 'x', 11, 10.5, 11.5, { locked: true });
  door('men', { ko: '남자 화장실', en: "Men's room" }, 'x', 11, 7.2, 8.2, { locked: true });
  door('women', { ko: '여자 화장실', en: "Women's room" }, 'x', 11, 4.7, 5.7, { locked: true });
  door('janitor', { ko: '청소함', en: 'Janitor' }, 'x', 11, 2.65, 3.65, { locked: true });
  door('lift1', { ko: '엘리베이터', en: 'Lift' }, 'x', 11, -3.9, -2.9, { locked: true, double: true });
  door('holding', { ko: '유치장', en: 'Holding' }, 'x', 11, -9.2, -8, { locked: true });
  for (const x of [9, 6.5, 4]) W('z', x, 11, 20, [], 0, H1);
  // interview | observation: a wall with the one-way glass
  W('x', 16, 9, 14, [[9.6, 12.6], [13, 13.9]], 0, H1, wall, 0.14, 2.1);
  L.box([9.6, 0, 15.93], [12.6, 1.0, 16.07], wall, { collide: true });
  const mirror = L.box([9.6, 1.0, 15.99], [12.6, 2.1, 16.01], L.mat({ color: 0x1b2026, roughness: 0.05, metalness: 0.9 }), { collide: true, shadow: false });
  mirror.userData.noRay = true;
  door('observation', { ko: '관찰실', en: 'Observation' }, 'x', 16, 13, 13.9, { locked: true });
  // the lift shaft and the back hall behind the stair (2.3..-4.5, 17..20), holding beyond (its door to the hall locked)
  W('z', -4.5, 11, 20, [[18, 19]], 0, H1);
  door('holding_back', { ko: '유치장 문', en: 'Holding door' }, 'z', -4.5, 18, 19, { locked: true });
  W('x', 13.5, -4.5, -2.3, [], 0, H1);
  W('z', 2.3, 17, 20, [], 0, H1);

  // ---------------- the stairwell (x 2.3..-2.3, z 11..17): a U stair, 32 risers of 0.156, a mid landing at 2.5.
  // Flight A (west half) climbs north from 1F's landing, flight B (east half) climbs south to 2F's landing (z 11..11.5).
  const ST = { land: 11.5, mid: 15.98, end: 17, rise: 2.5, n: 16 };
  const tread = (ST.mid - ST.land) / ST.n;
  const stone = L.mat({ color: 0x8d8b84, roughness: 0.85 });
  const rail = L.mat({ color: 0x4b5a64, roughness: 0.4, metalness: 0.6 });
  for (const lvl of [0, F2]) {
    W('z', 2.3, 11, 17, [], lvl, lvl ? H2 : H1);
    W('z', -2.3, 11, 17, [], lvl, lvl ? H2 : H1);
  }
  W('x', 17, -2.3, 2.3, [], 0, H1);
  W('x', 17, -2.3, 2.3, [], F2, H2);
  for (let i = 0; i < ST.n; i++) {
    const top = ((i + 1) * ST.rise) / ST.n;
    L.box([0.06, top - 0.3, ST.land + i * tread], [2.23, top, ST.land + (i + 1) * tread], stone, { shadow: false });
    const topB = ST.rise + ((i + 1) * ST.rise) / ST.n;
    L.box([-2.23, topB - 0.3, ST.mid - (i + 1) * tread], [-0.06, topB, ST.mid - i * tread], stone, { shadow: false });
  }
  L.box([-2.23, ST.rise - 0.25, ST.mid], [2.23, ST.rise, ST.end - 0.07], stone, { shadow: false });
  // the core between the flights, full height: neither flight can be stepped off sideways
  L.box([-0.06, 0, ST.land], [0.06, F2 + 1.0, ST.mid], wall, { collide: true, shadow: false });
  // 1F, the stair's mouth (2026-12-21, 룡: fill the recess and the gap above): under flight B the wall comes out to the
  // corridor's face (no 0.5 m recess), and over the opening one solid block runs from the lintel back to the 2F
  // landing's edge, so its face meets the landing in one plane (it starts inside the lintel: no two faces in one plane)
  // its side runs to x 0.06, the core's face (it stopped at -0.06 and left a 12 cm step); on the other side a strip
  // carries the corridor wall's end (x 2.3) in to the stairwell wall's face (2.23): both jambs run straight in
  L.box([-2.3, 0, 10.93], [0.06, MOUTH, ST.land], wall, { shadow: false });
  L.colliders.push({ minX: -2.3, maxX: 0.06, minZ: 10.93, maxZ: ST.land, yMin: 0, yMax: MOUTH });
  L.box([2.23, 0, 10.93], [2.3, MOUTH, 11.0], wall, { shadow: false });
  L.box([-2.3, MOUTH, 11.0], [2.3, F2, ST.land], wall, { shadow: false });
  // the opening's underside (2026-12-21, 룡: it read as a black band): a pale soffit plate, a little self-lit, since
  // the corridor lamps above the lintel cannot reach a face that looks down
  L.box([0.06, MOUTH - 0.004, 10.93], [2.23, MOUTH, ST.land],
    L.mat({ color: 0xd8dcd2, emissive: 0xd8dcd2, emissiveIntensity: 0.22, roughness: 0.9 }), { shadow: false });
  L.colliders.push({ minX: -2.3, maxX: -0.06, minZ: ST.land, maxZ: ST.mid - 0.1, yMin: 0, yMax: 2.4 });
  // 2F: a rail across the open well over flight A
  L.box([0.06, F2, ST.land - 0.03], [2.23, F2 + 1.05, ST.land + 0.03], rail, { shadow: false });
  L.colliders.push({ minX: 0.06, maxX: 2.3, minZ: ST.land - 0.05, maxZ: ST.land + 0.05, yMin: 4.0, yMax: F2 + 1.1 });
  L.surface(-2.3, 2.3, ST.land, ST.end, 'concrete');
  /** Height the stairwell offers at (x, z), the nearest to y (the floor landings 0 / 5, a flight, the mid landing). */
  const stairY = (x: number, z: number, y: number): number | null => {
    if (x > 2.35 || x < -2.35 || z < 11 || z > ST.end + 0.05) return null;
    let c: number[];
    if (z <= ST.land) c = [0, F2];
    else if (z < ST.mid) {
      const t = (z - ST.land) / (ST.mid - ST.land);
      c = [x > 0 ? ST.rise * t : ST.rise + ST.rise * (1 - t)];
    } else c = [ST.rise];
    return c.reduce((best, v) => (Math.abs(v - y) < Math.abs(best - y) ? v : best));
  };
  const floorAt = (x: number, z: number, y: number): number | null => {
    const s = stairY(x, z, y);
    if (s !== null) return s;
    if (z < 0) return yardY(x, z);
    if (z > 20 || x > 14 || x < -14) return 0;
    const lvl = y > 2.5 ? F2 : 0;
    // upstairs, the lobby is a void (its glass rail stops the body first)
    if (lvl === F2 && z < 9 && x < 4 && x > -4) return null;
    return lvl;
  };

  // ================================================================ 2F
  // south of the corridor: evidence intake 14..10, briefing 10..4, the void over the lobby 4..-4, records -4..-9,
  // the kitchen -9..-14
  for (const x of [10, 4, -4, -9]) W('z', x, 0, 9, [], F2, H2);
  W('x', 9, 4, 14, [[6.8, 8.4], [10.3, 11.1], [11.4, 13]], F2, H2);
  W('x', 9, -14, -4, [[-12.4, -11.2], [-7, -6]], F2, H2);
  // the glass rail over the lobby
  const gl = L.box([-4, F2, 8.97], [4, F2 + 1.1, 9.03], doorGlass, { shadow: false });
  gl.userData.noRay = true;
  L.box([-4, F2 + 1.08, 8.94], [4, F2 + 1.14, 9.06], alu, { shadow: false });
  L.colliders.push({ minX: -4, maxX: 4, minZ: 8.9, maxZ: 9.1, yMin: F2, yMax: F2 + 2 });
  // the evidence intake window: a counter-height sill and a wire grille in the gap
  L.box([11.4, F2, 8.9], [13, F2 + 1.0, 9.1], wall, { collide: true });
  L.colliders[L.colliders.length - 1].yMin = F2;
  const grille = L.mat({ color: 0x3a3e40, roughness: 0.5, metalness: 0.6, transparent: true, opacity: 0.55 });
  const gr = L.box([11.4, F2 + 1.0, 8.99], [13, F2 + 2.1, 9.01], grille, { shadow: false });
  gr.userData.noRay = true;
  L.colliders.push({ minX: 11.4, maxX: 13, minZ: 8.95, maxZ: 9.05, yMin: F2, yMax: F2 + 2.1 });
  L.box([11.4, F2 + 0.98, 8.8], [13, F2 + 1.03, 9.3], metal);
  anchors.evidenceWindow = L.proxy([12.2, F2 + 1.3, 9.0], [1.6, 0.8, 0.3]);
  door('intake_room', { ko: '증거 접수실', en: 'Evidence intake' }, 'x', 9, 10.3, 11.1, { locked: true, ...up });
  door('briefing', { ko: '브리핑실 문', en: 'Briefing room door' }, 'x', 9, 6.8, 8.4, { locked: true, double: true, dir: 1, ...up });
  door('records', { ko: '기록 보관실', en: 'Records' }, 'x', 9, -7, -6, { locked: true, ...up });
  // north of the corridor: Homicide 14..2.3 (the lieutenant's office in its north-west corner), the stairwell, the
  // lift, the copy room behind the stair, the locker room -4.5..-14
  W('x', 11, -14, 14, [[-9.2, -8], [-3.9, -2.9], [-2.3, 2.3], [8, 9.2]], F2, H2);
  door('homicide', { ko: '강력계 문', en: 'Homicide door' }, 'x', 11, 8, 9.2, { dir: -1, ...up });
  door('lift2', { ko: '엘리베이터', en: 'Lift' }, 'x', 11, -3.9, -2.9, { locked: true, double: true, ...up });
  door('locker', { ko: '탈의실', en: 'Locker room' }, 'x', 11, -9.2, -8, { locked: true, ...up });
  W('z', 2.3, 17, 20, [[18, 19.2]], F2, H2);
  W('z', -4.5, 11, 20, [], F2, H2);
  W('x', 13.5, -4.5, -2.3, [], F2, H2);
  // the lieutenant's office (14..10, 15..20): glass to Homicide over a low wall, its door at x 10, z 17..18
  const glassWall = (axis: 'x' | 'z', at: number, a: number, b: number) => {
    const lo: [number, number, number] = axis === 'x' ? [a, F2, at - 0.06] : [at - 0.06, F2, a];
    const hi: [number, number, number] = axis === 'x' ? [b, F2 + 1.0, at + 0.06] : [at + 0.06, F2 + 1.0, b];
    L.box(lo, hi, wall, { shadow: false });
    const g = L.box(axis === 'x' ? [a, F2 + 1.0, at - 0.01] : [at - 0.01, F2 + 1.0, a], axis === 'x' ? [b, F2 + 2.4, at + 0.01] : [at + 0.01, F2 + 2.4, b], doorGlass, { shadow: false });
    g.userData.noRay = true;
    L.box(axis === 'x' ? [a, F2 + 2.4, at - 0.04] : [at - 0.04, F2 + 2.4, a], axis === 'x' ? [b, F2 + H2, at + 0.04] : [at + 0.04, F2 + H2, b], wall, { shadow: false });
    L.colliders.push(axis === 'x' ? { minX: a, maxX: b, minZ: at - 0.07, maxZ: at + 0.07, yMin: F2, yMax: F2 + H2 } : { minX: at - 0.07, maxX: at + 0.07, minZ: a, maxZ: b, yMin: F2, yMax: F2 + H2 });
  };
  glassWall('x', 15, 10, 14);
  glassWall('z', 10, 15, 17);
  glassWall('z', 10, 18, 20);
  L.box([9.96, F2 + 2.1, 17], [10.04, F2 + H2, 18], wall, { shadow: false });
  door('lieutenant', { ko: '팀장실 문', en: "Lieutenant's office door" }, 'z', 10, 17, 18, { dir: 1, ...up });

  type Spot = { x: number; y: number; z: number; ry: number; own?: boolean };
  const stationChairs: Spot[] = [];
  // the other Blender props (art/blender/props/station_props.py): one list of places per model
  const officeChairs: Spot[] = [];
  const deskSpots: Spot[] = [];
  const lampSpots: Spot[] = [];
  /** Loads one model and puts a copy at every place; `each` gets each copy once it stands there. */
  const placeModel = (file: string, spots: Spot[], each?: (o: THREE.Object3D, s: Spot) => void) => {
    const id = file.replace('.glb', '');
    void loadAssets([{ id, file, placeholder: false }], {
      L,
      anchors: {},
      focus: {},
      bind: {
        [id]: (root) => {
          const all = new THREE.Group();
          for (const sp of spots) {
            const c = root.clone();
            c.position.set(sp.x, sp.y, sp.z);
            c.rotation.y = sp.ry;
            c.updateMatrixWorld(true);
            each?.(c, sp);
            all.add(c);
          }
          root.clear();
          // the copies never move and are not used: one mesh per material and storey
          for (const up of [false, true]) {
            const here = all.children.filter((c) => c.position.y >= 4.4 === up);
            if (!here.length) continue;
            const storey = new THREE.Group();
            storey.add(...here);
            mergeScenery(storey, (g) => L.track(g));
            L.root.add(storey);
          }
        },
      },
    });
  };
  // ---------------- lobby (x 4..-4, z 0..9): the front desk, the sergeant behind it
  // the counter is front_desk.glb; over its visitor side a bulletproof glass screen 1.2 m tall, a speaking hole in
  // the middle and a slot under it for papers
  L.colliders.push({ minX: -2.6, maxX: 2.6, minZ: 6.5, maxZ: 7.5, yMin: 0, yMax: 1.1 });
  placeModel('front_desk.glb', [{ x: 0, y: 0, z: 7, ry: 0 }]);
  // what stands on it and behind it (user, 2026-12-24: the desk was bare); written in the lobby's own coordinates
  placeModel('front_desk_items.glb', [{ x: 0, y: 0, z: 0, ry: 0 }]);
  placeModel('desk_phone.glb', [{ x: -0.4, y: 1.1, z: 7.17, ry: Math.PI }]);
  {
    const pane = L.mat({ color: 0x9fb4b8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.18 });
    const frameM = L.mat({ color: 0x3a3d40, roughness: 0.4, metalness: 0.6 });
    for (const [a, b, y0] of [[-2.5, -0.3, 1.1], [0.3, 2.5, 1.1], [-0.3, 0.3, 1.16]] as const) {
      const g = L.box([a, y0, 6.56], [b, 2.3, 6.58], pane, { shadow: false });
      g.userData.noRay = true;
    }
    for (const x of [-2.52, -0.32, 0.3, 2.5]) L.box([x, 1.1, 6.54], [x + 0.02, 2.32, 6.6], frameM, { shadow: false });
    L.box([-2.52, 2.3, 6.54], [2.52, 2.34, 6.6], frameM, { shadow: false });
    const hole = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 16)), frameM);
    hole.rotation.x = Math.PI / 2;
    hole.position.set(0, 1.55, 6.57);
    L.root.add(hole);
  }
  // the waiting line on the floor at z 5.6
  {
    const line = sign(L, 'PLEASE WAIT HERE', 3.0, 0.3, { bg: '#c9a227', fg: '#1b1d1c' });
    // laid flat and turned half round in its own plane (2026-12-21): it read upside down and backwards to someone
    // waiting south of it and facing the desk (+z)
    line.rotation.set(-Math.PI / 2, 0, Math.PI);
    line.position.set(0, 0.006, 5.6);
    line.userData.noRay = true;
    L.root.add(line);
  }
  // the half door at the desk's west end (z 7, x 2.6..3.8): waist high, it swings north like any other door
  door('gate', { ko: '반문', en: 'Counter gate' }, 'x', 7, 2.6, 3.8, { h: 1.0, dir: -1, double: true });
  const sarge = figure(L, { coat: 0x1a2232, pants: 0x161a24, hair: 0x5a5148, height: 1.8 });
  sarge.position.set(0.8, 0, 8.07);
  L.root.add(sarge);
  people.sarge = sarge;
  // a real person since 2026-12-24 (user), at work: on his chair, writing on the counter's lower work top (y 0.76, its
  // near edge z 7.75), looking up at the lobby now and then, and for a moment at whoever comes up to the counter
  let sargeLook = 3.5;
  const sargeStep = dressPerson(L, sarge, 'sergeant.glb', 8.3);
  officeChairs.push({ x: 0.8, y: 0, z: 8.13, ry: Math.PI });
  {
    const form = L.mat({ roughness: 0.95, map: canvasTex(L, 256, 330, (c) => {
      c.fillStyle = '#cfcab9';
      c.fillRect(0, 0, 256, 330);
      c.fillStyle = '#23262b';
      c.font = 'bold 19px "Courier New", monospace';
      c.fillText('DESK LOG', 82, 30);
      c.strokeStyle = '#8b897f';
      for (let y = 50; y < 320; y += 18) c.strokeRect(14, y, 228, 18);
      c.strokeStyle = '#2a3354';
      const h = rng(12);
      for (let y = 60; y < 200; y += 18) {
        c.beginPath();
        for (let x = 20; x < 90 + h() * 140; x += 3) c.lineTo(x, y + (h() - 0.5) * 8);
        c.stroke();
      }
    }) });
    const sheet = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.21, 0.27)), form);
    sheet.rotation.set(-Math.PI / 2, 0, Math.PI + 0.12); // read from his side
    sheet.position.set(0.85, 0.7625, 7.585);
    L.root.add(sheet);
    const manila = L.mat({ color: 0x9c8a62, roughness: 0.9 });
    const paper = L.mat({ color: 0xc9c5b6, roughness: 0.95 });
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Group();
      f.position.set(0.28 + (i % 2) * 0.012, 0.761 + i * 0.012, 7.585);
      f.rotation.y = 0.06 * (i - 1.5);
      L.box([-0.115, 0, -0.15], [0.115, 0.010, 0.15], i === 3 ? manila : paper, { parent: f });
      L.root.add(f);
    }
  }
  anchors.sarge = L.proxy([0.8, 1.05, 7.95], [0.7, 1.0, 0.7]);
  anchors.sargeHead = new THREE.Object3D();
  anchors.sargeHead.position.set(0.8, 1.27, 7.88);
  L.root.add(anchors.sargeHead);
  L.colliders.push({ minX: 0.45, maxX: 1.15, minZ: 7.75, maxZ: 8.45, yMin: 0, yMax: 2 });

  // ---------------- lights (설계안 6, step ⑤): each room's level against Homicide's (1.0 = LUX 9), at most two real
  // lights a room, the rest lit tubes (MeshBasic) and the sky's hemisphere. Tubes hang 3.2 m over their floor (the
  // lobby 4.5). Shadows from Homicide's main light only here (the car park's lamp is step ⑥); no flicker.
  // Locked rooms (patrol, analysis, evidence storage, interview, holding, records, lockers) get no real light: their
  // doors never open, nothing in them is seen.
  const LUX = 9;
  const lamp = (x: number, y: number, z: number, i: number, real = true, color = 0xe8e6d6, shadow = false) => {
    if (real) {
      const p = new THREE.PointLight(color, i, 14, 1.3);
      p.position.set(x, y - 0.2, z);
      if (shadow && L.castShadows) {
        p.castShadow = true;
        p.shadow.mapSize.set(512, 512);
        p.shadow.bias = -0.002;
      }
      L.root.add(p);
    }
    // the fitting is lamp_pendant.glb, hung on two cables to the ceiling (it floated, 2026-12-20)
    lampSpots.push({ x, y, z, ry: 0 });
  };
  // lobby 0.9 (the tubes hang higher, 4.5), the corridors 0.7 on both floors
  lamp(0, 4.5, 3.5, 0.9 * LUX);
  lamp(0, 4.5, 7, 0.7 * LUX);
  lamp(8, 3.2, 10, 0.7 * LUX);
  lamp(-8, 3.2, 10, 0.7 * LUX);
  lamp(0, 3.2, 10, 0, false);
  lamp(8, F2 + 3.2, 10, 0.7 * LUX);
  lamp(-8, F2 + 3.2, 10, 0.7 * LUX);

  // ---------------- Homicide (2F, x 14..2.3, z 11..20): five desks, 1.8 x 0.8, Aaron's and Ellis's face to face
  /** A desk centred (x, z) on 2F; `face` +1: its user sits on the south side looking north, -1 the other way. */
  // every chair in the station: one Blender chair (chair_briefing.glb) per place; ry turns its front (+z) to face
  // the way the sitter looks. The old seat-and-back boxes are gone (2026-12-20).
  // four legs under a table top whose underside is at y + 0.72 (the tops were drawn floating, 2026-12-20)
  const tableLegs = (x0: number, z0: number, x1: number, z1: number, y: number, mat: THREE.Material) => {
    for (const [lx, lz] of [[x0 + 0.04, z0 + 0.04], [x1 - 0.09, z0 + 0.04], [x0 + 0.04, z1 - 0.09], [x1 - 0.09, z1 - 0.09]])
      L.box([lx, y, lz], [lx + 0.05, y + 0.72, lz + 0.05], mat, { shadow: false });
  };
  const makeDesk = (x: number, z: number, face: 1 | -1, own = false) => {
    const s = face;
    const y = F2;
    L.colliders.push({ minX: x - 0.9, maxX: x + 0.9, minZ: z - 0.4, maxZ: z + 0.4, yMin: y, yMax: y + 1 });
    const zf = (v: number) => z + s * v;
    // the desk, its monitor, keyboard, tower and papers: desk_homicide.glb (the sitter on the -s side)
    deskSpots.push({ x, y, z, ry: s > 0 ? 0 : Math.PI, own });
    officeChairs.push({ x, y, z: zf(-0.62), ry: s > 0 ? 0 : Math.PI });
  };
  makeDesk(5.5, 13.2, 1, true);
  makeDesk(8.7, 13.2, 1);
  makeDesk(11.9, 13.2, 1);
  makeDesk(5.5, 14.0, -1); // north row pushed up against the south row, desk to desk (2026-12-21; at 16.8 it ran up against the lieutenant's door)
  makeDesk(8.7, 14.0, -1);
  makeDesk(5.5, 17.3, -1); // a sixth desk in the open floor between the desks and the case board (2026-12-21, 룡: it read empty)
  anchors.mydesk = L.proxy([5.5, F2 + 0.95, 13.2], [1.8, 0.6, 0.8]);
  anchors.ellisdesk = L.proxy([5.5, F2 + 0.9, 14.0], [1.8, 0.5, 0.8]);
  // the case board on the north wall, x 4.5..9.5
  const boardTex = canvasTex(L, 1024, 246, (c) => {
    c.fillStyle = '#a88a5c';
    c.fillRect(0, 0, 1024, 246);
    const r = rng(9);
    for (let i = 0; i < 12; i++) {
      c.fillStyle = r() < 0.5 ? '#f0e6a8' : '#ffffff';
      c.fillRect(30 + r() * 900, 20 + r() * 160, 80, 55);
    }
  });
  const board = new THREE.Mesh(L.track(new THREE.PlaneGeometry(5, 1.2)), L.mat({ map: boardTex, roughness: 0.8 }));
  board.rotation.y = Math.PI;
  board.position.set(7, F2 + 1.6, 19.95);
  L.root.add(board);
  placeModel('caseboard.glb', [{ x: 7, y: F2 + 1.6, z: 19.945, ry: Math.PI }]); // its back 1.5 cm off the wall
  anchors.board = L.proxy([7, F2 + 1.6, 19.88], [5, 1.2, 0.12]);
  // the squad roster on the south wall, Homicide's side, east of its door (2026-12-21, 룡): a card per detective, the
  // lieutenant first. Every photo is the user's own portrait (Pictures/크레블리스 게임 초상화, 2026-12-21); a card
  // without one shows a blank silhouette. The photos come in after the board is up (the canvas is redrawn).
  {
    const CREW = [
      { name: 'LT. HELENA WARD', role: 'UNIT COMMANDER', photo: helenaIdUrl },
      { name: 'ELLIS MORGAN', role: 'DETECTIVE', photo: ellisIdUrl },
      { name: 'AARON MILLER', role: 'DETECTIVE', photo: aaronIdUrl },
      { name: 'TOM REYES', role: 'DETECTIVE', photo: tomIdUrl },
      { name: 'BEN CARTER', role: 'DETECTIVE', photo: benIdUrl },
    ];
    const RW = 1024, RH = 640;
    const faces = new Map<string, HTMLImageElement>();
    const draw = (c: CanvasRenderingContext2D) => {
      c.fillStyle = '#2c3a36';
      c.fillRect(0, 0, RW, RH);
      c.fillStyle = '#d9d6c8';
      c.font = 'bold 40px sans-serif';
      c.textAlign = 'center';
      c.fillText('HOMICIDE — SQUAD', RW / 2, 62);
      CREW.forEach((m, i) => {
        const x = 22 + i * 198, y = 100;
        c.fillStyle = '#ebe8de';
        c.fillRect(x, y, 186, 500);
        const px = x + 13, py = y + 13, pw = 160, ph = 200;
        const face = m.photo ? faces.get(m.photo) : undefined;
        if (face) c.drawImage(face, px, py, pw, ph);
        else {
          c.fillStyle = '#9aa29f';
          c.fillRect(px, py, pw, ph);
          c.fillStyle = '#7d8582';
          c.beginPath(); c.arc(px + pw / 2, py + 78, 40, 0, Math.PI * 2); c.fill();
          c.beginPath(); c.ellipse(px + pw / 2, py + ph, 70, 62, 0, Math.PI, 0); c.fill();
        }
        c.fillStyle = '#1d2224';
        c.font = 'bold 21px sans-serif';
        const words = m.name.split(' ');
        const half = Math.ceil(words.length / 2);
        c.fillText(words.slice(0, half).join(' '), x + 93, py + ph + 52);
        c.fillText(words.slice(half).join(' '), x + 93, py + ph + 80);
        c.fillStyle = '#4a5552';
        c.font = '17px sans-serif';
        c.fillText(m.role, x + 93, py + ph + 118);
      });
    };
    const rosterTex = canvasTex(L, RW, RH, draw);
    rosterTex.userData.live = true; // drawn again as each photo comes in
    const roster = new THREE.Mesh(L.track(new THREE.PlaneGeometry(1.6, 1.0)), L.mat({ map: rosterTex, roughness: 0.85 }));
    roster.position.set(10.75, F2 + 1.55, 11.085); // faces +z, into Homicide; the wall's face is at 11.07
    L.root.add(roster);
    L.box([9.93, F2 + 1.03, 11.07], [11.57, F2 + 2.07, 11.08], dark, { shadow: false }); // a thin frame behind it
    for (const m of CREW) {
      if (!m.photo) continue;
      const url = m.photo;
      const img = new Image();
      img.onload = () => {
        faces.set(url, img);
        draw(rosterTex.image.getContext('2d')!);
        rosterTex.needsUpdate = true;
      };
      img.src = url;
    }
  }
  // windows: Homicide's west wall and the north wall east of the board (step ⑤ / ⑥ make them real windows)
  const nightWin = L.track(new THREE.MeshBasicMaterial({ color: 0x0e1520 }));
  for (const [a, b, c] of [
    [13.95, 13.97, 0],
    [2.6, 4.2, 1],
  ]) {
    const m = c ? L.box([a, F2 + 1.0, 19.95], [b, F2 + 3.35, 19.97], nightWin, { shadow: false }) : L.box([a, F2 + 1.0, 12.2], [b, F2 + 3.35, 14.4], nightWin, { shadow: false });
    m.userData.noRay = true;
  }
  // Homicide 1.0: the main light (the one with a shadow) and a second over the far desks
  lamp(6, F2 + 3.2, 15, LUX, true, 0xe8e6d6, true);
  lamp(11, F2 + 3.2, 13.5, 0.75 * LUX);
  // the lieutenant's office 0.55: his desk lamp, warm
  {
    const p = new THREE.PointLight(0xffc98a, 0.55 * LUX, 7, 1.6);
    p.position.set(11.5, F2 + 1.4, 17.75);
    L.root.add(p);
  }
  // the coffee (the kitchen, 2F x -9..-14): a counter on the east wall
  L.box([-13.9, F2, 1.5], [-13.2, F2 + 0.9, 6.5], desk, { collide: true });
  L.colliders[L.colliders.length - 1].yMin = F2;
  L.box([-13.8, F2 + 0.9, 3.7], [-13.3, F2 + 1.35, 4.3], dark, { shadow: false });
  anchors.coffee = L.proxy([-13.55, F2 + 1.1, 4.0], [0.6, 0.6, 0.7]);
  lamp(-11.5, F2 + 3.2, 4.5, 0.75 * LUX);

  // ---------------- briefing room (2F, x 10..4, z 0..9): the table, ten chairs; the screen and the whiteboard on the x 9.9 wall
  // the table: table_meeting.glb (1.4 x 6.0, legs and apron)
  L.colliders.push({ minX: 6.3, maxX: 7.7, minZ: 1.4, maxZ: 7.4, yMin: F2, yMax: F2 + 1 });
  placeModel('table_meeting.glb', [{ x: 7, y: F2, z: 4.4, ry: 0 }]);
  for (const z of [2.0, 3.3, 4.6, 5.9, 7.0]) {
    // the east row stands at 7.97 (was 8.15): its colliders leave 0.7 m to Helena's spot by the window (2026-12-20)
    for (const x of [5.85, 7.97]) {
      const o = x < 7 ? -1 : 1;
      // the sitter faces the table: +x on the west row, -x on the east row
      stationChairs.push({ x, y: F2, z, ry: o < 0 ? Math.PI / 2 : -Math.PI / 2 });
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
  const scr = new THREE.Mesh(L.track(new THREE.PlaneGeometry(3.0, 1.7)), L.track(new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false })));
  scr.position.set(9.9, F2 + 1.75, 2.6);
  scr.rotation.y = -Math.PI / 2;
  scr.userData.noRay = true;
  L.root.add(scr);
  // the whiteboard's frame (ACT 01 writes the record on it)
  const white = L.mat({ color: 0xe6e5dc, roughness: 0.4 });
  placeModel('whiteboard.glb', [{ x: 9.905, y: F2 + 1.6, z: 6.7, ry: -Math.PI / 2 }]);
  const wb = L.box([9.87, F2 + 0.85, 5.2], [9.89, F2 + 2.35, 8.2], white, { shadow: false });
  wb.userData.noRay = true;
  lamp(7, F2 + 3.2, 2.8, 0.95 * LUX);
  lamp(7, F2 + 3.2, 6.6, 0.75 * LUX);
  // evidence intake 0.5: one bare bulb, warm (seen through the grille)
  {
    const p = new THREE.PointLight(0xffc98a, 0.5 * LUX, 9, 1.5);
    p.position.set(12, F2 + 3.0, 5.5);
    L.root.add(p);
    const bulb = L.box([11.95, F2 + 3.05, 5.45], [12.05, F2 + 3.15, 5.55], L.track(new THREE.MeshBasicMaterial({ color: 0xffe2b0 })), { shadow: false });
    bulb.userData.noRay = true;
  }
  // the stair's light, over the mid landing
  lamp(0, 3.2 + ST.rise, 16.4, 0.6 * LUX);
  // Helena at the screen, Maya at the table, Ellis by the door
  const helena = figure(L, { coat: 0x2a2c30, pants: 0x18191c, hair: 0x6b6158, height: 1.72, longHair: false });
  helena.position.set(9.2, F2, 4.4);
  helena.rotation.y = Math.PI / 2;
  L.root.add(helena);
  people.helena = helena;
  anchors.helenaHead = new THREE.Object3D();
  anchors.helenaHead.position.set(9.2, F2 + 1.64, 4.4);
  L.root.add(anchors.helenaHead);
  const maya = figure(L, { coat: 0x4a4f55, pants: 0x202226, hair: 0x120f0e, height: 1.64, seated: true, longHair: true });
  maya.position.set(5.85, F2 + 0.47, 5.9);
  maya.rotation.y = -Math.PI / 2;
  L.root.add(maya);
  people.maya = maya;
  const ellisIn = figure(L, { coat: 0x3c3a36, pants: 0x1c1c20, hair: 0x2a1d14, height: 1.7, long: true, longHair: true });
  ellisIn.position.set(4.6, F2, 7.9);
  ellisIn.rotation.y = -Math.PI / 2 - 0.5;
  L.root.add(ellisIn);
  people.ellisIn = ellisIn;
  L.colliders.push({ minX: 8.9, maxX: 9.5, minZ: 4.1, maxZ: 4.7, yMin: F2, yMax: F2 + 2 }, { minX: 4.35, maxX: 4.85, minZ: 7.65, maxZ: 8.15, yMin: F2, yMax: F2 + 2 });
  // ---------------- signs (설계안 8): over each door at eye height on its own floor, text measured to fit (kit.ts sign)
  {
    /** A sign on a wall: along x at z (facing `face` ±z) or along z at x (facing ±x), centred at c, `y` above its floor. */
    const signAt = (text: string, w: number, axis: 'x' | 'z', at: number, c: number, floorY: number, face: 1 | -1) => {
      const s = sign(L, text, w, 0.24, { bg: '#1c1f1d', fg: '#cfcab4' });
      const off = 0.08 * face;
      if (axis === 'x') {
        s.position.set(c, floorY + 2.35, at + off);
        s.rotation.y = face > 0 ? 0 : Math.PI;
      } else {
        s.position.set(at + off, floorY + 2.35, c);
        s.rotation.y = face > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      L.root.add(s);
    };
    // 1F, on the corridor side of its walls (the corridor is z 9..11: south wall faces +z, north wall faces -z)
    signAt('STAFF ONLY', 1.1, 'x', 9, 3.1, 0, -1);
    signAt('FRONT DESK', 1.4, 'x', 9, -0.6, 0, -1);
    signAt('INTERVIEW 1', 1.1, 'x', 11, 11, 0, -1);
    signAt('MEN', 0.6, 'x', 11, 7.7, 0, -1);
    signAt('WOMEN', 0.7, 'x', 11, 5.2, 0, -1);
    signAt('HOLDING', 1.0, 'x', 11, -8.6, 0, -1);
    signAt('EVIDENCE', 1.0, 'x', 9, -11, 0, 1);
    // 2F
    signAt('EVIDENCE', 1.0, 'x', 9, 12.2, F2, 1);
    signAt('BRIEFING ROOM', 1.3, 'x', 9, 7.6, F2, 1);
    signAt('RECORDS', 1.0, 'x', 9, -6.5, F2, 1);
    signAt('HOMICIDE', 1.0, 'x', 11, 8.6, F2, -1);
  }

  // ---------------- props (설계안 ③): what each room has, as simple shapes (a Blender model may replace them later)
  {
    const steel = L.mat({ color: 0x6d7275, roughness: 0.55, metalness: 0.5 });
    const beige = L.mat({ color: 0xbfb8a2, roughness: 0.8 });
    const black = L.mat({ color: 0x1a1b1c, roughness: 0.5 });
    const white = L.mat({ color: 0xe6e5dc, roughness: 0.4 });
    const folder = L.mat({ color: 0xa48a52, roughness: 0.9 });
    const box = L.mat({ color: 0x9c8058, roughness: 0.9 });
    /** A box that blocks only on its own floor. */
    const solid = (min: [number, number, number], max: [number, number, number], m: THREE.Material, floorY: number) => {
      L.box(min, max, m);
      L.colliders.push({ minX: min[0], maxX: max[0], minZ: min[2], maxZ: max[2], yMin: floorY, yMax: floorY + 2 });
    };

    // lobby: benches on the side walls, a notice board, the wanted posters by the desk
    // lobby (설계안 lobby addition): the waiting seats on the east wall, two rows of three; on the west wall (x 4)
    // the payphone, the statement room's door, the notice board and the leaflet rack; the water cooler by the glass
    L.colliders.push({ minX: -3.93, maxX: -3.25, minZ: 2.4, maxZ: 6.0, yMin: 0, yMax: 0.9 });
    placeModel('seat_row3.glb', [
      { x: -3.55, y: 0, z: 3.3, ry: Math.PI / 2 },
      { x: -3.55, y: 0, z: 5.1, ry: Math.PI / 2 },
    ]);
    placeModel('payphone.glb', [{ x: 3.93, y: 1.45, z: 2.45, ry: -Math.PI / 2 }]);
    placeModel('water_cooler.glb', [{ x: 3.7, y: 0, z: 0.8, ry: -Math.PI / 2 }]);
    L.colliders.push({ minX: 3.5, maxX: 3.93, minZ: 0.6, maxZ: 1.0, yMin: 0, yMax: 1.4 });
    const nb = sign(L, '', 1.2, 1.1, { bg: '#5b4a33', fg: '#d8d2bf', lines: ['MISSING', 'WANTED', 'NOTICES'] });
    nb.rotation.y = -Math.PI / 2;
    nb.position.set(3.92, 1.6, 4.95);
    L.root.add(nb);
    // 2026-12-21 (룡): the leaflet rack hangs on the east wall over the waiting seats, between the two rows
    placeModel('leaflet_rack.glb', [{ x: -3.93, y: 1.4, z: 4.2, ry: Math.PI / 2 }]);
    const sr = sign(L, 'STATEMENT ROOM', 1.0, 0.18);
    sr.rotation.y = -Math.PI / 2;
    sr.position.set(3.92, 2.3, 3.5);
    L.root.add(sr);
    // the statement room: a table, three chairs, a plant, tissues, a wall clock; one warm light (0.85)
    L.colliders.push({ minX: 5.0, maxX: 6.2, minZ: 2.025, maxZ: 2.775, yMin: 0, yMax: 0.8 });
    placeModel('table_small.glb', [{ x: 5.6, y: 0, z: 2.4, ry: 0 }]);
    stationChairs.push({ x: 5.6, y: 0, z: 1.75, ry: 0 }, { x: 5.6, y: 0, z: 3.05, ry: Math.PI }, { x: 6.45, y: 0, z: 2.4, ry: -Math.PI / 2 });
    placeModel('plant_pot.glb', [{ x: 6.6, y: 0, z: 4.55, ry: 0 }]);
    placeModel('tissue_box.glb', [{ x: 5.3, y: 0.75, z: 2.5, ry: 0.3 }]);
    placeModel('wall_clock.glb', [{ x: 6.93, y: 2.3, z: 2.4, ry: -Math.PI / 2 }]);
    lamp(5.5, 3.2, 2.5, 0.85 * LUX, true, 0xffd9a0);
    const posterMat = L.mat({ color: 0xd8d2bd, roughness: 0.9 });
    for (const x of [-1.6, -2.4, -3.2]) L.box([x - 0.3, 1.35, 8.9], [x + 0.3, 2.1, 8.92], posterMat, { shadow: false });

    // Homicide (2F): Aaron's desk phone (it rings in ACT 02), folders, filing cabinets on the east wall
    placeModel('desk_phone.glb', [{ x: 6.18, y: F2 + 0.76, z: 13.05, ry: 0 }]);
    for (const [x, z] of [
      [4.95, 13.3],
      [6.0, 14.2], // on Ellis's desk, moved with it (it was left floating at 16.7, 2026-12-21)
      [8.4, 13.3],
      [11.6, 13.1],
    ])
      L.box([x - 0.16, F2 + 0.76, z - 0.12], [x + 0.16, F2 + 0.8, z + 0.12], folder, { shadow: false });
    // sticky notes on the desks, in a quick ballpoint hand (Caveat; 2026-12-21, user request): what detectives leave
    // each other. Flat on the desktop, a little askew, the top of the writing away from the desk's sitter (the south
    // row sits on its -z side: a half turn); redrawn once the font is in
    {
      const NOTES: { x: number; z: number; ry: number; lines: string[]; col: string }[] = [
        { x: 9.4, z: 13.0, ry: Math.PI + 0.12, lines: ['Call D. Lowell', 'PM results?'], col: '#f2e27a' },
        { x: 12.4, z: 13.4, ry: Math.PI - 0.18, lines: ['0214-K', '-> intake 2F'], col: '#f2e27a' },
        { x: 8.2, z: 13.85, ry: 0.25, lines: ['Report due', 'FRI !!'], col: '#f4c6a0' },
        { x: 6.05, z: 17.15, ry: -0.08, lines: ['Ward wants', 'the file by 9'], col: '#f2e27a' },
      ];
      for (const nt of NOTES) {
        const draw = (c: CanvasRenderingContext2D) => {
          c.fillStyle = nt.col;
          c.fillRect(0, 0, 256, 256);
          c.fillStyle = 'rgba(0,0,0,0.06)';
          c.fillRect(0, 0, 256, 34); // the glued strip, a shade darker
          c.fillStyle = '#1f2a4a';
          c.font = '400 50px "Caveat", "Nanum Pen Script", cursive';
          nt.lines.forEach((ln, i) => c.fillText(ln, 22, 108 + i * 64));
        };
        const tex = canvasTex(L, 256, 256, draw);
        tex.userData.live = true;
        void document.fonts.load('400 50px "Caveat"', nt.lines[0]).then(() => {
          draw((tex.image as HTMLCanvasElement).getContext('2d')!);
          tex.needsUpdate = true;
        });
        const m = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.09, 0.09)), L.mat({ map: tex, roughness: 0.95 }));
        m.rotation.set(-Math.PI / 2, 0, nt.ry);
        m.position.set(nt.x, F2 + 0.763, nt.z);
        m.userData.noRay = true;
        L.root.add(m);
      }
    }
    // the supply cabinet in the corner by the stairwell wall, behind Aaron's desk (2026-12-26): spare flashlight cells
    {
      const [cx, cz] = [3.3, 11.075];
      supplies.g.position.set(cx, F2, cz);
      L.root.add(supplies.g);
      supplies.open(0);
      L.colliders.push({ minX: cx - 0.46, maxX: cx + 0.46, minZ: 11, maxZ: cz + 0.46, yMin: F2, yMax: F2 + 2 });
      anchors.supplies = L.proxy([cx, F2 + 0.95, cz + 0.47], [0.92, 1.76, 0.06]);
      anchors.supplies.userData.box = supplies;
      anchors.supplyCells = L.proxy([cx + CELLS_AT[0] + 0.06, F2 + CELLS_AT[1] + 0.05, cz + CELLS_AT[2]], [0.34, 0.2, 0.2]);
    }
    for (const x of [13.35, 12.8]) solid([x, F2, 11.1], [x + 0.55, F2 + 1.32, 11.6], steel, F2);
    // the lieutenant's office: a desk, a chair, the lamp (warm), blinds half down on the glass
    solid([11.2, F2 + 0.72, 17.0], [13.0, F2 + 0.77, 18.0], desk, F2);
    tableLegs(11.2, 17.0, 13.0, 18.0, F2, desk);
    officeChairs.push({ x: 12.5, y: F2, z: 18.45, ry: Math.PI });
    L.box([11.45, F2 + 0.77, 17.7], [11.55, F2 + 1.15, 17.8], steel, { shadow: false });
    const shade = L.track(new THREE.MeshBasicMaterial({ color: 0xe8c890 }));
    const sh = L.box([11.35, F2 + 1.1, 17.6], [11.65, F2 + 1.25, 17.9], shade, { shadow: false });
    sh.userData.noRay = true;
    const blind = L.mat({ color: 0xcfc8b4, roughness: 0.8 });
    for (let i = 0; i < 8; i++) {
      const y = F2 + 2.35 - i * 0.08;
      L.box([10.0, y, 14.93], [14.0, y + 0.02, 14.97], blind, { shadow: false });
      L.box([9.93, y, 15.0], [9.97, y + 0.02, 17.0], blind, { shadow: false });
      L.box([9.93, y, 18.0], [9.97, y + 0.02, 20.0], blind, { shadow: false });
    }

    // the copy room (2F, behind the stair): the copier, a paper shelf
    solid([-1.6, F2, 19.2], [-0.6, F2 + 1.1, 19.9], beige, F2);
    L.box([-1.55, F2 + 1.1, 19.25], [-0.65, F2 + 1.16, 19.85], black, { shadow: false });
    solid([0.4, F2, 19.5], [2.0, F2 + 1.8, 19.9], steel, F2);

    // the kitchen (2F): a fridge, a small table
    solid([-13.9, F2, 7.0], [-13.2, F2 + 1.75, 7.7], white, F2);
    solid([-11.8, F2 + 0.72, 3.5], [-10.6, F2 + 0.76, 4.5], beige, F2);

    // evidence intake behind the grille (2F): steel shelves with boxes, a desk under the window
    for (const x of [13.5, 10.5]) {
      solid([x - 0.4, F2, 1.0], [x + 0.4, F2 + 2.1, 5.0], steel, F2);
      for (const y of [0.4, 1.0, 1.6])
        for (const z of [1.6, 3.0, 4.4]) L.box([x - 0.3, F2 + y, z - 0.5], [x + 0.3, F2 + y + 0.3, z + 0.5], box, { shadow: false });
    }
    solid([11.5, F2 + 0.72, 7.6], [12.9, F2 + 0.76, 8.5], desk, F2);
    tableLegs(11.5, 7.6, 12.9, 8.5, F2, desk);

    // the interview room (1F): the table, two chairs, a ring on the table
    solid([11.0, 0.72, 13.0], [12.4, 0.76, 13.9], steel, 0);
    tableLegs(11.0, 13.0, 12.4, 13.9, 0, steel);
    for (const z of [12.5, 14.4]) {
      stationChairs.push({ x: 11.7, y: 0, z: z < 13 ? 12.4 : 14.5, ry: z < 13 ? 0 : Math.PI });
    }
    L.box([11.65, 0.76, 13.4], [11.75, 0.82, 13.5], steel, { shadow: false });

    // holding (1F, x -4.5..-14): three cells on the north wall behind bars at z 16.5, a bunk in each, the booking desk
    const bars = L.mat({ color: 0x3e4447, roughness: 0.4, metalness: 0.7 });
    for (let i = 0; i < 3; i++) {
      const x0 = -4.5 - (i * 9.5) / 3;
      const x1 = x0 - 9.5 / 3;
      if (i < 2) W('z', x1, 16.5, 20, [], 0, 3.0);
      L.box([x1 + 0.25, 0.4, 18.9], [x0 - 0.25, 0.48, 19.85], steel);
      for (let b = x1 + 0.12; b < x0; b += 0.14) L.box([b - 0.012, 0, 16.49], [b + 0.012, 2.6, 16.51], bars, { shadow: false });
      L.box([x1, 2.6, 16.46], [x0, 2.7, 16.54], bars, { shadow: false });
      L.colliders.push({ minX: x1, maxX: x0, minZ: 16.45, maxZ: 16.55, yMin: 0, yMax: 2.7 });
    }
    solid([-9.6, 0, 12.4], [-7.4, 1.05, 13.1], desk, 0);
  }
  // keeps the brief's people out of sight until it starts
  for (const g of [helena, maya, ellisIn]) g.visible = false;

  const fl = snow(L, 800, 14, 7);
  L.root.add(fl.points);
  // sleet (ACT 02 weather): thin grey streaks falling fast round the eye, off unless the weather is sleet
  const RAIN_N = 700;
  const RAIN_S = 14;
  const RAIN_H = 7;
  const rainPos = new Float32Array(RAIN_N * 6);
  for (let i = 0; i < RAIN_N; i++) {
    const x = (Math.random() - 0.5) * RAIN_S;
    const y = Math.random() * RAIN_H;
    const z = (Math.random() - 0.5) * RAIN_S;
    rainPos.set([x, y, z, x - 0.03, y + 0.32, z], i * 6);
  }
  const rainGeo = L.track(new THREE.BufferGeometry());
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, L.track(new THREE.LineBasicMaterial({ color: 0xaeb8c0, transparent: true, opacity: 0.45, depthWrite: false })));
  rain.frustumCulled = false;
  rain.userData.noRay = true;
  rain.visible = false;
  rain.userData.on = false;
  L.root.add(rain);

  let still: StillShadows | null = null;
  let sight: Sight | null = null;
  let hung: HungParts | null = null;
  const zone: Zone = {
    id: 'station',
    L,
    floorAt,
    anchors,
    people,
    bg: 0x05070a,
    fog: 0x07090b,
    fogDensity: 0.045,
    update(dt, _t, eye) {
      // outside is the car park, south of the front wall (z < 0) since the station plan
      fl.points.visible = eye.z < 0.5 && !fl.points.userData.off;
      if (nightWin.map && winFall) nightWin.map.offset.y += dt * winFall;
      rain.visible = eye.z < 0.5 && rain.userData.on;
      if (rain.visible) {
        rain.position.set(eye.x, 0, eye.z);
        const a = rainGeo.attributes.position as THREE.BufferAttribute;
        const d = dt * 7.5;
        for (let i = 0; i < RAIN_N; i++) {
          let y = a.getY(i * 2) - d * (1 + (i % 5) * 0.08);
          if (y < 0) y += RAIN_H;
          const x = a.getX(i * 2);
          const z = a.getZ(i * 2);
          a.setXYZ(i * 2, x, y, z);
          a.setXYZ(i * 2 + 1, x - 0.03, y + 0.32, z);
        }
        a.needsUpdate = true;
      }
      if (fl.points.visible) fl.update(dt, eye);
      if (eye.y < 5 && eye.z > -8) {
        // someone at the counter: he looks up for 3.5 s, then goes on writing until they have left and come back
        const d = Math.hypot(eye.x - 0.8, eye.z - 8.07);
        if (d > 4) sargeLook = 3.5;
        else if (d < 2.7 && eye.z < 7) sargeLook = Math.max(0, sargeLook - dt);
        sarge.userData.attend = sarge.userData.talk === true || (d < 2.7 && eye.z < 7 && sargeLook > 0);
        sargeStep(dt);
      }
      const swinging = doors.some((d) => d.t !== (d.open ? 1 : 0));
      swingDoors(doors, dt);
      hung?.update();
      sight ??= new Sight(L.root, STATION_SIGHT, new Set<THREE.Object3D>([...(hung?.drawn ?? []), ...Object.values(people), ...doors.flatMap((d) => d.leaves.map((l) => l.g)), ...Object.values(anchors)]));
      sight.update(eye);
      (still ??= new StillShadows(L.root)).update(dt, swinging);
      // the levers: down and back up over 0.45 s (an arc, 32 degrees at the bottom)
      for (const d of doors) {
        if (d.press <= 0) continue;
        d.press = Math.max(0, d.press - dt / 0.45);
        const a = 0.56 * Math.sin(Math.PI * (1 - d.press));
        for (const lv of d.levers) lv.rotation.z = a;
      }
    },
  };
  // weather (ACT 02, C-03): what each one changes, the snow as it was being the default
  const WEATHER: Record<Weather, { fall: Parameters<typeof fl.setStyle>[0]; win: number; sky: number; skyCol: number; fog: number }> = {
    snow: { fall: {}, win: 0x0e1520, sky: 0.4, skyCol: 0x2e3a4c, fog: 0.045 },
    sleet: { fall: { fall: 2.2, sway: 0.4, size: 0.8, opacity: 0.8, color: 0xc4ccd2 }, win: 0x0b1118, sky: 0.3, skyCol: 0x26303a, fog: 0.06 },
    overcast: { fall: { opacity: 0 }, win: 0x2a3036, sky: 0.55, skyCol: 0x4a5058, fog: 0.05 },
  };
  // the Homicide windows (ACT 02 only; CHAPTER 01 keeps the plain night glass): what is falling outside, drifting down
  const winTex = (w: Weather) =>
    canvasTex(L, 128, 256, (c) => {
      const r = rng(w === 'snow' ? 3 : 5);
      const g = c.createLinearGradient(0, 0, 0, 256);
      if (w === 'overcast') {
        g.addColorStop(0, '#4c535a');
        g.addColorStop(1, '#2a3036');
      } else {
        g.addColorStop(0, '#141c26');
        g.addColorStop(1, '#0b1118');
      }
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 256);
      if (w === 'snow') {
        c.fillStyle = 'rgba(220,226,228,0.75)';
        for (let i = 0; i < 70; i++) {
          c.beginPath();
          c.arc(r() * 128, r() * 256, 0.8 + r() * 1.4, 0, Math.PI * 2);
          c.fill();
        }
      } else if (w === 'sleet') {
        c.strokeStyle = 'rgba(170,184,194,0.55)';
        c.lineWidth = 1;
        for (let i = 0; i < 90; i++) {
          const x = r() * 128;
          const y = r() * 256;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x - 2, y + 14 + r() * 10);
          c.stroke();
        }
      }
    });
  const winMaps: Partial<Record<Weather, THREE.Texture>> = {};
  let winFall = 0;
  const setWeather = (w: Weather) => {
    const k = WEATHER[w];
    const map = (winMaps[w] ??= winTex(w));
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    nightWin.map = map;
    nightWin.color.set(0xffffff);
    nightWin.needsUpdate = true;
    winFall = w === 'snow' ? 0.04 : w === 'sleet' ? 0.6 : 0;
    fl.setStyle(k.fall);
    fl.points.userData.off = w === 'overcast';
    rain.userData.on = w === 'sleet';
    skyBase = k;
    applySky();
  };
  /**
   * The dawn outside the windows (설계안 6): 05:15 #1b2433 to 07:00 #6b7480, by the story's clock. Plain glass (no weather
   * yet) takes the colour itself; a weather picture is lifted toward it. The sky light rises a little with it.
   */
  const SKY0 = new THREE.Color(0x1b2433);
  const SKY1 = new THREE.Color(0x6b7480);
  let dawn = 0;
  let skyBase: { sky: number; skyCol: number } = { sky: 0.4, skyCol: 0x2e3a4c };
  const applySky = () => {
    if (nightWin.map) nightWin.color.setScalar(1 + 2.6 * dawn);
    else nightWin.color.copy(SKY0).lerp(SKY1, dawn);
    sky.intensity = skyBase.sky * (1 + 0.6 * dawn);
    sky.color.set(skyBase.skyCol);
  };
  const setTime = (minutes: number) => {
    dawn = Math.min(1, Math.max(0, (minutes - 315) / 105));
    applySky();
  };
  // the Blender model, when assets/models/station.glb exists (stationModel.ts); otherwise all of the above stays
  void loadAssets([{ id: 'stationChair', file: 'chair_briefing.glb', placeholder: false }], {
    L,
    anchors: {},
    focus: {},
    bind: {
      stationChair: (root) => {
        const all = new THREE.Group();
        for (const { x, y, z, ry } of stationChairs) {
          const c = root.clone();
          c.position.set(x, y, z);
          c.rotation.y = ry;
          all.add(c);
        }
        root.clear();
        mergeScenery(all, (g) => L.track(g));
        L.root.add(all);
      },
    },
  });
  // every chair blocks the body (the player walked through them): a box round the seat, 0.44 square for a meeting
  // chair, 0.5 for an office chair's seat (its star base is wider but low)
  for (const [list, half] of [[stationChairs, 0.22], [officeChairs, 0.25]] as const)
    for (const c of list) L.colliders.push({ minX: c.x - half, maxX: c.x + half, minZ: c.z - half, maxZ: c.z + half, yMin: c.y, yMax: c.y + 0.9 });
  placeModel('chair_office.glb', officeChairs);
  placeModel('desk_homicide.glb', deskSpots, (o, sp) => {
    // Aaron's own screen shows his session (green); the rest the dim blue of a locked screen
    o.traverse((n) => {
      const m = n as THREE.Mesh;
      if (!m.isMesh || !/screen/i.test((m.material as THREE.Material).name)) return;
      m.material = L.track(new THREE.MeshBasicMaterial({ color: sp.own ? 0x48655e : 0x22343a }));
      m.userData.noRay = true;
    });
  });
  // each fitting's two cables run up to the ceiling straight above it: the 1F ceiling at 4.5, the 2F one (and the
  // two-storey lobby and stair hall) at 9.5
  placeModel('lamp_pendant.glb', lampSpots, (o, sp) => {
    o.traverse((n) => (n.userData.noRay = true));
    const len = (sp.y < 4.4 ? 4.5 : 9.5) - sp.y;
    o.traverse((n) => {
      // the cable's node sits at its middle (y 0.5 in the model): stretch it, and keep its foot on the fitting
      if (/cable/i.test(n.name) && n.position.y > 0.2) {
        n.scale.y = len;
        n.position.y = len / 2;
      }
    });
  });
  // (2026-12-24, less lag) as the street: what never moves and is never used, one mesh per material. Left alone: the
  // cars, the people, the doors with their levers, and the interaction anchors
  gatherPictures(L.root, (d) => L.track(d), LONG_SIGNS); // the signs and papers on the walls, on a few sheets
  mergeLevel(L.root, [parked.g, pool.g, ...supplies.apart, ...patrols, ...Object.values(people), ...doors.flatMap((d) => d.leaves.map((l) => l.g)), ...Object.values(anchors)], (g) => L.track(g), true, true);
  // a door's fittings, one mesh a leaf (its levers, which turn, one each)
  for (const d of doors) {
    for (const lv of d.levers) mergeScenery(lv, (g) => L.track(g));
    for (const l of d.leaves) mergeLevel(l.g, [...d.levers, ...Object.values(anchors)], (g) => L.track(g), true, true);
  }
  // and all the leaves together: they turn, but hardly ever two at once
  hung = new HungParts(L.root, doors.flatMap((d) => d.leaves.map((l) => l.g)), (g) => L.track(g));
  loadStationModel(L, doors);
  return {
    zone,
    setWeather,
    setTime,
    // the record is filed: the briefing-room door is no longer locked, and swings open
    openDoor: () => {
      const d = doors.find((k) => k.id === 'briefing')!;
      d.locked = false;
      setDoorOpen(L.colliders, d, true);
    },
    doors,
    useDoor: (d) => {
      d.press = 1; // the hand on the lever either way: a locked door's lever goes down and comes back, the door stays
      if (d.locked) return false;
      setDoorOpen(L.colliders, d, !d.open);
      return true;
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

/** A place this chapter never goes to: nothing in it, nothing loaded for it. */
function emptyZone(id: ZoneId): Zone {
  return { id, L: new LevelBuilder(), floorAt: null, anchors: {}, people: {}, bg: 0, fog: 0, fogDensity: 0, update: () => {} };
}

/** `places`: which of the places beside the building and the street are built (2026-12-24: CHAPTER 01's walk in uses neither). */
export function buildWorld(quality: Quality, buildBuilding: BuildingZone, places: ZoneId[] = ['car', 'station'], day = false): World {
  const scene = new THREE.Scene();
  const ride = { speed: 0, marks: {} as Record<string, number> };
  // one sheet of pictures for the stand-in buildings of the street and of the drive
  let town: Roadside | null = null;
  const townOf = (L: LevelBuilder) => (town ??= roadside(L));
  // (`!__DEMO__`: the CHAPTER 01 demo never goes there, and is built without them)
  const car = !__DEMO__ && places.includes('car') ? buildCar(scene, quality, ride, townOf) : null;
  const station: ReturnType<typeof buildStation> = !__DEMO__ && places.includes('station')
    ? buildStation(scene, quality)
    : { zone: emptyZone('station'), openDoor: () => {}, setWeather: () => {}, setTime: () => {}, doors: [], useDoor: () => false };
  let sawmill = !__DEMO__ && places.includes('sawmill') ? buildSawmill(scene, quality) : null;
  let street = buildStreet(scene, quality, day ? roadside : townOf, day);
  const zones: Record<ZoneId, Zone> = {
    building: buildBuilding(scene, quality),
    street,
    car: car ?? emptyZone('car'),
    station: station.zone,
    sawmill: sawmill?.zone ?? emptyZone('sawmill'),
  };
  // the block across the road gets a copy of the building's rooms behind its windows (lights left out: scenery only)
  const fillOpposite = () => {
    const opposite = zones.street.L.root.userData.opposite as THREE.Group;
    const rooms = zones.building.L.root.clone(true);
    const lights: THREE.Object3D[] = [];
    rooms.traverse((n) => {
      if (n instanceof THREE.Light) lights.push(n);
    });
    for (const n of lights) n.removeFromParent();
    rooms.visible = true;
    // (2026-12-28) what lies under the ground is never seen from the street: the whole of B1
    // (2027-01-02) nor the small things in the rooms (signs, lamps, rails: nothing 4 m long), behind the front wall and
    // 30 m off: some 20 draws in every view of that block, and not a pixel of them from 300 places
    const size = new THREE.Vector3();
    const box = new THREE.Box3();
    const under: THREE.Object3D[] = [];
    rooms.updateMatrixWorld(true);
    rooms.traverse((n) => {
      if ((n as THREE.Mesh).isMesh && !n.children.length && (box.setFromObject(n).max.y < 0.02 || Math.max(...box.getSize(size).toArray()) < 4)) under.push(n);
    });
    for (const n of under) n.removeFromParent();
    opposite.add(lookOnly(rooms));
    // (2026-12-24, less lag) the whole block across the road is scenery, its doors and rooms too: one mesh per material
    lookOnly(opposite);
    gatherPictures(opposite, (d) => street.L.track(d), LONG_SIGNS);
    mergeScenery(opposite, (g) => street.L.track(g), true);
  };
  fillOpposite();
  const shadowSize = quality === 'high' ? 1024 : 512;
  const flashlight = new THREE.SpotLight(0xf1ead8, 14, 14, 0.42, 0.55, 1.4);
  flashlight.castShadow = quality !== 'low';
  flashlight.shadow.mapSize.set(shadowSize, shadowSize);
  flashlight.shadow.bias = -0.0006;
  flashlight.shadow.camera.near = 0.1;
  for (const z of Object.values(zones)) z.L.root.visible = false;
  for (const z of Object.values(zones)) onePass(z.L.root);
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
      wipe() {
        car?.wipe();
      },
      behind(o) {
        if (car) car.cabin.only.o = o;
      },
      mirror: car?.cabin.mirror ?? new THREE.Vector3(),
    },
    openBriefDoor: station.openDoor,
    setStationWeather: station.setWeather,
    setStationTime: station.setTime,
    stationDoors: station.doors,
    get sawmillDoors() {
      return sawmill?.doors ?? [];
    },
    get mill() {
      return sawmill?.scene ?? null;
    },
    async addSawmill() {
      if (!__DEMO__ && !sawmill) {
        sawmill = buildSawmill(scene, quality);
        sawmill.zone.L.root.visible = false;
        zones.sawmill = sawmill.zone;
        onePass(sawmill.zone.L.root);
      }
      await sawmill?.ready;
    },
    setSawmillWeather: (w) => sawmill?.setWeather(w),
    setStreetWeather: (w) => street.setWeather(w),
    setStreetNoon: () => street.noon(),
    newDay(building) {
      for (const id of ['building', 'street'] as const) {
        zones[id].L.root.removeFromParent();
        zones[id].L.dispose();
      }
      zones.building = building(scene, quality);
      zones.street = street = buildStreet(scene, quality, roadside, true);
      fillOpposite();
      for (const id of ['building', 'street'] as const) onePass(zones[id].L.root);
      zones.building.L.root.visible = zones.street.L.root.visible = false;
    },
    useSawmillDoor: (d) => {
      d.press = 1;
      if (!d.locked) setDoorOpen(zones.sawmill.L.colliders, d, !d.open);
      return !d.locked;
    },
    useStationDoor: station.useDoor,
    show(id) {
      for (const z of Object.values(zones)) {
        const root = z.L.root;
        root.visible = z.id === id;
        // places not in use: their thousands of nodes are not gone through every frame either
        if (root.visible) {
          delete (root as { updateMatrixWorld?: unknown }).updateMatrixWorld;
          root.updateMatrixWorld(true);
        } else root.updateMatrixWorld = (force) => void (force && THREE.Object3D.prototype.updateMatrixWorld.call(root, true));
      }
      const z = zones[id];
      scene.background = new THREE.Color(z.bg);
      scene.fog = new THREE.FogExp2(z.fog, z.fogDensity);
      return z;
    },
    rest(ids) {
      const uses = (root: THREE.Object3D, to: Set<THREE.BufferGeometry | THREE.Texture>) =>
        root.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.geometry) return;
          to.add(m.geometry);
          for (const mat of Array.isArray(m.material) ? m.material : [m.material])
            for (const v of Object.values(mat)) if (v instanceof THREE.Texture) to.add(v);
        });
      const gone = new Set<THREE.BufferGeometry | THREE.Texture>();
      const kept = new Set<THREE.BufferGeometry | THREE.Texture>();
      for (const z of Object.values(zones)) uses(z.L.root, ids.includes(z.id) ? gone : kept);
      for (const d of gone) if (!kept.has(d)) d.dispose();
    },
    dispose() {
      for (const z of Object.values(zones)) z.L.dispose();
    },
  };
}
