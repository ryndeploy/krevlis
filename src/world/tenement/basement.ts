import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { LevelBuilder } from '../../game/level';
import { textures } from '../../game/textures';
import type { Collider } from '../../game/types';
import { canvasTex, rng, texAniso } from '../kit';
import benchUrl from '../../assets/tenement/bench_top.webp';
import elecFloorUrl from '../../assets/tenement/elec_floor.webp';
import elecWallUrl from '../../assets/tenement/elec_wall.webp';
import shopFloorUrl from '../../assets/tenement/shop_floor.webp';
import shopWallUrl from '../../assets/tenement/shop_wall.webp';
import { LEVELS, PLAN, type Axis, type FloorId } from './plan';

/**
 * B1's two rooms one can walk into (CHAPTER 02 ACT 04): the caretaker's workshop (plan C2) and the electrical room
 * (plan D1), and CAM 03 in the west corridor. Built only for an ACT that asks (TenementZoneOpts.basement); in every
 * other one their doors are shut with nothing behind, as before. The two rooms have surfaces of their own (drawn with
 * OpenAI's image model, 2026-12-27), laid in metres.
 *
 * In the workshop: the bench the caretaker sits at, his tools, the board every key of the building hangs on (its hooks
 * named, the room never locked), a desk with the cameras' recorder. In the electrical room: the cabinet with a breaker for each
 * storey, the meters, the riser.
 */

type V3 = [number, number, number];
type Facing = 'x+' | 'x-' | 'z+' | 'z-';

/** What build.ts lends: its own small builders. */
export interface BasementKit {
  L: LevelBuilder;
  g: THREE.Group;
  anchors: Record<string, THREE.Object3D>;
  box(f: FloorId, min: V3, max: V3, mat: THREE.Material, o?: { collide?: boolean; tile?: number; shadow?: boolean; parent?: THREE.Object3D }): THREE.Mesh;
  flat(f: FloorId, x0: number, z0: number, x1: number, z1: number, y: number, mat: THREE.Material, tile: number, down?: boolean): THREE.Mesh;
  picture(parent: THREE.Object3D, w: number, h: number, mat: THREE.Material, pos: V3, facing: Facing): THREE.Mesh;
  fixture(f: FloorId, x: number, z: number, along: Axis, h: number, state: 'on' | 'dead' | 'flicker', light: boolean, power?: number, range?: number): void;
  band(f: FloorId, minX: number, maxX: number, minZ: number, maxZ: number): Collider;
}

/** What moves down there, for the ACT. */
export interface Basement {
  /** The breaker cabinet's doors: 0 shut .. 1 open. */
  cabinet(k: number): void;
  /** The key marked ELECTRICAL on its hook, or gone from it. */
  key: THREE.Object3D;
}

/** The caretaker's three places (x, z, yaw; the world's people face -z at yaw 0). */
export const WALT_AT = {
  bench: { x: -19.3, z: 14.75, yaw: Math.PI, pose: 'sit' },
  cabinet: { x: -2.9, z: 26.3, yaw: 0.85, pose: 'stand' },
  corridor: { x: 0.62, z: 21.75, yaw: 0.45, pose: 'stand' },
} as const;

const F: FloorId = 'B1';
const Y = LEVELS.B1;
const H = 2.75;

