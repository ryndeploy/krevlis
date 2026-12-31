import * as THREE from 'three';

/**
 * One skeleton for all the parts of a body (2026-12-30, less lag). A packed model gives each part (coat, shoes, head)
 * a skeleton of its own over the same bones: they differ only by how that part's points were packed, one and the same
 * step for every bone. Each was worked out and sent to the graphics card on every frame. The step goes into the
 * part's own bind matrix instead, and all of them wear the first one's skeleton: the points end up where they were.
 * A part whose bones do not agree on the step keeps its own.
 */
export function oneSkeleton(body: THREE.Object3D): void {
  const worn: THREE.Skeleton[] = [];
  const step = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  body.traverse((o) => {
    const part = o as THREE.SkinnedMesh;
    if (!part.isSkinnedMesh || part.bindMode !== THREE.AttachedBindMode || worn.includes(part.skeleton)) return;
    const own = part.skeleton;
    for (const s of worn) {
      if (s.bones.length !== own.bones.length || s.bones.some((b, i) => b !== own.bones[i])) continue;
      // own inverse = shared inverse x step
      step.copy(s.boneInverses[0]).invert().multiply(own.boneInverses[0]);
      const agree = own.boneInverses.every((inv, i) => {
        const e = m.multiplyMatrices(s.boneInverses[i], step).elements;
        return inv.elements.every((v, k) => Math.abs(v - e[k]) < 1e-5);
      });
      if (!agree) continue;
      part.skeleton = s;
      part.bindMatrix.premultiply(step);
      own.dispose();
      return;
    }
    worn.push(own);
  });
}
