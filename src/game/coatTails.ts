import * as THREE from 'three';

/** Skirt bones (humanoit-test/mid/make_coat.mjs), round the body from his front left: which leg, and which side of it. */
const TAILS = [
  { id: 'FL', leg: 'Left', side: 'front' },
  { id: 'SL', leg: 'Left', side: 'out' },
  { id: 'BL', leg: 'Left', side: 'back' },
  { id: 'BR', leg: 'Right', side: 'back' },
  { id: 'SR', leg: 'Right', side: 'out' },
  { id: 'FR', leg: 'Right', side: 'front' },
] as const;

/** How fast the cloth swings by itself, radians a second (a hem 0.36 m under the hip, heavy wool). */
const SWING = 8.5;
/** Damping against the body, and against the still air: the air makes the hem trail while he walks. */
const DAMP = 2.2;
const AIR = 2.2;
/** Longest step of the simulation, s: slow frames are cut up, so it moves the same at any frame rate. */
const STEP = 1 / 90;
/** The cloth stays this far from the thigh's middle line, m: at the hip and at the knee. */
const CLEAR = { front: [0.158, 0.126], back: [0.13, 0.1], out: [0.1, 0.095] };
/** The same for the tail's upper end: in a crouch the folded hip would swallow it. */
const CLEAR_TOP = { front: 0.145, back: 0.11, out: 0.09 };
/** More room as the thigh comes up to level: the cloth between two tails cuts its corner. */
const CLEAR_UP = { front: 0.03, back: 0, out: 0.06 };
/** Farthest a tail swings from hanging, radians: a slow frame must not throw the cloth up like a wing. */
const REACH = { front: 1.75, back: 0.6, out: 0.95 };
/** Where along a tail it is held off the leg. */
const SAMPLES = [0.45, 0.72, 1];
/** A side tail goes along with the front one by this much (a raised thigh lifts the cloth beside it). */
const FOLLOW = 0.8;
/** … and at once by this much, or the thigh would come out between them. */
const DRAG = 0.65;
/** … and it stays between the front and the back tail, give or take this much, m. */
const BETWEEN = 0.04;

const X = new THREE.Vector3(1, 0, 0);

interface Tail {
  bone: THREE.Object3D;
  side: 'front' | 'out' | 'back';
  sign: number;
  thigh: THREE.Object3D;
  knee: THREE.Object3D;
  /** The bone's own place on the hips. */
  home: THREE.Vector3;
  /** From the bone to the hem, in the rest pose (the body's own axes). */
  rest: THREE.Vector3;
  len: number;
  /** The front and the back tail on the same side. */
  front: number;
  back: number;
  root: THREE.Vector3;
  was: THREE.Vector3;
  tip: THREE.Vector3;
  vel: THREE.Vector3;
}

/**
 * The skirt of Aaron's coat: six bones on the hips that hang straight down by themselves, trail a little behind
 * when he walks, swing out when he stops, and are pushed aside by the thighs.
 */
export class CoatTails {
  private tails: Tail[];
  private hips: THREE.Object3D;
  private fresh = true;
  private readonly want = new THREE.Vector3();
  private readonly hang = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private readonly n = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly u = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly down = new THREE.Vector3();
  private readonly body = new THREE.Quaternion();
  private readonly q = new THREE.Quaternion();
  private readonly inv = new THREE.Quaternion();

  constructor(model: THREE.Object3D, bone: (n: string) => THREE.Object3D) {
    this.hips = bone('Hips');
    this.tails = TAILS.map((t) => {
      const b = model.getObjectByName(`coat${t.id}`);
      const tip = b?.userData.tip as number[] | undefined;
      if (!b || !tip) throw new Error(`no coat bone ${t.id}`);
      const rest = new THREE.Vector3().fromArray(tip);
      return {
        bone: b,
        side: t.side,
        sign: t.leg === 'Left' ? 1 : -1,
        thigh: bone(`${t.leg}UpLeg`),
        knee: bone(`${t.leg}Leg`),
        home: b.position.clone(),
        rest,
        len: rest.length(),
        front: t.leg === 'Left' ? 0 : 5,
        back: t.leg === 'Left' ? 2 : 3,
        root: new THREE.Vector3(),
        was: new THREE.Vector3(),
        tip: new THREE.Vector3(),
        vel: new THREE.Vector3(),
      };
    });
  }

  /** Hangs still at the next update (the body was placed somewhere else). */
  reset(): void {
    this.fresh = true;
  }

  /** After the body is posed and in place. body: which way it stands (upright, whatever the hips do). */
  update(dt: number, body: THREE.Quaternion): void {
    this.body.copy(body);
    this.right.copy(X).applyQuaternion(body);
    for (const t of this.tails) {
      t.was.copy(t.root);
      this.hips.localToWorld(t.root.copy(t.home));
      this.legAxis(t);
      const off = this.at.copy(t.root).sub(this.b).addScaledVector(this.u, -Math.max(0, this.at.dot(this.u))).dot(this.n);
      const need = CLEAR_TOP[t.side] + CLEAR_UP[t.side] * THREE.MathUtils.clamp(1 + this.u.y, 0, 1);
      if (off < need) t.root.addScaledVector(this.n, need - off);
    }
    if (this.fresh || dt <= 0) {
      for (const t of this.tails) {
        t.was.copy(t.root);
        t.tip.copy(t.rest).applyQuaternion(body).add(t.root);
        t.vel.set(0, 0, 0);
        this.clear(t, t.root);
      }
      this.fresh = false;
    } else {
      const span = Math.min(dt, 0.1);
      const steps = Math.ceil(span / STEP);
      const h = span / steps;
      for (let i = 1; i <= steps; i++) for (const t of this.tails) this.step(t, i / steps, h, span, body);
    }
    // each bone turns from its rest line to where its hem is now
    this.hips.getWorldQuaternion(this.inv).invert();
    for (const t of this.tails) {
      this.want.copy(t.rest).applyQuaternion(body).normalize();
      this.at.copy(t.tip).sub(t.root).normalize();
      this.q.setFromUnitVectors(this.want, this.at).multiply(body);
      t.bone.position.copy(this.hips.worldToLocal(this.want.copy(t.root)));
      t.bone.quaternion.copy(this.inv).multiply(this.q);
      t.bone.updateMatrixWorld(true);
    }
  }