export function buildBasement(K: BasementKit): Basement {
  const { L, g, anchors, box, flat, picture } = K;
  const before = new Set(g.children);
  const surface = (url: string, o: THREE.MeshStandardMaterialParameters = {}) => {
    const t = L.track(textures.load(url));
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = texAniso();
    return L.mat({ map: t, roughness: 0.9, ...o });
  };
  const steel = L.mat({ color: 0x6d7274, roughness: 0.42, metalness: 0.6 });
  const dark = L.mat({ color: 0x25282a, roughness: 0.55, metalness: 0.45 });
  const black = L.mat({ color: 0x131415, roughness: 0.6 });
  const brass = L.mat({ color: 0xa8843c, roughness: 0.35, metalness: 0.75 });
  const cabinetGrey = L.mat({ color: 0x7c8480, roughness: 0.55, metalness: 0.25 });
  const wood = surface(benchUrl, { roughness: 0.78 });
  const plainWood = L.mat({ color: 0x6b4f33, roughness: 0.8 });
  const red = L.mat({ color: 0x8c241b, roughness: 0.5, metalness: 0.15 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, at: V3, turn: V3 = [0, 0, 0], parent: THREE.Object3D = g): THREE.Mesh => {
    const m = new THREE.Mesh(L.track(geo), mat);
    m.position.set(...at);
    m.rotation.set(...turn);
    m.castShadow = L.castShadows;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const rod = (r: number, len: number, mat: THREE.Material, at: V3, axis: 'x' | 'y' | 'z' = 'y', parent: THREE.Object3D = g, r1 = r) =>
    add(new THREE.CylinderGeometry(r, r1, len, 16), mat, at, axis === 'x' ? [0, 0, Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0], parent);
  const soft = (w: number, h: number, d: number, r: number, mat: THREE.Material, at: V3, turn: V3 = [0, 0, 0], parent: THREE.Object3D = g) => add(new RoundedBoxGeometry(w, h, d, 2, r), mat, at, turn, parent);
  const label = (w: number, h: number, draw: (c: CanvasRenderingContext2D, W: number, H: number) => void, px = 512) => {
    const W = px;
    const Hh = Math.round((px * h) / w);
    return L.mat({ map: canvasTex(L, W, Hh, (c) => draw(c, W, Hh)), roughness: 0.75 });
  };

  /** Four walls, floor and ceiling of a plan room: lining 1.2 cm inside the building's own walls, the door left out. */
  const shell = (id: string, wall: THREE.Material, floor: THREE.Material, wallTile: number, floorTile: number) => {
    const r = PLAN[F].rooms.find((q) => q.id === id)!;
    const d = PLAN[F].doors.find((q) => q.id === `d${id}`)!;
    const T = 0.012;
    flat(F, r.x0, r.z0, r.x1, r.z1, Y, floor, floorTile);
    flat(F, r.x0, r.z0, r.x1, r.z1, Y + H, ceil, 2.4, true);
    const o = { tile: wallTile };
    box(F, [r.x0, Y, r.z0], [r.x0 + T, Y + H, r.z1], wall, o);
    box(F, [r.x1 - T, Y, r.z0], [r.x1, Y + H, r.z1], wall, o);
    const doorSouth = Math.abs(d.at - r.z0) < 0.3;
    for (const [z0, z1, holed] of [[r.z0, r.z0 + T, doorSouth], [r.z1 - T, r.z1, !doorSouth]] as const) {
      if (!holed) {
        box(F, [r.x0, Y, z0], [r.x1, Y + H, z1], wall, o);
        continue;
      }
      box(F, [r.x0, Y, z0], [d.a, Y + H, z1], wall, o);
      box(F, [d.b, Y, z0], [r.x1, Y + H, z1], wall, o);
      box(F, [d.a, Y + 2.1, z0], [d.b, Y + H, z1], wall, o);
      // the casing on the room's side
      const [za, zb] = doorSouth ? [z1, z1 + 0.018] : [z0 - 0.018, z0];
      box(F, [d.a - 0.06, Y, za], [d.a, Y + 2.16, zb], dark);
      box(F, [d.b, Y, za], [d.b + 0.06, Y + 2.16, zb], dark);
      box(F, [d.a, Y + 2.1, za], [d.b, Y + 2.16, zb], dark);
    }
    L.colliders.push(K.band(F, r.x0 - 0.2, r.x0 + T, r.z0, r.z1), K.band(F, r.x1 - T, r.x1 + 0.2, r.z0, r.z1), doorSouth ? K.band(F, r.x0, r.x1, r.z1 - T, r.z1 + 0.2) : K.band(F, r.x0, r.x1, r.z0 - 0.2, r.z0 + T));
    return r;
  };
  const ceil = surface(elecWallUrl, { color: 0x6c6a64, roughness: 1 });

  // ================================================================ the workshop
  {
    const r = shell('C2', surface(shopWallUrl, { color: 0xb9b29c }), surface(shopFloorUrl), 1.8, 2.2);
    K.fixture(F, -19.3, 16.3, 'x', H, 'on', true, 6.5, 8.5);
    K.fixture(F, -19.3, 13.6, 'x', H, 'dead', false);

    // ---- the bench, 2.5 m, the caretaker on its far side facing the door
    const [bx0, bx1, bz0, bz1] = [-20.55, -18.05, 15.05, 15.8];
    box(F, [bx0, Y + 0.735, bz0], [bx1, Y + 0.8, bz1], wood, { tile: 0.9, shadow: true });
    for (const x of [bx0 + 0.06, bx1 - 0.14]) for (const z of [bz0 + 0.05, bz1 - 0.13]) box(F, [x, Y, z], [x + 0.08, Y + 0.735, z + 0.08], plainWood, { shadow: true });
    box(F, [bx0 + 0.1, Y + 0.6, bz1 - 0.09], [bx1 - 0.1, Y + 0.735, bz1 - 0.05], plainWood);
    box(F, [bx0 + 0.08, Y + 0.16, bz0 + 0.12], [bx1 - 0.08, Y + 0.19, bz1 - 0.08], plainWood, { shadow: true });
    L.colliders.push(K.band(F, bx0, bx1, bz0 - 0.02, bz1));
    // under it: a toolbox, a bucket, rolled hose
    soft(0.52, 0.24, 0.24, 0.02, red, [-18.62, Y + 0.31, 15.42]);
    rod(0.012, 0.3, steel, [-18.62, Y + 0.46, 15.42], 'x');
    add(new THREE.CylinderGeometry(0.15, 0.115, 0.26, 20, 1, true), L.mat({ color: 0x59615f, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }), [-20.1, Y + 0.32, 15.42]);
    for (const k of [0, 1, 2]) add(new THREE.TorusGeometry(0.16 - k * 0.012, 0.016, 8, 28), black, [-19.45, Y + 0.21 + k * 0.03, 15.42], [Math.PI / 2, 0, 0]);
    // the vise at its end
    soft(0.16, 0.09, 0.2, 0.012, dark, [-18.32, Y + 0.845, 15.58]);
    soft(0.17, 0.09, 0.05, 0.01, steel, [-18.32, Y + 0.915, 15.62]);
    soft(0.17, 0.09, 0.05, 0.01, steel, [-18.32, Y + 0.915, 15.7]);
    rod(0.014, 0.16, steel, [-18.32, Y + 0.87, 15.76], 'z');
    rod(0.007, 0.2, steel, [-18.32, Y + 0.87, 15.84], 'x');
    // the brass valve he is at, between his hands
    rod(0.026, 0.085, brass, [-19.3, Y + 0.832, 15.205], 'x');
    rod(0.032, 0.02, brass, [-19.3, Y + 0.832, 15.205], 'x');
    rod(0.017, 0.05, brass, [-19.3, Y + 0.862, 15.205]);
    add(new THREE.TorusGeometry(0.026, 0.0055, 8, 20), red, [-19.3, Y + 0.89, 15.205], [Math.PI / 2, 0, 0]);
    // a rag, a jar of washers, screwdrivers, a mug, papers, a small radio
    soft(0.24, 0.012, 0.18, 0.005, L.mat({ color: 0x7a3f33, roughness: 1 }), [-19.72, Y + 0.806, 15.36], [0, 0.4, 0]);
    const glass = L.mat({ color: 0xaab4b4, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.35, depthWrite: false });
    for (const [x, z, c] of [[-20.3, 15.6, 0x8c8a80], [-20.16, 15.66, 0x9a7a3a], [-20.02, 15.6, 0x6e7478]] as const) {
      rod(0.045, 0.06, L.mat({ color: c, roughness: 0.5, metalness: 0.5 }), [x, Y + 0.832, z]);
      rod(0.05, 0.11, glass, [x, Y + 0.856, z]);
      rod(0.051, 0.016, dark, [x, Y + 0.918, z]);
    }
    for (const [x, z, a, c] of [[-18.95, 15.4, 0.5, 0xb08a20], [-18.86, 15.44, 0.25, 0x8c241b], [-19.05, 15.52, 1.1, 0x2a4a6a]] as const) {
      const s = new THREE.Group();
      s.position.set(x, Y + 0.813, z);
      s.rotation.y = a;
      g.add(s);
      rod(0.012, 0.1, L.mat({ color: c, roughness: 0.45 }), [0, 0, 0], 'x', s);
      rod(0.0035, 0.12, steel, [0.11, 0, 0], 'x', s);
    }
    rod(0.04, 0.09, L.mat({ color: 0xc9c4b2, roughness: 0.4 }), [-18.75, Y + 0.845, 15.2]);
    rod(0.034, 0.004, L.mat({ color: 0x1d120a, roughness: 0.25 }), [-18.75, Y + 0.889, 15.2]);
    add(new THREE.TorusGeometry(0.026, 0.006, 8, 16, Math.PI), L.mat({ color: 0xc9c4b2, roughness: 0.4 }), [-18.71, Y + 0.845, 15.2], [0, 0, -Math.PI / 2]);
    {
      const front = label(0.26, 0.15, (c, W, h) => {
        c.fillStyle = '#2b2c2b';
        c.fillRect(0, 0, W, h);
        c.fillStyle = '#17181a';
        for (let x = 18; x < W * 0.55; x += 12) for (let y = 22; y < h - 18; y += 12) c.fillRect(x, y, 6, 6);
        c.fillStyle = '#c9c2a6';
        c.fillRect(W * 0.6, 40, W * 0.34, 56);
        c.fillStyle = '#7c1f1a';
        c.fillRect(W * 0.76, 40, 4, 56);
        c.fillStyle = '#9a9a94';
        for (const k of [0.67, 0.86]) {
          c.beginPath();
          c.arc(W * k, h * 0.72, 26, 0, 7);
          c.fill();
        }
      });
      soft(0.28, 0.17, 0.09, 0.012, black, [-20.25, Y + 0.885, 15.28], [0, 0.3, 0]);
      const p = picture(g, 0.26, 0.15, front, [0, 0, 0], 'z+');
      p.rotation.y = 0.3;
      p.position.set(-20.25 + Math.sin(0.3) * 0.0465, Y + 0.885, 15.28 + Math.cos(0.3) * 0.0465);
      rod(0.003, 0.34, steel, [-20.36, Y + 1.12, 15.27], 'y');
    }
    // the bench lamp: a clamp arm, the shade over his hands
    {
      const from = new THREE.Vector3(-20.0, Y + 0.8, 15.12);
      const knee = new THREE.Vector3(-20.12, Y + 1.24, 15.2);
      const head = new THREE.Vector3(-19.72, Y + 1.36, 15.3);
      for (const [a, b] of [[from, knee], [knee, head]] as const) {
        const m = add(new THREE.CylinderGeometry(0.009, 0.009, a.distanceTo(b), 10), dark, [0, 0, 0]);
        m.position.copy(a).add(b).multiplyScalar(0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      }
      add(new THREE.SphereGeometry(0.018, 12, 8), dark, [knee.x, knee.y, knee.z]);
      soft(0.07, 0.05, 0.07, 0.01, dark, [from.x, from.y + 0.01, from.z]);
      add(new THREE.CylinderGeometry(0.028, 0.095, 0.11, 24, 1, true), L.mat({ color: 0x2f4a3c, roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide }), [head.x, head.y - 0.02, head.z], [0, 0, 0.35]);
      const bulb = add(new THREE.SphereGeometry(0.03, 14, 10), L.track(new THREE.MeshBasicMaterial({ color: 0xffe2b0 })), [head.x + 0.012, head.y - 0.045, head.z]);
      bulb.castShadow = false;
      const p = new THREE.PointLight(0xffcf94, 1.5, 3.4, 1.7);
      p.position.set(head.x + 0.05, head.y - 0.14, head.z - 0.02);
      g.add(p);
    }
    // his stool
    rod(0.17, 0.045, plainWood, [-19.3, Y + 0.4575, 14.69]);
    for (const a of [0.8, 2.37, 3.94, 5.51]) {
      const leg = rod(0.013, 0.45, dark, [-19.3 + Math.cos(a) * 0.145, Y + 0.22, 14.69 + Math.sin(a) * 0.145]);
      leg.rotation.set(Math.sin(a) * -0.12, 0, Math.cos(a) * 0.12);
    }
    add(new THREE.TorusGeometry(0.155, 0.008, 6, 24), dark, [-19.3, Y + 0.17, 14.69], [Math.PI / 2, 0, 0]);

    // ---- the tool wall behind him: a pegboard with its tools
    {
      const peg = label(3.2, 1.25, (c, W, h) => {
        c.fillStyle = '#8d7a58';
        c.fillRect(0, 0, W, h);
        const q = rng(91);
        for (let i = 0; i < 5000; i++) {
          c.fillStyle = `rgba(${50 + q() * 40},${40 + q() * 30},${20 + q() * 20},0.12)`;
          c.fillRect(q() * W, q() * h, 2 + q() * 5, 1 + q() * 2);
        }
        c.fillStyle = '#2b2218';
        for (let x = 10; x < W; x += 16) for (let y = 10; y < h; y += 16) c.fillRect(x, y, 3, 3);
      }, 1600);
      const z = r.z0 + 0.012;
      box(F, [-20.95, Y + 0.95, z], [-17.65, Y + 2.3, z + 0.02], plainWood);
      picture(g, 3.2, 1.25, peg, [-19.3, Y + 1.625, z + 0.023], 'z+');
      const flatTool = (pts: [number, number][], depth: number, mat: THREE.Material, x: number, y: number, turn = 0) => {
        const s = new THREE.Shape();
        pts.forEach(([a, b], i) => (i ? s.lineTo(a, b) : s.moveTo(a, b)));
        add(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 1 }), mat, [x, Y + y, z + 0.03], [0, 0, turn]);
      };
      const handle = L.mat({ color: 0x9a6a34, roughness: 0.55 });
      // spanners, small to large
      for (let i = 0; i < 7; i++) {
        const k = 0.65 + i * 0.09;
        flatTool([[-0.01, 0], [0.01, 0], [0.01, -0.2], [0.02, -0.215], [0.02, -0.24], [0.007, -0.226], [-0.007, -0.226], [-0.02, -0.24], [-0.02, -0.215], [-0.01, -0.2]].map(([a, b]) => [a * k, b * k]), 0.006, steel, -20.7 + i * 0.085, 2.12);
      }
      // hammers
      for (const x of [-19.9, -19.7]) {
        flatTool([[-0.013, 0], [0.013, 0], [0.015, -0.27], [-0.015, -0.27]], 0.018, handle, x, 2.12);
        soft(0.12, 0.034, 0.034, 0.006, dark, [x, Y + 2.125, z + 0.042]);
      }
      // pliers
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) flatTool([[0, 0], [s * 0.012, 0.004], [s * 0.012, -0.06], [s * 0.035, -0.17], [s * 0.024, -0.172], [0, -0.07]], 0.01, i === 1 ? red : dark, -19.42 + i * 0.12, 2.12);
      // two saws
      for (const [x, y] of [[-18.62, 2.0], [-18.62, 1.72]] as const) {
        flatTool([[0, 0.05], [0.44, 0.02], [0.44, -0.015], [0, -0.06]], 0.002, steel, x, y);
        flatTool([[-0.13, 0.05], [0, 0.055], [0, -0.065], [-0.09, -0.07], [-0.13, -0.02]], 0.02, handle, x, y);
      }
      // pipe wrenches, a level, coils of wire, tape
      for (const [x, k] of [[-20.62, 1], [-20.42, 1.25]] as const) {
        flatTool([[-0.012, 0], [0.012, 0], [0.016, -0.26], [-0.016, -0.26]].map(([a, b]) => [a * k, b * k]), 0.014, red, x, 1.72);
        soft(0.07 * k, 0.05 * k, 0.026, 0.005, red, [x + 0.018, Y + 1.72, z + 0.04]);
      }
      soft(0.7, 0.055, 0.022, 0.005, L.mat({ color: 0xb08a20, roughness: 0.4, metalness: 0.3 }), [-19.75, Y + 1.32, z + 0.036]);
      for (const [x, m] of [[-19.15, brass], [-18.93, black], [-18.7, red], [-18.47, dark]] as const) for (const k of [0, 1, 2]) add(new THREE.TorusGeometry(0.075 - k * 0.004, 0.006, 6, 26), m, [x, Y + 1.36, z + 0.032 + k * 0.009]);
      for (const [x, c] of [[-18.0, 0x20242a], [-17.85, 0xb9b2a0]] as const) add(new THREE.TorusGeometry(0.042, 0.016, 8, 24), L.mat({ color: c, roughness: 0.5 }), [x, Y + 1.38, z + 0.04]);
    }

    // ---- shelves on the east wall: paint, boxes of fittings, lamps
    {
      const x1 = r.x1 - 0.012;
      const x0 = x1 - 0.38;
      const [z0, z1] = [13.0, 15.7];
      for (const z of [z0, (z0 + z1) / 2, z1]) box(F, [x0, Y, z - 0.02], [x0 + 0.04, Y + 2.0, z + 0.02], steel), box(F, [x1 - 0.04, Y, z - 0.02], [x1, Y + 2.0, z + 0.02], steel);
      const q = rng(17);
      const card = [0x8a6a44, 0x9a7a52, 0x7d5f3c].map((c) => L.mat({ color: c, roughness: 0.95 }));
      const tins = [0x9aa0a0, 0x7f8a86, 0xb7b2a2].map((c) => L.mat({ color: c, roughness: 0.45, metalness: 0.45 }));
      const bands = [0x6e2a22, 0x2c4a5c, 0xb09a4c, 0x3c5a3c].map((c) => L.mat({ color: c, roughness: 0.7 }));
      for (const h of [0.14, 0.72, 1.28, 1.84]) {
        box(F, [x0, Y + h - 0.02, z0 - 0.02], [x1, Y + h, z1 + 0.02], steel, { shadow: true });
        for (let z = z0 + 0.1; z < z1 - 0.12; ) {
          if (q() < 0.5) {
            const w = 0.2 + q() * 0.16;
            const hh = 0.14 + q() * 0.2;
            if (z + w > z1 - 0.04) break;
            box(F, [x0 + 0.04 + q() * 0.05, Y + h, z], [x1 - 0.05, Y + h + hh, z + w], card[Math.floor(q() * 3)], { shadow: true });
            z += w + 0.03;
          } else {
            const t = 0.075 + q() * 0.02;
            const at: V3 = [x0 + 0.16, Y + h + 0.09, z + t];
            rod(t, 0.18, tins[Math.floor(q() * 3)], at);
            rod(t + 0.001, 0.09, bands[Math.floor(q() * 4)], at);
            rod(t + 0.003, 0.008, steel, [at[0], Y + h + 0.18, at[2]]);
            z += t * 2 + 0.03;
          }
        }
      }
      L.colliders.push(K.band(F, x0, x1 + 0.02, z0 - 0.02, z1 + 0.02));
    }

    // ---- the key board, on the west wall: a hook for every door of the building, each with its tag
    {
      const COLS = 14;
      const ROWS = 7;
      const [W, Hh] = [1.54, 0.98];
      const [cz, cy] = [16.1, Y + 1.56];
      const units: string[] = [];
      for (const f of ['1F', '2F', '3F', '4F'] as FloorId[]) for (const q of PLAN[f].rooms) if (q.kind === 'unit' && /^\d+$/.test(q.label)) units.push(q.label);
      units.sort();
      const names = [...units.slice(0, COLS * (ROWS - 1))];
      const service = ['ELECTRICAL', 'BOILER', 'PUMP', 'LAUNDRY', 'REFUSE', 'ROOF', 'FRONT'];
      const px = 2048;
      const tag = (c: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, size: number) => {
        c.fillStyle = '#ddd6c0';
        c.fillRect(x - w / 2, y, w, h);
        c.strokeStyle = 'rgba(40,30,10,0.45)';
        c.lineWidth = 2;
        c.strokeRect(x - w / 2, y, w, h);
        c.fillStyle = '#1d1f24';
        c.font = `700 ${size}px "IBM Plex Mono", monospace`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(text, x, y + h / 2 + 2, w - 8);
      };
      /** A hook's place on the board, 0..1 from its top left as one looks at it. */
      const spot = (i: number, n: number, row: number) => [(i + 0.5) / n, 0.055 + (row / ROWS) * 0.955] as const;
      const face = label(W, Hh, (c, w, h) => {
        c.fillStyle = '#6d5236';
        c.fillRect(0, 0, w, h);
        const q = rng(23);
        for (let i = 0; i < 2600; i++) {
          c.fillStyle = `rgba(${q() < 0.5 ? '30,18,8' : '150,115,75'},${0.03 + q() * 0.06})`;
          c.fillRect(0, q() * h, w, 1 + q() * 3);
        }
        names.forEach((n, i) => {
          const [u, v] = spot(i % COLS, COLS, Math.floor(i / COLS));
          tag(c, n, u * w, v * h + 20, 92, 36, 27);
        });
        service.forEach((n, i) => {
          const [u, v] = spot(i, service.length, ROWS - 1);
          tag(c, n, u * w, v * h + 20, 232, 46, 32);
        });
      }, px);
      const x = r.x0 + 0.012;
      box(F, [x, cy - Hh / 2 - 0.03, cz - W / 2 - 0.03], [x + 0.022, cy + Hh / 2 + 0.03, cz + W / 2 + 0.03], plainWood);
      picture(g, W, Hh, face, [x + 0.025, cy, cz], 'x+');
      // hooks and keys; looking at the west wall (-x) the left hand is +z
      const kq = rng(29);
      const steelKey = L.mat({ color: 0x9a9c98, roughness: 0.35, metalness: 0.7 });
      const oneKey = (parent: THREE.Object3D, y: number, z: number, big: boolean) => {
        const k = big ? 1.25 : 1;
        const mat = kq() < 0.55 ? brass : steelKey;
        const lean = (kq() - 0.5) * 0.3;
        const at = new THREE.Group();
        at.position.set(x + 0.036, y, z);
        at.rotation.x = lean;
        parent.add(at);
        add(new THREE.TorusGeometry(0.011 * k, 0.0014, 5, 14), steelKey, [0, -0.011 * k, 0], [0, Math.PI / 2, 0], at);
        rod(0.0105 * k, 0.0022, mat, [0, -0.03 * k, 0], 'x', at);
        add(new THREE.BoxGeometry(0.002, 0.034 * k, 0.0062 * k), mat, [0, -0.055 * k, 0], [0, 0, 0], at);
        add(new THREE.BoxGeometry(0.002, 0.012 * k, 0.004 * k), mat, [0, -0.062 * k, 0.004 * k], [0, 0, 0], at);
      };
      const hang = (u: number, v: number, big: boolean, parent: THREE.Object3D = g) => {
        const [y, z] = [cy + Hh / 2 - v * Hh, cz + W / 2 - u * W];
        rod(0.0022, 0.022, steel, [x + 0.034, y, z], 'x');
        oneKey(parent, y - 0.0005, z, big);
      };
      names.forEach((_, i) => hang(...spot(i % COLS, COLS, Math.floor(i / COLS)), false));
      const taken = new THREE.Group();
      taken.name = 'ITEM_KEY_ELECTRICAL';
      g.add(taken);
      service.forEach((_, i) => hang(...spot(i, service.length, ROWS - 1), true, i ? g : taken));
      anchors.elecKey = taken;
      anchors.keyBoard = L.proxy([x + 0.05, cy, cz], [0.08, Hh + 0.06, W + 0.06]);
      g.add(anchors.keyBoard);
    }

    // ---- the desk in the corner by the door: the cameras' recorder and its small monitor, both dark
    {
      const [x0, x1, z0, z1] = [r.x0 + 0.02, r.x0 + 0.66, 17.35, 18.85];
      const top = L.mat({ color: 0x4d4a44, roughness: 0.6 });
      box(F, [x0, Y + 0.7, z0], [x1, Y + 0.73, z1], top, { shadow: true });
      for (const z of [z0 + 0.02, z1 - 0.05]) box(F, [x0 + 0.02, Y, z], [x1 - 0.03, Y + 0.7, z + 0.03], top, { shadow: true });
      box(F, [x0 + 0.02, Y + 0.35, z0 + 0.03], [x0 + 0.05, Y + 0.7, z1 - 0.03], top);
      L.colliders.push(K.band(F, r.x0, x1, z0, z1));
      soft(0.3, 0.075, 0.42, 0.006, black, [x0 + 0.22, Y + 0.7675, 18.5]);
      const rec = label(0.4, 0.06, (c, W, h) => {
        c.fillStyle = '#1a1b1c';
        c.fillRect(0, 0, W, h);
        c.fillStyle = '#8f9290';
        c.font = '600 26px Arial, sans-serif';
        c.fillText('4CH RECORDER', 16, 34);
        c.fillStyle = '#2f3133';
        for (let i = 0; i < 6; i++) c.fillRect(260 + i * 38, 24, 26, 14);
      });
      picture(g, 0.4, 0.06, rec, [x0 + 0.373, Y + 0.768, 18.5], 'x+');
      // the monitor
      soft(0.05, 0.32, 0.42, 0.01, black, [x0 + 0.24, Y + 1.0, 17.85], [0, -0.12, 0]);
      const screen = box(F, [-0.001, -0.14, -0.19], [0.001, 0.14, 0.19], L.mat({ color: 0x05070a, roughness: 0.12, metalness: 0.4 }));
      screen.position.set(x0 + 0.267, Y + 1.0, 17.853);
      screen.rotation.y = -0.12;
      box(F, [x0 + 0.2, Y + 0.73, 17.8], [x0 + 0.24, Y + 0.86, 17.9], black);
      soft(0.18, 0.012, 0.24, 0.004, black, [x0 + 0.24, Y + 0.736, 17.85]);
      // the cables, up the wall to the ceiling
      for (const [z, k] of [[18.42, 0], [18.46, 1], [18.5, 2], [18.54, 3]] as const) rod(0.005, H - 0.74, k % 2 ? black : dark, [x0 + 0.01, Y + 0.74 + (H - 0.74) / 2, z]);
      // a ring binder and a tray of paper
      box(F, [x0 + 0.05, Y + 0.73, 17.42], [x0 + 0.29, Y + 0.79, 17.56], L.mat({ color: 0x24374a, roughness: 0.7 }), { shadow: true });
      soft(0.4, 0.05, 0.4, 0.02, black, [x1 + 0.22, Y + 0.46, 18.1]);
      soft(0.05, 0.42, 0.36, 0.02, black, [x1 + 0.42, Y + 0.74, 18.1]);
      rod(0.02, 0.4, dark, [x1 + 0.22, Y + 0.25, 18.1]);
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI) / 5;
        const m = add(new THREE.BoxGeometry(0.24, 0.022, 0.035), dark, [x1 + 0.22 + Math.cos(a) * 0.12, Y + 0.06, 18.1 + Math.sin(a) * 0.12], [0, -a, 0]);
        m.receiveShadow = false;
        rod(0.022, 0.02, black, [x1 + 0.22 + Math.cos(a) * 0.235, Y + 0.024, 18.1 + Math.sin(a) * 0.235], 'x');
      }
      L.colliders.push(K.band(F, x1 + 0.02, x1 + 0.44, 17.9, 18.3));
    }
    // pipes over it all, and a calendar by the door
    for (const [x, rr, m] of [[-17.2, 0.05, steel], [-17.05, 0.03, red], [-21.7, 0.04, steel]] as const) rod(rr, r.z1 - r.z0, m, [x, Y + 2.6, (r.z0 + r.z1) / 2], 'z');
    {
      const cal = label(0.3, 0.42, (c, W, h) => {
        c.fillStyle = '#e6e0cd';
        c.fillRect(0, 0, W, h);
        const s = c.createLinearGradient(0, 0, 0, h * 0.48);
        s.addColorStop(0, '#8fa3b0');
        s.addColorStop(1, '#d6d2c4');
        c.fillStyle = s;
        c.fillRect(20, 20, W - 40, h * 0.46);
        c.fillStyle = '#4c5a52';
        c.beginPath();
        c.moveTo(20, h * 0.42);
        for (let x = 20; x <= W - 20; x += 24) c.lineTo(x, h * 0.36 + Math.sin(x * 0.03) * 24);
        c.lineTo(W - 20, h * 0.46 + 20);
        c.lineTo(20, h * 0.46 + 20);
        c.fill();
        c.fillStyle = '#7c1f1a';
        c.font = '700 40px Arial, sans-serif';
        c.fillText('FEBRUARY', 26, h * 0.6);
        c.fillStyle = '#2a2a2a';
        c.font = '600 26px Arial, sans-serif';
        for (let d = 1; d <= 28; d++) c.fillText(String(d), 30 + ((d - 1) % 7) * 66, h * 0.68 + Math.floor((d - 1) / 7) * 48);
      });
      picture(g, 0.3, 0.42, cal, [-17.6, Y + 1.6, r.z1 - 0.015], 'z-');
    }
  }

  // ================================================================ the electrical room
  const leaves: { g: THREE.Group; to: number }[] = [];
  {
    const r = shell('D1', surface(elecWallUrl), surface(elecFloorUrl), 1.9, 2.2);
    K.fixture(F, -4.7, 24.6, 'x', H, 'on', true, 6.5, 8.5);
    const zN = r.z1 - 0.012;

    // ---- the breaker cabinet: 1.5 x 1.7 m on the north wall, two doors
    const [cx0, cx1, cy0, cy1] = [-5.45, -3.95, Y + 0.45, Y + 2.15];
    const DEEP = 0.24;
    const zf = zN - DEEP;
    box(F, [cx0, cy0, zN - 0.02], [cx1, cy1, zN], cabinetGrey);
    box(F, [cx0, cy0, zf], [cx0 + 0.02, cy1, zN], cabinetGrey);
    box(F, [cx1 - 0.02, cy0, zf], [cx1, cy1, zN], cabinetGrey);
    box(F, [cx0, cy0, zf], [cx1, cy0 + 0.02, zN], cabinetGrey);
    box(F, [cx0, cy1 - 0.02, zf], [cx1, cy1, zN], cabinetGrey);
    // the dead front inside, and its rows: from the top the main, then a row for each storey
    const zp = zN - 0.13;
    const rows = ['MAIN', '4F', '3F', '2F', '1F', 'B1'];
    const [pw, ph] = [1.46, 1.66];
    const rowY = (i: number) => cy1 - 0.02 - (ph * (i + 0.5)) / rows.length;
    const plate = label(pw, ph, (c, W, h) => {
      c.fillStyle = '#8b918c';
      c.fillRect(0, 0, W, h);
      const q = rng(47);
      for (let i = 0; i < 1500; i++) {
        c.fillStyle = `rgba(${q() < 0.6 ? '40,40,36' : '190,195,190'},${q() * 0.09})`;
        c.fillRect(q() * W, q() * h, 1 + q() * 9, 1 + q() * 2);
      }
      const rh = h / rows.length;
      rows.forEach((n, i) => {
        c.strokeStyle = 'rgba(30,32,30,0.7)';
        c.lineWidth = 3;
        c.strokeRect(14, i * rh + 12, W - 28, rh - 24);
        c.fillStyle = '#1b1d1c';
        c.fillRect(32, i * rh + rh / 2 - 36, 148, 72);
        c.fillStyle = '#e8e4d4';
        c.font = '700 50px "IBM Plex Mono", monospace';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(n, 106, i * rh + rh / 2 + 3, 136);
        c.font = '600 20px Arial, sans-serif';
        c.fillStyle = '#23262a';
        c.fillText('ON', 292, i * rh + 34);
        c.fillText('OFF', 292, i * rh + rh - 28);
        // handwriting on masking tape by the branch breakers
        c.fillStyle = '#cfc59c';
        c.fillRect(400, i * rh + rh - 52, W - 440, 26);
        c.fillStyle = '#2a2f45';
        c.font = '22px "Nanum Pen Script", "Caveat", cursive';
        c.textAlign = 'left';
        const what = i ? ['corr. W', 'corr. E', 'stair', 'units W', 'units E', 'spare'] : ['riser A', 'riser B', 'pumps', 'boiler', 'lifts', 'laundry'];
        what.forEach((s, k) => c.fillText(s, 412 + k * ((W - 450) / 6), i * rh + rh - 32));
      });
    }, 1024);
    picture(g, pw, ph, plate, [(cx0 + cx1) / 2, (cy0 + cy1) / 2, zp], 'z-');
    box(F, [cx0 + 0.02, cy0 + 0.02, zp + 0.002], [cx1 - 0.02, cy1 - 0.02, zp + 0.02], dark);
    // looking at the north wall (+z) the left hand is +x: a row's label is at the high-x end
    const u = (k: number) => cx1 - 0.02 - k * pw;
    rows.forEach((_, i) => {
      const y = rowY(i);
      soft(0.115, 0.17, 0.05, 0.006, black, [u(0.285), y, zp - 0.025]);
      soft(0.03, 0.075, 0.05, 0.006, i ? L.mat({ color: 0xd8d4c6, roughness: 0.45 }) : red, [u(0.285), y + 0.034, zp - 0.066], [0.5, 0, 0]);
      for (let k = 0; k < 6; k++) {
        const x = u(0.435 + k * 0.094);
        soft(0.05, 0.1, 0.04, 0.004, black, [x, y + 0.018, zp - 0.02]);
        soft(0.016, 0.03, 0.026, 0.003, L.mat({ color: 0x9a9c96, roughness: 0.5 }), [x, y + 0.034, zp - 0.044], [0.4, 0, 0]);
      }
    });
    anchors.breaker3F = L.proxy([(cx0 + cx1) / 2, rowY(2), zp - 0.05], [pw, ph / rows.length, 0.1]);
    anchors.breakerBox = L.proxy([(cx0 + cx1) / 2, (cy0 + cy1) / 2, zf - 0.02], [cx1 - cx0, cy1 - cy0, 0.06]);
    g.add(anchors.breaker3F, anchors.breakerBox);
    // the doors: hinged at the outer edges, the lock on the one that closes last
    for (const s of [1, -1] as const) {
      const d = new THREE.Group();
      d.name = 'DOOR_BREAKERS';
      d.position.set(s > 0 ? cx1 : cx0, cy0, zf - 0.012);
      g.add(d);
      const w = (cx1 - cx0) / 2 - 0.003;
      const x = (a: number, b: number): [number, number] => (s > 0 ? [-b, -a] : [a, b]);
      const [xa, xb] = x(0, w);
      L.box([xa, 0, -0.012], [xb, cy1 - cy0, 0.012], cabinetGrey, { parent: d, shadow: false });
      const [ra, rb] = x(0.05, w - 0.05);
      L.box([ra, 0.06, -0.016], [rb, cy1 - cy0 - 0.06, -0.012], cabinetGrey, { parent: d, shadow: false });
      for (const y of [0.2, 1.5]) add(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 10), steel, [0, y, -0.012], [0, 0, 0], d);
      if (s > 0) {
        const warn = label(0.34, 0.26, (c, W, h) => {
          c.fillStyle = '#d9d4c2';
          c.fillRect(0, 0, W, h);
          c.fillStyle = '#9c1f18';
          c.fillRect(0, 0, W, h * 0.36);
          c.fillStyle = '#f0ece0';
          c.font = '800 92px Arial, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText('DANGER', W / 2, h * 0.19);
          c.fillStyle = '#1b1b1b';
          c.font = '700 58px Arial, sans-serif';
          c.fillText('480 VOLTS', W / 2, h * 0.55);
          c.font = '600 32px Arial, sans-serif';
          c.fillText('AUTHORIZED PERSONNEL ONLY', W / 2, h * 0.8, W - 30);
        });
        picture(d, 0.34, 0.26, warn, [-w / 2, 1.2, -0.018], 'z-');
        soft(0.045, 0.16, 0.022, 0.005, steel, [-w + 0.06, 0.85, -0.024], [0, 0, 0], d);
        rod(0.011, 0.012, brass, [-w + 0.06, 0.8, -0.037], 'z', d);
      }
      leaves.push({ g: d, to: -s * 1.85 });
    }
    anchors.breakerDoorL = leaves[0].g;
    anchors.breakerDoorR = leaves[1].g;
    L.colliders.push(K.band(F, cx0 - 0.02, cx1 + 0.02, zf - 0.03, zN));

    // ---- east of it the meters, four rows under glass; the conduits up into the slab
    const meterFace = label(0.2, 0.2, (c, W) => {
      c.fillStyle = '#3a3d3c';
      c.fillRect(0, 0, W, W);
      c.fillStyle = '#dcd9cc';
      c.beginPath();
      c.arc(W / 2, W / 2, W * 0.44, 0, 7);
      c.fill();
      c.strokeStyle = '#2b2b2b';
      c.lineWidth = 3;
      for (let i = 0; i < 5; i++) {
        const x = W * (0.22 + i * 0.14);
        c.beginPath();
        c.arc(x, W * 0.36, W * 0.062, 0, 7);
        c.stroke();
        c.beginPath();
        c.moveTo(x, W * 0.36);
        c.lineTo(x + Math.cos(i * 1.7) * W * 0.05, W * 0.36 + Math.sin(i * 1.7) * W * 0.05);
        c.stroke();
      }
      c.fillStyle = '#7a7a72';
      c.fillRect(W * 0.2, W * 0.56, W * 0.6, W * 0.07);
      c.fillStyle = '#111';
      c.fillRect(W * 0.52, W * 0.56, W * 0.05, W * 0.07);
      c.font = `600 ${W * 0.07}px Arial, sans-serif`;
      c.textAlign = 'center';
      c.fillText('KILOWATTHOURS', W / 2, W * 0.76);
    }, 256);
    box(F, [-3.45, Y + 0.55, zN - 0.1], [r.x1 - 0.15, Y + 2.1, zN], cabinetGrey, { shadow: true });
    for (let i = 0; i < 6; i++)
      for (let k = 0; k < 5; k++) {
        const [x, y] = [-3.28 + i * 0.33, Y + 0.76 + k * 0.29];
        rod(0.105, 0.07, dark, [x, y, zN - 0.125], 'z');
        add(new THREE.CircleGeometry(0.093, 24), meterFace, [x, y, zN - 0.162], [0, Math.PI, 0]);
        add(new THREE.TorusGeometry(0.098, 0.008, 6, 24), steel, [x, y, zN - 0.164]).castShadow = false;
      }
    for (let i = 0; i < 7; i++) rod(0.022, H - 2.1, steel, [-3.2 + i * 0.28, Y + 2.1 + (H - 2.1) / 2, zN - 0.05]);
    for (let i = 0; i < 6; i++) rod(0.03, H - 2.15, steel, [cx0 + 0.18 + i * 0.23, Y + 2.15 + (H - 2.15) / 2, zN - 0.1]);
    for (const h of [2.3, 2.6]) box(F, [cx0, Y + h, zN - 0.145], [r.x1 - 0.2, Y + h + 0.03, zN - 0.01], dark);
    L.colliders.push(K.band(F, -3.45, r.x1, zN - 0.17, zN));

    // ---- west of it the switchgear: two tall cases, the riser's cables from one to the ceiling
    for (const [x0, w] of [[-6.75, 0.78], [-7.62, 0.78]] as const) {
      box(F, [x0, Y + 0.08, zN - 0.5], [x0 + w, Y + 2.05, zN], cabinetGrey, { shadow: true });
      box(F, [x0 - 0.02, Y, zN - 0.52], [x0 + w + 0.02, Y + 0.08, zN], dark);
      box(F, [x0 + 0.05, Y + 0.16, zN - 0.512], [x0 + w - 0.05, Y + 1.97, zN - 0.5], cabinetGrey);
      for (let k = 0; k < 9; k++) box(F, [x0 + 0.14, Y + 0.3 + k * 0.04, zN - 0.517], [x0 + w - 0.14, Y + 0.315 + k * 0.04, zN - 0.512], black);
      soft(0.03, 0.2, 0.035, 0.006, steel, [x0 + 0.1, Y + 1.1, zN - 0.53]);
      for (const k of [0.24, 0.39, 0.54]) rod(0.022, 0.014, k === 0.39 ? red : dark, [x0 + k, Y + 1.72, zN - 0.518], 'z');
      rod(0.055, 0.02, black, [x0 + 0.39, Y + 1.5, zN - 0.518], 'z');
      for (const k of [0.2, 0.32, 0.44, 0.56]) rod(0.035, H - 2.05, black, [x0 + k, Y + 2.05 + (H - 2.05) / 2, zN - 0.25]);
      L.colliders.push(K.band(F, x0 - 0.02, x0 + w + 0.02, zN - 0.54, zN));
    }
    // a rubber mat before the cabinet, a bucket under the damp corner, a fire extinguisher by the door
    const mat = L.mat({ color: 0x17181a, roughness: 0.95 });
    box(F, [-5.7, Y, 25.7], [-3.4, Y + 0.012, 26.95], mat);
    for (let k = 0; k < 22; k++) box(F, [-5.68, Y + 0.012, 25.73 + k * 0.055], [-3.42, Y + 0.016, 25.75 + k * 0.055], mat);
    add(new THREE.CylinderGeometry(0.16, 0.12, 0.28, 20, 1, true), L.mat({ color: 0x9a3f2a, roughness: 0.6, side: THREE.DoubleSide }), [-7.75, Y + 0.14, 21.9]);
    rod(0.125, 0.02, L.mat({ color: 0x1c2426, roughness: 0.1, metalness: 0.2 }), [-7.75, Y + 0.12, 21.9]);
    rod(0.075, 0.44, red, [-3.75, Y + 0.72, r.z0 + 0.1]);
    add(new THREE.SphereGeometry(0.075, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), red, [-3.75, Y + 0.94, r.z0 + 0.1]);
    rod(0.02, 0.07, steel, [-3.75, Y + 1.04, r.z0 + 0.1]);
    soft(0.02, 0.03, 0.13, 0.005, black, [-3.75, Y + 1.09, r.z0 + 0.12]);
    // the cable tray under the ceiling, across to the corridor
    box(F, [-7.4, Y + 2.52, 22.6], [-1.4, Y + 2.54, 22.95], steel);
    for (const z of [22.6, 22.94]) box(F, [-7.4, Y + 2.52, z], [-1.4, Y + 2.6, z + 0.012], steel);
    for (let k = 0; k < 6; k++) rod(0.018, 5.9, k % 3 ? black : dark, [-4.4, Y + 2.558, 22.66 + k * 0.046], 'x');
  }

  // ================================================================ CAM 03: the west corridor's west wall, looking south
  {
    const [x, y, z] = [-1.1, Y + 2.34, 22.0];
    soft(0.02, 0.12, 0.12, 0.004, cabinetGrey, [x + 0.01, y, z]);
    const arm = rod(0.012, 0.12, cabinetGrey, [x + 0.07, y, z], 'x');
    arm.castShadow = false;
    const head = new THREE.Group();
    head.position.set(x + 0.135, y, z);
    head.rotation.set(0.32, 0, 0); // down the corridor, tipped to the floor
    g.add(head);
    soft(0.082, 0.076, 0.2, 0.012, L.mat({ color: 0xb9bab2, roughness: 0.5 }), [0, 0, -0.01], [0, 0, 0], head);
    L.box([-0.047, 0.038, -0.15], [0.047, 0.046, 0.08], cabinetGrey, { parent: head, shadow: false });
    rod(0.03, 0.03, black, [0, 0, -0.12], 'z', head);
    add(new THREE.SphereGeometry(0.021, 16, 10), L.mat({ color: 0x0a1016, roughness: 0.05, metalness: 0.5 }), [0, 0, -0.128], [0, 0, 0], head);
    // its cable, up and along the ceiling
    rod(0.006, 0.35, black, [x + 0.012, y + 0.2, z + 0.03]);
    rod(0.006, 5.3, black, [x + 0.012, Y + 2.69, z + 2.65], 'z');
    const tag = label(0.2, 0.08, (c, W, h) => {
      c.fillStyle = '#d8c23a';
      c.fillRect(0, 0, W, h);
      c.fillStyle = '#1a1a1a';
      c.font = '700 120px "IBM Plex Mono", monospace';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('CAM 03', W / 2, h / 2 + 6);
    });
    picture(g, 0.2, 0.08, tag, [x + 0.004, y - 0.18, z], 'x+');
    anchors.cam03 = L.proxy([x + 0.12, y - 0.04, z], [0.3, 0.42, 0.42]);
    g.add(anchors.cam03);
  }

  // the caretaker, wherever he is
  for (const [w, at] of Object.entries(WALT_AT)) {
    const sits = at.pose === 'sit';
    anchors[`walt_${w}`] = L.proxy([at.x, Y + (sits ? 0.95 : 0.9), at.z + (sits ? 0.1 : 0)], sits ? [0.62, 0.8, 0.55] : [0.56, 1.8, 0.5]);
    g.add(anchors[`walt_${w}`]);
  }
  L.colliders.push(K.band(F, -19.8, -18.8, 14.2, 15.05));

  // (2026-12-27, less lag) every key on his board is turned in a little group of its own, and merging keeps to a group: 94
  // draw calls for the board alone. What stands still (no name) joins the storey itself; the key one takes, the cabinet's
  // doors keep their groups
  g.updateWorldMatrix(true, true);
  for (const o of g.children.filter((c) => (c as THREE.Group).isGroup && !c.name && !before.has(c))) {
    for (const c of [...o.children]) g.attach(c);
    o.removeFromParent();
  }

  return {
    key: anchors.elecKey,
    cabinet(k) {
      for (const l of leaves) l.g.rotation.y = l.to * k;
      // open, only the rows can be pointed at
      anchors.breakerBox.position.y = (Y + 1.3) - (k > 0.5 ? 50 : 0);
    },
  };
}
