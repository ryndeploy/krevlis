import * as THREE from 'three';
import type { LevelBuilder } from '../game/level';
import { loadAssets } from '../game/assets';
import type { SwingDoor } from './tenement/build';

/**
 * GRAVEHILL police station from Blender (assets/models/station.glb), when there is one (design v2, GLB prep).
 * Without the file, or if it fails, the code-built station stays exactly as it is and nothing is shown.
 *
 * The file is built in the station zone's own coordinates (origin the middle of the front door's outer sill, +z
 * north into the building, -x east, metres, y up). What the model replaces: every plain mesh of the building and the
 * yard (walls, floors, ceilings, stairs, props, signs, the facade, the ground). What stays code-built: people, cars,
 * lamp posts, real lights, interactable proxies, weather, the door leaves unless the file has them.
 *
 * Names (case ignored):
 * - Col_<any>          a collision box: its bounding box, with its own height band (yMin/yMax from the box). With at
 *                      least one Col_ the code's static colliders are dropped; without any they are kept.
 * - Door_<id>          a door leaf, its origin on the hinge; it swings with the game's door <id> (front_out,
 *                      staff, homicide, briefing, lieutenant, ...). A double door's second leaf: Door_<id>_2.
 * - DoorLocked_<id>    the same for a door that stays shut (patrol, analysis, holding, ...).
 * - Sign_<any>         a sign: not a ray target.
 * - Light_<any>        a lit tube or bulb face: drawn at full brightness (the real lights stay code-built).
 * - Floor1_ / Floor2_  for the artist's sorting only; Col_ bands come from the boxes' own heights.
 */
export function loadStationModel(L: LevelBuilder, doors: (SwingDoor & { id: string })[]): void {
  // the code-built stand-in: plain meshes straight under the zone root (proxies are hidden and stay), and the
  // static colliders (door colliders stay: they open and shut)
  const doorCols = new Set<LevelBuilder['colliders'][number]>(doors.map((d) => d.collider));
  for (const o of L.root.children) if ((o as THREE.Mesh).isMesh && o.visible && !o.userData.fallbackFor) o.userData.fallbackFor = 'station';
  const staticCols = L.colliders.filter((c) => !doorCols.has(c));
  void present('station.glb').then((ok) => {
    if (!ok) return;
    let cols = 0;
    void loadAssets([{ id: 'station', file: 'station.glb', placeholder: false, replaces: 'station' }], {
      L,
      anchors: {},
      focus: {},
      // before the loader reads COL_ and merges meshes: banded colliders, and the named nodes kept whole
      transform: (root) => {
        const box = new THREE.Box3();
        const drop: THREE.Object3D[] = [];
        root.traverse((o) => {
          if (/^col_/i.test(o.name)) {
            box.setFromObject(o);
            L.colliders.push({ minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z, yMin: box.min.y, yMax: box.max.y });
            cols++;
            drop.push(o);
          } else if (/^(door|doorlocked|sign|light)_/i.test(o.name)) o.userData.stationNode = true; // userData: not merged
        });
        for (const o of drop) o.removeFromParent();
      },
      bind: {
        station: (root) => {
          if (cols) for (const c of staticCols) {
            const i = L.colliders.indexOf(c);
            if (i >= 0) L.colliders.splice(i, 1);
          }
          const named = new Map<string, THREE.Object3D>();
          root.traverse((o) => {
            if (o.userData.stationNode) named.set(o.name.toLowerCase(), o);
            if (/^sign_/i.test(o.name)) o.traverse((k) => (k.userData.noRay = true));
            if (/^light_/i.test(o.name))
              o.traverse((k) => {
                const m = (k as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
                if (!m || !('emissive' in m)) return;
                m.emissive.copy(m.color);
                m.emissiveIntensity = 1.4;
                k.userData.noRay = true;
                (k as THREE.Mesh).castShadow = false;
              });
          });
          // door leaves: the model's leaf goes onto the game's hinge (world place kept), the box leaf is hidden
          for (const d of doors)
            d.leaves.forEach((leaf, k) => {
              const key = k ? `_${k + 1}` : '';
              const n = named.get(`door_${d.id}${key}`.toLowerCase()) ?? named.get(`doorlocked_${d.id}${key}`.toLowerCase());
              if (!n) return;
              for (const c of leaf.g.children) c.visible = false;
              leaf.g.userData.bare = true;
              root.updateMatrixWorld(true);
              L.root.updateMatrixWorld(true);
              leaf.g.attach(n);
            });
        },
      },
    });
  });
}

/** Whether a model file is there (the dev server answers a missing file with the page itself, as HTML). */
async function present(file: string): Promise<boolean> {
  for (const url of [`./assets/models/${file}`, `./assets/models/${file}.json`]) {
    try {
      const r = await fetch(url, { method: 'HEAD' });
      if (r.ok && !(r.headers.get('content-type') ?? '').includes('text/html')) return true;
    } catch {
      /* not there */
    }
  }
  return false;
}
