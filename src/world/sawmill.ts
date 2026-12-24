import * as THREE from 'three';
import asphaltUrl from '../assets/sawmill/asphalt.webp';
import ceilingUrl from '../assets/sawmill/ceiling.webp';
import floorUrl from '../assets/sawmill/floor.webp';
import barkUrl from '../assets/sawmill/bark.webp';
import blockUrl from '../assets/sawmill/block.webp';
import ironUrl from '../assets/sawmill/iron.webp';
import planksUrl from '../assets/sawmill/planks.webp';
import snowUrl from '../assets/sawmill/snow.webp';
import tilesUrl from '../assets/sawmill/tiles.webp';
import trampledUrl from '../assets/sawmill/trampled.webp';
import { loadAssets } from '../game/assets';
import { LevelBuilder } from '../game/level';
import { mergeLevel } from '../game/mergeLevel';
import { textures } from '../game/textures';
import type { Quality } from '../systems/settings';
import { buildSedan } from './cars';
import { canvasTex, rng, sign, texAniso } from './kit';
import { SnowCaps } from './snowCap';
import { swingDoors } from './tenement/build';
import type { StationDoor, Zone } from './world';

/**
 * GRAVEHILL SAWMILL (CHAPTER 02 ACT 03; design: 구조도 설계안, 제분소). Steps ② to ④: the ground, the fence, the
 * buildings' shells, what the body cannot walk through, the guard booth's and the break building's insides. The yard's
 * and the mill's details are step ⑤, light and weather ⑥.
 *
 * Its own coordinates: the origin is the middle of the gate's boom, +z north (into the yard), -x east, y up, metres.
 * The site is x 24..-24, z 0..40; the road runs south of it, z -9..-1.5.
 */

const SITE = { x0: -24, x1: 24, z0: 0, z1: 40 };
const FENCE_H = 2.4;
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
  const place = (file: string, x: number, y: number, z: number, ry: number) => {
    const id = file.replace('.glb', '');
    void loadAssets([{ id, file, placeholder: false, position: [x, y, z], rotationY: ry }], { L, anchors: {}, focus: {} });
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
    place('chair_office.glb', 3.46, 0.012, 2.72, -Math.PI / 2 - 0.35);
    place('desk_phone.glb', 5.72, 0.725, 4.17, Math.PI / 2);
    solid(2.07, 3.05, 1.75, 4.43, 0, 1.6); // the desk
    solid(3.24, 3.7, 2.5, 2.94, 0, 1.05); // the chair
    solid(5.27, 5.93, 1.57, 1.8, 0, 0.65); // the heater
    solid(5.48, 5.93, 3.84, 4.43, 0, 0.9); // the phone's table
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
    // DOOR_NATHAN (hinge at x 9, opens to the room); how it opens, and Noah's place before the lockers (x 7.6, z 18.4),
    // belong to ACT 03
    place('sawmill_break.glb', 0, 0, 0, 0);
    solid(5.5, 12.5, 19.5, 19.93, 0, 2.2); // the lockers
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
  // the pool car they came in, nose to the road
  const car = buildSedan(L, { paint: 0x1d2126, plate: 'GPD 12', snowy: false });
  car.g.position.set(13, 0, 4.4);
  L.root.add(car.g);
  solid(12.1, 13.9, 1.98, 6.82, 0, 1.4);

  // ================================================================ past the fence: firs, going into the fog
  {
    const needles = L.mat({ color: 0x1d2a22, roughness: 1, flatShading: true });
    const trunk = L.mat({ color: 0x2b231b, roughness: 1 });
    for (let n = 0, tries = 0; n < 130 && tries < 2000; tries++) {
      const x = (r() - 0.5) * 108;
      const z = -32 + r() * 100;
      const inside = x > SITE.x0 - 2.5 && x < SITE.x1 + 2.5 && z > SITE.z0 - 13 && z < SITE.z1 + 2.5;
      if (inside || (z > -12 && z < 1)) continue;
      n++;
      const h = 7 + r() * 7;
      const w = h * (0.17 + r() * 0.05);
      const t = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.1, 0.17, h * 0.3, 6)), trunk);
      t.position.set(x, h * 0.15, z);
      L.root.add(t);
      for (let k = 0; k < 4; k++) {
        const c = new THREE.Mesh(L.track(new THREE.ConeGeometry(w * (1 - k * 0.21), h * 0.36, 8)), needles);
        c.position.set(x, h * (0.34 + k * 0.17), z);
        c.rotation.y = r() * 3;
        L.root.add(c);
      }
    }
  }
  caps.mesh(L, snowM);

  // a grey morning (step ⑥ gives it its sun, shadows and weather)
  L.root.add(new THREE.HemisphereLight(0xb9c4cc, 0x7c7d78, 2.1));
  const sun = new THREE.DirectionalLight(0xe2dccd, 1.1);
  sun.position.set(-30, 22, -18);
  L.root.add(sun);

  mergeLevel(L.root, [car.g, ...doors.flatMap((d) => d.leaves.map((l) => l.g)), ...Object.values(anchors)], (g) => L.track(g), true);
  const zone: Zone = {
    id: 'sawmill',
    L,
    floorAt: null,
    anchors,
    people: {},
    bg: 0x949da1,
    fog: 0x949da1,
    fogDensity: 0.022,
    update(dt) {
      swingDoors(doors, dt);
      for (const d of doors) {
        if (d.press <= 0) continue;
        d.press = Math.max(0, d.press - dt / 0.45);
        for (const lv of d.levers) lv.rotation.z = 0.56 * Math.sin(Math.PI * (1 - d.press));
      }
    },
  };
  return { zone, doors };
}
