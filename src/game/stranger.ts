import * as THREE from 'three';
import STRANGER from '../assets/figure/stranger.webp';

/** Height of the figure (m), and the picture's width against its height (stranger.webp, 338 x 1024). */
export const TALL = 2.06;
const SHAPE = 338 / 1024;
/** How far the traces of hair and cloth in the black are brought up, to be just seen in the old glass. */
const LIFT = 4.5;

/**
 * Somebody (2026-12-26): a black figure, nobody the story knows, its neck bent over. Not Noah, whose pictures are not
 * used here. The picture is OpenAI's (2026-12-27; cut out by art/figure/make_stranger.py): black, with no face, and
 * only a trace of hair and cloth in it. Facing +z; `scale.x` -1 bends the neck the other way.
 */
export function makeStranger(track: <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(x: T) => T): THREE.Mesh {
  const map = track(new THREE.TextureLoader().load(STRANGER));
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(
    track(new THREE.PlaneGeometry(TALL * SHAPE, TALL)),
    track(new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, fog: false })),
  );
  m.material.color.setScalar(LIFT);
  m.visible = false;
  m.userData.noRay = true;
  return m;
}
