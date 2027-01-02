import * as THREE from 'three';
import { loadModel } from './assets';
import type { Player } from './player';
import { CoatTails } from './coatTails';
import { oneSkeleton } from './oneSkeleton';
import { takesWeather } from './weathering';
import { placeHand, TorchArm } from './torchArm';

const FILE = 'aaron_player.glb';
const TORCH = 'flashlight.glb';
const PHONE = 'phone.glb';
/** With the phone up his face goes down to it by this much, radians. */
const READ = 0.3;
/**
 * Not drawn for the player's own eyes: the head (it would sit on the lens), the shirt, tie and jacket, and the coat's
 * body above COAT_CUT. Mirrors and the torch's shadow still have all of him; the sleeves belong to the coat and stay.
 */
const NOT_FOR_EYE = /^(Head|Jacket|Shirt)/;
const NOT_AHEAD = /^(Head|Jacket|Shirt|Trousers|Shoes)/;
const COAT_CUT = 1.06;
/** Ground speed each moving clip was made for, m/s, on Aaron's legs. */
const NATURAL = { walk: 1.64, jog: 2.37, crouch: 1.88 };
/** The eyes are this far in front of the head bone. */
const EYE_FORWARD = 0.09;
/** The body stands this much behind the lens, so the feet come into view when looking down. */
const BACK = 0.2;
/** … and this much more when he looks down while walking or with the hips turned aside: they swing forward, and a hip stands farther out than the belly. */
const BACK_LOW = 0.06;
/** Looking ahead with the torch up, or in a run, it stands this much behind: the hands reach into view. */
const BACK_AHEAD = -0.1;
const BACK_TORCH = 0.02;
/** The wrist with the torch, from the eye, to the right, up, ahead, m (the view's turn, not its tilt): looking level, 45 degrees down, at his feet. */
const HOLD = [
  { pitch: 0, at: new THREE.Vector3(0.181, -0.289, -0.306) },
  { pitch: -0.785, at: new THREE.Vector3(0.2, -0.52, -0.115) },
  { pitch: -1.22, at: new THREE.Vector3(0.2, -0.586, 0.14) },
] as const;
/** With a wall in front the hand comes in by this much. */
const HOLD_NEAR = new THREE.Vector3(0.02, -0.06, 0.14);
/** The wrists in a run, from the eye (outward, up, ahead, m): at the front of the swing and at the back. Held wide, and right out of view at the back: close in, both stayed in the picture (2026-12-24, user). */
const SWING = { front: new THREE.Vector3(0.33, -0.21, 0.4), back: new THREE.Vector3(0.43, -0.56, -0.06) };
/** Half way the hand passes this much lower and farther out (an arc, not a line), and it drops this much as a foot lands, m. */
const SWING_ARC = { low: 0.05, out: 0.03, drop: 0.03 };
/** In a run the hand with the torch goes this much to the side and down with the steps, m. */
const TORCH_RUN = { side: 0.014, drop: 0.028 };
/** How far apart the feet are, m, when the arms are at the ends of the swing. */
const STRIDE = 0.9;
/** Looking down at his own steps, the leg in the air is raised this much more, radians: the body stands behind the lens, and the bent knee stayed out of view. A little only: 0.5 looked like marching (2026-12-24, user). */
const KNEE_UP = { thigh: 0.22, knee: 0.08 };
/** Hands held out need this much room in front of the eye, m; nearer a wall they come back in. */
const ROOM = { full: 0.8, none: 0.5 };
/** How far the view may turn before the feet turn with it. */
const TWIST = 0.6;
/** Share of the crouch walk mixed into the still crouch: the full clip strides too far for the game's crouch speed. */
const CROUCH_STEP = 0.6;
/** How far into the standing-to-crouched clip the game's crouch goes: there the head is as high as the eye. */
const CROUCH_DEPTH = 0.6;
/** Neck and head lifted this much each (radians) in the crouch: the clips look at the floor. */
const CROUCH_LOOK = 0.33;
/** The backs and outer sides of the thighs, always under the coat, are drawn in this much, m: standing and crouched. They came through it. */
const TUCK = { stand: 0.045, crouch: 0.055 };
/** Crouched, the left hand rests on the thigh: this far along it, and this far off its middle line (the coat lies between), m. */
const HAND_ON_THIGH = { along: 0.62, off: 0.165 };

/** The clips let the shoulders hang (15 degrees down on the left, 24 on the right): they are held at this slope, with this share of the clip's own movement. */
const SHOULDER = { slope: -0.05, clip: -0.27, follow: 0.1 };

/** How much of the lean to one side is taken out of his trunk, neck and head: standing, and on the move, where some of the sway stays. */
const UPRIGHT = { still: 1, moving: 0.6 };

/**
 * How he carries himself on his feet (2027-01-02, user: head bowed and arms like sticks in the mirror; naturally upright).
 * Radians: the neck leans this far ahead (the clips: 20 degrees), the face goes with the view by `gaze` of its tilt from
 * `chin` down (the clips: 13 degrees down looking level), and a hanging arm keeps this much bend (1.5), a little out.
 */
