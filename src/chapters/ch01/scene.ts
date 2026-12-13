import * as THREE from 'three';
import FIGURE_STAND from '../../assets/figure/stand.png';
import { tagFallback, tagNew } from '../../game/assets';
import { LevelBuilder } from '../../game/level';
import type { Quality } from '../../systems/settings';
import { concreteTexture, tileTexture } from '../../render/textures';
import * as P from './props';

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
  /** Two-door fridge; its doors swing open and shut. */
  fridge: P.Fridge;
  /** Hooks run when a model loads (asset id → handler); see game/assets.ts. */
  bind: Record<string, (root: THREE.Object3D) => void>;
  /** Applied to every loaded model before it is placed (the 2 m widening, see widenFlat). */
  transform: (root: THREE.Object3D) => void;
  /** Spare flashlight batteries lying in the level (pickup id → the cell), hidden once taken. */
  spares: Record<string, THREE.Object3D>;
  /** Per-frame updates for small ambient motion in the level. */
  animate: ((dt: number) => void)[];
  dispose(): void;
}

export function buildCh01(quality: Quality): Ch01Scene {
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
  L.plane(-1.1, -1, 1.1, 12.4, 0, concrete);
  L.plane(-1.1, -1, 1.1, 12.4, CH, ceiling, true);
  L.surface(-1.1, 1.1, -1, 12.4, 'concrete');
  L.wallWithGaps('z', -1.1, -1, 12.4, [APT_DOOR_Z], CH, 2.1, corridorWall);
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

  // neighbour doors (closed) and the stairwell door
  const door = (x: number, zc: number, face: 1 | -1, label: string, id: string) => {
    const g = new THREE.Group();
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
    L.root.add(g);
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
    hang(V(fx, 1.62, 2.53), [V(fx, 1.62, 2.53), V(fx - 0.005, 1.48, 2.72), V(fx - 0.01, 1.16, 2.86), V(fx - 0.02, 0.88, 2.9)], 0);
    // a lower strand: taped on the latch side, hanging nearly straight down
    hang(V(fx, 1.08, 3.47), [V(fx, 1.08, 3.47), V(fx - 0.01, 0.94, 3.4), V(fx - 0.015, 0.68, 3.37), V(fx - 0.02, 0.5, 3.38)], 2);
    // the tape ends stuck to the frame itself
    L.root.add(P.makeTape(L, tape, [V(fx, 1.66, 2.5), V(fx, 1.62, 2.53), V(fx, 1.6, 2.55)], faceX, { width: 0.07 }));
    L.root.add(P.makeTape(L, tape, [V(fx, 1.12, 3.5), V(fx, 1.08, 3.47), V(fx, 1.06, 3.45)], faceX, { width: 0.07 }));
    // still across the top of the doorway, sagging, high enough to duck under
    L.root.add(P.makeTape(L, tape, [V(fx, 1.98, 3.52), V(fx - 0.01, 1.9, 3.2), V(fx - 0.015, 1.87, 2.95), V(fx, 1.96, 2.48)], faceX, { twist: 0.25 }));
    // a third strand torn low on the hinge side, hanging to the floor and lying there
    hang(V(fx, 0.62, 2.52), [V(fx, 0.62, 2.52), V(fx - 0.01, 0.4, 2.6), V(fx - 0.03, 0.12, 2.66), V(fx - 0.12, 0.006, 2.72), V(fx - 0.3, 0.006, 2.7)], 4, 0);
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

  // ---------------------------------------------------------------- apartment shell
  const AH = 2.6;
  L.plane(-8.2, -3, -1.1, 7, 0, wood);
  L.plane(-8.2, -3, -1.1, 7, AH, L.mat({ map: P.plainPaint(L, '#6b6a62', 11, 4, 4), roughness: 1 }), true);
  L.surface(-8.2, -1.1, -3, 7, 'wood');
  // bathroom floor sits just above the wood
  L.box([-8.2, 0, 1.0], [-6.0, 0.012, 3.6], bathFloor, { shadow: false });
  L.surfaces.unshift({ minX: -8.2, maxX: -6.0, minZ: 1.0, maxZ: 3.6, surface: 'tile' });

  L.wall(-8.2, 7, -1.1, 7, AH, paper);
  L.wall(-8.2, -3, -8.2, 7, AH, paper);
  L.wall(-1.1, -3, -1.1, -1, AH, paper);
  // north wall with the bedroom window opening (x -6.6 … -5.2, y 0.9 … 2.1)
  L.wall(-8.2, -3, -6.6, -3, AH, paper);
  L.wall(-5.2, -3, -1.1, -3, AH, paper);
  L.box([-6.6, 0, -3.07], [-5.2, 0.9, -2.93], paper, { collide: true, shadow: false });
  L.box([-6.6, 2.1, -3.07], [-5.2, AH, -2.93], paper, { shadow: false });
  // window: frame, glass and the dark outside
  L.box([-6.6, 0.88, -3.1], [-5.2, 0.94, -2.86], white, { shadow: false });
  L.box([-5.93, 0.9, -3.02], [-5.87, 2.1, -2.98], white, { shadow: false });
  L.box([-6.6, 0.9, -3.12], [-5.2, 2.1, -3.1], L.mat({ color: 0x06090b, emissive: 0x0d1418, emissiveIntensity: 0.7, roughness: 0.1, metalness: 0.4 }), { shadow: false });
  anchors.window = L.proxy([-5.9, 1.5, -2.85], [1.4, 1.2, 0.2]);
  focus.window = new THREE.Vector3(-5.9, 1.5, -3.0);
  // inner face of the corridor wall inside the flat: wallpaper skin
  L.box([-1.2, 0, -1], [-1.18, AH, APT_DOOR_Z[0]], paper, { shadow: false });
  L.box([-1.2, 0, APT_DOOR_Z[1]], [-1.18, AH, 7], paper, { shadow: false });
  // bedroom divider (doorway x -3.4 … -2.5)
  L.wallWithGaps('x', 1.0, -8.2, -1.1, [[-3.4, -2.5]], AH, 2.05, paper);
  // bathroom
  L.wallWithGaps('z', -6.0, 1.0, 3.6, [[2.5, 3.3]], AH, 2.05, paper);
  L.wall(-8.2, 3.6, -6.0, 3.6, AH, paper);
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

  // front door: as in Korean flats it opens OUT into the corridor. Seen from the corridor the hinge is on the
  // right (the north jamb) and the lever and digital lock on the left, as on the neighbours' doors. Left
  // standing open about 90 degrees, so the leaf juts into the corridor and its outer face (number plate,
  // deadbolt) faces north. The corridor is 2.2 m wide;
  // the leaf takes 0.94 m of it.
  // Leaf frame: local x 0 (hinge) .. -0.94 (free edge), local +z = outer face (the corridor side when shut).
  {
    const leaf = new THREE.Group();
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
    leaf.position.set(-1.1, 0, APT_DOOR_Z[0]);
    leaf.rotation.y = Math.PI + 0.12; // a little past square to the wall
    L.root.add(leaf);
    L.colliders.push({ minX: -1.1, maxX: -0.14, minZ: 2.36, maxZ: 2.56 });
    // the cut chain guard, on the leaf's inner face by the lock edge: the slide rail screwed to the door,
    // and the chain hanging from it, cut short. It moves with the leaf (all in leaf space).
    const chainMat = metal;
    L.box([-0.86, 1.44, -0.034], [-0.72, 1.47, -0.025], chainMat, { parent: leaf, shadow: false }); // rail
    L.box([-0.75, 1.435, -0.04], [-0.73, 1.475, -0.034], chainMat, { parent: leaf, shadow: false }); // slide knob
    const link = L.track(new THREE.TorusGeometry(0.012, 0.0025, 6, 10));
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(link, chainMat);
      m.position.set(-0.74, 1.425 - i * 0.021, -0.045);
      m.rotation.set(0, i % 2 ? Math.PI / 2 : 0, 0);
      leaf.add(m);
    }
    leaf.updateMatrixWorld(true);
    const chainAt = leaf.localToWorld(new THREE.Vector3(-0.78, 1.4, -0.05));
    anchors.chain = L.proxy([chainAt.x, chainAt.y, chainAt.z], [0.3, 0.4, 0.3]);
    focus.chain = chainAt.clone();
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
  L.root.add(phone);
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
    chair(-6.0, 4.62, -1, 0.15);
    chair(-5.85, 6.15, 1, -0.6);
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
  // the sentence on the wall, left of the bedroom doorway
  {
    // the words sit in the top 0.55 m, as before; the plane runs on down the wall
    // so the blood can run with it
    const { material, flow } = P.scrawlMaterial(L);
    const top = 1.62 + 0.275;
    const ppm = P.SCRAWL_W / 2.2;
    const h = P.SCRAWL_H / ppm;
    const w = new THREE.Mesh(L.track(new THREE.PlaneGeometry(2.2, h)), material);
    w.position.set(-4.75, top - h / 2, 1.08);
    w.userData.noRay = true;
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
    w.onBeforeRender = (_r, _s, camera) => {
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
    anchors.scrawl = L.proxy([-4.75, 1.6, 1.15], [2.2, 0.7, 0.12]);
    focus.scrawl = new THREE.Vector3(-4.75, 1.6, 1.08);
  }
  // the body, under a sheet, head toward the door; blood under the head, and
  // blood dragged from it out through the doorway into the corridor
  L.root.add(P.makeDragTrail(L));
  {
    const sheet = new THREE.Mesh(sheetGeometryCached(L), L.mat({ map: P.sheetTex(L), roughness: 1, side: THREE.DoubleSide }));
    sheet.position.set(-3.6, 0, 3.15);
    sheet.rotation.y = 0.08;
    sheet.castShadow = L.castShadows;
    sheet.receiveShadow = true;
    L.root.add(sheet);
    const pool = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.9, 0.8)), L.mat({ map: P.poolTex(L), transparent: true, roughness: 0.2, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(-2.65, 0.003, 3.12);
    L.root.add(pool);
    const bodyCol = { minX: -4.5, maxX: -2.65, minZ: 2.78, maxZ: 3.5 };
    L.colliders.push(bodyCol);
    // code-built stand-ins, hidden once victim_body.glb loads
    tagFallback('body', sheet, bodyCol);
    tagFallback('body', pool);
    anchors.body = L.proxy([-3.6, 0.2, 3.15], [2.0, 0.45, 0.9]);
    focus.body = new THREE.Vector3(-2.85, 0.15, 3.15);
    // the wallet, and the forensic markers
    const id = P.makeIdCard(L);
    id.position.set(-2.5, 0.006, 2.5);
    id.rotation.y = 0.7;
    L.root.add(id);
    anchors.idcard = L.proxy([-2.5, 0.08, 2.5], [0.3, 0.16, 0.3]);
    const marks: [number, number, number][] = [
      [1, -2.35, 2.62],
      [2, -2.9, 3.7],
      [3, -3.05, 5.05],
    ];
    for (const [n, x, z] of marks) {
      const m = P.makeMarker(L, n);
      m.position.set(x, 0.045, z);
      m.rotation.y = n;
      m.userData.noRay = true;
      L.root.add(m);
    }
  }
  // shoes and a coat hook by the door
  L.box([-1.55, 0, 1.25], [-1.3, 0.1, 1.38], black);
  L.box([-1.6, 0, 1.42], [-1.35, 0.1, 1.55], black);
  // coat hook rail on the wall, and a dark coat hanging from it over the shoe cabinet (top at y 1.03):
  // a flat coat silhouette (sloped shoulders, collar, a slight flare) instead of a plain slab
  L.box([-1.2, 1.7, 4.02], [-1.16, 1.72, 4.38], metal, { shadow: false });
  L.box([-1.2, 1.66, 4.19], [-1.15, 1.71, 4.21], metal, { shadow: false }); // the hook
  {
    const coat = new THREE.Shape();
    // drawn in (z, y) about the hook: z across the wall, y up; hem rests just above the cabinet top
    coat.moveTo(-0.035, 0);
    coat.lineTo(0.035, 0);
    coat.quadraticCurveTo(0.09, -0.03, 0.165, -0.085); // right shoulder
    coat.quadraticCurveTo(0.19, -0.11, 0.19, -0.2); // shoulder into the sleeve
    coat.lineTo(0.205, -0.6); // sleeve and side, a little flare
    coat.quadraticCurveTo(0.1, -0.625, 0, -0.615); // hem, curved
    coat.quadraticCurveTo(-0.1, -0.625, -0.205, -0.6);
    coat.lineTo(-0.19, -0.2);
    coat.quadraticCurveTo(-0.19, -0.11, -0.165, -0.085); // left shoulder
    coat.quadraticCurveTo(-0.09, -0.03, -0.035, 0);
    const geo = new THREE.ExtrudeGeometry(coat, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.012, bevelSegments: 3, curveSegments: 8 });
    geo.rotateY(Math.PI / 2); // shape z -> world z, extrude along x (off the wall)
    const cloth = L.mat({ color: 0x23292a, roughness: 1 });
    const m = new THREE.Mesh(L.track(geo), cloth);
    m.position.set(-1.27, 1.68, 4.2);
    m.castShadow = L.castShadows;
    m.userData.noRay = true;
    L.root.add(m);
    // collar and the front opening, a shade darker, on the face toward the room
    const dark = L.mat({ color: 0x15191a, roughness: 1 });
    const collar = new THREE.Shape();
    collar.moveTo(-0.07, 0.0);
    collar.lineTo(0.07, 0.0);
    collar.lineTo(0.02, -0.16);
    collar.lineTo(-0.02, -0.16);
    collar.closePath();
    const cg = new THREE.ShapeGeometry(collar);
    cg.rotateY(-Math.PI / 2);
    const cm = new THREE.Mesh(L.track(cg), dark);
    cm.position.set(-1.297, 1.665, 4.2);
    cm.userData.noRay = true;
    L.root.add(cm);
    L.box([-1.299, 1.06, 4.193], [-1.294, 1.51, 4.207], dark, { shadow: false }).userData.noRay = true;
    for (const y of [1.42, 1.3, 1.18]) L.box([-1.304, y - 0.012, 4.214], [-1.294, y + 0.012, 4.238], metal, { shadow: false }).userData.noRay = true; // buttons
  }

  // ---------------------------------------------------------------- bathroom
  tagNew(L, 'bath', () => {
    L.box([-8.1, 0, 1.1], [-7.35, 0.55, 2.75], white, { collide: true });
    L.box([-8.0, 0.5, 1.2], [-7.45, 0.56, 2.65], L.mat({ color: 0x8e938f, roughness: 0.15 }));
  });
  anchors.tub = L.proxy([-7.7, 0.4, 1.9], [0.8, 0.5, 1.6]);
  // mirror over the sink
  {
    const mirror = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.55, 0.72)), L.mat({ color: 0x1a1e1f, roughness: 0.04, metalness: 1 }));
    mirror.position.set(-7.05, 1.52, 3.505);
    mirror.rotation.y = Math.PI;
    L.root.add(mirror);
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
  L.root.add(rec);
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
  spare('battery_bed', -7.7, 0.52, -0.9, 1.4);
  spare('battery_hall', 0.8, 0, 9.3, 0.35);
  // bedside lamp: one group standing on the nightstand; the Blender model PROP_lamp replaces these parts
  const lamp = new THREE.Group();
  lamp.position.set(-7.98, 0.52, -1.14);
  L.root.add(lamp);
  P.tagProp(lamp, 'lamp', {});
  L.box([-0.04, 0, -0.04], [0.04, 0.23, 0.04], metal, { shadow: false, parent: lamp });
  const shade = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.07, 0.11, 0.14, 16, 1, true)), L.mat({ color: 0xd8c9a8, emissive: 0x6b5a3a, emissiveIntensity: 0.6, side: THREE.DoubleSide }));
  shade.position.set(0, 0.28, 0);
  lamp.add(shade);
  // bookshelf with the photo
  tagNew(L, 'bedroom', () => {
    L.box([-3.2, 0, -2.95], [-2.2, 1.6, -2.65], darkWood, { collide: true });
    for (const y of [0.4, 0.8, 1.2]) L.box([-3.17, y, -2.94], [-2.23, y + 0.025, -2.66], midWood, { shadow: false });
    for (let i = 0; i < 9; i++) {
      const w = 0.03 + (i % 3) * 0.01;
      const x = -3.12 + i * 0.075;
      L.box([x, 0.025 + 0.4, -2.92], [x + w, 0.025 + 0.4 + 0.22 + (i % 2) * 0.04, -2.72], L.mat({ color: [0x3a2c26, 0x2b3533, 0x4a4436][i % 3], roughness: 0.9 }), { shadow: false });
    }
  });
  const photo = P.makePhoto(L);
  photo.position.set(-2.7, 0.92, -2.78);
  photo.rotation.x = -0.12;
  L.root.add(photo);
  anchors.photo = L.proxy([-2.7, 0.92, -2.72], [0.32, 0.26, 0.2]);
  // wardrobe
  tagNew(L, 'bedroom', () => {
    L.box([-1.75, 0, -2.93], [-1.2, 2.0, -1.6], darkWood, { collide: true });
    L.box([-1.76, 0.1, -2.27], [-1.75, 1.9, -2.25], black, { shadow: false });
  });

  // ---------------------------------------------------------------- lights
  scene.add(new THREE.HemisphereLight(0x5d6967, 0x0d0d0c, 0.32));
  const lights: FlickerLight[] = [];
  const shadowSize = quality === 'high' ? 1024 : 512;
  const tubeLight = (z: number, unstable: boolean) => {
    const m = L.mat({ color: 0xdde6e4, emissive: 0xcfe0dc, emissiveIntensity: 1.6 });
    const tube = new THREE.Mesh(L.track(new THREE.BoxGeometry(0.12, 0.05, 1.2)), m);
    tube.position.set(0, CH - 0.04, z);
    L.root.add(tube);
    const pl = new THREE.PointLight(0xc8dcd8, 4.5, 7, 1.5);
    pl.position.set(0, CH - 0.2, z);
    scene.add(pl);
    lights.push({ light: pl, base: 4.5, tube: m, tubeBase: 1.6, level: 1, unstable, next: 3 + Math.random() * 6, until: 0, dip: 1 });
  };
  tubeLight(1.5, false);
  tubeLight(5.5, true);
  tubeLight(9.5, false);
  // living room: one weak bulb in a ceiling shade, casting the main shadows
  {
    const spot = new THREE.SpotLight(0xe7d6b6, 34, 10, 1.25, 0.75, 1.5);
    spot.position.set(-3.8, AH - 0.12, 4.0);
    spot.target.position.set(-3.8, 0, 3.8);
    spot.castShadow = quality === 'high';
    spot.shadow.mapSize.set(shadowSize, shadowSize);
    spot.shadow.bias = -0.0008;
    scene.add(spot, spot.target);
    lights.push({ light: spot, base: 34, level: 1, unstable: false, next: 8, until: 0, dip: 1 });
    const bulbMat = L.mat({ color: 0xf2e6cc, emissive: 0xf0d8a8, emissiveIntensity: 1.2 });
    const bulb = new THREE.Mesh(L.track(new THREE.SphereGeometry(0.05, 12, 8)), bulbMat);
    bulb.position.set(-3.8, AH - 0.2, 4.0);
    L.root.add(bulb);
    lights[lights.length - 1].tube = bulbMat;
    lights[lights.length - 1].tubeBase = 1.2;
    L.box([-3.95, AH - 0.14, 3.85], [-3.65, AH - 0.1, 4.15], black, { shadow: false });
    const fill = new THREE.PointLight(0xd9c7a6, 2.2, 7, 1.4);
    fill.position.set(-3.8, 1.6, 4.0);
    scene.add(fill);
    lights.push({ light: fill, base: 2.2, level: 1, unstable: false, next: 1e9, until: 0, dip: 1 });
  }
  // bedroom lamp
  {
    const pl = new THREE.PointLight(0xe0b880, 4, 5, 1.6);
    pl.position.set(-7.95, 0.95, -0.98);
    scene.add(pl);
    lights.push({ light: pl, base: 4, level: 1, unstable: false, next: 10, until: 0, dip: 1 });
  }
  // bathroom: a bare, cold bulb that cannot quite stay on
  {
    const pl = new THREE.PointLight(0xbcd2d6, 4.5, 4.5, 1.5);
    pl.position.set(-7.1, AH - 0.25, 2.3);
    scene.add(pl);
    const bm = L.mat({ color: 0xffffff, emissive: 0xdde8ea, emissiveIntensity: 1.4 });
    const b = new THREE.Mesh(L.track(new THREE.SphereGeometry(0.04, 10, 8)), bm);
    b.position.set(-7.1, AH - 0.16, 2.3);
    L.root.add(b);
    lights.push({ light: pl, base: 4.5, tube: bm, tubeBase: 1.4, level: 1, unstable: true, next: 4, until: 0, dip: 1 });
  }

  // flashlight (follows the camera; the chapter parents it)
  const flashlight = new THREE.SpotLight(0xf1ead8, 14, 14, 0.42, 0.55, 1.4);
  flashlight.castShadow = quality !== 'low';
  flashlight.shadow.mapSize.set(shadowSize, shadowSize);
  flashlight.shadow.bias = -0.0006;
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

  // ---------------------------------------------------------------- inspect models
  const models: Record<string, THREE.Object3D> = {
    idcard: P.makeIdCard(L, true),
    phone: P.makePhone(L),
    photo: P.makePhoto(L),
    recorder: P.makeRecorder(L),
  };

  // the flat is 2 m wider than it was first laid out: move / stretch everything west of the split line
  widenFlat(L, scene, focus);

  return {
    L,
    scene,
    lights,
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
    transform: (root: THREE.Object3D) => widenTree(root, new WeakSet()),
    noah,
    spares,
    animate,
    dispose() {
      L.dispose();
      scene.clear();
    },
  };
}

