import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import FIGURE_STAND from '../../assets/figure/stand.png';
import { tagFallback, tagNew } from '../../game/assets';
import { LevelBuilder } from '../../game/level';
import type { Quality } from '../../systems/settings';
import { concreteTexture, tileTexture } from '../../render/textures';
import * as P from './props';
import { placeBlood } from './blood';
import { buildOutside, type Outside } from './outside';
import { CARD_T, CELL_R, makeSpareCell } from '../../world/spareCell';
import { makeStranger } from '../../game/stranger';
import { makeBathMirror, type BathMirror } from './mirror';

/**
 * West Tenements, 3rd floor: a short corridor and apartment 307.
 *
 * Floor plan (metres, Y up, the player starts at the south end facing north = -Z):
 *   corridor      x -1.1 … 1.1,  z -1 … 12.4
 *   apt 307       x -8.2 … -1.1, z -3 … 7    (door in the corridor's west wall)
 *     living room z 1 … 7  (bathroom carved out of its north-west corner)
 *     bathroom    x -8.2 … -6, z 1 … 3.6     (doorway faces the living room)
 *     bedroom     z -3 … 1                    (doorway at x -3.4 … -2.5)
 */

export const SPAWN = { x: 0, z: 10.6, yaw: 0 };
export const APT_DOOR_Z: [number, number] = [2.5, 3.5];
// already in the widened flat (see widenFlat): the bathroom moved 2 m west
export const NOAH_SPOT = new THREE.Vector3(-8.3, 0, 2.9);

export interface FlickerLight {
  light: THREE.Light;
  base: number;
  tube?: THREE.MeshStandardMaterial;
  tubeBase?: number;
  /** 0..1, multiplies everything (scene dims) */
  level: number;
  /** jittery tubes flicker on their own */
  unstable: boolean;
  next: number;
  until: number;
  dip: number;
}

export interface Ch01Scene {
  L: LevelBuilder;
  scene: THREE.Scene;
  lights: FlickerLight[];
  flashlight: THREE.SpotLight;
  /** Ray targets / anchors by id. */
  anchors: Record<string, THREE.Object3D>;
  /** World points to look at when focusing on things that stay in place. */
  focus: Record<string, THREE.Vector3>;
  /** Inspect models (separate instances from the ones in the room). */
  models: Record<string, THREE.Object3D>;
  noah: THREE.Mesh;
  /** The bathroom mirror: a real reflection, with the player's body in it. */
  mirror: BathMirror;
  /** Two-door fridge; its doors swing open and shut. */
  fridge: P.Fridge;
  /** Hooks run when a model loads (asset id → handler); see game/assets.ts. */
  bind: Record<string, (root: THREE.Object3D) => void>;
  /** Applied to every loaded model before it is placed (the 2 m widening, see widenFlat). */
  transform: (root: THREE.Object3D) => void;
  /** Spare flashlight batteries lying in the level (pickup id → the cell), hidden once taken. */
  spares: Record<string, THREE.Object3D>;
  /** The flat's wall light switches (id → the rocker, which flips; no light comes on: the flat has no power). */
  switches: Record<string, THREE.Object3D>;
  /** Lights whose shadow maps are drawn once, not every frame (nothing they see moves): redraw with needsUpdate. */
  staticShadows: THREE.PointLight[];
  /** Per-frame updates for small ambient motion in the level. */
  animate: ((dt: number) => void)[];
  /** The view out of the bedroom window; follows the game clock (see outside.ts). */
  outside: Outside;
  /** What a hand or the power changes in 307 when CHAPTER 02 goes back to it (`after`, see world/tenement/flat307.ts). */
  parts: FlatParts;
  dispose(): void;
}

export interface FlatParts {
  /** The front door: turned about its hinge. */
  leaf: THREE.Group;
  /** The breaker panel's main: its handle (down: the way it is built) and the flag that shows it tripped. */
  main: THREE.Mesh;
  trip: THREE.Mesh;
  /** The glass of every ceiling and wall fitting. */
  glass: THREE.MeshStandardMaterial[];
}

/**
 * `after`: the flat as CHAPTER 02 finds it at noon the next day, put up inside the tenement (its own corridor stands
 * there, so none is built here). The body, what was taken as evidence and the police markers are gone; the blood is not.
 */
