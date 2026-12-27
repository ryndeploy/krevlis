import * as THREE from 'three';
import { audio } from '../../systems/audio';
import { makeStranger, TALL } from '../../game/stranger';
import type { ChapterHost } from './chapter';

/** Where the head is in the picture, from its middle (m): it hangs to one side. */
const HEAD = { x: -0.15, y: TALL / 2 - 0.18 };
/** Cosine of the angle within which the mirror counts as looked at (about 13 degrees). */
const SEEN = 0.972;

/**
 * CHAPTER 02's frights (2026-12-27, approved by the user): the somebody of CHAPTER 01's mirror again, on the stairs
 * (ACT 01), in Ellis's back seat (ACT 01) and in the basement (ACT 04); the door in ACT 03 is only a door. Each comes
 * once in a game (a flag in the save), never while anyone speaks, and nobody says a word about it.
 *
 * No more than three changes of light in a second, so that none of them is a strobe.
 */
export class Scares {
  readonly figure: THREE.Mesh;
  /** What the torch gives, 0..1: it goes with the lamps. */
  torch = 1;
  private own: { dispose(): void }[] = [];

  constructor(
    private host: ChapterHost,
    private glitch: (amount: number, ms: number) => void,
  ) {
    this.figure = makeStranger((x) => (this.own.push(x), x));
    host.world.scene.add(this.figure);
  }

  /** How far the traces of hair and cloth show in its black: hardly, against a lit wall. */
  private black(lift: number): void {
    (this.figure.material as THREE.MeshBasicMaterial).color.setScalar(lift);
  }

  /** On the floor at (x, z), turned to him. */
  private put(x: number, floor: number, z: number): void {
    const eye = this.host.player.camera.position;
    this.figure.position.set(x, floor + TALL / 2, z);
    this.figure.rotation.y = Math.atan2(eye.x - x, eye.z - z);
  }

  /** The whole picture gone, or back: every lamp there is. */
  private dark(on: boolean): void {
    void this.host.fade(on ? 0 : 1, true);
  }

  /** Points his eyes at a spot at once (in the dark, where it is not seen). */
  private aim(x: number, y: number, z: number): void {
    const p = this.host.player;
    const eye = p.camera.position;
    p.yaw = Math.atan2(eye.x - x, eye.z - z);
    p.pitch = Math.atan2(y - eye.y, Math.hypot(x - eye.x, z - eye.z));
  }

  /** The landing's light fails and comes back; it stands on the landing below; it fails again, and there is nobody. */
  async stairs(x: number, floor: number, z: number): Promise<void> {
    const h = this.host;
    await h.run(async () => {
      audio.buzz(1);
      this.dark(true);
      await h.wait(90);
      this.dark(false);
      await h.wait(330);
      audio.relay(0.7);
      this.dark(true);
      this.aim(x, floor + 1.35, z);
      this.put(x, floor, z);
      this.black(0.9);
      await h.wait(800);
      this.figure.visible = true;
      this.dark(false);
      audio.scare();
      this.glitch(0.7, 160);
      await h.wait(640);
      this.glitch(1.1, 200);
      this.dark(true);
      this.figure.visible = false;
      await h.wait(220);
      this.dark(false);
      audio.buzz(0.6);
      await h.wait(350);
    });
  }

  /**
   * In the back seat, in the inside mirror and nowhere else, until he has looked at it. No blow: a low note under the
   * heater, and the next time he looks the seat is empty. Resolves true once it was seen.
   */
  async backSeat(going: () => boolean): Promise<boolean> {
    const h = this.host;
    const ride = h.world.ride;
    // the mirror shows a strip some 20 cm high back there: small and low enough that the head's outline is in it
    const k = 0.72;
    this.figure.scale.setScalar(k);
    this.figure.rotation.y = 0;
    this.figure.position.set(0.02 - HEAD.x * k, 1.135 - HEAD.y * k, 1.2);
    this.black(4);
    ride.behind(this.figure);
    audio.seatCreak();
    let held = 0;
    const to = new THREE.Vector3();
    try {
      while (going()) {
        await h.wait(50);
        to.copy(ride.mirror).sub(h.player.camera.position).normalize();
        held = !h.dialogue.busy && to.dot(h.player.forward()) > SEEN ? held + 0.05 : 0;
        if (held < 0.4) continue;
        audio.under();
        await h.wait(1500);
        this.glitch(0.45, 140);
        return true;
      }
      return false;
    } finally {
      ride.behind(null);
      this.figure.scale.setScalar(1);
    }
  }

