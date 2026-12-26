import * as THREE from 'three';
import { nextPaint, showProgress } from './loadProgress';

/**
 * GPU warm-up before the first frame: upload every texture and compile every material now, so the
 * first time a model comes into view does not stall the game. Shows its progress (textures n / total,
 * then shaders) and yields to the browser every few textures so that line actually paints.
 *
 * A shader is made for its circumstances: how many lamps shine, the fog, the picture it is drawn into. They are made
 * here as the game will use them, place by place (`world`), into a target like the game's. Until 2026-12-24 they were
 * made with every place's lamps on at once and for the screen itself: none was ever used, and the first step into
 * each place stopped the game for a second or more while they were made again.
 */
export async function warmUp(
  scene: THREE.Scene,
  r: THREE.WebGLRenderer,
  camera: THREE.Camera,
  world?: { zones: Record<string, { L: { root: THREE.Object3D }; update(dt: number, t: number, eye: THREE.Vector3): void }>; show(id: never): unknown },
  /** These places only. One by its name: made ready while the game runs (behind a dark picture), no loading screen. */
  only?: string | string[],
): Promise<void> {
  try {
    const textures = new Set<THREE.Texture>();
    const quiet = typeof only === 'string';
    const wanted = (id: string) => !only || (quiet ? id === only : only.includes(id));
    const left = new Set(Object.entries(world?.zones ?? {}).filter(([id]) => !wanted(id)).map(([, z]) => z.L.root));
    const each = (o: THREE.Object3D, fn: (o: THREE.Object3D) => void) => {
      if (left.has(o)) return;
      fn(o);
      for (const c of o.children) each(c, fn);
    };
    each(scene, (o) => {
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
        if (!quiet) showProgress('textures', i + 1, list.length);
        await nextPaint();
        last = performance.now();
      }
    }
    if (!quiet) showProgress('shaders');
    await nextPaint();
    const target = new THREE.WebGLRenderTarget(16, 9, { type: THREE.HalfFloatType });
    const places = Object.entries(world?.zones ?? {}).filter(([, z]) => z.L.root.children.length > 0);
    /** Runs `fn` with this place alone in the scene, shown as the game shows it. */
    const alone = <T>(i: number, fn: () => T): T => {
      const away = places.filter((_, k) => k !== i).map(([, z]) => ({ root: z.L.root, parent: z.L.root.parent }));
      if (places.length) {
        world!.show(places[i][0] as never);
        places[i][1].update(0, 0, camera.getWorldPosition(new THREE.Vector3())); // the storeys and lamps in use
      }
      for (const a of away) a.root.removeFromParent();
      r.setRenderTarget(target);
      try {
        return fn();
      } finally {
        r.setRenderTarget(null);
        for (const a of away) a.parent?.add(a.root);
      }
    };
    const turns = places.length ? places.map((_, i) => i).filter((i) => wanted(places[i][0])) : [0];
    await Promise.all(turns.map((i) => alone(i, () => r.compileAsync(scene, camera))));
    for (const i of turns) {
      // everything drawn once, also what is behind him: the shadows' own shaders, and every mesh is on the card
      alone(i, () => {
        const culled: THREE.Object3D[] = [];
        scene.traverseVisible((o) => void (o.frustumCulled && culled.push(o)));
        for (const o of culled) o.frustumCulled = false;
        r.render(scene, camera);
        for (const o of culled) o.frustumCulled = true;
      });
      await nextPaint();
    }
    target.dispose();
  } catch (e) {
    console.warn('[warm-up] skipped', e);
  }
}
