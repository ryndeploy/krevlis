import * as THREE from 'three';
import FIGURE_SIT from '../assets/figure/sit.png';
import { loadAssets, loadModel } from '../game/assets';
import type { LevelBuilder } from '../game/level';

/**
 * CHAPTER 02 · ACT 03's own things at the sawmill: Dennis Holt in the guard booth, Noah on the break building's bench,
 * and Nathan's locker (its door, the padlock on it, the forms on its shelf). The ACT says what happens; this moves it.
 */

const UP = new THREE.Vector3(0, 1, 0);
const ease = (k: number) => k * k * (3 - 2 * k);

/**
 * A real person with several clips of their own. Loops 'stand' and 'sit'; `sitDown()` plays 'sitdown' once between
 * them. While `talk` is on, a seated one keeps to the first seconds of 'sit' (no drinking while speaking), and with
 * `look` set the head turns to that point, as far as a neck goes.
 */
export class Person {
  readonly group = new THREE.Group();
  readonly ready: Promise<void>;
  talk = false;
  look: THREE.Vector3 | null = null;
  private body: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private acts: Record<string, THREE.AnimationAction> = {};
  private now = '';
  private wants = 'sit';
  private turn = 0;
  private neck: THREE.Object3D | null = null;
  private head: THREE.Object3D | null = null;
  /** Straight ahead, in the head bone's own axes. */
  private readonly ahead = new THREE.Vector3(0, 0, 1);

  /** `quiet`: seconds of 'sit' that hold no drinking. */
  constructor(L: LevelBuilder, file: string, quiet: number) {
    this.ready = loadModel(file)
      .then((gltf) => {
        const body = gltf.scene;
        body.rotation.y = Math.PI; // the models face +z, the world's people -z
        const seen = new Set<THREE.Material>();
        body.traverse((o) => {
          if (/Neck$/.test(o.name)) this.neck = o;
          if (/Head$/.test(o.name)) this.head = o;
          const m = o as THREE.SkinnedMesh;
          if (!m.isMesh) return;
          m.castShadow = L.castShadows;
          m.receiveShadow = true;
          m.userData.noRay = true; // what one points at is the act's plain box
          L.track(m.geometry);
          for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
            if (seen.has(mat)) continue;
            seen.add(mat);
            L.track(mat);
            for (const v of Object.values(mat)) if (v instanceof THREE.Texture) L.track(v);
          }
        });
        body.traverse((o) => {
          const s = (o as THREE.SkinnedMesh).skeleton;
          const i = s && this.head ? s.bones.indexOf(this.head as THREE.Bone) : -1;
          if (i >= 0) this.ahead.set(0, 0, 1).transformDirection(s.boneInverses[i]);
        });
        this.group.add(body);
        this.body = body;
        const mixer = (this.mixer = new THREE.AnimationMixer(body));
        for (const c of gltf.animations) this.acts[c.name] = mixer.clipAction(c);
        if (this.acts.sit) {
          const c = THREE.AnimationUtils.subclip(this.acts.sit.getClip(), 'sitTalk', 0, Math.round(quiet * 10), 10);
          this.acts.sitTalk = mixer.clipAction(c).setLoop(THREE.LoopPingPong, Infinity);
        }
        if (this.acts.sitdown) {
          this.acts.sitdown.setLoop(THREE.LoopOnce, 1).clampWhenFinished = true;
          mixer.addEventListener('finished', () => this.pose('sit'));
        }
        this.now = '';
        this.go(this.wants, 0);
      })
      .catch((e) => console.error(`[person] ${file} failed to load`, e));
  }

  /** The pose they are in from now on, at once. */
  pose(p: 'stand' | 'sit'): void {
    this.wants = p;
    this.go(p, this.now === 'sitdown' ? 0.3 : 0);
  }

  sitDown(): void {
    this.wants = 'sitdown';
    this.go('sitdown', 0.3);
  }

  private go(name: string, fade: number): void {
    const to = this.acts[name];
    if (!to || this.now === name) return;
    const from = this.acts[this.now];
    this.now = name;
    to.reset().play();
    if (fade && from) to.crossFadeFrom(from, fade, false);
    else from?.stop();
  }

  update(dt: number): void {
    if (!this.mixer || !this.body || !this.group.visible) return;
    if (this.now === 'sit' && this.talk) this.go('sitTalk', 0.7);
    else if (this.now === 'sitTalk' && !this.talk) this.go('sit', 0.7);
    this.mixer.update(dt);
    this.turn = THREE.MathUtils.clamp(this.turn + (this.look && this.talk ? 1.8 : -1.8) * dt, 0, 1);
    if (this.turn > 0 && this.look && this.head && this.neck) this.face(this.look, ease(this.turn));
  }

  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Quaternion();

  /** Turns neck and head on top of the clip: round first, then up or down. */
  private face(at: THREE.Vector3, share: number): void {
    const head = this.head!;
    this.group.updateWorldMatrix(true, true);
    const from = this.ahead.clone().applyQuaternion(head.getWorldQuaternion(this.q));
    const to = at.clone().sub(head.getWorldPosition(new THREE.Vector3()));
    let yaw = Math.atan2(to.x, to.z) - Math.atan2(from.x, from.z);
    yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    const pitch = Math.atan2(to.y, Math.hypot(to.x, to.z)) - Math.atan2(from.y, Math.hypot(from.x, from.z));
    const y = THREE.MathUtils.clamp(yaw, -1.15, 1.15) * share;
    const p = THREE.MathUtils.clamp(pitch, -0.45, 0.45) * share;
    const side = new THREE.Vector3(from.z, 0, -from.x).normalize();
    for (const [bone, part] of [[this.neck!, 0.45], [head, 0.55]] as const) {
      const q = new THREE.Quaternion().setFromAxisAngle(UP, y * part).multiply(new THREE.Quaternion().setFromAxisAngle(side, -p * part));
      const top = bone.parent!.getWorldQuaternion(this.p);
      bone.quaternion.premultiply(top.clone().invert().multiply(q).multiply(top));
      bone.updateWorldMatrix(false, true);
    }
  }
}

