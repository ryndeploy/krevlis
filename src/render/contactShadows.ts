import * as THREE from 'three';

/**
 * Soft contact shadows on the floor under furniture (2026-12-16).
 *
 * Indoors the only light that casts shadows is the flashlight, and it sits beside the eye, so a table's own
 * shadow falls straight behind the table where the eye cannot see it. The rest of the light in the flat is the
 * soft sky light (HemisphereLight), which lit the floor under a table exactly as brightly as the open floor.
 * In a real room that floor is darker: the table top and the seat block most of the light bouncing off the
 * ceiling and walls. These decals put that darkness back. They are ambient occlusion drawn by hand: they do not
 * follow any one light, so they never point the wrong way when the flashlight moves.
 *
 * - `solid`: furniture that stands on the floor (a sofa, a bed, a cabinet): a tight, darker edge.
 * - `open`: furniture on legs (a table, a chair): a wider, lighter shadow under the whole top.
 */
export interface ContactShadow {
  /** footprint on the floor, final world coordinates (after the flat was widened) */
  x0: number; x1: number; z0: number; z1: number;
  kind: 'solid' | 'open';
}

let tex: THREE.CanvasTexture | null = null;

/** One shared soft square: dark in the middle, fading to nothing at the edges. Stretched to each footprint. */
function softSquare(): THREE.CanvasTexture {
  if (tex) return tex;
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.filter = 'blur(14px)';
  g.fillStyle = '#fff';
  g.fillRect(22, 22, S - 44, S - 44);
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/** Adds the decals to `parent`. Returns the group so the caller can dispose of it with the level. */
export function addContactShadows(parent: THREE.Object3D, list: ContactShadow[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'contact_shadows';
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mats = {
    solid: new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: softSquare(), transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    open: new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: softSquare(), transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  };
  for (const s of list) {
    // the texture's soft edge is about a sixth of its width on each side: grow the plane so the
    // fully dark part matches the footprint, and the fade spills just past it
    const grow = s.kind === 'solid' ? 0.16 : 0.3;
    const w = s.x1 - s.x0 + grow * 2;
    const d = s.z1 - s.z0 + grow * 2;
    const m = new THREE.Mesh(geo, mats[s.kind]);
    m.scale.set(w, 1, d);
    // above the rugs (top 0.014): the floor and rugs below both darken
    m.position.set((s.x0 + s.x1) / 2, 0.016, (s.z0 + s.z1) / 2);
    m.renderOrder = 1;
    m.castShadow = false;
    m.receiveShadow = false;
    m.userData.noRay = true;
    group.add(m);
  }
  parent.add(group);
  return group;
}

/**
 * Chapter 1, flat 307. Final coordinates: furniture west of the widening line (x -4.5) already moved 2 m west.
 * Taken from tools/blender/furniture_ch01.py and checked against the live scene's bounding boxes.
 */
export const CH01_CONTACT_SHADOWS: ContactShadow[] = [
  // living room
  { x0: -4.38, x1: -3.63, z0: 4.90, z1: 6.90, kind: 'solid' }, // sofa
  { x0: -3.20, x1: -2.65, z0: 5.30, z1: 6.30, kind: 'open' }, // coffee table (the phone)
  { x0: -1.52, x1: -1.12, z0: 5.15, z1: 6.45, kind: 'solid' }, // TV cabinet
  { x0: -1.55, x1: -1.20, z0: 6.52, z1: 6.88, kind: 'solid' }, // plant pot
  { x0: -1.55, x1: -1.20, z0: 3.65, z1: 4.60, kind: 'solid' }, // shoe cabinet by the door
  // kitchen
  { x0: -8.50, x1: -7.50, z0: 4.95, z1: 5.75, kind: 'open' }, // dining table
  { x0: -8.21, x1: -7.79, z0: 4.79, z1: 5.21, kind: 'open' }, // chair
  { x0: -8.16, x1: -7.74, z0: 5.49, z1: 5.91, kind: 'open' }, // chair
  { x0: -10.13, x1: -9.55, z0: 4.10, z1: 6.25, kind: 'solid' }, // counter
  { x0: -10.13, x1: -9.50, z0: 6.30, z1: 6.86, kind: 'solid' }, // fridge
  // bedroom
  { x0: -10.13, x1: -8.10, z0: -2.93, z1: -1.33, kind: 'solid' }, // bed
  { x0: -10.10, x1: -9.60, z0: -1.23, z1: -0.78, kind: 'solid' }, // nightstand
  { x0: -4.25, x1: -3.35, z0: -2.93, z1: -2.28, kind: 'open' }, // desk
  { x0: -4.00, x1: -3.60, z0: -2.12, z1: -1.72, kind: 'open' }, // stool
  { x0: -3.20, x1: -2.20, z0: -2.95, z1: -2.65, kind: 'solid' }, // bookshelf
  { x0: -1.75, x1: -1.20, z0: -2.93, z1: -1.60, kind: 'solid' }, // wardrobe
  // bathroom
  { x0: -10.10, x1: -9.35, z0: 1.10, z1: 2.75, kind: 'solid' }, // bathtub
  { x0: -8.71, x1: -8.33, z0: 1.10, z1: 1.80, kind: 'solid' }, // toilet
];
