import * as THREE from 'three';
import type { LevelBuilder } from '../game/level';
import { canvasTex } from './kit';

/**
 * STAND-IN buildings beside the road (2026-12-26, user: "임시 건물 … 아파트만 있으면 그러니까"): shops, a warehouse, a garage,
 * houses, a church, offices, a water tower and an empty lot, so that a town goes by and not only blocks of flats. Seen
 * from the car and at the two ends of the street; nobody goes in, nothing on them is used. Made-up names, no real brand.
 *
 * Every picture on them is on one drawn sheet (and what glows on a second), so all of them share one material and each
 * building is one mesh: one draw call, however many windows it has.
 *
 * A building is written as its street front is seen: `a` runs along the front to the viewer's right (0 its middle), `y`
 * up from the ground, `d` back from the front.
 */

type P3 = [a: number, y: number, d: number];
interface Region { x: number; y: number; w: number; h: number; /** metres it covers, for one that tiles */ mw: number; mh: number }

const SHEET = 2048;
const reg = (x: number, y: number, w: number, h: number, mw = 1, mh = 1): Region => ({ x, y, w, h, mw, mh });
const R = {
  brick: reg(0, 0, 512, 512, 4, 4),
  metal: reg(512, 0, 512, 512, 4, 4),
  siding: reg(1024, 0, 512, 512, 4, 4),
  stucco: reg(1536, 0, 512, 512, 4, 4),
  shopLit: reg(0, 512, 768, 384),
  shopDark: reg(768, 512, 768, 384),
  roller: reg(1536, 512, 384, 384),
  winDark: reg(0, 900, 128, 192),
  winLit: reg(132, 900, 128, 192),
  winShade: reg(264, 900, 128, 192),
  winBoard: reg(396, 900, 128, 192),
  door: reg(528, 900, 128, 256),
  sash: reg(660, 900, 384, 192),
  shingle: reg(0, 1536, 512, 512, 4, 4),
  block: reg(516, 1536, 512, 512, 4, 4),
  plain: reg(1100, 1540, 64, 64),
  lamp: reg(1200, 1540, 64, 64),
} as const;
type RegionId = keyof typeof R;
const SIGNS = ['HARDWARE', 'LAUNDRY', 'PAWN & LOAN', 'SHOE REPAIR', 'BARBER', 'LIQUOR', 'AUTO REPAIR', 'COLD STORAGE', 'FEED & SEED', 'INSURANCE'] as const;
type SignId = (typeof SIGNS)[number];
const signReg = (s: SignId): Region => {
  const i = SIGNS.indexOf(s);
  return reg((i % 3) * 660, 1170 + Math.floor(i / 3) * 90, 640, 80);
};

type Tint = [number, number, number];
const WHITE: Tint = [1, 1, 1];
const SNOW: Tint = [0.5, 0.53, 0.54];
const TRIM: Tint = [0.1, 0.1, 0.1];

