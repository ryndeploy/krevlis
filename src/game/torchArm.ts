import * as THREE from 'three';

/** Where the grip lies in the right hand, from the wrist: along the palm, and off it. */
const IN_HAND = new THREE.Vector3(0, 0.075, 0.031);
/** Bend of the fingers round the barrel, radians about each joint (knuckle, middle, tip). */
const FINGER = [1.0, 1.35, 0.75];
/** The barrel lies across the palm at a slant: this far from square to the fingers, toward them (radians). */
const SLANT = 0.75;
/** The wrist gives this much toward the little finger, as it does round a torch; the rest is the forearm following the beam (radians). */
const WRIST = 0.45;
/** The palm faces in, and this much up: the four fingers go round the barrel from below, the thumb lies on top. */
const PALM_UP = 0.45;
/** Which way the upper arm hangs from the shoulder: to the right, down, ahead. Looking level, at the floor, crouched. */
const UPPER = { right: 0.12, down: 1, ahead: -0.22 };
const UPPER_DOWN = { right: 0.7, down: 1, ahead: 1 };
const UPPER_CROUCH = { right: 0.35, down: 1, ahead: 0.1 };
/** Seconds the arm takes to come up or go down. */
const RAISE_S = 0.45;

const Y = new THREE.Vector3(0, 1, 0);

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
 * was tried first and looked overdone: 2026-12-23, user.) Unlit, the arm hangs with the walk, the torch in the fist.
 */
export class TorchArm {
  private up = 0;
  private held = false;
  private lit = false;
  private readonly arm: THREE.Object3D;
  private readonly fore: THREE.Object3D;
  private readonly hand: THREE.Object3D;
  private readonly fingers: { bone: THREE.Object3D; q: THREE.Quaternion }[] = [];
  private readonly glass: THREE.MeshStandardMaterial[] = [];
  private readonly slant = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -SLANT);

  constructor(
    bone: (n: string) => THREE.Object3D,
    private torch: THREE.Object3D,
  ) {
    this.arm = bone('RightArm');
    this.fore = bone('RightForeArm');
    this.hand = bone('RightHand');
    for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) {
      for (let i = 1; i <= 3; i++) {
        this.fingers.push({ bone: bone(`RightHand${f}${i}`), q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), FINGER[i - 1]) });
      }
    }
    // the hand's axes: +Y to the fingers, +Z out of the palm, +X to the side of the first finger, where the beam goes
    torch.position.copy(IN_HAND);
    const beam = new THREE.Vector3(Math.cos(SLANT), Math.sin(SLANT), 0);
    const back = beam.clone().negate();
    const button = new THREE.Vector3(Math.sin(SLANT), -Math.cos(SLANT), 0).multiplyScalar(0.7).add(new THREE.Vector3(0, 0, 0.7)).normalize();
    torch.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(button.clone().cross(back), button, back));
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
  }

  /** held: the torch is with him; lit: it is on. */
  set(held: boolean, lit: boolean): void {
    this.held = held;
    this.lit = held && lit;
  }

  /** At once, without the movement (a scene that starts with the torch on). */
  snap(): void {
    this.up = this.lit ? 1 : 0;
  }

  /** After the walk is posed and the body is in place. aim: the world point where the beam goes. */
  update(dt: number, aim: THREE.Vector3, yaw: number, pitch: number, crouch: number): void {
    this.up = THREE.MathUtils.clamp(this.up + ((this.lit ? 1 : -1) * dt) / RAISE_S, 0, 1);
    this.torch.visible = this.held;
    for (const g of this.glass) {
      g.emissiveIntensity = this.lit ? 6 : 0;
      g.opacity = this.lit ? 1 : 0.35;
    }
    if (!this.held) return;
    for (const f of this.fingers) f.bone.quaternion.copy(f.q);
    if (this.up <= 0) return;
    // the elbow bends first and the arm lifts after it, so the hand comes up close to the body
    const ease = (x: number): number => THREE.MathUtils.smoothstep(x, 0, 1);
    const lift = ease((this.up - 0.25) / 0.75);
    const bend = ease(this.up / 0.7);

    const was = [this.arm, this.fore, this.hand].map((b) => b.quaternion.clone());
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const ahead = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const dip = ease((-pitch - 0.35) / 0.6);
    const at = (k: 'right' | 'down' | 'ahead'): number => THREE.MathUtils.lerp(THREE.MathUtils.lerp(UPPER[k], UPPER_CROUCH[k], crouch), UPPER_DOWN[k], dip);
    const upper = right.clone().multiplyScalar(at('right')).addScaledVector(Y, -at('down')).addScaledVector(ahead, at('ahead')).normalize();
    const elbow = this.arm.getWorldPosition(new THREE.Vector3()).addScaledVector(upper, this.fore.position.length());
    // the beam gives the hand its turn, and the hand gives the forearm its direction: the wrist stays nearly straight
    const beam = aim.clone().sub(elbow).normalize();
    const up = right.clone().cross(beam).normalize();
    const palm = beam.clone().cross(up).multiplyScalar(-Math.cos(PALM_UP)).addScaledVector(up, Math.sin(PALM_UP));
    const handQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(beam, palm.clone().cross(beam), palm));
    handQ.multiply(this.slant);
    const along = new THREE.Vector3(Math.sin(WRIST), Math.cos(WRIST), 0).applyQuaternion(handQ);
    const wrist = elbow.clone().addScaledVector(along, this.hand.position.length());
    placeHand(this.arm, this.fore, this.hand, wrist, handQ, upper);

    [this.arm, this.fore, this.hand].forEach((b, i) => b.quaternion.copy(was[i].slerp(b.quaternion, i === 0 ? lift : bend)));
    this.arm.updateMatrixWorld(true);
  }
}
