import * as THREE from 'three';
import { LevelBuilder } from '../../game/level';
import type { Collider } from '../../game/types';
import { texAniso } from '../kit';
import { umbrellaStand } from '../cornerStore';
import { doorState, type DoorTable } from './units';
import { concreteTexture, floorTexture, tileTexture } from '../../render/textures';
import { buildBasement, type Basement } from './basement';
import {
  FLOOR_IDS,
  GUARD_SEAT,
  LEVELS,
  ROOF_Y,
  STAIR,
  STAIR_LANDINGS,
  STAIR_PAIRS,
  LIFTS,
  LIFT,
  MAIN_X,
  OUTLINE,
  PLAN,
  planFloorAt,
  type Axis,
  type DoorKind,
  type FloorId,
  type PlanDoor,
  type PlanRoom,
} from './plan';

/**
 * WEST TENEMENTS — the building made from its floor plan (plan.ts), STEP 5: B1 and 1F; STEP 6: the stairwell.
 *
 * Every wall, floor, ceiling, door and window comes from the plan data; nothing here has its own coordinates except
 * the furniture of the lobby and the guard booth, which the design places by hand. Each storey is its own group
 * (only the storey in use needs to be shown) and every collider carries that storey's height band, so a wall of one
 * floor never stops a player on another (types.ts).
 *
 * Built so far: the corridors and the 1F lobby are walked; units, rooms and service rooms are closed doors with
 * nothing behind them. The stairwell (STEP 6, `stair: true`) is walked from B1 to the roof landing; on a storey that
 * is not built yet only its stair door stands, shut. STEP 7 (design v2.6): both lifts are out of order (`liftsOut`,
 * a chapter's choice): doors shut, a notice taped on each, indicators dark, the call button dead; no car is built.
 * The parcel ledger and 307's mailbox carry anchors; what is written in them is a chapter's (contents.ts). The yard and
 * street (STEP 9) are not built: the main door and the back door stay shut for now.
 */

/** Wall height: from a floor up to the slab of the storey above. */
const WALL_H = 2.8;
/** Painted lower band of the walls. */
const BAND = 1.1;
const DOOR_H = 2.1;
const MAIN_H = 2.3;
/** Corridor windows: sill and head above the floor. */
const SILL = 0.9;
const HEAD = 2.2;
/** Ceilings: corridors 2.7, the lobby 2.8 (design). */
const CEIL: Record<string, number> = { corr: 2.7, lobby: 2.8 };
/** Rooms the player walks in (everything else stays behind a closed door). */
const WALK = new Set(['corr', 'lobby']);

/** In-game words are English (design, section 4). B1 rooms by their plan name. */
const B1_PLATE: Record<string, string> = {
  SC: 'LAUNDRY',
  B3: 'BOILER',
  B4: 'PUMP ROOM',
  C1: 'REFUSE',
  C2: 'STORE',
  D1: 'ELECTRICAL',
  D3: 'PLANT ROOM',
};

/** A hinged door's moving part: what the swing and the collider need (the tenement's doors, the station's). */
export interface SwingDoor {
  open: boolean;
  /** 0 shut .. 1 open, eased toward `open` each frame. */
  t: number;
  leaves: { g: THREE.Group; base: number; dir: number }[];
  collider: Collider;
  /** Seconds it takes (0.7 when not given). */
  secs?: number;
}

/** Opens or shuts a door: open, its collider is taken out of the way; shut, put back. */
export function setDoorOpen(colliders: Collider[], d: SwingDoor, open: boolean): void {
  d.open = open;
  const i = colliders.indexOf(d.collider);
  if (open && i >= 0) colliders.splice(i, 1);
  if (!open && i < 0) colliders.push(d.collider);
}

/** Turns each door's leaves toward open or shut, 0.7 s, eased (smoothstep): a quarter turn about the hinge. */
export function swingDoors(doors: SwingDoor[], dt: number): void {
  for (const d of doors) {
    const target = d.open ? 1 : 0;
    if (d.t === target) continue;
    const step = dt / (d.secs ?? 0.7);
    d.t = target > d.t ? Math.min(1, d.t + step) : Math.max(0, d.t - step);
    const e = d.t * d.t * (3 - 2 * d.t);
    for (const l of d.leaves) l.g.rotation.y = l.base + l.dir * e * (Math.PI / 2);
  }
}

export interface TenementDoor {
  id: string;
  floor: FloorId;
  kind: DoorKind;
  /** Whether the player can open it now (STEP 5: only the fire doors between built parts). */
  operable: boolean;
  open: boolean;
  /** 0 shut .. 1 open, eased toward `open` each frame. */
  t: number;
  center: THREE.Vector3;
  leaves: { g: THREE.Group; base: number; dir: number }[];
  collider: Collider;
}

export interface TenementBuild {
  L: LevelBuilder;
  floors: Partial<Record<FloorId, THREE.Group>>;
  anchors: Record<string, THREE.Object3D>;
  doors: TenementDoor[];
  /** A unit's number ('307') to its door's id ('3F:dA1'): units.ts keys units by number. */
  units: Record<string, string>;
  /** The stairwell, B1 to the roof (one group: it is the same shaft on every storey). */
  stair: THREE.Group | null;
  floorAt(x: number, z: number, y: number): number | null;
  /** Swings a door open that is drawn for itself (zone.ts `live`). */
  openDoor(id: string): void;
  /** Wedges a door open (no collider, leaf turned into the room on its walkable side's far side). */
  propOpen(id: string): void;
  /** Shows one storey and hides the rest (their lights go with them). */
  showFloor(f: FloorId): void;
  /** Opens or shuts a door; false if it does not open now. */
  toggleDoor(d: TenementDoor): boolean;
  /** The workshop, the electrical room and CAM 03 (basement.ts), where asked for. */
  basement: Basement | null;
  /** The unit's door on its chain, where asked for. */
  chained: Chained | null;
  /** B1's long corridor, where the basement is asked for: its lamps from the far (west) end to the stairs' side. */
  hall: Hall | null;
  update(dt: number, t: number): void;
  dispose(): void;
}

export interface Hall {
  count: number;
  /** One lamp, 0 out .. 1 as it was. */
  set(i: number, k: number): void;
}

/** A unit's door that opens on its chain: the dark beyond it, nobody seen (CHAPTER 02 ACT 04, 306). */
export interface Chained {
  /** 0 shut .. 1 as far as the chain lets it. */
  set(k: number): void;
  /** The notebook held out through the gap. */
  book: THREE.Object3D;
  /** The light in the door's peephole: 1 as it is .. 0 somebody's eye before it. */
  peep(k: number): void;
}

// ------------------------------------------------------------------ textures

/** A soft round glow, white in the middle to nothing at the edge. */
function haloTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,.8)');
  r.addColorStop(0.25, 'rgba(255,255,255,.25)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function rng(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTex(L: LevelBuilder, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = L.track(new THREE.CanvasTexture(cv));
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = texAniso();
  return t;
}

