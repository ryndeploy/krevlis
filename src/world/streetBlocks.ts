import * as THREE from 'three';
import type { LevelBuilder } from '../game/level';
import { textures } from '../game/textures';
import facadeUrl from '../assets/street/facade.jpg';
import facadeNUrl from '../assets/street/facade_n.jpg';
import facadeEmitUrl from '../assets/street/facade_emit.jpg';
import brickUrl from '../assets/street/brick.jpg';
import brickNUrl from '../assets/street/brick_n.jpg';
import walkUrl from '../assets/street/walk.jpg';
import walkNUrl from '../assets/street/walk_n.jpg';
import roadUrl from '../assets/street/road.jpg';
import roadNUrl from '../assets/street/road_n.jpg';
import shrubUrl from '../assets/street/shrub.webp';

/**
 * The photographic blocks along the street (moved here from chapters/ch02/tenement.ts, 2026-12-19, design v2.6 STEP 9).
 *
 * WEST TENEMENTS itself is no longer built from the photo: its L-shaped outside is world/tenement/exterior.ts, brick
 * with real windows where its rooms are. The photo elevation (facade.jpg) stays for the blocks across the street,
 * where no window has a room behind it to match. The ground materials (snowy slabs, slushy asphalt) live here too.
 *
 * The rest of this comment is the old one, kept for how the photo block is put together:
 *
 * The front is one photographic elevation (facade.jpg, generated from the reference photo, straight-on, no
 * perspective) on a flat wall, with real depth added where it was painted: the concrete floor bands, every window
 * sill, the entrance canopy and its pillars, the steps, the drainpipes and the parapet, each with snow on top.
 * Positions are measured in the elevation's pixels (1402 x 1122) and turned into metres here, so the 3D pieces sit
 * exactly on what the picture shows. At night only a few windows glow (facade_emit.jpg).
 *
 * Sides and back are tiled brick, the ground is tiled snowy concrete and asphalt (all seamless tiles cut by
 * sprite-gen background-tile), with normal maps from the pictures' own light so a torch rakes across them.
 */

const PX_W = 1402;
const PX_H = 1122;
/** Metres per elevation pixel: a storey (about 260 px) is 2.8 m; the door comes out 1.7 x 2.75 m. */
const S = 15.1 / PX_W;
/**
 * The block is much wider than the one picture (2026-12-16, user request: a block many families live in): the
 * elevation is cut into columns (source pixels) laid side by side, each wing repeating its two-bay column, about
 * 36 m across, four storeys like the photo. `lit`: a lit column keeps the night windows; the repeats stay dark so
 * 307's light is not doubled.
 */
const COLS: [number, number, boolean][] = [
  [0, 488, true],
  [40, 488, false],
  [40, 488, false],
  [488, 840, true],
  [840, 1360, true],
  [840, 1360, false],
  [840, 1402, true],
];
const ROWS: [number, number, boolean][] = [[0, 1122, true]];
/**
 * 307's block is an L like the photo's (2026-12-16, user request): its leftmost column (the lit 307 windows) turns
 * forward a right angle round a vertical hinge, facing across the yard; the rest runs straight. HINGE: the first
 * column that stays straight.
 */
const HINGE = 1;
const WING_TURN = Math.PI / 2;
const cumul = (segs: [number, number, boolean][]) =>
  segs.reduce<number[]>((acc, [a0, a1], i) => [...acc, acc[i] + a1 - a0], [0]);
const COL_AT = cumul(COLS);
const ROW_AT = cumul(ROWS);
const W_PX = COL_AT[COLS.length];
const H_PX = ROW_AT[ROWS.length];
/** The door's centre (source px 690, in the stair-core column) stands at x 0, where the entrance is. */
const CORE = COLS.findIndex(([a]) => a === 488);
export const FX0 = -(COL_AT[CORE] + 690 - COLS[CORE][0]) * S;
export const FX1 = FX0 + W_PX * S;
export const FH = H_PX * S;
/** The front wall's face. */
const FZ = -0.1;
const DEPTH = 10;

/**
 * Calls `fn` for every place the source-pixel box (x0..x1, y0..y1) shows on the laid-out wall (clipped to each
 * column and row it falls in), in metres: left, right, top, bottom.
 */
function place(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  fn: (xa: number, xb: number, yt: number, yb: number) => void,
): void {
  COLS.forEach(([c0, c1], i) => {
    const a = Math.max(x0, c0);
    const b = Math.min(x1, c1);
    if (b - a < 3 && !(x0 === x1 && x0 >= c0 && x0 <= c1)) return;
    ROWS.forEach(([r0, r1], j) => {
      const c = Math.max(y0, r0);
      const d = Math.min(y1, r1);
      if (d - c < 3 && !(y0 === y1 && y0 >= r0 && y0 <= r1)) return;
      fn(
        FX0 + (COL_AT[i] + a - c0) * S,
        FX0 + (COL_AT[i] + (x0 === x1 ? a : b) - c0) * S,
        FH - (ROW_AT[j] + c - r0) * S,
        FH - (ROW_AT[j] + d - r0) * S,
      );
    });
  });
}

