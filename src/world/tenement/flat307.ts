import * as THREE from 'three';
import type { Quality } from '../../systems/settings';
import type { Collider, SurfaceZone } from '../../game/types';
import type { LevelBuilder } from '../../game/level';
import { loadAssets } from '../../game/assets';
import { mergeLevel, mergeScenery, onePass } from '../../game/mergeLevel';
import { Doorways, type Rooms } from '../../render/doorways';
import { CH01_ASSETS } from '../../chapters/ch01/assets';
import { preloadPhoto } from '../../chapters/ch01/props';
import { FLAT_ROOMS } from '../../chapters/ch01/rooms';
import { buildCh01, widenX, type Ch01Scene } from '../../chapters/ch01/scene';
import { loadFingerFont } from '../../render/fingerBlood';
import { LEVELS } from './plan';
import { behindWalls, type WallLight } from './flatLight';

const Y = LEVELS['3F'];
/** The front door's opening in the corridor's west wall, and its hinge (metres, as CHAPTER 01 has them). */
export const FRONT = { x: -1.1, z0: 2.5, z1: 3.5, hinge: { x: -1.07, z: 2.53 }, wide: 0.94 } as const;
/** How far the door turns: shut .. as CHAPTER 01 left it standing. */
export const DOOR_WIDE = Math.PI / 2 + 0.12;

/** The new chain: from its plate on the frame to its end. */
const CHAIN = 0.31;
const PLATE = new THREE.Vector3(-1.262, 1.455, 3.535);
/** On the leaf (its own space): the hole the chain's end goes in by, and where it ends up, slid across. */
const HOLE = new THREE.Vector3(-0.735, 1.455, -0.046);
const SLID = new THREE.Vector3(-0.8, 1.455, -0.046);
const LINKS = 17;
/** How far the door goes with the chain on: until it is drawn straight. */
export const CHAIN_LIMIT = (() => {
  let [a, b] = [0, 0.6];
  for (let i = 0; i < 24; i++) {
    const m = (a + b) / 2;
    const [s, c] = [Math.sin(Math.PI / 2 + m), Math.cos(Math.PI / 2 + m)];
    const x = FRONT.hinge.x + SLID.x * c + SLID.z * s;
    const z = FRONT.hinge.z - SLID.x * s + SLID.z * c;
    if (Math.hypot(x - PLATE.x, z - PLATE.z) < CHAIN) a = m;
    else b = m;
  }
  return a;
})();

/** Its lamps: where, colour, how strong once there is power, reach. The bedroom's is the daylight in the window first. */
const LAMPS = [
  { at: [-3.8, 2.5, 4.0], color: 0xffd8a6, on: 13, far: 9 },
  { at: [-9.02, 2.6, 5.25], color: 0xf1f0dc, on: 4.5, far: 6 },
  { at: [-9.1, 2.5, 2.3], color: 0xffe2bd, on: 2.6, far: 4.5 },
  { at: [-4.2, 2.5, -1.0], color: 0xffdcb0, on: 4, far: 7 },
  { at: [-7.9, 1.75, -2.55], color: 0xb9cad6, on: 0, far: 8 },
] as const;
const WINDOW = LAMPS.length - 1;
const DAY = 11;

/**
 * Flat 307 as it is at noon after the night (CHAPTER 02 ACT 06): CHAPTER 01's own rooms (scene.ts, `after`) standing on
 * the tenement's third floor. Built and merged by itself before the building goes up; zone.ts puts it in its place.
 */
export class Flat307 {
  readonly group = new THREE.Group();
  readonly colliders: Collider[] = [];
  readonly surfaces: SurfaceZone[];
  readonly anchors: Record<string, THREE.Object3D> = {};
  /** What its light and the corridor's have to pass. */
  readonly light: WallLight = { door: { value: 0 }, fill: { value: new THREE.Vector2(0.42, 1.15) } };
  private readonly rooms: THREE.Object3D;
  private readonly lamps: THREE.PointLight[] = [];
  private readonly doorways: Doorways[];
  private readonly chain: THREE.InstancedMesh;
  private readonly end: THREE.Mesh;
  private readonly plate: THREE.Mesh;
  private readonly bag: THREE.Object3D;
  private readonly clock: THREE.Mesh;
  private readonly tv: { mesh: THREE.Mesh; draw(t: number): void };
  private readonly doorway: Collider = { minX: -1.2, maxX: -1.0, minZ: FRONT.z0, maxZ: FRONT.z1, yMin: Y - 0.05, yMax: Y + 2.75 };
  private readonly leafAt: Collider = { minX: -1.12, maxX: -0.08, minZ: 2.4, maxZ: 2.57, yMin: Y - 0.05, yMax: Y + 2.75 };
  private world: Collider[] = this.colliders;
  private angle = 0;
  private power = false;
  private lit = 0;
  private time = 0;
  private tvAt = 0;

