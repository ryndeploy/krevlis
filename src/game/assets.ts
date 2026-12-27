import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadPacked } from '../demo/packed';
import type { LevelBuilder } from './level';
import { textures } from './textures';
import type { Collider } from './types';

/**
 * External 3D assets made in Blender and exported as .glb.
 *
 * Files live in `public/assets/models/`. Object names inside a file wire it
 * into the game without code:
 *   COL_*            → floor-plan collider (its XZ bounds), never rendered
 *   INSPECT_<id>     → moves/resizes the existing ray proxy `anchors[id]`
 *   CAM_<id>         → the point the inspect camera looks at (`focus[id]`)
 * Everything else is rendered.
 *
 * When a file is missing or fails, the code-built stand-in stays in place and
 * the failure is reported (console + a small on-screen notice).
 */
export interface AssetDef {
  id: string;
  /** File name under assets/models/. */
  file: string;
  position?: [number, number, number];
  rotationY?: number;
  scale?: number;
  /**
   * true = this file is still a temporary stand-in, not the final asset.
   * Placeholders are tinted and labelled so they are never mistaken for finished work.
   */
  placeholder: boolean;
  /** Tag of the code-built fallback objects/colliders this asset replaces. */
  replaces?: string;
}

export interface AssetTargets {
  L: LevelBuilder;
  anchors: Record<string, THREE.Object3D>;
  focus: Record<string, THREE.Vector3>;
  /** Optional hooks run after an asset loads, keyed by asset id (e.g. to drive moving parts by node name). */
  bind?: Record<string, (root: THREE.Object3D) => void>;
  /** Optional change applied to every model right after it is placed, before colliders are read. */
  transform?: (root: THREE.Object3D) => void;
}

export interface AssetReport {
  id: string;
  ok: boolean;
  placeholder: boolean;
  error?: string;
}

const MODEL_BASE = './assets/models/';

/** claude.ai artifact build: models come as {"glb": base64} (see vite.config.ts). */
const ARTIFACT = import.meta.env.MODE === 'artifact';

let loader: GLTFLoader | null = null;
function getLoader(): GLTFLoader {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    // Decode embedded textures through TextureLoader (<img>) in every build, as the artifact always did.
    // ImageBitmapLoader decodes on the main thread in a way that stalled the live site while playing.
    loader.register((parser) => {
      parser.textureLoader = textures as unknown as THREE.TextureLoader;
      return { name: 'krevlis_img_textures' };
    });
  }
  return loader;
}

/**
 * Node names the game looks up or moves on its own. A mesh under any of these (doors and hinges, fridge
 * doors and drawers, inspectable items, evidence, props swapped in by id, skins painted at run time,
 * collision and camera markers) is never merged, even when the mesh itself has no name.
 */
const KEEP_SEPARATE = /^(COL_|INSPECT_|CAM_|DOOR_|ITEM_|PROP_|SKIN_|DRAWER_|HINGE_|ANIM_)/;

/** Merge statistics of the last loadAssets call (read by the dev console and the perf check). */
export const mergeStats = { before: 0, after: 0, groups: 0 };

/** Dev only: `?nomerge` in the address loads the models without merging, to compare. */
const NO_MERGE = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('nomerge');

/**
 * Merges plain meshes that share a parent and a material into one mesh, so the GPU gets fewer draw
 * calls. The look is unchanged (the same material, geometry baked in place).
 * A mesh stays on its own when any of these holds:
 * - it, or any node above it inside the model, is named for the game (KEEP_SEPARATE), or is animated
 *   (a track in the file targets it or a node above it);
 * - it is hidden, skinned, has morph targets, several materials, or any userData;
 * - its parent is marked noMerge.
 */
