import * as THREE from 'three';
import { audio } from '../../systems/audio';
import { makeStranger, TALL } from '../../game/stranger';
import type { ChapterHost } from './chapter';

/** Where the head is in the picture, from its middle (m): it hangs to one side. */
const HEAD = { x: -0.15, y: TALL / 2 - 0.18 };
/** Cosine of the angle within which the mirror counts as looked at (about 13 degrees). */
const SEEN = 0.972;

/**
 * CHAPTER 02's frights (2026-12-27, approved by the user). The somebody of CHAPTER 01's mirror is seen in mirrors and
 * nowhere else: here only in Ellis's back seat (ACT 01). The user had it taken off the stairs, the mill's window and the
 * basement, so that the game is not one of ghosts. In the basement (ACT 04) only the lamps fail. Each comes once in a
 * game (a flag in the save), never while anyone speaks, and nobody says a word about it.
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

  /** The whole picture gone, or back: every lamp there is. */
  private dark(on: boolean): void {
    void this.host.fade(on ? 0 : 1, true);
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
   * The corridor's lamps go out one after another, from its far end up to him, and then his torch. He stands in the
   * dark, and nothing comes. Then the lamps are on as if nothing had been.
   * `lamps` from the far end to the near one: `set(i, 0..1)`.
   */
  async corridor(lamps: number, set: (i: number, k: number) => void): Promise<void> {
    const h = this.host;
    await h.run(async () => {
      for (let i = 0; i < lamps; i++) {
        set(i, 0);
        audio.relay(0.25 + (0.75 * (i + 1)) / lamps);
        await h.wait(i < lamps - 4 ? 170 : 340);
      }
      this.torch = 0;
      this.dark(true);
      await h.wait(2600);
      for (let i = 0; i < lamps; i++) set(i, 1);
      this.torch = 1;
      this.dark(false);
      audio.buzz(0.8);
      await h.wait(500);
    });
  }

  dispose(): void {
    this.figure.removeFromParent();
    for (const o of this.own) o.dispose();
  }
}
