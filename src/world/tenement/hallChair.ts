import * as THREE from 'three';
import { loadModel } from '../../game/assets';
import { mergeLevel } from '../../game/mergeLevel';
import type { Collider } from '../../game/types';
import type { LevelBuilder } from '../../game/level';
import { LEVELS } from './plan';

/** By 307's door, its back to the wall (3F corridor, metres). */
const AT = { x: -0.7, z: 4.55 };

/**
 * An old chair standing in the corridor by 307 (CHAPTER 02 ACT 04, 2026-12-27, approved by the user). Nobody moves it.
 * When it has been out of his sight it faces him; it is never seen to turn. Nothing is said of it.
 */
export class HallChair {
  readonly group = new THREE.Group();
  readonly ready: Promise<void>;
  /** From here on it turns (before, it is only a chair). */
  awake = false;
  private away = 0;
  private turns = 0;

  constructor(L: LevelBuilder, floor: THREE.Object3D) {
    this.group.name = 'ANIM_HALL_CHAIR';
    this.group.position.set(AT.x, LEVELS['3F'], AT.z);
    this.group.rotation.y = Math.PI / 2;
    floor.add(this.group);
    const y = LEVELS['3F'];
    const body: Collider = { minX: AT.x - 0.26, maxX: AT.x + 0.26, minZ: AT.z - 0.26, maxZ: AT.z + 0.26, yMin: y - 0.05, yMax: y + 0.9 };
    L.colliders.push(body);
    this.ready = loadModel('chair_briefing.glb')
      .then((g) => {
        this.group.add(g.scene);
        g.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          m.castShadow = m.receiveShadow = true;
          L.track(m.geometry);
          for (const x of [m.material].flat()) L.track(x);
        });
        mergeLevel(this.group, [], (x) => L.track(x), true, true, false);
      })
      .catch((e: unknown) => {
        console.warn('chair_briefing.glb', e);
        L.colliders.splice(L.colliders.indexOf(body), 1);
      });
  }

  /** `eye` where he looks from, `ahead` which way. */
  update(dt: number, eye: THREE.Vector3, ahead: THREE.Vector3): void {
    if (!this.awake || this.turns >= 4) return;
    const dx = eye.x - AT.x;
    const dz = eye.z - AT.z;
    const far = Math.hypot(dx, dz);
    // well outside the picture, for a while
    const hid = (-dx * ahead.x - dz * ahead.z) / (far * Math.hypot(ahead.x, ahead.z) || 1) < 0.15;
    this.away = hid && far > 0.9 && far < 16 && Math.abs(eye.y - LEVELS['3F']) < 2.4 ? this.away + dt : 0;
    if (this.away < 0.7) return;
    const yaw = Math.atan2(dx, dz);
    const off = Math.abs(Math.atan2(Math.sin(yaw - this.group.rotation.y), Math.cos(yaw - this.group.rotation.y)));
    if (off < 0.4) return;
    this.group.rotation.y = yaw;
    this.away = 0;
    this.turns++;
  }
}
