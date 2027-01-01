import { rustTex, plasticTex, stainTex } from '../grime';
import * as THREE from 'three';
import type { LevelBuilder } from '../../game/level';
import brickNUrl from '../../assets/street/brick_n.jpg';
import { textures } from '../../game/textures';
import shrubUrl from '../../assets/street/shrub.webp';
import facadeUrl from '../../assets/street/facade.jpg';
import walkUrl from '../../assets/street/walk.jpg';
import walkNUrl from '../../assets/street/walk_n.jpg';
import { sign } from '../kit';
import { SnowCaps } from '../snowCap';
import { FLOOR_IDS, LEVELS, MAIN_X, OUTLINE, PLAN, ROOF_Y, insideOutline, type Axis, type FloorId } from './plan';

/**
 * WEST TENEMENTS from outside (design v2.6, 8): the L of the plan's outline, every face brick, with a window wherever a
 * room inside has one (the plan's windows, the same data the rooms are built from), so the outside and the inside
 * agree. No photo: the old front (chapters/ch02/tenement.ts) was one picture with its own windows painted in.
 *
 * Built into the street zone (world/world.ts), in the building's own coordinates (+z north, -x east, y up, metres):
 * the yard is the L's inside to the south, the street south of that, the back alley north of z 27.6, half a metre
 * lower (3 steps down from the back door).
 *
 *  - walls from just under the ground (-0.6) to the parapet's top (12.9): roof 12, parapet 0.9 (design).
 *  - windows: sill 0.9, head 2.2 over each floor (as inside), set back in the wall, dark glass; a few lit.
 *  - the main door (1F, z 12.4) with a small canopy and the building's name; the back door (z 27.6) with its stoop.
 *  - the roof: snow inside the parapet, and the stair and lift tower with its machine room, 12 to 14.8 (design).
 *  - a concrete plinth, floor bands at each slab, drainpipes, shrubs along the yard face.
 *
 * All the faces are built into a few merged meshes (one per material), so the hundreds of window pieces cost little.
 */

const BASE = -0.6;
const PARAPET = ROOF_Y + 0.9;
const TOWER_TOP = 14.8;
const SILL = 0.9;
const HEAD = 2.2;
const MAIN_H = 2.3;
const DOOR_H = 2.1;
/** How deep a window or door sits in the wall. */
const REVEAL = 0.2;
const GLASS = 0.16;
/** The back alley is this much lower than the yard and the street (3 steps of 1/6 m from the back door). */
export const ALLEY_Y = -0.5;
/**
 * The main door stands this much above the yard (2026-12-22, user request): a stoop of three steps (1/6 m) and a
 * landing 1.2 deep under the canopy, iron railings both sides. Only the outside is raised; the lobby stays at 0 (the
 * door is a zone change, so the two are never seen together).
 */
export const STOOP = 0.5;
const STOOP_RISE = STOOP / 3;
const STOOP_TREAD = 0.3;
const STOOP_LANDING = 1.2;
const MAIN_DOOR = PLAN['1F'].doors.find((d) => d.kind === 'main')!;
/** The stoop's footprint: x across the door with 0.6 either side, z from the bottom step to the wall. */
const STOOP_X0 = MAIN_DOOR.a - 0.6;
const STOOP_X1 = MAIN_DOOR.b + 0.6;
const STOOP_Z1 = MAIN_DOOR.at;
const STOOP_Z0 = STOOP_Z1 - STOOP_LANDING - 2 * STOOP_TREAD;

/** Where the stoop is (the street's tape is tied to its railing posts). */
export const STOOP_AREA = { x0: STOOP_X0, x1: STOOP_X1, z0: STOOP_Z0, zLanding: STOOP_Z1 - STOOP_LANDING } as const;

/** The yard's ground height at (x, z): the stoop's landing and steps, 0 everywhere else (the street zone's floorAt). */
export function yardFloor(x: number, z: number): number {
  if (x < STOOP_X0 || x > STOOP_X1 || z < STOOP_Z0 || z > STOOP_Z1 + 0.5) return 0;
  const landing = STOOP_Z1 - STOOP_LANDING;
  if (z >= landing) return STOOP;
  return z >= landing - STOOP_TREAD ? STOOP - STOOP_RISE : STOOP - 2 * STOOP_RISE;
}

type V3 = [number, number, number];

/** A face of a wall: a line on x or z (`p`), from `a` to `b` along the other axis, `out` = the outward side (+1 / -1). */
interface Face {
  o: Axis;
  p: number;
  a: number;
  b: number;
  out: 1 | -1;
}
interface Opening {
  a: number;
  b: number;
  y0: number;
  y1: number;
  kind: 'window' | 'door';
  lit?: 'warm' | 'cold' | 'dim';
}

/** Quads gathered into one mesh, with UVs in world metres (brick tiles about 1.4 x 1.0 m). */
class Acc {
  private p: number[] = [];
  private n: number[] = [];
  private uv: number[] = [];
  private i: number[] = [];
  constructor(private su = 1, private sv = 1) {}

  /** A quad; `uvs` (one pair per corner) overrides the world-metre UVs, for a picture cropped onto it. */
  quad(c: [V3, V3, V3, V3], n: V3, uvs?: [number, number][]): void {
    const base = this.p.length / 3;
    // UVs: the face's along-axis and its height (a floor or ceiling uses x and z)
    const flat = Math.abs(n[1]) > 0.5;
    c.forEach((v, k) => {
      this.p.push(...v);
      this.n.push(...n);
      if (uvs) {
        this.uv.push(...uvs[k]);
        return;
      }
      const u = flat ? v[0] : Math.abs(n[0]) > 0.5 ? v[2] : v[0];
      const w = flat ? v[2] : v[1];
      this.uv.push(u / this.su, w / this.sv);
    });
    // wind it to face along n
    const e1 = [c[1][0] - c[0][0], c[1][1] - c[0][1], c[1][2] - c[0][2]];
    const e2 = [c[2][0] - c[0][0], c[2][1] - c[0][1], c[2][2] - c[0][2]];
    const cx = e1[1] * e2[2] - e1[2] * e2[1];
    const cy = e1[2] * e2[0] - e1[0] * e2[2];
    const cz = e1[0] * e2[1] - e1[1] * e2[0];
    if (cx * n[0] + cy * n[1] + cz * n[2] >= 0) this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else this.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }

