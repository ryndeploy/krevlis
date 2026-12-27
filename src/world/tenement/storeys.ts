import type * as THREE from 'three';
import { LEVELS, STAIR, type FloorId } from './plan';

/**
 * The storeys above and below are only seen from the stairs (2026-12-28, less lag). Off the stairs and away from their
 * door, their meshes are left out by layer: the groups stay `visible`, so the lamps in them still count (a changed
 * number of lamps has every shader made again, see zone.ts). In a room south of the east corridor the stairs go too.
 */
const ROUND = 0.8;

export class Storeys {
  private now = '';
  private readonly out = new Map<THREE.Object3D, number>();

  constructor(
    private floors: Partial<Record<FloorId, THREE.Object3D>>,
    private stair: THREE.Object3D | undefined,
  ) {}

  update(eye: THREE.Vector3): void {
    const here = (Object.keys(LEVELS) as FloorId[]).find((f) => eye.y > LEVELS[f] + 0.3 && eye.y < LEVELS[f] + 2.6);
    const onStairs = eye.x < STAIR.x0 + ROUND && eye.x > STAIR.x1 - ROUND && eye.z > STAIR.doorZ - ROUND;
    // a room behind the corridor's south wall: the wall of the corridor's far side is between it and the stairs' door
    const room = here === 'B1' && eye.x < -11.5 && eye.z < 18.9;
    const part = !here || onStairs ? '' : here + (room ? ' room' : '');
    if (part === this.now) return;
    this.now = part;
    for (const [o, mask] of this.out) o.layers.mask = mask;
    this.out.clear();
    if (!part) return;
    for (const f of Object.keys(this.floors) as FloorId[]) if (f !== here) this.leave(this.floors[f]);
    if (room) this.leave(this.stair);
  }

  private leave(g?: THREE.Object3D): void {
    g?.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      this.out.set(o, o.layers.mask);
      o.layers.mask = 0;
    });
  }
}
