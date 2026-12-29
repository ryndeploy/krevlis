import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Static mesh merging for a whole level (code-built boxes and loaded Blender furniture alike).
 *
 * Meshes that share a parent, a material and the same render settings are baked into one mesh in
 * that parent's space, so the GPU draws them in one call. The look is identical: same material,
 * same vertices, same place. Run it once, after every model has loaded and before the ray targets
 * are collected.
 *
 * A mesh is left alone (stays its own object) when it, or any node above it up to `root`:
 * - is hidden (stand-ins replaced by a model, hidden props, characters that appear later);
 * - carries userData (prop tags, fallback tags, noRay decals, animation mixers, ids; the glTF
 *   original-name copy in userData.name does not count);
 * - is named for the game or for something that moves (doors, hinges, drawers, the fridge,
 *   inspectable ITEM_ / PROP_ / INSPECT_ nodes...);
 * - is in `keep` (interaction anchors, fridge items, characters, inspect models);
 * or when the mesh is skinned, has morph targets, several materials, an invisible or transparent
 * material (decals, blood and tape keep their own draw order), or a non-default render order.
 */
const KEEP_NAME = /^(COL_|INSPECT_|CAM_|DOOR_|ITEM_|PROP_|SKIN_|DRAWER_|HINGE_|ANIM_)|door|hinge|leaf|drawer|fridge|handle|lever|lock/i;

export interface MergeReport {
  meshesBefore: number;
  meshesAfter: number;
  groups: number;
}

/** Dev only: `?nomerge` in the address skips merging, to compare before and after. */
const NO_MERGE = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('nomerge');

// ---------------------------------------------------------------- plain colours, one draw (2026-12-26, less lag)

/** The materials that take colour, roughness and metalness from the vertices: one per side and shading, */
const painted = new Map<string, THREE.MeshStandardMaterial>();
/** and one more for each picture of a grain (a bump map; its depth is on the vertices too). */
const grained = new WeakMap<THREE.Texture, Map<string, THREE.MeshStandardMaterial>>();
/** The deepest grain that fits on a vertex. */
const DEEPEST = 4;
const NO_PATCH = THREE.Material.prototype.onBeforeCompile;

/**
 * Two plain materials (a colour, a roughness, a metalness, no picture) differ only in numbers, yet each costs a draw call
 * of its own: well over half of what the station drew. With the numbers written on the vertices they are one material.
 * The picture is the same. A grain (bump map) may be shared: those with the same one go together. Null: this one must stay as it is (pictures, glow, glass, or changed later: userData.live).
 */
function plainKey(m: THREE.Material): string | null {
  const s = m as THREE.MeshStandardMaterial;
  if (s.type !== 'MeshStandardMaterial' || s.transparent || !s.visible || s.vertexColors || s.wireframe || s.alphaTest || s.userData.live) return null;
  if (s.map || s.normalMap || s.roughnessMap || s.metalnessMap || s.emissiveMap || s.alphaMap || s.aoMap || s.lightMap || s.envMap || s.displacementMap) return null;
  if (s.emissive.getHex() !== 0 || s.opacity !== 1 || s.onBeforeCompile !== NO_PATCH || s.polygonOffset || !s.depthWrite || !s.depthTest || !s.fog || !s.toneMapped) return null;
  if (s.bumpMap && !(s.bumpScale >= 0 && s.bumpScale <= DEEPEST)) return null;
  return `${s.side}|${s.flatShading}|${s.shadowSide}` + (s.bumpMap ? '|' + s.bumpMap.uuid : '');
}