function rng(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** The sheet itself, and the one of what glows (same places). */
function drawSheet(c: CanvasRenderingContext2D, g: CanvasRenderingContext2D): void {
  const r = rng(77);
  g.fillStyle = '#000';
  g.fillRect(0, 0, SHEET, SHEET);
  c.fillStyle = '#777';
  c.fillRect(0, 0, SHEET, SHEET);
  const inside = (k: Region, fn: () => void) => {
    c.save();
    c.beginPath();
    c.rect(k.x, k.y, k.w, k.h);
    c.clip();
    c.translate(k.x, k.y);
    fn();
    c.restore();
  };
  const grain = (k: Region, n: number, a: number) => {
    for (let i = 0; i < n; i++) {
      c.fillStyle = r() < 0.6 ? `rgba(0,0,0,${r() * a})` : `rgba(255,255,255,${r() * a * 0.6})`;
      c.fillRect(r() * k.w, r() * k.h, 1 + r() * 3, 1 + r() * 3);
    }
  };
  inside(R.brick, () => {
    c.fillStyle = '#5d5650';
    c.fillRect(0, 0, 512, 512);
    const rows = 52;
    const h = 512 / rows;
    for (let y = 0; y < rows; y++)
      for (let x = -1; x < 19; x++) {
        const w = 512 / 18;
        const v = r() * 34;
        c.fillStyle = `rgb(${112 + v},${72 + v * 0.7},${58 + v * 0.6})`;
        c.fillRect(x * w + (y % 2 ? w / 2 : 0) + 1, y * h + 1, w - 2, h - 2);
      }
    grain(R.brick, 5000, 0.22);
  });
  inside(R.metal, () => {
    for (let x = 0; x < 512; x += 16) {
      const s = c.createLinearGradient(x, 0, x + 16, 0);
      s.addColorStop(0, '#5f666a');
      s.addColorStop(0.4, '#a3aaad');
      s.addColorStop(0.6, '#8b9296');
      s.addColorStop(1, '#5f666a');
      c.fillStyle = s;
      c.fillRect(x, 0, 16, 512);
    }
    c.fillStyle = 'rgba(0,0,0,.35)';
    c.fillRect(0, 254, 512, 3);
    for (let i = 0; i < 60; i++) {
      const [x, y, l] = [r() * 512, r() * 512, 10 + r() * 90];
      const s = c.createLinearGradient(0, y, 0, y + l);
      s.addColorStop(0, 'rgba(112,62,34,.5)');
      s.addColorStop(1, 'rgba(112,62,34,0)');
      c.fillStyle = s;
      c.fillRect(x, y, 2 + r() * 6, l);
    }
  });
  inside(R.siding, () => {
    for (let y = 0; y < 32; y++) {
      const s = c.createLinearGradient(0, y * 16, 0, y * 16 + 16);
      s.addColorStop(0, '#6d6e6b');
      s.addColorStop(0.18, '#b9bab4');
      s.addColorStop(1, '#a2a39d');
      c.fillStyle = s;
      c.fillRect(0, y * 16, 512, 16);
    }
    grain(R.siding, 4000, 0.14);
  });
  inside(R.stucco, () => {
    c.fillStyle = '#93918a';
    c.fillRect(0, 0, 512, 512);
    grain(R.stucco, 14000, 0.16);
  });
  inside(R.shingle, () => {
    for (let y = 0; y < 26; y++)
      for (let x = -1; x < 17; x++) {
        const v = 44 + r() * 26;
        c.fillStyle = `rgb(${v},${v},${v + 3})`;
        c.fillRect(x * 32 + (y % 2 ? 16 : 0), y * 19.7, 31, 18.6);
      }
  });
  inside(R.block, () => {
    c.fillStyle = '#6f706c';
    c.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 20; y++)
      for (let x = -1; x < 10; x++) {
        const v = 128 + r() * 18;
        c.fillStyle = `rgb(${v},${v},${v - 5})`;
        c.fillRect(x * 51.2 + (y % 2 ? 25.6 : 0) + 1, y * 25.6 + 1, 49.2, 23.6);
      }
    grain(R.block, 5000, 0.16);
  });
  const both = (k: Region, x: number, y: number, w: number, h: number, colour: string, glow: string) => {
    c.fillStyle = colour;
    c.fillRect(k.x + x, k.y + y, w, h);
    g.fillStyle = glow;
    g.fillRect(k.x + x, k.y + y, w, h);
  };
  // a shop front 6 m wide, 3 m tall: a panelled foot, two panes, the door between them set back
  const shop = (k: Region, lit: boolean) => {
    both(k, 0, 0, 768, 384, '#23211e', '#000');
    for (const [x, w] of [[24, 270], [474, 270]] as const) {
      both(k, x, 44, w, 250, lit ? '#6d5a3c' : '#0d1114', lit ? '#57431f' : '#000');
      if (lit) for (let i = 0; i < 26; i++) { // what stands in the window, dark against the light
        const [bw, bh] = [14 + r() * 26, 16 + r() * 60];
        const [bx, by] = [x + 4 + r() * (w - bw - 8), 294 - bh - (i % 2 ? 92 : 0)];
        both(k, bx, by, bw, bh, `rgb(${40 + r() * 70},${36 + r() * 46},${26 + r() * 36})`, `rgba(20,14,6,.8)`);
      }
      c.strokeStyle = '#4b463d';
      c.lineWidth = 8;
      c.strokeRect(k.x + x, k.y + 44, w, 250);
      both(k, x, 308, w, 62, '#35312a', '#000');
    }
    both(k, 322, 60, 124, 324, '#15130f', '#000');
    both(k, 338, 78, 92, 180, lit ? '#5a4a30' : '#0b0e10', lit ? '#33260f' : '#000');
  };
  shop(R.shopLit, true);
  shop(R.shopDark, false);
  inside(R.roller, () => {
    for (let y = 0; y < 24; y++) {
      const s = c.createLinearGradient(0, y * 16, 0, y * 16 + 16);
      s.addColorStop(0, '#4a4f51');
      s.addColorStop(0.5, '#8c9294');
      s.addColorStop(1, '#5a6062');
      c.fillStyle = s;
      c.fillRect(0, y * 16, 384, 16);
    }
    grain(R.roller, 1500, 0.25);
  });
  const win = (k: Region, pane: string, glow: string) => {
    both(k, 0, 0, k.w, k.h, '#b4b2a8', '#000');
    for (const y of [10, 101]) both(k, 10, y, 108, 81, pane, glow);
  };
  win(R.winDark, '#0b1014', '#000');
  win(R.winLit, '#8a6d3e', '#8a6428');
  win(R.winShade, '#6a5a42', '#3d2f18');
  both(R.winShade, 10, 10, 108, 62, '#8d8063', '#5a4726');
  win(R.winBoard, '#5b4a35', '#000');
  for (let i = 1; i < 6; i++) both(R.winBoard, 4, i * 32, 120, 3, '#1d1712', '#000');
  both(R.door, 0, 0, 128, 256, '#a9a79c', '#000');
  both(R.door, 10, 10, 108, 246, '#3d2f27', '#000');
  both(R.door, 26, 26, 76, 70, '#10151a', '#000');
  both(R.door, 26, 118, 76, 112, '#33271f', '#000');
  both(R.sash, 0, 0, 384, 192, '#3c4040', '#000');
  for (let x = 0; x < 6; x++) for (let y = 0; y < 3; y++) both(R.sash, 6 + x * 63, 6 + y * 62, 57, 56, r() < 0.12 ? '#4a5052' : '#0e1417', '#000');
  both(R.plain, -8, -8, 80, 80, '#ffffff', '#000');
  both(R.lamp, -8, -8, 80, 80, '#ffe2ac', '#ffd38a');
  const plates = ['#23382e', '#26303f', '#3f2620', '#3a3226'];
  SIGNS.forEach((s, i) => {
    const k = signReg(s);
    both(k, 0, 0, k.w, k.h, plates[i % 4], '#000');
    c.strokeStyle = '#b9b08f';
    c.lineWidth = 3;
    c.strokeRect(k.x + 6, k.y + 6, k.w - 12, k.h - 12);
    c.fillStyle = '#d8cfae';
    c.font = '700 52px "Cormorant Garamond", Georgia, serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(s.split('').join('\u200a'), k.x + k.w / 2, k.y + k.h / 2 + 3);
  });
}

