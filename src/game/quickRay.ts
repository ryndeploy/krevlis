import * as THREE from 'three';

/**
 * What is under the crosshair is asked some forty times a second, and three.js tries every triangle of every mesh whose
 * box the ray meets. Merging (mergeLevel.ts) made that dear: one mesh is a whole storey, and its 77,000 triangles were
 * all tried for a ray of 2.4 m (2026-12-29, less lag). Here the triangles of a big mesh are sorted once into boxes within
 * boxes, and only those in the few boxes the ray goes through are tried. The hits are the same ones.
 */

/** Meshes with fewer triangles than this are as quick the plain way. */
const BIG = 300;
/** As many triangles are left together in a box. */
const FEW = 12;

interface Tree {
  /** Six numbers a box: its low corner, its high corner. */
  box: Float32Array;
  /** Two numbers a box: with triangles in it, the first and how many; else its second half (the first follows it) and 0. */
  way: Uint32Array;
  /** The triangles, in the order the boxes hold them. */
  tri: Uint32Array;
  index: THREE.BufferAttribute | null;
  pos: THREE.BufferAttribute;
  version: number;
}

function plant(g: THREE.BufferGeometry): Tree {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const index = g.index;
  const n = Math.floor((index ? index.count : pos.count) / 3);
  const tri = new Uint32Array(n);
  const ends = new Float32Array(n * 6);
  const mid = new Float32Array(n * 3);
  for (let t = 0; t < n; t++) {
    tri[t] = t;
    for (let a = 0; a < 3; a++) {
      let lo = Infinity;
      let hi = -Infinity;
      for (let k = 0; k < 3; k++) {
        const v = pos.getComponent(index ? index.getX(t * 3 + k) : t * 3 + k, a);
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      ends[t * 6 + a] = lo;
      ends[t * 6 + 3 + a] = hi;
      mid[t * 3 + a] = (lo + hi) / 2;
    }
  }
  const box: number[] = [];
  const way: number[] = [];
  const split = (from: number, to: number): void => {
    const at = way.length / 2;
    way.push(0, 0);
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    const m = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = from; i < to; i++) {
      const t = tri[i];
      for (let a = 0; a < 3; a++) {
        b[a] = Math.min(b[a], ends[t * 6 + a]);
        b[a + 3] = Math.max(b[a + 3], ends[t * 6 + 3 + a]);
        m[a] = Math.min(m[a], mid[t * 3 + a]);
        m[a + 3] = Math.max(m[a + 3], mid[t * 3 + a]);
      }
    }
    // a hair wider: a flat box must not be missed by a rounding
    const pad = 1e-4 + 1e-6 * Math.max(...b.map(Math.abs));
    box.push(b[0] - pad, b[1] - pad, b[2] - pad, b[3] + pad, b[4] + pad, b[5] + pad);
    let axis = 0;
    for (let a = 1; a < 3; a++) if (m[a + 3] - m[a] > m[axis + 3] - m[axis]) axis = a;
    let cut = from;
    if (to - from > FEW) {
      const half = (m[axis] + m[axis + 3]) / 2;
      for (let i = from; i < to; i++) {
        if (mid[tri[i] * 3 + axis] >= half) continue;
        const t = tri[i];
        tri[i] = tri[cut];
        tri[cut++] = t;
      }
    }
    if (cut === from || cut === to) {
      way[at * 2] = from;
      way[at * 2 + 1] = to - from;
      return;
    }
    split(from, cut);
    way[at * 2] = way.length / 2;
    split(cut, to);
  };
  split(0, n);
  return { box: new Float32Array(box), way: new Uint32Array(way), tri, index, pos, version: pos.version };
}

const trees = new WeakMap<THREE.BufferGeometry, Tree>();
const inv = new THREE.Matrix4();
const ray = new THREE.Ray();
const end = new THREE.Vector3();
const [a, b, c, hit] = [0, 1, 2, 3].map(() => new THREE.Vector3());
const stack: number[] = [];

function raycast(this: THREE.Mesh, rc: THREE.Raycaster, hits: THREE.Intersection[]): void {
  const g = this.geometry;
  const mat = this.material as THREE.Material;
  const t = trees.get(g);
  // written again since, or only a part of it drawn: the plain way
  if (!t || Array.isArray(mat) || t.pos !== g.attributes.position || t.version !== t.pos.version || t.index !== g.index || g.drawRange.start !== 0 || g.drawRange.count !== Infinity || !Number.isFinite(rc.far)) {
    THREE.Mesh.prototype.raycast.call(this, rc, hits);
    return;
  }
  if (mat === undefined) return;
  inv.copy(this.matrixWorld).invert();
  ray.copy(rc.ray).applyMatrix4(inv);
  // the ray as far as it reaches, in the mesh's own space
  end.copy(rc.ray.direction).multiplyScalar(rc.far).add(rc.ray.origin).applyMatrix4(inv).sub(ray.origin);
  const o = ray.origin;
  const { box, way, tri, index, pos } = t;
  stack.length = 0;
  stack.push(0);
  while (stack.length) {
    const i = stack.pop()!;
    let near = 0;
    let far = 1;
    for (let k = 0; k < 3 && near <= far; k++) {
      const from = k === 0 ? o.x : k === 1 ? o.y : o.z;
      const d = k === 0 ? end.x : k === 1 ? end.y : end.z;
      const lo = box[i * 6 + k];
      const hi = box[i * 6 + 3 + k];
      if (Math.abs(d) < 1e-12) {
        if (from < lo || from > hi) far = -1;
        continue;
      }
      const p = (lo - from) / d;
      const q = (hi - from) / d;
      near = Math.max(near, Math.min(p, q));
      far = Math.min(far, Math.max(p, q));
    }
    if (near > far) continue;
    const many = way[i * 2 + 1];
    if (!many) {
      stack.push(i + 1, way[i * 2]);
      continue;
    }
    for (let k = 0; k < many; k++) {
      const face = tri[way[i * 2] + k];
      a.fromBufferAttribute(pos, index ? index.getX(face * 3) : face * 3);
      b.fromBufferAttribute(pos, index ? index.getX(face * 3 + 1) : face * 3 + 1);
      c.fromBufferAttribute(pos, index ? index.getX(face * 3 + 2) : face * 3 + 2);
      const met = mat.side === THREE.BackSide ? ray.intersectTriangle(c, b, a, true, hit) : ray.intersectTriangle(a, b, c, mat.side === THREE.FrontSide, hit);
      if (!met) continue;
      hit.applyMatrix4(this.matrixWorld);
      const distance = rc.ray.origin.distanceTo(hit);
      if (distance < rc.near || distance > rc.far) continue;
      hits.push({ distance, point: hit.clone(), object: this, faceIndex: face });
    }
  }
}

/** Makes the big ones among these quick to ask. For what a ray may meet, once all is in its place. */
export function quickRays(targets: Iterable<THREE.Object3D>): void {
  for (const o of targets) {
    const m = o as THREE.Mesh;
    // its own way of being met (skinned, many of one, a mirror): left to it
    if (!m.isMesh || m.raycast !== THREE.Mesh.prototype.raycast || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh || m.morphTargetInfluences || Array.isArray(m.material)) continue;
    const g = m.geometry;
    const pos = g.attributes.position as THREE.BufferAttribute | undefined;
    if (!pos || pos.usage !== THREE.StaticDrawUsage || (g.index ? g.index.count : pos.count) < BIG * 3) continue;
    if (!trees.has(g)) trees.set(g, plant(g));
    m.raycast = raycast;
  }
}