export function buildCh01(quality: Quality, after = false): Ch01Scene {
  const L = new LevelBuilder();
  L.castShadows = quality !== 'low';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030404);
  scene.fog = new THREE.FogExp2(0x040505, 0.075);
  scene.add(L.root);

  const anchors: Record<string, THREE.Object3D> = {};
  const focus: Record<string, THREE.Vector3> = {};
  const animate: ((dt: number) => void)[] = [];

  // ---------------------------------------------------------------- materials
  const corridorWall = L.mat({ map: P.plainPaint(L, '#7d8275', 3, 3, 1), roughness: 0.92 });
  // the corridor lights' shadow maps take this wall's near (corridor) face, not three's default back face: with the
  // back face the stored depth sat 3 cm from the flat's surfaces, and everything within ~10 cm of the shared wall
  // inside the flat (ceiling edge, wall corners, floor, cabinet tops) caught a line of corridor light
  corridorWall.shadowSide = THREE.FrontSide;
  const wainscot = L.mat({ map: tileTexture(6, 1, 19), roughness: 0.7 });
  const concrete = L.mat({ map: concreteTexture(2, 6), roughness: 0.95 });
  const ceiling = L.mat({ map: P.plainPaint(L, '#5c5f58', 8, 4, 4), roughness: 1 });
  const paper = L.mat({ map: P.wallpaper(L, 3, 1), roughness: 0.95 });
  const wood = L.mat({ map: P.woodFloor(L, 3, 4), roughness: 0.8 });
  const bathTile = L.mat({ map: tileTexture(2, 1.2, 41), roughness: 0.45 });
  const bathFloor = L.mat({ map: tileTexture(3, 3, 5), roughness: 0.5 });
  const doorMat = L.mat({ color: 0x3b3328, roughness: 0.7 });
  const frameMat = L.mat({ color: 0x2a251f, roughness: 0.75 });
  const darkWood = L.mat({ color: 0x2c2219, roughness: 0.75 });
  const midWood = L.mat({ color: 0x4a3a2b, roughness: 0.7 });
  const fabric = L.mat({ color: 0x3b4540, roughness: 1 });
  const fabric2 = L.mat({ color: 0x55504a, roughness: 1 });
  const white = L.mat({ color: 0xc9c8c0, roughness: 0.3 });
  const metal = L.mat({ color: 0x8a8e8c, roughness: 0.35, metalness: 0.8 });
  const black = L.mat({ color: 0x0d0e0e, roughness: 0.5 });

  // ---------------------------------------------------------------- corridor
  const CH = 2.7;
  // flat ceiling height: 2.8 m (2026-12-14, was 2.6). The detective is tall (eye 1.62 m) and the widened
  // rooms read low under 2.6; walls, the window and the ceiling lights all follow AH
  const AH = 2.8;
  L.plane(-1.1, -1, 1.1, 12.4, 0, concrete);
  L.plane(-1.1, -1, 1.1, 12.4, CH, ceiling, true);
  L.surface(-1.1, 1.1, -1, 12.4, 'concrete');
  L.wallWithGaps('z', -1.1, -1, 12.4, [APT_DOOR_Z], CH, 2.1, corridorWall);
  // along the flat the shared wall carries on above the corridor ceiling to 0.5 m past the flat's ceiling, hidden
  // above both: any lower and the corridor lights shine over its top onto the flat's ceiling edge. It runs a little
  // past both ends of the flat (z -3.07 .. 8.0): a lamp at z 9.5 otherwise shines over the corridor wall just past the
  // flat's north wall and grazes that wall's top (a white line in the ceiling corner); every such ray crosses x -1.1
  // before z 7.8. Not the whole corridor length: past that nothing hides it.
  L.wall(-1.1, -3.07, -1.1, 8.0, AH + 0.5 - CH, corridorWall, 0.14, CH);
  L.wall(1.1, -1, 1.1, 12.4, CH, corridorWall);
  L.wall(-1.1, -1, 1.1, -1, CH, corridorWall);
  L.wall(-1.1, 12.4, 1.1, 12.4, CH, corridorWall);
  // tiled wainscot on both long walls
  for (const [x, z0, z1] of [
    [-1.02, -1, APT_DOOR_Z[0]],
    [-1.02, APT_DOOR_Z[1], 7.95],
    [-1.02, 9.05, 12.4],
    [1.02, -1, 2.45],
    [1.02, 3.55, 6.45],
    [1.02, 7.55, 12.4],
  ] as const) {
    L.box([x - 0.02, 0, z0], [x + 0.02, 1.1, z1], wainscot, { shadow: false });
  }

  // door frames (2026-12-28, 룡: none of the flats' front doors had one). As in CHAPTER 02's corridor (tenement/build.ts): a
  // lining through the wall's thickness and a casing standing proud of it on each face. One mesh per doorway.
  const casingMat = L.mat({ color: 0x4d4439, roughness: 0.65 });
  const doorFrame = (boxes: [[number, number, number], [number, number, number]][]) => {
    const parts = boxes.map(([a, b]) => {
      const g = new THREE.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      return g;
    });
    const m = new THREE.Mesh(L.track(mergeGeometries(parts)), casingMat);
    for (const g of parts) g.dispose();
    m.receiveShadow = true;
    L.root.add(m);
  };
  /** Casing on one face of a wall along z (at x0..x1): two jambs and a head round z0..z1, up to h. */
  const casingZ = (x0: number, x1: number, z0: number, z1: number, h: number): Parameters<typeof doorFrame>[0] => [
    [[x0, 0, z0 - 0.07], [x1, h + 0.07, z0]],
    [[x0, 0, z1], [x1, h + 0.07, z1 + 0.07]],
    [[x0, h, z0], [x1, h + 0.07, z1]],
  ];
  /** The same on a wall along x (at z0..z1), round x0..x1. */
  const casingX = (z0: number, z1: number, x0: number, x1: number, h: number): Parameters<typeof doorFrame>[0] => [
    [[x0 - 0.07, 0, z0], [x0, h + 0.07, z1]],
    [[x1, 0, z0], [x1 + 0.07, h + 0.07, z1]],
    [[x0, h, z0], [x1, h + 0.07, z1]],
  ];
  // neighbour doors (closed) and the stairwell door
  const door = (x: number, zc: number, face: 1 | -1, label: string, id: string) => {
    const g = L.root; // no group of its own: these never open, and go into the level's one draw (mergeLevel)
    L.box([x - 0.04 * face - 0.02, 0, zc - 0.56], [x - 0.04 * face + 0.02, 2.16, zc + 0.56], frameMat, { parent: g, shadow: false });
    L.box([x - 0.06 * face - 0.025, 0.02, zc - 0.48], [x - 0.06 * face + 0.025, 2.08, zc + 0.48], doorMat, { parent: g, shadow: false });
    // seen from the corridor: hinge on the right, lever and a keyed deadbolt above it on the left (as on 307's door)
    const hz = zc - 0.34 * face;
    L.box([x - 0.1 * face - 0.02, 0.98, Math.min(hz, hz - 0.12 * face)], [x - 0.1 * face + 0.02, 1.02, Math.max(hz, hz - 0.12 * face)], metal, { parent: g, shadow: false });
    // keyed deadbolt (US apartments): a round brass rose with the key cylinder, a hand above the lever
    const bolt = new THREE.Mesh(deadboltGeo(L), brass(L));
    bolt.rotation.z = Math.PI / 2;
    bolt.position.set(x - 0.09 * face, 1.2, zc - 0.36 * face);
    g.add(bolt);
    const plate = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.18, 0.09)), L.mat({ map: P.plateTex(L, label), roughness: 0.6 }));
    plate.position.set(x - 0.09 * face, 1.72, zc);
    plate.rotation.y = face > 0 ? -Math.PI / 2 : Math.PI / 2;
    g.add(plate);
    // proud of the wall and of the tiles beside it, the leaf set back in it
    doorFrame(casingZ(face > 0 ? x - 0.135 : x + 0.02, face > 0 ? x - 0.02 : x + 0.135, zc - 0.48, zc + 0.48, 2.08));
    anchors[id] = L.proxy([x - 0.15 * face, 1.05, zc], [0.3, 2.1, 1.0]);
  };
  door(-1.1, 8.5, -1, '305', 'door305');
  door(1.1, 3.0, 1, '306', 'door306');
  door(1.1, 7.0, 1, '308', 'door308');
  // three days of folded newspapers piled at 308's door (the door's description mentions them)
  {
    const news = P.newsTex(L);
    // one group at the pile's foot; the Blender model PROP_news replaces the boxes below
    const pile = new THREE.Group();
    pile.position.set(0.82, 0, 6.98);
    L.root.add(pile);
    P.tagProp(pile, 'news', { news_front: news });
    const days = [
      { x: 0.0, z: -0.03, y: 0.0, r: 0.12, shade: 0xc9c3b2 },
      { x: -0.02, z: 0.04, y: 0.022, r: -0.2, shade: 0xd6d0bf },
      { x: 0.02, z: 0.0, y: 0.044, r: 0.35, shade: 0xe2ddcf },
    ];
    for (const d of days) {
      const m = new THREE.Mesh(L.track(new THREE.BoxGeometry(0.3, 0.02, 0.2)), [
        L.mat({ color: d.shade, roughness: 1 }),
        L.mat({ color: d.shade, roughness: 1 }),
        L.mat({ map: news, color: d.shade, roughness: 1 }),
        L.mat({ color: d.shade, roughness: 1 }),
        L.mat({ color: d.shade, roughness: 1 }),
        L.mat({ color: d.shade, roughness: 1 }),
      ]);
      m.position.set(d.x, d.y + 0.011, d.z);
      m.rotation.y = d.r + Math.PI / 2;
      m.receiveShadow = true;
      pile.add(m);
    }
  }
  // stairwell door at the south end, with an exit sign above
  {
    const zc = 12.4;
    L.box([-0.55, 0, zc - 0.1], [0.55, 2.16, zc - 0.06], frameMat, { shadow: false });
    L.box([-0.47, 0.02, zc - 0.13], [0.47, 2.08, zc - 0.08], L.mat({ color: 0x3e4441, roughness: 0.6, metalness: 0.3 }), { shadow: false });
    L.box([0.3, 0.98, zc - 0.17], [0.42, 1.02, zc - 0.13], metal, { shadow: false });
    doorFrame(casingX(zc - 0.155, zc - 0.05, -0.47, 0.47, 2.08));
    const exit = new THREE.Mesh(L.track(new THREE.BoxGeometry(0.4, 0.14, 0.05)), L.mat({ color: 0x0b1f12, emissive: 0x2f9a5a, emissiveIntensity: 1.1 }));
    exit.position.set(0, 2.38, zc - 0.12);
    L.root.add(exit);
    const exitGlow = new THREE.PointLight(0x2f9a5a, 0.25, 2.5, 2);
    exitGlow.position.set(0, 2.2, zc - 0.4);
    scene.add(exitGlow);
    anchors.stairs = L.proxy([0, 1.05, zc - 0.25], [1.0, 2.1, 0.3]);
  }
  // north window: dark glass, a little city light
  {
    L.box([-0.5, 1.0, -0.95], [0.5, 2.0, -0.92], L.mat({ color: 0x0a0f12, emissive: 0x101820, emissiveIntensity: 0.6, roughness: 0.15, metalness: 0.3 }), { shadow: false });
    L.box([-0.04, 1.0, -0.93], [0.04, 2.0, -0.89], frameMat, { shadow: false });
  }

  // police tape. 307: the strip across the doorway was torn when the first
  // officers went in; one end still taped to each side of the frame, hanging
  // and stirring in the corridor draught; a strand still intact above head
  // height; a torn piece across the corridor and scraps on the floor. North end:
  // a web of strands wall to wall.
  const tape = L.mat({ map: P.tapeTex(L), roughness: 0.45, metalness: 0, side: THREE.DoubleSide });
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const faceX = V(1, 0, 0);
  const faceZ = V(0, 0, 1);
  {
    // each hanging end swings about the point where it is taped on
    const hang = (at: THREE.Vector3, pts: THREE.Vector3[], phase: number, amp = 1) => {
      const pivot = new THREE.Group();
      pivot.position.copy(at);
      pivot.add(P.makeTape(L, tape, pts.map((p) => p.clone().sub(at)), faceX, { twist: 0.5, torn: true }));
      L.root.add(pivot);
      let t = phase;
      animate.push((dt) => {
        t += dt;
        pivot.rotation.x = (Math.sin(t * 0.9) * 0.05 + Math.sin(t * 2.3 + phase) * 0.02) * amp;
        pivot.rotation.z = Math.sin(t * 0.7 + 1) * 0.03 * amp;
      });
    };
    const fx = -1.07;
    // from the top of the hinge side, sagging across, torn a third of the way
    hang(V(fx, 1.62, 2.56), [V(fx, 1.62, 2.56), V(fx - 0.005, 1.48, 2.72), V(fx - 0.01, 1.16, 2.86), V(fx - 0.02, 0.88, 2.9)], 0);
    // a lower strand: taped on the latch side, hanging nearly straight down
    hang(V(fx, 1.08, 3.44), [V(fx, 1.08, 3.44), V(fx - 0.01, 0.94, 3.4), V(fx - 0.015, 0.68, 3.37), V(fx - 0.02, 0.5, 3.38)], 2);
    // the tape ends stuck to the frame itself
    L.root.add(P.makeTape(L, tape, [V(fx, 1.66, 2.53), V(fx, 1.62, 2.56), V(fx, 1.6, 2.58)], faceX, { width: 0.07 }));
    L.root.add(P.makeTape(L, tape, [V(fx, 1.12, 3.47), V(fx, 1.08, 3.44), V(fx, 1.06, 3.42)], faceX, { width: 0.07 }));
    // still across the top of the doorway, sagging, high enough to duck under
    L.root.add(P.makeTape(L, tape, [V(fx, 1.98, 3.475), V(fx - 0.01, 1.9, 3.2), V(fx - 0.015, 1.87, 2.95), V(fx, 1.96, 2.525)], faceX, { twist: 0.25 }));
    // a third strand torn low on the hinge side, hanging to the floor and lying there
    hang(V(fx, 0.62, 2.55), [V(fx, 0.62, 2.55), V(fx - 0.01, 0.4, 2.6), V(fx - 0.03, 0.12, 2.66), V(fx - 0.12, 0.006, 2.72), V(fx - 0.3, 0.006, 2.7)], 4, 0);
    // the strand that ran across the corridor from the far wall: torn, its end on the floor
    const ox = 1.07;
    L.root.add(P.makeTape(L, tape, [V(ox, 1.12, 2.9), V(ox, 1.1, 2.95), V(ox, 1.08, 3.0)], faceX, { width: 0.07 }));
    hang(V(ox, 1.1, 2.95), [V(ox, 1.1, 2.95), V(ox - 0.01, 0.8, 3.0), V(ox - 0.03, 0.35, 3.04), V(ox - 0.1, 0.006, 3.1), V(ox - 0.45, 0.006, 3.02), V(ox - 0.7, 0.006, 3.12)], 1, 0);
    // scraps kicked aside on the corridor floor
    for (const [x, z, a, l] of [[-0.55, 2.2, 0.4, 0.5], [0.2, 4.1, -0.9, 0.38], [-0.8, 3.75, 2.2, 0.3]] as const) {
      const c = Math.cos(a);
      const s2 = Math.sin(a);
      const pts = [0, 0.33, 0.66, 1].map((k) => V(x + c * l * k, 0.006, z + s2 * l * k + Math.sin(k * 5 + x) * 0.04));
      L.root.add(P.makeTape(L, tape, pts, V(0, 1, 0), { torn: true }));
    }
  }
  {
    // north end of the corridor: two strands, wall to wall, sagging under their own weight
    for (const [y, sag, z] of [[1.42, 0.06, 0.38], [1.08, 0.05, 0.4], [0.72, 0.035, 0.42]] as const) {
      // run east to west so the lettering reads upright from the south (where the player comes from)
      const pts = [V(1.08, y + 0.01, z), V(0.55, y - sag * 0.75, z - 0.01), V(0, y - sag, z), V(-0.55, y - sag * 0.8, z + 0.01), V(-1.08, y, z)];
      L.root.add(P.makeTape(L, tape, pts, faceZ, { twist: 0.35 }));
    }
    // two crossing diagonals
    L.root.add(P.makeTape(L, tape, [V(1.08, 1.75, 0.45), V(0.3, 1.32, 0.45), V(-0.4, 0.92, 0.45), V(-1.08, 0.5, 0.45)], faceZ, { twist: 0.3 }));
    L.root.add(P.makeTape(L, tape, [V(1.08, 0.48, 0.47), V(0.35, 0.92, 0.47), V(-0.35, 1.3, 0.47), V(-1.08, 1.72, 0.47)], faceZ, { twist: 0.3 }));
    L.colliders.push({ minX: -1.1, maxX: 1.1, minZ: 0.36, maxZ: 0.48 });
  }
  // blood on the corridor's east wall, low on the tiles where the drag trail starts (he fell here, then was dragged in)
  placeBlood(L, { kind: 'swipe', surface: 'tile', w: 0.55, h: 0.3, seed: 6, dir: 0.1, age: 0.6, amount: 0.6 }, '-x', [1.0, 0.2, 4.55]);
  anchors.blood_hall = L.proxy([0.93, 0.25, 4.55], [0.2, 0.45, 0.6]);

  // ---------------------------------------------------------------- apartment shell
  // the tenement's corridor wall is thinner here than CHAPTER 01's and lies 7 cm further in: what ends at the corridor ends in it
  if (after) {
    L.root.clear();
    L.colliders.length = L.surfaces.length = animate.length = 0;
  }
  const WE = after ? -1.17 : -1.1;
  const SET = after ? -0.07 : 0;
  // (AH, the flat's ceiling height, is set with the corridor above)
  L.plane(-8.2, -3, -1.1, 7, 0, wood);
  L.plane(-8.2, -3, -1.1, 7, AH, L.mat({ map: P.plainPaint(L, '#6b6a62', 11, 4, 4), roughness: 1 }), true);
  L.surface(-8.2, -1.1, -3, 7, 'wood');
  // bathroom floor sits just above the wood
  L.box([-8.2, 0, 1.0], [-6.0, 0.012, 3.6], bathFloor, { shadow: false });
  L.surfaces.unshift({ minX: -8.2, maxX: -6.0, minZ: 1.0, maxZ: 3.6, surface: 'tile' });

  L.wall(-8.2, 7, WE, 7, AH, paper);
  L.wall(-8.2, -3, -8.2, 7, AH, paper);
  L.wall(-1.1, -3, -1.1, -1, AH, paper);
  // north wall with the bedroom window opening (x -6.6 … -5.2, y 0.9 … 2.1)
  L.wall(-8.2, -3, -6.6, -3, AH, paper);
  L.wall(-5.2, -3, -1.1, -3, AH, paper);
  L.box([-6.6, 0, -3.07], [-5.2, 0.9, -2.93], paper, { collide: true, shadow: false });
  L.box([-6.6, 2.1, -3.07], [-5.2, AH, -2.93], paper, { shadow: false });
  // window (2026-12-14): an old double-hung window. Painted casing round the opening, a deep sill and apron, the
  // reveal lined, two sashes (the lower one on the inner track) each split by a glazing bar, a crescent latch where
  // they meet (locked: data.ts), clear glass with frost creeping in from the edges, and the street beyond (outside.ts)
  {
    const paint = L.mat({ color: 0xcfcabd, roughness: 0.55 });
    const sashPaint = L.mat({ color: 0xbdb8ab, roughness: 0.5 });
    const brass = L.mat({ color: 0x8c7a52, roughness: 0.35, metalness: 0.8 });
    const X0 = -6.6;
    const X1 = -5.2;
    const B = 0.9;
    const T = 2.1;
    const s = { shadow: false };
    // casing on the room side, sill (stool) and apron under it
    L.box([X0 - 0.09, B - 0.02, -2.93], [X0, T + 0.09, -2.905], paint, s);
    L.box([X1, B - 0.02, -2.93], [X1 + 0.09, T + 0.09, -2.905], paint, s);
    L.box([X0 - 0.09, T, -2.93], [X1 + 0.09, T + 0.09, -2.905], paint, s);
    L.box([X0 - 0.12, B - 0.035, -3.0], [X1 + 0.12, B + 0.0, -2.84], paint, s);
    L.box([X0 - 0.06, B - 0.13, -2.93], [X1 + 0.06, B - 0.035, -2.91], paint, s);
    // reveal: the wall's thickness lined at the sides and top
    L.box([X0, B, -3.07], [X0 + 0.015, T, -2.93], paint, s);
    L.box([X1 - 0.015, B, -3.07], [X1, T, -2.93], paint, s);
    L.box([X0, T - 0.015, -3.07], [X1, T, -2.93], paint, s);
    // outer sill, sloping out under the sashes
    L.box([X0, B, -3.1], [X1, B + 0.03, -3.0], paint, s);
    // sashes: lower on the inner track (z -3.0 .. -2.965), upper on the outer one (z -3.04 .. -3.005)
    const MID = 1.52;
    const sash = (y0: number, y1: number, z0: number, z1: number, bottomRail: number, topRail: number) => {
      const st = 0.045;
      L.box([X0 + 0.015, y0, z0], [X0 + 0.015 + st, y1, z1], sashPaint, s);
      L.box([X1 - 0.015 - st, y0, z0], [X1 - 0.015, y1, z1], sashPaint, s);
      L.box([X0 + 0.015, y0, z0], [X1 - 0.015, y0 + bottomRail, z1], sashPaint, s);
      L.box([X0 + 0.015, y1 - topRail, z0], [X1 - 0.015, y1, z1], sashPaint, s);
      // glazing bar down the middle
      L.box([(X0 + X1) / 2 - 0.012, y0, z0 + 0.008], [(X0 + X1) / 2 + 0.012, y1, z1 - 0.008], sashPaint, s);
    };
    sash(B + 0.03, MID + 0.02, -3.0, -2.965, 0.07, 0.035);
    sash(MID - 0.02, T - 0.015, -3.04, -3.005, 0.035, 0.05);
    // crescent latch on the meeting rail: base on the lower sash, the cam over the upper one
    L.box([-5.93, MID + 0.02, -2.995], [-5.87, MID + 0.032, -2.968], brass, s);
    L.box([-5.92, MID + 0.032, -3.01], [-5.88, MID + 0.04, -2.985], brass, s);
    L.box([-5.875, MID + 0.032, -2.982], [-5.86, MID + 0.05, -2.972], brass, s);
    // glass: clear, a faint cool tint, and frost/grime creeping in from the edges of each pane
    const glass = L.mat({ color: 0x9fb2b8, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.12, depthWrite: false });
    const frost = L.mat({ map: P.frostTexture(L), color: 0xd8e0e2, roughness: 0.9, transparent: true, opacity: 0.55, depthWrite: false });
    const pane = (x0: number, x1: number, y0: number, y1: number, z: number) => {
      L.box([x0, y0, z - 0.002], [x1, y1, z + 0.002], glass, s);
      L.box([x0, y0, z + 0.0025], [x1, y1, z + 0.003], frost, s);
    };
    const xm = (X0 + X1) / 2;
    for (const [a, b] of [[X0 + 0.06, xm - 0.012], [xm + 0.012, X1 - 0.06]] as const) {
      pane(a, b, B + 0.1, MID - 0.015, -2.9825);
      pane(a, b, MID + 0.015, T - 0.065, -3.0225);
    }
  }
  anchors.window = L.proxy([-5.9, 1.5, -2.85], [1.4, 1.2, 0.2]);
  focus.window = new THREE.Vector3(-5.9, 1.5, -3.0);
  // inner face of the corridor wall inside the flat: wallpaper skin
  L.box([-1.2, 0, -1], [-1.18, AH, APT_DOOR_Z[0]], paper, { shadow: false });
  L.box([-1.2, 0, APT_DOOR_Z[1]], [-1.18, AH, 7], paper, { shadow: false });
  // and over the front door (door top 2.1 up to the ceiling), else the bare corridor wall shows from inside
  L.box([-1.2, 2.1, APT_DOOR_Z[0]], [-1.18, AH, APT_DOOR_Z[1]], paper, { shadow: false });
  // bedroom divider (doorway x -3.4 … -2.5)
  L.wallWithGaps('x', 1.0, -8.2, WE, [[-3.4, -2.5]], AH, 2.05, paper);
  // bathroom
  L.wallWithGaps('z', -6.0, 1.0, 3.6, [[2.5, 3.3]], AH, 2.05, paper);
  // runs on to the bathroom wall's outer face (x -5.93): ending at -6.0 left a 7 cm notch in the outside corner
  L.wall(-8.2, 3.6, -5.93, 3.6, AH, paper);
  // tiles on the inside faces only
  L.box([-6.09, 0, 1.07], [-6.07, AH, 2.5], bathTile, { shadow: false });
  L.box([-6.09, 0, 3.3], [-6.07, AH, 3.53], bathTile, { shadow: false });
  L.box([-6.09, 2.05, 2.5], [-6.07, AH, 3.3], bathTile, { shadow: false });
  L.box([-8.13, 0, 3.51], [-6.07, AH, 3.53], bathTile, { shadow: false });
  L.box([-8.13, 0, 1.07], [-8.11, AH, 3.53], bathTile, { shadow: false });
  L.box([-8.13, 0, 1.07], [-6.07, AH, 1.09], bathTile, { shadow: false });
  // skirting
  for (const [a, b, c, d] of [
    [-8.13, 6.9, -1.21, 6.93],
    [-1.24, 3.5, -1.21, 6.93],
    [-1.24, 1.07, -1.21, 2.5],
  ] as const) {
    L.box([a, 0, b], [c, 0.1, d], darkWood, { shadow: false });
  }

  // the frame of 307's front door: lining and both casings (the bedroom's and the bathroom's stay as they are, 룡)
  {
    const [z0, z1] = APT_DOOR_Z;
    const STOP = after ? -0.043 : 0; // against the leaf, which shuts there
    doorFrame([
      [[-1.2, 0, z0], [-1.0 + SET, 2.1, z0 + 0.03]],
      [[-1.2, 0, z1 - 0.03], [-1.0 + SET, 2.1, z1]],
      [[-1.2, 2.07, z0 + 0.03], [-1.0 + SET, 2.1, z1 - 0.03]],
      // the stop the leaf shuts against, on the lock side and over it
      [[-1.075 + STOP, 0, z1 - 0.045], [-1.055 + STOP, 2.07, z1 - 0.03]],
      [[-1.075 + STOP, 2.055, z0 + 0.03], [-1.055 + STOP, 2.07, z1 - 0.045]],
      ...casingZ(-1.245, -1.18, z0, z1, 2.1),
      ...casingZ(-1.04 + SET, -0.975 + SET, z0, z1, 2.1),
    ]);
  }

  // front door: as in Korean flats it opens OUT into the corridor. Seen from the corridor the hinge is on the
  // right (the north jamb) and the lever and digital lock on the left, as on the neighbours' doors. Left
  // standing open about 90 degrees, so the leaf juts into the corridor and its outer face (number plate,
  // deadbolt) faces north. The corridor is 2.2 m wide;
  // the leaf takes 0.94 m of it.
  // Leaf frame: local x 0 (hinge) .. -0.94 (free edge), local +z = outer face (the corridor side when shut).
  const leaf = new THREE.Group();
  {
    L.box([-0.94, 0.01, -0.025], [0, 2.06, 0.025], doorMat, { parent: leaf });
    // outer face: lever handle, number plate, keyed deadbolt above the lever
    L.box([-0.9, 0.98, 0.025], [-0.8, 1.02, 0.06], metal, { parent: leaf });
    const plate307 = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.18, 0.09)), L.mat({ map: P.plateTex(L, '307'), roughness: 0.6 }));
    plate307.position.set(-0.47, 1.72, 0.027);
    leaf.add(plate307);
    const lockMat = L.mat({ color: 0x15181a, roughness: 0.35, metalness: 0.4 });
    const outerBolt = new THREE.Mesh(deadboltGeo(L), brass(L));
    outerBolt.rotation.x = Math.PI / 2;
    outerBolt.position.set(-0.85, 1.2, 0.035);
    leaf.add(outerBolt);
    // inner face: the deadbolt's thumb turn and an inside lever
    const turn = new THREE.Mesh(deadboltGeo(L), brass(L));
    turn.rotation.x = Math.PI / 2;
    turn.position.set(-0.85, 1.2, -0.035);
    leaf.add(turn);
    L.box([-0.865, 1.185, -0.06], [-0.835, 1.215, -0.045], lockMat, { parent: leaf }); // thumb turn
    L.box([-0.9, 0.98, -0.06], [-0.8, 1.02, -0.025], metal, { parent: leaf });
    // three hinges on the edge it turns about, against the frame
    const knuckle = L.track(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 10));
    for (const y of [0.25, 1.03, 1.81]) {
      const k = new THREE.Mesh(knuckle, metal);
      k.position.set(0.004, y, 0.022);
      leaf.add(k);
    }
    leaf.position.set(after ? -1.07 : -0.978, 0, APT_DOOR_Z[0] + 0.03); // on the frame's corridor face
    leaf.rotation.y = Math.PI + 0.12; // a little past square to the wall
    L.root.add(leaf);
    if (!after) L.colliders.push({ minX: -1.1, maxX: -0.02, minZ: 2.36, maxZ: 2.56 });
    // the cut chain guard, on the leaf's inner face by the lock edge: the slide rail screwed to the door,
    // and the chain hanging from it, cut short. It moves with the leaf (all in leaf space).
    const chainMat = metal;
    L.box([-0.86, 1.44, -0.034], [-0.72, 1.47, -0.025], chainMat, { parent: leaf, shadow: false }); // rail
    const KNOB = after ? -0.845 : -0.74; // later: at the lock end of the rail, as the cut chain is left out of the way
    L.box([KNOB - 0.01, 1.435, -0.04], [KNOB + 0.01, 1.475, -0.034], chainMat, { parent: leaf, shadow: false }); // slide knob
    if (after) {
      // the hole the chain's end goes in by, at the rail's hinge end, and the slot it slides along
      const slot = L.mat({ color: 0x0b0b0b, roughness: 0.9 });
      L.box([-0.85, 1.4525, -0.0345], [-0.735, 1.4575, -0.0338], slot, { parent: leaf, shadow: false });
      const hole = new THREE.Mesh(L.track(new THREE.CircleGeometry(0.0075, 20)), slot);
      hole.position.set(-0.735, 1.455, -0.0347);
      hole.rotation.y = Math.PI;
      leaf.add(hole);
    }
    const link = L.track(new THREE.TorusGeometry(0.012, 0.0025, 6, 10));
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(link, chainMat);
      m.position.set(KNOB, 1.425 - i * 0.021, -0.045);
      m.rotation.set(0, i % 2 ? Math.PI / 2 : 0, 0);
      leaf.add(m);
    }
    leaf.updateMatrixWorld(true);
    const chainAt = leaf.localToWorld(new THREE.Vector3(-0.78, 1.4, -0.05));
    anchors.chain = L.proxy([chainAt.x, chainAt.y, chainAt.z], [0.3, 0.4, 0.3]);
    focus.chain = chainAt.clone();
    // blood on the door (evidence E-15): brushed on low, below the knee, on the inner face and along the free
    // edge, where he was dragged back in past it; a few flecks low on the outer face. The levers and
    // the lock stay clean (the chain was on from inside: no hand on this door is shown).
    placeBlood(L, { kind: 'swipe', surface: 'door', w: 0.56, h: 0.42, seed: 3, dir: 0.12, age: 0.55, amount: 1 }, '-z', [-0.6, 0.3, -0.025], leaf);
    placeBlood(L, { kind: 'spatter', surface: 'door', w: 0.36, h: 0.26, seed: 14, dir: -0.35, age: 0.5, amount: 0.55 }, '-z', [-0.3, 0.2, -0.025], leaf);
    placeBlood(L, { kind: 'smear', surface: 'door', w: 0.045, h: 0.44, seed: 4, dir: Math.PI / 2, age: 0.6, amount: 0.8 }, '-x', [-0.94, 0.3, 0], leaf);
    placeBlood(L, { kind: 'spatter', surface: 'door', w: 0.22, h: 0.15, seed: 5, dir: 0.2, age: 0.65, amount: 0.35 }, '+z', [-0.8, 0.13, 0.025], leaf);
    leaf.updateMatrixWorld(true);
    const doorBlood = leaf.localToWorld(new THREE.Vector3(-0.55, 0.3, -0.12));
    anchors.blood_door = L.proxy([doorBlood.x, doorBlood.y, doorBlood.z], [0.6, 0.45, 0.3]);
    focus.blood_door = leaf.localToWorld(new THREE.Vector3(-0.55, 0.32, -0.03));
  }

  // ---------------------------------------------------------------- living room
  // sofa facing east at the TV on the east wall (layout: see living() in tools/blender/furniture_ch01.py)
  tagNew(L, 'living', () => {
    L.box([-4.38, 0, 4.9], [-3.63, 0.42, 6.9], fabric, { collide: true });
    L.box([-4.38, 0.42, 4.9], [-4.17, 0.86, 6.9], fabric);
    L.box([-4.38, 0, 4.9], [-3.63, 0.6, 5.08], fabric);
    L.box([-4.38, 0, 6.72], [-3.63, 0.6, 6.9], fabric);
    L.box([-4.15, 0.42, 5.18], [-3.88, 0.7, 5.7], fabric2);
    // coffee table
    L.box([-3.2, 0.38, 5.3], [-2.65, 0.42, 6.3], midWood, { collide: true });
    for (const [x, z] of [
      [-3.16, 5.34],
      [-2.69, 5.34],
      [-3.16, 6.26],
      [-2.69, 6.26],
    ]) {
      L.box([x - 0.025, 0, z - 0.025], [x + 0.025, 0.38, z + 0.025], darkWood, { shadow: false });
    }
  });
  const phone = P.makePhone(L);
  phone.position.set(-2.92, 0.425, 5.62);
  phone.rotation.y = 0.5;
  if (!after) L.root.add(phone);
  anchors.phone = L.proxy([-2.92, 0.47, 5.62], [0.3, 0.12, 0.3]);
  // dining table, two chairs, two cups
  tagNew(L, 'kitchen', () => {
    L.box([-6.5, 0.72, 4.95], [-5.5, 0.76, 5.75], midWood, { collide: true });
    for (const [x, z] of [
      [-6.45, 5.0],
      [-5.55, 5.0],
      [-6.45, 5.7],
      [-5.55, 5.7],
    ]) {
      L.box([x - 0.025, 0, z - 0.025], [x + 0.025, 0.72, z + 0.025], darkWood);
    }
  });
  const chair = (x: number, z: number, back: 1 | -1, rot = 0) => {
    const g = new THREE.Group();
    L.box([-0.21, 0.44, -0.21], [0.21, 0.48, 0.21], darkWood, { parent: g });
    L.box([-0.21, 0.48, 0.18 * back - 0.02], [0.21, 0.95, 0.18 * back + 0.02], darkWood, { parent: g });
    for (const [lx, lz] of [
      [-0.18, -0.18],
      [0.18, -0.18],
      [-0.18, 0.18],
      [0.18, 0.18],
    ]) {
      L.box([lx - 0.018, 0, lz - 0.018], [lx + 0.018, 0.44, lz + 0.018], darkWood, { parent: g });
    }
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    L.root.add(g);
    L.colliders.push({ minX: x - 0.22, maxX: x + 0.22, minZ: z - 0.22, maxZ: z + 0.22 });
  };
  tagNew(L, 'kitchen', () => {
    for (const c of CHAIRS) chair(c.x, c.z, c.back, c.rot);
  });
  const cups = P.makeCups(L);
  cups.position.set(-6.0, 0.76, 5.35);
  L.root.add(cups);
  anchors.cups = L.proxy([-6.0, 0.83, 5.35], [0.35, 0.16, 0.3]);
  // kitchen counter along the west wall
  tagNew(L, 'kitchen', () => {
    L.box([-8.13, 0, 4.1], [-7.55, 0.88, 6.25], L.mat({ color: 0x3f4440, roughness: 0.7 }), { collide: true });
    L.box([-8.13, 0.88, 4.1], [-7.5, 0.92, 6.25], L.mat({ color: 0x6d6a62, roughness: 0.4 }));
  });
  // the microwave's door window and clock (furniture_extra.glb has the box): dark, no power
  {
    const glass = L.mat({ color: 0x0b0d0d, roughness: 0.12, metalness: 0.2 });
    L.box([-7.6, 0.96, 4.45], [-7.597, 1.09, 4.74], glass, { shadow: false });
    L.box([-7.6, 1.06, 4.78], [-7.596, 1.085, 4.87], L.mat({ color: 0x050606, roughness: 0.08 }), { shadow: false });
    anchors.microwave = L.proxy([-7.66, 1.02, 4.65], [0.2, 0.24, 0.55]);
  }
  // kitchen blood: drops fallen in a line in front of the counter, a smear on the steel top and a run down
  // the cabinet front under it
  placeBlood(L, { kind: 'drops', surface: 'wood', w: 0.5, h: 0.9, seed: 11, dir: Math.PI / 2, age: 0.5, amount: 0.85 }, 'up', [-7.15, 0.0025, 5.0]);
  anchors.blood_kitchen = L.proxy([-7.15, 0.05, 5.0], [0.5, 0.12, 0.9]);
  placeBlood(L, { kind: 'smear', surface: 'metal', w: 0.22, h: 0.3, seed: 12, dir: Math.PI / 2 + 0.3, age: 0.35, amount: 0.5 }, 'up', [-7.63, 0.92, 5.35]);
  placeBlood(L, { kind: 'run', surface: 'paint', w: 0.16, h: 0.42, seed: 13, age: 0.5, amount: 0.55 }, '+x', [-7.55, 0.655, 5.33]);
  // two-door fridge with doors that swing open (props.ts makeFridge); opened with the ray
  let fridge!: P.Fridge;
  tagNew(L, 'fridge', () => {
    fridge = P.makeFridge(L);
  });
  anchors.fridge = L.proxy([-7.6, 1.0, 6.6], [0.4, 1.6, 0.6]);
  // TV on a low console against the east wall, screen facing west at the sofa
  tagNew(L, 'living', () => {
    L.box([-1.52, 0, 5.15], [-1.12, 0.46, 6.45], darkWood, { collide: true });
    L.box([-1.33, 0.56, 5.2], [-1.28, 1.2, 6.4], L.mat({ color: 0x1b1c1b, roughness: 0.5 }));
  });
  anchors.tv = L.proxy([-1.4, 0.85, 5.8], [0.3, 0.7, 1.25]);
  // calendar on the wall beside the front door
  {
    const cal = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.32, 0.43)), L.mat({ map: P.calendarTex(L), roughness: 0.8 }));
    cal.position.set(-1.215, 1.5, 1.75);
    cal.rotation.y = -Math.PI / 2;
    L.root.add(cal);
    anchors.calendar = L.proxy([-1.3, 1.5, 1.75], [0.15, 0.5, 0.4]);
    focus.calendar = new THREE.Vector3(-1.215, 1.5, 1.75);
  }
  // the sentence on the wall, left of the bedroom doorway: centred on the wall (SCRAWL_X, final coordinates)
  {
    // the words sit in the top 0.55 m, as before; the plane runs on down the wall
    // so the blood can run with it
    const { material, flow } = P.scrawlMaterial(L);
    const top = 1.62 + 0.275;
    const ppm = P.SCRAWL_W / 2.2;
    const h = P.SCRAWL_H / ppm;
    const w = new THREE.Mesh(L.track(new THREE.PlaneGeometry(2.2, h)), material);
    w.position.set(SCRAWL_X, top - h / 2, 1.08);
    w.userData.noRay = true;
    w.userData.placed = true; // already in final (widened) coordinates
    w.userData.flow = flow;
    L.root.add(w);
    // Aaron's perception, not the record (E-01 stays "black permanent marker"):
    // from across the room the words are marker. Close up and looking at them,
    // they slowly become finger-written blood and dark red runs creep down;
    // stepping back, they fade back to marker. Slow both ways, never a cut, and
    // nothing in the game says which one is real.
    const words = new THREE.Vector3(); // world position: the room is widened after it is built
    const camPos = new THREE.Vector3();
    const camDir = new THREE.Vector3();
    let near = false;
    if (!after) w.onBeforeRender = (_r, _s, camera) => {
      w.getWorldPosition(words);
      words.y = 1.6;
      camera.getWorldPosition(camPos);
      camera.getWorldDirection(camDir);
      const to = words.sub(camPos);
      const dist = to.length();
      if (dist < 4.6 && camDir.dot(to.divideScalar(dist)) > 0.75) near = true;
      else if (dist > 5.6) near = false;
    };
    animate.push((dt) => {
      const s = flow.seen;
      // the moment he looks, it is blood and it runs (2026-12-12: no slow build-up)
      s.value = near ? Math.min(1, s.value + dt / 0.6) : Math.max(0, s.value - dt / 8);
      // the runs only move while he is seeing them; what has run stays run
      if (s.value > 0.1) flow.time.value += dt;
    });
    anchors.scrawl = L.proxy([SCRAWL_X, 1.6, 1.15], [2.2, 0.7, 0.12]);
    anchors.scrawl.userData.placed = true;
    focus.scrawl = new THREE.Vector3(SCRAWL_X, 1.6, 1.08); // set again after the widening (see widenFlat call)
  }
  // the body, under a sheet, head toward the door; blood under the head, and the drag trail between it and the
  // corridor: he was dragged back in from there (2026-12-15: read inward, first blow in the kitchen)
  L.root.add(P.makeDragTrail(L));
  {
    const sheet = new THREE.Mesh(sheetGeometryCached(L), L.mat({ map: P.sheetTex(L), roughness: 1, side: THREE.DoubleSide }));
    sheet.position.set(-3.6, 0, 3.15);
    sheet.rotation.y = 0.08;
    sheet.castShadow = L.castShadows;
    sheet.receiveShadow = true;
    if (!after) L.root.add(sheet);
    const pool = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.9, 0.8)), L.mat({ map: P.poolTex(L), transparent: true, roughness: 0.2, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(-2.65, 0.003, 3.12);
    L.root.add(pool);
    const bodyCol = { minX: -4.5, maxX: -2.65, minZ: 2.78, maxZ: 3.5 };
    if (!after) L.colliders.push(bodyCol);
    // code-built stand-ins, hidden once victim_body.glb loads
    tagFallback('body', sheet, bodyCol);
    tagFallback('body', pool);
    anchors.body = L.proxy([-3.6, 0.2, 3.15], [2.0, 0.45, 0.9]);
    focus.body = new THREE.Vector3(-2.85, 0.15, 3.15);
    // the wallet, and the forensic markers
    // just clear of the sheet's east edge (x -2.37), north of the blood pool, beside marker 1; 1.7x so it reads
    // from standing height (2026-12-14, user request: it lay under the sheet, a 9 cm wallet nobody saw)
    const id = P.makeIdCard(L);
    id.position.set(-2.12, 0.006, 2.32);
    id.rotation.y = 0.7;
    id.scale.setScalar(1.7);
    if (!after) L.root.add(id);
    anchors.idcard = L.proxy([-2.12, 0.08, 2.32], [0.36, 0.16, 0.36]);
    const marks: [number, number, number][] = [
      [1, -2.35, 2.62],
      [2, -2.9, 3.7],
      [3, -3.05, 5.05],
    ];
    for (const [n, x, z] of after ? [] : marks) {
      const m = P.makeMarker(L, n);
      m.position.set(x, 0.045, z);
      m.rotation.y = n;
      m.userData.noRay = true;
      L.root.add(m);
    }
    // round drops on the floor just short of the rug by the coffee table (marker 3 stands at the rug's edge) and
    // two soaked into the rug, a few flecks on the table top, a fingertip smudge on the sofa's arm, and spatter
    // low on the wall east of the bedroom door. The rug (furniture_extra.glb): x -3.55 … -2.10, z 5.00 … 6.60,
    // top 12–13.5 mm; floor stains sit above the drag trail plane (3.5 mm).
    placeBlood(L, { kind: 'drops', surface: 'wood', w: 0.6, h: 0.4, seed: 7, dir: 0.3, age: 0.45, amount: 0.55 }, 'up', [-2.95, 0.0025, 4.72]);
    placeBlood(L, { kind: 'drops', surface: 'fabric', w: 0.28, h: 0.2, seed: 15, dir: 0.2, age: 0.6, amount: 0.3 }, 'up', [-3.0, 0.0136, 5.32]);
    placeBlood(L, { kind: 'spatter', surface: 'wood', w: 0.2, h: 0.15, seed: 8, dir: -0.5, age: 0.4, amount: 0.35 }, 'up', [-3.08, 0.42, 5.42]);
    placeBlood(L, { kind: 'contact', surface: 'fabric', w: 0.14, h: 0.1, seed: 9, dir: -Math.PI / 2, age: 0.7, amount: 0.6 }, 'up', [-3.78, 0.6, 4.99]);
    placeBlood(L, { kind: 'spatter', surface: 'paint', w: 0.6, h: 0.4, seed: 10, dir: -0.2, age: 0.6, amount: 0.5 }, '+z', [-1.95, 0.42, 1.07]);
  }
  // a coat hook by the door. No slippers and no row of shoes: Nathan's is an American home where shoes stay
  // on indoors (2026-12-16). His work boots by the door and the sneakers by the sofa are models
  // (tools/blender/shoes_ch01.py -> shoes_ch01.glb).
  // coat hook rail on the wall; the coat on its hanger comes from the Blender doors set (furniture_doors.glb,
  // coat_* in tools/blender/furniture_ch01.py, 2026-12-14: it was a flat code silhouette here)
  L.box([-1.2, 1.7, 4.02], [-1.16, 1.72, 4.38], metal, { shadow: false });
  L.box([-1.2, 1.66, 4.19], [-1.15, 1.71, 4.21], metal, { shadow: false }); // the hook

  // ---------------------------------------------------------------- bathroom
  tagNew(L, 'bath', () => {
    L.box([-8.1, 0, 1.1], [-7.35, 0.55, 2.75], white, { collide: true });
    L.box([-8.0, 0.5, 1.2], [-7.45, 0.56, 2.65], L.mat({ color: 0x8e938f, roughness: 0.15 }));
  });
  anchors.tub = L.proxy([-7.7, 0.4, 1.9], [0.8, 0.5, 1.6]);
  bathFittings(L, metal);
  // mirror over the sink
  const mirror = makeBathMirror(0.55, 0.72);
  {
    mirror.mesh.position.set(-7.05, 1.52, 3.505);
    mirror.mesh.rotation.y = Math.PI;
    L.root.add(mirror.mesh);
    anchors.mirror = L.proxy([-7.05, 1.5, 3.45], [0.6, 0.8, 0.12]);
    focus.mirror = new THREE.Vector3(-7.05, 1.52, 3.52);
  }

  // ---------------------------------------------------------------- bedroom
  tagNew(L, 'bedroom', () => {
    L.box([-8.13, 0, -2.93], [-6.1, 0.5, -1.33], darkWood, { collide: true });
    L.box([-8.05, 0.5, -2.88], [-6.15, 0.62, -1.38], L.mat({ color: 0xa9a79e, roughness: 1 }));
    L.box([-7.9, 0.62, -2.78], [-7.5, 0.7, -1.48], L.mat({ color: 0xc4c2b9, roughness: 1 }));
    L.box([-8.13, 0, -2.93], [-8.03, 1.05, -1.33], darkWood);
  });
  anchors.bed = L.proxy([-7.1, 0.5, -2.13], [2.0, 0.4, 1.6]);
  // nightstand with the recorder and a small lamp, on the open (south) side of the bed, 10 cm from the frame
  tagNew(L, 'bedroom', () => {
    L.box([-8.1, 0, -1.23], [-7.6, 0.52, -0.78], midWood, { collide: true });
  });
  const rec = P.makeRecorder(L);
  rec.position.set(-7.83, 0.537, -1);
  rec.rotation.y = 0.3;
  if (!after) L.root.add(rec);
  anchors.recorder = L.proxy([-7.83, 0.6, -1], [0.3, 0.16, 0.3]);
  // spare flashlight batteries (code-built placeholder packs, one cell's worth each): one on the nightstand beside the recorder,
  // one on the corridor floor against the east wall, a few steps from the stairs
  const spares: Record<string, THREE.Object3D> = {};
  const spare = (id: string, x: number, y: number, z: number, yaw: number) => {
    const cell = makeSpareCell(L);
    cell.position.set(x, y + CELL_R + CARD_T, z);
    cell.rotation.y = yaw;
    L.root.add(cell);
    spares[id] = cell;
    anchors[id] = L.proxy([x, y + 0.05, z], [0.16, 0.1, 0.16]);
  };
  if (!after) {
    spare('battery_bed', -7.7, 0.52, -0.9, 1.4);
    spare('battery_hall', 0.8, 0, 9.3, 0.35);
  }
  // bedside lamp: one group standing on the nightstand; the Blender model PROP_lamp replaces these parts
  const lamp = new THREE.Group();
  lamp.position.set(-7.98, 0.52, -1.14);
  L.root.add(lamp);
  P.tagProp(lamp, 'lamp', {});
  L.box([-0.04, 0, -0.04], [0.04, 0.23, 0.04], metal, { shadow: false, parent: lamp });
  const shade = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.07, 0.11, 0.14, 16, 1, true)), L.mat({ color: 0xd8c9a8, roughness: 0.9, side: THREE.DoubleSide }));
  shade.position.set(0, 0.28, 0);
  lamp.add(shade);
  // bookshelf with the photo
  tagNew(L, 'bedroom', () => {
    // an open case (sides, back, top, plinth): the photo on the middle shelf and the books must show
    L.box([-3.2, 0, -2.95], [-3.17, 1.6, -2.65], darkWood, { collide: true });
    L.box([-2.23, 0, -2.95], [-2.2, 1.6, -2.65], darkWood, { collide: true });
    L.box([-3.17, 0, -2.95], [-2.23, 1.6, -2.93], darkWood, { collide: true });
    L.box([-3.17, 1.575, -2.93], [-2.23, 1.6, -2.65], darkWood);
    L.box([-3.17, 0, -2.93], [-2.23, 0.06, -2.65], darkWood, { collide: true });
    for (const y of [0.4, 0.8, 1.2]) L.box([-3.17, y, -2.94], [-2.23, y + 0.025, -2.66], midWood, { shadow: false });
    for (let i = 0; i < 9; i++) {
      const w = 0.03 + (i % 3) * 0.01;
      const x = -3.12 + i * 0.075;
      L.box([x, 0.025 + 0.4, -2.92], [x + w, 0.025 + 0.4 + 0.22 + (i % 2) * 0.04, -2.72], L.mat({ color: [0x3a2c26, 0x2b3533, 0x4a4436][i % 3], roughness: 0.9 }), { shadow: false });
    }
  });
  const photo = P.makePhoto(L);
  // standing on the middle shelf (top at y 0.825), leaning back a little on its stand
  photo.position.set(-2.7, 0.935, -2.78);
  photo.rotation.x = -0.12;
  L.root.add(photo);
  anchors.photo = L.proxy([-2.7, 0.935, -2.72], [0.32, 0.26, 0.2]);
  // wardrobe
  tagNew(L, 'bedroom', () => {
    L.box([-1.75, 0, -2.93], [-1.2, 2.0, -1.6], darkWood, { collide: true });
    L.box([-1.76, 0.1, -2.27], [-1.75, 1.9, -2.25], black, { shadow: false });
  });

  // ---------------------------------------------------------------- lights
  // The building has power (the corridor tubes, the exit sign, 306's television); flat 307 does not: its main
  // breaker is down (the panel by the TV). Every fitting in the flat is still there and its switch still
  // flips, but nothing lights: inside, the flashlight is the only light. The corridor tubes reach in through
  // the open door only. They cast shadows so they do not shine through the walls; their shadow maps are drawn
  // once (nothing they see moves) and redrawn on request (staticShadows). The faint sky/ground fill keeps the
  // rooms' shapes just readable with the flashlight off (never a black screen); it was 0.32 while the flat had
  // its own lights.
  scene.add(new THREE.HemisphereLight(0x5d6967, 0x0d0d0c, 0.85));
  const lights: FlickerLight[] = [];
  const staticShadows: THREE.PointLight[] = [];
  const shadowSize = quality === 'high' ? 1024 : 512;
  const tubeLight = (z: number, unstable: boolean) => {
    const m = L.mat({ color: 0xdde6e4, emissive: 0xcfe0dc, emissiveIntensity: 1.6 });
    const tube = new THREE.Mesh(L.track(new THREE.BoxGeometry(0.12, 0.05, 1.2)), m);
    tube.position.set(0, CH - 0.04, z);
    L.root.add(tube);
    const pl = new THREE.PointLight(0xc8dcd8, 4.5, 7, 1.5);
    pl.position.set(0, CH - 0.2, z);
    pl.castShadow = true;
    // 2026-12-15: 512 (was 256) and a small depth bias with a normal bias (was -0.004 alone). The old bias
    // pushed every shadow ~3 cm away from what cast it (light range 7 m x 0.004): thin things on the floor
    // (newspapers, tape, the fallen board) lost their contact shadow and door shadows floated off the frame.
    // The normal bias keeps the floor and walls free of acne instead. Drawn once, so the size costs nothing per frame.
    pl.shadow.mapSize.set(512, 512);
    pl.shadow.bias = -0.0005;
    pl.shadow.normalBias = 0.02;
    pl.shadow.camera.near = 0.15;
    pl.shadow.autoUpdate = false;
    pl.shadow.needsUpdate = true;
    staticShadows.push(pl);
    scene.add(pl);
    lights.push({ light: pl, base: 4.5, tube: m, tubeBase: 1.6, level: 1, unstable, next: 3 + Math.random() * 6, until: 0, dip: 1 });
  };
  if (!after) {
    tubeLight(1.5, false);
    tubeLight(5.5, true);
    tubeLight(9.5, false);
  }

  // the flat's fittings, all dead: glass is only glass, a bulb only a bulb (greyish, so unlit glass does not
  // read as a lamp in the dark)
  const deadGlass = L.mat({ color: 0x7a766c, roughness: 0.32 });
  const deadBulb = L.mat({ color: 0x6e6b64, roughness: 0.22 });
  if (after) deadGlass.userData.live = deadBulb.userData.live = true; // they light: never written on the vertices
  // living room: the bare bulb under its ceiling cap
  {
    const bulb = new THREE.Mesh(L.track(new THREE.SphereGeometry(0.05, 12, 8)), deadBulb);
    bulb.position.set(-3.8, AH - 0.2, 4.0);
    L.root.add(bulb);
    L.box([-3.95, AH - 0.14, 3.85], [-3.65, AH - 0.1, 4.15], black, { shadow: false });
    L.box([-3.81, AH - 0.17, 3.99], [-3.79, AH - 0.14, 4.01], black, { shadow: false });
  }
  // bathroom: the bare bulb
  {
    const b = new THREE.Mesh(L.track(new THREE.SphereGeometry(0.04, 10, 8)), deadBulb);
    b.position.set(-7.1, AH - 0.16, 2.3);
    L.root.add(b);
    L.box([-7.12, AH - 0.12, 2.28], [-7.08, AH, 2.32], black, { shadow: false });
  }
  // ceiling domes: inside the front door and in the bedroom
  const dome = (x: number, z: number, r: number) => {
    const g = new THREE.Mesh(L.track(new THREE.SphereGeometry(r, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2)), deadGlass);
    g.rotation.x = Math.PI; // the bowl hangs down
    g.scale.y = 0.42;
    g.position.set(x, AH - 0.012, z);
    L.root.add(g);
    const rim = new THREE.Mesh(L.track(new THREE.CylinderGeometry(r + 0.012, r + 0.012, 0.012, 24)), metal);
    rim.position.set(x, AH - 0.006, z);
    L.root.add(rim);
  };
  dome(-1.85, 3.0, 0.12);
  dome(-4.2, -1.0, 0.17);
  // kitchen: a tube fitting on the ceiling over the counter
  L.box([-7.12, AH - 0.05, 4.6], [-6.92, AH, 5.9], metal, { shadow: false });
  L.box([-7.1, AH - 0.075, 4.63], [-6.94, AH - 0.05, 5.87], deadGlass, { shadow: false });
  // living room: a wall light on the south wall, beside the TV corner
  L.box([-2.67, 1.64, 6.915], [-2.53, 1.84, 6.93], metal, { shadow: false });
  // (its own switch: it stays off when the power is back)
  L.box([-2.66, 1.66, 6.85], [-2.54, 1.82, 6.915], after ? L.mat({ color: 0x7a766c, roughness: 0.32 }) : deadGlass, { shadow: false });

  // wall light switches: one by each doorway and one in the kitchen. They flip, nothing comes on.
  const plateMat = L.mat({ color: 0xd3cec0, roughness: 0.55 });
  const switches: Record<string, THREE.Object3D> = {};
  const FACE_YAW = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 } as const;
  const lightSwitch = (id: string, x: number, y: number, z: number, face: keyof typeof FACE_YAW) => {
    const g = new THREE.Group();
    L.box([-0.04, -0.06, 0], [0.04, 0.06, 0.007], plateMat, { parent: g, shadow: false });
    const rocker = L.box([-0.014, -0.024, -0.005], [0.014, 0.024, 0.005], plateMat, { parent: g, shadow: false });
    rocker.position.z = 0.012;
    rocker.rotation.x = 0.22; // top pressed in: off
    rocker.userData.rocker = true;
    g.rotation.y = FACE_YAW[face];
    g.position.set(x, y, z);
    L.root.add(g);
    switches[id] = rocker;
    const n = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), FACE_YAW[face]);
    anchors[id] = L.proxy([x + n.x * 0.05, y, z + n.z * 0.05], [0.14, 0.18, 0.14]);
  };
  lightSwitch('sw_entry', -1.2, 1.2, 2.28, '-x');
  lightSwitch('sw_bed', -2.3, 1.2, 0.93, '-z');
  lightSwitch('sw_bath', -5.93, 1.2, 3.46, '+x');
  lightSwitch('sw_kitchen', -6.5, 1.2, 6.93, '-z');

  let main!: THREE.Mesh;
  let trip!: THREE.Mesh;
  // the breaker panel on the east wall by the TV: grey steel box, door standing ajar; every breaker is up
  // but the main is down (tripped), so nothing in the flat has power
  {
    const g = new THREE.Group();
    const steel = L.mat({ color: 0x80847f, roughness: 0.5, metalness: 0.6 });
    const inner = L.mat({ color: 0x272a29, roughness: 0.85 });
    const plastic = L.mat({ color: 0x141515, roughness: 0.45 });
    const box = (a: [number, number, number], b: [number, number, number], m: THREE.Material, parent: THREE.Object3D = g) =>
      L.box(a, b, m, { parent, shadow: false });
    box([-0.15, -0.21, 0], [0.15, 0.21, 0.012], inner); // back
    box([-0.15, -0.21, 0], [-0.14, 0.21, 0.08], steel);
    box([0.14, -0.21, 0], [0.15, 0.21, 0.08], steel);
    box([-0.15, 0.2, 0], [0.15, 0.21, 0.08], steel);
    box([-0.15, -0.21, 0], [0.15, -0.2, 0.08], steel);
    // eight breakers in two columns, all up
    for (const cx of [-0.055, 0.055]) {
      for (const y of [0.01, -0.045, -0.1, -0.155]) {
        box([cx - 0.04, y - 0.02, 0.012], [cx + 0.04, y + 0.02, 0.04], plastic);
        box([cx - 0.006, y + 0.004, 0.04], [cx + 0.006, y + 0.017, 0.05], plastic);
      }
    }
    // the main breaker, handle down, its trip flag showing
    box([-0.07, 0.07, 0.012], [0.07, 0.16, 0.045], plastic);
    main = box([-0.014, 0.077, 0.045], [0.014, 0.103, 0.062], plastic);
    trip = box([0.035, 0.135, 0.045], [0.058, 0.148, 0.047], L.mat({ color: 0x9b6b2c, roughness: 0.6 }));
    // the door, hinged on its south edge, standing open about 55 degrees toward the coat hook, so the breakers
    // face anyone coming from the living room
    const door = new THREE.Group();
    door.position.set(0.15, 0, 0.08);
    door.rotation.y = 0.95;
    g.add(door);
    box([-0.3, -0.21, 0], [0, 0.21, 0.008], steel, door);
    box([-0.285, -0.02, 0.008], [-0.27, 0.02, 0.018], plastic, door);
    g.rotation.y = -Math.PI / 2;
    g.position.set(-1.2, 1.56, 4.87);
    L.root.add(g);
    anchors.breaker = L.proxy([-1.33, 1.56, 4.87], [0.26, 0.48, 0.36]);
    focus.breaker = new THREE.Vector3(-1.24, 1.6, 4.87);
  }

  // flashlight (follows the camera; the chapter parents it)
  const flashlight = new THREE.SpotLight(0xf1ead8, 14, 14, 0.42, 0.55, 1.4);
  flashlight.castShadow = quality !== 'low';
  flashlight.shadow.mapSize.set(shadowSize, shadowSize);
  flashlight.shadow.bias = -0.0003;
  flashlight.shadow.normalBias = 0.012; // grazing walls and floor stay clean without pushing shadows off their objects
  flashlight.shadow.camera.near = 0.1;

  // ---------------------------------------------------------------- noah
  const noahTex = L.track(new THREE.TextureLoader().load(FIGURE_STAND));
  noahTex.colorSpace = THREE.SRGBColorSpace;
  const noahMat = L.mat({ map: noahTex, color: 0x000000, transparent: true, alphaTest: 0.05, roughness: 1, depthWrite: true });
  const noah = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.62, 1.8)), noahMat);
  noah.position.set(NOAH_SPOT.x, 0.9, NOAH_SPOT.z); // added to the scene, not L.root: widenFlat leaves it
  noah.rotation.y = Math.PI / 2;
  noah.visible = false;
  scene.add(noah);
  mirror.torch = flashlight;
  mirror.level = L.root;
  mirror.onlyHere = makeStranger((x) => L.track(x));
  scene.add(mirror.onlyHere);
  mirror.hidden.push(noah); // "only me in it" (data.ts, OBSERVATIONS.mirror)

  // ---------------------------------------------------------------- inspect models
  const models: Record<string, THREE.Object3D> = after ? {} : {
    idcard: P.makeIdCard(L, true),
    phone: P.makePhone(L),
    photo: P.makePhoto(L),
    recorder: P.makeRecorder(L),
  };

  // no power in the flat: the fridge's light stays dark when it is opened
  fridge.setPower(false);

  // the street beyond the bedroom window (final coordinates, left alone by the widening)
  const outside = buildOutside(after ? L.root : scene, L);
  animate.push(outside.update);

  // the flat is 2 m wider than it was first laid out: move / stretch everything west of the split line
  widenFlat(L, scene, focus);
  focus.scrawl.x = SCRAWL_X;

  return {
    L,
    scene,
    lights,
    staticShadows,
    switches,
    flashlight,
    anchors,
    focus,
    models,
    fridge,
    bind: {
      fridge: (root: THREE.Object3D) => fridge.bindModel(root),
      // small props: swap the code-built ones in the level and the inspect copies for the Blender models
      props: (root: THREE.Object3D) => P.swapInProps(L, root, [L.root, ...Object.values(models)]),
    },
    transform: (root: THREE.Object3D) => {
      tuckChairs(root);
      seatLevers(root);
      widenTree(root, new WeakSet());
    },
    noah,
    mirror,
    spares,
    animate,
    outside,
    parts: { leaf, main, trip, glass: [deadGlass, deadBulb] },
    dispose() {
      mirror.dispose();
      L.dispose();
      scene.clear();
    },
  };
}

