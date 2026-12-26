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

/** The materials that take colour, roughness and metalness from the vertices: one per side and shading. */
const painted = new Map<string, THREE.MeshStandardMaterial>();
const NO_PATCH = THREE.Material.prototype.onBeforeCompile;

/**
 * Two plain materials (a colour, a roughness, a metalness, no picture) differ only in numbers, yet each costs a draw call
 * of its own: well over half of what the station drew. With the numbers written on the vertices they are one material.
 * The picture is the same. Null: this one must stay as it is (pictures, glow, glass, or changed later: userData.live).
 */
function plainKey(m: THREE.Material): string | null {
  const s = m as THREE.MeshStandardMaterial;
  if (s.type !== 'MeshStandardMaterial' || s.transparent || !s.visible || s.vertexColors || s.wireframe || s.alphaTest || s.userData.live) return null;
  if (s.map || s.normalMap || s.roughnessMap || s.metalnessMap || s.bumpMap || s.emissiveMap || s.alphaMap || s.aoMap || s.lightMap || s.envMap || s.displacementMap) return null;
  if (s.emissive.getHex() !== 0 || s.opacity !== 1 || s.onBeforeCompile !== NO_PATCH || s.polygonOffset || !s.depthWrite || !s.depthTest || !s.fog || !s.toneMapped) return null;
  return `${s.side}|${s.flatShading}|${s.shadowSide}`;
}

function paintedMaterial(like: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const key = plainKey(like)!;
  let m = painted.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ vertexColors: true, side: like.side, flatShading: like.flatShading, shadowSide: like.shadowSide });
    m.name = 'painted';
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 finish;\nvarying vec2 vFinish;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFinish;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;');
    };
    m.customProgramCacheKey = () => 'painted';
    painted.set(key, m);
  }
  return m;
}

/** A mesh's geometry in the space of `at`, with its material's numbers on every vertex. */
function paint(m: THREE.Mesh, at: THREE.Matrix4): THREE.BufferGeometry {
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
  const fin = new Uint16Array(n * 2);
  const u = (v: number): number => Math.round(THREE.MathUtils.clamp(v, 0, 1) * 65535);
  const c = [u(mat.color.r), u(mat.color.g), u(mat.color.b), 65535];
  const f = [u(mat.roughness), u(mat.metalness)];
  for (let i = 0; i < n; i++) {
    col.set(c, i * 4);
    fin.set(f, i * 2);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  g.setAttribute('finish', new THREE.BufferAttribute(fin, 2, true));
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
const paintable = (m: THREE.Mesh): boolean => !!m.geometry.attributes.normal && !m.geometry.morphAttributes.position && !Array.isArray(m.material) && plainKey(m.material) !== null;

export function mergeLevel(
  root: THREE.Object3D,
  keep: Iterable<THREE.Object3D>,
  track: (g: THREE.BufferGeometry) => void,
  /** Merge what is only tagged `noRay` too, among itself; the merged mesh keeps the tag. */
  noRay = false,
  /** Plain colours together too (see plainKey). For places whose code changes no plain material later. */
  plain = false,
): MergeReport {
  root.updateMatrixWorld(true);
  const kept = new Set<THREE.Object3D>();
  for (const k of keep) k.traverse((o) => kept.add(o));

  const blocked = (m: THREE.Object3D): boolean => {
    for (let n: THREE.Object3D | null = m; n && n !== root; n = n.parent) {
      if (!n.visible || kept.has(n)) return true;
      // GLTFLoader copies every node's original name into userData.name: that alone is not a reason
      if (Object.keys(n.userData).some((k) => k !== 'name' && !(noRay && k === 'noRay'))) return true;
      if (n.name && KEEP_NAME.test(n.name)) return true;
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
    const key = plain && paintable(m) ? [m.parent.uuid, noRay && !!m.userData.noRay, plainKey(mat), m.castShadow, m.receiveShadow, m.frustumCulled, 'painted'].join('|') : [m.parent.uuid, noRay && !!m.userData.noRay, mat.uuid, m.castShadow, m.receiveShadow, m.frustumCulled, g.index ? 'i' : 'n', attrs, g.morphAttributes && Object.keys(g.morphAttributes).length].join('|');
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
      const mixed = list.some((m) => m.material !== list[0].material) || (plain && paintable(list[0]));
      const geos = list.map((m) => {
        m.updateMatrix();
        if (mixed) return paint(m, m.matrix);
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
      const mesh = new THREE.Mesh(merged, mixed ? paintedMaterial(first.material as THREE.MeshStandardMaterial) : first.material);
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
export function mergeScenery(root: THREE.Object3D, track: (g: THREE.BufferGeometry) => void): number {
  if (NO_MERGE) return 0;
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const groups = new Map<string, THREE.Mesh[]>();
  root.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || (m as THREE.InstancedMesh).isInstancedMesh || m.morphTargetInfluences || m.children.length) return;
    if (Array.isArray(m.material) || !m.material.visible || m.material.transparent || m.renderOrder !== 0) return;
    const g = m.geometry;
    const key = paintable(m) ? [plainKey(m.material), m.castShadow, m.receiveShadow, !!m.userData.noRay, 'painted'].join('|') : [m.material.uuid, m.castShadow, m.receiveShadow, !!m.userData.noRay, g.index ? 'i' : 'n', Object.keys(g.attributes).sort().join()].join('|');
    const list = groups.get(key);
    if (list) list.push(m);
    else groups.set(key, [m]);
  });
  let removed = 0;
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const mixed = paintable(list[0]);
    const geos = list.map((m) => {
      const at = inv.clone().multiply(m.matrixWorld);
      if (mixed) return paint(m, at);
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
    const mesh = new THREE.Mesh(merged, mixed ? paintedMaterial(list[0].material as THREE.MeshStandardMaterial) : list[0].material);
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
 * Flat decals (snow patches, footprints...) laid one by one: those sharing a material become one mesh, in their
 * parent's space. Transparent on purpose (mergeLevel leaves those alone); fine for decals that lie flat and do not
 * overlap in a way the eye can sort. Mirrored copies (negative scale) come out wound the other way: give their
 * material DoubleSide. The merged meshes carry `noRay`, like the decals did.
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
/** Each picture's own edge is drawn this much further round it: seen small, it must not take on its neighbour's colour. */
const EDGE = 8;

/**
 * Small drawn pictures (door numbers, signs: a canvas each, on a flat panel) gathered on a few big sheets, so that they
 * share one material and can become one mesh. Until 2026-12-26 the 150 door plates of the building were 150 materials,
 * and as many draw calls again in the block across the road. Every picture keeps its pixels. Only for pictures that are
 * never drawn again: run it before mergeLevel / mergeScenery.
 */
export function gatherPictures(root: THREE.Object3D, track: (d: THREE.BufferGeometry | THREE.Material | THREE.Texture) => void): number {
  if (NO_MERGE) return 0;
  type Panel = { m: THREE.Mesh; mat: THREE.MeshStandardMaterial; im: HTMLCanvasElement };
  const alike = new Map<string, Panel[]>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!m.isMesh || !mat.isMeshStandardMaterial || mat.transparent || !mat.map || m.geometry.attributes.position.count !== 4) return;
    const t = mat.map;
    const im = t.image as HTMLCanvasElement;
    if (!(im instanceof HTMLCanvasElement) || im.width > SMALL || im.height > SMALL) return;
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