/** A D-size cell (placeholder model): radius and length in metres. */
const CELL_R = 0.017;
const CELL_LEN = 0.061;
/** The pack's card is this thick; the cells lie on it. */
const CARD_T = 0.002;

/**
 * A spare pack (code-built placeholder): two D cells in a clear blister on a pale card, so it reads on a dark
 * floor in the flashlight. The cells: dark body, a muted copper band, steel ends and the + nub. The group's
 * origin is one cell radius above the surface it lies on. Nothing here is a ray target (the proxy is).
 */
function makeSpareCell(L: LevelBuilder): THREE.Group {
  const g = new THREE.Group();
  const body = L.mat({ color: 0x2a302d, roughness: 0.45, metalness: 0.2 });
  const band = L.mat({ color: 0xa8743f, roughness: 0.35, metalness: 0.6 });
  const steel = L.mat({ color: 0xc9ccc6, roughness: 0.3, metalness: 0.9 });
  const card = L.mat({ color: 0xd8d3c2, roughness: 0.85 });
  const stripe = L.mat({ color: 0x9a3b2e, roughness: 0.8 });
  const blister = L.mat({ color: 0xffffff, roughness: 0.15, transparent: true, opacity: 0.18 });
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.Mesh(L.track(geo), mat);
    m.castShadow = L.castShadows;
    m.userData.noRay = true;
    g.add(m);
    return m;
  };
  const cardW = CELL_LEN + 0.03;
  const cardD = CELL_R * 4 + 0.03;
  mesh(new THREE.BoxGeometry(cardW, CARD_T, cardD), card).position.y = -CELL_R + CARD_T / 2;
  mesh(new THREE.BoxGeometry(0.012, CARD_T * 1.1, cardD), stripe).position.set(-cardW / 2 + 0.008, -CELL_R + CARD_T / 2, 0);
  for (const z of [-CELL_R * 1.05, CELL_R * 1.05]) {
    const part = (r: number, len: number, mat: THREE.Material, at: number) => {
      const m = mesh(new THREE.CylinderGeometry(r, r, len, 20), mat);
      m.rotation.z = Math.PI / 2;
      m.position.set(at, CARD_T, z);
    };
    part(CELL_R, CELL_LEN * 0.62, body, -CELL_LEN * 0.12);
    part(CELL_R * 1.002, CELL_LEN * 0.3, band, CELL_LEN * 0.33);
    part(CELL_R * 0.96, 0.002, steel, -CELL_LEN / 2 + 0.001);
    part(CELL_R * 0.96, 0.002, steel, CELL_LEN / 2 - 0.001);
    part(0.0045, 0.003, steel, CELL_LEN / 2 + 0.0015);
  }
  const bl = mesh(new THREE.BoxGeometry(CELL_LEN + 0.012, CELL_R * 2 + 0.004, CELL_R * 4 + 0.01), blister);
  bl.position.y = CARD_T + 0.001;
  bl.castShadow = false;
  return g;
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