/**
 * The two dining chairs, pushed in under the table (seat under the top, back just outside its edge). Pulled out
 * (z 4.62 and 6.15, turned) they caught the player between the table, the counter and the kitchen door.
 * Pre-widen coordinates; the table top is x -6.5 … -5.5, z 4.95 … 5.75.
 */
const CHAIRS: { x: number; z: number; back: 1 | -1; rot: number }[] = [
  { x: -6.0, z: 5.0, back: -1, rot: 0 },
  { x: -5.95, z: 5.7, back: 1, rot: 0 },
];

/** Puts the kitchen model's chair groups (chair_0, chair_1, their COL_ boxes inside) where CHAIRS says. */
function tuckChairs(root: THREE.Object3D): void {
  CHAIRS.forEach((c, i) => {
    const g = root.getObjectByName(`chair_${i}`);
    if (!g?.parent) return;
    const p = g.parent.worldToLocal(new THREE.Vector3(c.x, 0, c.z));
    g.position.set(p.x, g.position.y, p.z);
    g.rotation.y = c.rot;
  });
  root.updateMatrixWorld(true);
}

/**
 * Door levers in furniture_doors.glb as exported: each rose floated 7 mm off its face of the leaf, and the bathroom
 * lever hung 4 cm past the leaf's free edge (x -5.18, edge -5.22). Puts roses flat on the leaf and the bathroom
 * lever 8 cm inside the edge, as tools/blender/furniture_ch01.py now builds them (a re-export makes this a no-op:
 * each part is placed from the leaf, not moved by a fixed step).
 */
