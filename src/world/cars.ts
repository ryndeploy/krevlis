import * as THREE from 'three';
import type { LevelBuilder } from '../game/level';
import { mergeDecals, mergeScenery } from '../game/mergeLevel';
import { canvasTex } from './kit';
import { muckTex, treadTex } from './grime';
import { SnowCaps } from './snowCap';

/**
 * A detailed four-door saloon (design v2.7, 8): the GRAVEHILL POLICE patrol car parked in the street, and the plain
 * cars that sometimes pass on the road. Built in its own frame: 4.8 m long along z with its nose at -z, 1.8 m wide,
 * standing on y 0 (the old box sedan's size, so the patrol anchor and collider still fit it).
 *
 * The body is the car's side outline (hood, belt line, boot, the two wheel arches) extruded across its width with a
 * rounded bevel, the glasshouse a second, narrower outline on top, then the separate parts: wheels with rims,
 * bumpers, grille, lamps, mirrors, number plates; for the police car the white doors, their lettering and badge, and
 * the light bar.
 */

export interface SedanOpts {
  /** Body colour. The police car is black with white doors and roof. */
  paint: number;
  /** Its colour is changed later, by `g.userData.paint`. */
  repaint?: boolean;
  police?: boolean;
  /** Number plate text. */
  plate?: string;
  /** Headlights and tail lights on (a moving car): glowing lamps. What they throw on the road is `CarLights`. */
  lit?: boolean;
  /** Snow lying on roof, bonnet and boot (a parked car). */
  snowy?: boolean;
}

export interface Sedan {
  g: THREE.Group;
  /** The light bar's two lights, red then blue (police only), for the caller to flash. */
  bar: THREE.PointLight[];
}

const LEN = 2.42;
const HALF_W = 0.9;
const BEVEL = 0.06;

/** The side outline in (u, y): u is along the car, nose at +u (turned to -z when placed). */
function bodyShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(LEN, 0.4);
  s.lineTo(LEN + 0.03, 0.7);
  s.quadraticCurveTo(LEN, 0.85, 2.2, 0.87);
  s.lineTo(1.2, 0.95);
  s.lineTo(-1.55, 0.97);
  s.lineTo(-2.28, 0.93);
  s.quadraticCurveTo(-LEN - 0.02, 0.9, -LEN - 0.03, 0.72);
  s.lineTo(-LEN, 0.4);
  s.lineTo(-1.97, 0.38);
  s.absarc(-1.5, 0.33, 0.47, Math.PI - 0.1, 0.1, true);
  s.lineTo(1.03, 0.38);
  s.absarc(1.5, 0.33, 0.47, Math.PI - 0.1, 0.1, true);
  s.lineTo(LEN, 0.4);
  return s;
}

function cabinShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(1.15, 0.94);
  s.quadraticCurveTo(0.7, 1.25, 0.3, 1.4);
  s.lineTo(-0.85, 1.42);
  s.quadraticCurveTo(-1.25, 1.25, -1.6, 0.96);
  s.lineTo(1.15, 0.94);
  return s;
}

function roofShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0.32, 1.39);
  s.lineTo(-0.87, 1.41);
  s.lineTo(-0.85, 1.46);
  s.lineTo(0.3, 1.44);
  s.lineTo(0.32, 1.39);
  return s;
}

/** An outline extruded across the car, centred on x 0, turned so +u points to -z. */
function extrude(L: LevelBuilder, shape: THREE.Shape, halfW: number, bevel: number, mat: THREE.Material): THREE.Mesh {
  const depth = 2 * (halfW - bevel);
  const geo = L.track(
    new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 3, curveSegments: 14 }),
  );
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function plateTex(L: LevelBuilder, text: string): THREE.CanvasTexture {
  return canvasTex(L, 256, 64, (c) => {
    c.fillStyle = '#e4e2d8';
    c.fillRect(0, 0, 256, 64);
    c.strokeStyle = '#1b1d22';
    c.lineWidth = 4;
    c.strokeRect(3, 3, 250, 58);
    c.fillStyle = '#1b1d22';
    c.font = 'bold 40px "Courier New", monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 128, 34);
  });
}

