import * as THREE from 'three';
import type { LevelBuilder } from '../game/level';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { textures } from '../game/textures';
import storeUrl from '../assets/street/store.webp';
import storeEmitUrl from '../assets/street/store_emit.webp';

/**
 * The corner store across the road (2026-12-28, user), a branch of QUIKSTOP, the chain the phones' card receipts name.
 * It keeps hours, 6 to 11: at night it is shut and only its coolers and its sign burn, so nobody in there saw a thing.
 * Looked at from over the road; nobody goes in. No lamp of its own: what glows is painted (store_emit), and the light on
 * the snow before it is a picture too.
 *
 * All its pictures are on one sheet, so the shop is one mesh and one draw call, and its panes and the light a second
 * and a third. And the umbrellas, here and in the lobby (umbrellaStand).
 */

type P3 = [number, number, number];
type Box = readonly [x0: number, y0: number, x1: number, y1: number];
const SHEET = [2048, 1024] as const;
const PIC = {
  wall: [0, 0, 768, 512],
  inside: [776, 0, 2040, 600],
  sign: [0, 620, 1500, 780],
  door: [1520, 612, 1720, 1012],
  closed: [1730, 612, 1890, 692],
  open: [1730, 700, 1890, 780],
  coffee: [1730, 790, 1890, 1010],
  salt: [1900, 612, 2040, 792],
  ice: [0, 790, 420, 1010],
  plain: [460, 810, 500, 850],
  lamp: [560, 810, 600, 850],
} as const satisfies Record<string, Box>;
type Pic = keyof typeof PIC;

const WHITE = 0xffffff;
const SNOW = 0x9da3a5;
const METAL = 0x4a4e50;

/** Collects quads and small solids into one coloured mesh. Metres; the front looks along +z. */
class Heap {
  private parts: THREE.BufferGeometry[] = [];

  add(g: THREE.BufferGeometry, color: number, m?: THREE.Matrix4): void {
    const flat = g.index ? g.toNonIndexed() : g;
    if (flat !== g) g.dispose();
    if (m) flat.applyMatrix4(m);
    const n = flat.attributes.position.count;
    const c = new THREE.Color(color);
    const rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
    flat.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    this.parts.push(flat);
  }

  /** A solid without a picture: its UVs all on the sheet's plain white patch. */
  solid(g: THREE.BufferGeometry, color: number, m?: THREE.Matrix4, pic: Pic = 'plain'): void {
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const [u, v] = [(PIC[pic][0] + PIC[pic][2]) / 2 / SHEET[0], 1 - (PIC[pic][1] + PIC[pic][3]) / 2 / SHEET[1]];
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u, v);
    this.add(g, color, m);
  }

  box(a: P3, b: P3, color: number, pic: Pic = 'plain'): void {
    const g = new THREE.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    this.solid(g, color, undefined, pic);
  }

  /** A picture (or the part `[u0, v0, u1, v1]` of it) on a `w` x `h` panel, its lower left corner at `at`, turned by `ry`. */
  pic(pic: Pic, at: P3, w: number, h: number, ry = 0, color = WHITE, part: Box = [0, 0, 1, 1]): void {
    const g = new THREE.PlaneGeometry(w, h);
    g.translate(w / 2, h / 2, 0);
    const [x0, y0, x1, y1] = PIC[pic];
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      const u = part[0] + uv.getX(i) * (part[2] - part[0]);
      const v = part[1] + uv.getY(i) * (part[3] - part[1]);
      uv.setXY(i, (x0 + 1.5 + u * (x1 - x0 - 3)) / SHEET[0], 1 - (y1 - 1.5 - v * (y1 - y0 - 3)) / SHEET[1]);
    }
    this.add(g, color, new THREE.Matrix4().makeRotationY(ry).setPosition(...at));
  }

  /** Painted block: 2.4 m of it across a picture, its green foot 1.6 m high once, the pale courses over it repeated. */
  wall(at: P3, w: number, y0: number, y1: number, ry = 0): void {
    const [cx, cz] = [Math.cos(ry), -Math.sin(ry)];
    for (let s = 0; s < w - 1e-4; s += 2.4)
      for (let y = 0; y < y1 - 1e-4; ) {
        const [v0, tall] = y < 1.6 ? [0, 1.6] : [0.5, 0.8];
        const [a, b] = [Math.max(y, y0), Math.min(y + tall, y1)];
        const wide = Math.min(2.4, w - s);
        if (b > a + 1e-4) this.pic('wall', [at[0] + cx * s, a, at[2] + cz * s], wide, b - a, ry, WHITE, [0, v0 + (a - y) / 1.6, wide / 2.4, v0 + (b - y) / 1.6]);
        y += tall;
      }
  }

  mesh(L: LevelBuilder, mat: THREE.Material): THREE.Mesh {
    const g = L.track(mergeGeometries(this.parts, false)!);
    for (const p of this.parts) p.dispose();
    const m = new THREE.Mesh(g, mat);
    m.userData.noRay = true;
    m.receiveShadow = true;
    return m;
  }
}