  box(min: V3, max: V3): void {
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]);
    this.quad([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]);
    this.quad([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0]);
    this.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
    this.quad([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]);
    this.quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
  }

  mesh(L: LevelBuilder, mat: THREE.Material, shadow: boolean): THREE.Mesh | null {
    if (!this.i.length) return null;
    const g = L.track(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = shadow && L.castShadows;
    m.receiveShadow = true;
    L.root.add(m);
    return m;
  }
}

/** A point on a face: `u` along it, `y` up, `d` out from it (negative = into the wall). */
function at(f: Face, u: number, y: number, d: number): V3 {
  return f.o === 'x' ? [f.p + f.out * d, y, u] : [u, y, f.p + f.out * d];
}
function normal(f: Face, s: 1 | -1): V3 {
  return f.o === 'x' ? [f.out * s, 0, 0] : [0, 0, f.out * s];
}
function along(f: Face, s: 1 | -1): V3 {
  return f.o === 'x' ? [0, 0, s] : [s, 0, 0];
}
/** A box on a face, in its own terms. */
function boxOn(acc: Acc, f: Face, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number): void {
  const a = at(f, Math.min(u0, u1), y0, Math.min(d0, d1));
  const b = at(f, Math.max(u0, u1), y1, Math.max(d0, d1));
  acc.box([Math.min(a[0], b[0]), y0, Math.min(a[2], b[2])], [Math.max(a[0], b[0]), y1, Math.max(a[2], b[2])]);
}
/** A flat piece of a face's surface, `d` out from its line, facing `s` (out or in). */
function sheet(acc: Acc, f: Face, u0: number, u1: number, y0: number, y1: number, d: number, s: 1 | -1 = 1): void {
  acc.quad([at(f, u0, y0, d), at(f, u1, y0, d), at(f, u1, y1, d), at(f, u0, y1, d)], normal(f, s));
}

/**
 * A wall face from `base` to `top` with its openings cut out, each set back `REVEAL` into the wall: the face itself
 * (brick), the reveals round each opening (brick), and the sill or threshold under it (concrete).
 */
function wallWithOpenings(brick: Acc, concrete: Acc, f: Face, base: number, top: number, ops: Opening[]): void {
  const lo = Math.min(f.a, f.b);
  const hi = Math.max(f.a, f.b);
  const us = [...new Set([lo, hi, ...ops.flatMap((o) => [o.a, o.b])])].filter((u) => u >= lo && u <= hi).sort((p, q) => p - q);
  for (let k = 0; k < us.length - 1; k++) {
    const u0 = us[k];
    const u1 = us[k + 1];
    if (u1 - u0 < 1e-4) continue;
    const cover = ops.filter((o) => o.a <= u0 + 1e-4 && o.b >= u1 - 1e-4).sort((p, q) => p.y0 - q.y0);
    let y = base;
    for (const o of cover) {
      if (o.y0 > y) sheet(brick, f, u0, u1, y, o.y0, 0);
      y = Math.max(y, o.y1);
    }
    if (y < top) sheet(brick, f, u0, u1, y, top, 0);
  }
  for (const o of ops) {
    // the reveals: both sides (facing into the opening) and the head (facing down)
    brick.quad([at(f, o.a, o.y0, 0), at(f, o.a, o.y0, -REVEAL), at(f, o.a, o.y1, -REVEAL), at(f, o.a, o.y1, 0)], along(f, 1));
    brick.quad([at(f, o.b, o.y0, 0), at(f, o.b, o.y0, -REVEAL), at(f, o.b, o.y1, -REVEAL), at(f, o.b, o.y1, 0)], along(f, -1));
    brick.quad([at(f, o.a, o.y1, 0), at(f, o.b, o.y1, 0), at(f, o.b, o.y1, -REVEAL), at(f, o.a, o.y1, -REVEAL)], [0, -1, 0]);
    if (o.kind === 'window') {
      // a concrete sill, out a little past the face
      boxOn(concrete, f, o.a - 0.06, o.b + 0.06, o.y0 - 0.06, o.y0, -REVEAL, 0.06);
    } else {
      concrete.quad([at(f, o.a, o.y0 + 0.002, 0.05), at(f, o.b, o.y0 + 0.002, 0.05), at(f, o.b, o.y0 + 0.002, -REVEAL), at(f, o.a, o.y0 + 0.002, -REVEAL)], [0, 1, 0]);
    }
  }
}

/** The outline's faces, each with its outward side found by stepping off it. */
function outlineFaces(): Face[] {
  return OUTLINE.map(([x0, z0], i) => {
    const [x1, z1] = OUTLINE[(i + 1) % OUTLINE.length];
    const o: Axis = x0 === x1 ? 'x' : 'z';
    const p = o === 'x' ? x0 : z0;
    const a = o === 'x' ? Math.min(z0, z1) : Math.min(x0, x1);
    const b = o === 'x' ? Math.max(z0, z1) : Math.max(x0, x1);
    const mid = (a + b) / 2;
    const probe = o === 'x' ? insideOutline(p + 0.05, mid) : insideOutline(mid, p + 0.05);
    return { o, p, a, b, out: probe ? -1 : 1 };
  });
}

/**
 * The panes of the photographed block across the street (facade.jpg, 1402 x 1122 px): the inside of each window's
 * white frame, curtains and nets behind the glass. Each of our windows shows one of them (picked by a stable hash),
 * so the glass has real curtains like the row across the road, only where the plan puts a window.
 */