const POISE = { neck: 0.14, chin: 0.03, gaze: 0.85, elbow: 0.4, back: 0.4, out: 0.05 };

type ClipId = 'idle' | 'walk' | 'jog' | 'crouch' | 'down';
const CLIPS: ClipId[] = ['idle', 'walk', 'jog', 'crouch', 'down'];

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Aaron's own body under the camera: looking down shows the coat, the trousers and the shoes, moving with the
 * player's steps. The camera never follows the body; the body is hung under the camera, so the eye height, the
 * speed and the controls stay as they were.
 */
export class PlayerBody {
  readonly root = new THREE.Group();
  private mixer: THREE.AnimationMixer;
  private act = {} as Record<ClipId, THREE.AnimationAction>;
  private weight: Record<ClipId, number> = { idle: 1, walk: 0, jog: 0, crouch: 0, down: 0 };
  /** Where each clip carries the head, from the point between the feet (its mean over the clip). */
  private headZ = {} as Record<ClipId, number>;
  private landing = 0;
  /** The torch gives light: switched on, and up in the hand first (2026-12-24, user: raise it, then light it). In a run too it stays in the hand and shines ahead. */
  beam = false;
  /** The switch clicks: the torch is up and lights now. */
  onBeam: (() => void) | null = null;
  private neck: THREE.Object3D;
  private head: THREE.Object3D;
  private toes: THREE.Object3D[];
  /** Bones turned further after the clips, and what the clips gave them: the mixer skips a bone whose clip stands still. */
  private posed: { bone: THREE.Object3D; clip: THREE.Quaternion }[];
  private toeRest: number;
  private torch: TorchArm;
  private spine: THREE.Object3D[];
  private tails: CoatTails;
  private legs: Record<'thigh' | 'knee' | 'foot', THREE.Object3D>[];
  private left: Record<'arm' | 'fore' | 'hand' | 'thigh' | 'knee', THREE.Object3D>;
  private right: Record<'arm' | 'fore' | 'hand', THREE.Object3D>;
  private hips: THREE.Object3D[];
  /** How far the crouch clips turn him to his right, radians: going down (from standing to all the way), and walking. */
  private sideOn = { down: [0, 0], crouch: 0 };
  private shoulders: { shoulder: THREE.Object3D; arm: THREE.Object3D }[];
  private readonly tuck = { value: 0 };
  /** Mesh units in a metre. */
  private tuckMax = 0;
  /** Room ahead for the hands: 0 a wall .. 1 free. */
  private free = 1;
  /** The torch is with him and on. */
  private lit = false;
  /** Share of the running arms, 0 .. 1. */
  private run = 0;
  /** Looking ahead: nothing of him is in view but a hand held out. */
  private ahead = false;
  /** What the eye never meets looking ahead (head, jacket, legs, shoes): taken out by layer then, but not for a mirror. */
  private readonly unseen: THREE.Object3D[] = [];
  /** All of it has been through the warm-up. */
  private made = false;
  /** His parts that throw a shadow in the torch's beam. */
  private readonly casts: THREE.Mesh[] = [];
  private started = false;
  private yaw: number;
  private speed = 0;
  private lift = 0;
  private last = new THREE.Vector2();
  private readonly v = new THREE.Vector3();

  static async create(player: Player, scene: THREE.Scene, light: THREE.SpotLight): Promise<PlayerBody | null> {
    try {
      const [gltf, torch, phone] = await Promise.all([loadModel(FILE), loadModel(TORCH), loadModel(PHONE)]);
      return new PlayerBody(player, scene, gltf.scene, gltf.animations, torch.scene, phone.scene, light);
    } catch (e) {
      // the game plays the same without it
      console.error('[body] the player body failed to load', e);
      return null;
    }
  }

