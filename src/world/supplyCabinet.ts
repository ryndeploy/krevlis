import * as THREE from 'three';
import type { LevelBuilder } from '../game/level';
import { mergeScenery } from '../game/mergeLevel';
import { sign } from './kit';
import { makeSpareCell, CARD_T, CELL_R } from './spareCell';

/**
 * The squad's supply cabinet (비품함, 2026-12-26): a two-door steel cupboard, 0.92 x 0.46 x 1.83 m, where the spare
 * flashlight cells are kept. Its back against the wall at z 0, its doors to +z, its foot at y 0, its middle at x 0.
 */
export interface SupplyCabinet {
  g: THREE.Group;
  /** Both doors: 0 shut .. 1 open. What is on the shelves is drawn only while they are not shut. */
  open(k: number): void;
  /** The cells on the shelf, gone once taken. */
  cells: THREE.Group;
  /** Moved or hidden in play: to be left out of the station's merging. */
  apart: THREE.Object3D[];
}

const W = 0.92;
const D = 0.46;
const H = 1.83;
/** Where the cells lie: on the shelf at chest height, near its edge. */
export const CELLS_AT: [number, number, number] = [0.16, 1.17, D - 0.13];

export function supplyCabinet(L: LevelBuilder): SupplyCabinet {
  const g = new THREE.Group();
  const shell = L.mat({ color: 0x66716a, roughness: 0.5, metalness: 0.35 });
  const inner = L.mat({ color: 0x8b938c, roughness: 0.65, metalness: 0.2 });
  const dark = L.mat({ color: 0x1b1d1c, roughness: 0.6 });
  const steel = L.mat({ color: 0xb4b8b5, roughness: 0.35, metalness: 0.7 });
  const x = W / 2;
  const box = (a: [number, number, number], b: [number, number, number], m: THREE.Material, parent: THREE.Object3D = g, shadow = false) => {
    const o = L.box(a, b, m, { parent, shadow });
    o.userData.noRay = true;
    return o;
  };
  box([-x + 0.02, 0, 0.03], [x - 0.02, 0.07, D - 0.05], dark); // the plinth, set back
  box([-x, 0.07, 0], [-x + 0.018, H, D - 0.02], shell, g, true);
  box([x - 0.018, 0.07, 0], [x, H, D - 0.02], shell, g, true);
  box([-x, H - 0.02, 0], [x, H, D - 0.02], shell, g, true);
  box([-x, 0.07, 0], [x, 0.1, D - 0.02], shell);
  box([-x, 0.07, 0], [x, H, 0.012], inner);

  // ---- on the shelves
  const inside = new THREE.Group();
  g.add(inside);
  const card = L.mat({ color: 0x9a7f58, roughness: 0.92 });
  const paper = L.mat({ color: 0xdedbd0, roughness: 0.9 });
  const blue = L.mat({ color: 0x3f5f80, roughness: 0.7 });
  const red = L.mat({ color: 0x8c3a2e, roughness: 0.6 });
  const put = (a: [number, number, number], b: [number, number, number], m: THREE.Material) => box(a, b, m, inside);
  const shelves = [0.42, 0.79, CELLS_AT[1] - 0.02, 1.5];
  for (const y of shelves) put([-x + 0.018, y, 0.012], [x - 0.018, y + 0.02, D - 0.05], inner);
  // copy paper and a carton at the foot, boxes of gloves, forms, evidence bags, flares, a first-aid box
  for (const [bx, n] of [[-0.3, 4], [-0.05, 3]] as const) for (let i = 0; i < n; i++) put([bx - 0.11, 0.1 + i * 0.055, 0.08], [bx + 0.11, 0.152 + i * 0.055, 0.38], i % 2 ? paper : blue);
  put([0.12, 0.1, 0.06], [0.42, 0.34, 0.38], card);
  for (let i = 0; i < 3; i++) put([-0.4, 0.44 + i * 0.09, 0.12], [-0.16, 0.525 + i * 0.09, 0.36], i === 1 ? paper : blue);
  put([-0.08, 0.44, 0.1], [0.38, 0.6, 0.36], card);
  put([-0.4, 0.81, 0.1], [-0.08, 1.02, 0.36], card);
  put([0.0, 0.81, 0.12], [0.24, 0.98, 0.34], paper);
  put([0.27, 0.81, 0.12], [0.41, 0.93, 0.34], red);
  put([-0.4, CELLS_AT[1], 0.1], [-0.14, CELLS_AT[1] + 0.17, 0.34], paper);
  put([-0.4, 1.52, 0.1], [0.0, 1.72, 0.36], card);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.017, 0.017, 0.26, 12)), red);
    f.rotation.x = Math.PI / 2;
    f.position.set(0.14 + i * 0.038, 1.537, 0.24);
    f.userData.noRay = true;
    inside.add(f);
  }
  // packing tape over the cartons, first-aid cross, and what each box says it holds
  const tape = L.mat({ color: 0xbfa77c, roughness: 0.45 });
  for (const [a, b] of [[[0.12, 0.1, 0.06], [0.42, 0.34, 0.38]], [[-0.08, 0.44, 0.1], [0.38, 0.6, 0.36]], [[-0.4, 0.81, 0.1], [-0.08, 1.02, 0.36]], [[-0.4, 1.52, 0.1], [0.0, 1.72, 0.36]]]) {
    const m = (a[0] + b[0]) / 2;
    put([m - 0.024, a[1] + 0.001, b[2]], [m + 0.024, b[1] + 0.0008, b[2] + 0.0008], tape);
    put([m - 0.024, b[1], a[2]], [m + 0.024, b[1] + 0.0008, b[2] + 0.0008], tape);
  }
  put([0.332, 0.843, 0.34], [0.348, 0.897, 0.3412], paper);
  put([0.313, 0.862, 0.34], [0.367, 0.878, 0.3412], paper);
  for (const [text, cx, cy, z, w] of [['EVIDENCE BAGS', -0.29, 1.62, 0.36, 0.17], ['GLOVES  L', -0.27, 1.255, 0.34, 0.2], ['CASE FORMS', -0.31, 0.9, 0.36, 0.15], ['BARRIER TAPE', 0.27, 0.51, 0.36, 0.17], ['WIPES', 0.12, 0.9, 0.34, 0.16]] as const) {
    const s = sign(L, text, w, 0.045, { bg: '#e6e2d4', fg: '#23282a' });
    s.position.set(cx, cy, z + 0.0015);
    s.userData.noRay = true;
    inside.add(s);
  }
  const cells = new THREE.Group();
  for (const [dx, dz, ry] of [[0, 0, 0.12], [0.125, -0.01, -0.16]] as const) {
    const c = makeSpareCell(L);
    c.position.set(CELLS_AT[0] + dx, CELLS_AT[1] + CELL_R + CARD_T, CELLS_AT[2] + dz);
    c.rotation.y = ry;
    cells.add(c);
  }

  // ---- the doors: pressed vents at head and foot, a lever on the right one, the label across the left
  const leaf = (s: -1 | 1) => {
    const d = new THREE.Group();
    d.position.set(s * x, 0, D - 0.02);
    const at = (a: number, b: number): [number, number] => (s < 0 ? [a, b] : [-b, -a]);
    const [x0, x1] = at(0.002, x - 0.002);
    box([x0, 0.075, 0], [x1, H - 0.004, 0.02], shell, d, true);
    for (const y0 of [0.2, H - 0.26]) for (let i = 0; i < 4; i++) {
      const [v0, v1] = at(0.13, x - 0.13);
      box([v0, y0 + i * 0.022, 0.0195], [v1, y0 + i * 0.022 + 0.006, 0.0212], dark, d);
    }
    if (s > 0) {
      box([-x + 0.03, 0.93, 0.02], [-x + 0.06, 1.07, 0.026], steel, d);
      box([-x + 0.038, 0.98, 0.026], [-x + 0.052, 1.06, 0.046], steel, d);
    }
    g.add(d);
    return d;
  };
  const left = leaf(-1);
  const right = leaf(1);
  const label = sign(L, 'SUPPLIES', 0.3, 0.075, { bg: '#d9d6c8', fg: '#23282a' });
  label.position.set(x / 2, 1.42, 0.0215);
  label.userData.noRay = true;
  left.add(label);
  for (const o of [g, inside, left, right]) {
    const rest = o === g ? [inside, left, right] : [];
    rest.forEach((r) => (r.visible = false)); // each part merged by itself
    mergeScenery(o, (x2) => L.track(x2));
    rest.forEach((r) => (r.visible = true));
  }
  g.add(cells);
  return {
    g,
    cells,
    apart: [g],
    open(k) {
      left.rotation.y = -1.95 * k;
      right.rotation.y = 1.95 * k;
      inside.visible = k > 0;
      cells.visible = k > 0 && !cells.userData.taken;
    },
  };
}
