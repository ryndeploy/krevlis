import * as THREE from 'three';
import type { Collider, SurfaceZone } from './types';

/**
 * Small helper for blocking out rooms from boxes. Everything it creates is
 * tracked so the whole level can be disposed in one call.
 */
export class LevelBuilder {
  readonly root = new THREE.Group();
  readonly colliders: Collider[] = [];
  readonly surfaces: SurfaceZone[] = [];
  private disposables = new Set<{ dispose(): void }>();
  castShadows = true;

  track<T extends { dispose(): void }>(d: T): T {
    this.disposables.add(d);
    return d;
  }

  mat(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    const m = this.track(new THREE.MeshStandardMaterial(params));
    for (const key of ['map', 'normalMap', 'roughnessMap', 'alphaMap', 'emissiveMap'] as const) {
      const tex = params[key];
      if (tex) this.track(tex);
    }
    return m;
  }

  /** A box mesh positioned by its min/max corners. */
  box(
    min: [number, number, number],
    max: [number, number, number],
    material: THREE.Material,
    opts: { collide?: boolean; parent?: THREE.Object3D; shadow?: boolean } = {},
  ): THREE.Mesh {
    const sx = max[0] - min[0];
    const sy = max[1] - min[1];
    const sz = max[2] - min[2];
    const geo = this.track(new THREE.BoxGeometry(sx, sy, sz));
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    const shadow = opts.shadow ?? true;
    mesh.castShadow = shadow && this.castShadows;
    mesh.receiveShadow = true;
    (opts.parent ?? this.root).add(mesh);
    if (opts.collide) this.colliders.push({ minX: min[0], maxX: max[0], minZ: min[2], maxZ: max[2] });
    return mesh;
  }

  /** A vertical wall slab, `t` thick, from (x0,z0) to (x1,z1) along one axis. */
  wall(x0: number, z0: number, x1: number, z1: number, h: number, material: THREE.Material, t = 0.14, y0 = 0): THREE.Mesh {
    const ht = t / 2;
    const min: [number, number, number] = [Math.min(x0, x1) - (x0 === x1 ? ht : 0), y0, Math.min(z0, z1) - (z0 === z1 ? ht : 0)];
    const max: [number, number, number] = [Math.max(x0, x1) + (x0 === x1 ? ht : 0), y0 + h, Math.max(z0, z1) + (z0 === z1 ? ht : 0)];
    const m = this.box(min, max, material, { collide: y0 < 1, shadow: false });
    // walls always cast shadows, whatever the quality: lights (the flashlight above all) must not shine through them
    m.castShadow = true;
    return m;
  }

  /** Wall along X or Z with door openings ([from, to] along the wall). */
  wallWithGaps(
    axis: 'x' | 'z',
    fixed: number,
    from: number,
    to: number,
    gaps: [number, number][],
    h: number,
    doorH: number,
    material: THREE.Material,
  ): void {
    let cur = from;
    const seg = (a: number, b: number, y0: number, hh: number) => {
      if (b - a < 0.01) return;
      if (axis === 'x') this.wall(a, fixed, b, fixed, hh, material, 0.14, y0);
      else this.wall(fixed, a, fixed, b, hh, material, 0.14, y0);
    };
    for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
      seg(cur, a, 0, h);
      seg(a, b, doorH, h - doorH); // lintel
      cur = b;
    }
    seg(cur, to, 0, h);
  }

  /** Horizontal plane (floor/ceiling) covering a rectangle. */
  plane(x0: number, z0: number, x1: number, z1: number, y: number, material: THREE.Material, faceDown = false): THREE.Mesh {
    const geo = this.track(new THREE.PlaneGeometry(x1 - x0, z1 - z0));
    const m = new THREE.Mesh(geo, material);
    m.rotation.x = faceDown ? Math.PI / 2 : -Math.PI / 2;
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    m.receiveShadow = true;
    this.root.add(m);
    return m;
  }

  /** An invisible box used only as a ray target for an interactable. */
  proxy(center: [number, number, number], size: [number, number, number]): THREE.Mesh {
    const geo = this.track(new THREE.BoxGeometry(...size));
    const m = new THREE.Mesh(geo, PROXY_MAT);
    m.position.set(...center);
    m.visible = false;
    this.root.add(m);
    return m;
  }

  surface(minX: number, maxX: number, minZ: number, maxZ: number, surface: SurfaceZone['surface']): void {
    this.surfaces.push({ minX, maxX, minZ, maxZ, surface });
  }

  dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.disposables.clear();
    this.root.removeFromParent();
  }
}

const PROXY_MAT = new THREE.MeshBasicMaterial({ visible: false });