function tex(L: LevelBuilder, url: string, color: boolean, rx = 1, ry = 1): THREE.Texture {
  const t = L.track(textures.load(url));
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  return t;
}

/** The ground materials: snowy concrete sidewalk slabs, slushy asphalt. Repeat is per plane size (metres). */
export function groundMats(L: LevelBuilder): {
  walk: (w: number, d: number) => THREE.Material;
  road: (w: number, d: number) => THREE.Material;
} {
  return {
    // a tile is about 2.4 m (two and a bit slabs)
    walk: (w, d) =>
      L.track(
        new THREE.MeshStandardMaterial({
          map: tex(L, walkUrl, true, w / 2.4, d / 2.4),
          normalMap: tex(L, walkNUrl, false, w / 2.4, d / 2.4),
          normalScale: new THREE.Vector2(0.9, 0.9),
          roughness: 0.88,
          color: 0x7e8281,
        }),
      ),
    // a tile is one lane wide (4 m) with its two tyre tracks running along x
    road: (w, d) =>
      L.track(
        new THREE.MeshStandardMaterial({
          map: tex(L, roadUrl, true, w / 4, d / 4),
          normalMap: tex(L, roadNUrl, false, w / 4, d / 4),
          normalScale: new THREE.Vector2(0.8, 0.8),
          // wet: meltwater on the asphalt catches the lamps (low roughness, a little metal for the sheen)
          roughness: 0.42,
          metalness: 0.18,
          color: 0x5e6060,
        }),
      ),
  };
}

/**
 * The tenement block, its neighbours either side, and the shrubs along its wall, facing +z with its front at z -0.1.
 * Options (2026-12-16, user requests: an apartment street, many blocks):
 * - `across`: the block stands on the other side of the street, turned to face -z with its front at z `across`.
 * - `x`: moves the whole block along the street (its door centre stands at that x).
 * - `bend`: the left wing turns forward into an L like the photo's (only the scene's own block, number 307's).
 * - `back`: the block stands this far behind the pavement, across a yard (apartments don't front the street).
 * Only the unmoved, near-side block adds colliders (the others stand outside where the player can walk).
 * Returns the canopy's front z and height (with `back` counted in).
 */