function paintedMaterial(like: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const key = plainKey(like)!;
  const grain = like.bumpMap;
  let kept = painted;
  if (grain) {
    if (!grained.has(grain)) grained.set(grain, new Map());
    kept = grained.get(grain)!;
  }
  let m = kept.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ vertexColors: true, side: like.side, flatShading: like.flatShading, shadowSide: like.shadowSide, bumpMap: grain });
    m.name = 'painted';
    const kind = grain ? 'vec4' : 'vec2';
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute ${kind} finish;\nvarying ${kind} vFinish;`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying ${kind} vFinish;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;');
      if (grain) sh.fragmentShader = sh.fragmentShader.replace('#include <bumpmap_pars_fragment>', THREE.ShaderChunk.bumpmap_pars_fragment.replace('uniform float bumpScale;', '').replace(/\bbumpScale\b/g, `( vFinish.z * ${DEEPEST}.0 )`));
    };
    m.customProgramCacheKey = () => (grain ? 'painted-grain' : 'painted');
    kept.set(key, m);
  }
  return m;
}

// ---------------------------------------------------------------- the same pictures, one draw (2026-12-29, less lag)

const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap'] as const;

/**
 * Materials with the same pictures that differ only in a tint, a roughness or how often the picture repeats (the snow of
 * the yard, of the path, of the pavement) go together too: the numbers on the vertices as above, the repeat worked into
 * where each vertex sits on the picture. Null: something else sets it apart, or it is not one of these.
 */
function pictureKey(m: THREE.Material): string | null {
  const s = m as THREE.MeshStandardMaterial;
  if (s.type !== 'MeshStandardMaterial' || !s.map || s.transparent || !s.visible || s.vertexColors || s.wireframe || s.alphaTest || s.userData.live) return null;
  if (s.bumpMap || s.emissiveMap || s.alphaMap || s.aoMap || s.lightMap || s.envMap || s.displacementMap) return null;
  if (s.emissive.getHex() !== 0 || s.opacity !== 1 || s.onBeforeCompile !== NO_PATCH || s.polygonOffset || !s.depthWrite || !s.depthTest || !s.fog || !s.toneMapped) return null;
  if (Math.max(s.color.r, s.color.g, s.color.b, s.roughness, s.metalness) > 1) return null;
  const key: unknown[] = [s.side, s.flatShading, s.shadowSide, s.normalScale.x, s.normalScale.y, s.normalMapType];
  for (const slot of SLOTS) {
    const t = s[slot];
    if (!t) {
      key.push('');
      continue;
    }
    if (t.channel !== 0 || t.userData.live) return null;
    if (t.matrixAutoUpdate) t.updateMatrix();
    if (Math.abs(t.matrix.determinant()) < 1e-9 || !t.matrix.equals(s.map.matrix)) return null;
    key.push(t.source.uuid, t.wrapS, t.wrapT, t.magFilter, t.minFilter, t.anisotropy, t.colorSpace, t.flipY, t.generateMipmaps);
  }
  return key.join('|');
}

const picturable = (m: THREE.Mesh): boolean => {
  const at = m.geometry.attributes;
  return !!at.normal && !!at.uv && !at.tangent && !m.geometry.morphAttributes.position && !Array.isArray(m.material) && pictureKey(m.material) !== null;
};

/** One material for all that have these pictures; its own repeat stays, the others' are worked out against it (paint). */
function picturedMaterial(like: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const m = like.clone();
  m.name = 'pictured';
  m.color.set(0xffffff);
  m.vertexColors = true;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 finish;\nvarying vec2 vFinish;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFinish;')
      .replace('#include <roughnessmap_fragment>', THREE.ShaderChunk.roughnessmap_fragment.replace('= roughness;', '= vFinish.x;'))
      .replace('#include <metalnessmap_fragment>', THREE.ShaderChunk.metalnessmap_fragment.replace('= metalness;', '= vFinish.y;'));
  };
  m.customProgramCacheKey = () => 'pictured';
  return m;
}

/** A mirrored copy (a left foot from a right one): once its place is worked in, its faces look the other way. Turn them. */
function turnFaces(g: THREE.BufferGeometry): void {
  const from = g.index;
  if (!from) return; // the prints are planes, which always have one
  const order = new Uint32Array(from.count);
  for (let i = 0; i < from.count; i++) order[i] = from.getX(i - (i % 3) + [1, 0, 2][i % 3]);
  g.setIndex(new THREE.BufferAttribute(order, 1));
}

/** Do these differ in more than their place? Then they cannot simply be laid together. */
const differ = (list: THREE.Mesh[]): boolean => {
  const shape = (g: THREE.BufferGeometry): string => !!g.index + Object.keys(g.attributes).sort().join();
  return list.some((m) => m.material !== list[0].material || shape(m.geometry) !== shape(list[0].geometry));
};

/** A mesh's geometry in the space of `at`, with its material's numbers on every vertex. `as`: whose repeat its picture is to go by. */
function paint(m: THREE.Mesh, at: THREE.Matrix4, as?: THREE.MeshStandardMaterial): THREE.BufferGeometry {
  const src = m.geometry;
  const mat = m.material as THREE.MeshStandardMaterial;
  const n = src.attributes.position.count;
  const plain = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): THREE.BufferAttribute => {
    const out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) out.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
    return new THREE.BufferAttribute(out, 3);
  };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', plain(src.attributes.position));
  g.setAttribute('normal', plain(src.attributes.normal));
  const col = new Uint16Array(n * 4);
  const wide = mat.bumpMap ? 4 : 2;
  const fin = new Uint16Array(n * wide);
  const u = (v: number): number => Math.round(THREE.MathUtils.clamp(v, 0, 1) * 65535);
  const c = [u(mat.color.r), u(mat.color.g), u(mat.color.b), 65535];
  const f = [u(mat.roughness), u(mat.metalness), ...(mat.bumpMap ? [u(mat.bumpScale / DEEPEST), 0] : [])];
  for (let i = 0; i < n; i++) {
    col.set(c, i * 4);
    fin.set(f, i * wide);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  g.setAttribute('finish', new THREE.BufferAttribute(fin, wide, true));
  if (mat.bumpMap || as) {
    const from = src.attributes.uv;
    const uv = new Float32Array(n * 2);
    const p = new THREE.Vector2();
    const lay = as && as !== mat ? as.map!.matrix.clone().invert().multiply(mat.map!.matrix) : null;
    for (let i = 0; i < n; i++) {
      p.set(from.getX(i), from.getY(i));
      if (lay) p.applyMatrix3(lay);
      uv.set([p.x, p.y], i * 2);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  const count = src.index ? src.index.count : n;
  const index = new Uint32Array(count);
  const turned = at.determinant() < 0; // a mirrored copy: its faces turn round
  for (let i = 0; i < count; i++) {
    const k = turned ? i - (i % 3) + [1, 0, 2][i % 3] : i;
    index[i] = src.index ? src.index.getX(k) : k;
  }
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.applyMatrix4(at);
  return g;
}

/** Is there enough on this mesh to paint it? */
const paintable = (m: THREE.Mesh): boolean => !!m.geometry.attributes.normal && !m.geometry.morphAttributes.position && !Array.isArray(m.material) && plainKey(m.material) !== null && (!(m.material as THREE.MeshStandardMaterial).bumpMap || !!m.geometry.attributes.uv);

export function mergeLevel(
  root: THREE.Object3D,
  keep: Iterable<THREE.Object3D>,
  track: (g: THREE.BufferGeometry | THREE.Material) => void,
  /** Merge what is only tagged `noRay` too, among itself; the merged mesh keeps the tag. */
  noRay = false,
  /** Plain colours together too (see plainKey). For places whose code changes no plain material later. */
  plain = false,
  /** Names keep things apart (KEEP_NAME). False: only `keep` does, for a model or a part known to hold nothing that moves. */
  byName = true,
): MergeReport {
  root.updateMatrixWorld(true);
  const kept = new Set<THREE.Object3D>();
  for (const k of keep) k.traverse((o) => kept.add(o));

  const blocked = (m: THREE.Object3D): boolean => {
    for (let n: THREE.Object3D | null = m; n && n !== root; n = n.parent) {
      if (!n.visible || kept.has(n)) return true;
      // GLTFLoader copies every node's original name into userData.name: that alone is not a reason
      if (Object.keys(n.userData).some((k) => k !== 'name' && !(noRay && k === 'noRay'))) return true;
      // 'asset:...' is only the file's label: 'asset:furn-doors' kept that whole file apart, casings and vents too (2026-12-27)
      if (byName && n.name && !n.name.startsWith('asset:') && KEEP_NAME.test(n.name)) return true;
    }
    return false;
  };

  const groups = new Map<string, THREE.Mesh[]>();
  let before = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    before++;
    if ((m as THREE.SkinnedMesh).isSkinnedMesh || (m as THREE.InstancedMesh).isInstancedMesh || m.morphTargetInfluences) return;
    if (Array.isArray(m.material)) return;
    const mat = m.material;
    if (!mat.visible || mat.transparent || m.renderOrder !== 0 || !m.parent) return;
    if (blocked(m)) return;
    const g = m.geometry;
    const attrs = Object.keys(g.attributes).sort().join(',');
    const key = plain && paintable(m) ? [m.parent.uuid, noRay && !!m.userData.noRay, plainKey(mat), m.castShadow, m.receiveShadow, m.frustumCulled, 'painted'].join('|') : plain && picturable(m) ? [m.parent.uuid, noRay && !!m.userData.noRay, pictureKey(mat), m.castShadow, m.receiveShadow, m.frustumCulled, 'pictured'].join('|') : [m.parent.uuid, noRay && !!m.userData.noRay, mat.uuid, m.castShadow, m.receiveShadow, m.frustumCulled, g.index ? 'i' : 'n', attrs, g.morphAttributes && Object.keys(g.morphAttributes).length].join('|');
    const list = groups.get(key);
    if (list) list.push(m);
    else groups.set(key, [m]);
  });

  let removed = 0;
  let merges = 0;
  if (!NO_MERGE) {
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      // alike already: plainly merged, with nothing written on the vertices
      const pictured = plain && picturable(list[0]);
      const mixed = pictured ? differ(list) : list.some((m) => m.material !== list[0].material) || (plain && paintable(list[0]));
      const like = list[0].material as THREE.MeshStandardMaterial;
      const geos = list.map((m) => {
        m.updateMatrix();
        if (mixed) return paint(m, m.matrix, pictured ? like : undefined);
        const g = m.geometry.clone();
        // keep only what every source shares: groups would split the draw call again
        g.clearGroups();
        g.applyMatrix4(m.matrix);
        return g;
      });
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue; // incompatible attributes: keep the originals
      merged.computeBoundingSphere();
      merged.computeBoundingBox();
      track(merged);
      const first = list[0];
      const mesh = new THREE.Mesh(merged, !mixed ? like : pictured ? picturedMaterial(like) : paintedMaterial(like));
      if (mixed && pictured) track(mesh.material as THREE.Material);
      mesh.name = 'merged';
      mesh.castShadow = first.castShadow;
      mesh.receiveShadow = first.receiveShadow;
      if (noRay && first.userData.noRay) mesh.userData.noRay = true;
      first.parent!.add(mesh);
      for (const m of list) m.removeFromParent();
      removed += list.length - 1;
      merges++;
    }
  }
  return { meshesBefore: before, meshesAfter: before - removed, groups: merges };
}

/**
 * Things that only ever stand there (the block across the road with its rooms and doors; the copies of one chair or
 * desk): everything under `root` with the same material becomes one mesh, whatever group, name or tag it had, and all
 * plain colours one more (a material changed later by its colour: userData.live). Never
 * for anything that is used, moves or is hidden later. Hidden, skinned and see-through meshes stay as they are.
 */
export function mergeScenery(root: THREE.Object3D, track: (g: THREE.BufferGeometry | THREE.Material) => void, /** See-through ones of one material too (panes, signs, snow): only where nobody comes close enough to see which is in front. */ glass = false): number {
  if (NO_MERGE) return 0;
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const groups = new Map<string, THREE.Mesh[]>();
  root.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || (m as THREE.InstancedMesh).isInstancedMesh || m.morphTargetInfluences || m.children.length) return;
    if (Array.isArray(m.material) || !m.material.visible || (m.material.transparent && !glass) || m.renderOrder !== 0) return;
    const g = m.geometry;
    const key = paintable(m) ? [plainKey(m.material), m.castShadow, m.receiveShadow, !!m.userData.noRay, 'painted'].join('|') : picturable(m) ? [pictureKey(m.material), m.castShadow, m.receiveShadow, !!m.userData.noRay, 'pictured'].join('|') : [m.material.uuid, m.castShadow, m.receiveShadow, !!m.userData.noRay, g.index ? 'i' : 'n', Object.keys(g.attributes).sort().join()].join('|');
    const list = groups.get(key);
    if (list) list.push(m);
    else groups.set(key, [m]);
  });
  let removed = 0;
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const pictured = picturable(list[0]);
    const mixed = pictured ? differ(list) : paintable(list[0]);
    const like = list[0].material as THREE.MeshStandardMaterial;
    const geos = list.map((m) => {
      const at = inv.clone().multiply(m.matrixWorld);
      if (mixed) return paint(m, at, pictured ? like : undefined);
      const g = m.geometry.clone();
      g.clearGroups();
      g.applyMatrix4(at);
      if (at.determinant() < 0 && g.index) for (let i = 0; i < g.index.count; i += 3) { // a mirrored copy: its faces turn round
        const a = g.index.getX(i);
        g.index.setX(i, g.index.getX(i + 1));
        g.index.setX(i + 1, a);
      }
      return g;
    });
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    merged.computeBoundingSphere();
    track(merged);
    const mesh = new THREE.Mesh(merged, !mixed ? like : pictured ? picturedMaterial(like) : paintedMaterial(like));
    if (mixed && pictured) track(mesh.material as THREE.Material);
    mesh.name = 'merged-scenery';
    mesh.castShadow = list[0].castShadow;
    mesh.receiveShadow = list[0].receiveShadow;
    if (list[0].userData.noRay) mesh.userData.noRay = true;
    root.add(mesh);
    for (const m of list) m.removeFromParent();
    removed += list.length - 1;
  }
  return removed;
}

/**
 * Many things that each turn or slide as a whole, few of them at any time (a building's door leaves with their levers):
 * drawn as one mesh per material, and only the points of one that has moved are written again. Until 2026-12-27 the
 * station's 26 leaves were some 90 draw calls. What a ray may meet stays where it was, undrawn; the rest is taken out.
 */
export class HungParts {
  private readonly parts: { mesh: THREE.Mesh; node: number; into: THREE.BufferGeometry; first: number; pos: Float32Array; nor: Float32Array }[] = [];
  private readonly turning: THREE.Object3D[][];
  private readonly last: number[];
  /** What is drawn: always there, whichever of the parts are in sight. */
  readonly drawn: THREE.Mesh[] = [];

  constructor(
    private root: THREE.Object3D,
    private nodes: THREE.Object3D[],
    track: (d: THREE.BufferGeometry | THREE.Material) => void,
  ) {
    this.turning = nodes.map((n) => {
      const l: THREE.Object3D[] = [];
      n.traverse((o) => void ((o === n || o.children.length || (o as THREE.Mesh).isMesh) && l.push(o)));
      return l;
    });
    this.last = nodes.map(() => NaN);
    if (NO_MERGE) return;
    root.updateMatrixWorld(true);
    const groups = new Map<string, { m: THREE.Mesh; node: number }[]>();
    nodes.forEach((n, node) =>
      n.traverseVisible((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || m.morphTargetInfluences || m.children.length || Array.isArray(m.material)) return;
        if (!m.material.visible || m.material.transparent || m.renderOrder !== 0 || !m.geometry.attributes.normal) return;
        const key = [paintable(m) ? 'painted' + plainKey(m.material) : m.material.uuid + !!m.geometry.index + Object.keys(m.geometry.attributes).sort().join(), m.castShadow, m.receiveShadow].join('|');
        const list = groups.get(key);
        if (list) list.push({ m, node });
        else groups.set(key, [{ m, node }]);
      }),
    );
    const unseen = new THREE.MeshBasicMaterial({ visible: false });
    track(unseen);
    const still = new THREE.Matrix4();
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const mat = list[0].m.material as THREE.MeshStandardMaterial;
      const mixed = paintable(list[0].m);
      const geos = list.map(({ m }) => {
        if (mixed) return paint(m, still);
        const g = m.geometry.clone();
        g.clearGroups();
        return g;
      });
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      let first = 0;
      list.forEach(({ m, node }, i) => {
        const p = geos[i].attributes.position;
        const n = geos[i].attributes.normal;
        const read = (a: typeof p): Float32Array => {
          const out = new Float32Array(a.count * 3);
          for (let k = 0; k < a.count; k++) out.set([a.getX(k), a.getY(k), a.getZ(k)], k * 3);
          return out;
        };
        this.parts.push({ mesh: m, node, into: merged, first, pos: read(p), nor: read(n) });
        first += p.count;
        geos[i].dispose();
        if (m.userData.noRay) m.visible = false;
        else m.material = unseen;
      });
      (merged.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
      (merged.attributes.normal as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
      track(merged);
      const mesh = new THREE.Mesh(merged, mixed ? paintedMaterial(mat) : mat);
      mesh.name = 'hung';
      mesh.castShadow = list[0].m.castShadow;
      mesh.receiveShadow = list[0].m.receiveShadow;
      mesh.frustumCulled = false; // it reaches all over the place
      mesh.userData.noRay = true;
      root.add(mesh);
      this.drawn.push(mesh);
    }
    this.update();
  }

  /** Every frame; it writes only what has turned since the last. */
  update(): void {
    const at = new THREE.Matrix4();
    const inv = new THREE.Matrix4();
    const turn = new THREE.Matrix3();
    const v = new THREE.Vector3();
    let ready = false;
    for (let i = 0; i < this.nodes.length; i++) {
      const bare = this.nodes[i].userData.bare === true; // a model's own leaf hangs there instead (stationModel.ts)
      let sig = bare ? 1000 : 0;
      for (const o of this.turning[i]) sig = sig * 1.37 + o.quaternion.x + o.quaternion.y * 2 + o.quaternion.z * 3 + o.quaternion.w * 5 + o.position.x + o.position.y * 2 + o.position.z * 3;
      if (sig === this.last[i]) continue;
      this.last[i] = sig;
      if (!ready) {
        this.root.updateWorldMatrix(true, false);
        inv.copy(this.root.matrixWorld).invert();
        ready = true;
      }
      this.nodes[i].updateWorldMatrix(true, true);
      for (const p of this.parts) {
        if (p.node !== i) continue;
        at.multiplyMatrices(inv, p.mesh.matrixWorld);
        turn.getNormalMatrix(at);
        const pos = p.into.attributes.position as THREE.BufferAttribute;
        const nor = p.into.attributes.normal as THREE.BufferAttribute;
        const n = p.pos.length / 3;
        for (let k = 0; k < n; k++) {
          v.fromArray(p.pos, k * 3).multiplyScalar(bare ? 0 : 1).applyMatrix4(at);
          pos.setXYZ(p.first + k, v.x, v.y, v.z);
          v.fromArray(p.nor, k * 3).applyMatrix3(turn).normalize();
          nor.setXYZ(p.first + k, v.x, v.y, v.z);
        }
        for (const a of [pos, nor]) {
          a.addUpdateRange(p.first * 3, n * 3);
          a.needsUpdate = true;
        }
      }
    }
  }
}

/**
 * See-through things with two sides are drawn twice over, back then front. What is flat shows only one of them at a time:
 * once is enough, and the picture is the same. Leaves a material alone when anything not flat has it too.
 */
export function onePass(root: THREE.Object3D): void {
  const flat = new Map<THREE.Material, boolean>();
  const size = new THREE.Vector3();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material) || !m.material.transparent || m.material.side !== THREE.DoubleSide) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    m.geometry.boundingBox!.getSize(size);
    const thin = Math.min(size.x, size.y, size.z) < 1e-5;
    flat.set(m.material, thin && flat.get(m.material) !== false);
  });
  for (const [mat, yes] of flat) if (yes) mat.forceSinglePass = true;
}

/**
 * Flat decals (snow patches, footprints...) laid one by one: those sharing a material become one mesh, in their
 * parent's space. Transparent on purpose (mergeLevel leaves those alone); fine for decals that lie flat and do not
 * overlap in a way the eye can sort. Mirrored copies (negative scale) are turned the right way round. The merged meshes carry `noRay`, like the decals did.
 */
export function mergeDecals(meshes: THREE.Mesh[], track: (g: THREE.BufferGeometry) => void): number {
  const by = new Map<THREE.Material, THREE.Mesh[]>();
  for (const m of meshes) {
    const mat = m.material as THREE.Material;
    const l = by.get(mat);
    if (l) l.push(m);
    else by.set(mat, [m]);
  }
  let n = 0;
  for (const [mat, list] of by) {
    if (list.length < 2 || NO_MERGE) continue;
    const parent = list[0].parent;
    if (!parent || list.some((m) => m.parent !== parent)) continue;
    const geos = list.map((m) => {
      m.updateMatrix();
      const g = m.geometry.clone();
      g.clearGroups();
      g.applyMatrix4(m.matrix);
      // (2026-12-29: every other footprint was lit from below, and black)
      if (m.matrix.determinant() < 0) turnFaces(g);
      return g;
    });
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    merged.computeBoundingSphere();
    track(merged);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = 'merged-decals';
    mesh.receiveShadow = list[0].receiveShadow;
    mesh.renderOrder = list[0].renderOrder;
    mesh.userData.noRay = true;
    parent.add(mesh);
    for (const m of list) m.removeFromParent();
    n += list.length - 1;
  }
  return n;
}

/** The largest sheet of gathered pictures, and the biggest picture that goes on one. */
const SHEET = 2048;
const SMALL = 512;
/** For a place with long signs: as wide as a sheet takes. */
export const LONG_SIGNS = 2032;
/** Each picture's own edge is drawn this much further round it: seen small, it must not take on its neighbour's colour. */
const EDGE = 8;

/**
 * Small drawn pictures (door numbers, signs: a canvas each, on a flat panel) gathered on a few big sheets, so that they
 * share one material and can become one mesh. Until 2026-12-26 the 150 door plates of the building were 150 materials,
 * and as many draw calls again in the block across the road. Every picture keeps its pixels. Only for pictures that are
 * never drawn again (one that is: its texture's userData.live): run it before mergeLevel / mergeScenery.
 */
export function gatherPictures(root: THREE.Object3D, track: (d: THREE.BufferGeometry | THREE.Material | THREE.Texture) => void, widest = SMALL): number {
  if (NO_MERGE) return 0;
  type Panel = { m: THREE.Mesh; mat: THREE.MeshStandardMaterial; im: HTMLCanvasElement };
  const alike = new Map<string, Panel[]>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!m.isMesh || !mat.isMeshStandardMaterial || mat.transparent || !mat.map || m.geometry.attributes.position.count !== 4) return;
    const t = mat.map;
    const im = t.image as HTMLCanvasElement;
    if (!(im instanceof HTMLCanvasElement) || im.width > widest || im.height > SMALL || t.userData.live) return;
    if (mat.normalMap || mat.roughnessMap || mat.alphaMap || mat.emissiveMap || mat.bumpMap || mat.metalnessMap || mat.alphaTest) return;
    if (t.repeat.x !== 1 || t.repeat.y !== 1 || t.offset.x || t.offset.y || t.rotation || !t.flipY) return;
    const uv = m.geometry.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < 4; i++) if (uv.getX(i) < 0 || uv.getX(i) > 1 || uv.getY(i) < 0 || uv.getY(i) > 1) return;
    const key = [mat.color.getHex(), mat.roughness, mat.metalness, mat.emissive.getHex(), mat.emissiveIntensity, mat.side, mat.polygonOffset, mat.polygonOffsetFactor, mat.polygonOffsetUnits, mat.depthWrite, mat.vertexColors, mat.fog, t.colorSpace, t.anisotropy].join('|');
    const list = alike.get(key);
    if (list) list.push({ m, mat, im });
    else alike.set(key, [{ m, mat, im }]);
  });
  let gathered = 0;
  for (const list of alike.values()) {
    const pics = [...new Set(list.map((p) => p.im))].sort((a, b) => b.height - a.height || b.width - a.width);
    if (pics.length < 4) continue;
    // laid in rows, tallest first
    const spot = new Map<HTMLCanvasElement, { sheet: number; x: number; y: number }>();
    const ends: number[] = [];
    let sheet = 0;
    let x = 0;
    let y = 0;
    let row = 0;
    for (const im of pics) {
      const w = im.width + EDGE * 2;
      const h = im.height + EDGE * 2;
      if (x + w > SHEET) {
        x = 0;
        y += row;
        row = 0;
      }
      if (y + h > SHEET) {
        sheet++;
        x = y = row = 0;
      }
      spot.set(im, { sheet, x: x + EDGE, y: y + EDGE });
      x += w;
      row = Math.max(row, h);
      ends[sheet] = y + row;
    }
    const mats = ends.map((end) => {
      const cv = document.createElement('canvas');
      cv.width = SHEET;
      cv.height = THREE.MathUtils.ceilPowerOfTwo(end);
      const t = list[0].mat.map!.clone();
      t.source = new THREE.Source(cv);
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.needsUpdate = true;
      const mat = list[0].mat.clone();
      mat.map = t;
      track(t);
      track(mat);
      return { cv, c: cv.getContext('2d')!, mat };
    });
    for (const [im, at] of spot) {
      const { c } = mats[at.sheet];
      const { width: w, height: h } = im;
      // its outermost pixels first, drawn out over the edge; then the picture
      c.drawImage(im, 0, 0, w, 1, at.x, at.y - EDGE, w, EDGE);
      c.drawImage(im, 0, h - 1, w, 1, at.x, at.y + h, w, EDGE);
      c.drawImage(im, 0, 0, 1, h, at.x - EDGE, at.y, EDGE, h);
      c.drawImage(im, w - 1, 0, 1, h, at.x + w, at.y, EDGE, h);
      c.drawImage(im, at.x, at.y);
    }
    for (const { m, mat, im } of list) {
      const at = spot.get(im)!;
      const { cv, mat: shared } = mats[at.sheet];
      const g = m.geometry.clone();
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < 4; i++) uv.setXY(i, (at.x + uv.getX(i) * im.width) / cv.width, 1 - (at.y + (1 - uv.getY(i)) * im.height) / cv.height);
      track(g);
      m.geometry = g;
      m.material = shared;
      mat.map?.dispose();
      gathered++;
    }
  }
  return gathered;
}

/**
 * Decals that differ only by their picture and how faint it is (the looks of a footprint, of a snow patch): the pictures
 * side by side on one sheet, each as faint as its material had it, so that all of them can be one mesh. Run it before
 * mergeDecals. The pictures are clear along their edges: nothing of a neighbour shows.
 */
export function gatherDecals(meshes: THREE.Mesh[], track: (d: THREE.BufferGeometry | THREE.Material | THREE.Texture) => void): void {
  const mats = [...new Set(meshes.map((m) => m.material as THREE.MeshStandardMaterial))];
  if (NO_MERGE || mats.length < 2) return;
  const size = mats.map((m) => m.map!.image as HTMLCanvasElement);
  const cv = document.createElement('canvas');
  cv.width = THREE.MathUtils.ceilPowerOfTwo(size.reduce((n, i) => n + i.width + EDGE * 2, 0));
  cv.height = THREE.MathUtils.ceilPowerOfTwo(Math.max(...size.map((i) => i.height)) + EDGE * 2);
  const c = cv.getContext('2d')!;
  const at: number[] = [];
  let x = EDGE;
  mats.forEach((m, i) => {
    c.globalAlpha = m.opacity;
    c.drawImage(size[i], x, EDGE);
    at.push(x);
    x += size[i].width + EDGE * 2;
  });
  const map = mats[0].map!.clone();
  map.source = new THREE.Source(cv);
  map.needsUpdate = true;
  const shared = mats[0].clone();
  shared.map = map;
  shared.opacity = 1;
  track(map);
  track(shared);
  const cut = new Map<string, THREE.BufferGeometry>();
  for (const m of meshes) {
    const i = mats.indexOf(m.material as THREE.MeshStandardMaterial);
    const key = m.geometry.uuid + i;
    let g = cut.get(key);
    if (!g) {
      g = m.geometry.clone();
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (at[i] + uv.getX(k) * size[i].width) / cv.width, 1 - (EDGE + (1 - uv.getY(k)) * size[i].height) / cv.height);
      track(g);
      cut.set(key, g);
    }
    m.geometry = g;
    m.material = shared;
  }
  for (const m of mats) m.map!.dispose();
}
