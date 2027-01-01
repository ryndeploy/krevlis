import * as THREE from 'three';

/** Spare room around each box, m. */
const SPARE = 0.05;

let done = false;

/**
 * What is beside or behind the camera is left out by its box too, not by its ball alone (2027-01-02, less lag).
 * three.js asks only whether the ball around a mesh is in view. Many things joined into one mesh, a whole side of the
 * tenement, have a ball 30 m wide: with his back to the building half of it was drawn all the same (63 of 121 draws on
 * the street had no pixel). The box lies along the mesh's own axes and holds all of it, so nothing in view is missed.
 * It counts for every camera: the eye, the mirrors, the lamps' shadows.
 *
 * Bodies and instanced things keep the ball: their box is not where they are.
 */
export function tightView(): void {
  if (done) return;
  done = true;
  const P = THREE.Mesh.prototype as unknown as { intersectsFrustum(this: THREE.Mesh, f: THREE.Frustum): boolean };
  const ball = P.intersectsFrustum;
  P.intersectsFrustum = function (f) {
    if (!ball.call(this, f)) return false;
    const own = this as unknown as { isSkinnedMesh?: boolean; isInstancedMesh?: boolean; isBatchedMesh?: boolean };
    if (own.isSkinnedMesh || own.isInstancedMesh || own.isBatchedMesh || this.morphTargetInfluences || !f.planes) return true;
    const g = this.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    const e = this.matrixWorld.elements;
    const hx = (max.x - min.x) / 2;
    const hy = (max.y - min.y) / 2;
    const hz = (max.z - min.z) / 2;
    const mx = min.x + hx;
    const my = min.y + hy;
    const mz = min.z + hz;
    const cx = e[0] * mx + e[4] * my + e[8] * mz + e[12];
    const cy = e[1] * mx + e[5] * my + e[9] * mz + e[13];
    const cz = e[2] * mx + e[6] * my + e[10] * mz + e[14];
    for (const p of f.planes) {
      const n = p.normal;
      const reach =
        Math.abs(n.x * e[0] + n.y * e[1] + n.z * e[2]) * hx +
        Math.abs(n.x * e[4] + n.y * e[5] + n.z * e[6]) * hy +
        Math.abs(n.x * e[8] + n.y * e[9] + n.z * e[10]) * hz;
      if (n.x * cx + n.y * cy + n.z * cz + p.constant + reach < -SPARE) return false;
    }
    return true;
  };
}