/** Nathan's locker: the number wheels or the master key, the padlock off, the door round on its hinge. */
export class Locker {
  door: THREE.Object3D | null = null;
  private root: THREE.Object3D | null = null;
  private lock: THREE.Object3D | null = null;
  private readonly wheels: THREE.Object3D[] = [];
  private shackle: THREE.Object3D | null = null;
  private key: THREE.Object3D | null = null;
  /** 0 shut .. 1 open. */
  private t = 0;
  private to = 0;
  /** Where the wheels stand and where they are turning to, in digits. */
  private at = [0, 4, 8, 1];
  private dial = [0, 4, 8, 1];
  private keyIn = 0;
  private keyTo = 0;

  bind(root: THREE.Object3D): void {
    this.root = root;
    this.door = root.getObjectByName('DOOR_NATHAN') ?? null;
    this.lock = root.getObjectByName('ANIM_LOCK') ?? null;
    this.shackle = root.getObjectByName('ANIM_SHACKLE') ?? null;
    this.key = root.getObjectByName('ANIM_KEY') ?? null;
    for (let k = 1; k <= 4; k++) {
      const w = root.getObjectByName(`ANIM_WHEEL_${k}`);
      if (w) this.wheels.push(w);
    }
    if (!this.door || !this.lock || !this.shackle || !this.key || this.wheels.length < 4) console.error('[mill] Nathan\'s locker is missing parts');
    this.place();
  }

  get moving(): boolean {
    return this.t !== this.to;
  }

  /** Turns wheel `k` (0..3, from the left) to a digit. */
  wheel(k: number, digit: number): void {
    this.dial[k] = digit;
  }

  turnKey(): void {
    this.keyTo = 1;
  }

  /** The padlock comes off and lies on the shelf. */
  unlock(): void {
    if (!this.lock || !this.root) return;
    this.root.attach(this.lock);
    this.lock.position.set(8.575, 1.6025, 19.64);
    this.lock.rotation.set(-Math.PI / 2, 0, 0.5);
    this.shackle?.position.setY(0.008);
  }

