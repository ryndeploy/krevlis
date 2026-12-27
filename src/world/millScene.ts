import * as THREE from 'three';
import FIGURE_SIT from '../assets/figure/sit_soft.png';
import { loadAssets, loadModel } from '../game/assets';
import type { LevelBuilder } from '../game/level';
import type { Lips } from '../game/lips';
import { peopleClips, throwsShadow, wearFinish } from './person';

/**
 * CHAPTER 02 · ACT 03's own things at the sawmill: Dennis Holt in the guard booth, Noah on the break building's bench,
 * and Nathan's locker (its door, the padlock on it, the forms on its shelf). The ACT says what happens; this moves it.
 */

const UP = new THREE.Vector3(0, 1, 0);
const ease = (k: number) => k * k * (3 - 2 * k);

/**
 * How tall they are, in metres (룡 2026-12-27). Dennis (82 kg) and Walt (90 kg) are two bodies made from one base model,
 * male_mid.glb: same bones, so the clips fit both; only flesh, clothes and height differ. TALL: the base's own height.
 */
const HEIGHT: Record<string, number> = __DEMO__ ? {} : { dennis: 1.8, walt: 1.73 };
const TALL = 1.7935;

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
  /** The mouth as they speak (Dialogue.lips), asked every frame. */
  lips: (() => Lips) | null = null;
  /** How far the head goes up or down to look (radians). */
  reach = 0.45;
  private readonly mouths: THREE.Mesh[] = [];
  private readonly mouth: Lips = { open: 0, round: 0 };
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
    const who = file.replace('.glb', '');
    this.ready = Promise.all([loadModel(file), peopleClips()])
      .then(([gltf, clips]) => {
        const body = gltf.scene;
        body.scale.setScalar((HEIGHT[who] ?? TALL) / TALL);
        body.rotation.y = Math.PI; // the models face +z, the world's people -z
        const seen = new Set<THREE.Material>();
        body.traverse((o) => {
          if (/Neck$/.test(o.name)) this.neck = o;
          if (/Head$/.test(o.name)) this.head = o;
          const m = o as THREE.SkinnedMesh;
          if (!m.isMesh) return;
          if (m.morphTargetDictionary?.open !== undefined) this.mouths.push(m);
          // the reach used to leave out what is off screen is measured once, as they stand: room is left for sitting down,
          // or the eyes and the hair are gone from close by
          const sk = m as THREE.SkinnedMesh;
          if (sk.isSkinnedMesh) {
            sk.computeBoundingSphere();
            sk.boundingSphere!.radius += 0.8;
          }
          m.castShadow = L.castShadows && throwsShadow(m.material as THREE.Material);
          m.receiveShadow = true;
          m.userData.noRay = true; // what one points at is the act's plain box
          L.track(m.geometry);
          for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
            if (seen.has(mat)) continue;
            seen.add(mat);
            L.track(mat);
            wearFinish(mat);
            // hair is thin cards that carry the head's own round normals: seen from behind they must not be turned over, or they go black
            if (/ hair( cap)?$/i.test(mat.name)) {
              m.receiveShadow = false; // nor do the cards' shadows on each other: black chips
              mat.onBeforeCompile = (sh) => {
                sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize( vNormal );');
              };
              mat.customProgramCacheKey = () => 'hair-cards';
            }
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
        for (const c of clips) if (c.name.startsWith(`${who}_`)) this.acts[c.name.slice(who.length + 1)] = mixer.clipAction(c);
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
    // the clip's own neck and head back first: the mixer writes a bone only when its value has changed since the last frame, so on
    // a still neck yesterday's turn stayed and today's came on top (bent back while he talked, then thrown to where it should be)
    if (this.turned) {
      this.neck!.quaternion.copy(this.neckWas);
      this.head!.quaternion.copy(this.headWas);
      this.turned = false;
    }
    this.mixer.update(dt);
    this.turn = THREE.MathUtils.clamp(this.turn + (this.look && this.talk ? 1.8 : -1.8) * dt, 0, 1);
    this.speak(dt);
    if (this.turn > 0 && this.look && this.head && this.neck) this.face(this.look, ease(this.turn), dt);
    else this.aimed = false;
  }

  /** Jaw and lips go after the sound, with a little weight of their own. */
  private speak(dt: number): void {
    if (!this.lips || !this.mouths.length) return;
    const to = this.lips();
    const k = 1 - Math.exp(-dt * 24);
    for (const id of ['open', 'round'] as const) {
      this.mouth[id] += (to[id] - this.mouth[id]) * k;
      if (this.mouth[id] < 0.004 && !to[id]) this.mouth[id] = 0;
      for (const m of this.mouths) m.morphTargetInfluences![m.morphTargetDictionary![id]] = this.mouth[id];
    }
  }

  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Quaternion();
  private readonly neckWas = new THREE.Quaternion();
  private readonly headWas = new THREE.Quaternion();
  private turned = false;
  /** Where the head is on its way to (round, up or down), from the clip's own: it goes after whoever moves, never at once. */
  private readonly aim = { y: 0, p: 0 };
  private aimed = false;

  /** Turns neck and head on top of the clip: round first, then up or down. */
  private face(at: THREE.Vector3, share: number, dt: number): void {
    const head = this.head!;
    this.neckWas.copy(this.neck!.quaternion);
    this.headWas.copy(head.quaternion);
    this.turned = true;
    this.group.updateWorldMatrix(true, true);
    const from = this.ahead.clone().applyQuaternion(head.getWorldQuaternion(this.q));
    const to = at.clone().sub(head.getWorldPosition(new THREE.Vector3()));
    let yaw = Math.atan2(to.x, to.z) - Math.atan2(from.x, from.z);
    yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    const pitch = Math.atan2(to.y, Math.hypot(to.x, to.z)) - Math.atan2(from.y, Math.hypot(from.x, from.z));
    const toY = THREE.MathUtils.clamp(yaw, -1.15, 1.15);
    const toP = THREE.MathUtils.clamp(pitch, -this.reach, this.reach);
    const k = this.aimed ? 1 - Math.exp(-dt * 7) : 1;
    this.aim.y += (toY - this.aim.y) * k;
    this.aim.p += (toP - this.aim.p) * k;
    this.aimed = true;
    const y = this.aim.y * share;
    const p = this.aim.p * share;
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

/** His limbs and lap as he sits, in metres from the middle of the seat: a line from a to b (its thickness last). */
const LIMBS: [number, number, number, number][][] = [
  ...[-1, 1].flatMap((s): [number, number, number, number][][] => [
    [[s * 0.1, 0.55, 0.02, 0.1], [s * 0.15, 0.525, 0.42, 0.082]], // thigh
    [[s * 0.15, 0.525, 0.42, 0.082], [s * 0.155, 0.1, 0.4, 0.066]], // shin
    [[s * 0.155, 0.06, 0.39, 0.06], [s * 0.165, 0.05, 0.56, 0.05]], // shoe
    [[s * 0.215, 0.7, 0.03, 0.06], [s * 0.14, 0.58, 0.33, 0.044]], // forearm, the hand on the knee
  ]),
  [[-0.13, 0.54, 0.16, 0.1], [0.13, 0.54, 0.16, 0.1]], // the coat over the lap
  [[-0.11, 0.64, 0.04, 0.12], [0.11, 0.64, 0.04, 0.12]], // the belly, so that no hand or thigh stands out alone before it
];

/** Noah's look: see Silhouette. SOLID: how much of the room his darkest part hides. */
const STIR = `
    uniform float uShow; uniform float uTime;
    float stir(vec3 w) {
      return sin(w.y * 17.0 - uTime * 0.9 + sin(w.x * 13.0 + uTime * 0.5) * 1.6) * sin(w.y * 7.0 + w.x * 9.0 + uTime * 0.6);
    }
    const float SOLID = 0.82;
    #define N ${LIMBS.length}
    uniform vec4 uA[N]; uniform vec4 uB[N];
    /** How black the limbs are along a look (in their own space), and how far along it they are. */
    float limbs(vec3 from, vec3 d, float s, out float deep) {
      float near = 1e3; deep = 0.0;
      for (int i = 0; i < N; i++) {
        vec3 e = uB[i].xyz - uA[i].xyz; vec3 r = from - uA[i].xyz;
        float ee = dot(e, e); float de = dot(d, e); float dr = dot(d, r); float er = dot(e, r);
        float k = clamp((er - de * dr) / max(ee - de * de, 1e-6), 0.0, 1.0);
        float t = k * de - dr;
        float gap = length(r + d * t - e * k) - mix(uA[i].w, uB[i].w, k);
        if (gap < near) { near = gap; deep = t; }
      }
      return 1.0 - smoothstep(-0.03, 0.03, near + s * 0.005);
    }`;

/** Head and trunk: the drawing. */
const TRUNK = {
  vertexShader: `
    varying vec2 vUv; varying vec3 vW;
    void main() {
      vUv = uv;
      vec4 w = modelMatrix * vec4(position, 1.0);
      vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: `${STIR}
    uniform sampler2D uMap; uniform mat4 uLegs; varying vec2 vUv; varying vec3 vW;
    void main() {
      float s = stir(vW);
      float a = texture2D(uMap, vUv + vec2(s * 0.006, 0.0)).a;
      a *= smoothstep(0.45, 0.54, vW.y); // no straight cut along the seat: the lap takes over there
      a = clamp(a + s * 0.64 * a * (1.0 - a), 0.0, 1.0);
      // where the limbs are laid over it too, only what they leave wanting: together no blacker than the blacker one
      vec3 from = (uLegs * vec4(cameraPosition, 1.0)).xyz; float deep;
      vec3 d = normalize((uLegs * vec4(vW, 1.0)).xyz - from);
      limbs(from, d, 0.0, deep);
      float l = limbs(from, d, stir(cameraPosition + normalize(vW - cameraPosition) * deep), deep) * SOLID * uShow;
      a *= SOLID * uShow;
      gl_FragColor = vec4(0.0, 0.0, 0.0, max(0.0, (a - l) / (1.0 - l)));
    }`,
};

/**
 * The limbs, all in one: for each point on the screen the look passes some way from the nearest limb's skin, and that
 * way alone says how black it is. So only the outline of the whole thins out, never a knee within it.
 */
const LAP = {
  vertexShader: `
    varying vec3 vFrom; varying vec3 vAt;
    void main() {
      vFrom = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
      vAt = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `${STIR}
    uniform mat4 modelMatrix; uniform mat4 projectionMatrix;
    varying vec3 vFrom; varying vec3 vAt;
    void main() {
      vec3 d = normalize(vAt - vFrom);
      float deep;
      limbs(vFrom, d, 0.0, deep);
      float a = limbs(vFrom, d, stir((modelMatrix * vec4(vFrom + d * deep, 1.0)).xyz), deep);
      if (a < 0.004) discard;
      vec4 w = modelMatrix * vec4(vFrom + d * deep, 1.0);
      vec4 c = projectionMatrix * viewMatrix * w;
      gl_FragDepth = clamp(c.z / c.w * 0.5 + 0.5, 0.0, 1.0); // behind the bench where the limb is, not where its box is
      gl_FragColor = vec4(0.0, 0.0, 0.0, a * SOLID * uShow);
    }`,
};

/**
 * Noah, sitting: a black shape and nothing more, as in CHAPTER 01 (룡 2026-12-25: he is an illusion; no face, no person's
 * model). A flat drawing alone stood before the bench like a cut-out, so only head and trunk are flat: they rise from the
 * middle of the seat and turn to whoever looks; the lap, legs and forearms come forward from there, over the bench's edge
 * and down to the floor. No shadow, and in nobody's way. The room shows through him a little, more towards his
 * outline, which stirs; he keeps the build he had (룡: see-through, not thinner).
 */
export class Silhouette {
  readonly group = new THREE.Group();
  private readonly trunk: THREE.Mesh;
  private readonly legs: THREE.Mesh;
  private readonly show = { value: 1 };
  private readonly time = { value: 0 };
  private readonly toLegs = { value: new THREE.Matrix4() };

  constructor(L: LevelBuilder, x: number, z: number) {
    const [W, H, SEAT] = [0.867, 1.36, 0.45];
    const uMap = { value: L.track(new THREE.TextureLoader().load(FIGURE_SIT)) };
    const look = { transparent: true, depthWrite: false };
    const end = (k: number) => ({ value: LIMBS.map((l) => new THREE.Vector4(...l[k])) });
    const both = { uShow: this.show, uTime: this.time, uA: end(0), uB: end(1) };
    // the drawing from the seat up
    const card = L.track(new THREE.PlaneGeometry(W, H - SEAT));
    const uv = card.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, SEAT / H + uv.getY(i) * (1 - SEAT / H));
    this.trunk = new THREE.Mesh(card, L.track(new THREE.ShaderMaterial({ ...TRUNK, ...look, uniforms: { ...both, uMap, uLegs: this.toLegs } })));
    this.trunk.position.y = (H + SEAT) / 2;
    // the room his limbs take up; what is in it is worked out in the shader
    const box = L.track(new THREE.BoxGeometry(0.62, 0.82, 0.84).translate(0, 0.4, 0.24));
    this.legs = new THREE.Mesh(box, L.track(new THREE.ShaderMaterial({ ...LAP, ...look, uniforms: both })));
    for (const m of [this.trunk, this.legs]) m.userData.noRay = true;
    this.group.add(this.trunk, this.legs);
    this.group.position.set(x, 0, z);
    this.group.visible = false;
    L.root.add(this.group);
  }

  update(dt: number, eye: THREE.Vector3): void {
    if (!this.group.visible) return;
    this.time.value += dt;
    const x = eye.x - this.group.position.x;
    const z = eye.z - this.group.position.z;
    const to = Math.atan2(x, z);
    this.trunk.rotation.y = to;
    this.legs.rotation.y = Math.max(-0.5, Math.min(0.5, to)); // the knees stay before the bench
    this.legs.updateWorldMatrix(true, false);
    this.toLegs.value.copy(this.legs.matrixWorld).invert();
    // walked up to, he thins out and is gone: nothing there to touch
    this.show.value = Math.min(1, Math.max(0, (Math.hypot(x, z) - 0.85) / 0.45));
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
export const DENNIS = { chair: { x: 3.46, z: 2.72 }, dir: { x: 0.751, z: 0.66 } } as const;
/** Noah's place: the middle of the bench's seat (z 17.3 to 17.7), facing the lockers. */
export const NOAH = { x: 7.85, z: 17.5 } as const;

/** The birthday card he had begun for his mother, standing half open on his shelf (top y 1.592): blue hydrangeas on it. */
function birthdayCard(L: LevelBuilder): THREE.Group {
  const c = document.createElement('canvas');
  c.width = 420;
  c.height = 592;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e9e3d4';
  g.fillRect(0, 0, 420, 592);
  let s = 77;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  g.strokeStyle = '#6f7f5e';
  g.lineWidth = 9;
  g.lineCap = 'round';
  for (const [x, y] of [[130, 215], [285, 185], [215, 315]]) {
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(215, 420, 210 + (x - 210) * 0.12, 545);
    g.stroke();
  }
  for (const [x, y, a] of [[95, 430, -0.6], [320, 420, 0.6], [150, 495, -0.3]]) {
    g.fillStyle = '#7c8c66';
    g.beginPath();
    g.ellipse(x, y, 74, 30, a, 0, Math.PI * 2);
    g.fill();
  }
  const blue = ['#8fa3c4', '#a5b4d0', '#7b8fb8', '#b7bfd8', '#9d9cc4'];
  for (const [x, y, R] of [[130, 190, 88], [288, 165, 82], [212, 300, 90]]) {
    for (let i = 0; i < 95; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * R;
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d * 0.86;
      const q = 9 + r() * 4;
      g.fillStyle = blue[Math.floor(r() * blue.length)];
      const t = r() * Math.PI;
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        g.ellipse(px + Math.cos(t + (k * Math.PI) / 2) * q * 0.62, py + Math.sin(t + (k * Math.PI) / 2) * q * 0.62, q * 0.66, q * 0.5, t + (k * Math.PI) / 2, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#e4e2d2';
      g.fillRect(px - 1.5, py - 1.5, 3, 3);
    }
  }
  const map = L.track(new THREE.CanvasTexture(c));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const card = new THREE.Group();
  card.name = 'BIRTHDAY_CARD';
  const W = 0.105;
  const H = 0.148;
  const front = new THREE.Mesh(L.track(new THREE.PlaneGeometry(W, H)), L.mat({ map, roughness: 0.9 }));
  const plain = L.mat({ color: 0xe2dccd, roughness: 0.95, side: THREE.DoubleSide });
  // fold on the left as it is looked at (+x): the front leaf stands a little off the back one
  const leaf = new THREE.Group();
  leaf.position.x = W / 2;
  leaf.rotation.y = -0.42;
  front.rotation.y = Math.PI;
  front.position.set(-W / 2, H / 2, -0.0006);
  const inside = new THREE.Mesh(front.geometry, plain);
  inside.position.set(-W / 2, H / 2, 0);
  leaf.add(front, inside);
  const back = new THREE.Mesh(front.geometry, plain);
  back.position.set(0, H / 2, 0.001);
  card.add(leaf, back);
  for (const m of [front, inside, back]) m.userData.noRay = true;
  card.position.set(8.925, 1.593, 19.73);
  card.rotation.y = 0.12;
  return card;
}

export function buildMillScene(L: LevelBuilder, models: Promise<unknown>[]): MillScene {
  const dennis = new Person(L, 'dennis.glb', 5.4);
  dennis.group.position.set(DENNIS.chair.x + DENNIS.dir.x * 0.06, 0.012, DENNIS.chair.z + DENNIS.dir.z * 0.06);
  dennis.group.rotation.y = Math.atan2(-DENNIS.dir.x, -DENNIS.dir.z);
  L.root.add(dennis.group);
  const noah = new Silhouette(L, NOAH.x, NOAH.z);
  const locker = new Locker();
  L.root.add(birthdayCard(L));
  models.push(dennis.ready, loadAssets([{ id: 'locker_nathan', file: 'locker_nathan.glb', placeholder: false }], { L, anchors: {}, focus: {} }));
  return { dennis, noah, locker, lamps: 1 };
}
