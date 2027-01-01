import * as THREE from 'three';
import asphaltUrl from '../assets/sawmill/asphalt.webp';
import ceilingUrl from '../assets/sawmill/ceiling.webp';
import floorUrl from '../assets/sawmill/floor.webp';
import barkUrl from '../assets/sawmill/bark.webp';
import firUrl from '../assets/sawmill/fir.webp';
import blockUrl from '../assets/sawmill/block.webp';
import ironUrl from '../assets/sawmill/iron.webp';
import planksUrl from '../assets/sawmill/planks.webp';
import snowUrl from '../assets/sawmill/snow.webp';
import tilesUrl from '../assets/sawmill/tiles.webp';
import trampledUrl from '../assets/sawmill/trampled.webp';
import { loadAssets, loadModel } from '../game/assets';
import { LevelBuilder } from '../game/level';
import { gatherPictures, HungParts, LONG_SIGNS, mergeLevel, mergeScenery } from '../game/mergeLevel';
import { textures } from '../game/textures';
import { Doorways, type Gap, type Rooms } from '../render/doorways';
import { StillShadows } from '../render/lighter';
import type { Quality } from '../systems/settings';
import { buildSedan } from './cars';
import { canvasTex, keepOut, rng, sign, sleet, snow, texAniso } from './kit';
import { buildMillScene, DENNIS, type MillScene } from './millScene';
import { SnowCaps } from './snowCap';
import { swingDoors } from './tenement/build';
import type { StationDoor, Zone } from './world';
import type { Weather } from '../systems/audio';

/**
 * GRAVEHILL SAWMILL (CHAPTER 02 ACT 03; design: 구조도 설계안, 제분소). Steps ② to ④: the ground, the fence, the
 * buildings' shells, what the body cannot walk through, the guard booth's and the break building's insides. ⑤: the
 * yard's forklift and what is on and in the mill hall. ⑥: light and weather. ⑦: the way in from ACT 02 (act03.ts).
 *
 * Its own coordinates: the origin is the middle of the gate's boom, +z north (into the yard), -x east, y up, metres.
 * The site is x 24..-24, z 0..40; the road runs south of it, z -9..-1.5.
 */

const SITE = { x0: -24, x1: 24, z0: 0, z1: 40 };
const FENCE_H = 2.4;
/** How far the boughs of a 10 m fir reach from its trunk. */
const FIR_REACH = 2.4;
const T = 0.14;

/** Metres one picture covers. */
const TILE = { iron: 2, block: 2, planks: 1.6, snow: 6, trampled: 3.2, asphalt: 3, floor: 2, ceiling: 2, tiles: 1.27 };
const URL = { iron: ironUrl, block: blockUrl, planks: planksUrl, snow: snowUrl, trampled: trampledUrl, asphalt: asphaltUrl, floor: floorUrl, ceiling: ceilingUrl, tiles: tilesUrl };

/** A picture laid over the world in metres, so walls cut into pieces and floors of any size carry it unbroken. */
function worldMat(L: LevelBuilder, kind: keyof typeof URL, bright = 1, roughness = 0.95, metalness = 0): THREE.MeshStandardMaterial {
  const map = L.track(textures.load(URL[kind]));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = texAniso();
  const m = L.mat({ map, roughness, metalness });
  m.color.setScalar(bright);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTile = { value: TILE[kind] };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWN;\nuniform float uTile;')
      .replace('#include <map_fragment>', 'vec3 an = abs(vWN);\nvec2 wuv = an.y > 0.5 ? vWPos.xz : (an.x > an.z ? vWPos.zy : vWPos.xy);\ndiffuseColor *= texture2D(map, wuv / uTile);');
  };
  m.customProgramCacheKey = () => 'sawmill-world';
  return m;
}

/** A hole in a wall, `a`..`b` along it, from `y0` up to `y1`. */
type Hole = [a: number, b: number, y0: number, y1: number];

export interface SawmillBuild {
  zone: Zone;
  doors: StationDoor[];
  /** ACT 03's people and Nathan's locker. */
  scene: MillScene;
  /** Its Blender models are in. */
  ready: Promise<unknown>;
  setWeather(w: Weather): void;
}

