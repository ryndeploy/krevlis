import * as THREE from 'three';
import { mergeScenery } from './mergeLevel';

/** Where the grip lies in the right hand, from the wrist: along the palm, and off it. */
const IN_HAND = new THREE.Vector3(0, 0.075, 0.037);
/** Bend of each finger round the barrel (1.8 cm radius), radians about each joint (knuckle, middle, tip): the barrel lies at a slant, so each closes differently. */
const FINGER = { Index: [0.2, 0.8, 1.15], Middle: [0.75, 1.2, 1.05], Ring: [1.05, 1.1, 1.05], Pinky: [1.3, 0.5, 1.1] };
/** The thumb's three joints, lying along the top of the barrel toward the beam (fitted to it: 2026-12-24). The clips move it: left to them it wobbled off the torch. */
const THUMB = [[0.169, -0.331, -0.2238, 0.901], [0.029, -0.0091, 0.103, 0.9942], [-0.0588, 0, 0, 0.9983]] as const;
/** The barrel lies across the palm at a slant: this far from square to the fingers, toward them (radians). */
const SLANT = 0.75;
/** The palm lies this far up under the barrel: the four fingers go round it from below, the thumb lies on top (radians). */
const PALM_UP = 1.45;
/** The forearm's direction seen from the hand (the hand's axes, below): the wrist keeps this one easy bend whatever he looks at, and the elbow and the shoulder take up the rest (2026-12-24, user: looking down or aside, all of it went into the wrist, 42 to 71 degrees). */
const FOREARM = new THREE.Vector3(0.42, 0.9, 0.2);
/** Per radian that the beam dips the wrist gives this much back, so the forearm stays flatter and the elbow makes an L behind him (user, 2026-12-24: the arm looked long). */
const FOREARM_DIP = 0.33;
/** Which way the elbow bends on the way to the pocket: back and down, a little out from the side. */
const ELBOW = { right: 0.25, down: 1, back: 0.6 };
/** The coat's right pocket, for the wrist: from the shoulder, to the right, down, ahead, m. */
const POCKET = { right: 0.03, down: 0.43, ahead: 0.06 };
/** On the way up (0 hanging .. 1 held) the hand is at the pocket here; the torch is in the hand from here on. */
const AT_POCKET = 0.4;
/** Seen in a mirror the upper arm hangs at his side, a little out and ahead, and the forearm goes forward at the waist. The hand held up for his own eyes looked like an arm lifted aside, with that shoulder sunk (2026-12-24, user). */
const ASIDE = { right: 0.1, down: 1, ahead: 0.12 };
/** Seconds to the pocket, and from there up to where it is held. The hand sets off at once, but it is lifted as a person lifts it (user, 2026-12-24: 0.22 in all was not human; before that, it came up too late). */
const REACH_S = 0.15;
const RAISE_S = 0.45;
/** Seconds from held back into the coat. */
const STOW_S = 0.65;

/**
 * His phone (phone.glb, 15 cm), in the same hand (2027-01-02, user): the torch goes into the coat first. Its middle from
 * the wrist (the hand's axes), how far its top leans from the fingers toward the thumb, and the fingers round its back.
 */
const PHONE = {
  at: new THREE.Vector3(0.022, 0.112, 0.027),
  lean: 0.75,
  roll: 0.12,
  Index: [0.08, 0.12, 0.1],
  Middle: [0.2, 0.5, 0.6],
  Ring: [0.3, 0.7, 0.65],
  Pinky: [0.42, 0.75, 0.6],
  thumb: [[0.2, -0.05, -0.15], [0, 0, 0.1], [0.05, 0, 0.1]],
  /** Its middle from the eye (right, up, ahead, m): under the phone drawn on the screen; and as a mirror shows him. */
  eye: new THREE.Vector3(0.3, -0.1, -0.34),
  aside: new THREE.Vector3(0.08, -0.34, -0.25),
  elbow: { right: 0.35, down: 1, back: 0.35 },
};

const Y = new THREE.Vector3(0, 1, 0);
const ease = (x: number): number => THREE.MathUtils.smoothstep(x, 0, 1);

