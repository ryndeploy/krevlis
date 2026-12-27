import * as THREE from 'three';

/**
 * What no one can see through the doorways is not drawn (2026-12-28, less lag). Sight (sight.ts) works by the part of a
 * place the eye is in, which is no use where the doors stand open for good: here each doorway is a gap, and what lies
 * past it is drawn only if it meets the wedge from the eye through that gap (and through every further gap on the way).
 * Seen from above only (x, z), and always on the side of drawing too much.
 *
 * Taken out by layer, as in Sight: the game keeps the say over `visible`.
 */
export interface Gap {
  /** The wall the gap is in: a line of constant x or z, and the gap's two ends along it. */
  axis: 'x' | 'z';
  at: number;
  from: number;
  to: number;
  /** A door with no glass stands in it: shut, nothing shows through. */
  shut?(): boolean;
}
export interface Rooms {
  /** Every room this box touches (none: always drawn). */
  of(box: THREE.Box3): string[];
  /** The room the eye is in; null: draw everything. */
  eye(p: THREE.Vector3): string | null;
  /** Every way to look from one room into another (a door, a window): the gaps on it, in the order the eye's line meets them. */
  ways(from: string, to: string): Gap[][];
  /** A box that stays whatever the doorways say (what a live mirror may show). */
  stays?(eye: THREE.Vector3, box: THREE.Box3): boolean;
}

/** Closer to a gap than this and everything past it may be seen. */
const NEAR = 0.45;
/** The torch and the head's sway are a little beside the eye: gaps are taken this much wider. */
const PAD = 0.3;
/** Round someone standing, arms and all. */
const BODY = new THREE.Box3(new THREE.Vector3(-0.9, -0.1, -0.9), new THREE.Vector3(0.9, 2.2, 0.9));

const through = (e: THREE.Vector3, g: Gap, b: THREE.Box3): boolean => {
  if (g.shut?.()) return false;
  const [eDeep, eSide] = g.axis === 'x' ? [e.x, e.z] : [e.z, e.x];
  const [d0, d1] = g.axis === 'x' ? [b.min.x, b.max.x] : [b.min.z, b.max.z];
  const [s0, s1] = g.axis === 'x' ? [b.min.z, b.max.z] : [b.min.x, b.max.x];
  const d = Math.abs(eDeep - g.at);
  if (d < NEAR) return true;
  const dir = eDeep < g.at ? 1 : -1;
  // how far past the wall the box begins and ends
  const near = Math.max(0, dir > 0 ? d0 - g.at : g.at - d1);
  const far = Math.max(0, dir > 0 ? d1 - g.at : g.at - d0);
  if (far === 0) return false; // on the eye's own side of the wall: not seen through a gap in it
  const edge = (side: number, t: number): number => eSide + ((side - eSide) * (d + t)) / d;
  const lo = Math.min(edge(g.from - PAD, near), edge(g.from - PAD, far));
  const hi = Math.max(edge(g.to + PAD, near), edge(g.to + PAD, far));
  return hi >= s0 && lo <= s1;
};

export class Doorways {
  private readonly list: { o: THREE.Mesh; box: THREE.Box3; mask: number; out: boolean; whose?: THREE.Object3D }[] = [];
  private readonly eye = new THREE.Vector3();
  private readonly box = new THREE.Box3();

  /** `apart`: what moves, comes and goes, or has rules of its own; always drawn. */
  constructor(
    root: THREE.Object3D,
    private rooms: Rooms,
    apart: Set<THREE.Object3D>,
    /** Someone standing in a room: all of them goes by the place they stand in. */
    people: THREE.Object3D[] = [],
  ) {
    for (const p of people) p.traverse((o) => (o as THREE.Mesh).isMesh && this.list.push({ o: o as THREE.Mesh, box: BODY, mask: o.layers.mask, out: false, whose: p }));
    apart = new Set([...apart, ...people]);
    const take = (o: THREE.Object3D): void => {
      if (apart.has(o)) return;
      const m = o as THREE.Mesh;
      if (m.isMesh && !(m as unknown as THREE.SkinnedMesh).isSkinnedMesh && m.geometry.attributes.position) {
        const many = m as unknown as THREE.InstancedMesh;
        if (many.isInstancedMesh) many.computeBoundingBox();
        else if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        this.list.push({ o: m, box: many.isInstancedMesh ? many.boundingBox! : m.geometry.boundingBox!, mask: m.layers.mask, out: false });
      }
      for (const c of o.children) take(c);
    };
    take(root);
  }

  /** Every frame, before it is drawn. */
  update(from: THREE.Object3D | THREE.Vector3): void {
    const e = (from as THREE.Object3D).isObject3D ? (from as THREE.Object3D).getWorldPosition(this.eye) : this.eye.copy(from as THREE.Vector3);
    const room = this.rooms.eye(e);
    for (const it of this.list) {
      const out = room !== null && this.hidden(e, room, it.whose ?? it.o, it.box);
      this.set(it, out);
    }
  }

  /** Everything back: for a frame that draws lasting shadows, which need what stands behind walls too. */
  all(): void {
    for (const it of this.list) this.set(it, false);
  }

  private set(it: (typeof this.list)[number], out: boolean): void {
    if (out === it.out) return;
    it.out = out;
    if (out) {
      it.mask = it.o.layers.mask;
      it.o.layers.mask = 0;
    } else it.o.layers.mask = it.mask;
  }

  private hidden(e: THREE.Vector3, room: string, o: THREE.Object3D, own: THREE.Box3): boolean {
    const b = this.box.copy(own).applyMatrix4(o.matrixWorld);
    if (this.rooms.stays?.(e, b)) return false;
    const at = this.rooms.of(b);
    if (!at.length) return false;
    for (const r of at) if (r === room || this.rooms.ways(room, r).some((w) => w.every((g) => through(e, g, b)))) return false;
    return true;
  }
}