/** A long umbrella, shut and strapped: its tip at the origin, 0.86 m up to the crook. */
function shut(h: Heap, color: number, at: THREE.Matrix4): void {
  const r: [number, number][] = [[0.004, 0], [0.005, 0.06], [0.011, 0.065], [0.017, 0.2], [0.024, 0.38], [0.02, 0.43], [0.023, 0.47], [0.032, 0.57], [0.027, 0.6], [0.006, 0.605], [0.006, 0.7]];
  const cloth = new THREE.LatheGeometry(r.map(([x, y]) => new THREE.Vector2(x, y)), 16);
  // its folds, wound round one another toward the tip
  const p = cloth.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    if (y < 0.063 || y > 0.603) continue;
    const k = 1 + 0.16 * Math.cos(Math.atan2(z, x) * 8 + y * 7);
    p.setXYZ(i, x * k, y, z * k);
  }
  cloth.computeVertexNormals();
  h.solid(cloth, color, at);
  const crook = new THREE.CatmullRomCurve3([[0, 0.69], [0, 0.79], [0.012, 0.835], [0.045, 0.858], [0.078, 0.835], [0.086, 0.79]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  h.solid(new THREE.TubeGeometry(crook, 14, 0.0105, 8), 0x3a2416, at);
}

/** An open one lying on its rim, where someone left it to dry and forgot it. */
function open(h: Heap, color: number, at: THREE.Matrix4): void {
  const SEG = 8;
  const R = 0.52;
  const at3 = (i: number, t: number, sag: number): [number, number, number] => {
    const a = (i / SEG) * Math.PI * 2;
    const r = R * Math.sin(t * 1.25) / Math.sin(1.25) * sag;
    return [Math.cos(a) * r, 0.3 * Math.cos(t * 1.25) - 0.3 * Math.cos(1.25), Math.sin(a) * r];
  };
  const pos: number[] = [];
  for (let i = 0; i < SEG; i++)
    for (let k = 0; k < 4; k++)
      for (const [a0, a1] of [[0, 0.5], [0.5, 1]] as const) {
        // the cloth hangs in a little between two ribs
        const s = (a: number) => (a === 0.5 ? 0.9 : 1);
        const [p, q, u, v] = [at3(i + a0, k / 4, s(a0)), at3(i + a1, k / 4, s(a1)), at3(i + a1, (k + 1) / 4, s(a1)), at3(i + a0, (k + 1) / 4, s(a0))];
        for (const tri of [[p, u, q], [p, v, u]]) {
          for (const e of tri) pos.push(...e);
          for (const e of [...tri].reverse()) pos.push(e[0] * 0.995, e[1] - 0.004, e[2] * 0.995);
        }
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  h.solid(g, color, at);
  h.solid(new THREE.CylinderGeometry(0.006, 0.006, 0.78, 6).translate(0, -0.14, 0), METAL, at);
  const crook = new THREE.CatmullRomCurve3([[0, -0.5], [0, -0.58], [0.03, -0.64], [0.07, -0.61], [0.08, -0.56]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  h.solid(new THREE.TubeGeometry(crook, 10, 0.011, 7), 0x3a2416, at);
}

const place = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);

/** A round tin stand, 0.26 m across and 0.52 high, with umbrellas standing in it, each leaning on its rim. */
function stand(h: Heap, x: number, y: number, z: number, colors: number[]): void {
  const tin = [[0, 0.012], [0.112, 0.012], [0.112, 0.52], [0.13, 0.53], [0.13, 0.5], [0.12, 0.49], [0.12, 0], [0, 0]].map(([r, t]) => new THREE.Vector2(r, t));
  h.solid(new THREE.LatheGeometry(tin.reverse(), 24), 0x3b4243, place(x, y, z));
  colors.forEach((c, i) => {
    // the tip on the tin's floor on one side, the shaft on the rim at the other
    const a = (i / colors.length) * Math.PI * 2 + 0.5;
    const lean = Math.atan2(0.128, 0.52);
    const m = place(x - Math.cos(a) * 0.045, y + 0.015, z - Math.sin(a) * 0.045);
    m.multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(Math.sin(a), 0, -Math.cos(a)), lean));
    m.multiply(new THREE.Matrix4().makeRotationY(i * 2.1 + 0.6));
    shut(h, c, m);
  });
}

/** The lobby's umbrella stand by the main door: one mesh, no picture. */
export function umbrellaStand(L: LevelBuilder, x: number, y: number, z: number): THREE.Mesh {
  const h = new Heap();
  stand(h, x, y, z, [0x111315, 0x1a2430, 0x2a3026, 0x33191b]);
  const m = h.mesh(L, L.mat({ color: 0xffffff, vertexColors: true, roughness: 0.45 }));
  m.castShadow = L.castShadows;
  return m;
}

/** The store itself, 10 m wide, its front at z 0 looking along +z, the ground at y 0. */
export function cornerStore(L: LevelBuilder, day: boolean): THREE.Group {
  const h = new Heap();
  const [W, D, TOP] = [5, 8, 3.9];
  // the big pane's opening and the door's
  const [G0, G1, SILL, HEAD] = [-4.5, 2.0, 0.5, 2.75];
  const [D0, D1] = [2.45, 3.45];
  h.wall([-W, 0, 0], G0 + W, 0, TOP);
  h.wall([G0, 0, 0], G1 - G0, 0, SILL);
  h.wall([G0, 0, 0], G1 - G0, HEAD, TOP);
  h.wall([G1, 0, 0], D0 - G1, 0, TOP);
  h.wall([D0, 0, 0], D1 - D0, 2.12, TOP);
  h.wall([D1, 0, 0], W - D1, 0, TOP);
  h.wall([W, 0, 0], D, 0, TOP, Math.PI / 2);
  h.wall([-W, 0, -D], D, 0, TOP, -Math.PI / 2);
  // inside: the coolers along the back, two metres and more behind the glass, dark floor, ceiling and ends
  const back = -2.6;
  h.pic('inside', [G0 - 0.35, 0.02, back], G1 - G0 + 0.7, 3.3);
  h.box([G0 - 0.4, 0, back], [G1 + 0.4, 0.02, -0.02], 0x101214);
  h.box([G0 - 0.4, 2.95, back], [G1 + 0.4, 3, -0.02], 0x0c0d0e);
  h.box([G0 - 0.42, 0, back], [G0 - 0.36, 3, -0.02], 0x141618);
  h.box([G1 + 0.36, 0, back], [G1 + 0.42, 3, -0.02], 0x141618);
  // the pane's frame, its reveal, three lights of glass
  for (const x of [G0, G0 + 2.14, G0 + 4.3, G1 - 0.06]) h.box([x, SILL, -0.12], [x + 0.06, HEAD, 0.02], METAL);
  h.box([G0, SILL - 0.04, -0.12], [G1, SILL + 0.03, 0.06], METAL);
  h.box([G0, HEAD - 0.06, -0.12], [G1, HEAD, 0.02], METAL);
  // papers in the window, on the glass's inside
  h.pic('coffee', [G0 + 0.25, 0.75, -0.06], 0.62, 0.85);
  h.pic('salt', [G1 - 0.85, 0.8, -0.06], 0.58, 0.74);
  // the door: in its frame, a step under it, a kick plate's worth of slush
  h.pic('door', [D0, 0.06, -0.05], D1 - D0, 2.06);
  h.box([D0 - 0.06, 0, -0.08], [D0, 2.18, 0.03], METAL);
  h.box([D1, 0, -0.08], [D1 + 0.06, 2.18, 0.03], METAL);
  h.box([D0 - 0.06, 2.12, -0.08], [D1 + 0.06, 2.2, 0.03], METAL);
  h.box([D0 - 0.1, 0, -0.08], [D1 + 0.1, 0.06, 0.45], 0x55585a);
  h.pic(day ? 'open' : 'closed', [2.74, 1.17, -0.035], 0.42, 0.21);
  // the awning over the front, snow on it, a lit strip under it (only the coolers' and the sign's glow is needed)
  h.box([-W - 0.1, 2.86, 0], [W + 0.1, 2.98, 1.1], 0x25302a);
  h.box([-W - 0.06, 2.98, 0.02], [W + 0.06, 3.05, 1.06], SNOW);
  h.box([-1.2, 2.84, 0.5], [0.2, 2.86, 0.62], 0xe8ead8, 'lamp');
  // the sign along the awning's edge, where it is read whole from the pavement too: 10 m of box
  h.box([-W, 2.98, 0.94], [W, 3.8, 1.1], 0x16201a);
  h.pic('sign', [-W + 0.03, 3.03, 1.105], W * 2 - 0.06, 0.74, 0, WHITE, [0.02, 0, 0.98, 1]);
  // the roof: a kerb round it, snow, the cooler's fan box
  h.box([-W - 0.08, TOP, -D - 0.08], [W + 0.08, TOP + 0.12, 0.22], 0x4c4f4c);
  h.box([-W, TOP + 0.12, -D], [W, TOP + 0.18, 0.14], SNOW);
  h.box([-3.4, TOP + 0.18, -4.6], [-1.8, TOP + 1.1, -3.4], 0x6a6f70);
  h.box([-3.4, TOP + 1.1, -4.6], [-1.8, TOP + 1.18, -3.4], SNOW);
  h.box([1.9, TOP + 0.18, -5.6], [2.1, TOP + 1.5, -5.4], METAL);
  // the ice chest against the wall by the door
  h.box([3.68, 0.08, 0.02], [4.86, 1.72, 0.7], 0xb4babc);
  h.pic('ice', [3.7, 0.12, 0.705], 1.14, 1.56);
  h.box([3.66, 1.72, 0], [4.88, 1.8, 0.72], SNOW);
  // umbrellas for sale by the door, and one somebody left open to dry
  stand(h, 2.2, 0, 0.32, [0x121416, 0x1b2836, 0x4a1c1e, 0x20301f, 0x15171a]);
  open(h, 0x15181b, place(-3.6, 0.47, 0.55, 1.05, 0.5, 0));
  // snow lying along the foot of the wall
  h.box([-W, 0, 0], [G1 - 0.3, 0.07, 0.2], SNOW);

  const load = (url: string, color: boolean) => {
    const t = L.track(textures.load(url));
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const mat = L.mat({ map: load(storeUrl, true), emissiveMap: load(storeEmitUrl, true), emissive: 0xffffff, emissiveIntensity: 1.15, roughness: 0.85, vertexColors: true });
  const g = new THREE.Group();
  const shop = h.mesh(L, mat);
  shop.castShadow = L.castShadows && day;
  g.add(shop);
  const pane = new THREE.Mesh(L.track(new THREE.PlaneGeometry(G1 - G0, HEAD - SILL)), L.mat({ color: 0x8fa3ad, transparent: true, opacity: 0.12, roughness: 0.08, metalness: 0.2, depthWrite: false }));
  pane.position.set((G0 + G1) / 2, (SILL + HEAD) / 2, -0.03);
  pane.userData.noRay = true;
  g.add(pane);
  if (!day) {
    // the coolers' light through the pane, on the snow
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const c = cv.getContext('2d')!;
    const img = c.createImageData(64, 64);
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) {
        const [u, v] = [Math.abs(x / 31.5 - 1), y / 63];
        const side = THREE.MathUtils.smoothstep(1 - u, 0, 0.25 + v * 0.45);
        const k = side * Math.pow(1 - v, 1.6) * THREE.MathUtils.smoothstep(v, 0, 0.05);
        img.data.set([150 * k, 178 * k, 205 * k, 255], (y * 64 + x) * 4);
      }
    c.putImageData(img, 0, 0);
    const map = L.track(new THREE.CanvasTexture(cv));
    map.colorSpace = THREE.SRGBColorSpace;
    const spill = new THREE.Mesh(L.track(new THREE.PlaneGeometry(8.6, 4.2)), L.track(new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false })));
    spill.rotation.x = -Math.PI / 2;
    spill.position.set((G0 + G1) / 2, 0.012, 2.1);
    spill.userData.noRay = true;
    g.add(spill);
  }
  return g;
}
