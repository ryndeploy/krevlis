/**
 * Soft, piled snow (2026-12-22, shared by the tenement's outside and the street): rounded ridges lying along edges
 * (kerbs, rails, step noses, bench slats) and lumps (a hydrant's head, banks by the road). Every piece is built from
 * rings of a half-round section, a little uneven, tapering to nothing at the ends so it closes round by itself; all of
 * them go into one mesh. Shared by CHAPTER 01 and CHAPTER 02 (the same street).
 */
import * as THREE from 'three';
import type { LevelBuilder } from '../game/level';

type V3 = [number, number, number];

/** Points across a ridge's section (a half round, 6 pieces). */
const SEG = 6;

export class SnowCaps {
  private p: number[] = [];
  private i: number[] = [];
  private seed: number;
  constructor(seed = 7) {
    this.seed = seed;
  }

  /** -0.5 .. 0.5, the same every time for the same seed. */
  private j(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647 - 0.5;
  }

  /** A rounded ridge of snow along a→b (sitting on top of an edge): `w` wide, `h` high at its fullest. */
  ridge(a: V3, b: V3, w: number, h: number): void {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-3) return;
    // across: level and square to the run
    let sx = -dz;
    let sz = dx;
    const sl = Math.hypot(sx, sz) || 1;
    sx /= sl;
    sz /= sl;
    const n = Math.max(2, Math.ceil(len / 0.2));
    const base = this.p.length / 3;
    for (let r = 0; r <= n; r++) {
      const t = r / n;
      // round at both ends: the section shrinks to nothing over about half a width
      const end = Math.min(t, 1 - t) * len;
      const s = Math.sqrt(Math.min(1, end / Math.max(0.02, w * 0.55)));
      const swell = 1 + 0.25 * this.j();
      for (let k = 0; k <= SEG; k++) {
        const th = (Math.PI * k) / SEG;
        const edge = k === 0 || k === SEG;
        const side = Math.cos(th) * (w / 2) * s * (edge ? 1 : 1 + 0.16 * this.j());
        const up = Math.sin(th) * h * s * swell * (edge ? 0 : 1 + 0.3 * this.j());
        this.p.push(a[0] + dx * t + sx * side, a[1] + dy * t + up, a[2] + dz * t + sz * side);
      }
    }
    const row = SEG + 1;
    for (let r = 0; r < n; r++)
      for (let k = 0; k < SEG; k++) {
        const q = base + r * row + k;
        // the first and last sections are drawn in to a point: half of each end's triangles would have no area
        if (r > 0) this.i.push(q, q + row, q + 1);
        if (r < n - 1) this.i.push(q + 1, q + row, q + row + 1);
      }
  }

  /** A lump of snow centred at `c` on the ground (or on a top): `rx` by `rz` across, `h` high. */
  lump(c: V3, rx: number, rz: number, h: number, LAT = 4, LON = 10): void {
    const base = this.p.length / 3;
    for (let la = 0; la <= LAT; la++) {
      const ph = (Math.PI / 2) * (la / LAT);
      for (let lo = 0; lo < LON; lo++) {
        const th = (Math.PI * 2 * lo) / LON;
        const rr = la === LAT ? 0 : 1 + 0.18 * this.j();
        const up = la === 0 ? 0 : Math.sin(ph) * h * (1 + 0.15 * this.j());
        this.p.push(c[0] + Math.cos(th) * Math.cos(ph) * rx * rr, c[1] + up, c[2] + Math.sin(th) * Math.cos(ph) * rz * rr);
      }
    }
    for (let la = 0; la < LAT; la++)
      for (let lo = 0; lo < LON; lo++) {
        const q = base + la * LON + lo;
        const q1 = base + la * LON + ((lo + 1) % LON);
        this.i.push(q, q1, q + LON);
        if (la < LAT - 1) this.i.push(q1, q1 + LON, q + LON); // the top ring is one point
      }
  }

  /**
   * A bank of snow along a→b: overlapping lumps of uneven size, so it reads as snow shovelled or blown there, soft and
   * piled, not as a moulded strip. `w` its width, `h` its height at the fullest, `step` how far apart the lumps sit.
   */
  bank(a: V3, b: V3, w: number, h: number, step = 0.45): void {
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const n = Math.max(1, Math.round(len / step));
    for (let k = 0; k <= n; k++) {
      const t = n === 0 ? 0.5 : k / n;
      const end = Math.min(t, 1 - t) * len;
      const s = Math.min(1, 0.45 + end / (w * 1.5));
      const r = (w / 2) * s * (0.8 + 0.45 * (this.j() + 0.5));
      this.lump([a[0] + (b[0] - a[0]) * t + this.j() * step * 0.4, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + this.j() * w * 0.2], r * (1.1 + 0.5 * (this.j() + 0.5)), r, h * s * (0.65 + 0.7 * (this.j() + 0.5)), 3, 7);
    }
  }

  /** How many triangles so far. */
  get tris(): number {
    return this.i.length / 3;
  }

  /**
   * Everything as one mesh for each square of `cell` metres (2026-12-28, less lag): over a wide yard, the snow behind the
   * eye is then not drawn. Each piece keeps the shading it had.
   */
  meshes(L: LevelBuilder, mat: THREE.Material, cell: number, parent: THREE.Object3D = L.root): THREE.Mesh[] {
    const whole = this.mesh(L, mat, parent);
    const g = whole.geometry;
    const [pos, nor] = [g.attributes.position, g.attributes.normal];
    const cells = new Map<string, { p: number[]; n: number[]; i: number[]; at: Map<number, number> }>();
    for (let t = 0; t < this.i.length; t += 3) {
      const v0 = this.i[t];
      const key = `${Math.floor(pos.getX(v0) / cell)},${Math.floor(pos.getZ(v0) / cell)}`;
      let c = cells.get(key);
      if (!c) cells.set(key, (c = { p: [], n: [], i: [], at: new Map() }));
      for (let k = 0; k < 3; k++) {
        const v = this.i[t + k];
        let to = c.at.get(v);
        if (to === undefined) {
          c.at.set(v, (to = c.p.length / 3));
          c.p.push(pos.getX(v), pos.getY(v), pos.getZ(v));
          c.n.push(nor.getX(v), nor.getY(v), nor.getZ(v));
        }
        c.i.push(to);
      }
    }
    parent.remove(whole);
    return [...cells.values()].map((c) => {
      const part = L.track(new THREE.BufferGeometry());
      part.setAttribute('position', new THREE.Float32BufferAttribute(c.p, 3));
      part.setAttribute('normal', new THREE.Float32BufferAttribute(c.n, 3));
      part.setIndex(c.i);
      const m = new THREE.Mesh(part, mat);
      m.receiveShadow = true;
      m.userData.noRay = true;
      m.userData.cell = true; // mergeLevel would make them one again
      parent.add(m);
      return m;
    });
  }

  /** Everything as one mesh. */
  mesh(L: LevelBuilder, mat: THREE.Material, parent: THREE.Object3D = L.root): THREE.Mesh {
    const g = L.track(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setIndex(this.i);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.userData.noRay = true;
    parent.add(m);
    return m;
  }
}