/** Collects one building's faces; `geometry(side)` turns them out for the right (1) or the left (-1) of the road. */
class Front {
  private at: P3[][] = [];
  private uv: [number, number][][] = [];
  private tint: Tint[] = [];
  private n: P3[] = [];

  quad(p: [P3, P3, P3, P3], n: P3, k: Region, tint: Tint = WHITE, part: [number, number, number, number] = [0, 0, 1, 1]): void {
    const pad = 2;
    const [u0, v0, u1, v1] = part;
    const U = (u: number) => (k.x + pad + u * (k.w - pad * 2)) / SHEET;
    const V = (v: number) => 1 - (k.y + pad + (1 - v) * (k.h - pad * 2)) / SHEET;
    this.at.push(p);
    this.uv.push([[U(u0), V(v0)], [U(u1), V(v0)], [U(u1), V(v1)], [U(u0), V(v1)]]);
    this.tint.push(tint);
    this.n.push(n);
  }

  /** A flat wall from `o` along `right` (w metres) and `up` (h metres), its picture repeated by its own size. */
  wall(o: P3, right: P3, w: number, up: P3, h: number, n: P3, id: RegionId, tint: Tint): void {
    const k = R[id];
    const at = (s: number, t: number): P3 => [o[0] + right[0] * s + up[0] * t, o[1] + right[1] * s + up[1] * t, o[2] + right[2] * s + up[2] * t];
    if (id === 'plain' || id === 'lamp') return this.quad([at(0, 0), at(w, 0), at(w, h), at(0, h)], n, k, tint, [0.3, 0.3, 0.7, 0.7]);
    for (let s = 0; s < w - 1e-4; s += k.mw)
      for (let t = 0; t < h - 1e-4; t += k.mh) {
        const [s1, t1] = [Math.min(w, s + k.mw), Math.min(h, t + k.mh)];
        this.quad([at(s, t), at(s1, t), at(s1, t1), at(s, t1)], n, k, tint, [0, 0, (s1 - s) / k.mw, (t1 - t) / k.mh]);
      }
  }