  private constructor(private W: Ch01Scene) {
    const { L } = W;
    this.rooms = L.root;
    const { leaf } = W.parts;
    // ---- what is new in it, before anything is merged
    const brass = L.mat({ color: 0xb08a48, roughness: 0.32, metalness: 0.75 });
    const link = L.track(new THREE.TorusGeometry(0.0085, 0.0021, 6, 12));
    link.scale(1.35, 1, 1);
    this.chain = new THREE.InstancedMesh(link, brass, LINKS);
    this.chain.name = 'ANIM_CHAIN_307';
    this.chain.frustumCulled = false;
    this.end = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.0062, 0.0062, 0.014, 14)), brass);
    this.end.name = 'ANIM_CHAIN_END';
    this.end.rotation.z = Math.PI / 2;
    this.plate = L.box([-1.258, 1.425, 3.518], [-1.246, 1.485, 3.552], brass, { shadow: false });
    this.plate.name = 'ANIM_CHAIN_PLATE';
    for (const o of [this.chain, this.end, this.plate]) {
      o.userData.noRay = true;
      L.root.add(o);
    }
    this.bag = this.makeBag(L, leaf);
    this.clock = this.makeClock(L);
    this.boxCake(L);
    this.tv = this.makeTv(L);
    const by = (id: string, o: THREE.Object3D) => void (this.anchors[`flat:${id}`] = o);
    const onLeaf = (at: [number, number, number], size: [number, number, number]) => {
      const p = L.proxy(at, size);
      leaf.add(p);
      return p;
    };
    by('door', onLeaf([-0.47, 1.05, 0], [0.92, 2.05, 0.06]));
    by('rail', onLeaf([-0.79, 1.455, -0.05], [0.26, 0.24, 0.07]));
    // with the door open the rail is out in the corridor: the frame, where the new chain goes, answers too
    const frame = L.proxy([-1.25, 1.4, 3.62], [0.14, 0.6, 0.3]);
    by('frame', frame);
    by('bag', onLeaf([-0.85, 0.86, 0.085], [0.2, 0.34, 0.12]));
    by('breaker', W.anchors.breaker);
    by('fridge', W.anchors.fridge);
    by('window', W.anchors.window);
    this.settle();

    this.group.name = 'flat_307';
    this.group.position.y = Y;
    this.group.add(L.root);
    for (const l of LAMPS) {
      const p = new THREE.PointLight(l.color, 0, l.far, 1.6);
      p.position.set(l.at[0], l.at[1], l.at[2]);
      this.group.add(p);
      this.lamps.push(p);
    }
    W.mirror.level = L.root;
    W.mirror.lift = Y;
    W.outside.setMinutes(12 * 60 + 20);
    const seen = new Set<THREE.Material>();
    L.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !m.userData.placed) for (const x of [m.material].flat()) if ((x as THREE.MeshStandardMaterial).isMeshStandardMaterial) seen.add(x);
    });
    for (const m of seen) behindWalls(m, this.light);
    for (const c of L.colliders) this.colliders.push({ ...c, yMin: Y - 0.05, yMax: Y + 2.75 });
    this.surfaces = L.surfaces.map((s) => ({ ...s, minX: widenX(s.minX), maxX: widenX(s.maxX) }));
    this.turn(0);
    this.hang('none');

    const outside = L.root.getObjectByName('outside')!;
    const rooms: Rooms = {
      of: FLAT_ROOMS.of,
      eye: FLAT_ROOMS.eye,
      ways: (from, to) => ((from === 'hall') !== (to === 'hall') && this.angle < 0.004 ? [] : FLAT_ROOMS.ways(from, to)),
    };
    this.doorways = [
      new Doorways(L.root, rooms, new Set<THREE.Object3D>([W.mirror.mesh, outside, leaf, this.chain])),
      new Doorways(outside, { ...rooms, of: () => ['street'] }, new Set()),
    ];
  }

  /** `photo`: Nathan's photograph of the three is in evidence, not on its shelf. */
  static async make(quality: Quality, photo: boolean): Promise<Flat307> {
    await Promise.all([preloadPhoto(), loadFingerFont('그날 일은 그냥 묻어 둬 LEAVE THAT DAY BURIED')]);
    const W = buildCh01(quality, true);
    await loadAssets(CH01_ASSETS.filter((a) => a.id !== 'victim'), W);
    if (photo) W.L.root.traverse((o) => void (o.userData.propId === 'photo' && (o.visible = false)));
    return new Flat307(W);
  }

  /** As CHAPTER 01 does it (chapter01.ts, start): what nothing moves becomes a few meshes. */
  private settle(): void {
    const { L, fridge, parts, mirror } = this.W;
    const track = (g: THREE.BufferGeometry | THREE.Material) => void L.track(g);
    const own = (o: THREE.Object3D, keep: THREE.Object3D[] = [], byName = false) => void mergeLevel(o, keep, track, true, true, byName);
    L.root.updateMatrixWorld(true);
    L.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.receiveShadow = true;
      delete o.userData.rocker; // nobody flips the switches here
    });
    const doors = L.root.getObjectByName('asset:furn-doors');
    if (doors) own(doors);
    const file = L.root.getObjectByName('asset:fridge');
    const apart = [...fridge.doors(), ...fridge.items.map((i) => i.mesh)];
    if (file) {
      own(file, apart);
      for (const o of apart) own(o);
    }
    for (const id of ['furn-extra', 'furn-living', 'shoes']) {
      const f = L.root.getObjectByName('asset:' + id);
      if (f) mergeScenery(f, track);
    }
    L.root.traverseVisible((o) => {
      if (o.userData.propId) for (const c of [...o.children]) if (c.visible && /^PROP_/.test(c.name)) own(c, [], true);
    });
    own(parts.leaf, [this.bag]);
    mergeLevel(L.root, [...Object.values(this.W.anchors), parts.leaf, parts.main, parts.trip, mirror.mesh, this.clock, this.tv.mesh, this.plate, this.end, ...fridge.items.map((i) => i.mesh)], track, true, true);
    onePass(L.root);
  }

  /** The paper bag Ellis had a patrolman hang on the door's lever. */
  private makeBag(L: LevelBuilder, leaf: THREE.Object3D): THREE.Object3D {
    const g = new THREE.Group();
    g.name = 'PROP_CHAIN_BAG';
    const kraft = L.mat({ color: 0x8b6b47, roughness: 0.95 });
    const w = 0.075;
    // a flat bag, a little fuller at the foot, its top folded over
    const geo = L.track(new THREE.BoxGeometry(w * 2, 0.2, 0.034, 6, 8, 2));
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const v = (p.getY(i) + 0.1) / 0.2;
      p.setZ(i, p.getZ(i) * (1.15 - 0.95 * v) + Math.sin(p.getX(i) * 60 + v * 7) * 0.0016);
      p.setX(i, p.getX(i) * (1 - 0.05 * v) + Math.sin(v * 11) * 0.0012);
    }
    geo.computeVertexNormals();
    const body = new THREE.Mesh(geo, kraft);
    body.castShadow = body.receiveShadow = true;
    g.add(body);
    L.box([-w * 0.96, 0.066, 0.004], [w * 0.96, 0.1, 0.0085], L.mat({ color: 0x7c5e3d, roughness: 0.95 }), { parent: g, shadow: false });
    const cord = L.mat({ color: 0xcfc5ae, roughness: 0.9 });
    const loop = new THREE.CatmullRomCurve3([[-0.03, 0.09, 0], [-0.022, 0.15, -0.004], [0, 0.176, -0.012], [0.022, 0.15, -0.004], [0.03, 0.09, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    g.add(new THREE.Mesh(L.track(new THREE.TubeGeometry(loop, 24, 0.0018, 6)), cord));
    g.position.set(-0.85, 0.852, 0.064);
    leaf.add(g);
    return g;
  }

  /** The bakery's white box round the cake, as every line on it has it (data.ts, motherCall.ts): the model is a bare cake. */
  private boxCake(L: LevelBuilder): void {
    const cake = this.W.fridge.items.find((i) => i.id === 'cake')?.mesh;
    if (cake) cake.visible = false;
    const x = widenX(-7.78);
    const z = 6.52;
    const card = L.mat({ color: 0xe9e4da, roughness: 0.75 });
    const o = { shadow: false };
    L.box([x - 0.118, 1.453, z - 0.118], [x + 0.118, 1.575, z + 0.118], card, o);
    L.box([x - 0.121, 1.575, z - 0.121], [x + 0.121, 1.604, z + 0.121], card, o); // the lid, down over it
    const ribbon = L.mat({ color: 0x9a3a46, roughness: 0.5 });
    L.box([x - 0.1225, 1.453, z - 0.007], [x + 0.1225, 1.6055, z + 0.007], ribbon, o);
    L.box([x - 0.007, 1.453, z - 0.1225], [x + 0.007, 1.6055, z + 0.1225], ribbon, o);
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 80;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#f4f1e8';
    c.fillRect(0, 0, 128, 80);
    c.fillStyle = '#3a3a3c';
    c.textAlign = 'center';
    c.font = '700 20px Arial, sans-serif';
    c.fillText('PICK-UP', 64, 30);
    c.font = '700 34px Arial, sans-serif';
    c.fillText('2/13', 64, 66);
    const map = L.track(new THREE.CanvasTexture(cv));
    map.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.064, 0.04)), L.mat({ map, roughness: 0.9 }));
    label.rotation.y = Math.PI / 2;
    label.position.set(x + 0.1192, 1.52, z + 0.06);
    L.root.add(label);
  }

  /** The microwave's clock: it has lost the time, and blinks. */
  private makeClock(L: LevelBuilder): THREE.Mesh {
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 40;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#020403';
    c.fillRect(0, 0, 128, 40);
    c.fillStyle = '#7df2c8';
    c.font = '700 32px "Courier New", monospace';
    c.textAlign = 'center';
    c.fillText('12:00', 64, 31);
    const map = L.track(new THREE.CanvasTexture(cv));
    map.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.086, 0.024)), L.track(new THREE.MeshBasicMaterial({ map })));
    m.name = 'ANIM_CLOCK';
    m.userData.noRay = true;
    m.rotation.y = Math.PI / 2;
    m.position.set(widenX(-7.595), 1.0725, 4.825);
    m.visible = false;
    L.root.add(m);
    return m;
  }

  /** The television as he had left it, without its sound: a local channel's weather, going round. */
  private makeTv(L: LevelBuilder): Flat307['tv'] {
    const [w, h] = [768, 398];
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const c = cv.getContext('2d')!;
    const map = L.track(new THREE.CanvasTexture(cv));
    map.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(L.track(new THREE.PlaneGeometry(1.14, 0.59)), L.track(new THREE.MeshBasicMaterial({ map, color: 0xd8dde2 })));
    mesh.name = 'ANIM_TV';
    mesh.userData.noRay = true;
    mesh.rotation.y = -Math.PI / 2;
    mesh.position.set(-1.3375, 0.88, 5.8);
    mesh.visible = false;
    L.root.add(mesh);
    const bed = document.createElement('canvas');
    bed.width = w;
    bed.height = h;
    const b = bed.getContext('2d')!;
    const sky = b.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#16314a');
    sky.addColorStop(1, '#2f5673');
    b.fillStyle = sky;
    b.fillRect(0, 0, w, h);
    // the county: land, the lake to the west, roads
    b.fillStyle = '#4b6a58';
    b.beginPath();
    b.moveTo(250, 0);
    for (const [x, y] of [[232, 60], [262, 118], [226, 176], [250, 236], [214, 300], [240, 352], [768, 352], [768, 0]]) b.lineTo(x, y);
    b.fill();
    b.strokeStyle = 'rgba(220,226,214,.35)';
    b.lineWidth = 3;
    for (const r of [[[262, 118], [420, 150], [768, 96]], [[420, 150], [470, 260], [440, 352]], [[470, 260], [768, 290]]]) {
      b.beginPath();
      r.forEach(([x, y], i) => (i ? b.lineTo(x, y) : b.moveTo(x, y)));
      b.stroke();
    }
    b.textAlign = 'left';
    for (const [x, y, name, deg] of [[420, 150, 'GRAVEHILL', '29°'], [628, 112, 'NORTHGATE', '27°'], [470, 262, 'RIVERSIDE', '30°'], [650, 288, 'HALLORAN', '28°']] as const) {
      b.fillStyle = '#f2f4ef';
      b.beginPath();
      b.arc(x, y, 5, 0, 7);
      b.fill();
      b.font = '600 18px Arial, sans-serif';
      b.fillText(name, x - 44, y + 26);
      b.font = '700 34px Arial, sans-serif';
      b.fillText(deg, x - 24, y - 14);
    }
    b.fillStyle = 'rgba(9,20,32,.85)';
    b.fillRect(24, 26, 176, 74);
    b.fillStyle = '#f2f4ef';
    b.font = '700 26px Arial, sans-serif';
    b.fillText('LOCAL', 40, 58);
    b.fillText('FORECAST', 40, 86);
    const flakes = Array.from({ length: 70 }, (_, i) => ({ x: 260 + ((i * 197) % 508), y: (i * 83) % 350, v: 26 + ((i * 37) % 22) }));
    const band = 'WINTER WEATHER ADVISORY UNTIL 6 PM     SNOW, 2 TO 4 INCHES     ROADS SLICK AFTER DARK     ';
    let wide = 0;
    return {
      mesh,
      draw(t) {
        c.drawImage(bed, 0, 0);
        c.fillStyle = 'rgba(214,226,236,.2)';
        for (let i = 0; i < 3; i++) {
          c.beginPath();
          c.ellipse(((t * 9 + i * 290) % 1000) - 60, 90 + i * 96, 170, 44, -0.15, 0, 7);
          c.fill();
        }
        c.fillStyle = '#eef3f6';
        for (const f of flakes) c.fillRect(f.x + Math.sin(t + f.x) * 6, (f.y + t * f.v) % 350, 3, 3);
        c.fillStyle = '#0b1826';
        c.fillRect(0, 352, w, 46);
        c.fillStyle = '#e8c65a';
        c.font = '600 24px Arial, sans-serif';
        c.textAlign = 'left';
        wide ||= c.measureText(band).width;
        const x = -((t * 62) % wide);
        for (let k = 0; x + k * wide < w; k++) c.fillText(band, x + k * wide, 383);
        map.needsUpdate = true;
      },
    };
  }

  // ---------------------------------------------------------------- the door

  /** Turned this far from shut (0 .. DOOR_WIDE), in radians. */
  get open(): number {
    return this.angle;
  }

  turn(a: number): void {
    this.angle = a;
    const { leaf } = this.W.parts;
    leaf.rotation.y = Math.PI / 2 + a;
    leaf.updateMatrix();
    this.light.door.value = THREE.MathUtils.smoothstep(a, 0, 1.2);
    // on its way it stops nobody: he stands still while it moves
    for (const [c, on] of [[this.doorway, a < 0.5], [this.leafAt, a > 1.2]] as const) {
      const i = this.world.indexOf(c);
      if (on && i < 0) this.world.push(c);
      else if (!on && i >= 0) this.world.splice(i, 1);
    }
    this.lay();
  }

  /** The zone's own list, once it is in the building. */
  joined(world: Collider[]): void {
    world.push(...this.colliders);
    this.world = world;
  }

  set bagged(on: boolean) {
    this.bag.visible = on;
  }

  // ---------------------------------------------------------------- the new chain

  private how: 'none' | 'loose' | 'lift' | 'on' | 'reach' = 'none';
  /** lift, reach: on its way there. on: 0 at the hole .. 1 slid across. */
  private k = 0;

  /**
   * none: not there. loose: on the frame, hanging. lift: its end brought to the hole. on: slid across. reach: held out
   * toward the hole, as far as it goes. The last three by `k`, 0..1.
   */
  hang(how: Flat307['how'], k = 1): void {
    this.how = how;
    this.k = k;
    this.lay();
  }

  /** Where the leaf's place `p` is in the flat's own space. */
  private onLeaf(p: THREE.Vector3): THREE.Vector3 {
    return p.clone().applyMatrix4(this.W.parts.leaf.matrix);
  }

  /** From where he looks at it: the rail, from inside or from outside, in the world. */
  rail(): THREE.Vector3 {
    return this.onLeaf(SLID).add(new THREE.Vector3(0, Y, 0));
  }

  private lay(): void {
    const on = this.how !== 'none';
    this.chain.visible = this.end.visible = this.plate.visible = on;
    if (!on) return;
    const from = PLATE;
    let to = from.clone().add(new THREE.Vector3(-0.004, -CHAIN, 0.004));
    if (this.how === 'on') to = this.onLeaf(HOLE.clone().lerp(SLID, this.k));
    else if (this.how !== 'loose') {
      const d = this.onLeaf(HOLE).sub(from);
      if (this.how === 'reach') d.setLength(Math.min(d.length() - 0.012, CHAIN));
      // round, not straight across: the hand carries it
      const way = to.lerp(d.add(from), this.k).sub(from);
      to = way.setLength(Math.min(CHAIN, Math.max(way.length(), 0.2))).add(from);
    }
    const d = to.distanceTo(from);
    const sag = this.how === 'loose' ? 0 : Math.sqrt(Math.max(0, (3 / 8) * d * (CHAIN - d)));
    const along = to.clone().sub(from).normalize();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const roll = new THREE.Quaternion();
    const at = new THREE.Vector3();
    const x = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i < LINKS; i++) {
      const k = (i + 0.5) / LINKS;
      at.lerpVectors(from, to, k);
      at.y -= sag * 4 * k * (1 - k);
      const dir = along.clone().multiplyScalar(d);
      dir.y -= sag * 4 * (1 - 2 * k);
      q.setFromUnitVectors(x, dir.normalize()).multiply(roll.setFromAxisAngle(x, i % 2 ? Math.PI / 2 : 0));
      this.chain.setMatrixAt(i, m.compose(at, q, new THREE.Vector3(1, 1, 1)));
    }
    this.chain.instanceMatrix.needsUpdate = true;
    this.end.position.copy(to);
  }

  // ---------------------------------------------------------------- the power

  /** The main's handle, 0 down .. 1 up. */
  handle(k: number): void {
    const { main, trip } = this.W.parts;
    main.position.y = 0.09 + 0.05 * k;
    trip.visible = k < 0.5;
  }

  powerOn(now = false): void {
    this.power = true;
    if (now) this.lit = 1;
    this.handle(1);
    this.W.fridge.setPower(true);
  }

  tvOn(): void {
    this.tv.draw(this.time);
    this.tv.mesh.visible = true;
  }

  /** Opens or shuts the refrigerator; true when it is now open. */
  fridge(): boolean {
    return this.W.fridge.toggle();
  }

  fridgeDoors(): THREE.Object3D[] {
    return this.W.fridge.doors();
  }

  /** Aaron in the bathroom's mirror. */
  mirrorOf(body: { root: THREE.Object3D; mirrored(): (() => void) | null } | null, torch: THREE.SpotLight): void {
    this.W.mirror.body = body?.root ?? null;
    this.W.mirror.pose = () => body?.mirrored() ?? null;
    this.W.mirror.torch = torch;
  }

  update(dt: number, eye: THREE.Vector3): void {
    this.time += dt;
    // on its own storey only, and from the corridor or inside; the lamps stay in the count whatever is drawn
    const here = eye.y > Y - 0.5 && eye.y < Y + 2.8;
    this.rooms.visible = here && eye.x > -10.4 && (eye.x > -1.25 || eye.z < 7.1);
    this.lit += ((this.power ? 1 : 0) - this.lit) * Math.min(1, dt * 14);
    const k = this.lit;
    this.lamps.forEach((l, i) => (l.intensity = !here ? 0 : i === WINDOW ? DAY : LAMPS[i].on * k));
    // the day that finds its way in: the living room's share, the bedroom's
    this.light.fill.value.set(0.55 + 0.15 * k, 1.15);
    for (const m of this.W.parts.glass) {
      m.emissive.setHex(0xffe3b8);
      m.emissiveIntensity = 1.5 * k;
    }
    if (!this.rooms.visible) return;
    this.clock.visible = this.power && this.time % 1 < 0.55;
    this.W.fridge.update(dt);
    if (this.angle > 0.004 || eye.x < -1.1) this.W.outside.update(dt);
    if (this.tv.mesh.visible && this.time - this.tvAt > 0.1) {
      this.tvAt = this.time;
      this.tv.draw(this.time);
    }
    for (const d of this.doorways) d.update(eye);
  }

  dispose(): void {
    this.W.dispose();
  }
}