/** The door lettering: a star badge, GRAVEHILL / POLICE, the car number. Drawn once, mirrored for the other side. */
function doorTex(L: LevelBuilder, number: string): THREE.CanvasTexture {
  return canvasTex(L, 512, 192, (c) => {
    c.clearRect(0, 0, 512, 192);
    // the badge: a gold seven-point star in a ring
    const cx = 82;
    const cy = 96;
    c.fillStyle = '#b8964a';
    c.beginPath();
    c.arc(cx, cy, 62, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#1b1d22';
    c.beginPath();
    c.arc(cx, cy, 54, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#c9a659';
    c.beginPath();
    for (let i = 0; i < 14; i++) {
      const r = i % 2 === 0 ? 48 : 22;
      const a = -Math.PI / 2 + (i * Math.PI) / 7;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
    c.fill();
    c.fillStyle = '#1b1d22';
    c.font = 'bold 15px Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText('GPD', cx, cy + 5);
    // the words
    c.textAlign = 'left';
    c.fillStyle = '#16181c';
    c.font = 'bold 50px Arial, sans-serif';
    c.fillText('GRAVEHILL', 165, 82);
    c.font = 'bold 62px Arial, sans-serif';
    c.fillText('POLICE', 165, 146);
    c.font = 'bold 22px Arial, sans-serif';
    c.fillStyle = '#3a3d44';
    c.fillText(number, 400, 170);
  });
}

/**
 * What the lamps of moving cars throw: a beam ahead on the road and a red glow behind. A few sets for all the cars, worn
 * by those nearest the eye (2026-12-27, less lag: each of six cars had its own two lights, and every pixel of the street
 * worked out all twelve, those of the cars put away too). A set changes cars only while it is dark, so nothing jumps.
 */
export class CarLights {
  private sets: { g: THREE.Group; beam: THREE.SpotLight; glow: THREE.PointLight; car: THREE.Object3D | null; on: number }[] = [];

  constructor(
    private root: THREE.Object3D,
    count: number,
    /** Seconds to come up or go down. */
    private fade = 0.35,
  ) {
    for (let i = 0; i < count; i++) {
      const g = new THREE.Group();
      const beam = new THREE.SpotLight(0xfff0d0, 0, 26, 0.5, 0.6, 1.4);
      beam.position.set(0, 0.75, -LEN);
      beam.target.position.set(0, 0, -LEN - 10);
      const glow = new THREE.PointLight(0xff2010, 0, 4, 2);
      glow.position.set(0, 0.75, LEN + 0.4);
      g.add(beam, beam.target, glow);
      root.add(g);
      this.sets.push({ g, beam, glow, car: null, on: 0 });
    }
  }

  /** Every frame. cars: those on the road, in `root`'s own space, as `eye` is. */
  update(dt: number, cars: THREE.Object3D[], eye: THREE.Vector3): void {
    const near = [...cars].sort((a, b) => Math.abs(a.position.x - eye.x) + Math.abs(a.position.z - eye.z) - Math.abs(b.position.x - eye.x) - Math.abs(b.position.z - eye.z)).slice(0, this.sets.length);
    const free = near.filter((c) => !this.sets.some((s) => s.car === c));
    for (const s of this.sets) {
      const keep = !!s.car && near.includes(s.car);
      if (s.car && !cars.includes(s.car)) s.on = 0; // off the road
      else s.on = THREE.MathUtils.clamp(s.on + (keep ? dt : -dt) / this.fade, 0, 1);
      if (!keep && s.on === 0) s.car = free.shift() ?? null;
      if (s.car) {
        s.g.position.copy(s.car.position);
        s.g.rotation.copy(s.car.rotation);
      }
      s.beam.intensity = 14 * s.on;
      s.glow.intensity = 1.2 * s.on;
    }
  }

  dispose(): void {
    for (const s of this.sets) this.root.remove(s.g);
  }
}

export function buildSedan(L: LevelBuilder, o: SedanOpts): Sedan {
  const g = new THREE.Group();
  const paint = L.mat({ color: o.paint, roughness: 0.32, metalness: 0.55 });
  // a passing car comes back in another colour (world.ts)
  paint.userData.live = !!o.repaint;
  const white = L.mat({ color: 0xe8e8e4, roughness: 0.35, metalness: 0.3 });
  const glass = L.mat({ color: 0x0a0d10, roughness: 0.08, metalness: 0.8 });
  const trim = L.mat({ color: 0x141517, roughness: 0.6, metalness: 0.2 });
  // the tyre's side carries the tread (grooves, a little packed snow in them)
  const tread = treadTex(L);
  tread.repeat.set(2, 1);
  const tyre = L.mat({ map: tread, color: 0xb8b8b8, roughness: 0.95 });
  const rim = L.mat({ color: 0x8a8d90, roughness: 0.35, metalness: 0.8 });
  const snowMat = L.mat({ color: 0xc4c9c8, roughness: 1 });
  /** What lies flat on both flanks: the lettering, and the muck over it. */
  const flanks: THREE.Mesh[] = [];
  const add = (m: THREE.Mesh) => {
    g.add(m);
    return m;
  };
  const box = (min: [number, number, number], max: [number, number, number], mat: THREE.Material, shadow = false) => L.box(min, max, mat, { parent: g, shadow });

  add(extrude(L, bodyShape(), HALF_W, BEVEL, paint));
  add(extrude(L, cabinShape(), HALF_W - 0.1, 0.04, glass));
  add(extrude(L, roofShape(), HALF_W - 0.08, 0.03, o.police ? white : paint));
  // pillars: the B pillar each side, the A and C as thin dark strips
  for (const sx of [-1, 1]) {
    box([sx * (HALF_W - 0.11) - 0.02, 0.95, 0.12], [sx * (HALF_W - 0.11) + 0.02, 1.41, 0.24], trim);
  }
  // bumpers, grille, sills
  box([-0.88, 0.3, -LEN - 0.1], [0.88, 0.52, -LEN + 0.08], trim, true);
  box([-0.88, 0.3, LEN - 0.08], [0.88, 0.52, LEN + 0.1], trim, true);
  // (these and the lamps stand proud of the body's rounded edge: until 2027-01-02 they ended 4 cm inside it, unseen)
  box([-0.45, 0.56, -LEN - 0.09], [0.45, 0.72, -LEN + 0.02], trim);
  for (const sx of [-1, 1]) box([sx * HALF_W - 0.03, 0.34, -1.0], [sx * HALF_W + 0.03, 0.42, 1.0], trim);
  // mirrors
  for (const sx of [-1, 1]) {
    box([sx * 0.92, 0.98, -1.12], [sx * 1.04, 1.08, -1.0], o.police ? paint : paint, true);
    box([sx * 0.9, 0.98, -1.08], [sx * 0.94, 1.02, -1.02], trim);
  }
  // wheels: tyre, rim, hub nut
  const tyreGeo = L.track(new THREE.CylinderGeometry(0.33, 0.33, 0.23, 24));
  const rimGeo = L.track(new THREE.CylinderGeometry(0.2, 0.2, 0.235, 16));
  const hubGeo = L.track(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 8));
  for (const [x, z] of [
    [-0.8, -1.5],
    [0.8, -1.5],
    [-0.8, 1.5],
    [0.8, 1.5],
  ]) {
    for (const [geo, mat] of [
      [tyreGeo, tyre],
      [rimGeo, rim],
      [hubGeo, trim],
    ] as const) {
      const w = new THREE.Mesh(geo, mat);
      w.rotation.z = Math.PI / 2;
      w.position.set(x, 0.33, z);
      w.castShadow = geo === tyreGeo;
      g.add(w);
    }
  }
  // lamps
  const head = o.lit
    ? L.track(new THREE.MeshBasicMaterial({ color: 0xfff4de }))
    : L.track(new THREE.MeshStandardMaterial({ color: 0xd8d8d0, emissive: 0xfff1d6, emissiveIntensity: 0.05, roughness: 0.2 }));
  const tail = L.track(new THREE.MeshStandardMaterial({ color: 0x4a0a08, emissive: 0xff2010, emissiveIntensity: o.lit ? 1.6 : 0.15, roughness: 0.3 }));
  for (const sx of [-1, 1]) {
    box([sx * 0.62 - 0.2, 0.66, -LEN - 0.095], [sx * 0.62 + 0.2, 0.78, -LEN + 0.04], head);
    box([sx * 0.66 - 0.18, 0.66, LEN - 0.04], [sx * 0.66 + 0.18, 0.8, LEN + 0.095], tail);
  }
  // number plates, front and back
  const plate = L.mat({ map: plateTex(L, o.plate ?? 'GH 4127'), roughness: 0.6 });
  const pGeo = L.track(new THREE.PlaneGeometry(0.52, 0.13));
  const pf = new THREE.Mesh(pGeo, plate);
  pf.position.set(0, 0.42, -LEN - 0.105);
  pf.rotation.y = Math.PI;
  g.add(pf);
  const pb = new THREE.Mesh(pGeo, plate);
  pb.position.set(0, 0.42, LEN + 0.105);
  g.add(pb);

  if (o.snowy) {
    // snow and road muck thrown up along the bottom of both sides, between the wheel arches
    const muck = L.mat({ map: muckTex(L), transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
    const mGeo = L.track(new THREE.PlaneGeometry(2.3, 0.5));
    for (const sx of [-1, 1]) {
      const m = new THREE.Mesh(mGeo, muck);
      m.position.set(sx * (HALF_W + 0.035), 0.58, 0);
      m.rotation.y = (sx * Math.PI) / 2;
      m.userData.noRay = true;
      g.add(m);
      flanks.push(m);
    }
    // snow lying on the roof (round the light bar), and along the sloping bonnet and boot, tilted to lie on them
    box([-0.6, 1.455, -0.28], [0.6, 1.49, -0.02], snowMat);
    box([-0.6, 1.455, 0.32], [0.6, 1.49, 0.84], snowMat);
    const slab = (z0: number, y0: number, z1: number, y1: number) => {
      const len = Math.hypot(z1 - z0, y1 - y0);
      const m = new THREE.Mesh(L.track(new THREE.BoxGeometry(1.5, 0.03, len)), snowMat);
      m.position.set(0, (y0 + y1) / 2 + 0.03, (z0 + z1) / 2);
      m.rotation.x = Math.atan2(y1 - y0, z1 - z0) * -1;
      g.add(m);
    };
    slab(-2.15, 0.875, -1.25, 0.945);
    slab(1.62, 0.965, 2.2, 0.935);
    // (2026-12-22, user request) soft snow piled over the flat layers: uneven mounds on the roof, drifts down the
    // bonnet and boot, a rounded lip along the roof's edges; never the same on two cars
    const caps = new SnowCaps(Math.floor(Math.random() * 1e6) + 1);
    for (let k = 0; k < 5; k++) caps.lump([(Math.random() - 0.5) * 0.9, 1.48, -0.2 + Math.random() * 0.95], 0.22 + Math.random() * 0.2, 0.18 + Math.random() * 0.14, 0.04 + Math.random() * 0.05, 3, 8);
    for (const sx of [-1, 1]) caps.ridge([sx * 0.6, 1.48, -0.26], [sx * 0.6, 1.48, 0.82], 0.1, 0.035);
    const along = (z0: number, y0: number, z1: number, y1: number, n: number) => {
      for (let k = 0; k < n; k++) {
        const t = (k + 0.3 + Math.random() * 0.4) / n;
        caps.lump([(Math.random() - 0.5) * 1.1, y0 + (y1 - y0) * t + 0.035, z0 + (z1 - z0) * t], 0.22 + Math.random() * 0.18, 0.16 + Math.random() * 0.1, 0.03 + Math.random() * 0.03, 3, 8);
      }
    };
    along(-2.15, 0.875, -1.25, 0.945, 4);
    along(1.62, 0.965, 2.2, 0.935, 3);
    delete caps.mesh(L, snowMat, g).userData.noRay; // it lies on the roof, which stops a ray anyway: one mesh with it
  }

  const bar: THREE.PointLight[] = [];
  if (o.police) {
    // white front doors and rear doors, both sides, on the flat of the body; the lettering over them
    const lettering = L.track(new THREE.MeshStandardMaterial({ map: doorTex(L, o.plate ? `CAR ${o.plate.slice(-2)}` : 'CAR 27'), transparent: true, roughness: 0.4 }));
    for (const sx of [-1, 1]) {
      // 1 cm proud of the body's flank (it was 4 mm, and the two flickered through each other)
      box([Math.min(sx * (HALF_W - 0.004), sx * (HALF_W + 0.01)), 0.44, -1.02], [Math.max(sx * (HALF_W - 0.004), sx * (HALF_W + 0.01)), 0.93, 0.98], white);
      const decal = new THREE.Mesh(L.track(new THREE.PlaneGeometry(1.6, 0.6)), lettering);
      decal.position.set(sx * (HALF_W + 0.006), 0.66, -0.02);
      decal.rotation.y = (sx * Math.PI) / 2;
      decal.userData.noRay = true;
      g.add(decal);
      flanks.unshift(decal); // under the muck: drawn before it
    }
    // the light bar: a dark base, red lens on the left, blue on the right, a white take-down light between
    box([-0.66, 1.46, 0.0], [0.66, 1.52, 0.3], trim);
    const red = L.track(new THREE.MeshStandardMaterial({ color: 0x5a0a08, emissive: 0xff2a20, emissiveIntensity: 1.4, transparent: true, opacity: 0.92 }));
    const blue = L.track(new THREE.MeshStandardMaterial({ color: 0x0a1650, emissive: 0x2a55ff, emissiveIntensity: 1.4, transparent: true, opacity: 0.92 }));
    box([-0.62, 1.52, 0.04], [-0.1, 1.63, 0.26], red);
    box([0.1, 1.52, 0.04], [0.62, 1.63, 0.26], blue);
    box([-0.09, 1.52, 0.06], [0.09, 1.6, 0.24], white);
    for (const [c, x] of [
      [0xff2a20, -0.4],
      [0x2a55ff, 0.4],
    ] as const) {
      const p = new THREE.PointLight(c, 0, 16, 1.6);
      p.position.set(x, 1.9, 0.15);
      g.add(p);
      bar.push(p);
    }
    g.userData.barLens = [red, blue];
  }

  // (2026-12-26, less lag) the car's own parts, one mesh per material: 47 draw calls a car were 14. The car itself stays
  // a thing of its own: it drives, stands and is used as before
  mergeScenery(g, (d) => L.track(d));
  mergeDecals(flanks, (d) => L.track(d)); // the two sides of the car: one is always out of sight behind the other
  g.userData.paint = paint;
  return { g, bar };
}