  /** A box: its front, its two ends and its top (snow lying on it, unless told). No back and no underside but for `under`. */
  box(a0: number, a1: number, y0: number, y1: number, d0: number, d1: number, id: RegionId, tint: Tint, top: Tint | null = SNOW, under = false): void {
    this.wall([a0, y0, d0], [1, 0, 0], a1 - a0, [0, 1, 0], y1 - y0, [0, 0, -1], id, tint);
    this.wall([a0, y0, d1], [0, 0, -1], d1 - d0, [0, 1, 0], y1 - y0, [-1, 0, 0], id, tint);
    this.wall([a1, y0, d0], [0, 0, 1], d1 - d0, [0, 1, 0], y1 - y0, [1, 0, 0], id, tint);
    if (top) this.wall([a0, y1, d0], [1, 0, 0], a1 - a0, [0, 0, 1], d1 - d0, [0, 1, 0], 'plain', top);
    if (under) this.wall([a0, y0, d1], [1, 0, 0], a1 - a0, [0, 0, -1], d1 - d0, [0, -1, 0], 'plain', TRIM);
  }

  /** A picture hung flat on a front at depth `d`. */
  pic(k: Region, a: number, y: number, w: number, h: number, d: number, tint: Tint = WHITE): void {
    this.quad([[a - w / 2, y, d], [a + w / 2, y, d], [a + w / 2, y + h, d], [a - w / 2, y + h, d]], [0, 0, -1], k, tint);
  }

  /** A window in its frame, a sill under it with a line of snow. */
  window(k: Region, a: number, y: number, w: number, h: number, d: number): void {
    this.pic(k, a, y, w, h, d - 0.03);
    this.box(a - w / 2 - 0.08, a + w / 2 + 0.08, y - 0.1, y, d - 0.12, d, 'plain', [0.3, 0.29, 0.27]);
    this.box(a - w / 2 - 0.08, a + w / 2 + 0.08, y + h, y + h + 0.12, d - 0.07, d, 'plain', [0.26, 0.25, 0.23], null);
  }

  /** A pitched roof whose gable looks at the road: two snowy slopes, the gable wall under them. */
  gable(a0: number, a1: number, y: number, rise: number, d0: number, d1: number, id: RegionId, tint: Tint): void {
    const m = (a0 + a1) / 2;
    const w = a1 - a0;
    const k = R[id];
    // the gable in strips, so its boards keep their size
    const rows = Math.max(3, Math.ceil(rise / 0.8));
    for (let i = 0; i < rows; i++) {
      const [t0, t1] = [i / rows, (i + 1) / rows];
      const [h0, h1] = [(w / 2) * (1 - t0), (w / 2) * (1 - t1)];
      for (const s of [-1, 1] as const) {
        const [p0, p1] = [h0 / k.mw, h1 / k.mw];
        const q: [P3, P3, P3, P3] = [[m, y + rise * t0, d0], [m + s * h0, y + rise * t0, d0], [m + s * h1, y + rise * t1, d0], [m, y + rise * t1, d0]];
        this.quad(q, [0, 0, -1], k, tint, [0, 0, Math.min(1, Math.max(p0, p1)), rise / rows / k.mh]);
      }
    }
    const o = 0.35; // eaves
    const slope = Math.hypot(w / 2, rise);
    const e = o / slope;
    for (const s of [-1, 1] as const) {
      const low: P3 = [m + s * (w / 2) * (1 + e), y - rise * e, d0 - o];
      const n: P3 = [(s * rise) / slope, w / 2 / slope, 0];
      this.quad([low, [low[0], low[1], d1], [m, y + rise, d1], [m, y + rise, d0 - o]], n, R.plain, SNOW, [0.3, 0.3, 0.7, 0.7]);
      // the board along the edge of the roof
      this.quad([[low[0], low[1] - 0.22, d0 - o], [m, y + rise - 0.22, d0 - o], [m, y + rise, d0 - o], low], [0, 0, -1], R.plain, [0.34, 0.34, 0.32], [0.3, 0.3, 0.7, 0.7]);
    }
  }