function seatLevers(root: THREE.Object3D): void {
  const doors: { name: string; thin: 'x' | 'z'; along: 'x' | 'z'; at?: number }[] = [
    { name: 'bed_door', thin: 'x', along: 'z' },
    { name: 'bath_door', thin: 'z', along: 'x', at: -5.3 },
  ];
  const box = new THREE.Box3();
  const c = new THREE.Vector3();
  for (const d of doors) {
    const leaf = root.getObjectByName(`${d.name}_leaf`);
    if (!leaf?.parent) continue;
    box.setFromObject(leaf);
    const mid = (box.min[d.thin] + box.max[d.thin]) / 2;
    for (let k = 0; k < 2; k++) {
      const s = k === 0 ? -1 : 1;
      for (const [part, off] of [
        ['rose', 0.024],
        ['bar', 0.036],
      ] as const) {
        const o = root.getObjectByName(`${d.name}_lever_${part}_${k}`);
        if (!o?.parent) continue;
        box.setFromObject(o).getCenter(c);
        const w = o.parent.localToWorld(o.position.clone());
        w[d.thin] += mid + s * off - c[d.thin];
        // the bar runs 11 cm from the rose centre toward the hinge; both shift together along the leaf
        if (d.at !== undefined) w[d.along] += d.at - (part === 'rose' ? c[d.along] : c[d.along] + 0.055);
        o.position.copy(o.parent.worldToLocal(w));
      }
    }
  }
  root.updateMatrixWorld(true);
}

