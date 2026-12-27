import * as THREE from 'three';
import type { Collider } from '../../game/types';

/** The bathroom door's hinge, in the flat as widened (m); open, the leaf stands square to the wall, along +x. */
const HINGE = { x: -8, z: 2.525 };
const WIDE = 0.78;
/** Turned this far it is a hand's breadth from shut. */
const AJAR = -1.3;

/**
 * 307's bathroom door (2026-12-27, approved by the user). It has stood open since he came in. Back from the bedroom he
 * finds it all but shut; as he comes up to it, it opens again by itself, slowly. Once a game (flag `bathDoor`).
 */
export class BathDoor {
  readonly leaf = new THREE.Group();
  private k = 0; // 0 open .. 1 ajar
  private to = 0;
  private readonly wall: Collider | undefined;
  private readonly open: Collider | undefined;

  constructor(
    file: THREE.Object3D,
    colliders: Collider[],
  ) {
    this.leaf.name = 'DOOR_BATH';
    this.leaf.position.set(HINGE.x, 0, HINGE.z);
    file.add(this.leaf);
    file.updateWorldMatrix(true, true);
    const parts: THREE.Object3D[] = [];
    file.traverse((o) => void (/^bath_door_/.test(o.name) && parts.push(o)));
    for (const o of parts) this.leaf.attach(o);
    this.wall = colliders.find((c) => Math.abs(c.minX - HINGE.x) < 0.03 && Math.abs(c.maxX - HINGE.x - WIDE) < 0.03 && Math.abs(c.minZ - 2.5) < 0.03 && c.maxZ < 2.6);
    this.open = this.wall && { ...this.wall };
  }

  get ajar(): boolean {
    return this.to === 1;
  }

  /** Nearly shut, at once: only while he cannot see it. */
  shut(): void {
    this.k = this.to = 1;
    this.turn();
    // across the doorway
    if (this.wall) Object.assign(this.wall, { minX: HINGE.x - 0.04, maxX: HINGE.x + 0.17, minZ: 2.5, maxZ: 3.29 });
  }

  /** Open again; `now` without being seen or heard to. */
  swing(now = false): void {
    this.to = 0;
    if (now) this.k = 0;
    this.turn();
    // nothing to walk into while it moves
    if (this.wall && this.open) Object.assign(this.wall, this.open, now ? {} : { maxX: this.open.minX + 0.02 });
  }

  update(dt: number, him: THREE.Vector2): void {
    if (this.k !== this.to) {
      this.k = Math.max(0, this.k - dt / 1.7);
      this.turn();
      return;
    }
    // the open leaf stops him again once he is clear of it
    if (this.k === 0 && this.wall && this.open && this.wall.maxX !== this.open.maxX && (Math.abs(him.y - HINGE.z) > 0.45 || him.x > this.open.maxX + 0.4 || him.x < this.open.minX - 0.4)) Object.assign(this.wall, this.open);
  }

  private turn(): void {
    const e = this.k * this.k * (3 - 2 * this.k);
    this.leaf.rotation.y = AJAR * e;
  }
}