  /** A round thing standing up (a tank, a leg, a spire when r1 is 0). */
  round(a: number, d: number, y0: number, y1: number, r0: number, r1: number, tint: Tint, sides = 10): void {
    for (let i = 0; i < sides; i++) {
      const [t0, t1] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
      const on = (t: number, q: number, y: number): P3 => [a + Math.cos(t) * q, y, d + Math.sin(t) * q];
      const m = (t0 + t1) / 2;
      this.quad([on(t0, r0, y0), on(t1, r0, y0), on(t1, r1, y1), on(t0, r1, y1)], [Math.cos(m), (r0 - r1) / (y1 - y0), Math.sin(m)], R.plain, tint, [0.3, 0.3, 0.7, 0.7]);
    }
  }

  geometry(side: 1 | -1): THREE.BufferGeometry {
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const turn = (p: P3): [number, number, number] => [side * p[2], p[1], side * p[0]];
    const [e1, e2, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    this.at.forEach((q, i) => {
      const w = q.map(turn);
      n.set(...turn(this.n[i])).normalize();
      e1.set(w[1][0] - w[0][0], w[1][1] - w[0][1], w[1][2] - w[0][2]);
      e2.set(w[2][0] - w[0][0], w[2][1] - w[0][1], w[2][2] - w[0][2]);
      const base = pos.length / 3;
      w.forEach((p, k) => {
        pos.push(...p);
        nor.push(n.x, n.y, n.z);
        uv.push(...this.uv[i][k]);
        col.push(...this.tint[i]);
      });
      // wound to face the way its normal says
      idx.push(...(e1.cross(e2).dot(n) > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((k) => base + k));
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }
}

type Rnd = () => number;
const pick = <T>(r: Rnd, l: readonly T[]): T => l[Math.floor(r() * l.length) % l.length];
/** Most windows of the town are dark at five in the morning. */
const pane = (r: Rnd): Region => (r() < 0.1 ? R.winLit : r() < 0.14 ? R.winShade : R.winDark);
const BRICKS: Tint[] = [[0.72, 0.66, 0.62], [0.55, 0.56, 0.6], [0.8, 0.72, 0.6], [0.5, 0.42, 0.4]];

/** A row of old brick shops, flats over them. */
function shops(f: Front, r: Rnd, names: SignId[], storeys: number): number {
  const U = 6.4;
  const len = names.length * U;
  names.forEach((name, i) => {
    const a = -len / 2 + U * (i + 0.5);
    const tint = BRICKS[(i + Math.floor(r() * 4)) % 4];
    const h = 4 + (storeys - 1) * 3.1 + (i % 2) * 0.35;
    f.box(a - U / 2, a + U / 2, 0, h, 0, 11, 'brick', tint);
    const lit = r() < 0.22;
    f.pic(lit ? R.shopLit : R.shopDark, a, 0.05, 6, 3, -0.04);
    f.box(a - 3.1, a + 3.1, 3.1, 3.75, -0.16, 0, 'plain', [0.12, 0.11, 0.1]);
    f.pic(signReg(name), a, 3.13, 4.6, 0.575, -0.18);
    if (r() < 0.5) { // an awning let down over the window, snow in its lap
      const c: Tint = pick(r, [[0.16, 0.24, 0.2], [0.3, 0.12, 0.1], [0.2, 0.22, 0.3]] as Tint[]);
      f.quad([[a - 2.9, 2.55, -1.15], [a + 2.9, 2.55, -1.15], [a + 2.9, 3.1, -0.1], [a - 2.9, 3.1, -0.1]], [0, 0.88, -0.47], R.plain, SNOW, [0.3, 0.3, 0.7, 0.7]);
      f.quad([[a - 2.9, 2.32, -1.15], [a + 2.9, 2.32, -1.15], [a + 2.9, 2.55, -1.15], [a - 2.9, 2.55, -1.15]], [0, 0, -1], R.plain, c, [0.3, 0.3, 0.7, 0.7]);
    }
    for (let s = 1; s < storeys; s++) for (const k of [-1.9, 0, 1.9]) f.window(r() < 0.06 ? R.winBoard : pane(r), a + k, 4.75 + (s - 1) * 3.1, 1.05, 1.65, 0);
    // the cornice, standing out in two steps
    f.box(a - U / 2, a + U / 2, h - 0.45, h - 0.2, -0.16, 0, 'plain', [0.24, 0.22, 0.2]);
    f.box(a - U / 2, a + U / 2, h - 0.2, h + 0.08, -0.3, 0.2, 'plain', [0.28, 0.26, 0.23]);
  });
  return len;
}

/** A corrugated warehouse with loading doors. */
function warehouse(f: Front, r: Rnd): number {
  const len = 26;
  const tint: Tint = pick(r, [[0.7, 0.75, 0.78], [0.6, 0.66, 0.6]] as Tint[]);
  f.box(-13, 13, 0, 0.9, 1.94, 18, 'block', [0.8, 0.8, 0.8], null);
  f.box(-13, 13, 0.9, 6.4, 2, 18, 'metal', tint);
  f.box(-13.2, 13.2, 6.3, 6.6, 1.8, 18, 'plain', [0.2, 0.21, 0.22]);
  for (const a of [-8.6, -4, 0.6]) {
    f.box(a - 1.75, a + 1.75, 0.9, 4.35, 1.86, 2, 'plain', TRIM, null);
    f.pic(R.roller, a, 0.95, 3.2, 3.2, 1.84);
    f.box(a - 1.9, a + 1.9, 4.45, 4.6, 0.7, 2, 'plain', [0.16, 0.17, 0.18], SNOW, true);
    for (const s of [-1.5, 1.5]) f.box(a + s - 0.14, a + s + 0.14, 0.45, 0.88, 1.7, 1.94, 'plain', [0.03, 0.03, 0.03], null);
  }
  for (const a of [5.6, 9.8]) f.pic(R.sash, a, 4.3, 3.4, 1.5, 1.96);
  f.pic(R.door, 7.7, 0.02, 1, 2.1, 1.9);
  f.box(7.4, 8, 2.5, 2.62, 1.6, 2, 'lamp', WHITE, null, true);
  f.pic(signReg('COLD STORAGE'), -4, 5.05, 7.4, 0.95, 1.94);
  return len;
}

/** A garage of painted block, two bays, its office at the end. */
function garage(f: Front, r: Rnd): number {
  f.box(-9, 9, 0, 4.3, 3.5, 14, 'block', pick(r, [[0.85, 0.85, 0.8], [0.62, 0.7, 0.72]] as Tint[]));
  f.box(-9.1, 9.1, 4.1, 4.5, 3.35, 14, 'plain', [0.3, 0.1, 0.08]);
  for (const a of [-6.2, -2.2]) {
    f.box(a - 1.8, a + 1.8, 0, 3.4, 3.4, 3.5, 'plain', TRIM, null);
    f.pic(R.roller, a, 0.02, 3.3, 3.2, 3.38);
  }
  f.pic(R.shopDark, 4.6, 0.05, 6, 2.9, 3.44);
  f.pic(signReg('AUTO REPAIR'), -4.2, 4.65, 5.6, 0.7, 3.5);
  for (const a of [-6.6, -1.8]) f.box(a - 0.06, a + 0.06, 4.5, 5.35, 3.55, 3.67, 'plain', TRIM, null);
  // tyres stacked by the bay doors
  for (const [a, n] of [[0.35, 4], [1.05, 3]] as const) for (let i = 0; i < n; i++) f.round(a, 2.95, i * 0.21, i * 0.21 + 0.2, 0.33, 0.33, [0.035, 0.035, 0.035], 12);
  return 18;
}

/** A clapboard house, its gable to the road, a porch in front. */
function house(f: Front, r: Rnd): number {
  const tint: Tint = pick(r, [[0.82, 0.82, 0.78], [0.56, 0.64, 0.68], [0.74, 0.68, 0.5], [0.52, 0.58, 0.48]] as Tint[]);
  const d = 4.5;
  f.box(-4, 4, 0, 5.5, d, d + 10, 'siding', tint, null);
  f.gable(-4, 4, 5.5, 3.1, d, d + 10, 'siding', tint);
  for (const a of [-2.3, 2.3]) f.window(pane(r), a, 3.6, 1, 1.45, d);
  f.window(pane(r), 0, 6.1, 0.8, 1.1, d);
  f.window(pane(r), -2.3, 1.05, 1.3, 1.45, d);
  f.pic(R.door, 1.7, 0.42, 1, 2.1, d - 0.03);
  // the porch: floor, posts, rail, roof
  f.box(-4, 4, 0, 0.4, d - 2.1, d, 'plain', [0.2, 0.18, 0.16]);
  for (const a of [-3.85, -1.3, 0.75, 3.85]) f.box(a - 0.07, a + 0.07, 0.4, 2.8, d - 2, d - 1.86, 'plain', [0.5, 0.5, 0.47], null);
  f.box(-3.85, 0.75, 1.15, 1.24, d - 1.98, d - 1.88, 'plain', [0.5, 0.5, 0.47]);
  for (let a = -3.6; a < 0.7; a += 0.32) f.box(a - 0.02, a + 0.02, 0.4, 1.15, d - 1.95, d - 1.91, 'plain', [0.46, 0.46, 0.43], null);
  f.box(-4.25, 4.25, 2.8, 3.02, d - 2.35, d, 'plain', [0.42, 0.42, 0.4], SNOW, true);
  if (r() < 0.4) f.box(1.55, 1.85, 2.55, 2.68, d - 0.2, d - 0.02, 'lamp', WHITE, null, true);
  f.box(2.2, 3, 5.6, 9.1, d + 5, d + 5.8, 'brick', BRICKS[0]);
  return 9.5;
}

/** A small wooden church: a gable front, its tower and spire over the door. */
function church(f: Front): number {
  const t: Tint = [0.86, 0.86, 0.84];
  f.box(-5, 5, 0, 4.8, 7, 24, 'siding', t, null);
  f.gable(-5, 5, 4.8, 4.4, 7, 24, 'siding', t);
  f.box(-1.7, 1.7, 0, 10.4, 5.4, 8.8, 'siding', t);
  f.box(-1.85, 1.85, 10.3, 10.6, 5.25, 8.95, 'plain', [0.4, 0.4, 0.38]);
  f.round(0, 7.1, 10.6, 17.2, 2.1, 0.03, [0.17, 0.18, 0.2], 4);
  f.pic(R.winBoard, 0, 7.6, 1.2, 1.9, 5.36, [0.5, 0.5, 0.5]);
  f.pic(R.door, -0.62, 0.45, 1.2, 2.6, 5.36);
  f.pic(R.door, 0.62, 0.45, 1.2, 2.6, 5.36);
  f.box(-2, 2, 0, 0.42, 4.2, 5.4, 'plain', [0.3, 0.3, 0.29]);
  for (const a of [-3.4, 3.4]) f.window(R.winDark, a, 1.6, 0.9, 2.5, 7);
  return 13;
}

/** Three floors of offices from the sixties: bands of glass between bands of render. */
function offices(f: Front, r: Rnd): number {
  f.box(-9, 9, 0, 10.6, 1, 14, 'stucco', pick(r, [[0.82, 0.8, 0.74], [0.68, 0.72, 0.74]] as Tint[]));
  for (let s = 0; s < 3; s++)
    for (let i = 0; i < 6; i++) {
      const a = -7.5 + i * 3;
      if (s === 0 && i === 2) continue;
      f.pic(R.sash, a, 1.1 + s * 3.4, 2.7, 1.6, 0.95);
      f.box(a - 1.5, a + 1.5, 0.95 + s * 3.4, 1.08 + s * 3.4, 0.8, 1, 'plain', [0.34, 0.34, 0.32]);
    }
  f.pic(R.door, -1.95, 0.05, 1.05, 2.3, 0.94);
  f.pic(R.door, -0.9, 0.05, 1.05, 2.3, 0.94);
  f.box(-3, 0.2, 2.6, 2.8, -0.5, 1, 'plain', [0.32, 0.32, 0.3], SNOW, true);
  f.pic(signReg('INSURANCE'), 4.5, 2.95, 4.4, 0.55, 0.94);
  f.box(-9.05, 9.05, 10.4, 10.75, 0.9, 14, 'plain', [0.3, 0.3, 0.28]);
  return 18;
}

/** A yard behind a fence with the town's water tower in it. */
function tower(f: Front): number {
  for (let a = -9; a <= 9; a += 2.25) f.box(a - 0.04, a + 0.04, 0, 2.1, 1.5, 1.58, 'plain', [0.28, 0.29, 0.3], null);
  for (const y of [0.35, 1.2, 2]) f.box(-9, 9, y, y + 0.05, 1.52, 1.56, 'plain', [0.26, 0.27, 0.28]);
  for (const [a, d] of [[-2.6, 8], [2.6, 8], [-2.6, 13.2], [2.6, 13.2]] as const) f.round(a, d, 0, 13.4, 0.17, 0.15, [0.22, 0.23, 0.24], 6);
  for (const y of [4.4, 8.8]) {
    f.box(-2.6, 2.6, y, y + 0.14, 7.95, 8.05, 'plain', [0.22, 0.23, 0.24]);
    f.box(-2.6, 2.6, y, y + 0.14, 13.15, 13.25, 'plain', [0.22, 0.23, 0.24]);
  }
  f.round(0, 10.6, 0, 13.4, 0.28, 0.28, [0.25, 0.26, 0.27], 8);
  f.round(0, 10.6, 12.6, 13.4, 1.4, 3.5, [0.42, 0.45, 0.45], 14);
  f.round(0, 10.6, 13.4, 18, 3.5, 3.5, [0.5, 0.53, 0.53], 14);
  f.round(0, 10.6, 18, 19.7, 3.7, 0.1, SNOW, 14);
  f.box(4.6, 8, 0, 2.6, 5, 8.4, 'block', [0.7, 0.7, 0.68]);
  f.pic(R.door, 6.3, 0.02, 1, 2.1, 4.96);
  return 19;
}

/** An empty lot: a hoarding over the snow, a heap of rubble. */
function lot(f: Front, r: Rnd): number {
  for (const a of [-3.2, 0, 3.2]) f.box(a - 0.09, a + 0.09, 0, 5.4, 4.2, 4.38, 'plain', [0.2, 0.17, 0.14], null);
  f.box(-4.2, 4.2, 2.4, 5.5, 4.02, 4.2, 'plain', [0.33, 0.33, 0.3]);
  f.pic(signReg('FEED & SEED'), 0, 3.5, 7.4, 0.93, 3.99);
  for (let i = 0; i < 9; i++) {
    const [a, d, q] = [-6 + r() * 12, 6 + r() * 5, 0.6 + r() * 1.1];
    f.round(a, d, -0.05, q * 0.75, q * 1.5, q * 0.2, i % 3 ? SNOW : [0.2, 0.19, 0.18], 7);
  }
  return 14;
}

/** Four floors of brick flats: one or two of them still belong in the row. */
function flats(f: Front, r: Rnd): number {
  const tint = pick(r, BRICKS);
  f.box(-8, 8, 0, 13, 0.5, 14, 'brick', tint);
  for (let s = 0; s < 4; s++) for (const a of [-6.4, -4, -1.6, 1.6, 4, 6.4]) f.window(pane(r), a, 1.3 + s * 3.05, 1.1, 1.6, 0.5);
  f.box(-0.75, 0.75, 0, 0.3, -0.7, 0.5, 'plain', [0.3, 0.3, 0.29]);
  f.pic(R.door, 0, 0.3, 1.1, 2.2, 0.46);
  f.box(-8.1, 8.1, 12.8, 13.15, 0.3, 14, 'plain', [0.27, 0.25, 0.23]);
  return 16;
}

export type RoadsideKind = 'shops2' | 'shops3' | 'warehouse' | 'garage' | 'house' | 'church' | 'offices' | 'tower' | 'lot' | 'flats';

export interface Roadside {
  /** One building, its front on the x = 0 plane of its own group, `side` 1 for the right of a road that runs to -z. */
  build(kind: RoadsideKind, side: 1 | -1, seed: number): { mesh: THREE.Mesh; len: number };
}

export function roadside(L: LevelBuilder): Roadside {
  const glow = document.createElement('canvas');
  glow.width = glow.height = SHEET;
  const map = canvasTex(L, SHEET, SHEET, (c) => drawSheet(c, glow.getContext('2d')!));
  // what glows needs no fine detail: half the size, a quarter of the memory
  const emissiveMap = canvasTex(L, SHEET / 2, SHEET / 2, (c) => c.drawImage(glow, 0, 0, SHEET / 2, SHEET / 2));
  const mat = L.mat({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.93, vertexColors: true });
  return {
    build(kind, side, seed) {
      const f = new Front();
      const r = rng(seed * 7919 + 13);
      for (let i = 0; i < 5; i++) r();
      const first = Math.floor(r() * 5);
      const names = (n: number) => Array.from({ length: n }, (_, i) => SIGNS[(first + i) % 6]);
      const len =
        kind === 'shops2' ? shops(f, r, names(3), 2)
        : kind === 'shops3' ? shops(f, r, names(2), 3)
        : kind === 'warehouse' ? warehouse(f, r)
        : kind === 'garage' ? garage(f, r)
        : kind === 'house' ? house(f, r)
        : kind === 'church' ? church(f)
        : kind === 'offices' ? offices(f, r)
        : kind === 'tower' ? tower(f)
        : kind === 'lot' ? lot(f, r)
        : flats(f, r);
      const mesh = new THREE.Mesh(L.track(f.geometry(side)), mat);
      mesh.userData.noRay = true;
      return { mesh, len };
    },
  };
}