/**
 * Bathroom fittings, code-built placeholders (2026-12-15; to be replaced by Blender models with the rest of
 * furniture_bath.glb). Pre-widening coordinates like the rest of the room (the widening moves them west).
 * - the tub's drain at its south (tap) end, a plug on a short chain beside it;
 * - a wall mixer on the south wall over the tub, its spout reaching north, and a hand shower: a slide bar on the
 *   same wall, the head in its bracket at the top, the hose hanging in a loop from the mixer;
 * - a toilet roll holder on the east wall beside the toilet: a bar along the wall, the paper over the front.
 */
function bathFittings(L: LevelBuilder, metal: THREE.Material): void {
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0) => {
    const o = new THREE.Mesh(L.track(g), m);
    o.position.set(x, y, z);
    o.rotation.set(rx, 0, rz);
    L.root.add(o);
    return o;
  };
  const dark = L.mat({ color: 0x151717, roughness: 0.6 });
  const rubber = L.mat({ color: 0x1c1d1d, roughness: 0.85 });
  const hoseMat = L.mat({ color: 0x9a9e9c, roughness: 0.3, metalness: 0.7 });
  // drain: a metal grate ring with a dark hole on the basin's floor (y 0.12, furniture_bath.glb), near the south end
  const TX = -7.72;
  const FY = 0.12;
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.004, 24), metal, TX, FY + 0.002, 1.32);
  add(new THREE.CylinderGeometry(0.022, 0.022, 0.002, 20), dark, TX, FY + 0.0045, 1.32);
  add(new THREE.CylinderGeometry(0.028, 0.026, 0.012, 20), rubber, TX + 0.1, FY + 0.006, 1.3); // the plug, lying beside it
  for (let i = 0; i < 6; i++) add(new THREE.SphereGeometry(0.004, 6, 4), metal, TX + 0.035 + i * 0.011, FY + 0.003, 1.31 - (i % 2) * 0.004);
  // mixer on the south wall (inner face z ~1.07) over the tub, spout reaching north
  const WZ = 1.075;
  add(new THREE.BoxGeometry(0.2, 0.06, 0.05), metal, TX, 0.78, WZ + 0.025);
  for (const dx of [-0.075, 0.075]) add(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 12), metal, TX + dx, 0.78, WZ + 0.06, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.012, 0.014, 0.16, 12), metal, TX, 0.765, WZ + 0.12, Math.PI / 2 + 0.12);
  // slide bar and the shower head in its bracket at the top
  const BX = TX - 0.18;
  add(new THREE.CylinderGeometry(0.011, 0.011, 1.0, 12), metal, BX, 1.45, WZ + 0.04);
  for (const y of [0.95, 1.95]) add(new THREE.BoxGeometry(0.03, 0.03, 0.04), metal, BX, y, WZ + 0.02);
  add(new THREE.BoxGeometry(0.04, 0.035, 0.05), metal, BX, 1.82, WZ + 0.06); // the bracket
  add(new THREE.CylinderGeometry(0.014, 0.018, 0.2, 12), metal, BX, 1.82, WZ + 0.1, 0.35); // handle, leaning out
  // the head faces north and down into the tub (its +y face turned to (0, -0.45, 0.89))
  add(new THREE.CylinderGeometry(0.05, 0.055, 0.03, 24), metal, BX, 1.93, WZ + 0.16, 2.04);
  add(new THREE.CylinderGeometry(0.046, 0.046, 0.002, 24), dark, BX, 1.923, WZ + 0.174, 2.04); // nozzle face
  // the hose: from under the mixer, a loop hanging into the tub, up to the bottom of the handle
  const hb = new THREE.Vector3(BX, 1.72, WZ + 0.075);
  const hose = new THREE.CatmullRomCurve3([
    new THREE.Vector3(TX - 0.04, 0.75, WZ + 0.05),
    new THREE.Vector3(TX - 0.08, 0.5, WZ + 0.12),
    new THREE.Vector3(TX - 0.16, 0.38, WZ + 0.17), // the loop hangs down into the basin
    new THREE.Vector3(BX - 0.03, 0.9, WZ + 0.12),
    new THREE.Vector3(BX - 0.01, 1.35, WZ + 0.09),
    hb,
  ]);
  L.root.add(new THREE.Mesh(L.track(new THREE.TubeGeometry(hose, 48, 0.008, 8, false)), hoseMat));
  // toilet roll holder on the east wall (inner face x ~-6.07), beside the toilet, at hand height when seated
  const EX = -6.07;
  // 2026-12-16: the bar runs along the wall (it stuck straight out of it, the roll's end facing the room and the
  // paper hanging on the wall side). Two brackets hold a bar parallel to the wall; the paper comes over the
  // top and hangs down the front, on the room side.
  const RX = EX - 0.07; // the bar / roll axis, 7 cm off the wall
  for (const dz of [-0.065, 0.065]) add(new THREE.BoxGeometry(0.075, 0.03, 0.012), metal, EX - 0.0375, 0.72, 1.62 + dz); // brackets
  add(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 10), metal, RX, 0.72, 1.62, Math.PI / 2); // bar, along the wall
  const paperMat = L.mat({ color: 0xe6e4dc, roughness: 0.95 });
  add(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 24), paperMat, RX, 0.705, 1.62, Math.PI / 2); // the roll, hanging on the bar
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.102, 16), L.mat({ color: 0x8c7a5c, roughness: 0.9 }), RX, 0.705, 1.62, Math.PI / 2); // cardboard core
  add(new THREE.BoxGeometry(0.002, 0.12, 0.1), paperMat, RX - 0.056, 0.645, 1.62); // the loose end, over the front
}

