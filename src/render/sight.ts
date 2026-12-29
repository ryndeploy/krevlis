import * as THREE from 'three';

/**
 * What no one standing there can see is not drawn (2026-12-26, less lag). The camera only leaves out what is behind it or
 * to its side, not what is behind a wall: in the station's lobby everything upstairs was drawn too. A place gives the
 * part of it the eye is in, and which boxes cannot be seen from that part.
 *
 * Taken out by layer, not by `visible`: the game itself hides and shows things (cells taken, people come and gone) and
 * keeps the say over that. Rays meet the same layers, but what is out of sight is out of reach.
 */
export interface SightRule {
  /** The part the eye is in; null: draw everything. */
  part(eye: THREE.Vector3): string | null;
  /** From that part, is this box out of sight? */
  hidden(part: string, box: THREE.Box3): boolean;
}

export class Sight {
  private now: string | null = null;
  private readonly boxes = new WeakMap<THREE.Object3D, THREE.Box3>();
  private readonly out = new Map<THREE.Object3D, number>();

  /** `moving`: what moves or walks (people, doors, cars that drive), always drawn. */
  constructor(
    private root: THREE.Object3D,
    private rule: SightRule,
    private moving: Set<THREE.Object3D>,
  ) {}

  /** Every frame; it does something only when the eye has gone into another part. */
  update(eye: THREE.Vector3): void {
    const part = this.rule.part(eye);
    if (part === this.now) return;
    this.now = part;
    for (const [o, mask] of this.out) o.layers.mask = mask;
    this.out.clear();
    if (!part) return;
    const look = (o: THREE.Object3D): void => {
      if (this.moving.has(o)) return;
      const m = o as THREE.Mesh;
      if (m.isMesh && !(m as unknown as THREE.SkinnedMesh).isSkinnedMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh) {
        let b = this.boxes.get(o);
        if (!b) {
          m.updateWorldMatrix(true, false);
          m.geometry.boundingBox ?? m.geometry.computeBoundingBox();
          this.boxes.set(o, (b = m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld)));
        }
        if (this.rule.hidden(part, b)) {
          this.out.set(o, o.layers.mask);
          o.layers.mask = 0;
        }
      }
      for (const c of o.children) look(c);
    };
    look(this.root);
  }
}

/**
 * The police station (its own metres, world.ts). The lobby (x 4..-4, z 0..9) is open to the roof and is all that shows
 * through the front glass; every other window is a dark pane nothing shows through. Checked by drawing each mesh in its
 * own colour from a grid of eyes, doors open: nothing left out had a pixel.
 */
export const STATION_SIGHT: SightRule = {
  part(e) {
    const aside = Math.abs(e.x) > 5.6; // well inside, clear of its doorway
    if (e.z < -0.6) return e.y < 3.5 ? 'yard' : null;
    if (e.z < 0.5) return null; // in the doorway
    // the stairs and the foot of them; from the lower half of them no line reaches the front glass (2026-12-29, measured)
    if (Math.abs(e.x) < 2.7 && e.z > 9.2 && e.z < 17.4) return e.y < 4.8 ? 'stairs' : null;
    if (e.y < 3) return aside ? 'room' : 'lobby';
    if (e.y <= 5.7) return null;
    if (Math.abs(e.x) > 6.2) return 'upRoom'; // clear of the rail, the lobby is no longer seen
    // the yard's cars show over the rail and through the front glass, but not from the far sides of the landing nor from
    // the back of it (2026-12-29, measured: they were 44 draws nobody saw)
    return Math.abs(e.x) > 5.4 || (Math.abs(e.x) > 4.1 && e.z > 14.1) ? 'upSide' : 'up';
  },
  hidden(part, b) {
    const beside = b.min.x > 4.2 || b.max.x < -4.2;
    const outside = b.max.z < -0.2 && (b.min.x > 4.5 || b.max.x < -4.5 || b.max.y < 0.2); // a lamp shows through two doors
    const up = b.min.y > 4.9 && b.min.z > 0.2;
    const down = b.max.y < 4.95 && b.min.z > 0.2;
    if (part === 'stairs') return b.max.z < -0.2;
    if (part === 'room') return up || outside;
    if (part === 'upRoom') return b.max.z < -0.2 || b.max.y < 4.95;
    if (part === 'lobby') return up && beside && b.max.y < 6.9;
    if (part === 'upSide' && b.max.z < -0.2) return true;
    if (part === 'up' || part === 'upSide') return down && (b.min.x > 7.5 || b.max.x < -7.5); // down over the rail, through a lobby door
    return (up || down) && beside; // the yard
  },
};