const FACADE_W = 1402;
const FACADE_H = 1122;
/** Whole windows (white frame, curtains, sill), each a different curtain: yellow-green, nets, green, grey, orange, brown. */
const PANES: [number, number, number, number][] = [
  [56, 50, 234, 196],
  [270, 50, 466, 196],
  [884, 50, 1054, 198],
  [1180, 50, 1350, 196],
  [56, 302, 236, 450],
  [1180, 302, 1350, 450],
  [56, 828, 236, 980],
  [1180, 828, 1352, 982],
  [884, 828, 1056, 982],
];
/** A stretch of plain brick (no window, no band), the concrete floor band, the steel front door. */
const BRICK_PIECE: [number, number, number, number] = [500, 300, 605, 500];
const BAND_PIECE: [number, number, number, number] = [810, 266, 1375, 298];
const DOOR_PIECE: [number, number, number, number] = [612, 848, 770, 1102];
/** The photo's concrete hood over its door: the chipped front edge. */
const HOOD_PIECE: [number, number, number, number] = [540, 792, 830, 838];
/** Metres per photo pixel (15.1 m across the elevation). */
const PX_M = 15.1 / 1402;

/**
 * One piece of facade.jpg as its own texture, so it can repeat across a wall (mirrored, which hides the seams of a
 * piece that was never made to tile). The photo is drawn into the canvas once it has loaded.
 */
let facadeImg: HTMLImageElement | null = null;
function pieceTex(L: LevelBuilder, [x0, y0, x1, y1]: [number, number, number, number]): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = x1 - x0;
  cv.height = y1 - y0;
  const t = L.track(new THREE.CanvasTexture(cv));
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
  t.anisotropy = 8;
  if (!facadeImg) {
    facadeImg = new Image();
    facadeImg.src = facadeUrl;
  }
  const img = facadeImg;
  const draw = () => {
    cv.getContext('2d')!.drawImage(img, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0);
    t.needsUpdate = true;
  };
  if (img.complete && img.naturalWidth) draw();
  else img.addEventListener('load', draw, { once: true });
  return t;
}
/** An air-conditioner's outdoor unit in the same photo, for a few under the windows. */
const AC_UNIT: [number, number, number, number] = [1188, 442, 1264, 492];
function cropUV([x0, y0, x1, y1]: [number, number, number, number], flip: boolean): [number, number][] {
  const u0 = x0 / FACADE_W;
  const u1 = x1 / FACADE_W;
  const vb = 1 - y1 / FACADE_H;
  const vt = 1 - y0 / FACADE_H;
  return flip
    ? [
        [u1, vb],
        [u0, vb],
        [u0, vt],
        [u1, vt],
      ]
    : [
        [u0, vb],
        [u1, vb],
        [u1, vt],
        [u0, vt],
      ];
}

/** Small stable hash, so the same windows are lit every time. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

/** The openings in one outer face: every floor's windows on it, and the doors on the ground floor. */
function openingsOn(f: Face, day: boolean): Opening[] {
  const ops: Opening[] = [];
  const on = (o: Axis, p: number, a: number, b: number) => o === f.o && Math.abs(p - f.p) < 0.01 && a >= f.a - 0.01 && b <= f.b + 0.01;
  for (const id of FLOOR_IDS) {
    if (id === 'B1') continue;
    const y = LEVELS[id];
    for (const w of PLAN[id].windows) {
      if (!on(w.o, w.at, w.a, w.b)) continue;
      ops.push({ a: w.a, b: w.b, y0: y + SILL, y1: y + HEAD, kind: 'window', lit: litFor(id, w.o, w.at, w.a, day) });
    }
  }
  for (const d of PLAN['1F'].doors) {
    if ((d.kind === 'main' || d.kind === 'rear') && on(d.o, d.at, d.a, d.b)) ops.push({ a: d.a, b: d.b, y0: d.kind === 'main' ? STOOP : 0, y1: d.kind === 'main' ? STOOP + MAIN_H : DOOR_H, kind: 'door' });
  }
  return ops;
}

/**
 * Which windows glow at night. 307's bedroom (3F, on the street) is cold: the scene's work lights. The guard booth's
 * front window is lit. The rest, on every floor alike, by a stable hash: about one in six warm, one in ten dim. On the
 * night of the case the third floor has no power (2027-01-02, user): only the police's own lights burn there.
 */
function litFor(f: FloorId, o: Axis, p: number, a: number, day: boolean): Opening['lit'] {
  if (f === '3F' && o === 'z' && Math.abs(p + 3.25) < 0.01 && Math.abs(a + 8.6) < 0.01) return 'cold';
  if (f === '3F' && !day) return undefined;
  // the guard booth's front window: its light is on all night
  if (f === '1F' && o === 'z' && Math.abs(p - 12.4) < 0.01 && Math.abs(a + 21.75) < 0.01) return 'warm';
  // everywhere else, on every floor, a scatter: a few warm, a few dim (a lamp further in, a screen), the rest dark
  const h = hash(`${f}:${o}:${p}:${a}`);
  return h < 0.16 ? 'warm' : h < 0.26 ? 'dim' : undefined;
}

export interface ExteriorOut {
  /** Where the building's name sits on the canopy's front edge, and its light. */
  canopy: { x: number; y: number; z: number };
}

