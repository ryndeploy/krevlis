import * as THREE from 'three';
import type { LevelBuilder } from '../game/level';
import { mergeScenery } from '../game/mergeLevel';

/** A D-size cell (placeholder model): radius and length in metres. */
export const CELL_R = 0.017;
const CELL_LEN = 0.061;
/** The pack's card is this thick; the cells lie on it. */
export const CARD_T = 0.002;

/**
 * A spare pack (code-built placeholder): two D cells in a clear blister on a pale card, so it reads on a dark
 * floor in the flashlight. The cells: dark body, a muted copper band, steel ends and the + nub. The group's
 * origin is one cell radius above the surface it lies on. Nothing here is a ray target (the proxy is).
 */
export function makeSpareCell(L: LevelBuilder): THREE.Group {
  const g = new THREE.Group();
  const body = L.mat({ color: 0x2a302d, roughness: 0.45, metalness: 0.2 });
  const band = L.mat({ color: 0xa8743f, roughness: 0.35, metalness: 0.6 });
  const steel = L.mat({ color: 0xc9ccc6, roughness: 0.3, metalness: 0.9 });
  const card = L.mat({ color: 0xd8d3c2, roughness: 0.85 });
  const stripe = L.mat({ color: 0x9a3b2e, roughness: 0.8 });
  const blister = L.mat({ color: 0xffffff, roughness: 0.15, transparent: true, opacity: 0.18 });
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.Mesh(L.track(geo), mat);
    m.castShadow = L.castShadows;
    m.userData.noRay = true;
    g.add(m);
    return m;
  };
  const cardW = CELL_LEN + 0.03;
  const cardD = CELL_R * 4 + 0.03;
  mesh(new THREE.BoxGeometry(cardW, CARD_T, cardD), card).position.y = -CELL_R + CARD_T / 2;
  mesh(new THREE.BoxGeometry(0.012, CARD_T * 1.1, cardD), stripe).position.set(-cardW / 2 + 0.008, -CELL_R + CARD_T / 2, 0);
  for (const z of [-CELL_R * 1.05, CELL_R * 1.05]) {
    const part = (r: number, len: number, mat: THREE.Material, at: number) => {
      const m = mesh(new THREE.CylinderGeometry(r, r, len, 20), mat);
      m.rotation.z = Math.PI / 2;
      m.position.set(at, CARD_T, z);
    };
    part(CELL_R, CELL_LEN * 0.62, body, -CELL_LEN * 0.12);
    part(CELL_R * 1.002, CELL_LEN * 0.3, band, CELL_LEN * 0.33);
    part(CELL_R * 0.96, 0.002, steel, -CELL_LEN / 2 + 0.001);
    part(CELL_R * 0.96, 0.002, steel, CELL_LEN / 2 - 0.001);
    part(0.0045, 0.003, steel, CELL_LEN / 2 + 0.0015);
  }
  const bl = mesh(new THREE.BoxGeometry(CELL_LEN + 0.012, CELL_R * 2 + 0.004, CELL_R * 4 + 0.01), blister);
  bl.position.y = CARD_T + 0.001;
  bl.castShadow = false;
  mergeScenery(g, (x) => L.track(x));
  return g;
}
