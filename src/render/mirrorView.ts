import * as THREE from 'three';

/** The view may be this much wider than the screen: a glass drawn every other frame is still whole when the head turns. */
const SPARE = 1.15;

/**
 * For a flat mirror (Reflector) of w by h metres. Its picture is the whole view as seen from behind the glass, of which
 * the glass shows a small part: Aaron's face in the bathroom was some forty pixels of it, a blur (2026-12-27, user).
 * This narrows the view to the glass, so that all of the picture is what is in it, and nothing beside it is drawn.
 * Call it with the player's camera just before the mirror is drawn; what it returns puts the camera back.
 */
export function narrowTo(mesh: THREE.Object3D, w: number, h: number): (camera: THREE.Camera) => () => void {
  const seenAs = new THREE.Matrix4();
  const part = new THREE.Matrix4();
  const plain = new THREE.Matrix4();
  const corner = new THREE.Vector4();
  return (camera) => {
    plain.copy(camera.projectionMatrix);
    const back = (): void => void camera.projectionMatrix.copy(plain);
    const lo = [Infinity, Infinity];
    const hi = [-Infinity, -Infinity];
    seenAs.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      corner.set((sx * w) / 2, (sy * h) / 2, 0, 1).applyMatrix4(seenAs);
      if (corner.w < 0.02) return back; // part of it is behind him: the whole view, as it was
      [corner.x / corner.w, corner.y / corner.w].forEach((v, i) => {
        lo[i] = Math.min(lo[i], v);
        hi[i] = Math.max(hi[i], v);
      });
    }
    const [x0, y0] = lo.map((v) => Math.max(-SPARE, v - 0.01));
    const [x1, y1] = hi.map((v) => Math.min(SPARE, v + 0.01));
    if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return back;
    const kx = 2 / (x1 - x0);
    const ky = 2 / (y1 - y0);
    // Reflector itself turns the view left to right, and with it this part of it
    camera.projectionMatrix.premultiply(part.set(kx, 0, 0, (-kx * (x0 + x1)) / 2, 0, ky, 0, (-ky * (y0 + y1)) / 2, 0, 0, 1, 0, 0, 0, 0, 1));
    return back;
  };
}