/** Turns a bone (its length runs along +Y) to a world point, with the least twist. */
function point(b: THREE.Object3D, at: THREE.Vector3): void {
  const q = b.getWorldQuaternion(new THREE.Quaternion());
  const now = Y.clone().applyQuaternion(q);
  const want = at.clone().sub(b.getWorldPosition(new THREE.Vector3())).normalize();
  q.premultiply(new THREE.Quaternion().setFromUnitVectors(now, want));
  b.quaternion.copy(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
  b.updateMatrixWorld(true);
}

/** Bends an arm so that its hand is at `wrist`, turned as `handQ` (world). pole: which way the elbow points. */
export function placeHand(arm: THREE.Object3D, fore: THREE.Object3D, hand: THREE.Object3D, wrist: THREE.Vector3, handQ: THREE.Quaternion, pole: THREE.Vector3): void {
  const lenA = fore.position.length();
  const lenB = hand.position.length();
  const s = arm.getWorldPosition(new THREE.Vector3());
  const to = wrist.clone().sub(s);
  const d = THREE.MathUtils.clamp(to.length(), 0.08, (lenA + lenB) * 0.995);
  to.normalize();
  const side = pole.clone().addScaledVector(to, -pole.dot(to)).normalize();
  const along = (lenA ** 2 - lenB ** 2 + d * d) / (2 * d);
  point(arm, s.clone().addScaledVector(to, along).addScaledVector(side, Math.sqrt(Math.max(0, lenA ** 2 - along ** 2))));
  point(fore, wrist);
  // the forearm takes half of the hand's turn, as the two bones in it do
  const fq = fore.getWorldQuaternion(new THREE.Quaternion());
  const rel = fq.invert().multiply(handQ);
  fore.quaternion.multiply(new THREE.Quaternion().slerp(new THREE.Quaternion(0, rel.y, 0, rel.w).normalize(), 0.5));
  fore.updateMatrixWorld(true);
  hand.quaternion.copy(fore.getWorldQuaternion(fq).invert().multiply(handQ));
}

/**
 * The torch in Aaron's right hand, held as people hold one: elbow bent at his side, the forearm forward, the four
 * fingers round the barrel from below and the thumb on top. It points where the beam goes; the light itself stays by
 * the eye, where it always was, so the beam and its shadows are unchanged. (Beside the head, the overhand police grip,
 * was tried first and looked overdone: 2026-12-23, user.) Put out, it goes into the coat's pocket and the arm hangs
 * with the walk, empty; lit, it stays in the hand in a run too (2026-12-24, user).
 */
export class TorchArm {
  private up = 0;
  /** What is, or comes next, in the hand. */
  private item: 'torch' | 'phone' = 'torch';
  private want: 'torch' | 'phone' | null = null;
  private readonly grip: Record<'torch' | 'phone', { bone: THREE.Object3D; q: THREE.Quaternion }[]> = { torch: [], phone: [] };
  private readonly eye = new THREE.Vector3();
  private pitch = 0;
  /** The walk's own arm of this frame, and where the torch is held and points: for the mirror. */
  private readonly walk = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
  private readonly aim = new THREE.Vector3();
  private readonly hold = new THREE.Vector3();
  private yaw = 0;
  /** The lamp burns (its glass is bright). */
  burning = false;
  private readonly arm: THREE.Object3D;
  private readonly fore: THREE.Object3D;
  private readonly hand: THREE.Object3D;
  private readonly glass: THREE.MeshStandardMaterial[] = [];
  private readonly slant = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -SLANT);

  constructor(
    bone: (n: string) => THREE.Object3D,
    private torch: THREE.Object3D,
    private phone: THREE.Object3D,
  ) {
    this.arm = bone('RightArm');
    this.fore = bone('RightForeArm');
    this.hand = bone('RightHand');
    for (const [f, bend] of Object.entries(FINGER)) {
      bend.forEach((a, i) => this.grip.torch.push({ bone: bone(`RightHand${f}${i + 1}`), q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a) }));
    }
    THUMB.forEach((q, i) => this.grip.torch.push({ bone: bone(`RightHandThumb${i + 1}`), q: new THREE.Quaternion(...q).normalize() }));
    // the hand's axes: +Y to the fingers, +Z out of the palm, +X to the side of the first finger, where the beam goes
    torch.position.copy(IN_HAND);
    const beam = new THREE.Vector3(Math.cos(SLANT), Math.sin(SLANT), 0);
    const back = beam.clone().negate();
    const button = new THREE.Vector3(Math.sin(SLANT), -Math.cos(SLANT), 0).multiplyScalar(0.7).add(new THREE.Vector3(0, 0, 0.7)).normalize();
    torch.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(button.clone().cross(back), button, back));
    mergeScenery(torch, () => {}); // its body, reflector, grip and rubber are plain colours: one mesh (its geometry goes with the body's)
    torch.visible = false;
    torch.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = false;
      m.frustumCulled = false;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat.name === 'torch_lens') {
        mat.transparent = true;
        mat.emissive.setHex(0xfff2d6);
        this.glass.push(mat);
      }
    });
    this.hand.add(torch);
    mergeScenery(phone, () => {});
    phone.visible = false;
    phone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = false;
      m.frustumCulled = false;
    });
    this.hand.add(phone);
    this.holdPhone(bone);
  }

  /** The phone's place in the hand, and the fingers round it (PHONE). */
  private holdPhone(bone: (n: string) => THREE.Object3D): void {
    this.phone.position.copy(PHONE.at);
    this.phone.quaternion.setFromEuler(new THREE.Euler(0, PHONE.roll, -PHONE.lean, 'ZYX'));
    this.grip.phone = [];
    for (const f of ['Index', 'Middle', 'Ring', 'Pinky'] as const)
      PHONE[f].forEach((a, i) => this.grip.phone.push({ bone: bone(`RightHand${f}${i + 1}`), q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a) }));
    PHONE.thumb.forEach(([a, b, c], i) => this.grip.phone.push({ bone: bone(`RightHandThumb${i + 1}`), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(a, b, c)) }));
  }

  /** What is wanted in the hand: the torch (with him, and on) or his phone; null: into the coat. */
  set(want: 'torch' | 'phone' | null): void {
    this.want = want;
  }

  /** How far the torch is up, 0 .. 1. */
  get torchUp(): number {
    return this.item === 'torch' ? this.up : 0;
  }

  /** How far he holds the phone up, 0 .. 1. */
  get phoneUp(): number {
    return this.item === 'phone' ? ease(Math.max(0, (this.up - AT_POCKET) / (1 - AT_POCKET))) : 0;
  }

  /** How far the arm is up, 0 .. 1. */
  get raised(): number {
    return this.up;
  }

  /** At once, without the movement (a scene that starts with the torch on). */
  snap(): void {
    if (this.want) this.item = this.want;
    this.up = this.want ? 1 : 0;
  }

  /** After the walk is posed and the body is in place. aim: the world point where the beam goes; hold: where the wrist is (world); eye and pitch: his view, for the phone. */
  update(dt: number, aim: THREE.Vector3, yaw: number, hold: THREE.Vector3, eye: THREE.Vector3, pitch: number): void {
    // one thing after the other: what is in the hand goes into the pocket, and the next comes out of it
    if (this.want && this.want !== this.item && this.up <= AT_POCKET) this.item = this.want;
    const rise = this.want === this.item;
    this.up = THREE.MathUtils.clamp(this.up + (rise ? (this.up < AT_POCKET ? (dt / REACH_S) * AT_POCKET : (dt / RAISE_S) * (1 - AT_POCKET)) : -dt / STOW_S), 0, 1);
    this.torch.visible = this.item === 'torch' && this.up > AT_POCKET;
    this.phone.visible = this.item === 'phone' && this.up > AT_POCKET;
    for (const g of this.glass) {
      g.emissiveIntensity = this.burning ? 6 : 0;
      g.opacity = this.burning ? 1 : 0.35;
    }
    if (this.up <= 0) return;
    for (const f of this.grip[this.item]) f.bone.quaternion.slerp(f.q, ease(this.up / AT_POCKET));
    [this.arm, this.fore, this.hand].forEach((b, i) => this.walk[i].copy(b.quaternion));
    this.aim.copy(aim);
    this.hold.copy(hold);
    this.yaw = yaw;
    this.eye.copy(eye);
    this.pitch = pitch;
    this.pose(false);
  }

  /** Turns the arm as others see it, for the drawing of a mirror. Returns what puts it back; null: the arm hangs anyway. */
  mirrored(): (() => void) | null {
    if (this.up <= AT_POCKET) return null;
    const bones = [this.arm, this.fore, this.hand];
    const eye = bones.map((b) => b.quaternion.clone());
    bones.forEach((b, i) => b.quaternion.copy(this.walk[i]));
    this.arm.updateMatrixWorld(true);
    this.pose(true);
    return () => {
      bones.forEach((b, i) => b.quaternion.copy(eye[i]));
      this.arm.updateMatrixWorld(true);
    };
  }

  /** From the walk's own arm to the pocket and up to where it is held. aside: as others see it, else for his own eyes. */
  private pose(aside: boolean): void {
    const { aim, hold, yaw, walk } = this;
    const reach = ease(this.up / AT_POCKET); // from the walk's own swing to the pocket
    const raise = ease((this.up - AT_POCKET) / (1 - AT_POCKET)); // from the pocket to where it is held
    const bones = [this.arm, this.fore, this.hand];
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const ahead = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const shoulder = this.arm.getWorldPosition(new THREE.Vector3());
    const pole = right.clone().multiplyScalar(ELBOW.right).addScaledVector(Y, -ELBOW.down).addScaledVector(ahead, -ELBOW.back).normalize();

    // at the pocket: the fingers down into it, the palm to the coat
    const pocket = shoulder.clone().addScaledVector(right, POCKET.right).addScaledVector(Y, -POCKET.down).addScaledVector(ahead, POCKET.ahead);
    const down = Y.clone().multiplyScalar(-1).addScaledVector(ahead, 0.35).normalize();
    const inward = right.clone().negate();
    placeHand(this.arm, this.fore, this.hand, pocket, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(down.clone().cross(inward), down, inward)), pole);
    const stowed = bones.map((b, i) => walk[i].clone().slerp(b.quaternion, reach));

    if (raise > 0 && this.item === 'phone') {
      bones.forEach((b, i) => b.quaternion.copy(walk[i]));
      this.arm.updateMatrixWorld(true);
      // in front of him with the screen to his eyes; for his own view it goes with the tilt of it
      const at = (aside ? PHONE.aside : PHONE.eye).clone().applyEuler(new THREE.Euler(aside ? 0 : this.pitch, yaw, 0, 'YXZ')).add(this.eye);
      const face = this.eye.clone().sub(at).normalize();
      const top = Y.clone().addScaledVector(face, -Y.dot(face)).normalize();
      const handQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(top.clone().cross(face), top, face)).multiply(this.phone.quaternion.clone().invert());
      const wrist = at.sub(this.phone.position.clone().applyQuaternion(handQ));
      const e = PHONE.elbow;
      placeHand(this.arm, this.fore, this.hand, wrist, handQ, right.clone().multiplyScalar(e.right).addScaledVector(Y, -e.down).addScaledVector(ahead, -e.back).normalize());
      bones.forEach((b, i) => stowed[i].slerp(b.quaternion, raise));
    } else if (raise > 0) {
      bones.forEach((b, i) => b.quaternion.copy(walk[i]));
      this.arm.updateMatrixWorld(true);
      // held: the hand is turned as the beam goes, the palm up under the barrel
      const beam = aim.clone().sub(hold).normalize();
      const up = right.clone().cross(beam).normalize();
      const turn = PALM_UP;
      const palm = beam.clone().cross(up).multiplyScalar(-Math.cos(turn)).addScaledVector(up, Math.sin(turn));
      const handQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(beam, palm.clone().cross(beam), palm));
      handQ.multiply(this.slant);
      // from the hand back to the shoulder: the forearm lies as the wrist has it, the upper arm reaches for its end
      const fore = FOREARM.clone().setZ(FOREARM.z + FOREARM_DIP * Math.asin(Math.max(0, -beam.y))).applyQuaternion(handQ).setLength(this.hand.position.length());
      const upper = aside
        ? right.clone().multiplyScalar(ASIDE.right).addScaledVector(Y, -ASIDE.down).addScaledVector(ahead, ASIDE.ahead)
        : hold.clone().sub(fore).sub(shoulder).addScaledVector(Y, Math.min(0, beam.y) * 0.08); // near the shoulder itself, the elbow hangs
      const elbow = upper.clone().setLength(this.fore.position.length());
      placeHand(this.arm, this.fore, this.hand, shoulder.clone().add(elbow).add(fore), handQ, elbow);
      bones.forEach((b, i) => stowed[i].slerp(b.quaternion, raise));
    }
    bones.forEach((b, i) => b.quaternion.copy(stowed[i]));
    this.arm.updateMatrixWorld(true);
  }
}