function mergeStaticMeshes(root: THREE.Object3D, animated: Set<string>): void {
  const keep = (o: THREE.Object3D): boolean => {
    for (let n: THREE.Object3D | null = o; n && n !== root; n = n.parent) {
      if (n.name && (KEEP_SEPARATE.test(n.name) || animated.has(n.name) || animated.has(n.uuid))) return true;
      if (!n.visible) return true;
    }
    return false;
  };
  const groups = new Map<string, THREE.Mesh[]>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    mergeStats.before++;
    mergeStats.after++;
    if ((m as THREE.SkinnedMesh).isSkinnedMesh || m.name !== '' || !m.parent || m.parent.userData.noMerge) return;
    if (Array.isArray(m.material) || Object.keys(m.userData).length || m.morphTargetInfluences) return;
    if (keep(m)) return;
    const key = m.parent.uuid + '|' + m.material.uuid;
    const list = groups.get(key);
    if (list) list.push(m); else groups.set(key, [m]);
  });
  let removed = 0;
  if (!NO_MERGE) for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geos = list.map((m) => {
      const g = m.geometry.clone();
      g.applyMatrix4(m.matrix);
      return g;
    });
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue; // incompatible attributes: keep the originals
    const first = list[0];
    const mesh = new THREE.Mesh(merged, first.material);
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    first.parent!.add(mesh);
    for (const m of list) {
      m.removeFromParent();
      m.geometry.dispose(); // the source geometry is baked into the merged one
    }
    removed += list.length - 1;
    mergeStats.groups++;
  }
  mergeStats.after -= removed;
}

/** Fetch a wrapped model (our own file, allowed), decode it in memory, parse it. */
async function loadWrapped(url: string): Promise<GLTF> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { glb } = (await res.json()) as { glb: string };
  const bin = Uint8Array.from(atob(glb), (c) => c.charCodeAt(0));
  return getLoader().parseAsync(bin.buffer, MODEL_BASE);
}

/**
 * Runs `build` (which adds code-built boxes to the level) and tags everything it
 * added as the fallback for `tag`. Those objects are hidden once the asset loads.
 * Do not create interactable proxies inside `build`: they must stay visible to the ray.
 */
export function tagNew(L: LevelBuilder, tag: string, build: () => void): void {
  const kids = L.root.children.length;
  const cols = L.colliders.length;
  build();
  for (let i = kids; i < L.root.children.length; i++) L.root.children[i].userData.fallbackFor = tag;
  for (let i = cols; i < L.colliders.length; i++) L.colliders[i].fallbackFor = tag;
}

/** Marks code-built objects and colliders as the fallback for an asset tag. */
export function tagFallback(tag: string, obj: THREE.Object3D | null, collider?: Collider): void {
  if (obj) obj.userData.fallbackFor = tag;
  if (collider) collider.fallbackFor = tag;
}

/**
 * Final assets always load. Placeholders load only in `npm run dev`, in the
 * claude.ai artifact (a private preview, where ?debug can't be passed in), or
 * when the URL has ?debug — so the live site never shows unfinished models.
 */
function previewBuild(): boolean {
  return import.meta.env.DEV || import.meta.env.MODE === 'artifact' || new URLSearchParams(location.search).has('debug');
}

export function shouldUseAsset(def: AssetDef): boolean {
  if (!def.placeholder) return true;
  return previewBuild();
}

export async function loadAssets(
  defs: AssetDef[],
  t: AssetTargets,
  onProgress?: (done: number, total: number) => void,
): Promise<AssetReport[]> {
  const use = defs.filter(shouldUseAsset);
  let done = 0;
  onProgress?.(0, use.length);
  const reports = await Promise.all(
    use.map((d) =>
      loadOne(d, t).then((r) => {
        onProgress?.(++done, use.length);
        return r;
      }),
    ),
  );
  const failed = reports.filter((r) => !r.ok);
  if (failed.length) showNotice(failed.map((r) => `${r.id}: ${r.error}`));
  return reports;
}

/** One model file as it is, for things that are not level furniture (the player's body). */
export function loadModel(file: string): Promise<GLTF> {
  // the demo's page may not fetch, not even its own files (see demo/packed.ts)
  if (__DEMO__) return loadPacked(MODEL_BASE + file).then((bin) => getLoader().parseAsync(bin, MODEL_BASE));
  const url = MODEL_BASE + file + (ARTIFACT ? '.json' : '');
  return ARTIFACT ? loadWrapped(url) : getLoader().loadAsync(url);
}

