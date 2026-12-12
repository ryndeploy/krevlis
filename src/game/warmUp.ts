import * as THREE from 'three';
import { nextPaint, showProgress } from './loadProgress';

/**
 * GPU warm-up before the first frame: upload every texture and compile every material now, so the
 * first time a model comes into view does not stall the game. Shows its progress (textures n / total,
 * then shaders) and yields to the browser every few textures so that line actually paints.
 */
export async function warmUp(scene: THREE.Scene, r: THREE.WebGLRenderer, camera: THREE.Camera): Promise<void> {
  try {
    const textures = new Set<THREE.Texture>();
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        for (const v of Object.values(mat)) if (v instanceof THREE.Texture) textures.add(v);
      }
    });
    const list = [...textures];
    let last = performance.now();
    for (let i = 0; i < list.length; i++) {
      r.initTexture(list[i]);
      // repaint at most every ~50 ms: often enough to move, rarely enough not to slow the upload
      if (performance.now() - last > 50 || i === list.length - 1) {
        showProgress('textures', i + 1, list.length);
        await nextPaint();
        last = performance.now();
      }
    }
    showProgress('shaders');
    await nextPaint();
    await r.compileAsync(scene, camera);
  } catch (e) {
    console.warn('[warm-up] skipped', e);
  }
}