/** `day`: panes with nothing but a light behind them take the sky's grey instead. */
export function buildExterior(L: LevelBuilder, day = false): ExteriorOut {
  const tex = (url: string, color: boolean) => {
    const t = L.track(textures.load(url));
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  // the walls: the photo's own plain brick, repeated (mirrored) at the photo's scale; the brick normal map for relief
  // a faint glow of the photo itself, so the wall still reads as brick under a night sky with no lamp on it
  const brickPic = pieceTex(L, BRICK_PIECE);
  const brickMat = L.mat({
    map: brickPic,
    emissiveMap: brickPic,
    emissive: 0x3a3634,
    emissiveIntensity: 1,
    normalMap: tex(brickNUrl, false),
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.93,
    color: 0xbcb2aa,
  });
  // the floor bands: the photo's grey concrete band
  const bandPic = pieceTex(L, BAND_PIECE);
  const bandMat = L.mat({ map: bandPic, emissiveMap: bandPic, emissive: 0x3a3a38, emissiveIntensity: 1, roughness: 0.92, color: 0xc8c4bc });
  const hoodMat = L.mat({ map: pieceTex(L, HOOD_PIECE), roughness: 0.92, color: 0xc0bcb4 });
  const doorMat = L.mat({ map: pieceTex(L, DOOR_PIECE), roughness: 0.7, color: 0x9a9894 });
  // 307's bedroom keeps a real window (CHAPTER 01 looks out of it): plain glass, cold light behind
  const realGlass = L.mat({ color: day ? 0x56626a : 0x141a20, roughness: 0.3, emissive: 0xa9c0d6, emissiveIntensity: 1.05 });
  // bands, sills, plinth, parapet cap, canopy: the weathered concrete photo tile (walk.jpg), lighter than the slabs
  const concreteMat = L.mat({ map: tex(walkUrl, true), normalMap: tex(walkNUrl, false), normalScale: new THREE.Vector2(0.6, 0.6), color: 0xb0ada4, roughness: 0.92 });
  const snowMat = L.mat({ color: 0xb4b9b8, roughness: 1 });
  const frameMat = L.mat({ color: 0x1f2326, roughness: 0.55, metalness: 0.35 });
  // the glass shows the photo's curtains: dark by night, glowing through where a room's light is on
  const photo = tex(facadeUrl, true);
  photo.wrapS = photo.wrapT = THREE.ClampToEdgeWrapping;
  const glassDark = L.mat({ map: photo, color: 0x5a5c5e, roughness: 0.25, metalness: 0.25 });
  const glassWarm = L.mat({ map: photo, color: 0x6a645c, roughness: 0.3, emissiveMap: photo, emissive: 0xffc98a, emissiveIntensity: 1.1 });
  const glassCold = L.mat({ map: photo, color: 0x5c6268, roughness: 0.3, emissiveMap: photo, emissive: 0xbcd0e4, emissiveIntensity: 1.25 });
  const glassDim = L.mat({ map: photo, color: 0x5e5f5c, roughness: 0.3, emissiveMap: photo, emissive: 0x9a9a8c, emissiveIntensity: 0.5 });
  const doorGlass = L.mat({ color: day ? 0x3c444a : 0x15171a, roughness: 0.3, emissive: 0x8a8f86, emissiveIntensity: 0.45 });
  // the air-conditioners' outdoor units on the wall
  const acMat = L.mat({ map: photo, roughness: 0.7 });
  const acBody = L.mat({ color: 0xc9c7c0, roughness: 0.6 });
  const steelMat = L.mat({ color: 0x3a3f3b, roughness: 0.6, metalness: 0.4 });

  const brick = new Acc((BRICK_PIECE[2] - BRICK_PIECE[0]) * PX_M, (BRICK_PIECE[3] - BRICK_PIECE[1]) * PX_M);
  const band = new Acc((BAND_PIECE[2] - BAND_PIECE[0]) * PX_M, 0.34);
  const real = new Acc();
  const doorPic = new Acc();
  const concrete = new Acc(2, 2);
  const snow = new Acc(2, 2);
  const frame = new Acc();
  const glass = { dark: new Acc(), warm: new Acc(), cold: new Acc(), dim: new Acc() };
  const door = new Acc();
  const ac = new Acc();
  const acSide = new Acc();

  const faces = outlineFaces();
  const lastPane = new Map<string, number>();
  for (const f of faces) {
    const ops = openingsOn(f, day).sort((p, q) => p.a - q.a);
    wallWithOpenings(brick, concrete, f, BASE, PARAPET, ops);
    for (const o of ops) {
      if (o.kind !== 'window') continue;
      const h = hash(`${f.o}:${f.p}:${o.a}:${o.y0}`);
      // the corners go a then b along the face; seen from outside that runs left to right only on some faces
      const ltr = (f.o === 'z') === (f.out === -1);
      if (o.lit === 'cold') {
        // 307's bedroom: the real window, plain glass and a dark frame, no photo over it
        sheet(real, f, o.a, o.b, o.y0, o.y1, -GLASS);
        boxOn(frame, f, o.a, o.a + 0.05, o.y0, o.y1, -GLASS - 0.03, -GLASS + 0.02);
        boxOn(frame, f, o.b - 0.05, o.b, o.y0, o.y1, -GLASS - 0.03, -GLASS + 0.02);
        boxOn(frame, f, o.a, o.b, o.y1 - 0.05, o.y1, -GLASS - 0.03, -GLASS + 0.02);
        const m = (o.a + o.b) / 2;
        boxOn(frame, f, m - 0.025, m + 0.025, o.y0, o.y1, -GLASS - 0.03, -GLASS + 0.02);
      } else {
        // a whole photographed window (frame, curtains, sill) fitted to the opening; never the same as its neighbour
        const key = `${f.o}:${f.p}:${o.y0}`;
        let k = Math.floor(h * PANES.length) % PANES.length;
        if (lastPane.get(key) === k) k = (k + 1 + Math.floor(h * 7)) % PANES.length;
        if (lastPane.get(key) === k) k = (k + 1) % PANES.length;
        lastPane.set(key, k);
        const d = -0.06;
        glass[o.lit ?? 'dark'].quad([at(f, o.a, o.y0 - 0.05, d), at(f, o.b, o.y0 - 0.05, d), at(f, o.b, o.y1, d), at(f, o.a, o.y1, d)], normal(f, 1), cropUV(PANES[k], !ltr));
      }
      // now and then an air-conditioner's outdoor unit on brackets under the sill
      if (h > 0.86 && o.y0 > 1) {
        const m = o.a + (o.b - o.a) * (h > 0.93 ? 0.28 : 0.72);
        const uy0 = o.y0 - 0.78;
        const uy1 = o.y0 - 0.22;
        boxOn(acSide, f, m - 0.42, m + 0.42, uy0, uy1, 0.02, 0.32);
        ac.quad([at(f, m - 0.42, uy0, 0.325), at(f, m + 0.42, uy0, 0.325), at(f, m + 0.42, uy1, 0.325), at(f, m - 0.42, uy1, 0.325)], normal(f, 1), cropUV(AC_UNIT, !ltr));
        boxOn(snow, f, m - 0.4, m + 0.4, uy1, uy1 + 0.03, 0.04, 0.3);
      }
      boxOn(snow, f, o.a - 0.04, o.b + 0.04, o.y0, o.y0 + 0.03, -0.12, 0.05);
    }
    const lo = Math.min(f.a, f.b);
    const hi = Math.max(f.a, f.b);
    // floor bands at each slab, a plinth (broken by the doors), the parapet's cap with snow, its inside face
    for (const y of [3, 6, 9]) boxOn(band, f, lo, hi, y - 0.2, y + 0.14, -0.01, 0.05);
    const doors = ops.filter((o) => o.kind === 'door').sort((p, q) => p.a - q.a);
    let u = lo;
    for (const d of [...doors, { a: hi, b: hi }]) {
      if (d.a - u > 1e-3) boxOn(concrete, f, u, d.a, BASE, 0.32, -0.01, 0.05);
      u = d.b;
    }
    boxOn(concrete, f, lo, hi, PARAPET, PARAPET + 0.1, -0.3, 0.06);
    boxOn(snow, f, lo, hi, PARAPET + 0.1, PARAPET + 0.14, -0.28, 0.04);
    sheet(brick, f, lo, hi, ROOF_Y, PARAPET, -0.3, -1);
  }

  // ---- the roof: snow inside the parapet
  {
    const shape = new THREE.Shape(OUTLINE.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geo = L.track(new THREE.ShapeGeometry(shape));
    geo.rotateX(-Math.PI / 2);
    const roof = new THREE.Mesh(geo, snowMat);
    roof.position.y = ROOF_Y + 0.02;
    roof.receiveShadow = true;
    L.root.add(roof);
  }

  // ---- the stair and lift tower with its machine room (12 to 14.8), over the stairwell and the two shafts
  {
    const X0 = -8.15;
    const X1 = -17.55;
    const Z0 = 21.2;
    const Z1 = 27.6;
    const roofDoor = { a: -10.05, b: -9.05 };
    const south: Face = { o: 'z', p: Z0, a: X1, b: X0, out: -1 };
    wallWithOpenings(brick, concrete, south, ROOF_Y, TOWER_TOP, [{ a: roofDoor.a, b: roofDoor.b, y0: ROOF_Y, y1: ROOF_Y + DOOR_H, kind: 'door' }]);
    wallWithOpenings(brick, concrete, { o: 'x', p: X0, a: Z0, b: Z1, out: 1 }, ROOF_Y, TOWER_TOP, []);
    wallWithOpenings(brick, concrete, { o: 'x', p: X1, a: Z0, b: Z1, out: -1 }, ROOF_Y, TOWER_TOP, []);
    // the north face stands on the outer wall: only above the parapet (below it, the outer wall is already there)
    wallWithOpenings(brick, concrete, { o: 'z', p: Z1, a: X1, b: X0, out: 1 }, PARAPET + 0.1, TOWER_TOP, []);
    concrete.box([X1 - 0.06, TOWER_TOP, Z0 - 0.06], [X0 + 0.06, TOWER_TOP + 0.14, Z1 + 0.06]);
    snow.box([X1 - 0.04, TOWER_TOP + 0.14, Z0 - 0.04], [X0 + 0.04, TOWER_TOP + 0.18, Z1 + 0.04]);
    // the roof door, steel, locked (nothing to open from out here)
    boxOn(frame, south, roofDoor.a + 0.03, roofDoor.b - 0.03, ROOF_Y, ROOF_Y + DOOR_H - 0.03, -0.14, -0.1);
    // the machine room's louvre, over the lifts
    boxOn(frame, south, -16.6, -13.2, ROOF_Y + 1.3, ROOF_Y + 2.2, -0.08, -0.02);
    for (let k = 0; k < 6; k++) {
      const y = ROOF_Y + 1.38 + k * 0.14;
      boxOn(concrete, south, -16.55, -13.25, y, y + 0.03, -0.02, 0.04);
    }
  }

  // ---- the main door: frame, two glass leaves with push bars; the canopy over it with the name
  const main = PLAN['1F'].doors.find((d) => d.kind === 'main')!;
  const front = faces.find((f) => f.o === 'z' && Math.abs(f.p - main.at) < 0.01 && main.a >= f.a && main.b <= f.b)!;
  {
    const a = main.a;
    const b = main.b;
    const m = (a + b) / 2;
    const d0 = -0.14;
    boxOn(frame, front, a, a + 0.08, STOOP, STOOP + MAIN_H, d0 - 0.04, d0 + 0.04);
    boxOn(frame, front, b - 0.08, b, STOOP, STOOP + MAIN_H, d0 - 0.04, d0 + 0.04);
    boxOn(frame, front, a, b, STOOP + MAIN_H - 0.1, STOOP + MAIN_H, d0 - 0.04, d0 + 0.04);
    boxOn(frame, front, m - 0.03, m + 0.03, STOOP, STOOP + MAIN_H - 0.1, d0 - 0.04, d0 + 0.04);
    boxOn(frame, front, a, b, STOOP, STOOP + 0.12, d0 - 0.04, d0 + 0.04);
    // the photo's steel door, its whole piece on the opening (the frame stays round it)
    const ltrF = (front.o === 'z') === (front.out === -1);
    doorPic.quad([at(front, a + 0.08, STOOP + 0.12, d0), at(front, b - 0.08, STOOP + 0.12, d0), at(front, b - 0.08, STOOP + MAIN_H - 0.1, d0), at(front, a + 0.08, STOOP + MAIN_H - 0.1, d0)], normal(front, 1), ltrF ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[1, 0], [0, 0], [0, 1], [1, 1]]);
  }
  const canopy = { x: MAIN_X, y: 2.88 + STOOP, z: main.at - 1.22 };
  {
    const x0 = main.a - 0.4;
    const x1 = main.b + 0.4;
    const z0 = main.at - 1.2;
    concrete.box([x0, 2.72 + STOOP, z0], [x1, 2.96 + STOOP, main.at]);
    // its front edge: the photo's chipped concrete hood (seen from the yard, +x is on the left)
    const hood = new Acc();
    hood.quad([[x1, 2.72 + STOOP, z0 - 0.004], [x0, 2.72 + STOOP, z0 - 0.004], [x0, 2.96 + STOOP, z0 - 0.004], [x1, 2.96 + STOOP, z0 - 0.004]], [0, 0, -1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    hood.mesh(L, hoodMat, false);
    snow.box([x0 + 0.02, 2.96 + STOOP, z0 + 0.02], [x1 - 0.02, 3.02 + STOOP, main.at]);
    // two slim posts at its front corners
    for (const x of [x0 + 0.12, x1 - 0.12]) L.box([x - 0.04, STOOP, z0 + 0.08], [x + 0.04, 2.72 + STOOP, z0 + 0.16], steelMat, { collide: true });
    const name = sign(L, 'WEST TENEMENTS', 2.2, 0.22, { bg: '#1c1e1c', fg: '#bdb7a2' });
    name.rotation.y = Math.PI;
    name.position.set(canopy.x, 2.84 + STOOP, z0 - 0.012);
    name.userData.noRay = true;
    L.root.add(name);
  }

  // ---- the stoop (2026-12-22): landing and three steps of concrete, iron railings both sides, snow left on the edges
  //      where nobody treads; the walked middle stays bare
  const caps = new SnowCaps(11);
  const railMat = L.mat({ color: 0x23272a, roughness: 0.5, metalness: 0.55 });
  /** A round iron bar from p to q. */
  const bar = (p: V3, q: V3, r = 0.02) => {
    const a = new THREE.Vector3(...p);
    const b = new THREE.Vector3(...q);
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(L.track(new THREE.CylinderGeometry(r, r, len, 6)), railMat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    m.castShadow = false;
    L.root.add(m);
  };
  {
    const xa = STOOP_X0;
    const xb = STOOP_X1;
    const zl = STOOP_Z1 - STOOP_LANDING;
    concrete.box([xa, BASE, zl], [xb, STOOP, STOOP_Z1]);
    for (let k = 1; k <= 2; k++) concrete.box([xa, BASE, zl - k * STOOP_TREAD], [xb, STOOP - k * STOOP_RISE, zl - (k - 1) * STOOP_TREAD]);
    // snow on each nose and the landing's edge, only out at the sides; a rounded heap in the landing's corners
    for (let k = 0; k <= 2; k++) {
      const y = STOOP - k * STOOP_RISE;
      const z = zl - k * STOOP_TREAD + 0.06;
      caps.ridge([xa + 0.02, y, z], [xa + 0.62, y, z], 0.14, 0.05);
      caps.ridge([xb - 0.62, y, z], [xb - 0.02, y, z], 0.14, 0.05);
    }
    caps.lump([xa + 0.25, STOOP, STOOP_Z1 - 0.2], 0.24, 0.18, 0.09);
    caps.lump([xb - 0.25, STOOP, STOOP_Z1 - 0.2], 0.24, 0.18, 0.09);
    // the railings: posts at the bottom step, the landing's edge and the wall; a rail down the steps and along the
    // landing; snow along the top rails
    const zb = STOOP_Z0 + 0.06;
    for (const x of [xa + 0.04, xb - 0.04]) {
      const yb = STOOP - 2 * STOOP_RISE;
      bar([x, yb, zb], [x, yb + 0.9, zb], 0.022);
      bar([x, STOOP, zl + 0.02], [x, STOOP + 0.9, zl + 0.02], 0.022);
      bar([x, STOOP, STOOP_Z1 - 0.06], [x, STOOP + 0.9, STOOP_Z1 - 0.06], 0.022);
      bar([x, yb + 0.9, zb], [x, STOOP + 0.9, zl + 0.02]);
      bar([x, STOOP + 0.9, zl + 0.02], [x, STOOP + 0.9, STOOP_Z1 - 0.06]);
      bar([x, yb + 0.45, zb], [x, STOOP + 0.45, zl + 0.02], 0.012);
      bar([x, STOOP + 0.45, zl + 0.02], [x, STOOP + 0.45, STOOP_Z1 - 0.06], 0.012);
      caps.ridge([x, yb + 0.92, zb], [x, STOOP + 0.92, zl + 0.02], 0.05, 0.035);
      caps.ridge([x, STOOP + 0.92, zl + 0.02], [x, STOOP + 0.92, STOOP_Z1 - 0.06], 0.05, 0.035);
      L.colliders.push({ minX: x - 0.05, maxX: x + 0.05, minZ: STOOP_Z0, maxZ: STOOP_Z1 });
    }
  }

  // ---- the fire escape (2026-12-22) on the west wing's street end, down the 306 column of windows (2F-4F, x 3.6-5.2;
  //      307's bedroom at x -7.2..-8.6 stays clear): a grated landing under each window, a steep stair between them,
  //      a drop ladder from 2F ending 2.4 m over the pavement
  {
    const grate = (() => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 64;
      const c = cv.getContext('2d')!;
      c.strokeStyle = '#2a2e31';
      c.lineWidth = 3;
      for (let k = 0; k <= 64; k += 8) {
        c.beginPath();
        c.moveTo(k, 0);
        c.lineTo(k, 64);
        c.stroke();
        c.beginPath();
        c.moveTo(0, k);
        c.lineTo(64, k);
        c.stroke();
      }
      const t = L.track(new THREE.CanvasTexture(cv));
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(2.8 / 0.12, 1 / 0.12);
      return t;
    })();
    const grateMat = L.mat({ map: grate, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.5, color: 0x8a8f92 });
    const X0 = 2.9;
    const X1 = 5.9;
    const ZW = -3.3;
    const ZO = -4.3;
    for (const f of [3, 6, 9]) {
      const y = f + SILL - 0.08;
      const g = new THREE.Mesh(L.track(new THREE.PlaneGeometry(X1 - X0, ZW - ZO)), grateMat);
      g.rotation.x = -Math.PI / 2;
      g.position.set((X0 + X1) / 2, y, (ZW + ZO) / 2);
      g.userData.noRay = true;
      L.root.add(g);
      // the frame round it, brackets back to the wall, the railing (posts, top and middle rails)
      bar([X0, y, ZO], [X1, y, ZO], 0.025);
      bar([X0, y, ZO], [X0, y, ZW], 0.025);
      bar([X1, y, ZO], [X1, y, ZW], 0.025);
      for (const x of [X0 + 0.1, X1 - 0.1]) bar([x, y, ZO + 0.05], [x, y - 0.7, ZW], 0.02);
      for (const x of [X0, (X0 + X1) / 2, X1]) bar([x, y, ZO], [x, y + 0.95, ZO], 0.018);
      bar([X0, y + 0.95, ZO], [X1, y + 0.95, ZO]);
      bar([X0, y + 0.5, ZO], [X1, y + 0.5, ZO], 0.012);
      for (const x of [X0, X1]) {
        bar([x, y, ZW], [x, y + 0.95, ZW], 0.018);
        bar([x, y + 0.95, ZO], [x, y + 0.95, ZW]);
      }
      // snow: along the top rail, banked along the landing's outer edge and against the wall at the ends
      caps.ridge([X0, y + 0.97, ZO], [X1, y + 0.97, ZO], 0.05, 0.035);
      caps.ridge([X0 + 0.05, y, ZO + 0.1], [X1 - 0.05, y, ZO + 0.1], 0.2, 0.06);
      caps.lump([X0 + 0.25, y, ZW - 0.2], 0.22, 0.16, 0.08);
      caps.lump([X1 - 0.25, y, ZW - 0.2], 0.22, 0.16, 0.08);
      // the stair up to the next landing: from this landing's east end up to the next one's west end, by the wall
      if (f < 9) {
        const za = ZW - 0.12;
        const zc = ZW - 0.62;
        const xs0 = X1 - 0.35;
        const xs1 = X0 + 0.35;
        const y1 = y + 3;
        for (const z of [za, zc]) bar([xs0, y, z], [xs1, y1, z], 0.025);
        const n = 14;
        for (let k = 1; k < n; k++) {
          const t = k / n;
          const tx = xs0 + (xs1 - xs0) * t;
          const ty = y + 3 * t;
          bar([tx, ty, za], [tx, ty, zc], 0.018);
        }
        bar([xs0, y + 0.9, zc], [xs1, y1 + 0.9, zc], 0.016);
      }
    }
    // the drop ladder under 2F
    const yl = 3 + SILL - 0.08;
    for (const x of [5.15, 5.55]) bar([x, 2.4, ZO + 0.08], [x, yl, ZO + 0.08], 0.018);
    for (let y = 2.55; y < yl; y += 0.3) bar([5.15, y, ZO + 0.08], [5.55, y, ZO + 0.08], 0.012);
  }

  // ---- the back door: a steel leaf, EXIT over it, a bulb; the stoop and three steps down to the alley
  const rear = PLAN['1F'].doors.find((d) => d.kind === 'rear')!;
  const back = faces.find((f) => f.o === 'z' && Math.abs(f.p - rear.at) < 0.01 && rear.a >= f.a && rear.b <= f.b)!;
  {
    boxOn(frame, back, rear.a, rear.b, 0, DOOR_H, -0.14, -0.08);
    boxOn(concrete, back, rear.a - 0.08, rear.b + 0.08, DOOR_H, DOOR_H + 0.08, -0.08, 0.04);
    const exit = sign(L, 'EXIT', 0.5, 0.16, { bg: '#2a5a34', fg: '#e8f2e0' });
    exit.position.set((rear.a + rear.b) / 2, DOOR_H + 0.25, rear.at + 0.02);
    exit.userData.noRay = true;
    L.root.add(exit);
    const bulb = new THREE.PointLight(0xe8d6ae, 1.2, 5, 1.8);
    bulb.position.set((rear.a + rear.b) / 2, DOOR_H + 0.5, rear.at + 0.4);
    L.root.add(bulb);
    const z = rear.at;
    const xa = rear.a - 0.5;
    const xb = rear.b + 0.5;
    concrete.box([xa, BASE, z], [xb, 0, z + 1.2]);
    snow.box([xa + 0.05, 0, z + 0.3], [xb - 0.05, 0.02, z + 1.15]);
    const rise = -ALLEY_Y / 3;
    for (let k = 1; k <= 2; k++) concrete.box([xa, BASE, z + 1.2 + (k - 1) * 0.3], [xb, -k * rise, z + 1.2 + k * 0.3]);
    // handrails both sides: posts, and a rail down along the steps
    for (const x of [xa + 0.04, xb - 0.04]) {
      for (const zz of [z + 0.1, z + 1.2, z + 1.8]) {
        const y0 = zz <= z + 1.2 ? 0 : -2 * rise;
        frame.box([x - 0.025, y0, zz - 0.025], [x + 0.025, y0 + 0.9, zz + 0.025]);
      }
      frame.box([x - 0.02, 0.88, z + 0.1], [x + 0.02, 0.92, z + 1.2]);
      const rail = new THREE.Mesh(L.track(new THREE.BoxGeometry(0.04, 0.04, Math.hypot(0.6, 2 * rise))), frameMat);
      rail.position.set(x, 0.9 - rise, z + 1.5);
      rail.rotation.x = Math.atan2(2 * rise, 0.6);
      L.root.add(rail);
    }
  }

  // ---- drainpipes down the yard's corner and the street end
  const pipeMat = L.mat({ color: 0x2c302e, roughness: 0.5, metalness: 0.5 });
  for (const [x, z] of [
    [-10.6, 12.25],
    [7.8, -3.4],
    [-50.75, 12.25],
  ]) {
    const pipe = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.055, 0.055, PARAPET - 0.2, 10)), pipeMat);
    pipe.position.set(x, (PARAPET - 0.2) / 2, z);
    L.root.add(pipe);
    const hopper = new THREE.Mesh(L.track(new THREE.BoxGeometry(0.22, 0.22, 0.22)), pipeMat);
    hopper.position.set(x, PARAPET - 0.25, z);
    L.root.add(hopper);
  }

  brick.mesh(L, brickMat, true);
  concrete.mesh(L, concreteMat, true);
  snow.mesh(L, snowMat, false);
  caps.mesh(L, L.mat({ color: 0xaeb3b2, roughness: 1, side: THREE.DoubleSide }));
  frame.mesh(L, frameMat, false);
  glass.dark.mesh(L, glassDark, false);
  glass.warm.mesh(L, glassWarm, false);
  glass.cold.mesh(L, glassCold, false);
  glass.dim.mesh(L, glassDim, false);
  door.mesh(L, doorGlass, false);
  band.mesh(L, bandMat, true);
  real.mesh(L, realGlass, false);
  doorPic.mesh(L, doorMat, false);
  ac.mesh(L, acMat, false);
  acSide.mesh(L, acBody, true);

  // ---- shrubs along the yard face (east of the door; the bins stand west of it), two crossed cards each
  const shrubTex = tex(shrubUrl, true);
  const shrubMat = L.mat({ map: shrubTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, color: 0x8c8e8e });
  for (const [x, w] of [
    [-23.4, 1.5],
    [-27.2, 1.2],
    [-31.6, 1.6],
    [-36.0, 1.3],
    [-40.7, 1.5],
    [-45.1, 1.2],
    [-49.0, 1.6],
  ]) {
    const h = w * (321 / 512);
    for (const r of [0.35, -0.95]) {
      const card = new THREE.Mesh(L.track(new THREE.PlaneGeometry(w, h)), shrubMat);
      card.position.set(x, h / 2 - 0.02, 11.65);
      card.rotation.y = r;
      card.userData.noRay = true;
      L.root.add(card);
    }
    L.colliders.push({ minX: x - w * 0.35, maxX: x + w * 0.35, minZ: 11.35, maxZ: 12.4 });
  }

  // the building itself stops the player: the west wing and the east wing (the yard is the L's inside)
  L.colliders.push({ minX: -10.45, maxX: 7.95, minZ: -3.25, maxZ: 27.6 }, { minX: -50.9, maxX: -10.45, minZ: 12.4, maxZ: 27.6 });
  return { canopy };
}