async function loadOne(def: AssetDef, t: AssetTargets): Promise<AssetReport> {
  let gltf: GLTF;
  try {
    gltf = await loadModel(def.file);
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.error(`[assets] ${def.id} (${def.file}) failed to load — keeping the code-built fallback.`, e);
    return { id: def.id, ok: false, placeholder: def.placeholder, error };
  }

  const root = gltf.scene;
  root.name = `asset:${def.id}`;
  if (def.position) root.position.set(...def.position);
  root.rotation.y = def.rotationY ?? 0;
  root.scale.setScalar(def.scale ?? 1);
  root.updateMatrixWorld(true);
  if (t.transform) {
    t.transform(root);
    root.updateMatrixWorld(true);
  }
  const animated = new Set<string>();
  for (const clip of gltf.animations) for (const tr of clip.tracks) animated.add(tr.name.split('.')[0]);
  mergeStaticMeshes(root, animated);

  const box = new THREE.Box3();
  const special: THREE.Object3D[] = [];
  root.traverse((o) => {
    const name = o.name;
    if (name.startsWith('COL_')) {
      box.setFromObject(o);
      t.L.colliders.push({ minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z });
      special.push(o);
    } else if (name.startsWith('INSPECT_')) {
      const proxy = t.anchors[name.slice(8)];
      if (proxy) {
        box.setFromObject(o);
        // the proxy is a unit-free box mesh: resize it to the Blender volume
        const size = box.getSize(new THREE.Vector3());
        const geo = (proxy as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
        geo?.computeBoundingBox();
        const base = geo?.boundingBox?.getSize(new THREE.Vector3()) ?? new THREE.Vector3(1, 1, 1);
        proxy.scale.set(size.x / base.x, size.y / base.y, size.z / base.z);
        box.getCenter(proxy.position);
      } else console.warn(`[assets] ${def.id}: ${name} names no known interactable.`);
      special.push(o);
    } else if (name.startsWith('CAM_')) {
      const p = o.getWorldPosition(new THREE.Vector3());
      const key = name.slice(4);
      if (t.focus[key]) t.focus[key].copy(p);
      else t.focus[key] = p;
      special.push(o);
    } else if ((o as THREE.Mesh).isMesh) {
      const m = o as THREE.Mesh;
      m.castShadow = t.L.castShadows;
      m.receiveShadow = true;
      track(m, t.L);
      if (def.placeholder) markPlaceholder(m);
    }
  });
  for (const o of special) o.removeFromParent();

  // hand over from the code-built stand-in
  if (def.replaces) {
    const tag = def.replaces;
    t.L.root.traverse((o) => {
      if (o.userData.fallbackFor === tag) o.visible = false;
    });
    for (let i = t.L.colliders.length - 1; i >= 0; i--) if (t.L.colliders[i].fallbackFor === tag) t.L.colliders.splice(i, 1);
  }

  t.bind?.[def.id]?.(root);

  if (gltf.animations.length) {
    root.userData.mixer = new THREE.AnimationMixer(root);
    root.userData.clips = gltf.animations;
  }
  t.L.root.add(root);
  return { id: def.id, ok: true, placeholder: def.placeholder };
}

function track(m: THREE.Mesh, L: LevelBuilder): void {
  L.track(m.geometry);
  const mats = Array.isArray(m.material) ? m.material : [m.material];
  for (const mat of mats) {
    L.track(mat);
    for (const v of Object.values(mat)) if (v instanceof THREE.Texture) L.track(v);
  }
}

/** Flags a placeholder mesh (see assets.ts). */
function markPlaceholder(m: THREE.Mesh): void {
  const mats = Array.isArray(m.material) ? m.material : [m.material];
  // No colour tint any more: in the dark CCTV look the old magenta tint turned every placeholder pink,
  // so the real colours could not be judged. Placeholders stay flagged here and in assets.ts
  // (placeholder: true), and the live site still never loads them.
  void mats;
  m.userData.placeholder = true;
}

function showNotice(lines: string[]): void {
  if (!previewBuild()) return;
  const el = document.createElement('div');
  el.style.cssText =
    'position:fixed;left:8px;bottom:8px;z-index:9999;max-width:60vw;padding:6px 10px;font:12px monospace;color:#ffb3b3;background:rgba(40,0,0,.85);border:1px solid #a33;pointer-events:none;white-space:pre-wrap';
  el.textContent = `3D asset load failed (fallback in use):\n${lines.join('\n')}`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 12000);
}