export function buildSawmill(scene: THREE.Scene, quality: Quality): SawmillBuild {
  const L = new LevelBuilder();
  L.castShadows = quality !== 'low';
  scene.add(L.root);
  const anchors: Record<string, THREE.Object3D> = {};
  const doors: StationDoor[] = [];
  const r = rng(41);

  const iron = worldMat(L, 'iron', 1.7, 0.85);
  const block = worldMat(L, 'block', 2.6);
  const planks = worldMat(L, 'planks', 1.25, 0.8);
  const snowM = L.mat({ color: 0x9da3a4, roughness: 1, side: THREE.DoubleSide });
  const steel = L.mat({ color: 0x6d7273, roughness: 0.5, metalness: 0.6 });
  const darkSteel = L.mat({ color: 0x2f3436, roughness: 0.6, metalness: 0.4 });
  const frameM = L.mat({ color: 0x4a4f4c, roughness: 0.7 });
  const concrete = L.mat({ color: 0x74766f, roughness: 0.95 });
  const glass = L.mat({ color: 0x9fb0b4, roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.25, depthWrite: false });
  const caps = new SnowCaps(19);
  /** The break building's two fluorescents. */
  const cold: { f: THREE.PointLight; glow: THREE.MeshBasicMaterial }[] = [];

  const solid = (x0: number, x1: number, z0: number, z1: number, yMin = 0, yMax = 3) => L.colliders.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, yMin, yMax });
  /** A box along a wall: `u` along it, `n` off its middle. */
  const along = (axis: 'x' | 'z', at: number, u0: number, u1: number, y0: number, y1: number, n0: number, n1: number, m: THREE.Material, parent?: THREE.Object3D) =>
    L.box(axis === 'x' ? [u0, y0, at + n0] : [at + n0, y0, u0], axis === 'x' ? [u1, y1, at + n1] : [at + n1, y1, u1], m, { shadow: true, parent });

  /** A wall with its holes (doors reach the floor: the body passes there; windows do not let it). */
  const wall = (axis: 'x' | 'z', at: number, from: number, to: number, h: number, m: THREE.Material, holes: Hole[] = []) => {
    const put = (a: number, b: number, y0: number, y1: number) => {
      if (b - a > 0.001 && y1 - y0 > 0.001) along(axis, at, a, b, y0, y1, -T / 2, T / 2, m);
    };
    let cur = from;
    let walk = from;
    const stop = (a: number, b: number) => b - a > 0.001 && (axis === 'x' ? solid(a, b, at - T / 2, at + T / 2, 0, h) : solid(at - T / 2, at + T / 2, a, b, 0, h));
    for (const [a, b, y0, y1] of [...holes].sort((p, q) => p[0] - q[0])) {
      put(cur, a, 0, h);
      put(a, b, 0, y0);
      put(a, b, y1, h);
      cur = b;
      if (y0 > 0) continue;
      stop(walk, a);
      walk = b;
    }
    put(cur, to, 0, h);
    stop(walk, to);
  };

  /** A window in its hole: a frame, a bar down its middle, the glass, a sill with snow on it outside (`out`: which side). */
  const windowIn = (axis: 'x' | 'z', at: number, [a, b, y0, y1]: Hole, out: 1 | -1) => {
    const f = 0.05;
    const n = T / 2 + 0.01;
    along(axis, at, a, b, y0, y0 + f, -n, n, frameM);
    along(axis, at, a, b, y1 - f, y1, -n, n, frameM);
    along(axis, at, a, a + f, y0 + f, y1 - f, -n, n, frameM);
    along(axis, at, b - f, b, y0 + f, y1 - f, -n, n, frameM);
    const c = (a + b) / 2;
    along(axis, at, c - 0.02, c + 0.02, y0 + f, y1 - f, -0.03, 0.03, frameM);
    const pane = along(axis, at, a + f, b - f, y0 + f, y1 - f, -0.004, 0.004, glass);
    pane.castShadow = false;
    pane.userData.noRay = true;
    along(axis, at, a - 0.05, b + 0.05, y0 - 0.05, y0, out > 0 ? n : -n - 0.09, out > 0 ? n + 0.09 : -n, concrete);
    const s = at + out * (n + 0.045);
    caps.ridge(axis === 'x' ? [a, y0, s] : [s, y0, a], axis === 'x' ? [b, y0, s] : [s, y0, b], 0.09, 0.05);
  };

  /** A room door to the station's standard: a lining over the wall's ends, stops, a sill, three hinges, a lever each side. */
  const door = (id: string, name: StationDoor['name'], axis: 'x' | 'z', at: number, a: number, b: number, dir: 1 | -1) => {
    const h = 2.1;
    const D = T + 0.02;
    const side = axis === 'x' ? dir : -dir; // where the stops stand: the side the leaf does not swing to
    along(axis, at, a - 0.03, a + 0.003, 0, h + 0.03, -D / 2, D / 2, frameM);
    along(axis, at, b - 0.003, b + 0.03, 0, h + 0.03, -D / 2, D / 2, frameM);
    along(axis, at, a - 0.03, b + 0.03, h - 0.003, h + 0.03, -D / 2, D / 2, frameM);
    const n0 = side > 0 ? 0.0235 : -0.045;
    const n1 = side > 0 ? 0.045 : -0.0235;
    along(axis, at, a, a + 0.025, 0, h, n0, n1, frameM);
    along(axis, at, b - 0.025, b, 0, h, n0, n1, frameM);
    along(axis, at, a, b, h - 0.025, h, n0, n1, frameM);
    along(axis, at, a, b, 0, 0.007, -D / 2, D / 2, frameM);
    for (const y of [0.22, h / 2, h - 0.22]) {
      const hg = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.022, 0.022, 0.1, 10)), steel);
      hg.position.set(axis === 'x' ? a : at, y, axis === 'x' ? at : a);
      hg.userData.noRay = true;
      L.root.add(hg);
    }
    const g = new THREE.Group();
    g.position.set(axis === 'x' ? a : at, 0, axis === 'x' ? at : a);
    const base = axis === 'x' ? 0 : -Math.PI / 2;
    g.rotation.y = base;
    const w = b - a - 0.004;
    L.box([0, 0.008, -0.0225], [w, h - 0.008, 0.0225], darkSteel, { parent: g });
    const levers: THREE.Group[] = [];
    for (const s of [1, -1]) {
      const rose = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 16)), steel);
      rose.rotation.x = Math.PI / 2;
      rose.position.set(w - 0.09, 1, s * 0.0285);
      const lv = new THREE.Group();
      lv.position.set(w - 0.09, 1, s * 0.0345);
      L.box([-0.008, -0.008, s > 0 ? 0 : -0.045], [0.008, 0.008, s > 0 ? 0.045 : 0], steel, { parent: lv, shadow: false });
      L.box([-0.125, -0.009, s > 0 ? 0.037 : -0.055], [0.008, 0.009, s > 0 ? 0.055 : -0.037], steel, { parent: lv, shadow: false });
      g.add(rose, lv);
      rose.userData.noRay = true;
      lv.traverse((k) => (k.userData.noRay = true));
      levers.push(lv);
    }
    L.root.add(g);
    const collider = { ...(axis === 'x' ? { minX: a, maxX: b, minZ: at - 0.08, maxZ: at + 0.08 } : { minX: at - 0.08, maxX: at + 0.08, minZ: a, maxZ: b }), yMin: 0, yMax: h };
    L.colliders.push(collider);
    const c = (a + b) / 2;
    anchors[`door:${id}`] = L.proxy(axis === 'x' ? [c, 1.05, at] : [at, 1.05, c], axis === 'x' ? [b - a, 2.1, 0.24] : [0.24, 2.1, b - a]);
    doors.push({ id, name, locked: false, open: false, t: 0, leaves: [{ g, base, dir }], collider, levers, press: 0 });
  };

  /** A flat roof with an edge, and the snow lying on it. */
  const flatRoof = (x0: number, x1: number, z0: number, z1: number, h: number, over: number) => {
    L.box([x0 - over, h, z0 - over], [x1 + over, h + 0.16, z1 + over], concrete);
    L.box([x0 - over + 0.08, h + 0.16, z0 - over + 0.08], [x1 + over - 0.08, h + 0.27, z1 + over - 0.08], snowM);
    const y = h + 0.17;
    const p = over - 0.06;
    for (const z of [z0 - p, z1 + p]) caps.ridge([x0 - p, y, z], [x1 + p, y, z], 0.3, 0.16);
    for (const x of [x0 - p, x1 + p]) caps.ridge([x, y, z0 - p], [x, y, z1 + p], 0.3, 0.16);
  };

  /** A sign standing `off` in front of a wall that faces south (-z) or north. */
  const board = (text: string, w: number, h: number, x: number, y: number, z: number, o: Parameters<typeof sign>[4] = {}) => {
    const s = sign(L, text, w, h, o);
    s.position.set(x, y, z);
    s.rotation.y = Math.PI;
    L.root.add(s);
  };

  /** A Blender model standing at a place, turned `ry`. */
  const models: Promise<unknown>[] = [];
  const place = (file: string, x: number, y: number, z: number, ry: number) => {
    const id = file.replace('.glb', '');
    models.push(loadAssets([{ id, file, placeholder: false, position: [x, y, z], rotationY: ry }], { L, anchors: {}, focus: {} }));
  };

  // ================================================================ the ground
  L.plane(-90, -70, 90, 100, -0.02, worldMat(L, 'snow', 0.8));
  L.plane(-90, -9, 90, -1.5, -0.005, worldMat(L, 'asphalt', 0.62, 0.7));
  const trampled = worldMat(L, 'trampled', 0.62);
  // where trucks and people go: the gate, the parking, the way to the break building, the mill's front, the log yard
  const strip = (x0: number, z0: number, x1: number, z1: number, y: number) => {
    // an uneven edge, so the trodden snow does not end in a ruler's line
    const s = new THREE.Shape();
    const pts: [number, number][] = [];
    const edge = (ax: number, az: number, bx: number, bz: number) => {
      const n = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / 0.9));
      for (let i = 0; i < n; i++) pts.push([ax + ((bx - ax) * i) / n + (r() - 0.5) * 0.45, az + ((bz - az) * i) / n + (r() - 0.5) * 0.45]);
    };
    edge(x0, z0, x1, z0);
    edge(x1, z0, x1, z1);
    edge(x1, z1, x0, z1);
    edge(x0, z1, x0, z0);
    pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
    const m = new THREE.Mesh(L.track(new THREE.ShapeGeometry(s)), trampled);
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.receiveShadow = true;
    L.root.add(m);
  };
  strip(-3, -1.6, 3, 24.6, 0);
  strip(3, 5.2, 17.4, 9.8, 0.002);
  strip(6.4, 0.9, 17.4, 5.4, 0.003);
  strip(8, 9.4, 10.2, 14, 0.003);
  strip(-22.6, 9.6, -2.6, 11.6, 0.004);
  strip(-22.6, 15.4, -2.6, 17.6, 0.004);
  strip(-22.6, 21.4, -2.6, 23.6, 0.004);
  strip(-2.4, 21, 20, 24.9, 0.005);
  L.surface(-90, 90, -70, 100, 'concrete');
  // the parking's bays, half under the snow
  const paint = L.mat({ color: 0x9a9c98, roughness: 0.9 });
  for (let i = 0; i <= 4; i++) L.plane(16.95 - i * 2.45, 1.2 + r() * 0.5, 17.03 - i * 2.45, 5.6 - r() * 0.9, 0.006, paint);

  // ================================================================ the fence
  const mesh = canvasTex(L, 128, 128, (c) => {
    c.clearRect(0, 0, 128, 128);
    c.strokeStyle = '#8d9494';
    c.lineWidth = 7;
    for (const k of [-128, 0, 128]) {
      c.beginPath();
      c.moveTo(k, 0);
      c.lineTo(k + 128, 128);
      c.moveTo(k + 128, 0);
      c.lineTo(k, 128);
      c.stroke();
    }
  });
  mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping;
  const wire = L.mat({ map: mesh, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4 });
  const fence = (axis: 'x' | 'z', at: number, a: number, b: number) => {
    const len = b - a;
    const geo = L.track(new THREE.PlaneGeometry(len, FENCE_H - 0.08));
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * len) / 0.14, (uv.getY(i) * FENCE_H) / 0.14);
    const m = new THREE.Mesh(geo, wire);
    m.position.set(axis === 'x' ? (a + b) / 2 : at, FENCE_H / 2, axis === 'x' ? at : (a + b) / 2);
    if (axis === 'z') m.rotation.y = Math.PI / 2;
    L.root.add(m);
    const n = Math.max(1, Math.round(len / 3));
    for (let i = 0; i <= n; i++) {
      const u = a + (len * i) / n;
      const post = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.03, 0.03, FENCE_H + 0.05, 8)), steel);
      post.position.set(axis === 'x' ? u : at, (FENCE_H + 0.05) / 2, axis === 'x' ? at : u);
      post.castShadow = L.castShadows;
      L.root.add(post);
    }
    along(axis, at, a, b, FENCE_H - 0.04, FENCE_H, -0.02, 0.02, steel);
    const w = 0.3; // snow blown against its foot
    caps.bank(axis === 'x' ? [a, -0.02, at] : [at, -0.02, a], axis === 'x' ? [b, -0.02, at] : [at, -0.02, b], w * 3.4, 0.13, 0.36);
    if (axis === 'x') solid(a, b, at - 0.06, at + 0.06);
    else solid(at - 0.06, at + 0.06, a, b);
  };
  fence('x', SITE.z0, 3.2, SITE.x1);
  fence('x', SITE.z0, SITE.x0, -3.2);
  fence('x', SITE.z1, SITE.x0, SITE.x1);
  fence('z', SITE.x0, SITE.z0, SITE.z1);
  fence('z', SITE.x1, SITE.z0, SITE.z1);
  // the gate: a boom from its post by the booth, x 3 .. -3, down; its rest on the far side
  const stripe = canvasTex(L, 256, 16, (c) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#b8b4aa' : '#7c1f1a';
      c.fillRect(i * 32, 0, 32, 16);
    }
  });
  const boomM = L.mat({ map: stripe, roughness: 0.6 });
  L.box([2.95, 0, -0.17], [3.3, 1.12, 0.17], darkSteel);
  L.box([-3.06, 0.92, -0.045], [3.1, 1.02, 0.045], boomM);
  L.box([-3.12, 0, -0.05], [-3.02, 0.92, 0.05], darkSteel);
  caps.ridge([-3, 1.02, 0], [2.9, 1.02, 0], 0.08, 0.04);
  solid(-3.2, 3.3, -0.17, 0.17, 0, 1.2);
  board('GRAVEHILL SAWMILL', 4.2, 0.62, 13, 1.75, -0.09, { bg: '#2c3a30', fg: '#cfc9b4', border: '#cfc9b4' });

  // ================================================================ the guard booth, x 6..2, z 1.5..4.5, ceiling 2.5
  {
    const H = 2.5;
    const east: Hole = [2.1, 3.9, 0.95, 2.05];
    const south: Hole = [3, 5, 0.95, 2.05];
    wall('x', 1.5, 2 - T / 2, 6 + T / 2, H, planks, [south]);
    wall('x', 4.5, 2 - T / 2, 6 + T / 2, H, planks, [[4.5, 5.4, 0, 2.1]]);
    wall('z', 2, 1.5 + T / 2, 4.5 - T / 2, H, planks, [east]);
    wall('z', 6, 1.5 + T / 2, 4.5 - T / 2, H, planks);
    windowIn('x', 1.5, south, -1);
    windowIn('z', 2, east, -1);
    door('booth', { ko: '경비실 문', en: 'Guard booth door' }, 'x', 4.5, 4.5, 5.4, 1);
    L.plane(2, 1.5, 6, 4.5, 0.012, L.mat({ color: 0x4d4a42, roughness: 0.85 }));
    L.surface(2, 6, 1.5, 4.5, 'tile');
    flatRoof(2, 6, 1.5, 4.5, H, 0.28);
    board('SECURITY', 1.3, 0.26, 4, 2.28, 1.5 - T / 2 - 0.012, { bg: '#1c2430', fg: '#d6d2c4' });
    // the camera on its corner
    L.box([6.07, 2.28, 4.52], [6.3, 2.33, 4.57], darkSteel);
    L.box([6.2, 2.1, 4.6], [6.32, 2.22, 4.86], L.mat({ color: 0xa9aaa4, roughness: 0.5 }));
    // inside (step ③): art/blender/props/sawmill_booth.py, in the site's own coordinates; the station's chair and phone
    place('sawmill_booth.glb', 0, 0, 0, 0);
    // turned to the door: Dennis Holt's (millScene.ts)
    place('chair_office.glb', DENNIS.chair.x, 0.012, DENNIS.chair.z, Math.atan2(DENNIS.dir.x, DENNIS.dir.z));
    place('desk_phone.glb', 5.72, 0.725, 4.17, Math.PI / 2);
    solid(2.07, 3.05, 1.75, 4.43, 0, 1.6); // the desk
    solid(3.2, 4.55, 2.2, 3.72, 0, 1.75); // the chair, and Dennis on it or before it: wide enough that his face stays about a metre off (user, 2026-12-27)
    solid(5.27, 5.93, 1.57, 1.8, 0, 0.65); // the heater
    solid(5.48, 5.93, 3.84, 4.43, 0, 0.9); // the phone's table
    anchors.roster = L.proxy([5.88, 1.55, 2.85], [0.1, 0.9, 1.5]);
    anchors.gatelog = L.proxy([2.75, 0.8, 2.5], [0.36, 0.1, 0.48]);
    anchors.dennis = L.proxy([3.68, 0.88, 2.93], [0.62, 1.72, 0.62]);
    anchors.keys = L.proxy([3.08, 1.59, 4.37], [0.66, 0.56, 0.1]);
    // the desk lamp over the log, and the ceiling's tube (warm: the design's 책상 스탠드 + 천장등)
    L.box([3.44, 2.41, 2.95], [4.56, 2.43, 3.05], L.track(new THREE.MeshBasicMaterial({ color: 0xffe3b4 })), { shadow: false }).userData.noRay = true;
    const tube = new THREE.PointLight(0xffc680, 9, 5, 1.5);
    tube.position.set(4, 2.25, 3);
    const lamp = new THREE.SpotLight(0xffb060, 1.6, 2.2, 0.95, 0.6, 1.4);
    lamp.position.set(2.475, 1.1, 2.333);
    lamp.target.position.set(2.6, 0.7, 2.4);
    L.root.add(tube, lamp, lamp.target);
  }

  // ================================================================ the break building, x 15..5, z 14..20, ceiling 2.7
  {
    const H = 2.7;
    const w1: Hole = [11, 13, 0.95, 2.05];
    const w2: Hole = [6, 7, 0.95, 2.05];
    wall('x', 14, 5 - T / 2, 15 + T / 2, H, block, [w1, w2, [8.5, 9.5, 0, 2.1]]);
    wall('x', 20, 5 - T / 2, 15 + T / 2, H, block);
    wall('z', 5, 14 + T / 2, 20 - T / 2, H, block);
    wall('z', 15, 14 + T / 2, 20 - T / 2, H, block);
    windowIn('x', 14, w1, -1);
    windowIn('x', 14, w2, -1);
    door('break', { ko: '휴게동 문', en: 'Break room door' }, 'x', 14, 8.5, 9.5, -1);
    // the toilet, x 15..12.6, z 17..20
    wall('x', 17, 12.6 - T / 2, 15 - T / 2, H, block);
    wall('z', 12.6, 17 + T / 2, 20 - T / 2, H, block, [[17.6, 18.4, 0, 2.1]]);
    door('toilet', { ko: '화장실 문', en: 'Toilet door' }, 'z', 12.6, 17.6, 18.4, -1);
    L.plane(5, 14, 15, 20, 0.012, worldMat(L, 'floor', 1.5, 0.75));
    L.box([5 + T / 2, H - 0.01, 14 + T / 2], [15 - T / 2, H, 20 - T / 2], worldMat(L, 'ceiling', 1.35), { shadow: false });
    L.surface(5, 15, 14, 20, 'tile');
    flatRoof(5, 15, 14, 20, H, 0.35);
    // the toilet's tiles, 1.41 m up its walls, stopping at the door's lining
    const tiled = worldMat(L, 'tiles', 0.62, 0.4);
    const t = 0.008;
    const [tx0, tx1, tz0, tz1] = [12.6 + T / 2, 15 - T / 2, 17 + T / 2, 20 - T / 2];
    L.box([tx0, 0.012, tz0], [tx1, 1.41, tz0 + t], tiled, { shadow: false });
    L.box([tx0, 0.012, tz1 - t], [tx1, 1.41, tz1], tiled, { shadow: false });
    L.box([tx1 - t, 0.012, tz0 + t], [tx1, 1.41, tz1 - t], tiled, { shadow: false });
    L.box([tx0, 0.012, tz0 + t], [tx0 + t, 1.41, 17.57], tiled, { shadow: false });
    L.box([tx0, 0.012, 18.43], [tx0 + t, 1.41, tz1 - t], tiled, { shadow: false });
    // inside (step ④): art/blender/props/sawmill_break.py, in the site's own coordinates. Nathan's locker is its node
    // DOOR_NATHAN (hinge at x 9, opens to the room): millScene.ts moves it
    place('sawmill_break.glb', 0, 0, 0, 0);
    solid(5.5, 12.5, 19.5, 19.93, 0, 2.2); // the lockers
    anchors.locker = L.proxy([8.75, 1.05, 19.49], [0.48, 1.7, 0.08]);
    anchors.forms = L.proxy([8.75, 1.67, 19.8], [0.48, 0.2, 0.2]);
    anchors.card = L.proxy([8.93, 1.67, 19.69], [0.12, 0.18, 0.1]);
    solid(6.5, 11.5, 17.3, 17.7, 0, 0.46); // the bench
    solid(5.07, 5.62, 14.07, 15.32, 0, 1.35); // the coffee corner
    solid(5.13, 5.47, 15.43, 15.77, 0, 0.55); // its bin
    solid(5.07, 5.2, 16.4, 18.8, 0, 2.05); // the vests on their hooks
    solid(5.07, 5.36, 18.4, 18.8, 1.5, 2.05); // the hat on the last hook
    solid(12.9, 14.6, 14.62, 15.98, 0, 0.8); // the table
    for (const [x, z] of [[13.35, 16.22], [14.15, 16.34], [12.62, 15.25], [13.8, 14.5]]) solid(x - 0.21, x + 0.21, z - 0.23, z + 0.23, 0, 0.85);
    solid(11.1, 12.88, 14.07, 14.16, 0, 0.75); // the heater
    solid(8.03, 8.22, 14.07, 14.29, 0, 1.12); // the extinguisher
    solid(14.2, 14.93, 17.4, 17.84, 0, 0.8); // the toilet
    solid(14.43, 14.93, 18.83, 19.33, 0, 0.95); // the basin
    solid(14.13, 14.39, 19.61, 19.87, 0, 0.36); // the towels' bin
    // two cold fluorescents; the shadows are the east one's (over the lockers and the bench)
    for (const x of [7.6, 11.4]) {
      const glow = L.track(new THREE.MeshBasicMaterial({ color: 0xe9f4ff }));
      for (const z of [16.155, 16.245]) L.box([x - 0.57, 2.558, z - 0.014], [x + 0.57, 2.566, z + 0.014], glow, { shadow: false }).userData.noRay = true;
      const f = new THREE.PointLight(0xd6e6f5, 17, 9, 1.4);
      f.position.set(x, 2.45, 16.2);
      if (x < 9 && quality !== 'low') {
        f.castShadow = true;
        f.shadow.mapSize.set(512, 512);
        f.shadow.bias = -0.002;
        f.shadow.normalBias = 0.02;
        f.shadow.camera.near = 0.1;
        f.shadow.camera.far = 7.5;
        f.shadow.radius = 3;
      }
      cold.push({ f, glow });
      L.root.add(f);
    }
    board('EMPLOYEES ONLY', 1.5, 0.24, 9, 2.4, 14 - T / 2 - 0.012, { bg: '#d2cdba', fg: '#26231d' });
  }

  // ================================================================ the mill hall, x 20..-2, z 25..39, 8 m to the eaves
  {
    const H = 8;
    const RIDGE = 10.4;
    const open: Hole = [6, 12, 0, 4.6];
    wall('x', 25, -2 - T / 2, 20 + T / 2, H, iron, [open]);
    wall('x', 39, -2 - T / 2, 20 + T / 2, H, iron);
    wall('z', -2, 25 + T / 2, 39 - T / 2, H, iron);
    wall('z', 20, 25 + T / 2, 39 - T / 2, H, iron);
    for (const x of [-2, 20]) {
      const s = new THREE.Shape([new THREE.Vector2(-7.07, 0), new THREE.Vector2(7.07, 0), new THREE.Vector2(0, RIDGE - H)]);
      const g = new THREE.Mesh(L.track(new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false })), iron);
      g.rotation.y = Math.PI / 2;
      g.position.set(x - T / 2, H, 32);
      g.castShadow = L.castShadows;
      L.root.add(g);
    }
    // two slopes, an eave of 0.5 m, snow lying on them
    const run = 7.6;
    const tilt = Math.atan2(RIDGE - H, 7);
    for (const s of [-1, 1]) {
      const slope = new THREE.Group();
      slope.position.set(9, RIDGE + 0.06, 32);
      slope.rotation.x = s * tilt;
      L.root.add(slope);
      const len = run / Math.cos(tilt);
      const z = (u: number, v: number): [number, number] => (s > 0 ? [u, v] : [-v, -u]);
      const [a0, a1] = z(0, len);
      const [b0, b1] = z(0.05, len - 0.25);
      L.box([-11.5, -0.05, a0], [11.5, 0.05, a1], darkSteel, { parent: slope });
      L.box([-11.35, 0.05, b0], [11.35, 0.17, b1], snowM, { parent: slope });
    }
    // it is dark in there: a black shell inside the walls, seen only through the open half of the door
    const dark = L.track(new THREE.MeshBasicMaterial({ color: 0x040505, side: THREE.BackSide, fog: false }));
    const shell = new THREE.Mesh(L.track(new THREE.BoxGeometry(21.7, 7.9, 13.6)), dark);
    shell.position.set(9, 3.97, 32.05);
    L.root.add(shell);
    // the sliding door on its rail, half across; two planks bar the rest
    L.box([5.2, 4.62, 24.76], [16.2, 4.74, 24.93], darkSteel);
    L.box([9, 0.05, 24.8], [12.3, 4.64, 24.88], iron);
    for (const x of [9.05, 10.6, 12.2]) L.box([x - 0.05, 0.05, 24.76], [x + 0.05, 4.62, 24.8], darkSteel);
    const bar = L.mat({ color: 0x8b7a5e, roughness: 0.95 });
    for (const [y, t] of [[0.55, 0.03], [1.1, -0.04]]) {
      const p = L.box([5.75, y, 24.82], [9.15, y + 0.18, 24.86], bar);
      p.rotation.z = t;
    }
    solid(5.7, 12.4, 24.75, 25.07, 0, 4.6);
    board('GRAVEHILL SAWMILL', 7, 0.95, 9, 6.2, 25 - T / 2 - 0.03, { bg: '#2c3a30', fg: '#cfc9b4' });
    board('NO SMOKING', 1.6, 0.42, 3.9, 2.2, 25 - T / 2 - 0.02, { bg: '#c9c3ae', fg: '#7c1f1a', border: '#7c1f1a' });
    caps.bank([-2, -0.02, 24.8], [5.4, -0.02, 24.8], 1.3, 0.2, 0.36);
    caps.bank([12.8, -0.02, 24.8], [20, -0.02, 24.8], 1.3, 0.2, 0.36);
  }

  // ================================================================ the log yard: seven piles (x0, x1, z0, z1)
  {
    const bark = L.track(textures.load(barkUrl));
    bark.colorSpace = THREE.SRGBColorSpace;
    bark.wrapS = bark.wrapT = THREE.RepeatWrapping;
    bark.repeat.set(1, 3);
    bark.anisotropy = texAniso();
    const barkM = L.mat({ map: bark, roughness: 1 });
    const cut = L.mat({ color: 0x9c7d55, roughness: 0.95 });
    for (const [x1, x0, z0, z1] of [[-5, -10, 6, 9], [-12, -18, 6, 9], [-5, -10, 12, 15], [-12, -21, 12, 15], [-5, -11, 18, 21], [-13, -21, 18, 21], [-5, -15, 24, 27]]) {
      const bays = Math.max(1, Math.round((x1 - x0) / 5));
      for (let k = 0; k < bays; k++) {
        const len = (x1 - x0) / bays - 0.12;
        const cx = x0 + ((k + 0.5) * (x1 - x0)) / bays;
        const R = 0.25;
        for (let row = 0; row < 4; row++)
          for (let i = 0; i < 6 - row; i++) {
            const rad = R * (0.88 + r() * 0.14);
            const l = len * (0.94 + r() * 0.06);
            const at = new THREE.Vector3(cx + (r() - 0.5) * 0.16, R + row * R * 1.72, z0 + R + (i + row / 2) * 2 * R);
            const log = new THREE.Mesh(L.track(new THREE.CylinderGeometry(rad, rad * (0.92 + r() * 0.08), l, 10, 1, true)), barkM);
            log.rotation.set(0, r() * 6, Math.PI / 2, 'ZYX'); // turned about its own length first, then laid down along x
            log.position.copy(at);
            log.castShadow = L.castShadows;
            log.receiveShadow = true;
            L.root.add(log);
            for (const s of [-1, 1]) {
              const end = new THREE.Mesh(L.track(new THREE.CircleGeometry(rad, 10)), cut);
              end.rotation.y = (s * Math.PI) / 2;
              end.position.set(at.x + (s * l) / 2, at.y, at.z);
              L.root.add(end);
            }
            if (row === 3 || i === 0 || i === 5 - row) caps.ridge([at.x - l / 2, at.y + rad * 0.8, at.z], [at.x + l / 2, at.y + rad * 0.8, at.z], rad * 1.3, 0.09);
          }
      }
      solid(x0, x1, z0, z1, 0, 2);
      caps.bank([x0, -0.02, z0 - 0.05], [x1, -0.02, z0 - 0.05], 0.95, 0.13, 0.34);
    }
  }
  // the ploughed snow by the gate, the sawdust heap behind the mill's west end
  caps.lump([-1.5, -0.02, 1.6], 1.05, 0.65, 0.75, 5, 14);
  solid(-2.4, -0.6, 1.1, 2.1, 0, 0.8);
  const dust = new SnowCaps(5);
  dust.lump([22.4, -0.02, 34], 1.15, 4, 1.35, 6, 18);
  dust.mesh(L, L.mat({ color: 0x8a7250, roughness: 1, side: THREE.DoubleSide }));
  solid(21.5, 23.3, 30.4, 37.6);
  // two floodlights on poles, off
  for (const z of [12, 24]) {
    const pole = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.06, 0.09, 7, 10)), steel);
    pole.position.set(1, 3.5, z);
    pole.castShadow = L.castShadows;
    L.root.add(pole);
    L.box([0.55, 6.85, z - 0.16], [1.45, 7.15, z - 0.02], darkSteel);
    solid(0.9, 1.1, z - 0.1, z + 0.1);
  }
  // step ⑤: art/blender/props/sawmill_yard.py, in the site's own coordinates: the forklift, what is on the mill hall's
  // wall and dark behind its door (the saw line, z 36), the sawdust cyclone over its heap
  place('sawmill_yard.glb', 0, 0, 0, 0);
  // what stands in the hall's dark is not greyed by the air outside
  models[models.length - 1] = models[models.length - 1].then(() =>
    L.root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!m?.name || !/^yard_dark/.test(m.name)) return;
      m.fog = false;
      m.color.multiplyScalar(0.5);
      m.needsUpdate = true;
    }),
  );
  solid(-2.9, -1.7, 8.38, 12.03, 0, 2.1); // the forklift with its forks
  // the pool car he came in, nose to the road
  const car = buildSedan(L, { paint: 0x1d2126, plate: 'GPD 27', snowy: false });
  car.g.position.set(13, 0, 4.4);
  L.root.add(car.g);
  solid(12.1, 13.9, 1.98, 6.82, 0, 1.4);
  anchors.poolcar = L.proxy([12.02, 0.75, 4.6], [0.2, 1.3, 1.5]);
  // the same door before he is done here: the glove box, reached in through it (2026-12-26)
  anchors.poolglove = L.proxy([12.02, 0.75, 4.6], [0.22, 1.3, 1.5]);

  // ================================================================ past the fence: firs, going into the fog
  // art/blender/props/fir_trees.py: three firs, and a lighter make of each for those far off. One material and one draw
  // call per make, however many stand there. None reaches over the fence or the road: Aaron cannot get into their boughs
  {
    const spots: { x: number; z: number; s: number; far: boolean }[] = [];
    for (let tries = 0; spots.length < 130 && tries < 4000; tries++) {
      const x = (r() - 0.5) * 108;
      const z = -34 + r() * 102;
      const s = 0.72 + r() * 0.68;
      const reach = FIR_REACH * s;
      const dx = Math.max(SITE.x0 - x, 0, x - SITE.x1);
      const dz = Math.max(SITE.z0 - z, 0, z - SITE.z1);
      if (Math.hypot(dx, dz) < reach + 0.6) continue;
      if (z > -9.6 - reach && z < -0.9 + reach) continue;
      if (spots.some((o) => Math.hypot(o.x - x, o.z - z) < (o.s + s) * FIR_REACH * 0.62)) continue;
      spots.push({ x, z, s, far: Math.hypot(dx, dz) > 21 });
    }
    const map = L.track(textures.load(firUrl));
    map.flipY = false; // the model's own way up
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = texAniso();
    const fir = L.mat({ map, roughness: 1, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true });
    fir.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          // smaller sizes of the picture thin the needles out: made up for, so a far tree keeps its body.
          // From below there is no snow to see: only the needles' green in the shade
          `#include <map_fragment>
vec2 px = vMapUv * 1024.0;
diffuseColor.a *= 1.0 + 0.13 * max(0.0, 0.5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px)))));
if (vMapUv.y < 0.75 && !gl_FrontFacing) diffuseColor.rgb = min(diffuseColor.rgb, vec3(0.060, 0.095, 0.062)) * 0.85;`,
        )
        // lit as one crown (the model's own normals), not sheet by sheet
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    };
    models.push(
      loadModel('fir_trees.glb').then((g) => {
        const at = new THREE.Object3D();
        const tint = new THREE.Color();
        // (2026-12-26, less lag) in four quarters round the site, so that the woods behind him are not drawn
        const quarter = (o: { x: number; z: number }) => (o.x > (SITE.x0 + SITE.x1) / 2 ? 1 : 0) + (o.z > (SITE.z0 + SITE.z1) / 2 ? 2 : 0);
        for (let n = 0; n < 24; n++) {
          const k = n % 6;
          const far = k > 2;
          const here = spots.filter((o, i) => o.far === far && i % 3 === k % 3 && quarter(o) === Math.floor(n / 6));
          if (!here.length) continue;
          const src = g.scene.getObjectByName(far ? `FIR_FAR_${k - 3}` : `FIR_${k}`) as THREE.Mesh;
          const geo = L.track(src.geometry.clone());
          const m = new THREE.InstancedMesh(geo, fir, here.length);
          here.forEach((o, i) => {
            at.position.set(o.x, -0.04, o.z);
            at.rotation.y = (o.x * 7.3 + o.z * 3.1) % (Math.PI * 2);
            at.scale.set(o.s, o.s * (0.92 + ((i * 37) % 17) / 100), o.s);
            at.updateMatrix();
            m.setMatrixAt(i, at.matrix);
            m.setColorAt(i, tint.setScalar(0.82 + ((i * 53) % 29) / 80));
          });
          m.userData.noRay = true;
          m.computeBoundingSphere();
          L.root.add(m);
        }
      }),
    );
  }
  caps.meshes(L, snowM, 25);

  // a morning under this play's weather: the sky does most of it, the sun (low in the south-east) or the cloud it is
  // behind throws the one shadow outside. Nothing out here moves but the doors: its shadow is drawn once and kept
  const sky = new THREE.HemisphereLight(0xb9c4cc, 0x7c7d78, 1.7);
  const sun = new THREE.DirectionalLight(0xe2dccd, 1.1);
  sun.position.set(-36, 27, -2);
  sun.target.position.set(0, 0, 20);
  sun.castShadow = quality !== 'low';
  sun.shadow.mapSize.setScalar(quality === 'high' ? 4096 : 2048);
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -34;
  cam.right = cam.top = 34;
  cam.near = 5;
  cam.far = 95;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  L.root.add(sky, sun, sun.target);
  const flakes = snow(L, 1300, 18, 8);
  const drops = sleet(L);
  L.root.add(flakes.points, drops.lines);
  // the booth, the break building, the mill hall
  const ROOMS = [[2, 0, 1.5, 6, 2.5, 4.5], [5, 0, 14, 15, 2.7, 20], [-2, 0, 25, 20, 8, 39]] as const;
  for (const o of [flakes.points, drops.lines]) keepOut(o, ROOMS);
  const indoors = (e: THREE.Vector3) => ROOMS.some(([x0, , z0, x1, , z1]) => e.x > x0 && e.x < x1 && e.z > z0 && e.z < z1);
  const WEATHER: Record<Weather, { sky: number; skyCol: number; sun: number; sunCol: number; air: number; fog: number }> = {
    snow: { sky: 3.1, skyCol: 0xc2ccd4, sun: 0.9, sunCol: 0xe4e8ea, air: 0xb4bcc0, fog: 0.024 },
    sleet: { sky: 2.2, skyCol: 0xa8b5bf, sun: 0.45, sunCol: 0xc6d0d8, air: 0x8d969c, fog: 0.032 },
    overcast: { sky: 2.5, skyCol: 0xb8c6d4, sun: 3.4, sunCol: 0xffdcae, air: 0xbcc2c4, fog: 0.014 },
  };
  let weather: Weather = 'snow';
  let day = 1;
  let dayTo = 1;
  const setWeather = (w: Weather) => {
    weather = w;
    const k = WEATHER[w];
    sky.intensity = k.sky * day;
    sky.color.set(k.skyCol);
    sun.intensity = k.sun;
    sun.color.set(k.sunCol);
    zone.bg = zone.fog = k.air;
    zone.fogDensity = k.fog;
  };

  gatherPictures(L.root, (d) => L.track(d), LONG_SIGNS);
  mergeLevel(L.root, [car.g, ...doors.flatMap((d) => d.leaves.map((l) => l.g)), ...Object.values(anchors)], (g) => L.track(g), true, true);
  // the doors, as the station's: a lever is one mesh, and all the leaves are drawn together
  for (const d of doors) {
    for (const lv of d.levers) mergeScenery(lv, (g) => L.track(g));
    for (const l of d.leaves) mergeLevel(l.g, d.levers, (g) => L.track(g), true, true);
  }
  const hung = new HungParts(L.root, doors.flatMap((d) => d.leaves.map((l) => l.g)), (g) => L.track(g));
  const scene03 = buildMillScene(L, models);
  // the locker is two files: its door in the break building's, the padlock and the forms in its own
  const ready = Promise.all(models).then(() => {
    scene03.locker.bind(L.root);
    scene03.locker.door?.attach(L.root.getObjectByName('ANIM_LOCK')!);
    // (2026-12-27, less lag) the two big models came in after the merging: their plain colours, one mesh each. Not
    // Nathan's locker, which is a node of its own beside them
    for (const n of ['SAWMILL_BREAK', 'SAWMILL_YARD']) {
      const o = L.root.getObjectByName(n);
      if (o) mergeLevel(o, scene03.locker.door ? [scene03.locker.door] : [], (g) => L.track(g), true, true, false);
    }
  });
  let lampsAt = 1;
  let still: StillShadows | null = null;
  // (2026-12-28, less lag) what no door or window shows is not drawn: the break room from the yard, the yard from the
  // break room. The hall stands open and is all one with the yard
  const shutDoor = (id: string) => {
    const d = doors.find((k) => k.id === id)!;
    return () => !d.open && d.t === 0;
  };
  const LOOK: Record<string, Gap[]> = {
    booth: [
      { axis: 'x', at: 2, from: 2.1, to: 3.9 },
      { axis: 'z', at: 1.5, from: 3, to: 5 },
      { axis: 'z', at: 4.5, from: 4.5, to: 5.4, shut: shutDoor('booth') },
    ],
    break: [
      { axis: 'z', at: 14, from: 11, to: 13 },
      { axis: 'z', at: 14, from: 6, to: 7 },
      { axis: 'z', at: 14, from: 8.5, to: 9.5, shut: shutDoor('break') },
    ],
    yard: [],
  };
  const inBooth = (b: THREE.Box3) => b.min.x > 1.8 && b.max.x < 6.2 && b.min.z > 1.3 && b.max.z < 4.7;
  const inBreak = (b: THREE.Box3) => b.min.x > 4.8 && b.max.x < 15.2 && b.min.z > 13.8 && b.max.z < 20.2;
  const MILL_ROOMS: Rooms = {
    // walls, windows and doors are in the wall's own thickness: seen from both sides
    of: (b) => {
      if (inBooth(b)) return b.min.x > 2 && b.max.x < 6 && b.min.z > 1.5 && b.max.z < 4.5 && b.max.y < 2.6 ? ['booth'] : [];
      if (inBreak(b)) return b.min.x > 5 && b.max.x < 15 && b.min.z > 14 && b.max.z < 20 && b.max.y < 2.75 ? ['break'] : [];
      return ['yard'];
    },
    eye: (e) => (e.x > 2 && e.x < 6 && e.z > 1.5 && e.z < 4.5 ? 'booth' : e.x > 5 && e.x < 15 && e.z > 14 && e.z < 20 ? 'break' : 'yard'),
    ways: (from, to) => (from === 'yard' ? LOOK[to].map((g) => [g]) : to === 'yard' ? LOOK[from].map((g) => [g]) : LOOK[from].flatMap((g) => LOOK[to].map((h) => [g, h]))),
  };
  let seen: Doorways | null = null;
  void ready.then(() => {
    seen = new Doorways(L.root, MILL_ROOMS, new Set<THREE.Object3D>([...hung.drawn, ...doors.flatMap((d) => d.leaves.map((l) => l.g)), ...Object.values(anchors), scene03.noah.group]), [scene03.dennis.group]);
  });
  const zone: Zone = {
    id: 'sawmill',
    L,
    floorAt: null,
    anchors,
    people: { dennis: scene03.dennis.group },
    sky: (eye) => (indoors(eye) ? null : weather),
    bg: 0x949da1,
    fog: 0x949da1,
    fogDensity: 0.022,
    update(dt, t, eye) {
      const swinging = doors.some((d) => d.t !== (d.open ? 1 : 0)) || scene03.locker.moving;
      scene03.locker.update(dt);
      scene03.dennis.update(dt);
      scene03.noah.update(dt, eye);
      if (lampsAt !== scene03.lamps) {
        const go = scene03.lamps - lampsAt;
        lampsAt = Math.abs(go) < 0.01 ? scene03.lamps : lampsAt + go * Math.min(1, dt * 2.5);
        const k = lampsAt === scene03.lamps ? lampsAt : lampsAt * (Math.sin(t * 47) * Math.sin(t * 31) > 0.35 ? 0.55 : 1);
        for (const c of cold) {
          c.f.intensity = 17 * k;
          c.glow.color.setHex(0xe9f4ff).multiplyScalar(0.15 + 0.85 * k);
        }
      }
      swingDoors(doors, dt);
      hung.update();
      seen?.all();
      (still ??= new StillShadows(L.root)).update(dt, swinging);
      if (!still.due) seen?.update(eye);
      // a hemisphere light goes through roofs: under one, his eye gets used to the room's own lamps
      dayTo = indoors(eye) ? 0.5 : 1;
      day += (dayTo - day) * Math.min(1, dt * 3);
      sky.intensity = WEATHER[weather].sky * day;
      flakes.points.visible = weather === 'snow';
      if (flakes.points.visible) flakes.update(dt, eye);
      drops.lines.visible = weather === 'sleet';
      if (drops.lines.visible) drops.update(dt, eye);
      for (const d of doors) {
        if (d.press <= 0) continue;
        d.press = Math.max(0, d.press - dt / 0.45);
        for (const lv of d.levers) lv.rotation.z = 0.56 * Math.sin(Math.PI * (1 - d.press));
      }
    },
  };
  setWeather('snow');
  return { zone, doors, scene: scene03, ready, setWeather };
}
