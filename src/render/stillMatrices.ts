import * as THREE from 'three';

/**
 * Places worked out only for what has moved (2026-12-30, less lag). three.js works out the place of every object in the
 * scene again on every frame, the walls and the hidden places too: some 2000 of them, up to a third of a frame's work.
 * Here an object's own place is put together again only when its position, turn or size is another than last time, and
 * its place in the world only when that, its parent, or its parent's place in the world has changed. The numbers are
 * the same ones.
 *
 * What it asks: move things by position, quaternion/rotation and scale (as all of the game does), not by writing into
 * `matrix` of an object that keeps `matrixAutoUpdate`.
 */
class Last {
  /** Goes up each time the object's place in the world is worked out; its children compare. */
  version = 0;
  parent: THREE.Object3D | null = null;
  parentVersion = -1;
  px = NaN; // never equal: the first time always counts as moved
  py = 0;
  pz = 0;
  qx = 0;
  qy = 0;
  qz = 0;
  qw = 0;
  sx = 0;
  sy = 0;
  sz = 0;
}

type Node = THREE.Object3D & { lastPlace?: Last; pivot?: THREE.Vector3 | null };

const lastOf = (o: Node): Last => (o.lastPlace ??= new Last());

/** The place in the world, if it is due. True: it was. */
function place(o: Node, force: boolean): boolean {
  const l = lastOf(o);
  const parent = o.parent as Node | null;
  const pv = parent ? lastOf(parent).version : -1;
  if (!o.matrixWorldNeedsUpdate && !force && o.matrixAutoUpdate && l.parent === parent && l.parentVersion === pv) return false;
  if (o.matrixWorldAutoUpdate) {
    if (parent) o.matrixWorld.multiplyMatrices(parent.matrixWorld, o.matrix);
    else o.matrixWorld.copy(o.matrix);
  }
  o.matrixWorldNeedsUpdate = false;
  l.parent = parent;
  l.parentVersion = pv;
  l.version++;
  return true;
}

let done = false;

export function stillMatrices(): void {
  if (done) return;
  done = true;
  const P = THREE.Object3D.prototype as unknown as {
    updateMatrix(this: Node): void;
    updateMatrixWorld(this: Node, force?: boolean): void;
    updateWorldMatrix(this: Node, parents: boolean, children: boolean, force?: boolean): void;
  };
  const compose = P.updateMatrix;

  P.updateMatrix = function () {
    const l = lastOf(this);
    const p = this.position;
    const q = this.quaternion;
    const s = this.scale;
    if (
      l.px === p.x && l.py === p.y && l.pz === p.z &&
      l.qx === q.x && l.qy === q.y && l.qz === q.z && l.qw === q.w &&
      l.sx === s.x && l.sy === s.y && l.sz === s.z && !this.pivot
    ) return;
    l.px = p.x;
    l.py = p.y;
    l.pz = p.z;
    l.qx = q.x;
    l.qy = q.y;
    l.qz = q.z;
    l.qw = q.w;
    l.sx = s.x;
    l.sy = s.y;
    l.sz = s.z;
    compose.call(this); // sets matrixWorldNeedsUpdate
  };

  P.updateMatrixWorld = function (force = false) {
    if (this.matrixAutoUpdate) this.updateMatrix();
    const moved = place(this, force);
    const c = this.children;
    for (let i = 0, n = c.length; i < n; i++) c[i].updateMatrixWorld(moved);
  };

  P.updateWorldMatrix = function (parents, children, force = false) {
    if (parents && this.parent) this.parent.updateWorldMatrix(true, false);
    if (this.matrixAutoUpdate) this.updateMatrix();
    const moved = place(this, force);
    if (!children) return;
    const c = this.children;
    for (let i = 0, n = c.length; i < n; i++) (c[i] as unknown as typeof P & Node).updateWorldMatrix(false, true, moved);
  };
}