/** Old paint: a base colour, fine speckle and soft stains, seamless (stains are drawn wrapped round the tile). */
function paintTex(L: LevelBuilder, base: string, seed: number, grime = 1): THREE.CanvasTexture {
  return canvasTex(L, 256, 256, (c) => {
    const r = rng(seed);
    c.fillStyle = base;
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const a = r() * 0.07;
      c.fillStyle = r() < 0.55 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.5})`;
      c.fillRect(r() * 256, r() * 256, 1 + r() * 2.5, 1 + r() * 2.5);
    }
    for (let i = 0; i < 7; i++) {
      const x = r() * 256;
      const y = r() * 256;
      const rad = 18 + r() * 60;
      const a = (0.05 + r() * 0.08) * grime;
      for (const ox of [-256, 0, 256])
        for (const oy of [-256, 0, 256]) {
          const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
          g.addColorStop(0, `rgba(38,30,20,${a})`);
          g.addColorStop(1, 'rgba(38,30,20,0)');
          c.fillStyle = g;
          c.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
        }
    }
  });
}

/** Lobby floor: 40 cm terrazzo tiles, pale and worn, one texture = 1.6 m (4 x 4 tiles). */
function terrazzoTex(L: LevelBuilder): THREE.CanvasTexture {
  return canvasTex(L, 512, 512, (c) => {
    const r = rng(19);
    c.fillStyle = '#3c3a35';
    c.fillRect(0, 0, 512, 512);
    const s = 128;
    for (let ty = 0; ty < 4; ty++)
      for (let tx = 0; tx < 4; tx++) {
        const v = 128 + Math.floor(r() * 16);
        c.fillStyle = `rgb(${v},${v - 4},${v - 12})`;
        c.fillRect(tx * s + 2, ty * s + 2, s - 4, s - 4);
        for (let i = 0; i < 260; i++) {
          const k = r();
          c.fillStyle = k < 0.4 ? 'rgba(40,36,30,0.55)' : k < 0.75 ? 'rgba(200,194,180,0.5)' : 'rgba(120,96,70,0.5)';
          const d = 1 + r() * 3.5;
          c.fillRect(tx * s + 3 + r() * (s - 8), ty * s + 3 + r() * (s - 8), d, d * (0.6 + r() * 0.8));
        }
      }
    for (let i = 0; i < 9; i++) {
      const x = r() * 512;
      const y = r() * 512;
      const rad = 40 + r() * 120;
      for (const ox of [-512, 0, 512])
        for (const oy of [-512, 0, 512]) {
          const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
          g.addColorStop(0, 'rgba(30,26,20,0.16)');
          g.addColorStop(1, 'rgba(30,26,20,0)');
          c.fillStyle = g;
          c.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
        }
    }
  });
}

/** A text plate (door numbers, room names): dark letters on worn grey. */
function plateTex(L: LevelBuilder, text: string, bg = '#8c8676', fg = '#1a1a1a'): THREE.CanvasTexture {
  return canvasTex(L, 256, 96, (c) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, 256, 96);
    c.strokeStyle = 'rgba(0,0,0,0.45)';
    c.lineWidth = 6;
    c.strokeRect(3, 3, 250, 90);
    c.fillStyle = fg;
    let size = 60;
    c.font = `600 ${size}px "IBM Plex Mono", monospace`;
    while (c.measureText(text).width > 228 && size > 18) {
      size -= 2;
      c.font = `600 ${size}px "IBM Plex Mono", monospace`;
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 128, 50);
  });
}

/** A wayfinding sign: white words on the dark green of old apartment signs. */
function signTex(L: LevelBuilder, text: string): THREE.CanvasTexture {
  return canvasTex(L, 512, 128, (c) => {
    c.fillStyle = '#15402f';
    c.fillRect(0, 0, 512, 128);
    c.strokeStyle = '#d9ddd2';
    c.lineWidth = 5;
    c.strokeRect(8, 8, 496, 112);
    c.fillStyle = '#eef0e6';
    let size = 54;
    c.font = `700 ${size}px Arial, sans-serif`;
    while (c.measureText(text).width > 470 && size > 20) {
      size -= 2;
      c.font = `700 ${size}px Arial, sans-serif`;
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 256, 66);
  });
}

// ------------------------------------------------------------------ geometry helpers

/** Texture in metres: each face's UVs follow the world, `tile` metres to one texture repeat (no stretching). */
function worldUVBox(geo: THREE.BufferGeometry, min: number[], max: number[], tile: number): void {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const sx = max[0] - min[0];
  const sy = max[1] - min[1];
  const sz = max[2] - min[2];
  // BoxGeometry faces: +x, -x, +y, -y, +z, -z (4 vertices each)
  const faces: [number, number, number, number][] = [
    [sz, sy, min[2], min[1]],
    [sz, sy, min[2], min[1]],
    [sx, sz, min[0], min[2]],
    [sx, sz, min[0], min[2]],
    [sx, sy, min[0], min[1]],
    [sx, sy, min[0], min[1]],
  ];
  for (let f = 0; f < 6; f++) {
    const [du, dv, ou, ov] = faces[f];
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, (uv.getX(k) * du + ou) / tile, (uv.getY(k) * dv + ov) / tile);
    }
  }
  uv.needsUpdate = true;
}

function worldUVPlane(geo: THREE.BufferGeometry, x0: number, z0: number, x1: number, z1: number, tile: number): void {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) * (x1 - x0) + x0) / tile, (uv.getY(k) * (z1 - z0) + z0) / tile);
  uv.needsUpdate = true;
}

interface Edge {
  room: PlanRoom;
  /** 'x' = the wall stands on x = p and runs along z (a..b); 'z' = on z = p, along x. */
  o: Axis;
  p: number;
  /** Which way is out of the room, along the wall's normal axis. */
  s: 1 | -1;
  a: number;
  b: number;
  /** Wall thickness, out from the room's face. */
  d: number;
}

interface Cut {
  a: number;
  b: number;
  kind: 'open' | 'door' | 'win';
  door?: PlanDoor;
}

const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0);

function roomEdges(r: PlanRoom): Edge[] {
  return [
    { room: r, o: 'x', p: r.x1, s: 1, a: r.z0, b: r.z1, d: 0.15 },
    { room: r, o: 'x', p: r.x0, s: -1, a: r.z0, b: r.z1, d: 0.15 },
    { room: r, o: 'z', p: r.z0, s: -1, a: r.x0, b: r.x1, d: 0.15 },
    { room: r, o: 'z', p: r.z1, s: 1, a: r.x0, b: r.x1, d: 0.15 },
  ];
}

/** The outer wall's segments, as lines on x or z. */
const OUTER: { o: Axis; p: number; a: number; b: number }[] = OUTLINE.map(([x0, z0], i) => {
  const [x1, z1] = OUTLINE[(i + 1) % OUTLINE.length];
  return x0 === x1 ? { o: 'x' as Axis, p: x0, a: Math.min(z0, z1), b: Math.max(z0, z1) } : { o: 'z' as Axis, p: z0, a: Math.min(x0, x1), b: Math.max(x0, x1) };
});

/**
 * How thick the wall beyond a room's side is: up to the next room or the outer wall's face. The outer wall where a
 * room's side lies on the outline itself (the west corridor's south end) gets 0.25 m outward.
 */
function edgeDepth(e: Edge, rooms: PlanRoom[]): number {
  let d = Infinity;
  for (const g of OUTER) {
    if (g.o !== e.o || overlap(g.a, g.b, e.a, e.b) <= 0.05) continue;
    const gap = (g.p - e.p) * e.s;
    if (gap < -0.01 || gap > 0.35) continue;
    d = Math.min(d, gap < 0.05 ? 0.25 : gap);
  }
  for (const q of rooms) {
    if (q === e.room || WALK.has(q.kind) || q.kind === 'wall' || q.kind === 'booth') continue;
    const near = e.o === 'x' ? (e.s > 0 ? q.x0 : q.x1) : e.s > 0 ? q.z0 : q.z1;
    const span = e.o === 'x' ? overlap(q.z0, q.z1, e.a, e.b) : overlap(q.x0, q.x1, e.a, e.b);
    const gap = (near - e.p) * e.s;
    if (span > 0.05 && gap > 0.02 && gap < 0.35) d = Math.min(d, gap);
  }
  return d === Infinity ? 0.15 : d;
}

// ------------------------------------------------------------------ the build

export function buildTenement(opts: {
  floors: FloorId[];
  shadows?: boolean;
  stair?: boolean;
  /** Both lifts out of order (design v2.6 7; a chapter's data decides: contents.ts). Default true: out in every chapter so far. */
  liftsOut?: boolean;
  /** Which doors stand open (units.ts): a locked unit gets a dark backing behind its door, an open one none. */
  doors?: DoorTable;
  /** Daylight behind the corridor's, the stairwell's and the entrance's glass (CHAPTER 02 ACT 04). */
  day?: boolean;
  /** B1's workshop and electrical room built (basement.ts). */
  basement?: boolean;
  /** The unit whose door opens on its chain. */
  ajar?: string;
  /** Storeys whose breaker is down: their corridor tubes are dead (the stairwell is on its own breaker). */
  dark?: FloorId[];
  /** 307 stands behind its door (flat307.ts), with a door of its own: neither the door nor the dark behind it is built. */
  flat?: boolean;
}): TenementBuild {
  const liftsOut = opts.liftsOut ?? true;
  const L = new LevelBuilder();
  L.castShadows = opts.shadows ?? true;
  const floors: Partial<Record<FloorId, THREE.Group>> = {};
  const anchors: Record<string, THREE.Object3D> = {};
  const doors: TenementDoor[] = [];
  const units: Record<string, string> = {};
  let chained: Chained | null = null;
  const flickers: { m: THREE.MeshBasicMaterial; light: THREE.PointLight | null; base: number; seed: number; k: number }[] = [];
  /** B1's long corridor, one entry a lamp (`hall`). A burning tube is one of `hallTubes`, drawn together. */
  const hallLamps: { x: number; set(k: number): void }[] = [];
  const hallTubes: { at: THREE.Matrix4; light: THREE.PointLight | null; base: number }[] = [];

  // ---- materials
  const tex = (t: THREE.Texture) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 1);
    return t;
  };
  const M = {
    corrUpper: L.mat({ map: paintTex(L, '#8a8a7e', 11), roughness: 0.92 }),
    corrLower: L.mat({ map: paintTex(L, '#4d5a52', 12, 1.4), roughness: 0.85 }),
    lobbyUpper: L.mat({ map: paintTex(L, '#7d7f72', 13), roughness: 0.92 }),
    lobbyLower: L.mat({ map: tex(tileTexture(1, 1, 9)), roughness: 0.55 }),
    b1Upper: L.mat({ map: tex(concreteTexture(1, 1, 31)), roughness: 0.96 }),
    b1Lower: L.mat({ map: paintTex(L, '#55524c', 14, 1.6), roughness: 0.9 }),
    rail: L.mat({ color: 0x2f2a24, roughness: 0.7 }),
    corrFloor: L.mat({ map: tex(floorTexture(1, 1, 21)), roughness: 0.7 }),
    lobbyFloor: L.mat({ map: terrazzoTex(L), roughness: 0.45 }),
    b1Floor: L.mat({ map: tex(concreteTexture(1, 1, 7)), roughness: 0.95 }),
    ceil: L.mat({ map: paintTex(L, '#5a5c55', 15, 0.8), roughness: 1 }),
    b1Ceil: L.mat({ map: tex(concreteTexture(1, 1, 41)), roughness: 1 }),
    casing: L.mat({ color: 0x3a3631, roughness: 0.6 }),
    unitDoor: L.mat({ color: 0x4a4f4b, roughness: 0.55, metalness: 0.35 }),
    b1Door: L.mat({ color: 0x3e4850, roughness: 0.6, metalness: 0.35 }),
    officeDoor: L.mat({ color: 0x5a4936, roughness: 0.7 }),
    fireDoor: L.mat({ color: 0x5b2f26, roughness: 0.6, metalness: 0.3 }),
    stairDoor: L.mat({ color: 0x5e605c, roughness: 0.55, metalness: 0.35 }),
    steel: L.mat({ color: 0xa2a5a7, roughness: 0.38, metalness: 0.55 }),
    darkSteel: L.mat({ color: 0x2a2c2d, roughness: 0.45, metalness: 0.6 }),
    handle: L.mat({ color: 0x8d8a82, roughness: 0.3, metalness: 0.8 }),
    wired: L.mat({ color: 0x2b3438, roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.55 }),
    nightGlass: opts.day
      ? L.mat({ color: 0x59636a, roughness: 0.2, emissive: 0xb9c6cd, emissiveIntensity: 0.85 })
      : L.mat({ color: 0x0a0f16, roughness: 0.12, metalness: 0.55, emissive: 0x0b1424, emissiveIntensity: 0.6 }),
    frame: L.mat({ color: 0x2c2e2c, roughness: 0.5, metalness: 0.5 }),
    alu: L.mat({ color: 0x6f7270, roughness: 0.4, metalness: 0.6 }),
    housing: L.mat({ color: 0xbdbcb4, roughness: 0.6 }),
    pipe: L.mat({ color: 0x4b4d4a, roughness: 0.55, metalness: 0.5 }),
    pipeRed: L.mat({ color: 0x6a2a22, roughness: 0.6, metalness: 0.3 }),
    rod: L.mat({ color: 0x222222, roughness: 0.5, metalness: 0.6 }),
    signBack: L.mat({ color: 0x15402f, roughness: 0.6 }),
  };
  const tubeOn = L.track(new THREE.MeshBasicMaterial({ color: 0xeef1e4 }));
  const tubeOff = L.track(new THREE.MeshBasicMaterial({ color: 0x3a3b36 }));
  const plates = new Map<string, THREE.MeshStandardMaterial>();
  const plateMat = (text: string, bg?: string, fg?: string) => {
    const key = `${text}|${bg}|${fg}`;
    let m = plates.get(key);
    if (!m) {
      m = L.mat({ map: plateTex(L, text, bg, fg), roughness: 0.6 });
      plates.set(key, m);
    }
    return m;
  };
  /** The lifts' out-of-order notice: a sheet of copier paper, "OUT OF ORDER" in black marker, two strips of tape. */
  const liftNoteMat = L.mat({
    roughness: 0.9,
    map: canvasTex(L, 256, 362, (c) => {
      const r = rng(31);
      c.fillStyle = '#e4dfd0';
      c.fillRect(0, 0, 256, 362);
      for (let i = 0; i < 500; i++) {
        c.fillStyle = `rgba(60,50,30,${r() * 0.05})`;
        c.fillRect(r() * 256, r() * 362, 2, 2);
      }
      c.save();
      c.translate(128, 170);
      c.rotate(-0.06);
      c.fillStyle = '#111';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      // as large as fits the sheet's width (the marker font may not be loaded yet: then the fallback, also fitted)
      let size = 80;
      c.font = `700 ${size}px "Nanum Brush Script", "Arial Black", sans-serif`;
      while (Math.max(c.measureText('OUT OF').width, c.measureText('ORDER').width) > 210 && size > 30) {
        size -= 2;
        c.font = `700 ${size}px "Nanum Brush Script", "Arial Black", sans-serif`;
      }
      c.fillText('OUT OF', 0, -42);
      c.fillText('ORDER', 4, 40);
      c.restore();
      // tape across the top corners, a little yellowed
      c.fillStyle = 'rgba(214,204,160,0.75)';
      for (const [x, ang] of [
        [26, -0.5],
        [230, 0.5],
      ] as const) {
        c.save();
        c.translate(x, 18);
        c.rotate(ang);
        c.fillRect(-34, -10, 68, 20);
        c.restore();
      }
    }),
  });

  // ---- small builders
  const band = (f: FloorId, minX: number, maxX: number, minZ: number, maxZ: number): Collider => {
    const y = LEVELS[f];
    return { minX, maxX, minZ, maxZ, yMin: y - 0.05, yMax: y + WALL_H - 0.05 };
  };
  const box = (
    f: FloorId,
    min: [number, number, number],
    max: [number, number, number],
    mat: THREE.Material,
    o: { collide?: boolean; tile?: number; shadow?: boolean; parent?: THREE.Object3D } = {},
  ): THREE.Mesh => {
    const m = L.box(min, max, mat, { parent: o.parent ?? floors[f], shadow: o.shadow ?? false });
    if (o.tile) worldUVBox(m.geometry, min, max, o.tile);
    if (o.collide) L.colliders.push(band(f, min[0], max[0], min[2], max[2]));
    return m;
  };
  const flat = (f: FloorId, x0: number, z0: number, x1: number, z1: number, y: number, mat: THREE.Material, tile: number, down = false) => {
    const m = L.plane(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), y, mat, down);
    worldUVPlane(m.geometry, Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), tile);
    floors[f]!.add(m);
    return m;
  };
  /** A flat picture (a plate, a sign face) facing along +/-x or +/-z. */
  const picture = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    mat: THREE.Material,
    pos: [number, number, number],
    facing: 'x+' | 'x-' | 'z+' | 'z-',
  ): THREE.Mesh => {
    const m = new THREE.Mesh(L.track(new THREE.PlaneGeometry(w, h)), mat);
    m.position.set(...pos);
    m.rotation.y = { 'z+': 0, 'z-': Math.PI, 'x+': Math.PI / 2, 'x-': -Math.PI / 2 }[facing];
    parent.add(m);
    return m;
  };
  /** Box on a wall line: u0..u1 along the wall, n0..n1 across it, h0..h1 above the floor. */
  const onLine = (f: FloorId, o: Axis, u0: number, u1: number, n0: number, n1: number, h0: number, h1: number, mat: THREE.Material, extra: { collide?: boolean; tile?: number; shadow?: boolean } = {}) => {
    const y = LEVELS[f];
    const [na, nb] = [Math.min(n0, n1), Math.max(n0, n1)];
    return o === 'x'
      ? box(f, [na, y + h0, Math.min(u0, u1)], [nb, y + h1, Math.max(u0, u1)], mat, extra)
      : box(f, [Math.min(u0, u1), y + h0, na], [Math.max(u0, u1), y + h1, nb], mat, extra);
  };

  // ---- one door (leaf or leaves, casing, plate, threshold, collider)
  interface DoorSpec {
    f: FloorId;
    door: PlanDoor;
    /** Wall: from n0 (the walkable face) out to n1. */
    n0: number;
    n1: number;
    /** World direction (along the wall's normal axis) of the walkable side; 0 = both sides walkable. */
    walk: 1 | -1 | 0;
    floorMat: THREE.Material;
    plate?: string;
  }
  const makeDoor = (s: DoorSpec) => {
    const { f, door } = s;
    const y = LEVELS[f];
    const o = door.o;
    const c = (s.n0 + s.n1) / 2;
    const h = door.kind === 'main' ? MAIN_H : DOOR_H;
    const w = door.b - door.a;
    const name = `DOOR_${f}_${door.id}`;
    const pt = (u: number, n: number, yy: number) => (o === 'x' ? new THREE.Vector3(n, yy, u) : new THREE.Vector3(u, yy, n));
    // threshold under the opening
    if (o === 'x') flat(f, Math.min(s.n0, s.n1), door.a, Math.max(s.n0, s.n1), door.b, y + 0.002, s.floorMat, 1.2);
    else flat(f, door.a, Math.min(s.n0, s.n1), door.b, Math.max(s.n0, s.n1), y + 0.002, s.floorMat, 1.2);
    // casing on each walkable face: two jambs and a head, 6 cm wide, 2 cm proud
    const faces = s.walk === 0 ? [s.n0, s.n1] : [s.n0];
    for (const fn of faces) {
      const out = s.walk === 0 ? (fn === s.n0 ? -Math.sign(s.n1 - s.n0) : Math.sign(s.n1 - s.n0)) : -Math.sign(s.n1 - s.n0);
      const n1 = fn + out * 0.02;
      const mat = door.kind === 'elev' ? M.steel : M.casing;
      onLine(f, o, door.a - 0.06, door.a, fn, n1, 0, h + 0.06, mat);
      onLine(f, o, door.b, door.b + 0.06, fn, n1, 0, h + 0.06, mat);
      onLine(f, o, door.a, door.b, fn, n1, h, h + 0.06, mat);
    }
    // leaves: built along local +x from the hinge, thickness along local z; the group turns them onto the wall
    const turn = o === 'z' ? 0 : -Math.PI / 2;
    // local z toward the walkable side (o 'x': local +z is world -x)
    const localWalk0 = s.walk === 0 ? 1 : o === 'z' ? s.walk : -s.walk;
    const leaves: TenementDoor['leaves'] = [];
    const leafMat =
      door.kind === 'fire'
        ? M.fireDoor
        : door.kind === 'stair'
          ? M.stairDoor
          : door.kind === 'elev'
            ? M.steel
            : door.kind === 'locked' || door.kind === 'staff'
              ? f === 'B1'
                ? M.b1Door
                : M.officeDoor
              : f === 'B1' || door.kind === 'svc' || door.kind === 'rear'
                ? M.b1Door
                : M.unitDoor;
    const T = 0.045;
    // a hung door (2026-12-20): a jamb lining J thick inside the opening, the leaf 4 mm clear of it all round, its
    // hinge axis at the lining's corner on the face it opens toward, a stop strip behind it, three hinges. The
    // aluminium entrance door and the lift doors keep their own build. Colliders are unchanged.
    const hung = door.kind !== 'main' && door.kind !== 'elev';
    const J = hung ? 0.03 : 0;
    const GAP = 0.004;
    const into = Math.sign(s.n1 - s.n0) || 1; // world direction from the walkable face into the wall
    if (hung) {
      const [na, nb] = [Math.min(s.n0, s.n1), Math.max(s.n0, s.n1)];
      onLine(f, o, door.a, door.a + J, na, nb, 0, h, M.casing);
      onLine(f, o, door.b - J, door.b, na, nb, 0, h, M.casing);
      onLine(f, o, door.a, door.b, na, nb, h - J, h, M.casing);
    }
    const leafH = h - J - GAP;
    const double = (door.kind === 'main' || door.kind === 'fire' || door.kind === 'elev') && door.b - door.a > 1.5;
    const addLeaf = (hingeU: number, len: number, flip: boolean, dir: number) => {
      // a flipped leaf is turned half round: its local z (toward the walkable side) points the other way
      const localWalk = flip ? -localWalk0 : localWalk0;
      const g = new THREE.Group();
      g.name = name;
      const base = turn + (flip ? Math.PI : 0);
      // which face of the wall the leaf swings out of: its length's direction once open, along the wall's normal
      const th = base + dir * (Math.PI / 2);
      const openN = o === 'z' ? -Math.sin(th) : Math.cos(th);
      const face = Math.sign(openN) === -into ? s.n0 : s.n1; // n0 = the walkable face
      const back = face === s.n0 ? into : -into; // from that face into the wall
      const pivotN = hung ? face + back * (T / 2 + GAP) : c;
      g.position.copy(pt(hingeU, pivotN, y));
      // where the hinge stood before (the wall's middle: propOpen's collider keeps to it), and the hinge for a leaf
      // wedged open the other way (propOpen turns it away from the walkable side)
      g.userData.pos0 = pt(hingeU, c, y);
      const otherFace = face === s.n0 ? s.n1 : s.n0;
      g.userData.posProp = hung ? pt(hingeU, otherFace - back * (T / 2 + GAP), y) : g.position.clone();
      g.rotation.y = base;
      floors[f]!.add(g);
      const lw = len - 0.008;
      if (hung) {
        // the stop: a strip on the lining just behind the shut leaf (both jambs and the head)
        const s0 = pivotN + back * (T / 2 + GAP);
        const s1 = s0 + back * 0.02;
        onLine(f, o, door.a + J, door.a + J + 0.015, s0, s1, 0, h - J, M.casing);
        onLine(f, o, door.b - J - 0.015, door.b - J, s0, s1, 0, h - J, M.casing);
        onLine(f, o, door.a + J, door.b - J, s0, s1, h - J - 0.015, h - J, M.casing);
        // three hinges whose knuckles sit on the axis the leaf turns about (the group's origin), wide enough to show
        // on both faces (2026-12-20: they were on one face, off the axis)
        for (const hy of [0.25, leafH / 2, leafH - 0.25]) {
          const k = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 10)), M.handle);
          k.position.set(0, hy, 0);
          g.add(k);
        }
        // a double leaf: the first carries a strip over the meeting edge on its stop side, so the 4 mm between the
        // two leaves never shows the far side
        if (double && !flip && door.kind === 'fire') L.box([lw - 0.02, 0.01, dir * (T / 2)], [lw + 0.03, leafH - 0.01, dir * (T / 2 + 0.012)], M.casing, { parent: g, shadow: false });
      }
      if (door.kind === 'main') {
        // aluminium stiles and rails round a tall pane
        L.box([0, 0, -T / 2], [0.07, h - 0.01, T / 2], M.alu, { parent: g, shadow: false });
        L.box([lw - 0.07, 0, -T / 2], [lw, h - 0.01, T / 2], M.alu, { parent: g, shadow: false });
        L.box([0.07, 0, -T / 2], [lw - 0.07, 0.22, T / 2], M.alu, { parent: g, shadow: false });
        L.box([0.07, h - 0.09, -T / 2], [lw - 0.07, h - 0.01, T / 2], M.alu, { parent: g, shadow: false });
        L.box([0.07, 0.22, -0.006], [lw - 0.07, h - 0.09, 0.006], M.nightGlass, { parent: g, shadow: false });
        L.box([lw - 0.14, 0.95, -T / 2 - 0.05], [lw - 0.11, 1.35, T / 2 + 0.05], M.handle, { parent: g, shadow: false });
        // the meeting edge: an aluminium strip on the first leaf over the second (2026-12-20)
        if (!flip) L.box([lw - 0.02, 0, T / 2], [lw + 0.03, h - 0.01, T / 2 + 0.01], M.alu, { parent: g, shadow: false });
      } else if (door.kind === 'elev') {
        L.box([0, 0, -0.02], [lw, h - 0.005, 0.02], M.steel, { parent: g, shadow: false });
        // the meeting edge: the first leaf's lip runs 3 cm over the second on both faces, so the seam never opens
        // onto the shaft (2026-12-20)
        if (!flip) for (const zz of [1, -1]) L.box([lw - 0.015, 0, Math.min(zz * 0.02, zz * 0.026)], [lw + 0.03, h - 0.005, Math.max(zz * 0.02, zz * 0.026)], M.steel, { parent: g, shadow: false });
      } else {
        L.box([0, 0.005, -T / 2], [lw, hung ? leafH : h - 0.008, T / 2], leafMat, { parent: g, shadow: true });
        const hz = localWalk * (T / 2 + 0.03);
        // lever handle (both faces) on the side away from the hinge
        for (const zz of [hz, -hz]) L.box([lw - 0.17, 1.0, Math.min(zz, zz * 0.4)], [lw - 0.05, 1.03, Math.max(zz, zz * 0.4)], M.handle, { parent: g, shadow: false });
        if (door.kind === 'fire' || door.kind === 'stair') {
          // wired-glass vision panel
          L.box([lw * 0.3, 1.25, -T / 2 - 0.005], [lw * 0.7, 1.75, T / 2 + 0.005], M.wired, { parent: g, shadow: false });
        }
        if (door.kind === 'rear' || door.kind === 'fire') {
          // push bar on the walkable face(s)
          for (const zz of door.kind === 'fire' ? [1, -1] : [localWalk]) L.box([0.12, 0.98, zz * (T / 2)], [lw - 0.12, 1.04, zz * (T / 2 + 0.05)], M.handle, { parent: g, shadow: false });
        }
        if (door.kind === 'unit' && f !== 'B1') {
          // peephole
          const pz = localWalk * (T / 2 + 0.004);
          L.box([lw / 2 - 0.012, 1.5, Math.min(0, pz)], [lw / 2 + 0.012, 1.524, Math.max(0, pz)], M.handle, { parent: g, shadow: false });
        }
        if (s.plate) {
          const pw = Math.min(0.26, s.plate.length * 0.045 + 0.08);
          picture(g, pw, 0.09, plateMat(s.plate), [lw / 2, 1.62, localWalk * (T / 2 + 0.003)], localWalk > 0 ? 'z+' : 'z-');
        }
      }
      leaves.push({ g, base, dir });
    };
    // inside the lining, 4 mm clear of it (and of each other, a double door)
    const [ha, hb, cw] = hung ? [door.a + J + GAP, door.b - J - GAP, w - 2 * J - 2 * GAP] : [door.a, door.b, w];
    if (double) {
      addLeaf(ha, hung ? (cw - GAP) / 2 + 0.008 : w / 2, false, 1);
      addLeaf(hb, hung ? (cw - GAP) / 2 + 0.008 : w / 2, true, -1);
    } else if (door.kind === 'stair') {
      // stair doors hang on their west jamb (high x): open, the leaf lies back against the short wall west of the
      // door, clear of the landing and of the way to the flights
      addLeaf(hb, cw + (hung ? 0.008 : 0), true, -1);
    } else addLeaf(ha, cw + (hung ? 0.008 : 0), false, 1);
    // over a hung door: a block in the wall's thickness, 5 mm inside both faces, from the head to 0.9 m up. Where a
    // wall stands over the door it is hidden in it; where none does (the 1F stair door) it closes the hole that
    // showed past the shut door (2026-12-20)
    if (hung) {
      const [na, nb] = [Math.min(s.n0, s.n1), Math.max(s.n0, s.n1)];
      onLine(f, o, door.a, door.b, na + 0.005, nb - 0.005, h, h + 0.8, M.casing);
    }
    // a lift: the shaft behind its doors, dark steel, so the seam and the door's edges never show empty space
    if (door.kind === 'elev') onLine(f, o, door.a - 0.05, door.b + 0.05, s.n1 + into * 0.08, s.n1 + into * 0.5, 0, h + 0.05, M.darkSteel);
    // a unit (its number on the plate, 1F-4F): an anchor on the corridor side for the locked door's check, and while
    // it is locked a dark backing just beyond the door (no room is built behind it), so no gap ever shows empty space
    if (door.kind === 'unit' && f !== 'B1' && s.plate && /^\d{3}$/.test(s.plate)) {
      units[s.plate] = `${f}:${door.id}`;
      const mid = (door.a + door.b) / 2;
      const a = L.proxy(o === 'x' ? [s.n0 - into * 0.06, y + 1.05, mid] : [mid, y + 1.05, s.n0 - into * 0.06], o === 'x' ? [0.1, 2.1, w] : [w, 2.1, 0.1]);
      floors[f]!.add(a);
      anchors[`unit:${s.plate}`] = a;
      if (opts.ajar === s.plate && o === 'x') chained = chainDoor(f, door, s.n0, s.n1, leaves[0].g, leaves[0].base, leaves[0].dir);
      else if (doorState(opts.doors, s.plate) === 'locked') onLine(f, o, door.a - 0.05, door.b + 0.05, s.n1 + into * 0.03, s.n1 + into * 0.3, 0, h + 0.05, M.darkSteel);
    }
    // closed: its collider fills the opening through the wall
    const col = o === 'x' ? band(f, Math.min(s.n0, s.n1), Math.max(s.n0, s.n1), door.a, door.b) : band(f, door.a, door.b, Math.min(s.n0, s.n1), Math.max(s.n0, s.n1));
    L.colliders.push(col);
    const d: TenementDoor = {
      id: `${f}:${door.id}`,
      floor: f,
      kind: door.kind,
      operable: door.kind === 'fire',
      open: false,
      t: 0,
      center: pt((door.a + door.b) / 2, c, y + 1.05),
      leaves,
      collider: col,
    };
    doors.push(d);
    return d;
  };

  /** Beyond a unit's door in an x wall: a dark hall no one is seen in, the chain, the notebook handed out. */
  const chainDoor = (f: FloorId, door: PlanDoor, n0: number, n1: number, leaf: THREE.Group, base: number, dir: number): Chained => {
    const y = LEVELS[f];
    const into = Math.sign(n1 - n0) || 1;
    const dark = L.track(new THREE.MeshBasicMaterial({ color: 0x030303 }));
    const far = n1 + into * 1.15;
    onLine(f, 'x', door.a - 0.1, door.b + 0.1, far, far + into * 0.05, 0, DOOR_H + 0.05, dark);
    for (const u of [door.a - 0.1, door.b + 0.05]) onLine(f, 'x', u, u + 0.05, n1, far, 0, DOOR_H + 0.05, dark);
    onLine(f, 'x', door.a - 0.1, door.b + 0.1, n1, far, DOOR_H, DOOR_H + 0.05, dark);
    onLine(f, 'x', door.a - 0.1, door.b + 0.1, n1, far, 0.004, 0.008, dark);
    // it opens inward, as far as the chain lets it
    const OPEN = 0.34;
    const W = door.b - door.a - 0.07;
    // the chain: links from the jamb to the leaf's edge, laid anew as it opens
    const links = new THREE.Group();
    links.name = `ANIM_CHAIN_${door.id}`;
    floors[f]!.add(links);
    const brass = L.mat({ color: 0xb08a48, roughness: 0.35, metalness: 0.7 });
    const link = L.track(new THREE.TorusGeometry(0.0085, 0.0022, 6, 12));
    link.scale(1.35, 1, 1);
    const N = 17;
    for (let i = 0; i < N; i++) links.add(new THREE.Mesh(link, brass));
    const slide = L.box([W - 0.1, 1.26, -into * 0.0 - 0.034], [W - 0.012, 1.285, -0.0225], brass, { parent: leaf, shadow: false });
    slide.name = 'ANIM_SLIDE';
    const from = new THREE.Vector3(n1 - into * 0.012, y + 1.3, door.b - 0.034);
    const book = new THREE.Group();
    book.name = 'PROP_NOTEBOOK';
    book.visible = false;
    book.position.set(n0 + into * 0.05, y + 1.13, door.b - 0.115);
    book.rotation.set(0, 0.28 * into, -0.12 * into);
    floors[f]!.add(book);
    const cover = L.mat({ color: 0x5b2a2c, roughness: 0.75 });
    const paper = L.mat({ color: 0xd9d3c0, roughness: 0.95 });
    L.box([-0.105, -0.007, -0.074], [0.105, 0.007, 0.07], paper, { parent: book, shadow: false });
    L.box([-0.108, 0.007, -0.076], [0.108, 0.0095, 0.074], cover, { parent: book, shadow: true });
    L.box([-0.108, -0.0095, -0.076], [0.108, -0.007, 0.074], cover, { parent: book, shadow: false });
    L.box([-0.108, -0.0095, 0.07], [0.108, 0.0095, 0.0755], cover, { parent: book, shadow: false });
    const label = L.box([-0.05, 0.0095, -0.03], [0.05, 0.0102, 0.03], paper, { parent: book, shadow: false });
    label.userData.noRay = true;
    anchors.notebook = L.proxy([n0 - into * 0.06, y + 1.16, door.b - 0.115], [0.36, 0.34, 0.34]); // out before the door's own
    floors[f]!.add(anchors.notebook);
    const at = new THREE.Vector3();
    const set = (k: number) => {
      const turn = dir * OPEN * k;
      leaf.rotation.y = base + turn;
      leaf.updateMatrix();
      const end = new THREE.Vector3(W - 0.02, 1.27, -0.03).applyMatrix4(leaf.matrix);
      const sag = 0.018 + 0.05 * (1 - k);
      links.children.forEach((m, i) => {
        const q = (i + 0.5) / N;
        at.lerpVectors(from, end, q).setY(from.y + (end.y - from.y) * q - sag * 4 * q * (1 - q));
        m.position.copy(at);
        m.rotation.set(i % 2 ? Math.PI / 2 : 0, -Math.atan2(end.z - from.z, end.x - from.x), 0);
      });
      links.visible = k > 0.02;
    };
    set(0);
    // the peephole: the lens over its rim, the hall lamp behind it
    const lens = L.track(new THREE.MeshBasicMaterial({ color: 0xffc27a }));
    const eye = new THREE.Mesh(L.track(new THREE.CircleGeometry(0.0085, 20)), lens);
    const HX = (W + 0.008) / 2;
    eye.position.set(HX, 1.512, 0.0275);
    const halo = L.track(new THREE.MeshBasicMaterial({ map: L.track(haloTexture()), color: 0xffb060, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    const ring = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.1, 0.1)), halo);
    ring.position.set(HX, 1.512, 0.0285);
    for (const m of [eye, ring]) {
      m.userData.noRay = true;
      leaf.add(m);
    }
    const peep = (k: number) => {
      lens.color.setHex(0xffc27a).multiplyScalar(0.03 + 0.97 * k);
      halo.opacity = 0.55 * k;
    };
    return { set, book, peep };
  };

  const y0 = (f: FloorId) => LEVELS[f] + 0.002;
  // ---- one wall run along a room side, with its openings
  const wallRun = (f: FloorId, e: Edge, cuts: Cut[], upper: THREE.Material, lower: THREE.Material, floorMat: THREE.Material) => {
    const n0 = e.p;
    const n1 = e.p + e.s * e.d;
    const face = (h0: number, h1: number, u0: number, u1: number, collide: boolean) => {
      if (u1 - u0 < 0.005 || h1 - h0 < 0.005) return;
      if (h0 < BAND) onLine(f, e.o, u0, u1, n0, n1, h0, Math.min(h1, BAND), lower, { tile: 1.5, shadow: true });
      if (h1 > BAND) onLine(f, e.o, u0, u1, n0, n1, Math.max(h0, BAND), h1, upper, { tile: 2, shadow: true });
      // a thin dado rail along the band line, on the room's face
      if (h0 < BAND && h1 > BAND) onLine(f, e.o, u0, u1, n0, n0 - e.s * 0.012, BAND - 0.025, BAND + 0.015, M.rail);
      if (collide) {
        const [na, nb] = [Math.min(n0, n1), Math.max(n0, n1)];
        L.colliders.push(e.o === 'x' ? band(f, na, nb, u0, u1) : band(f, u0, u1, na, nb));
      }
    };
    cuts.sort((p, q) => p.a - q.a);
    let cur = e.a;
    for (const cut of cuts) {
      const a = Math.max(cut.a, e.a);
      const b = Math.min(cut.b, e.b);
      if (b <= cur) continue;
      face(0, WALL_H, cur, a, true);
      if (cut.kind === 'door' && cut.door) {
        const dh = cut.door.kind === 'main' ? MAIN_H : DOOR_H;
        face(dh, WALL_H, a, b, false);
        const room = PLAN[f].rooms.find((r) => r.id === cut.door!.id.slice(1));
        const label = plateFor(f, cut.door, room);
        if (opts.flat && label === '307') flat(f, n1, a, n0, b, y0(f), floorMat, 1.2);
        else makeDoor({ f, door: cut.door, n0, n1, walk: (-e.s as 1 | -1), floorMat, plate: label });
      } else if (cut.kind === 'win') {
        face(0, SILL, a, b, true);
        face(HEAD, WALL_H, a, b, false);
        windowIn(f, e, a, b);
      }
      cur = Math.max(cur, b);
    }
    face(0, WALL_H, cur, e.b, true);
  };

  /** A window in an outer wall: dark night glass near the outer face, a frame and a sill on the room's face. */
  const windowIn = (f: FloorId, e: Edge, a: number, b: number) => {
    const n0 = e.p;
    const n1 = e.p + e.s * e.d;
    const glassN = n1 - e.s * 0.05;
    onLine(f, e.o, a, b, glassN - 0.006, glassN + 0.006, SILL, HEAD, M.nightGlass);
    // mullion
    onLine(f, e.o, (a + b) / 2 - 0.02, (a + b) / 2 + 0.02, glassN - 0.03, glassN + 0.03, SILL, HEAD, M.frame);
    // frame round the opening on the room's face
    const out = n0 - e.s * 0.02;
    onLine(f, e.o, a - 0.05, a, n0, out, SILL - 0.05, HEAD + 0.05, M.frame);
    onLine(f, e.o, b, b + 0.05, n0, out, SILL - 0.05, HEAD + 0.05, M.frame);
    onLine(f, e.o, a, b, n0, out, HEAD, HEAD + 0.05, M.frame);
    // sill board, a little out into the room
    onLine(f, e.o, a - 0.05, b + 0.05, n0 - e.s * 0.06, n1 - e.s * 0.02, SILL - 0.04, SILL, M.casing);
  };

  const plateFor = (f: FloorId, d: PlanDoor, room: PlanRoom | undefined): string | undefined => {
    if (d.kind === 'stair') return f === 'B1' ? 'STAIRS B1' : `STAIRS ${f[0]}`;
    if (d.kind === 'fire' || d.kind === 'elev' || d.kind === 'main') return undefined;
    if (d.kind === 'rear') return 'EXIT';
    if (d.kind === 'staff') return 'STAFF ONLY';
    if (f === 'B1') {
      if (!room) return undefined;
      if (B1_PLATE[room.id]) return B1_PLATE[room.id];
      const m = /창고 칸 (\d+)/.exec(room.label);
      return m ? `STORAGE ${m[1]}` : undefined;
    }
    if (room?.id === 'OF') return 'OFFICE';
    return room && /^\d+$/.test(room.label) ? room.label : undefined;
  };

  // ---- ceiling lights
  const fixture = (f: FloorId, x: number, z: number, along: Axis, h: number, state: 'on' | 'dead' | 'flicker', light: boolean, power = 5, range = 8, hall = false) => {
    const y = LEVELS[f] + h;
    const [hx, hz] = along === 'x' ? [0.62, 0.09] : [0.09, 0.62];
    box(f, [x - hx, y - 0.06, z - hz], [x + hx, y, z + hz], M.housing);
    const mat = state === 'dead' ? tubeOff : state === 'on' ? tubeOn : L.track(new THREE.MeshBasicMaterial({ color: 0xeef1e4 }));
    const own = hall && state === 'on';
    const tube = own ? null : box(f, [x - hx + 0.04, y - 0.075, z - hz + 0.025], [x + hx - 0.04, y - 0.06, z + hz - 0.025], mat);
    let p: THREE.PointLight | null = null;
    if (light && state !== 'dead') {
      p = new THREE.PointLight(f === 'B1' ? 0xd9d4bd : 0xe9eee0, power, range, 1.6);
      p.position.set(x, y - 0.25, z);
      floors[f]!.add(p);
    }
    if (state === 'flicker') {
      tube!.userData.flicker = true;
      const fl = { m: mat as THREE.MeshBasicMaterial, light: p, base: power, seed: Math.random() * 100, k: 1 };
      flickers.push(fl);
      if (hall) hallLamps.push({ x, set: (k) => void (fl.k = k) });
    }
    if (own) hallTubes.push({ at: new THREE.Matrix4().makeScale(2 * hx - 0.08, 0.015, 2 * hz - 0.05).setPosition(x, y - 0.0675, z), light: p, base: power });
  };

  /** A sign hung from the ceiling on two rods; front (and back) words face along +/-x or +/-z. */
  const hangSign = (f: FloorId, x: number, z: number, hTop: number, ceil: number, facing: 'x+' | 'x-' | 'z+' | 'z-', front: string, back?: string) => {
    const y = LEVELS[f];
    const W = 1.1;
    const H = 0.27;
    const alongX = facing[0] === 'z';
    const g = new THREE.Group();
    g.position.set(x, y + hTop - H / 2, z);
    floors[f]!.add(g);
    const [bx, bz] = alongX ? [W / 2, 0.015] : [0.015, W / 2];
    L.box([-bx, -H / 2, -bz], [bx, H / 2, bz], M.signBack, { parent: g, shadow: false });
    const sgn = facing[1] === '+' ? 1 : -1;
    const off = 0.022; // 7 mm off the board (2 mm flickered at a distance)
    const opp = { 'x+': 'x-', 'x-': 'x+', 'z+': 'z-', 'z-': 'z+' } as const;
    const fm = L.mat({ map: signTex(L, front), roughness: 0.6, emissive: 0x223322, emissiveIntensity: 0.15 });
    picture(g, W - 0.02, H - 0.02, fm, alongX ? [0, 0, sgn * off] : [sgn * off, 0, 0], facing);
    if (back) {
      const bm = L.mat({ map: signTex(L, back), roughness: 0.6, emissive: 0x223322, emissiveIntensity: 0.15 });
      picture(g, W - 0.02, H - 0.02, bm, alongX ? [0, 0, -sgn * off] : [-sgn * off, 0, 0], opp[facing]);
    }
    for (const k of [-0.4, 0.4]) {
      const [rx, rz] = alongX ? [k, 0] : [0, k];
      box(f, [x + rx - 0.008, y + hTop, z + rz - 0.008], [x + rx + 0.008, y + ceil, z + rz + 0.008], M.rod);
    }
  };

  // ================================================================ storeys
  for (const f of opts.floors) {
    const g = new THREE.Group();
    g.name = `floor_${f}`;
    L.root.add(g);
    floors[f] = g;
    const y = LEVELS[f];
    const P = PLAN[f];
    const walk = P.rooms.filter((r) => WALK.has(r.kind));
    const b1 = f === 'B1';

    for (const r of walk) {
      const lobby = r.kind === 'lobby';
      const upper = b1 ? M.b1Upper : lobby ? M.lobbyUpper : M.corrUpper;
      const lower = b1 ? M.b1Lower : lobby ? M.lobbyLower : M.corrLower;
      const floorMat = b1 ? M.b1Floor : lobby ? M.lobbyFloor : M.corrFloor;
      flat(f, r.x0, r.z0, r.x1, r.z1, y, floorMat, b1 ? 2.5 : lobby ? 1.6 : 1.4);
      flat(f, r.x0, r.z0, r.x1, r.z1, y + CEIL[r.kind], b1 ? M.b1Ceil : M.ceil, 2.5, true);
      for (const e of roomEdges(r)) {
        e.d = edgeDepth(e, P.rooms);
        // the flat's wallpaper lies over the wall's far face: a thinner wall, or it is buried in it
        if (opts.flat && f === '3F' && r.id === 'W' && e.o === 'x' && e.s < 0) e.d = 0.08;
        const cuts: Cut[] = [];
        // open where another walked room carries on beyond this side
        for (const q of walk) {
          if (q === r) continue;
          const beyond =
            e.o === 'x'
              ? e.s > 0
                ? q.x0 <= e.p + 0.01 && q.x1 > e.p + 0.05
                : q.x1 >= e.p - 0.01 && q.x0 < e.p - 0.05
              : e.s > 0
                ? q.z0 <= e.p + 0.01 && q.z1 > e.p + 0.05
                : q.z1 >= e.p - 0.01 && q.z0 < e.p - 0.05;
          const [qa, qb] = e.o === 'x' ? [q.z0, q.z1] : [q.x0, q.x1];
          if (beyond && overlap(qa, qb, e.a, e.b) > 0.05) cuts.push({ a: Math.max(qa, e.a), b: Math.min(qb, e.b), kind: 'open' });
        }
        for (const d of P.doors) {
          if (d.o !== e.o) continue;
          const gap = (d.at - e.p) * e.s;
          if (gap < -0.01 || gap > e.d + 0.02 || overlap(d.a, d.b, e.a, e.b) <= 0.05) continue;
          // a door that already sits in an open stretch (none in the plan) is left out
          if (cuts.some((c) => c.kind === 'open' && overlap(c.a, c.b, d.a, d.b) > 0)) continue;
          cuts.push({ a: d.a, b: d.b, kind: 'door', door: d });
        }
        for (const w of P.windows) {
          if (w.o !== e.o) continue;
          const gap = (w.at - e.p) * e.s;
          if (gap < -0.01 || gap > e.d + 0.02 || overlap(w.a, w.b, e.a, e.b) <= 0.05) continue;
          cuts.push({ a: w.a, b: w.b, kind: 'win' });
        }
        wallRun(f, e, cuts, upper, lower, floorMat);
      }
    }

    // doors across a corridor (the fire door): a header over the opening, the leaves in it
    for (const d of P.doors) {
      if (d.o !== 'z') continue;
      const host = walk.find((r) => r.kind === 'corr' && r.z0 < d.at - 0.25 && r.z1 > d.at + 0.25 && overlap(r.x0, r.x1, d.a, d.b) > 0.05);
      if (!host) continue;
      const ceil = CEIL[host.kind];
      // the header runs 15 cm into each side wall: the corners over the casing showed a crack (2026-12-20)
      onLine(f, 'z', host.x0 - 0.15, host.x1 + 0.15, d.at - 0.07, d.at + 0.07, DOOR_H, ceil, b1 ? M.b1Upper : M.corrUpper, { tile: 2 });
      // a single door narrower than the corridor (2F~4F, as CHAPTER 01 showed it): wall either side of it
      for (const [a, b] of [[host.x0, d.a], [d.b, host.x1]] as const) {
        if (b - a < 0.05) continue;
        onLine(f, 'z', a, b, d.at - 0.07, d.at + 0.07, 0, BAND, b1 ? M.b1Lower : M.corrLower, { tile: 1.5, collide: true, shadow: true });
        onLine(f, 'z', a, b, d.at - 0.07, d.at + 0.07, BAND, DOOR_H, b1 ? M.b1Upper : M.corrUpper, { tile: 2, shadow: true });
      }
      makeDoor({ f, door: d, n0: d.at - 0.07, n1: d.at + 0.07, walk: 0, floorMat: b1 ? M.b1Floor : M.corrFloor });
    }

    // 'wall' pieces of the plan (1F: the lobby's north wall either side of the way to the lifts)
    for (const r of P.rooms.filter((q) => q.kind === 'wall')) {
      onLine(f, 'x', r.z0, r.z1, r.x0, r.x1, 0, BAND, M.lobbyLower, { tile: 1.5, collide: true, shadow: true });
      onLine(f, 'x', r.z0, r.z1, r.x0, r.x1, BAND, WALL_H, M.lobbyUpper, { tile: 2, shadow: true });
    }

    // ---- the lift fronts: brushed steel doors, frames, floor indicators, one call button between them (STEP 7 runs them)
    const indTex = (label: string) =>
      canvasTex(L, 128, 64, (c) => {
        c.fillStyle = '#060606';
        c.fillRect(0, 0, 128, 64);
        c.fillStyle = '#ff9a2e';
        c.font = '700 44px "IBM Plex Mono", monospace';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(label, 64, 34);
      });
    const here = f === 'B1' ? 'B1' : f[0];
    // out of order: the indicators are dark glass with nothing lit behind them
    const indMat = liftsOut ? L.mat({ color: 0x0a0b0b, roughness: 0.25, metalness: 0.1 }) : L.track(new THREE.MeshBasicMaterial({ map: indTex(here) }));
    for (const lift of LIFTS) {
      const cx = (lift.doorX0 + lift.doorX1) / 2;
      box(f, [cx - 0.2, y + 2.24, 21.17], [cx + 0.2, y + 2.4, 21.2], M.darkSteel);
      picture(floors[f]!, 0.17, 0.085, indMat, [cx, y + 2.32, 21.168], 'z-');
      if (liftsOut) {
        // the notice: an A4 sheet in marker, taped across the left leaf at eye height (the leaf's face is z 21.255)
        const px = Math.max(lift.doorX0, lift.doorX1) - 0.24;
        const note = picture(floors[f]!, 0.21, 0.297, liftNoteMat, [px, y + 1.5, 21.249], 'z-');
        note.rotation.z = lift.id === 'EV' ? 0.05 : -0.035;
        const a = L.proxy([px, y + 1.5, 21.245], [0.24, 0.33, 0.02]);
        floors[f]!.add(a);
        anchors[`liftNote:${f}:${lift.id}`] = a;
      }
    }
    {
      // the call button plate, between the two lift doors
      const bx = LIFT.callX;
      box(f, [bx - 0.055, y + 0.98, 21.18], [bx + 0.055, y + 1.24, 21.2], M.steel);
      const btn = L.track(new THREE.MeshBasicMaterial({ color: 0x6b6a62 }));
      if (f !== '4F') box(f, [bx - 0.022, y + 1.13, 21.17], [bx + 0.022, y + 1.174, 21.18], btn);
      if (f !== 'B1') box(f, [bx - 0.022, y + 1.046, 21.17], [bx + 0.022, y + 1.09, 21.18], btn);
      const a = L.proxy([bx, y + 1.11, 21.165], [0.14, 0.3, 0.04]);
      floors[f]!.add(a);
      anchors[`liftCall:${f}`] = a;
    }
    // the floor's number, big, on the wall between the stair door and the first lift
    picture(floors[f]!, 0.5, 0.36, plateMat(here, '#1d2422', '#d9dccf'), [-11.75, y + 1.62, 21.195], 'z-');

    // ---- signs (design: arrows point the real way from where they are read)
    hangSign(f, 0, 18.5, 2.42, 2.7, 'z-', 'ELEVATOR · STAIRS →', 'ELEVATOR · STAIRS ←');
    hangSign(f, -36.5, 20.3, 2.42, 2.7, 'x-', 'ELEVATOR · STAIRS ↑');

    // ---- lights along the corridors (every 4 m; every other one carries a light)
    for (const r of walk.filter((q) => q.kind === 'corr')) {
      const alongZ = r.z1 - r.z0 > r.x1 - r.x0;
      const len = alongZ ? r.z1 - r.z0 : r.x1 - r.x0;
      const n = Math.max(1, Math.round(len / 4));
      for (let i = 0; i < n; i++) {
        const u = (alongZ ? r.z0 : r.x1) + (alongZ ? 1 : -1) * (len * (i + 0.5)) / n;
        const [x, z] = alongZ ? [(r.x0 + r.x1) / 2, u] : [u, (r.z0 + r.z1) / 2];
        // B1: one dead and one failing tube on each corridor
        const state = opts.dark?.includes(f) || (b1 && i === 2) ? 'dead' : b1 && i === n - 2 ? 'flicker' : 'on';
        fixture(f, x, z, alongZ ? 'z' : 'x', CEIL.corr, state, i % 2 === 0 || state === 'flicker', b1 ? 4.2 : 4.5, b1 ? 8.5 : 8, b1 && !!opts.basement && r.id === 'E');
      }
    }
    if (b1 && hallTubes.length) {
      const tubes = new THREE.InstancedMesh(L.track(new THREE.BoxGeometry(1, 1, 1)), L.track(new THREE.MeshBasicMaterial()), hallTubes.length);
      L.track({ dispose: () => tubes.dispose() });
      tubes.userData.noRay = true;
      const lit = new THREE.Color(0xeef1e4);
      const col = new THREE.Color();
      hallTubes.forEach((q, i) => {
        tubes.setMatrixAt(i, q.at);
        tubes.setColorAt(i, lit);
        hallLamps.push({
          x: q.at.elements[12],
          set(k) {
            tubes.setColorAt(i, col.copy(lit).multiplyScalar(0.06 + 0.94 * k));
            tubes.instanceColor!.needsUpdate = true;
            if (q.light) q.light.intensity = q.base * k;
          },
        });
      });
      floors[f]!.add(tubes);
      hallLamps.sort((p, q) => p.x - q.x);
    }

    // ---- B1: pipes along the corridor ceilings
    if (b1) {
      const pipe = (x0: number, z0: number, x1: number, z1: number, yy: number, r: number, mat: THREE.Material) => {
        const len = Math.hypot(x1 - x0, z1 - z0);
        const m = new THREE.Mesh(L.track(new THREE.CylinderGeometry(r, r, len, 12)), mat);
        m.position.set((x0 + x1) / 2, y + yy, (z0 + z1) / 2);
        m.rotation.set(x0 === x1 ? Math.PI / 2 : 0, 0, x0 === x1 ? 0 : Math.PI / 2);
        floors[f]!.add(m);
      };
      pipe(0.85, -1, 0.85, 27.35, 2.56, 0.06, M.pipe);
      pipe(0.65, -1, 0.65, 27.35, 2.58, 0.035, M.pipeRed);
      pipe(-1.1, 21.0, -50.65, 21.0, 2.56, 0.06, M.pipe);
      pipe(-1.1, 20.82, -50.65, 20.82, 2.58, 0.035, M.pipeRed);
    }

    if (f === '1F') buildLobby(f);
  }
  const basement = !__DEMO__ && opts.basement && floors.B1 ? buildBasement({ L, g: floors.B1, anchors, box, flat, picture, fixture, band }) : null;
  const stair = opts.stair ? buildStair() : null;

  // ================================================================ 1F: lobby furniture, booth, main and back doors
  function buildLobby(f: FloorId): void {
    const y = LEVELS[f];
    const g = floors[f]!;
    // the header over the way from the lobby to the lifts (the lobby ceiling 2.8 meets the corridor's 2.7)
    box(f, [-17.55, y + 2.5, 19.25], [-8.15, y + 2.8, 19.4], M.lobbyUpper, { tile: 2 });
    hangSign(f, -12.85, 19.15, 2.48, 2.5, 'z-', 'ELEVATOR · STAIRS ↑');
    // lobby lights: two square panels
    for (const [x, z] of [
      [-10.5, 16.0],
      [-17.0, 16.6],
    ]) {
      box(f, [x - 0.34, y + 2.76, z - 0.34], [x + 0.34, y + 2.8, z + 0.34], M.housing);
      box(f, [x - 0.3, y + 2.75, z - 0.3], [x + 0.3, y + 2.76, z + 0.3], tubeOn);
      const p = new THREE.PointLight(0xf0ead8, 6.5, 10, 1.5);
      p.position.set(x, y + 2.5, z);
      g.add(p);
    }

    // wet umbrellas in a tin just inside the main door, on its west side, clear of the way in (2026-12-28, user)
    g.add(umbrellaStand(L, -18.1, y, 12.72));
    L.colliders.push(band(f, -18.23, -17.97, 12.59, 12.85));

    // ---- mailboxes: an L of small doors, the east wall and a short north wall, flush against the notice board side
    const numbers: string[] = [];
    for (const fl of ['1F', '2F', '3F', '4F'] as FloorId[])
      for (const r of PLAN[fl].rooms) if (r.kind === 'unit' && /^\d+$/.test(r.label)) numbers.push(r.label);
    numbers.sort();
    const COLS = 7;
    const ROWS = 7;
    const bankTex = (list: string[]) =>
      canvasTex(L, 512, 512, (c) => {
        c.fillStyle = '#5f625c';
        c.fillRect(0, 0, 512, 512);
        const cw = 512 / COLS;
        const ch = 512 / ROWS;
        for (let i = 0; i < COLS * ROWS; i++) {
          const cx = (i % COLS) * cw;
          const cy = Math.floor(i / COLS) * ch;
          c.fillStyle = '#767a73';
          c.fillRect(cx + 3, cy + 3, cw - 6, ch - 6);
          c.strokeStyle = 'rgba(0,0,0,0.5)';
          c.lineWidth = 2;
          c.strokeRect(cx + 3, cy + 3, cw - 6, ch - 6);
          c.fillStyle = '#26282a';
          c.fillRect(cx + 10, cy + 12, cw - 20, 5);
          c.beginPath();
          c.arc(cx + cw - 14, cy + ch - 16, 3.5, 0, Math.PI * 2);
          c.fill();
          const n = list[i];
          if (n) {
            c.fillStyle = '#e4e2d6';
            c.fillRect(cx + 9, cy + ch - 26, 34, 15);
            c.fillStyle = '#1b1b1b';
            c.font = '600 13px "IBM Plex Mono", monospace';
            c.textBaseline = 'middle';
            c.fillText(n, cx + 11, cy + ch - 18);
          }
        }
      });
    const half = Math.ceil(numbers.length / 2);
    const northList = numbers.slice(0, half);
    const eastList = numbers.slice(half);
    const MB0 = 0.55;
    const MB1 = 1.85;
    // east bank: x -21.75..-22.1, z 17.05..18.79, its doors facing the lobby (+x); it ends at the north bank's face
    // (z 18.79), so no cell is buried behind that bank (2026-12-21: it ran to 19.15 and hid a column)
    box(f, [-22.1, y + MB0, 17.05], [-21.75, y + MB1, 18.79], M.darkSteel, { collide: true, shadow: true });
    picture(g, 1.74, MB1 - MB0, L.mat({ map: bankTex(eastList), roughness: 0.5, metalness: 0.3 }), [-21.742, y + (MB0 + MB1) / 2, 17.92], 'x+'); // 8 mm off the steel
    // north bank: x -19.5..-21.7, z 18.8..19.15, facing south (-z)
    box(f, [-21.7, y + MB0, 18.8], [-19.5, y + MB1, 19.15], M.darkSteel, { collide: true, shadow: true });
    picture(g, 2.2, MB1 - MB0, L.mat({ map: bankTex(northList), roughness: 0.5, metalness: 0.3 }), [-20.6, y + (MB0 + MB1) / 2, 18.792], 'z-'); // 8 mm off the steel
    // a base under both banks
    box(f, [-22.1, y, 17.05], [-21.75, y + MB0, 18.79], M.casing);
    box(f, [-21.7, y, 18.8], [-19.5, y + MB0, 19.15], M.casing);
    // the corner between the banks (x -21.75..-21.7, z 18.79..19.15): a plain steel filler and its base, so no gap shows
    box(f, [-21.75, y + MB0, 18.79], [-21.7, y + MB1, 19.15], M.darkSteel, { collide: true, shadow: true });
    box(f, [-21.75, y, 18.79], [-21.7, y + MB0, 19.15], M.casing, { collide: true });
    {
      // 307's box: its cell in its bank's grid. Seen from the lobby, each bank's grid starts at its left end: the north
      // bank (facing -z) at x -19.5 running -x, the east bank (facing +x) at z 18.79 running -z.
      const inNorth = northList.includes('307');
      const i = (inNorth ? northList : eastList).indexOf('307');
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const ch = (MB1 - MB0) / ROWS;
      const cy = y + MB1 - (row + 0.5) * ch;
      // the post in it shows: an envelope's edge caught in the slot near the top of the door (what it is: contents of a
      // chapter, design v2.6 4; the other boxes are locked and show only their numbers)
      const slotY = y + MB1 - row * ch - ch * 0.2;
      const paper = L.mat({ color: 0xd9d3c2, roughness: 0.9 });
      if (inNorth) {
        const cw = 2.2 / COLS;
        const cx = -19.5 - (col + 0.5) * cw;
        anchors.mailbox = L.proxy([cx, cy, 18.78], [cw, ch, 0.06]);
        box(f, [cx - cw * 0.3, slotY - 0.012, 18.776], [cx + cw * 0.28, slotY + 0.016, 18.8], paper);
      } else {
        const cw = 1.74 / COLS;
        const cz = 18.79 - (col + 0.5) * cw;
        anchors.mailbox = L.proxy([-21.73, cy, cz], [0.06, ch, cw]);
        box(f, [-21.75, slotY - 0.012, cz - cw * 0.28], [-21.726, slotY + 0.016, cz + cw * 0.3], paper);
      }
      g.add(anchors.mailbox);
    }

    // ---- notice board: east wall z 15.45..16.9, cork in a wooden frame, a few sheets
    {
      const boardTex = canvasTex(L, 512, 360, (c) => {
        const r = rng(77);
        c.fillStyle = '#7b5a3a';
        c.fillRect(0, 0, 512, 360);
        for (let i = 0; i < 4000; i++) {
          c.fillStyle = `rgba(${60 + r() * 60},${40 + r() * 40},${20 + r() * 20},0.35)`;
          c.fillRect(r() * 512, r() * 360, 2, 2);
        }
        const sheets: [number, number, number, number, string, string][] = [
          [30, 30, 150, 200, '#e8e3d2', 'NOTICE\nWater shut-off\nThu 10:00-14:00'],
          [200, 24, 130, 170, '#efe7c8', 'RECYCLING\nTue / Fri\nyard bins only'],
          [350, 40, 130, 120, '#dfe3e0', 'LOST CAT\ngrey, 3 yrs\nask 412'],
          [210, 210, 150, 120, '#e9e0cf', 'PARCELS\nsign the ledger\nwhen you take one'],
          [40, 250, 140, 90, '#f1efe6', 'OFFICE\n09:00-17:00'],
        ];
        for (const [x, yy, w, h, col, text] of sheets) {
          c.save();
          c.translate(x + w / 2, yy + h / 2);
          c.rotate((r() - 0.5) * 0.08);
          c.fillStyle = col;
          c.fillRect(-w / 2, -h / 2, w, h);
          c.fillStyle = '#2a2a2a';
          c.font = '600 16px Arial, sans-serif';
          c.textAlign = 'center';
          text.split('\n').forEach((line, k) => c.fillText(line, 0, -h / 2 + 30 + k * 24));
          c.fillStyle = '#b02a20';
          c.beginPath();
          c.arc(0, -h / 2 + 8, 4, 0, Math.PI * 2);
          c.fill();
          c.restore();
        }
      });
      box(f, [-22.15, y + 1.0, 15.45], [-22.11, y + 2.0, 16.9], M.casing);
      picture(g, 1.39, 0.94, L.mat({ map: boardTex, roughness: 0.9 }), [-22.105, y + 1.5, 16.175], 'x+');
    }

    // ---- parcels: stacked on the floor in the inner west corner, against the walls
    {
      const r = rng(5);
      const card = [0x8a6a44, 0x9a7a52, 0x7d5f3c, 0xa58a62].map((c) => L.mat({ color: c, roughness: 0.9 }));
      const tape = L.mat({ color: 0xc8b98e, roughness: 0.5 });
      // two rows: one against the west wall, a lower one in front of it; each a run of stacks along z
      for (const [xStart, maxStack, zTop] of [
        [-5.62, 3, 19.12],
        [-6.75, 2, 18.9],
      ] as const) {
        let zc: number = zTop;
        while (zc > 16.45) {
          const z1 = zc;
          const z0 = Math.max(16.2, zc - (0.3 + r() * 0.35));
          const w = 0.35 + r() * 0.45;
          // each stack blocks only its own footprint (2026-12-22: one band over the whole pile stopped the player well
          // short of the boxes), a little inside the bottom box's faces
          L.colliders.push(band(f, xStart - w + 0.04, xStart - 0.02, z0 + 0.06, z1 - 0.04));
          let h = 0;
          for (let k = 0; k < 1 + Math.floor(r() * maxStack); k++) {
            const bh = 0.18 + r() * 0.28;
            const ww = w * (1 - k * 0.12);
            const x0 = xStart - 0.01 - r() * 0.04;
            const zi = 0.02 + k * 0.02;
            box(f, [x0 - ww, y + h, z0 + zi], [x0, y + h + bh, z1 - zi], card[Math.floor(r() * card.length)], { shadow: true });
            box(f, [x0 - ww * 0.5 - 0.025, y + h + bh, z0 + zi], [x0 - ww * 0.5 + 0.025, y + h + bh + 0.002, z1 - zi], tape);
            h += bh;
          }
          zc = z0 - 0.05 - r() * 0.15;
        }
      }
    }

    // ---- the parcel ledger on a small stand by the west wall
    {
      box(f, [-6.25, y, 14.95], [-5.8, y + 0.95, 15.65], M.casing, { collide: true, shadow: true });
      box(f, [-6.3, y + 0.95, 14.9], [-5.75, y + 0.98, 15.7], M.rail);
      const ledger = canvasTex(L, 256, 192, (c) => {
        c.fillStyle = '#efeadb';
        c.fillRect(0, 0, 256, 192);
        c.strokeStyle = '#9aa4b0';
        for (let i = 1; i < 12; i++) {
          c.beginPath();
          c.moveTo(0, i * 16);
          c.lineTo(256, i * 16);
          c.stroke();
        }
        // what is written in it is a chapter's (contents.ts), read on screen: from here only the ink of a few lines shows
        c.strokeStyle = 'rgba(30,38,70,0.6)';
        c.lineWidth = 1.4;
        const r = rng(43);
        for (let i = 1; i < 7; i++)
          for (const [x0, x1] of [
            [6, 116],
            [140, 250],
          ]) {
            c.beginPath();
            for (let x = x0 + r() * 6; x < x1 - r() * 30; x += 3) c.lineTo(x, i * 16 + 10 + Math.sin(x * 0.7 + i) * 2 + r() * 1.5);
            c.stroke();
          }
        c.fillStyle = '#5a4630';
        c.fillRect(124, 0, 8, 192);
      });
      const book = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.44, 0.33)), L.mat({ map: ledger, roughness: 0.85 }));
      book.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      book.position.set(-6.02, y + 0.983, 15.3);
      g.add(book);
      box(f, [-6.18, y + 0.983, 15.48], [-6.17, y + 0.995, 15.62], M.rod);
      anchors.parcelLedger = L.proxy([-6.02, y + 1.0, 15.3], [0.4, 0.06, 0.5]);
      g.add(anchors.parcelLedger);
    }

    // ---- main door and back door: shut until the yard and the alley are built (STEP 9)
    anchors.front = L.proxy([MAIN_X, 1.1 + y, 12.5], [1.7, 2.2, 0.12]);
    anchors.entrance = L.proxy([MAIN_X, 1.15 + y, 12.3], [1.7, 2.3, 0.16]);
    g.add(anchors.front, anchors.entrance);
    // the green EXIT light over the back door
    {
      const exitTex = canvasTex(L, 256, 96, (c) => {
        c.fillStyle = '#0f7a3c';
        c.fillRect(0, 0, 256, 96);
        c.fillStyle = '#f2fff4';
        c.font = '700 54px Arial, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('EXIT', 128, 50);
      });
      box(f, [-0.26, y + 2.3, 27.28], [0.26, y + 2.5, 27.35], M.housing);
      picture(g, 0.48, 0.17, L.track(new THREE.MeshBasicMaterial({ map: exitTex })), [0, y + 2.4, 27.278], 'z-');
    }

    buildBooth(f);
  }

  // ================================================================ 1F: the guard booth
  function buildBooth(f: FloorId): void {
    const y = LEVELS[f];
    const g = floors[f]!;
    const bo = PLAN[f].rooms.find((r) => r.id === 'BO')!;
    const dBO = PLAN[f].doors.find((d) => d.id === 'dBO')!;
    const BX = bo.x1; // -20.5: the face toward the way in
    const BZ = bo.z1; // 15.3: the north face toward the lobby
    const WALL = M.lobbyUpper;
    const dark = L.mat({ map: paintTex(L, '#2f3330', 16), roughness: 0.95 });
    // window opening in the west face: z 13.2..14.6, sill 1.0, head 1.95; a 10 cm talk gap under a transom bar
    const W0 = 13.2;
    const W1 = 14.6;
    const WS = 1.0;
    const WH = 1.95;
    const TB = 1.1;
    /** A piece of the booth's outer wall, painted like the lobby: tile below the band, paint above. */
    const shell = (min: [number, number, number], max: [number, number, number], collide: boolean) => {
      if (min[1] < y + BAND) box(f, min, [max[0], Math.min(max[1], y + BAND), max[2]], M.lobbyLower, { tile: 1.5, collide, shadow: true });
      if (max[1] > y + BAND) box(f, [min[0], Math.max(min[1], y + BAND), min[2]], max, WALL, { tile: 2, shadow: true });
    };
    const west = (z0: number, z1: number, h0: number, h1: number, collide = false) => shell([BX, y + h0, z0], [BX + 0.1, y + h1, z1], collide);
    west(bo.z0, W0, 0, WALL_H, true);
    west(W1, BZ + 0.1, 0, WALL_H, true);
    // under the window the wall stops at the shelf's underside: the shelf alone is the top there (sharing its top
    // face, the wall's tile showed through it)
    west(W0, W1, 0, WS - 0.04, true);
    west(W0, W1, WH, WALL_H);
    // transom bar over the talk gap, and the pane above it
    box(f, [BX + 0.03, y + TB, W0], [BX + 0.07, y + TB + 0.04, W1], M.frame);
    // (2026-12-28) clear enough to see the guard behind it; it was as good as black while the booth stood empty
    const pane = L.mat({ color: 0x2b3438, roughness: 0.12, transparent: true, opacity: 0.16, depthWrite: false });
    box(f, [BX + 0.045, y + TB + 0.04, W0], [BX + 0.055, y + WH, W1], pane);
    // casing round the opening on the lobby face
    box(f, [BX + 0.1, y + WS - 0.05, W0 - 0.05], [BX + 0.12, y + WH + 0.05, W0], M.casing);
    box(f, [BX + 0.1, y + WS - 0.05, W1], [BX + 0.12, y + WH + 0.05, W1 + 0.05], M.casing);
    box(f, [BX + 0.1, y + WH, W0], [BX + 0.12, y + WH + 0.05, W1], M.casing);
    // the counter shelf out into the way in, carried on through the wall as the guard's own counter
    box(f, [BX - 0.36, y + WS - 0.04, W0 - 0.1], [BX + 0.34, y + WS, W1 + 0.1], M.rail, { shadow: true });
    L.colliders.push(band(f, BX, BX + 0.34, W0 - 0.1, W1 + 0.1));
    for (const zz of [W0 + 0.05, W1 - 0.08]) box(f, [BX + 0.1, y + WS - 0.24, zz], [BX + 0.28, y + WS - 0.04, zz + 0.03], M.darkSteel);
    // north face, x -20.4..-22.15, with the guard's door
    const north = (x0: number, x1: number, h0: number, h1: number, collide = false) => shell([x1, y + h0, BZ], [x0, y + h1, BZ + 0.1], collide);
    north(BX + 0.1, dBO.b, 0, WALL_H, true);
    north(dBO.a, bo.x0, 0, WALL_H, true);
    north(dBO.b, dBO.a, DOOR_H, WALL_H);
    const door = makeDoor({ f, door: dBO, n0: BZ + 0.1, n1: BZ, walk: 1, floorMat: M.lobbyFloor, plate: 'STAFF ONLY' });
    anchors.boothDoor = L.proxy([(dBO.a + dBO.b) / 2, y + 1.05, BZ + 0.05], [dBO.b - dBO.a, 2.1, 0.2]);
    anchors.boothDoor.userData.door = door.id;
    g.add(anchors.boothDoor);
    // inside: its own dark walls (the lobby's pale paint would show through the glass)
    // (1.5 cm thick, so the front window's frame on the lobby wall still stands proud of them)
    const fw = PLAN[f].windows.find((w) => w.o === 'z' && w.a < BX && w.b > bo.x0)!;
    const T = 0.015;
    box(f, [bo.x0, y, bo.z0], [fw.a - 0.05, y + WALL_H, bo.z0 + T], dark);
    box(f, [fw.b + 0.05, y, bo.z0], [BX, y + WALL_H, bo.z0 + T], dark);
    box(f, [fw.a - 0.05, y, bo.z0], [fw.b + 0.05, y + SILL - 0.05, bo.z0 + T], dark);
    box(f, [fw.a - 0.05, y + HEAD + 0.05, bo.z0], [fw.b + 0.05, y + WALL_H, bo.z0 + T], dark);
    box(f, [bo.x0, y, bo.z0], [bo.x0 + T, y + WALL_H, BZ], dark);
    box(f, [bo.x0, y, BZ - T], [dBO.a, y + WALL_H, BZ], dark);
    box(f, [dBO.b, y, BZ - T], [BX, y + WALL_H, BZ], dark);
    box(f, [BX - T, y, bo.z0], [BX, y + WS - 0.04, BZ], dark);
    box(f, [bo.x0, y + 0.002, bo.z0], [BX, y + 0.004, BZ], L.mat({ map: paintTex(L, '#2a2724', 17), roughness: 0.9 }));
    // the desk under the window, a phone, papers, a lamp
    const wood = L.mat({ color: 0x4a3a2a, roughness: 0.7 });
    box(f, [BX - 0.6, y + 0.72, 12.75], [BX - 0.02, y + 0.76, 15.05], wood, { shadow: true });
    box(f, [BX - 0.58, y, 12.77], [BX - 0.52, y + 0.72, 15.03], wood);
    box(f, [BX - 0.58, y, 12.77], [BX - 0.05, y + 0.72, 12.83], wood);
    box(f, [BX - 0.58, y, 14.97], [BX - 0.05, y + 0.72, 15.03], wood);
    box(f, [BX - 0.45, y + 0.76, 12.9], [BX - 0.22, y + 0.82, 13.12], M.darkSteel);
    box(f, [BX - 0.4, y + 0.76, 14.2], [BX - 0.1, y + 0.762, 14.45], L.mat({ color: 0xe9e4d4, roughness: 0.9 }));
    box(f, [BX - 0.52, y + 0.76, 14.7], [BX - 0.42, y + 0.78, 14.82], M.darkSteel);
    box(f, [BX - 0.48, y + 0.78, 14.74], [BX - 0.46, y + 1.1, 14.76], M.darkSteel);
    const shade = L.track(new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
    box(f, [BX - 0.53, y + 1.06, 14.68], [BX - 0.39, y + 1.12, 14.82], shade);
    const lamp = new THREE.PointLight(0xffc98a, 3.4, 3.6, 1.5);
    lamp.position.set(BX - 0.45, y + 1.04, 14.64);
    g.add(lamp);
    // the chair, facing the window (+x)
    {
      const seat = L.mat({ color: 0x23272a, roughness: 0.8 });
      const cx = GUARD_SEAT.x;
      const cz = GUARD_SEAT.z;
      box(f, [cx - 0.22, y + 0.44, cz - 0.22], [cx + 0.22, y + 0.5, cz + 0.22], seat, { shadow: true });
      box(f, [cx - 0.26, y + 0.5, cz - 0.2], [cx - 0.22, y + 0.98, cz + 0.2], seat, { shadow: true });
      box(f, [cx - 0.02, y + 0.05, cz - 0.02], [cx + 0.02, y + 0.44, cz + 0.02], M.darkSteel);
      box(f, [cx - 0.22, y, cz - 0.02], [cx + 0.22, y + 0.04, cz + 0.02], M.darkSteel);
      box(f, [cx - 0.02, y, cz - 0.22], [cx + 0.02, y + 0.04, cz + 0.22], M.darkSteel);
      anchors.guardSeat = new THREE.Object3D();
      anchors.guardSeat.position.set(cx, y + 0.5, cz);
      anchors.guardSeat.rotation.y = GUARD_SEAT.yaw;
      g.add(anchors.guardSeat);
      anchors.guardHead = new THREE.Object3D();
      anchors.guardHead.position.set(cx, y + 1.25, cz);
      g.add(anchors.guardHead);
    }
    // the scene log on the shelf, pushed half in under the transom bar
    {
      const paper = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.21, 0.297)), L.mat({ color: 0xe8e4d6, roughness: 0.9 }));
      paper.rotation.set(-Math.PI / 2, 0, 0);
      paper.position.set(BX + 0.1, y + WS + 0.003, 13.9);
      g.add(paper);
      anchors.logPaper = paper;
      anchors.scene_log = L.proxy([BX + 0.15, y + WS + 0.05, 13.9], [0.4, 0.2, 0.5]);
      g.add(anchors.scene_log);
    }
  }

  // ================================================================ STEP 6: the stairwell, B1 to the roof landing
  /**
   * One shaft, x -8.3..-12.7, z 21.35..27.35 (STAIR), the same on every storey (design: 계단실 상세도).
   *  - a landing at each floor (z 21.35..22.95) and a mid landing half a floor up (z 25.75..27.35);
   *  - flight A, the outer half (x -10.6..-12.7), climbs north from a floor's landing to the mid landing;
   *    flight B, the inner half (x -8.3..-10.4), climbs south from the mid landing to the next floor's landing;
   *    9 steps of 1/6 m rise and 0.311 m going each, with a sloped soffit under them;
   *  - a wall between the two flights (x -10.4..-10.6), handrails on the walls each side;
   *  - B1 has the flight up only: the space under the first flight B is walled off;
   *  - above 4F the stair goes on to the roof landing (12.0), its door locked, a low wall at the open edge;
   *  - the stair door on every storey in the south wall; on a storey that is not built yet the door stays shut and a
   *    dark backdrop stands behind its glass.
   * Heights for walking come from stairFloorY (plan.ts); the flights here are drawn to the same numbers.
   */
  function buildStair(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'stair';
    L.root.add(g);
    const RISE = STAIR.halfRise / 9;
    const RUN = (STAIR.midZ - STAIR.landZ) / 9;
    const W = STAIR.aX0 - STAIR.aX1; // 2.1, one flight's width
    const TOP = ROOF_Y + 3; // the stair tower's ceiling
    const BOT = LEVELS.B1 - 0.2;
    const [X0, X1] = [STAIR.x0, STAIR.x1]; // -8.3 (east side), -12.7 (west side)
    const LIN = STAIR.z0 + 0.02; // the south wall's lining face, 2 cm in front of the corridor wall
    const concreteT = tex(concreteTexture(1, 1, 51));
    concreteT.repeat.set(0.45, 0.45);
    const stepMat = L.mat({ map: concreteT, roughness: 0.92 });
    const wallMat = L.mat({ map: paintTex(L, '#7b7d73', 18), roughness: 0.93 });
    const nosing = L.mat({ color: 0x2b2c2a, roughness: 0.6 });
    const sbox = (min: [number, number, number], max: [number, number, number], mat: THREE.Material, shadow = true) =>
      L.box(min, max, mat, { parent: g, shadow });
    const solid = (minX: number, maxX: number, minZ: number, maxZ: number, yMin?: number, yMax?: number) =>
      L.colliders.push(yMin === undefined ? { minX, maxX, minZ, maxZ } : { minX, maxX, minZ, maxZ, yMin, yMax });

    // ---- the shaft's walls (east, west, north) and the tower's ceiling
    sbox([X0, BOT, STAIR.z0], [X0 + 0.15, TOP, 27.6], wallMat);
    sbox([X1 - 0.15, BOT, STAIR.z0], [X1, TOP, 27.6], wallMat);
    sbox([X1 - 0.15, BOT, STAIR.z1], [X0 + 0.15, TOP, 27.6], wallMat);
    sbox([X1 - 0.15, TOP, STAIR.z0 - 0.15], [X0 + 0.15, TOP + 0.2, 27.6], wallMat);
    solid(X0, X0 + 0.15, STAIR.z0, 27.6);
    solid(X1 - 0.15, X1, STAIR.z0, 27.6);
    solid(X1, X0, STAIR.z1, 27.6);

    // ---- the south wall's lining, with a door hole on every landing
    const [DA, DB] = [STAIR.doorX1, STAIR.doorX0]; // -10.05, -9.05
    sbox([X1, BOT, STAIR.z0], [DA, TOP, LIN], wallMat);
    sbox([DB, BOT, STAIR.z0], [X0, TOP, LIN], wallMat);
    let below = BOT;
    for (const l of STAIR_LANDINGS) {
      if (l > below) sbox([DA, below, STAIR.z0], [DB, l, LIN], wallMat);
      below = l + DOOR_H;
    }
    sbox([DA, below, STAIR.z0], [DB, TOP, LIN], wallMat);
    solid(X1, DA, STAIR.doorZ - 0.08, LIN);
    solid(DB, X0, STAIR.doorZ - 0.08, LIN);

    // ---- floors: B1's whole shaft, each landing, each mid landing
    sbox([X1, BOT, STAIR.z0], [X0, LEVELS.B1, STAIR.z1], stepMat);
    for (const l of STAIR_LANDINGS) if (l > LEVELS.B1) sbox([X1, l - 0.2, STAIR.z0], [X0, l, STAIR.landZ], stepMat);
    for (const p of STAIR_PAIRS) sbox([X1, p + STAIR.halfRise - 0.2, STAIR.midZ], [X0, p + STAIR.halfRise, STAIR.z1], stepMat);

    // ---- the flights: one stepped profile with a sloped soffit, extruded across the flight's width
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.2);
    shape.lineTo(0, RISE);
    for (let i = 1; i < 9; i++) {
      shape.lineTo(i * RUN, i * RISE);
      shape.lineTo(i * RUN, (i + 1) * RISE);
    }
    shape.lineTo(9 * RUN, 9 * RISE);
    shape.lineTo(9 * RUN, 9 * RISE - 0.2);
    shape.lineTo(0, -0.2);
    const flightGeo = L.track(new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: false }));
    const flight = (m: THREE.Matrix4) => {
      const mesh = new THREE.Mesh(L.track(flightGeo.clone().applyMatrix4(m)), stepMat);
      mesh.castShadow = L.castShadows;
      mesh.receiveShadow = true;
      g.add(mesh);
    };
    for (const p of STAIR_PAIRS) {
      // A: profile u -> +z from the landing's edge, extruded toward -x from x -10.6
      flight(new THREE.Matrix4().set(0, 0, -1, STAIR.aX0, 0, 1, 0, p, 1, 0, 0, STAIR.landZ, 0, 0, 0, 1));
      // B: profile u -> -z from the mid landing's edge, extruded toward +x from x -10.4
      flight(new THREE.Matrix4().set(0, 0, 1, STAIR.bX1, 0, 1, 0, p + STAIR.halfRise, -1, 0, 0, STAIR.midZ, 0, 0, 0, 1));
      // dark anti-slip strips along each step's front edge
      for (let i = 0; i < 9; i++) {
        const ya = p + (i + 1) * RISE;
        const za = STAIR.landZ + i * RUN;
        sbox([STAIR.aX1, ya, za], [STAIR.aX0, ya + 0.006, za + 0.05], nosing, false);
        const yb = p + STAIR.halfRise + (i + 1) * RISE;
        const zb = STAIR.midZ - i * RUN;
        sbox([STAIR.bX0 - W, yb, zb - 0.05], [STAIR.bX0, yb + 0.006, zb], nosing, false);
      }
    }

    // ---- handrails (2026-12-20): 0.9 above the steps' noses, round tubes on wall brackets every 1.2 m.
    // The inner rail is one line from B1 to the roof landing: up flight A along the middle wall's west face, round
    // the wall's north end on the mid landing, up flight B along its east face, round its south end on the next
    // landing, and so on; its two ends turn into the wall. The outer rails (west wall by A, east wall by B) run
    // each flight and turn into their wall at both ends. Decoration only: no colliders.
    {
      const R = 0.022;
      const tube = (a: THREE.Vector3, b: THREE.Vector3) => {
        const len = a.distanceTo(b);
        if (len < 0.005) return;
        const m = new THREE.Mesh(L.track(new THREE.CylinderGeometry(R, R, len + R, 10)), M.handle);
        m.position.copy(a).add(b).multiplyScalar(0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        g.add(m);
      };
      /** A rail along `pts`, with a bracket to the wall (x = wallX) every 1.2 m and at each end. */
      const railLine = (pts: THREE.Vector3[], wallAt: (p: THREE.Vector3) => number | null) => {
        for (let i = 1; i < pts.length; i++) tube(pts[i - 1], pts[i]);
        let run = 0.6;
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];
          const len = a.distanceTo(b);
          for (let d = run; d < len; d += 1.2) {
            const q = a.clone().lerp(b, d / len);
            const wx = wallAt(q);
            if (wx === null) continue;
            sbox([Math.min(wx, q.x), q.y - 0.07, q.z - 0.008], [Math.max(wx, q.x), q.y - 0.055, q.z + 0.008], M.handle, false);
            sbox([q.x - 0.008, q.y - 0.07, q.z - 0.008], [q.x + 0.008, q.y - R, q.z + 0.008], M.handle, false);
          }
          run = (run - len) % 1.2;
          if (run < 0) run += 1.2;
        }
      };
      const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
      const H = 0.9;
      const xA = STAIR.aX0 - 0.06; // west face of the middle wall, by flight A
      const xB = STAIR.bX1 + 0.06; // its east face, by flight B
      const [zS, zN] = [STAIR.landZ - 0.06, STAIR.midZ + 0.06]; // round the wall's south and north ends
      const inner: THREE.Vector3[] = [];
      STAIR_PAIRS.forEach((p, k) => {
        const mid = p + STAIR.halfRise;
        const next = p + 2 * STAIR.halfRise;
        const a0 = V(xA, p + H + 2 * RISE, STAIR.landZ + RUN);
        if (k === 0) inner.push(V(STAIR.aX0, a0.y, a0.z), a0);
        else inner.push(V(xA, p + H, zS), a0);
        inner.push(V(xA, mid + H, STAIR.midZ - RUN), V(xA, mid + H, zN), V(xB, mid + H, zN));
        inner.push(V(xB, mid + H + 2 * RISE, STAIR.midZ - RUN), V(xB, next + H, STAIR.landZ + RUN));
        if (k === STAIR_PAIRS.length - 1) inner.push(V(STAIR.bX1, next + H, STAIR.landZ + RUN));
        else inner.push(V(xB, next + H, zS), V(xA, next + H, zS));
      });
      // the corners round the wall ends repeat a point: drop the zero-length steps
      const innerPts = inner.filter((q, i) => i === 0 || q.distanceTo(inner[i - 1]) > 1e-4);
      railLine(innerPts, (q) => (q.z < STAIR.landZ || q.z > STAIR.midZ ? null : q.x < -10.5 ? STAIR.aX0 : STAIR.bX1));
      for (const p of STAIR_PAIRS) {
        const mid = p + STAIR.halfRise;
        const next = p + 2 * STAIR.halfRise;
        // west wall by flight A: from its first nose to its last, 0.3 on past each end, ends into the wall
        const xo = STAIR.aX1 + 0.06;
        const a = V(xo, p + H + RISE - 0.3 * (RISE / RUN), STAIR.landZ - 0.3);
        const b = V(xo, mid + H, STAIR.midZ - RUN);
        const b2 = V(xo, mid + H, STAIR.midZ - RUN + 0.3);
        railLine([V(STAIR.aX1, a.y, a.z), a, b, b2, V(STAIR.aX1, b2.y, b2.z)], () => STAIR.aX1);
        // east wall by flight B
        const xe = STAIR.bX0 - 0.06;
        const c = V(xe, mid + H + RISE - 0.3 * (RISE / RUN), STAIR.midZ + 0.3);
        const d = V(xe, next + H, STAIR.landZ + RUN);
        const d2 = V(xe, next + H, STAIR.landZ + RUN - 0.3);
        railLine([V(STAIR.bX0, c.y, c.z), c, d, d2, V(STAIR.bX0, d2.y, d2.z)], () => STAIR.bX0);
      }
    }

    // ---- the middle wall between the flights, the whole height
    sbox([STAIR.aX0, BOT, STAIR.landZ], [STAIR.bX1, TOP, STAIR.midZ], wallMat);
    solid(STAIR.aX0, STAIR.bX1, STAIR.landZ, STAIR.midZ);

    // ---- B1: the low space under the first flight B is walled off (the stair only goes up from B1)
    sbox([STAIR.bX1, LEVELS.B1, STAIR.landZ], [X0, LEVELS.B1 + 2 * STAIR.halfRise - 0.2, STAIR.landZ + 0.12], wallMat);
    solid(STAIR.bX1, X0, STAIR.landZ, STAIR.landZ + 0.12, LEVELS.B1 - 0.05, LEVELS.B1 + 2 * STAIR.halfRise - 0.25);

    // ---- the roof landing: a low wall at its open north edge (the outer flight below drops away there)
    sbox([X1, ROOF_Y, STAIR.landZ], [STAIR.aX0, ROOF_Y + 0.95, STAIR.landZ + 0.1], wallMat);
    solid(X1, STAIR.aX0, STAIR.landZ, STAIR.landZ + 0.1, ROOF_Y - 0.05, ROOF_Y + 2.8);

    // ---- a window in the north wall over each mid landing above ground
    for (const p of STAIR_PAIRS) {
      if (p < 0) continue;
      const y0 = p + STAIR.halfRise + 0.9;
      const y1 = p + STAIR.halfRise + 2.0;
      const [wa, wb] = [-11.65, -9.35];
      sbox([wa, y0, STAIR.z1 - 0.012], [wb, y1, STAIR.z1 - 0.004], M.nightGlass, false);
      sbox([wa - 0.05, y0 - 0.05, STAIR.z1 - 0.03], [wa, y1 + 0.05, STAIR.z1], M.frame, false);
      sbox([wb, y0 - 0.05, STAIR.z1 - 0.03], [wb + 0.05, y1 + 0.05, STAIR.z1], M.frame, false);
      sbox([wa, y1, STAIR.z1 - 0.03], [wb, y1 + 0.05, STAIR.z1], M.frame, false);
      sbox([wa - 0.05, y0 - 0.04, STAIR.z1 - 0.1], [wb + 0.05, y0, STAIR.z1], M.casing, false);
      sbox([(wa + wb) / 2 - 0.02, y0, STAIR.z1 - 0.03], [(wa + wb) / 2 + 0.02, y1, STAIR.z1 - 0.004], M.frame, false);
    }

    // ---- the doors, their casing on the stair side, the storey's name by each, a light over each landing
    const cx = (DA + DB) / 2;
    for (const l of STAIR_LANDINGS) {
      const f = FLOOR_IDS.find((k) => LEVELS[k] === l) ?? null;
      const built = f !== null && opts.floors.includes(f);
      // casing on the stair side (an unbuilt storey's door gets its own from makeDoor)
      if (built || f === null) {
        sbox([DA - 0.06, l, LIN], [DA, l + DOOR_H + 0.06, LIN + 0.02], M.casing, false);
        sbox([DB, l, LIN], [DB + 0.06, l + DOOR_H + 0.06, LIN + 0.02], M.casing, false);
        sbox([DA, l + DOOR_H, LIN], [DB, l + DOOR_H + 0.06, LIN + 0.02], M.casing, false);
      }
      if (!built) {
        // a storey not built yet, or the roof: no corridor wall stands round this door, so the wall's thickness
        // round the hole (both sides and over the door, up to the next landing) is filled here; seen from the
        // stair it was a gap onto the dark beyond (2026-12-20). Drawn only: the shaft's colliders already cover it.
        const zf = STAIR.doorZ - 0.08;
        const top = f === null ? TOP : l + 3;
        sbox([DA - 0.35, l - 0.2, zf], [DA, top, STAIR.z0], wallMat);
        sbox([DB, l - 0.2, zf], [DB + 0.35, top, STAIR.z0], wallMat);
        sbox([DA, l + DOOR_H, zf], [DB, top, STAIR.z0], wallMat);
      }
      if (f !== null && !built) {
        // a storey not built yet: its stair door alone, shut, a dark corridor behind the wired glass
        if (!floors[f]) {
          const fg = new THREE.Group();
          fg.name = `floor_${f}`;
          L.root.add(fg);
          floors[f] = fg;
        }
        const door = PLAN[f].doors.find((d) => d.id === 'stair')!;
        makeDoor({ f, door, n0: LIN, n1: STAIR.doorZ - 0.08, walk: 1, floorMat: stepMat });
        sbox([DA - 0.2, l, STAIR.doorZ - 0.4], [DB + 0.2, l + 2.4, STAIR.doorZ - 0.25], M.darkSteel, false);
      }
      if (f === null) {
        // the roof door: locked, a plain steel leaf
        sbox([DA + 0.004, l + 0.005, STAIR.doorZ - 0.03], [DB - 0.004, l + DOOR_H - 0.008, STAIR.doorZ + 0.015], M.stairDoor);
        sbox([DB - 0.17, l + 1.0, STAIR.doorZ + 0.015], [DB - 0.05, l + 1.03, STAIR.doorZ + 0.05], M.handle, false);
        solid(DA, DB, STAIR.doorZ - 0.08, LIN, l - 0.05, l + 2.75);
        picture(g, 0.26, 0.09, plateMat('ROOF'), [cx, l + 1.62, STAIR.doorZ + 0.018], 'z+');
      }
      // the storey's name on the wall east of the door, big enough to read from the flight
      const name = f === null ? 'RF' : f;
      picture(g, 0.36, 0.26, plateMat(name, '#1d2422', '#d9dccf'), [-8.68, l + 1.55, LIN + 0.003], 'z+');
      // a ceiling light over the landing (under the slab above; the roof landing's under the tower's ceiling)
      const ly = (f === null ? TOP : l + 3 - 0.2) - 0.02;
      sbox([-10.78, ly - 0.05, 21.9], [-10.22, ly, 22.4], M.housing, false);
      sbox([-10.74, ly - 0.06, 21.94], [-10.26, ly - 0.05, 22.36], tubeOn, false);
      const p = new THREE.PointLight(0xe9eee0, f === 'B1' ? 2.6 : 3.4, 7.5, 1.6);
      p.position.set(-10.5, ly - 0.3, 22.15);
      g.add(p);
      // B1: a 'CAM 03' sticker on the stair side of its door, at eye height (CHAPTER 02 ACT 01, a thread for ACT 11)
      if (f === 'B1') {
        const sticker = picture(g, 0.16, 0.07, plateMat('CAM 03', '#d8c23a', '#1a1a1a'), [cx + 0.18, l + 1.5, LIN + 0.026], 'z+');
        // where that door opens in the game (basement: ACT 04) it goes with the leaf
        const leaf = opts.basement ? doors.find((d) => d.id === 'B1:stair')?.leaves[0].g : undefined;
        if (leaf) {
          L.root.updateMatrixWorld(true);
          leaf.attach(sticker);
          sticker.position.z = Math.sign(sticker.position.z) * 0.029; // on its glass
        }
      }
      // anchors at the stair doors (door2f / door3f / door4f, CHAPTER 01's walk in and CHAPTER 02; doorb1 for CHAPTER 02)
      if (f === '2F' || f === '3F' || f === '4F' || f === 'B1') {
        const a = L.proxy([cx, l + 1.05, LIN + 0.06], [DB - DA, 2.1, 0.1]);
        g.add(a);
        anchors[f === 'B1' ? 'doorb1' : `door${f[0]}f`] = a;
      }
    }
    return g;
  }

  // ================================================================ runtime
  const fireDoorOpen = (d: TenementDoor, open: boolean) => setDoorOpen(L.colliders, d, open);

  return {
    L,
    floors,
    anchors,
    doors,
    units,
    stair,
    basement,
    hall: hallLamps.length ? { count: hallLamps.length, set: (i, k) => hallLamps[i]?.set(k) } : null,
    chained,
    floorAt: (x, z, y) => planFloorAt(x, z, y),
    openDoor(id) {
      const d = doors.find((k) => k.id === id);
      if (d) fireDoorOpen(d, true);
    },
    propOpen(id) {
      const d = doors.find((k) => k.id === id);
      if (!d) return;
      fireDoorOpen(d, true);
      d.t = 1;
      // the leaf swings away from the walkable side, into the room beyond (a stair door: into the stairwell)
      for (const l of d.leaves) {
        l.g.rotation.y = l.base - l.dir * (Math.PI / 2) * 0.96;
        if (l.g.userData.posProp) l.g.position.copy(l.g.userData.posProp);
      }
      // the open leaf still stands there: a thin block along it (at the hinge's old place: colliders unchanged)
      for (const l of d.leaves) {
        const p = (l.g.userData.pos0 as THREE.Vector3 | undefined) ?? l.g.position;
        const w = d.leaves.length > 1 ? 0.5 : 1.0;
        // the way it lies from its hinge (2026-12-27: a door into a room on the wall's south side)
        const s = Math.sin(l.g.rotation.y) > 0.5 ? -1 : 1;
        L.colliders.push(band(d.floor, p.x - 0.05, p.x + 0.05, Math.min(p.z, p.z + s * w), Math.max(p.z, p.z + s * w)));
      }
    },
    showFloor(f) {
      for (const k of Object.keys(floors) as FloorId[]) floors[k]!.visible = k === f;
    },
    toggleDoor(d) {
      if (!d.operable) return false;
      fireDoorOpen(d, !d.open);
      return true;
    },
    update(dt, t) {
      // fire doors swing south (toward -z): leaf at the low-x hinge turns +, the other -
      swingDoors(doors, dt);
      for (const fl of flickers) {
        const k = Math.sin(t * 13 + fl.seed) + Math.sin(t * 31.7 + fl.seed * 2) + Math.sin(t * 2.3 + fl.seed);
        const on = fl.k > 0 && (k > -0.6 || Math.sin(t * 0.7 + fl.seed) > 0.8);
        fl.m.color.setHex(on ? 0xeef1e4 : 0x3a3b36);
        if (fl.light) fl.light.intensity = on ? fl.base : 0;
      }
    },
    dispose: () => L.dispose(),
  };
}

/** Where STEP 5's walkable storeys start (dev viewer): the lobby facing the lifts, B1 by the lifts facing west. */
export const VIEW_SPOTS: Partial<Record<FloorId, { x: number; z: number; yaw: number }>> = {
  '1F': { x: -14, z: 16.5, yaw: Math.PI },
  B1: { x: -14, z: 20.3, yaw: -Math.PI / 2 },
};