  private constructor(
    private player: Player,
    scene: THREE.Scene,
    model: THREE.Object3D,
    clips: THREE.AnimationClip[],
    torch: THREE.Object3D,
    phone: THREE.Object3D,
    private light: THREE.SpotLight,
  ) {
    this.root.name = 'player-body';
    oneSkeleton(model);
    this.root.add(model);
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.frustumCulled = false; // the bounds are those of the bind pose
      m.receiveShadow = true;
      this.torchShadow(m);
      for (let n: THREE.Object3D | null = m; n && n !== model; n = n.parent) if (NOT_FOR_EYE.test(n.name)) this.hideFromEye(m, Infinity);
    });
    const bone = (n: string): THREE.Object3D => {
      const b = model.getObjectByName(`mixamorig${n}`);
      if (!b) throw new Error(`no bone ${n}`);
      return b;
    };
    this.neck = bone('Neck');
    this.head = bone('Head');
    this.hips = [bone('LeftUpLeg'), bone('RightUpLeg')];
    this.toes = [bone('LeftToeBase'), bone('RightToeBase')];
    this.root.updateMatrixWorld(true);
    this.toeRest = this.lowestToe();
    const coat = model.getObjectByName('Coat') as THREE.SkinnedMesh | undefined;
    if (coat?.isSkinnedMesh) this.hideFromEye(coat, this.chestFirst(coat));
    const trousers = model.getObjectByName('Trousers') as THREE.SkinnedMesh | undefined;
    if (trousers?.isSkinnedMesh) this.tuckThighs(trousers);
    for (const [name, hair] of [['Coat'], ['Trousers'], ['Shoes'], ['Head', true]] as [string, boolean?][]) {
      const o = model.getObjectByName(name);
      const m = ((o as THREE.Mesh)?.isMesh ? o : o?.children.find((c) => (c as THREE.Mesh).isMesh)) as THREE.Mesh | undefined;
      if (m) takesWeather(m.material as THREE.MeshStandardMaterial, 1 / m.getWorldScale(this.v).x, hair);
    }
    this.mixer = new THREE.AnimationMixer(model);
    for (const id of CLIPS) {
      const clip = THREE.AnimationClip.findByName(clips, id);
      if (!clip) throw new Error(`no clip ${id}`);
      const a = this.mixer.clipAction(clip);
      a.play();
      a.setEffectiveWeight(0);
      this.act[id] = a;
    }
    for (const id of CLIPS) this.headZ[id] = this.meanHeadZ(id);
    const at = Array.from({ length: 9 }, (_, i) => i / 8);
    this.sideOn.down = at.map((k) => this.hipTurn('down', k * CROUCH_DEPTH));
    this.sideOn.crouch = at.slice(0, 8).reduce((n, k) => n + this.hipTurn('crouch', k), 0) / 8;
    this.landing = this.rightLands();
    this.torch = new TorchArm(bone, torch, phone);
    this.tails = new CoatTails(model, bone);
    this.left = { arm: bone('LeftArm'), fore: bone('LeftForeArm'), hand: bone('LeftHand'), thigh: bone('LeftUpLeg'), knee: bone('LeftLeg') };
    this.right = { arm: bone('RightArm'), fore: bone('RightForeArm'), hand: bone('RightHand') };
    this.shoulders = ['Left', 'Right'].map((s) => ({ shoulder: bone(`${s}Shoulder`), arm: bone(`${s}Arm`) }));
    this.spine = ['Spine', 'Spine1', 'Spine2'].map(bone);
    this.legs = ['Left', 'Right'].map((s) => ({ thigh: bone(`${s}UpLeg`), knee: bone(`${s}Leg`), foot: bone(`${s}Foot`) }));
    const turned = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['Left', 'Right'].flatMap((s) => ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg'].map((b) => s + b))];
    this.posed = turned.map((n) => ({ bone: bone(n), clip: bone(n).quaternion.clone() }));
    this.yaw = player.yaw;
    this.last.copy(player.pos);
    scene.add(this.root);
    this.update(0);
    model.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      for (let n: THREE.Object3D | null = o; n && n !== model; n = n.parent) if (NOT_AHEAD.test(n.name)) return void this.unseen.push(o);
    });
    this.root.visible = true; // drawn once by the warm-up
    this.made = true;
  }

  private showUnseen(on: boolean): void {
    for (const o of this.unseen) o.layers.mask = on ? 1 : 0;
  }

  /** Casts a shadow in the torch's beam only: the ceiling lights draw theirs once and would keep him in it. */
  private torchShadow(m: THREE.Mesh): void {
    m.castShadow = true;
    this.casts.push(m); // looking ahead he throws none in it, as before the arm was in view (update)
    m.onBeforeShadow = (_r, _o, _c, shadowCamera, g) => {
      if (shadowCamera !== this.light.shadow.camera || this.ahead) g.setDrawRange(0, 0);
    };
    m.onAfterShadow = (_r, _o, _c, _s, g) => {
      g.setDrawRange(0, Infinity);
      m.userData.cast = true; // its shader for shadows is made
    };
  }

  /** The player's own camera skips the first `count` indices of a mesh (Infinity: all of it). */
  private hideFromEye(m: THREE.Mesh, count: number): void {
    m.onBeforeRender = (_r, _s, camera, g) => {
      if (camera === this.player.camera) g.setDrawRange(count === Infinity ? 0 : count, count === Infinity ? 0 : Infinity);
    };
    m.onAfterRender = (_r, _s, _c, g) => g.setDrawRange(0, Infinity);
  }

  /** Sorts the coat's triangles: its body above COAT_CUT first, then the skirt and the sleeves. Returns how many indices come first. */
  private chestFirst(m: THREE.SkinnedMesh): number {
    const g = m.geometry;
    const index = g.index;
    if (!index) return 0;
    const arm = m.skeleton.bones.map((b) => /(Arm|Hand)/.test(b.name));
    const bones = g.attributes.skinIndex;
    const weights = g.attributes.skinWeight;
    const p = new THREE.Vector3();
    const chest: boolean[] = [];
    for (let i = 0; i < g.attributes.position.count; i++) {
      let sleeve = 0;
      for (let k = 0; k < 4; k++) if (arm[bones.getComponent(i, k)]) sleeve += weights.getComponent(i, k);
      chest.push(sleeve < 0.3 && this.root.worldToLocal(m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld)).y > COAT_CUT);
    }
    const first: number[] = [];
    const rest: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      (t.every((v) => chest[v]) ? first : rest).push(...t);
    }
    [...first, ...rest].forEach((v, i) => index.setX(i, v));
    index.needsUpdate = true;
    return first.length;
  }

  /** Marks the backs and outer sides of the thighs, and the tops where the coat laps over (in the rest pose), and lets the shader draw them in by `tuck`: toward the middle of the leg, not along the normals, which point inward inside the pockets. */
  private tuckThighs(m: THREE.SkinnedMesh): void {
    const n = m.geometry.attributes.position.count;
    const inward = new Float32Array(n * 3);
    const dir = new THREE.Vector3();
    const normal = m.geometry.attributes.normal;
    const p = new THREE.Vector3();
    const smooth = THREE.MathUtils.smoothstep;
    for (let i = 0; i < n; i++) {
      this.root.worldToLocal(m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld));
      const back = smooth(-normal.getZ(i), -0.35, 0.25);
      const wide = Math.abs(p.x);
      const out = Math.max(smooth(normal.getX(i) * Math.sign(p.x), 0.2, 0.7) * smooth(wide, 0.1, 0.14), smooth(wide, 0.125, 0.16));
      const lap = smooth(wide, 0.09, 0.115) * smooth(p.y, 0.7, 0.77); // the front edge of the coat lies here
      const mark = smooth(p.y, 0.5, 0.6) * Math.max(back * (1 - smooth(p.y, 1.0, 1.06)), Math.max(out, lap) * (1 - smooth(p.y, 1.07, 1.13)));
      // the middle of the thigh, and above the crotch the middle of the hips (the mesh has the model's own axes)
      const axis = Math.sign(p.x) * 0.09 * (1 - smooth(p.y, 0.85, 1));
      dir.set(axis - p.x, 0, -p.z).normalize().multiplyScalar(mark).toArray(inward, i * 3);
    }
    m.geometry.setAttribute('tuck', new THREE.BufferAttribute(inward, 3));
    this.tuckMax = 1 / m.getWorldScale(p).x; // the mesh is stored in its own units
    const mat = m.material as THREE.MeshStandardMaterial;
    mat.onBeforeCompile = (s) => {
      s.uniforms.uTuck = this.tuck;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 tuck;\nuniform float uTuck;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += tuck * uTuck;');
    };
    mat.customProgramCacheKey = () => 'trousers-tuck';
  }

  /** Metres free ahead of the eye at the height of the hand, up to ROOM.full. */
  private room(): number {
    const P = this.player;
    const y = P.floorY + 1.2 - 0.4 * P.crouch;
    for (let d = 0.3; d < ROOM.full; d += 0.05) {
      const x = P.pos.x - Math.sin(P.yaw) * d + Math.cos(P.yaw) * 0.12;
      const z = P.pos.y - Math.cos(P.yaw) * d - Math.sin(P.yaw) * 0.12;
      for (const c of P.colliders) {
        if (x < c.minX || x > c.maxX || z < c.minZ || z > c.maxZ) continue;
        if ((c.yMin !== undefined && y < c.yMin) || (c.yMax !== undefined && y > c.yMax)) continue;
        return d;
      }
    }
    return ROOM.full;
  }

  /**
   * Stands him up straight as seen from the front. The clips lean a little to the right, and a neck bent forward that is
   * then turned to the view hangs to the side: 18 degrees after a side step (2026-12-27, user: he leaned in the mirror).
   */
  private upright(share: number): void {
    const yaw = this.player.yaw;
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const up = new THREE.Vector3(0, 1, 0);
    const straighten = (b: THREE.Object3D, side: number, high: number): void => {
      const lean = this.v.copy(right).multiplyScalar(side).addScaledVector(up, high).normalize();
      const back = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(lean, up), share);
      const q = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(back);
      b.quaternion.copy(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
      b.updateMatrixWorld(true);
    };
    const chain = [this.spine[0], this.spine[2], this.neck, this.head];
    for (let i = 0; i < 3; i++) {
      const d = chain[i + 1].getWorldPosition(new THREE.Vector3()).sub(chain[i].getWorldPosition(new THREE.Vector3()));
      straighten(chain[i], d.dot(right), d.y);
    }
    // the head: level from ear to ear (the model's +X is his left)
    const ear = new THREE.Vector3(1, 0, 0).applyQuaternion(this.head.getWorldQuaternion(new THREE.Quaternion()));
    straighten(this.head, ear.y, -ear.dot(right));
  }

  /** Turns a bone about an axis of the world. */
  private turnBone(b: THREE.Object3D, axis: THREE.Vector3, angle: number): void {
    const q = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
    b.quaternion.copy(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
    b.updateMatrixWorld(true);
  }

  /** The neck up and the face where the view is, as far as `share`. */
  private holdHead(share: number): void {
    if (share < 0.01) return;
    const yaw = this.player.yaw;
    const ahead = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const left = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw)); // turning about it by + tips forward
    const d = this.head.getWorldPosition(new THREE.Vector3()).sub(this.neck.getWorldPosition(this.v));
    const down = Math.max(0, -this.player.pitch);
    this.turnBone(this.neck, left, (POISE.neck + down * 0.25 - Math.atan2(d.dot(ahead), d.y)) * share);
    const face = new THREE.Vector3(0, 0, 1).applyQuaternion(this.head.getWorldQuaternion(new THREE.Quaternion()));
    const want = POISE.chin - this.player.pitch * POISE.gaze + READ * this.torch.phoneUp;
    this.turnBone(this.head, left, (want - Math.atan2(-face.y, face.dot(ahead))) * share);
  }

  /** A hanging arm is never quite straight: the elbow gives a little, behind him, and the hand comes ahead of it. */
  private easeArm(b: Record<'arm' | 'fore' | 'hand', THREE.Object3D>, side: 1 | -1, share: number): void {
    const at = b.fore.getWorldPosition(new THREE.Vector3());
    const upper = at.clone().sub(b.arm.getWorldPosition(this.v));
    const bend = upper.angleTo(b.hand.getWorldPosition(new THREE.Vector3()).sub(at));
    const more = Math.max(0, POISE.elbow - bend) * share;
    if (more < 0.005) return;
    const left = new THREE.Vector3(1, 0, 0).applyQuaternion(this.root.quaternion);
    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion);
    this.turnBone(b.arm, front, -side * POISE.out * (more / POISE.elbow));
    this.turnBone(b.arm, left, more * POISE.back);
    this.turnBone(b.fore, left, -more);
  }

  /** Turns each collarbone up to SHOULDER.slope; the arm keeps its own direction. */
  private liftShoulders(): void {
    for (const { shoulder, arm } of this.shoulders) {
      const armQ = arm.getWorldQuaternion(new THREE.Quaternion());
      const d = arm.getWorldPosition(new THREE.Vector3()).sub(shoulder.getWorldPosition(this.v)).normalize();
      const flat = Math.hypot(d.x, d.z);
      const slope = SHOULDER.slope + (Math.asin(d.y) - SHOULDER.clip) * SHOULDER.follow;
      const want = new THREE.Vector3((d.x / flat) * Math.cos(slope), Math.sin(slope), (d.z / flat) * Math.cos(slope));
      const q = shoulder.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromUnitVectors(d, want));
      shoulder.quaternion.copy(shoulder.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
      shoulder.updateMatrixWorld(true);
      arm.quaternion.copy(q.invert().multiply(armQ));
      arm.updateMatrixWorld(true);
    }
  }

  /** Crouched, the left elbow bends and the hand lies on the thigh; the clips let the arm hang to the floor. */
  private restLeftHand(share: number): void {
    const { arm, fore, hand, thigh, knee } = this.left;
    const bones = [arm, fore, hand];
    const was = bones.map((b) => b.quaternion.clone());
    const hip = thigh.getWorldPosition(new THREE.Vector3());
    const along = knee.getWorldPosition(new THREE.Vector3()).sub(hip);
    const wrist = hip.addScaledVector(along, HAND_ON_THIGH.along);
    along.normalize();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.root.quaternion); // the model's +X: his left
    const off = along.clone().cross(right).normalize(); // up from the thigh
    wrist.addScaledVector(off, HAND_ON_THIGH.off);
    // fingers toward the knee, the palm on the cloth
    const palm = off.clone().negate();
    const turned = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along.clone().cross(palm), along, palm));
    const back = new THREE.Vector3(0, 0, -1).applyQuaternion(this.root.quaternion);
    placeHand(arm, fore, hand, wrist, turned, back.addScaledVector(right, 0.7).setY(-0.3));
    const k = THREE.MathUtils.smoothstep(share, 0, 1);
    bones.forEach((b, i) => b.quaternion.copy(was[i].slerp(b.quaternion, k)));
    arm.updateMatrixWorld(true);
  }

  /** How far the right foot is ahead of the left, -1 .. 1: what the arms swing against. */
  private stride(): number {
    const [l, r] = this.toes.map((t) => this.root.worldToLocal(t.getWorldPosition(new THREE.Vector3())).z);
    return THREE.MathUtils.clamp((r - l) / STRIDE, -1, 1);
  }

  /** Running, the elbows are bent and the hands come up into view in turn, each with the other side's foot. */
  private runArm(b: Record<'arm' | 'fore' | 'hand', THREE.Object3D>, side: 1 | -1, front: number, share: number): void {
    if (share <= 0.01) return;
    const P = this.player;
    const bones = [b.arm, b.fore, b.hand];
    const was = bones.map((o) => o.quaternion.clone());
    const out = new THREE.Vector3(Math.cos(P.yaw), 0, -Math.sin(P.yaw)).multiplyScalar(side);
    const ahead = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
    const t = SWING.back.clone().lerp(SWING.front, front);
    const arc = Math.sin(front * Math.PI);
    t.x += SWING_ARC.out * arc;
    t.y -= SWING_ARC.low * arc + SWING_ARC.drop * (1 - Math.abs(Math.sin(this.steps() * Math.PI)));
    const wrist = P.camera.position.clone().addScaledVector(out, t.x).addScaledVector(ahead, t.z);
    wrist.y += t.y;
    // the fingers point ahead and up, more so at the front; the palm faces in
    const rise = THREE.MathUtils.lerp(0.1, 0.75, front);
    const along = ahead.clone().multiplyScalar(Math.cos(rise)).setY(Math.sin(rise));
    const palm = out.clone().negate();
    const handQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along.clone().cross(palm), along, palm));
    placeHand(b.arm, b.fore, b.hand, wrist, handQ, out.multiplyScalar(0.95).addScaledVector(ahead, -0.6).setY(-1).normalize());
    bones.forEach((o, i) => o.quaternion.copy(was[i].slerp(o.quaternion, share)));
    b.arm.updateMatrixWorld(true);
  }

  /** Lifts the leg that is in the air (its knee is the bent one) farther ahead; the leg he stands on keeps its pose. */
  private raiseKnees(share: number): void {
    if (share < 0.01) return;
    const left = new THREE.Vector3(1, 0, 0).applyQuaternion(this.root.quaternion);
    const turn = (b: THREE.Object3D, angle: number): void => {
      const q = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromAxisAngle(left, angle));
      b.quaternion.copy(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
      b.updateMatrixWorld(true);
    };
    for (const { thigh, knee, foot } of this.legs) {
      const at = knee.getWorldPosition(new THREE.Vector3());
      const shin = foot.getWorldPosition(new THREE.Vector3()).sub(at);
      const bent = at.sub(thigh.getWorldPosition(this.v)).angleTo(shin);
      const up = THREE.MathUtils.smoothstep(bent, 0.25, 1.1) * share;
      turn(thigh, -KNEE_UP.thigh * up);
      turn(knee, KNEE_UP.knee * up);
    }
  }

  /** Steps of the run so far, 0 .. 2: whole as a foot lands (0 the right one). */
  private steps(): number {
    const half = this.act.jog.getClip().duration / 2;
    return (this.act.jog.time / half - this.landing + 4) % 2;
  }

  /** When the right foot lands in the jog, in steps: first down on the floor after it was farthest ahead of the left one. */
  private rightLands(): number {
    const a = this.act.jog;
    const len = a.getClip().duration;
    a.setEffectiveWeight(1);
    const N = 48;
    const seen = Array.from({ length: N }, (_, i) => {
      a.time = (i / N) * len;
      this.mixer.update(0);
      this.root.updateMatrixWorld(true);
      const [l, r] = this.toes.map((t) => this.root.worldToLocal(t.getWorldPosition(new THREE.Vector3())));
      return { ahead: r.z - l.z, y: r.y };
    });
    a.setEffectiveWeight(0);
    a.time = 0;
    const floor = Math.min(...seen.map((k) => k.y)) + 0.012;
    let i = seen.indexOf(seen.reduce((m, k) => (k.ahead > m.ahead ? k : m)));
    for (let n = 0; n < N / 2 && seen[i % N].y > floor; n++) i++;
    return ((i % N) / N) * 2;
  }

  private lowestToe(): number {
    return Math.min(...this.toes.map((t) => this.root.worldToLocal(t.getWorldPosition(this.v)).y));
  }

  private meanHeadZ(id: ClipId): number {
    const a = this.act[id];
    const len = a.getClip().duration;
    // the crouch is a pose, not a loop: its deepest point is what counts
    const at = id === 'down' ? [len * CROUCH_DEPTH] : [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875].map((k) => k * len);
    a.setEffectiveWeight(1);
    let sum = 0;
    for (const t of at) {
      a.time = Math.min(t, len - 1e-3);
      this.mixer.update(0);
      this.root.updateMatrixWorld(true);
      sum += this.root.worldToLocal(this.head.getWorldPosition(this.v)).z;
    }
    a.setEffectiveWeight(0);
    a.time = 0;
    return sum / at.length;
  }

  /** How far a clip has his hips turned to his right at this share of it, radians. */
  private hipTurn(id: ClipId, share: number): number {
    const a = this.act[id];
    a.setEffectiveWeight(1);
    a.time = share * (a.getClip().duration - 1e-3);
    this.mixer.update(0);
    this.root.updateMatrixWorld(true);
    const [l, r] = this.hips.map((b) => this.root.worldToLocal(b.getWorldPosition(new THREE.Vector3())));
    a.setEffectiveWeight(0);
    a.time = 0;
    return Math.atan2(l.z - r.z, l.x - r.x);
  }

  /** The flashlight: with him or not, on or off. phone: his own phone is out, in the same hand, and the torch in the coat. */
  setTorch(held: boolean, lit: boolean, phone = false): void {
    this.lit = held && lit && !phone;
    this.torch.set(phone ? 'phone' : this.lit ? 'torch' : null);
    if (!this.started) {
      this.torch.snap();
      this.beam = this.lit;
    }
    if (!this.lit) this.beam = false;
    this.started = true;
  }

  /** For the drawing of a mirror: his arm as others see it. Returns what puts it back. */
  mirrored(): (() => void) | null {
    this.showUnseen(true);
    const back = this.torch.mirrored();
    if (!back) return () => this.showUnseen(!this.ahead);
    // the bones were sent to the graphics card for this frame already: send them again
    const send = (): void => {
      const all = new Set<THREE.Skeleton>();
      this.root.traverse((o) => void ((o as THREE.SkinnedMesh).isSkinnedMesh && all.add((o as THREE.SkinnedMesh).skeleton)));
      for (const s of all) s.update();
    };
    send();
    return () => {
      back();
      send();
      this.showUnseen(!this.ahead);
    };
  }

  /** Where the wrist with the torch is for this tilt of the view: one smooth path through HOLD. */
  private holdAt(pitch: number): THREE.Vector3 {
    const p = THREE.MathUtils.clamp(pitch, HOLD[2].pitch, 0);
    const out = new THREE.Vector3();
    HOLD.forEach((k, i) => {
      let w = 1;
      HOLD.forEach((o, j) => (w *= i === j ? 1 : (p - o.pitch) / (k.pitch - o.pitch)));
      out.addScaledVector(k.at, w);
    });
    return out;
  }

  /** After Player.update. */
  update(dt: number): void {
    const P = this.player;
    const dx = P.pos.x - this.last.x;
    const dz = P.pos.y - this.last.y;
    this.last.copy(P.pos);
    const step = Math.hypot(dx, dz);
    const jumped = step > 0.6; // placed somewhere else (a door, a cutscene), not walked
    const now = dt > 0 && !jumped ? step / dt : 0;
    this.speed += (now - this.speed) * Math.min(1, dt * 12);
    if (this.speed < 0.02) this.speed = 0;

    // the feet: they follow the walk when moving (turned toward a side step, walked backwards when backing off), and
    // when standing they wait until the view has turned far enough
    let back = false;
    if (jumped || dt === 0) this.yaw = P.yaw;
    else if (now > 0.1) {
      let side = wrap(Math.atan2(-dx, -dz) - P.yaw);
      back = Math.abs(side) > Math.PI / 2 + 0.05;
      if (back) side = wrap(side + Math.PI);
      const want = P.yaw + THREE.MathUtils.clamp(side, -TWIST, TWIST);
      this.yaw += wrap(want - this.yaw) * Math.min(1, dt * 9);
    }
    const twist = wrap(P.yaw - this.yaw);
    if (Math.abs(twist) > TWIST) this.yaw = P.yaw - Math.sign(twist) * TWIST;

    // how far down (0 standing … 1 crouched), as far as the eye has gone
    const c = P.crouch;
    const move = Math.min(1, this.speed / 0.7);
    const jog = THREE.MathUtils.clamp((this.speed - NATURAL.walk - 0.1) / 0.8, 0, 1);
    const sink = Math.min(1, c * 3); // the crouch clip starts from standing, so it takes over at once
    const w: Record<ClipId, number> = {
      idle: (1 - sink) * (1 - move),
      walk: (1 - sink) * move * (1 - jog),
      jog: (1 - sink) * move * jog,
      crouch: sink * c * move * CROUCH_STEP,
      down: 0,
    };
    w.down = 1 - w.idle - w.walk - w.jog - w.crouch;
    const k = dt === 0 ? 1 : Math.min(1, dt * 12);
    const dir = back ? -1 : 1;
    let z = 0;
    for (const id of CLIPS) {
      this.weight[id] += (w[id] - this.weight[id]) * k;
      this.act[id].setEffectiveWeight(this.weight[id]);
      z += this.weight[id] * this.headZ[id];
    }
    // step length follows the ground covered, so the soles do not slide
    // (walk and jog share one beat: the same foot lands in both)
    const wd = this.act.walk.getClip().duration;
    const jd = this.act.jog.getClip().duration;
    const onFoot = this.weight.walk + this.weight.jog;
    const cycle = onFoot > 0.02 ? (this.weight.walk * NATURAL.walk * wd + this.weight.jog * NATURAL.jog * jd) / onFoot : NATURAL.walk * wd;
    const beat = (dir * this.speed) / cycle;
    this.act.walk.timeScale = beat * wd;
    this.act.jog.timeScale = beat * jd;
    this.act.crouch.timeScale = (dir * this.speed) / (NATURAL.crouch * CROUCH_STEP);
    this.act.down.timeScale = 0;
    this.tuck.value = THREE.MathUtils.lerp(TUCK.stand, TUCK.crouch, c) * this.tuckMax;
    this.act.down.time = c * CROUCH_DEPTH * (this.act.down.getClip().duration - 1e-3);
    for (const p of this.posed) p.bone.quaternion.copy(p.clip);
    this.mixer.update(dt);
    for (const p of this.posed) p.clip.copy(p.bone.quaternion);

    // the crouch clips have him side-on, 25 to 30 degrees to his right, from the first moment of going down: he is turned
    // back by as much, and only his head is left to face ahead by itself (2026-12-27, user: he sat down sideways)
    const deep = c * (this.sideOn.down.length - 1);
    const i = Math.min(Math.floor(deep), this.sideOn.down.length - 2);
    const side = this.weight.down * THREE.MathUtils.lerp(this.sideOn.down[i], this.sideOn.down[i + 1], deep - i) + this.weight.crouch * this.sideOn.crouch;

    // the head looks where the player looks (seen in a mirror)
    const turn = wrap(P.yaw - this.yaw);
    // with the torch up his chest turns with it: the arm stays in front of the shoulder (2026-12-24, user)
    const chest = turn * this.torch.raised;
    for (const b of this.spine) b.rotateY(chest / this.spine.length);
    for (const b of [this.neck, this.head]) {
      b.rotateY((turn - chest - side) / 2);
      b.rotateX(-P.pitch * 0.42 - sink * c * CROUCH_LOOK);
    }

    const s = Math.sin(this.yaw);
    const co = Math.cos(this.yaw);
    const smooth = THREE.MathUtils.smoothstep;
    const soon = dt === 0 ? 1 : Math.min(1, dt * 10);
    const level = 1 - smooth(-P.pitch, 0.15, 0.55);
    this.free += (smooth(this.room(), ROOM.none, ROOM.full) - this.free) * soon;
    const fast = smooth(this.speed, NATURAL.walk + 0.3, NATURAL.jog + 0.3) * (1 - c);
    this.run += (fast * this.free - this.run) * soon;
    const lead = THREE.MathUtils.lerp(THREE.MathUtils.lerp(BACK, BACK_TORCH, this.torch.raised * (1 - smooth(-P.pitch, 0.75, 1.1))), BACK_AHEAD, this.run * level);
    // straight back from the view, not from where the feet turn: in a side step the coat's cut waist came into view (2026-12-24, user)
    const off = EYE_FORWARD + lead + BACK_LOW * Math.max(move, Math.min(1, Math.abs(turn) / TWIST)) * (1 - level);
    // forward is -Z at yaw 0; the model faces +Z
    this.root.rotation.y = this.yaw + side + Math.PI;
    this.root.position.set(P.pos.x + s * z + Math.sin(P.yaw) * off, P.floorY, P.pos.y + co * z + Math.cos(P.yaw) * off);
    this.root.updateMatrixWorld(true);
    this.raiseKnees((1 - level) * this.weight.walk);
    // mixed poses can lift or sink the feet: put the lower one back on the floor (a jog does leave it)
    const gap = (this.toeRest - this.lowestToe()) * (1 - this.weight.jog);
    this.lift += (gap - this.lift) * (dt === 0 ? 1 : Math.min(1, dt * 15));
    this.root.position.y += this.lift;
    this.root.updateMatrixWorld(true);
    this.upright(THREE.MathUtils.lerp(UPRIGHT.still, UPRIGHT.moving, move));
    this.holdHead(1 - sink);
    this.liftShoulders();
    this.easeArm(this.left, -1, 1 - sink);
    this.easeArm(this.right, 1, 1 - sink);
    if (jumped) this.tails.reset();
    this.tails.update(dt, this.root.quaternion);
    if (c > 0.02) this.restLeftHand(c);
    P.camera.updateWorldMatrix(true, true); // the light hangs on the camera
    // the torch gives a little with each step
    const stride = this.stride();
    const hold = this.holdAt(P.pitch).addScaledVector(HOLD_NEAR, 1 - this.free);
    hold.x += stride * 0.012 * move;
    hold.y -= Math.abs(stride) * 0.012 * move;
    // in a run the hand with the torch rides on the steps: lowest as a foot lands, a little to the side of each
    const ride = Math.cos(this.steps() * Math.PI) * this.run;
    hold.x += ride * TORCH_RUN.side;
    hold.y -= Math.abs(ride) * TORCH_RUN.drop;
    hold.applyEuler(new THREE.Euler(Math.max(P.pitch, 0), P.yaw, 0, 'YXZ')).add(P.camera.getWorldPosition(this.v));
    this.torch.update(dt, this.light.target.getWorldPosition(this.v), P.yaw, hold, P.camera.getWorldPosition(new THREE.Vector3()), P.pitch);
    if (this.lit && !this.beam && this.torch.torchUp > 0.97) {
      this.beam = true;
      this.onBeam?.();
    }
    this.torch.burning = this.beam;
    // on the beat of the feet: a hand is farthest forward as the other side's foot lands. The feet's own distance gave a
    // swing that stood still at both ends
    const beatNow = Math.cos(this.steps() * Math.PI);
    this.runArm(this.left, -1, (1 + beatNow) / 2, this.run);
    this.runArm(this.right, 1, (1 - beatNow) / 2, this.run * (1 - this.torch.raised)); // the one with the torch keeps it ahead
    P.gait = this.weight.jog > 0.5 ? this.steps() : null;
    // looking level, none of it is in view but the hands held out
    this.ahead = P.pitch >= -0.1;
    // not even asked for, once each has been through it (2026-12-30: 8 empty draws a frame)
    for (const m of this.casts) m.castShadow = !this.ahead || !m.userData.cast;
    this.root.visible = !this.ahead || this.torch.raised > 0 || this.run > 0.01;
    if (this.made) this.showUnseen(!this.ahead);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.root.removeFromParent();
    this.root.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      if (m.isSkinnedMesh) m.skeleton.dispose();
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
        mat.dispose();
      }
    });
  }
}