/**
 * The recycling bays (design v2.6, 9; moved 2026-12-19, user request: against the west wing's yard wall, bigger): along
 * the wall at x -10.45, z -1 to 7, 2.6 m deep into the yard. No roof: a concrete pad, a block wall behind (against the
 * building) and at both ends, open to the yard, split into four bays by partitions, a big bin in each with its label
 * on the wall above, snow on everything, bags left out.
 */
export function buildRecycling(L: LevelBuilder): void {
  const WX = -10.45;
  const X1 = WX - 2.6;
  const Z0 = -1.0;
  const Z1 = 7.0;
  const H = 1.5;
  const T = 0.18;
  // the dividers: old sheet steel gone to rust; the bins' plastic one colour per bay, scuffed (world/grime.ts)
  const block = L.mat({ map: rustTex(L), color: 0xb0a89e, roughness: 0.85, metalness: 0.25 });
  const snowMat = L.mat({ color: 0xb4b9b8, roughness: 1 });
  const pad = L.mat({ color: 0x55534f, roughness: 0.95 });
  L.box([X1, 0, Z0], [WX, 0.06, Z1], pad, { shadow: false });
  // stains on the pad: leaks, wet, rust rings
  const stains = L.mat({ map: stainTex(L), transparent: true, depthWrite: false, roughness: 0.5 });
  L.plane(X1 - 1.2, Z0, WX, Z1, 0.064, stains);
  // back (against the wing) and the two ends
  const walls: [number, number, number, number][] = [
    [WX - T, WX, Z0, Z1],
    [X1, WX - T, Z0, Z0 + T],
    [X1, WX - T, Z1 - T, Z1],
  ];
  for (const [a, b, c, d] of walls) {
    L.box([a, 0, c], [b, H, d], block);
    L.box([a, H, c], [b, H + 0.05, d], snowMat, { shadow: false });
  }
  const bays = [
    { label: 'GENERAL', color: 0x8a8e90 },
    { label: 'PLASTIC', color: 0x6a9ad0 },
    { label: 'CANS/GLASS', color: 0x7ab070 },
    { label: 'PAPER', color: 0xd0a860 },
  ];
  const in0 = Z0 + T;
  const bw = (Z1 - T - in0) / bays.length;
  for (let k = 1; k < bays.length; k++) {
    const z = in0 + k * bw;
    L.box([WX - 1.7, 0, z - 0.06], [WX - T, 1.25, z + 0.06], block);
    L.box([WX - 1.7, 1.25, z - 0.06], [WX - T, 1.29, z + 0.06], snowMat, { shadow: false });
  }
  const binTex = plasticTex(L);
  bays.forEach((bay, k) => {
    const cz = in0 + (k + 0.5) * bw;
    const body = L.mat({ map: binTex, color: bay.color, roughness: 0.6 });
    // a 1100 L wheeled bin: body, lid, snow on the lid
    L.box([WX - 1.35, 0.06, cz - 0.62], [WX - 0.3, 1.2, cz + 0.62], body);
    L.box([WX - 1.4, 1.2, cz - 0.66], [WX - 0.26, 1.27, cz + 0.66], body);
    L.box([WX - 1.37, 1.27, cz - 0.62], [WX - 0.3, 1.31, cz + 0.62], snowMat, { shadow: false });
    const label = sign(L, bay.label, 1.1, 0.18, { bg: '#d9d4c4', fg: '#1d1f1e' });
    label.rotation.y = -Math.PI / 2;
    label.position.set(WX - T - 0.004, H - 0.17, cz);
    label.userData.noRay = true;
    L.root.add(label);
  });
  // bags left in front of the general bay, a flattened box by the paper one
  const bag = L.mat({ color: 0x141515, roughness: 0.4 });
  for (const [x, z, sz] of [
    [WX - 2.0, in0 + 0.5, 0.5],
    [WX - 2.3, in0 + 1.1, 0.42],
    [WX - 1.9, in0 + 1.4, 0.38],
  ]) {
    const m = new THREE.Mesh(L.track(new THREE.SphereGeometry(sz / 2, 10, 8)), bag);
    m.scale.y = 0.85;
    m.position.set(x, sz * 0.4, z);
    m.castShadow = L.castShadows;
    L.root.add(m);
  }
  L.box([WX - 2.4, 0.06, Z1 - 1.3], [WX - 1.8, 0.1, Z1 - 0.6], L.mat({ color: 0x8a7656, roughness: 0.9 }), { shadow: false });
  L.colliders.push({ minX: X1, maxX: WX, minZ: Z0, maxZ: Z1 });
}