  private step(t: Tail, k: number, h: number, span: number, body: THREE.Quaternion): void {
    const root = this.a.lerpVectors(t.was, t.root, k);
    this.hang.copy(t.rest).applyQuaternion(body);
    if (t.side === 'out') {
      const f = this.tails[t.front];
      this.want.copy(f.rest).applyQuaternion(body);
      this.hang.addScaledVector(this.at.copy(f.tip).sub(f.root).sub(this.want), FOLLOW);
    }
    this.hang.add(root);
    const v = t.vel;
    v.addScaledVector(this.want.copy(this.hang).sub(t.tip), SWING * SWING * h);
    v.addScaledVector(this.want.copy(t.root).sub(t.was).divideScalar(span).sub(v), Math.min(1, DAMP * h));
    v.multiplyScalar(1 / (1 + AIR * h));
    t.tip.addScaledVector(v, h);
    if (t.side === 'out') {
      const f = this.tails[t.front];
      const swung = this.n.copy(f.tip).sub(f.root).sub(this.want.copy(f.rest).applyQuaternion(body));
      const far = swung.length();
      if (far > 0.01) {
        swung.divideScalar(far);
        const own = this.at.copy(t.tip).sub(root).sub(this.want.copy(t.rest).applyQuaternion(body)).dot(swung);
        if (own < far * DRAG) t.tip.addScaledVector(swung, far * DRAG - own);
      }
      const ahead = this.n.set(0, 0, 1).applyQuaternion(body);
      const swing = (x: Tail, from: THREE.Vector3): number => this.at.copy(x.tip).sub(from).sub(this.want.copy(x.rest).applyQuaternion(body)).dot(ahead);
      const b = this.tails[t.back];
      const [sf, sb, s] = [swing(f, f.root), swing(b, b.root), swing(t, root)];
      const most = Math.max((sf + sb) / 2 + BETWEEN, sf * DRAG);
      const over = s > most ? most - s : Math.max(0, (sf + sb) / 2 - BETWEEN - s);
      if (over !== 0) {
        t.tip.addScaledVector(ahead, over);
        const run = t.vel.dot(ahead);
        if (run * over < 0) t.vel.addScaledVector(ahead, -run * 0.5);
      }
    }
    this.clear(t, root);
  }

  /** The thigh of a tail: b its hip, u along it, n toward the cloth. Returns its length. */
  private legAxis(t: Tail): number {
    const { n, b, u } = this;
    t.thigh.getWorldPosition(b);
    t.knee.getWorldPosition(u).sub(b);
    const long = u.length();
    u.divideScalar(long);
    if (t.side === 'out') n.copy(this.right).addScaledVector(u, -u.dot(this.right)).normalize().multiplyScalar(t.sign);
    else {
      n.crossVectors(u, this.right).normalize(); // the front of the thigh; its top when he crouches
      if (t.side === 'back') n.negate();
    }
    return long;
  }

  /** Keeps the tail its length and out of the leg. */
  private clear(t: Tail, root: THREE.Vector3): void {
    const { at, n, b, u } = this;
    const long = this.legAxis(t);
    const [hip, knee] = CLEAR[t.side];
    const raised = CLEAR_UP[t.side] * THREE.MathUtils.clamp(1 + u.y, 0, 1);
    // over a raised thigh the front lies along it, wherever the knee points
    if (t.side === 'front') {
      const lie = THREE.MathUtils.smoothstep(1 + u.y, 0.15, 0.6);
      if (lie > 0) {
        const across = this.down.crossVectors(n, u);
        t.tip.addScaledVector(across, -lie * at.copy(t.tip).sub(b).dot(across));
      }
    }
    for (const s of SAMPLES) {
      at.lerpVectors(root, t.tip, s).sub(b);
      const along = THREE.MathUtils.clamp(at.dot(u) / long, 0, 1);
      const off = at.addScaledVector(u, -along * long).dot(n);
      const need = hip + (knee - hip) * along + raised;
      if (off >= need) continue;
      t.tip.addScaledVector(n, (need - off) / s);
      const into = t.vel.dot(n);
      if (into < 0) t.vel.addScaledVector(n, -into);
    }
    at.copy(t.tip).sub(root).normalize();
    const down = this.down.copy(t.rest).applyQuaternion(this.body).normalize();
    const angle = at.angleTo(down);
    const reach = REACH[t.side];
    if (angle > reach) {
      at.multiplyScalar(Math.sin(reach)).addScaledVector(down, Math.sin(angle - reach)).normalize();
      t.vel.multiplyScalar(0.5);
    }
    t.tip.copy(root).addScaledVector(at, t.len);
  }
}
