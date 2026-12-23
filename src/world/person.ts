import * as THREE from 'three';
import { loadModel } from '../game/assets';
import type { LevelBuilder } from '../game/level';

/**
 * Puts a real person (a skinned model with one looping clip, made on Aaron's skeleton) in place of a stand-in figure
 * (kit.ts `figure`). The figure's group keeps its place, turn and visibility, so whoever moves or hides it need not
 * know; if the file does not load, the stand-in stays. Returns the clip's step.
 * `attendAt`: the second of the clip in which the person looks up; while `stand.userData.attend` is set they are held
 * in that pose (someone has come up to them), eased in and out over half a second.
 */
export function dressPerson(L: LevelBuilder, stand: THREE.Group, file: string, attendAt?: number): (dt: number) => void {
  let mixer: THREE.AnimationMixer | null = null;
  let work: THREE.AnimationAction | null = null;
  let attend: THREE.AnimationAction | null = null;
  let share = 0;
  void loadModel(file)
    .then((gltf) => {
      const body = gltf.scene;
      body.rotation.y = Math.PI; // the models face +z, the figures -z
      body.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (!m.isMesh) return;
        m.castShadow = L.castShadows;
        m.receiveShadow = true;
        m.frustumCulled = true;
        L.track(m.geometry);
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
          L.track(mat);
          for (const v of Object.values(mat)) if (v instanceof THREE.Texture) L.track(v);
        }
      });
      stand.clear();
      stand.add(body);
      const clip = gltf.animations[0];
      if (!clip) return;
      mixer = new THREE.AnimationMixer(body);
      work = mixer.clipAction(clip).play();
      if (attendAt !== undefined) {
        attend = mixer.clipAction(clip.clone()).play();
        attend.paused = true;
        attend.time = attendAt;
        attend.setEffectiveWeight(0);
      }
      mixer.update(0);
    })
    .catch((e) => console.error(`[person] ${file} failed to load: the stand-in stays`, e));
  return (dt) => {
    if (!mixer || !stand.visible) return;
    if (work && attend) {
      share = THREE.MathUtils.clamp(share + (stand.userData.attend ? 2 : -2) * dt, 0, 1);
      const k = share * share * (3 - 2 * share);
      attend.setEffectiveWeight(k);
      work.setEffectiveWeight(1 - k);
    }
    mixer.update(dt);
  };
}