function sheetGeometryCached(L: LevelBuilder): THREE.BufferGeometry {
  return P.sheetGeometry(L);
}


// ---------------------------------------------------------------- widening the flat
/*
 * The flat was laid out 7.1 m wide (x -8.2 .. -1.1) and felt cramped, so it is now 9.1 m (x -10.2 .. -1.1).
 * Instead of rewriting every coordinate, the level is built as before and then widened once:
 * anything wholly west of WIDEN_SPLIT moves WIDEN metres west; floors, ceilings and walls that cross the
 * line are stretched. The line sits between the window and the body, so the corridor, the front door,
 * the body, the blood trail and the bedroom doorway keep their places.
 */
export const WIDEN_SPLIT = -4.5;
/**
 * The sentence on the living room's north wall, in final (widened) coordinates: the middle of the wall between
 * the corner at the bathroom (x -8.0) and the bedroom doorway (x -3.4). Before 2026-12-14 it was laid out at
 * -4.75 and the widening moved it whole to -6.75, into the corner.
 */
const SCRAWL_X = -5.7;
export const WIDEN = 2;
export const widenX = (x: number): number => (x < WIDEN_SPLIT ? x - WIDEN : x);

const _box = new THREE.Box3();
const _v = new THREE.Vector3();

function shiftWest(o: THREE.Object3D): void {
  const d = new THREE.Vector3(-WIDEN, 0, 0);
  if (o.parent) d.applyMatrix3(new THREE.Matrix3().setFromMatrix4(o.parent.matrixWorld).invert());
  o.position.add(d);
  o.updateMatrixWorld(true);
}