  open(now = false): void {
    this.unlock();
    this.to = 1;
    if (now) this.t = 1;
    this.place();
  }

  private place(): void {
    if (this.door) this.door.rotation.y = -1.92 * ease(this.t);
    this.wheels.forEach((w, k) => (w.rotation.x = (this.at[k] * Math.PI) / 5));
    if (this.key) {
      this.key.visible = this.keyIn > 0;
      this.key.rotation.y = Math.max(0, this.keyIn - 0.4) * 2.6;
      this.key.position.y = -0.0205 - 0.012 * Math.max(0, 1 - this.keyIn / 0.4);
    }
  }

  update(dt: number): void {
    const step = (a: number, b: number, by: number) => (a < b ? Math.min(b, a + by) : Math.max(b, a - by));
    const same = this.t === this.to && this.keyIn === this.keyTo && this.at.every((v, k) => v === this.dial[k]);
    if (same) return;
    this.t = step(this.t, this.to, dt / 1.1);
    this.keyIn = step(this.keyIn, this.keyTo, dt / 0.8);
    this.at = this.at.map((v, k) => step(v, this.dial[k], dt * 16));
    this.place();
  }
}

/**
 * Noah, sitting: a black shape and nothing more, as in CHAPTER 01 (룡 2026-12-25: he is an illusion; no face, no person's
 * model). It turns to whoever looks, throws no shadow and is in nobody's way.
 */
export class Silhouette {
  readonly mesh: THREE.Mesh;

  constructor(L: LevelBuilder, x: number, z: number) {
    const map = L.track(new THREE.TextureLoader().load(FIGURE_SIT));
    const mat = L.track(new THREE.MeshBasicMaterial({ map, color: 0x000000, transparent: true, alphaTest: 0.05, fog: false }));
    this.mesh = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.867, 1.36)), mat);
    this.mesh.position.set(x, 0.69, z);
    this.mesh.userData.noRay = true;
    this.mesh.visible = false;
    L.root.add(this.mesh);
  }

  update(eye: THREE.Vector3): void {
    if (!this.mesh.visible) return;
    const x = eye.x - this.mesh.position.x;
    const z = eye.z - this.mesh.position.z;
    this.mesh.rotation.y = Math.atan2(x, z);
    // walked up to, he thins out and is gone: nothing there to touch
    (this.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, Math.max(0, (Math.hypot(x, z) - 0.6) / 0.5));
  }
}

export interface MillScene {
  dennis: Person;
  noah: Silhouette;
  locker: Locker;
  /** The break building's lamps: 1 as they are, down to 0; they settle there with a flicker. */
  lamps: number;
}

/** Dennis's swivel chair in the booth, turned to the door, and himself on it. */
export const DENNIS = { chair: { x: 3.46, z: 2.72 }, dir: { x: 0.751, z: 0.66 }, scale: 0.96 } as const;
/** Noah's place: at the bench's front edge, so that no part of the flat shape is inside it. */
export const NOAH = { x: 7.45, z: 17.98 } as const;

export function buildMillScene(L: LevelBuilder, models: Promise<unknown>[]): MillScene {
  const dennis = new Person(L, 'dennis.glb', 5.4);
  dennis.group.scale.setScalar(DENNIS.scale);
  dennis.group.position.set(DENNIS.chair.x + DENNIS.dir.x * 0.06, 0.012, DENNIS.chair.z + DENNIS.dir.z * 0.06);
  dennis.group.rotation.y = Math.atan2(-DENNIS.dir.x, -DENNIS.dir.z);
  L.root.add(dennis.group);
  const noah = new Silhouette(L, NOAH.x, NOAH.z);
  const locker = new Locker();
  models.push(dennis.ready, loadAssets([{ id: 'locker_nathan', file: 'locker_nathan.glb', placeholder: false }], { L, anchors: {}, focus: {} }));
  return { dennis, noah, locker, lamps: 1 };
}