  /**
   * The corridor's lamps go out one after another, from its far end up to him. In the last one, coming back for a
   * moment, it is right before him. Then the lamps are on as if nothing had been.
   * `lamps` from the far end to the near one: `set(i, 0..1)`.
   */
  async corridor(lamps: number, set: (i: number, k: number) => void, floor: number): Promise<void> {
    const h = this.host;
    const p = h.player;
    await h.run(async () => {
      for (let i = 0; i < lamps; i++) {
        set(i, 0);
        audio.relay(0.25 + (0.75 * (i + 1)) / lamps);
        await h.wait(i < lamps - 4 ? 170 : 340);
      }
      this.torch = 0;
      this.dark(true);
      await h.wait(1300);
      const [fx, fz] = [-Math.sin(p.yaw), -Math.cos(p.yaw)];
      p.pitch = 0.02;
      const at = (d: number) => this.put(p.pos.x + fx * d, floor, p.pos.y + fz * d);
      at(1.5);
      this.black(1.8);
      for (const i of [lamps - 1, lamps - 2, lamps - 3]) set(i, 1);
      this.figure.visible = true;
      this.dark(false);
      audio.scare(1.35);
      this.glitch(1, 220);
      for (let i = 1; i <= 12; i++) {
        await h.wait(16);
        at(1.5 - 0.65 * (i / 12) ** 2);
      }
      await h.wait(560);
      this.glitch(1.4, 260);
      this.dark(true);
      this.figure.visible = false;
      await h.wait(900);
      for (let i = 0; i < lamps; i++) set(i, 1);
      this.torch = 1;
      this.dark(false);
      audio.buzz(0.8);
      await h.wait(500);
    });
  }

  private inWindow = false;
  private seen = 0;
  private fading = 0;

  /**
   * Somebody at a lit window, seen from across a yard. Gone when he has looked away, or before he is near enough to
   * see who. Call every frame with where it stands; true once it is over.
   */
  window(dt: number, x: number, floor: number, z: number): boolean {
    const p = this.host.player;
    const m = this.figure.material as THREE.MeshBasicMaterial;
    const far = Math.hypot(x - p.pos.x, z - p.pos.y);
    const dot = (-Math.sin(p.yaw) * (x - p.pos.x) - Math.cos(p.yaw) * (z - p.pos.y)) / far;
    if (!this.inWindow) {
      // it is there before he looks, never coming into view under his eyes
      if (far < 9 || dot > 0.55) return false;
      this.inWindow = true;
      this.seen = this.fading = 0;
      this.black(0.6);
      this.figure.visible = true;
    }
    this.put(x, floor, z);
    if (dot > 0.86) this.seen += dt;
    if (far < 7.8 || this.fading > 0) this.fading += dt;
    m.opacity = Math.max(0, 1 - this.fading / 0.5);
    if (this.fading < 0.5 && !(this.seen > 0.7 && dot < 0.3)) return false;
    this.leaveWindow();
    return true;
  }

  leaveWindow(): void {
    if (!this.inWindow) return;
    this.inWindow = false;
    this.figure.visible = false;
    (this.figure.material as THREE.MeshBasicMaterial).opacity = 1;
  }

  dispose(): void {
    this.figure.removeFromParent();
    for (const o of this.own) o.dispose();
  }
}