function stretchMesh(m: THREE.Mesh, seen: WeakSet<THREE.BufferGeometry>): void {
  if (seen.has(m.geometry)) m.geometry = m.geometry.clone(); // shared geometry: give this mesh its own copy
  seen.add(m.geometry);
  const pos = m.geometry.getAttribute('position') as THREE.BufferAttribute;
  const inv = m.matrixWorld.clone().invert();
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
    _v.x = widenX(_v.x);
    _v.applyMatrix4(inv);
    pos.setXYZ(i, _v.x, _v.y, _v.z);
  }
  pos.needsUpdate = true;
  m.geometry.computeBoundingBox();
  m.geometry.computeBoundingSphere();
}

/** Moves or stretches one subtree. Whole objects move (so hinges and pivots stay with their doors). */
export function widenTree(o: THREE.Object3D, seen: WeakSet<THREE.BufferGeometry>): void {
  if (o.userData.placed) return; // laid out in final coordinates already
  o.updateMatrixWorld(true);
  _box.setFromObject(o);
  if (_box.isEmpty()) {
    if (o.getWorldPosition(_v).x < WIDEN_SPLIT) shiftWest(o);
    return;
  }
  if (_box.max.x <= WIDEN_SPLIT) return shiftWest(o);
  if (_box.min.x >= WIDEN_SPLIT) return;
  // anything under 4 m across that crosses the line (a rug, a table, the body with its sheet and blood,
  // a whole model group) moves whole by its centre, or stays; only long things (floors, ceilings,
  // walls, skirting) are stretched. Groups count too: the body model is a group and must never stretch.
  if (_box.max.x - _box.min.x < 4) {
    if ((_box.min.x + _box.max.x) / 2 < WIDEN_SPLIT) shiftWest(o);
    return;
  }
  if ((o as THREE.Mesh).isMesh) stretchMesh(o as THREE.Mesh, seen);
  for (const c of [...o.children]) widenTree(c, seen);
}

function widenFlat(L: LevelBuilder, scene: THREE.Scene, focus: Record<string, THREE.Vector3>): void {
  const seen = new WeakSet<THREE.BufferGeometry>();
  for (const c of [...scene.children]) {
    if (c === L.root) widenTree(c, seen);
    else if ((c as THREE.Light).isLight && c.position.x < WIDEN_SPLIT) c.position.x -= WIDEN;
  }
  for (const c of L.colliders) {
    c.minX = widenX(c.minX);
    c.maxX = widenX(c.maxX);
  }
  for (const k of Object.keys(focus)) focus[k].x = widenX(focus[k].x);
}

/** A deadbolt rose: a short brass cylinder, axis along local y (turn it to face out of the door). */
function deadboltGeo(L: LevelBuilder): THREE.BufferGeometry {
  return L.track(new THREE.CylinderGeometry(0.028, 0.03, 0.02, 20));
}
function brass(L: LevelBuilder): THREE.Material {
  return L.mat({ color: 0x8a7650, roughness: 0.35, metalness: 0.8 });
}