export function buildTenement(
  L: LevelBuilder,
  { across, x = 0, bend = false, back = 0 }: { across?: number; x?: number; bend?: boolean; back?: number } = {},
): { canopyZ: number; canopyY: number } {
  const first = L.root.children.length;
  const colliders = L.colliders.length;
  const front = L.track(
    new THREE.MeshStandardMaterial({
      map: tex(L, facadeUrl, true),
      normalMap: tex(L, facadeNUrl, false),
      normalScale: new THREE.Vector2(0.7, 0.7),
      emissiveMap: tex(L, facadeEmitUrl, true),
      emissive: 0xffffff,
      emissiveIntensity: 2.0,
      roughness: 0.92,
      // the photo is daylight-bright: pulled down a little to the game's night (lamps and the torch bring it back)
      color: 0xa8a29d,
    }),
  );
  const frontDark = L.track(front.clone());
  frontDark.emissiveMap = null;
  frontDark.emissiveIntensity = 0;
  // one plane per column x row, its UVs on that piece of the picture
  COLS.forEach(([c0, c1, litC], i) =>
    ROWS.forEach(([r0, r1, litR], j) => {
      const w = (c1 - c0) * S;
      const h = (r1 - r0) * S;
      const geo = L.track(new THREE.PlaneGeometry(w, h));
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++)
        uv.setXY(k, (c0 + uv.getX(k) * (c1 - c0)) / PX_W, 1 - (r1 - uv.getY(k) * (r1 - r0)) / PX_H);
      const m = new THREE.Mesh(geo, litC && litR ? front : frontDark);
      m.position.set(FX0 + COL_AT[i] * S + w / 2, FH - ROW_AT[j] * S - h / 2, FZ);
      m.receiveShadow = true;
      L.root.add(m);
    }),
  );

  // sides, back and roof: tiled brick (a tile is about 1.4 m x 1 m: 13 courses)
  const brickMat = (w: number, h: number) =>
    L.track(
      new THREE.MeshStandardMaterial({
        map: tex(L, brickUrl, true, w / 1.4, h / 1.0),
        normalMap: tex(L, brickNUrl, false, w / 1.4, h / 1.0),
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughness: 0.93,
        color: 0x948d88,
      }),
    );
  const side = (x: number, rotY: number) => {
    const m = new THREE.Mesh(L.track(new THREE.PlaneGeometry(DEPTH, FH)), brickMat(DEPTH, FH));
    m.position.set(x, FH / 2, FZ - DEPTH / 2);
    m.rotation.y = rotY;
    m.receiveShadow = true;
    L.root.add(m);
  };
  side(FX0, -Math.PI / 2);
  side(FX1, Math.PI / 2);
  const roofMat = L.mat({ color: 0x1b1c1d, roughness: 1 });
  const hingeX = FX0 + COL_AT[HINGE] * S;
  const sections: [number, number][] = [
    [FX0, hingeX],
    [hingeX, FX1],
  ];
  // one roof per section (each turns with its own piece)
  for (const [a, b] of sections) L.box([a, FH, FZ - DEPTH], [b, FH + 0.02, FZ], roofMat, { shadow: false });

  const concrete = L.mat({ color: 0x5e5d58, roughness: 0.95 });
  const snow = L.mat({ color: 0x9a9e9e, roughness: 1 });
  /** A concrete piece standing out of the wall over pixel box (x0..x1, y0..y1), `out` metres deep, snow on top. */
  const ledge = (x0: number, x1: number, y0: number, y1: number, out: number, snowOn = true, mat = concrete) =>
    place(x0, x1, y0, y1, (xa, xb, yt, yb) => {
      L.box([xa, yb, FZ], [xb, yt, FZ + out], mat);
      if (snowOn) L.box([xa + 0.02, yt, FZ], [xb - 0.02, yt + 0.025, FZ + out - 0.01], snow, { shadow: false });
    });
  // the floor bands (not across the stair core above the canopy)
  for (const [y0, y1] of [
    [262, 298],
    [520, 556],
  ]) {
    ledge(35, 540, y0, y1, 0.07);
    ledge(805, 1400, y0, y1, 0.07);
  }
  ledge(35, 535, 788, 826, 0.07);
  ledge(835, 1400, 788, 826, 0.07);
  // window sills, each with a thin line of snow
  const sills: [number, number, number][] = [
    [55, 235, 186],
    [266, 468, 186],
    [55, 235, 441],
    [266, 468, 441],
    [55, 470, 693],
    [55, 235, 970],
    [266, 468, 970],
    [882, 1057, 188],
    [1180, 1352, 188],
    [882, 1057, 444],
    [1180, 1352, 444],
    [882, 1057, 699],
    [1180, 1352, 699],
    [882, 1057, 972],
    [1180, 1352, 972],
    [615, 767, 248],
    [615, 767, 516],
  ];
  for (const [x0, x1, y] of sills) ledge(x0, x1, y - 2, y + 7, 0.06);
  // the entrance: a concrete canopy on two pillars, two steps
  const canopyOut = 1.1;
  // the pillars stand right under the entrance light: darker than the ledges so they don't glare
  const pillarMat = L.mat({ color: 0x3c3b37, roughness: 0.95 });
  ledge(535, 835, 778, 836, canopyOut);
  place(540, 830, 836, 836, (xa, xb, yt) =>
    L.box([xa, yt - 0.04, FZ + canopyOut - 0.12], [xb, yt, FZ + canopyOut], concrete),
  ); // drip edge
  let canopyY = 3;
  place(535, 835, 778, 836, (_a, _b, yt, yb) => (canopyY = (yt + yb) / 2));
  for (const [x0, x1] of [
    [558, 610],
    [772, 822],
  ])
    place(x0, x1, 836, 836, (xa, xb, yt) => L.box([xa, 0.16, FZ], [xb, yt, FZ + 0.16], pillarMat));
  place(548, 832, 1121, 1121, (xa, xb) => {
    L.box([xa, 0, FZ], [xb, 0.16, FZ + 0.75], concrete);
    L.box([xa, 0.16, FZ], [xb, 0.17, FZ + 0.45], snow, { shadow: false });
  });
  // the parapet cap, snow along it
  for (const [a, b] of sections) {
    L.box([a - 0.05, FH - 0.08, FZ - 0.25], [b + 0.05, FH + 0.06, FZ + 0.12], concrete);
    L.box([a - 0.03, FH + 0.06, FZ - 0.22], [b + 0.03, FH + 0.11, FZ + 0.1], snow, { shadow: false });
  }
  // drainpipes down the front (over the painted ones)
  const pipeMat = L.mat({ color: 0x4f5352, roughness: 0.55, metalness: 0.5 });
  const pipeXs: number[] = [];
  for (const px of [22, 486, 1378]) place(px, px, 1121, 1121, (xa) => pipeXs.push(xa));
  for (const x of pipeXs) {
    const p = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.045, 0.045, FH - 0.2, 10)), pipeMat);
    p.position.set(x, (FH - 0.2) / 2, FZ + 0.07);
    p.castShadow = true;
    L.root.add(p);
    // the shoe at the foot, turned out onto the pavement
    const shoe = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.05, 0.06, 0.25, 10)), pipeMat);
    shoe.position.set(x, 0.12, FZ + 0.16);
    shoe.rotation.x = 1.0;
    L.root.add(shoe);
  }

  // the neighbours either side, set back across an alley: the same kind of block, darker and mirrored (in the fog
  // they read as the street going on, not as copies)
  const nb = L.track(
    new THREE.MeshStandardMaterial({
      map: tex(L, facadeUrl, true, -1, 1),
      normalMap: tex(L, facadeNUrl, false, -1, 1),
      roughness: 0.95,
      color: 0x4a4644,
    }),
  );
  for (const [x0, x1] of [
    [-16 - 1.5, FX0 - 1.6],
    [FX1 + 1.6, 16 + 1.5],
  ]) {
    const w = x1 - x0;
    if (w < 1) continue; // the block now runs past the street's ends: no room for a neighbour
    const m = new THREE.Mesh(L.track(new THREE.PlaneGeometry(w, FH * 0.92)), nb);
    m.position.set((x0 + x1) / 2, (FH * 0.92) / 2, FZ - 2.0);
    L.root.add(m);
    // the alley between: a dark gap with a side wall
    const gx = x0 < 0 ? x1 : x0;
    L.box(
      [Math.min(gx, x0 < 0 ? FX0 : FX1), 0, FZ - 2.0],
      [Math.max(gx, x0 < 0 ? FX0 : FX1), FH * 0.9, FZ - 1.95],
      L.mat({ color: 0x0c0d0e, roughness: 1 }),
      { shadow: false },
    );
  }

  // snow-laden shrubs along the wall, as in the photo (two crossed cut-out cards each)
  const shrubMat = L.track(
    new THREE.MeshStandardMaterial({
      map: tex(L, shrubUrl, true),
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 1,
      color: 0x8c8e8e,
    }),
  );
  for (const [x, w] of [
    [-5.7, 1.5],
    [-3.6, 1.2],
    [3.7, 1.3],
    [5.9, 1.6],
  ]) {
    const h = w * (321 / 512);
    for (const r of [0.35, -0.95]) {
      const card = new THREE.Mesh(L.track(new THREE.PlaneGeometry(w, h)), shrubMat);
      card.position.set(x, h / 2 - 0.02, 0.75);
      card.rotation.y = r;
      card.userData.noRay = true;
      L.root.add(card);
    }
    L.colliders.push({
      minX: x - w * 0.35,
      maxX: x + w * 0.35,
      minZ: 0.45,
      maxZ: 1.05,
    });
  }

  // the L: every piece left of the hinge goes into a pivot there, turned forward to face across the yard (+x)
  if (bend) {
    const box = new THREE.Box3();
    const centre = new THREE.Vector3();
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, 0, FZ);
    for (const o of L.root.children.slice(first)) {
      box.setFromObject(o).getCenter(centre);
      if (centre.x >= hingeX - 0.01) continue;
      o.position.x -= hingeX;
      o.position.z -= FZ;
      pivot.add(o);
    }
    pivot.rotation.y = WING_TURN;
    L.root.add(pivot);
    // the wing's face now runs along x = hinge, from the main front out toward the street
    L.colliders.push({ minX: hingeX - 0.6, maxX: hingeX, minZ: FZ, maxZ: FZ + (hingeX - FX0) });
    L.colliders.push({ minX: hingeX, maxX: FX1, minZ: FZ - 0.5, maxZ: FZ });
  } else L.colliders.push({ minX: FX0, maxX: FX1, minZ: FZ - 0.5, maxZ: FZ });

  // nothing on the facade stands between the eye and the door's ray target (entrance)
  for (const o of L.root.children.slice(first)) o.traverse((c) => (c.userData.noRay = true));
  if (across !== undefined || x !== 0 || back !== 0) {
    // everything just built goes into one group, moved along the street, back from it, and/or turned round across it
    const g = new THREE.Group();
    g.add(...L.root.children.slice(first));
    if (across !== undefined) {
      g.rotation.y = Math.PI;
      g.position.z = across + FZ;
    } else g.position.z = -back;
    g.position.x = x;
    L.root.add(g);
    if (across !== undefined || x !== 0) L.colliders.length = colliders;
    else
      for (const k of L.colliders.slice(colliders)) {
        k.minZ -= back;
        k.maxZ -= back;
      }
  }
  return { canopyZ: FZ + canopyOut - back, canopyY };
}
