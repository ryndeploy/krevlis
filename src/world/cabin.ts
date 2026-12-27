import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { LevelBuilder } from '../game/level';
import { mergeScenery } from '../game/mergeLevel';
import { narrowTo } from '../render/mirrorView';
import { canvasTex, rng } from './kit';
import { CARD_T, CELL_R, makeSpareCell } from './spareCell';

/**
 * The inside of Ellis's car: a plain American four-door of the nineties. One dashboard running door to door with its
 * instruments, vents, radio and glove box; the steering wheel on its column; trimmed doors, pillars, headlining,
 * seats; glass all round; wipers that clear the snow off the windscreen; mirrors that show what is behind.
 *
 * The car faces -z, Ellis (the driver) on the left (-x), Aaron on the right. Metres, the floor's underside at y 0.
 * Every part is baked into one mesh per material, so the whole cabin costs about a dozen draws.
 */

type V3 = [number, number, number];
type V2 = [number, number];

// the windscreen: from its base at the cowl up to the header, leaning back
const SCREEN = { y0: 0.93, z0: -1.12, y1: 1.425, z1: -0.36, half0: 0.79, half1: 0.685 };
const LEAN = Math.atan2(SCREEN.z1 - SCREEN.z0, SCREEN.y1 - SCREEN.y0);
const TALL = Math.hypot(SCREEN.z1 - SCREEN.z0, SCREEN.y1 - SCREEN.y0);

/** The wipers: where each turns (across, up the glass), how long its blade reaches, and how one pass runs. */
const WIPER = { pivots: [[-0.7, 0.03], [0.0, 0.03]] as V2[], inner: 0.13, reach: 0.72, sweep: 1.72, pass: 1.15, every: 4 };
const WHEEL_AT: V3 = [-0.38, 0.905, -0.46];

/** Parts wholly further forward than this are left out of the mirrors, which look back. */
const AHEAD = -0.35;

/** Collects parts and bakes them into one mesh per material. */
class Parts {
  private by = new Map<THREE.Material, THREE.BufferGeometry[]>();

  constructor(private L: LevelBuilder) {}

  add(geo: THREE.BufferGeometry, mat: THREE.Material, at?: THREE.Matrix4, keepUv = false): void {
    let g = geo;
    if (g.index) {
      g = geo.toNonIndexed();
      geo.dispose();
    }
    if (at) g.applyMatrix4(at);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!keepUv) boxUv(g);
    this.by.set(mat, [...(this.by.get(mat) ?? []), g]);
  }

  /** A soft-edged box by its corners, turned about its middle. */
  box(min: V3, max: V3, r: number, mat: THREE.Material, turn?: V3): void {
    const s = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    const g = new RoundedBoxGeometry(s[0], s[1], s[2], r > 0.03 ? 3 : r > 0.008 ? 2 : 1, Math.min(r, Math.min(...s) / 2.05));
    const m = new THREE.Matrix4();
    if (turn) m.makeRotationFromEuler(new THREE.Euler(...turn));
    m.setPosition((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    this.add(g, mat, m);
  }

  /** A soft-edged beam from a to b: `w` across, `d` through. */
  beam(a: V3, b: V3, w: number, d: number, r: number, mat: THREE.Material): void {
    const p = new THREE.Vector3(...a);
    const q = new THREE.Vector3(...b);
    const len = p.distanceTo(q);
    const y = q.clone().sub(p).normalize();
    const ref = Math.abs(y.z) > 0.95 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
    const x = new THREE.Vector3().crossVectors(y, ref).normalize();
    const m = new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)).setPosition(p.add(q).multiplyScalar(0.5));
    this.add(new RoundedBoxGeometry(w, len, d, r > 0.008 ? 2 : 1, Math.min(r, w / 2.05, d / 2.05)), mat, m);
  }

  rod(a: V3, b: V3, r0: number, r1: number, mat: THREE.Material, seg = 18): void {
    const p = new THREE.Vector3(...a);
    const q = new THREE.Vector3(...b);
    const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()));
    m.setPosition(p.clone().add(q).multiplyScalar(0.5));
    this.add(new THREE.CylinderGeometry(r1, r0, p.distanceTo(q), seg), mat, m);
  }

  tube(pts: V3[], r: number, mat: THREE.Material, seg = 16): void {
    this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, r > 0.004 ? 8 : 4), mat);
  }

  /** A side outline (z, y) carried across the car from x0 to x1. */
  across(pts: V2[], x0: number, x1: number, r: number, mat: THREE.Material, bevel = 0.012): void {
    const g = this.carry(pts.map(([z, y]) => [-z, y]), x1 - x0, r, bevel);
    this.add(g, mat, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(x0, 0, 0));
  }

  /** A front outline (x, y) carried along the car from z0 to z1. */
  along(pts: V2[], z0: number, z1: number, r: number, mat: THREE.Material, bevel = 0.008): void {
    this.add(this.carry(pts, z1 - z0, r, bevel), mat, new THREE.Matrix4().makeTranslation(0, 0, z0));
  }

  private carry(pts: V2[], len: number, r: number, bevel: number): THREE.BufferGeometry {
    const raw = new THREE.ExtrudeGeometry(outline(pts, r), { depth: len - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 5 });
    raw.translate(0, 0, bevel);
    const g = toCreasedNormals(raw, 0.7);
    if (g !== raw) raw.dispose();
    return g;
  }

  /** Everything collected, as one mesh per material under `into` (two where some of it lies ahead of the mirrors). */
  build(into: THREE.Object3D): void {
    const halves = [new THREE.Group(), new THREE.Group()];
    for (const [mat, list] of this.by) {
      const ahead: THREE.BufferGeometry[] = [];
      const rest: THREE.BufferGeometry[] = [];
      for (const g of list) {
        g.computeBoundingBox();
        (g.boundingBox!.max.z < AHEAD ? ahead : rest).push(g);
      }
      for (const part of [ahead, rest]) {
        if (!part.length) continue;
        const m = new THREE.Mesh(this.L.track(mergeGeometries(part)!), mat);
        m.receiveShadow = true;
        halves[part === ahead ? 0 : 1].add(m);
      }
      list.forEach((x) => x.dispose());
    }
    this.by.clear();
    // (2026-12-27, less lag) what differs only by colour and finish goes into one mesh as well, each half for itself
    halves.forEach((h, i) => {
      mergeScenery(h, (g) => this.L.track(g));
      for (const m of [...h.children]) {
        m.userData.ahead = i === 0;
        into.add(m);
      }
    });
  }
}

/** A closed outline with every corner rounded by up to `r`. */
function outline(pts: V2[], r: number): THREE.Shape {
  const s = new THREE.Shape();
  const v = pts.map((p) => new THREE.Vector2(...p));
  v.forEach((c, i) => {
    const toward = (o: THREE.Vector2) => {
      const d = o.clone().sub(c);
      return c.clone().add(d.setLength(Math.min(r, d.length() * 0.48)));
    };
    const a = toward(v[(i + v.length - 1) % v.length]);
    const b = toward(v[(i + 1) % v.length]);
    if (i) s.lineTo(a.x, a.y);
    else s.moveTo(a.x, a.y);
    s.quadraticCurveTo(c.x, c.y, b.x, b.y);
  });
  s.closePath();
  return s;
}

/** Texture coordinates in metres from whichever side a face looks to, so the grain is one size on every part. */
function boxUv(g: THREE.BufferGeometry): void {
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    b.cross(c);
    const [x, y, z] = [Math.abs(b.x), Math.abs(b.y), Math.abs(b.z)];
    for (let k = i; k < i + 3; k++) {
      uv[k * 2] = x > y && x > z ? p.getZ(k) : p.getX(k);
      uv[k * 2 + 1] = y >= x && y >= z ? p.getZ(k) : p.getY(k);
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// ---------------------------------------------------------------- surfaces

/** `per` = metres one repeat covers. */
function tiled(t: THREE.CanvasTexture, per: number): THREE.CanvasTexture {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / per, 1 / per);
  return t;
}

/** Moulded vinyl: a fine pebble of soft cells. */
function grainTex(L: LevelBuilder): THREE.CanvasTexture {
  const r = rng(71);
  return tiled(
    canvasTex(L, 256, 256, (c) => {
      c.fillStyle = '#808080';
      c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2600; i++) {
        const [x, y, s] = [r() * 256, r() * 256, 2 + r() * 3.5];
        c.fillStyle = r() < 0.5 ? 'rgba(205,205,205,0.35)' : 'rgba(50,50,50,0.35)';
        for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) {
          if (x + dx < -8 || x + dx > 264 || y + dy < -8 || y + dy > 264) continue;
          c.beginPath();
          c.ellipse(x + dx, y + dy, s, s * 0.7, i, 0, 7);
          c.fill();
        }
      }
    }),
    0.09,
  );
}

/** Seat cloth: a tight weave, a thin lighter stripe every few centimetres. */
function clothTex(L: LevelBuilder): THREE.CanvasTexture {
  const r = rng(12);
  return tiled(
    canvasTex(L, 256, 256, (c) => {
      for (let y = 0; y < 256; y += 4) for (let x = 0; x < 256; x += 4) {
        const v = 150 + ((x + y) % 8 ? -26 : 20) + r() * 34 + (x % 64 < 4 ? 40 : 0);
        c.fillStyle = `rgb(${v},${v},${v})`;
        c.fillRect(x, y, 4, 4);
      }
    }),
    0.16,
  );
}

const FACE = 'Arial, sans-serif';

/** The instrument cluster: temperature, speed, fuel and charge, the gear strip and the mileage under them. */
function clusterTex(L: LevelBuilder): THREE.CanvasTexture {
  return canvasTex(L, 1024, 336, (c) => {
    c.fillStyle = '#040606';
    c.fillRect(0, 0, 1024, 336);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const dial = (x: number, y: number, R: number, n: number, big: number, from: number, to: number, red?: number) => {
      for (let i = 0; i <= n; i++) {
        const a = from + ((to - from) * i) / n;
        const main = i % big === 0;
        c.strokeStyle = red !== undefined && i >= red ? '#c2452f' : '#9fc7ab';
        c.lineWidth = main ? 6 : 3;
        c.beginPath();
        c.moveTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
        c.lineTo(x + Math.cos(a) * (R - (main ? 22 : 13)), y + Math.sin(a) * (R - (main ? 22 : 13)));
        c.stroke();
      }
    };
    c.fillStyle = '#9fc7ab';
    dial(512, 182, 150, 24, 4, SPEED.from, SPEED.to);
    c.font = `600 30px ${FACE}`;
    for (let i = 0; i <= 6; i++) {
      const a = SPEED.from + ((SPEED.to - SPEED.from) * i) / 6;
      c.fillText(String(i * 20), 512 + Math.cos(a) * 104, 182 + Math.sin(a) * 104);
    }
    c.font = `500 20px ${FACE}`;
    c.fillText('MPH', 512, 122);
    for (const [x, lo, hi, name, at] of [[150, 'C', 'H', 'TEMP', 0.45], [874, 'E', 'F', 'FUEL', 0.62]] as const) {
      dial(x, 190, 96, 8, 4, Math.PI * 1.12, Math.PI * 1.88, name === 'TEMP' ? 7 : undefined);
      c.font = `600 26px ${FACE}`;
      c.fillText(lo, x - 88, 204);
      c.fillText(hi, x + 88, 204);
      c.font = `500 19px ${FACE}`;
      c.fillText(name, x, 226);
      const a = Math.PI * (1.12 + 0.76 * at);
      c.strokeStyle = '#d8642e';
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(x, 190);
      c.lineTo(x + Math.cos(a) * 82, 190 + Math.sin(a) * 82);
      c.stroke();
      c.beginPath();
      c.arc(x, 190, 11, 0, 7);
      c.fill();
    }
    c.strokeStyle = '#2f4238';
    c.lineWidth = 2;
    c.strokeRect(438, 236, 148, 32);
    c.font = '600 24px "IBM Plex Mono", monospace';
    c.fillText('084216.3', 512, 253);
    c.font = `600 24px ${FACE}`;
    [...'PRND21'].forEach((g, i) => {
      c.fillStyle = g === 'D' ? '#e9c46a' : '#6c8a77';
      c.fillText(g, 424 + i * 35, 304);
    });
  });
}
const SPEED = { from: Math.PI * 0.8, to: Math.PI * 2.2 };

/** The car stereo and the police set: dark faces with lit figures. */
function screenTex(L: LevelBuilder, text: string, colour: string): THREE.CanvasTexture {
  return canvasTex(L, 256, 64, (c) => {
    c.fillStyle = '#050705';
    c.fillRect(0, 0, 256, 64);
    c.fillStyle = colour;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '600 42px "IBM Plex Mono", monospace';
    c.fillText(text, 128, 34);
  });
}

/** Side and rear glass: meltwater beads and their runs; the rear one also has its heater lines. */
function beadTex(L: LevelBuilder, seed: number, heater = false): THREE.CanvasTexture {
  const r = rng(seed);
  return canvasTex(L, 512, 256, (c) => {
    for (let i = 0; i < 520; i++) {
      const [x, y, s] = [r() * 512, r() * 256, 0.6 + r() * r() * 3];
      c.fillStyle = `rgba(190,205,210,${0.12 + r() * 0.3})`;
      c.beginPath();
      c.ellipse(x, y, s, s * 1.2, 0, 0, 7);
      c.fill();
      if (s > 2.4) {
        c.fillStyle = 'rgba(170,185,190,0.08)';
        c.fillRect(x - 1, y - 20 - r() * 50, 2, 50);
      }
    }
    // snow caught along the bottom edge
    for (let x = 0; x < 512; x += 3) {
      const h = 6 + r() * 10;
      const g = c.createLinearGradient(0, 256 - h, 0, 256);
      g.addColorStop(0, 'rgba(180,188,190,0)');
      g.addColorStop(1, 'rgba(180,188,190,0.7)');
      c.fillStyle = g;
      c.fillRect(x, 256 - h, 3, h);
    }
    if (heater) {
      c.fillStyle = 'rgba(70,48,34,0.75)';
      for (let y = 24; y < 240; y += 24) c.fillRect(14, y, 484, 1.6);
      c.fillRect(12, 20, 5, 206);
      c.fillRect(495, 20, 5, 206);
    }
  });
}

/**
 * The windscreen: flakes land and melt all over it, and the blades take away what lies in their two arcs. What a
 * point has on it is worked out from how long ago a blade last went over it, so the glass and the blades always agree.
 */
function windscreen(L: LevelBuilder): { mesh: THREE.Mesh; u: Record<string, THREE.IUniform> } {
  const S = SCREEN;
  const geo = L.track(new THREE.BufferGeometry());
  const pos: number[] = [-S.half0, S.y0, S.z0, S.half0, S.y0, S.z0, S.half1, S.y1, S.z1, -S.half1, S.y1, S.z1];
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([-S.half0, 0, S.half0, 0, S.half1, TALL, -S.half1, TALL], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const u = { uTime: { value: 0 }, uPhase: { value: 0.9 }, uPrev: { value: 1.9 }, uLit: { value: 0.3 } };
  const f = (n: number) => n.toFixed(4);
  const mat = L.track(
    new THREE.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 p;
        void main() { p = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uPhase, uPrev, uLit;
        varying vec2 p;
        const float PASS = ${f(WIPER.pass)};
        float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 q) {
          vec2 i = floor(q), w = fract(q);
          w = w * w * (3.0 - 2.0 * w);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), w.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), w.x), w.y);
        }
        // seconds since a blade was last here (99: never)
        float since(vec2 pivot) {
          vec2 d = p - pivot;
          float r = length(d), a = atan(d.y, d.x);
          if (r < ${f(WIPER.inner)} || r > ${f(WIPER.reach)} || a < -0.02 || a > ${f(WIPER.sweep)}) return 99.0;
          float up = asin(sqrt(clamp(a / ${f(WIPER.sweep)}, 0.0, 1.0))) * PASS / 3.14159265;
          float down = PASS - up;
          return uPhase > down ? uPhase - down : uPhase > up ? uPhase - up : uPhase + uPrev - down;
        }
        float flakes(float cell, float life, float size, float gone, float seed) {
          vec2 q = p / cell;
          vec2 i = floor(q);
          float h = hash(i + seed);
          float t = uTime / (life * (0.7 + 0.6 * h)) + h * 7.0;
          float age = fract(t) * life * (0.7 + 0.6 * h);
          vec2 at = vec2(hash(i + seed + floor(t) + 3.1), hash(i + seed + floor(t) + 9.7)) * 0.6 + 0.2;
          if (age > gone) return 0.0;
          float r = size * (0.5 + 0.7 * h) * (1.0 - 0.45 * age / life);
          float d = length(fract(q) - at) * cell;
          return smoothstep(r, r * 0.35, d) * (1.0 - smoothstep(life * 0.55, life * 0.95, age));
        }
        void main() {
          float gone = min(since(vec2(${WIPER.pivots[0].map(f).join()})), since(vec2(${WIPER.pivots[1].map(f).join()})));
          float a = max(flakes(0.050, 5.0, 0.0062, gone, 1.0), flakes(0.029, 3.6, 0.0034, gone, 41.0)) * 0.6;
          // snow the blades never reach, heaped along the foot, the sides and the top
          float half_ = mix(${f(S.half0)}, ${f(S.half1)}, p.y / ${f(TALL)});
          float edge = min(min(p.y * 1.15, half_ - abs(p.x)), (${f(TALL)} - p.y) * 1.6);
          float n = noise(p * 16.0) * 0.6 + noise(p * 47.0) * 0.4;
          float heap = 1.0 - smoothstep(0.012, 0.05 + 0.11 * n, edge);
          if (gone < 90.0) heap *= 0.12;
          a = max(a, heap * (0.55 + 0.35 * n));
          // the wet the rubber leaves, drying
          float smear = gone < 90.0 ? exp(-gone * 3.2) * 0.035 * noise(vec2(length(p - vec2(${f(WIPER.pivots[1][0])}, 0.03)) * 70.0, p.x * 9.0)) : 0.0;
          gl_FragColor = vec4(vec3(0.62, 0.67, 0.70) * (uLit * (0.75 + 0.4 * n)), min(0.9, a + smear + 0.015));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 3;
  mesh.userData.noRay = true;
  return { mesh, u };
}

/** The road and its verges: their middles lie far ahead, but they run on behind the car. */
function reachesBack(o: THREE.Object3D): boolean {
  const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
  if (!g) return false;
  if (!g.boundingSphere) g.computeBoundingSphere();
  return g.boundingSphere!.radius > 60;
}

/** A mirror that shows the road behind, turned so that someone at `eye` looks into it at `seen`. */
function liveMirror(L: LevelBuilder, scene: THREE.Object3D, at: V3, size: V2, eye: THREE.Vector3, seen: THREE.Vector3, first: number, only?: { o: THREE.Object3D | null }): { mesh: Reflector; turn: THREE.Matrix4 } {
  const geo = L.track(new THREE.ShapeGeometry(outline([[-size[0] / 2, -size[1] / 2], [size[0] / 2, -size[1] / 2], [size[0] / 2, size[1] / 2], [-size[0] / 2, size[1] / 2]], 0.022), 6));
  // about as many pixels as the glass has on the screen (2026-12-27, less lag: it was the whole view, 1024 x 576)
  const mesh = new Reflector(geo, { textureWidth: Math.round(size[0] * 2200), textureHeight: Math.round(size[1] * 2200), clipBias: 0.002, multisample: 2 });
  const narrow = narrowTo(mesh, size[0], size[1]);
  // brighter than true (about twice): the road behind is so dim that the glass would otherwise look blank
  (mesh.material as THREE.ShaderMaterial).uniforms.color.value.setRGB(1, 1.03, 1.05);
  L.track({ dispose: () => mesh.dispose() });
  const p = new THREE.Vector3(...at);
  const n = seen.clone().sub(p).normalize().sub(p.clone().sub(eye).normalize()).normalize();
  mesh.position.copy(p).addScaledVector(n, 0.004);
  mesh.lookAt(mesh.position.clone().add(n));
  mesh.updateMatrix();
  mesh.userData.noRay = true;
  const draw = mesh.onBeforeRender;
  let seenOnce = false;
  let turnOf = first;
  // only the car and its street are behind him: the player's own body stands upright in the seat, it is left out
  mesh.onBeforeRender = function (this: unknown, ...a) {
    // the two mirrors take turns, each drawn every other frame: what they show is small, dim and far off
    if (seenOnce && ++turnOf % 2) return;
    seenOnce = true;
    let own: THREE.Object3D = mesh;
    while (own.parent && own.parent !== scene) own = own.parent;
    const out = scene.children.filter((o) => o !== own && o.visible && !(o as THREE.Light).isLight && !(o as THREE.Camera).isCamera);
    // nor the snow: its flakes are sized for the screen, and in this small picture each would be a great blot
    for (const o of own.children) if (o.visible && (o.userData.ahead || (o as THREE.Points).isPoints || (o.position.z < -12 && !(o as THREE.Light).isLight && !reachesBack(o)))) out.push(o);
    out.forEach((o) => (o.visible = false));
    const wide = narrow(a[2] as THREE.Camera);
    if (only?.o) only.o.visible = true;
    draw.apply(mesh, a);
    if (only?.o) only.o.visible = false;
    wide();
    out.forEach((o) => (o.visible = true));
  };
  const turn = new THREE.Matrix4().makeRotationFromQuaternion(mesh.quaternion).setPosition(p);
  return { mesh, turn };
}

// ---------------------------------------------------------------- the cabin

export interface Cabin {
  /** What the inside mirror shows and the eye does not (null: nothing), and where that mirror hangs. */
  only: { o: THREE.Object3D | null };
  mirror: THREE.Vector3;
  /** One pass of the wipers, now (whoever sounds them calls this, so that sound and blade are one). */
  wipe(): void;
  update(dt: number, t: number, speed: number, lit: number): void;
  /** The glove box before Aaron: 0 shut .. 1 hanging open, and the flashlight cells in it (drawn only while open). */
  glove: { open(k: number): void; cells: THREE.Group };
}

/** The part of the air the car takes up: no snow is drawn in it, nor in the arm's length ahead of the glass. */
export const CABIN_AIR = [-1.15, 0, -2.3, 1.15, 2.4, 2.4] as const;

export function buildCabin(L: LevelBuilder, scene: THREE.Object3D, paint: number, eye: THREE.Vector3): Cabin {
  const grain = grainTex(L);
  const cloth = clothTex(L);
  const vinyl = L.mat({ color: 0x1b1d1e, roughness: 0.74, bumpMap: grain, bumpScale: 0.7 });
  const soft = L.mat({ color: 0x141617, roughness: 0.86, bumpMap: grain, bumpScale: 0.9 });
  const panel = L.mat({ color: 0x292b2b, roughness: 0.8, bumpMap: grain, bumpScale: 0.6 });
  const plastic = L.mat({ color: 0x0c0d0e, roughness: 0.42 });
  const hide = L.mat({ color: 0x0f1011, roughness: 0.48, bumpMap: grain, bumpScale: 0.35 });
  const chrome = L.mat({ color: 0x9aa0a3, roughness: 0.3, metalness: 0.45 });
  const seat = L.mat({ color: 0x54504a, roughness: 0.97, map: cloth });
  const side = L.mat({ color: 0x2b2927, roughness: 0.8, bumpMap: grain, bumpScale: 0.6 });
  const lining = L.mat({ color: 0x5a5751, roughness: 1, bumpMap: cloth, bumpScale: 0.4 });
  const carpet = L.mat({ color: 0x1a1a1a, roughness: 1, bumpMap: cloth, bumpScale: 1.5 });
  const body = L.mat({ color: paint, roughness: 0.34, metalness: 0.4 });
  const snowMat = L.mat({ color: 0xb4bbbc, roughness: 1 });
  const P = new Parts(L);

  // ---- floor, bulkhead, tunnel, pedals
  P.box([-0.84, 0.05, -1.24], [0.84, 0.14, 1.72], 0.01, carpet);
  P.across([[-1.24, 0.1], [-1.02, 0.12], [-1.17, 0.42], [-1.17, 0.62], [-1.24, 0.62]], -0.82, 0.82, 0.04, carpet);
  P.along([[-0.15, 0.1], [-0.11, 0.27], [0.11, 0.27], [0.15, 0.1]], -1.2, 1.5, 0.05, carpet);
  P.box([-0.47, 0.27, -1.0], [-0.33, 0.34, -0.975], 0.01, hide, [-0.5, 0, 0]);
  P.box([-0.27, 0.19, -1.0], [-0.21, 0.36, -0.98], 0.01, hide, [-0.5, 0, 0]);
  P.beam([-0.4, 0.31, -0.99], [-0.4, 0.58, -1.08], 0.018, 0.012, 0.004, plastic);

  // ---- dashboard: one padded roll door to door over a harder lower half
  P.across([[-1.18, 0.88], [-1.1, 0.925], [-0.84, 0.955], [-0.725, 0.945], [-0.7, 0.9], [-0.735, 0.85], [-1.18, 0.8]], -0.785, 0.785, 0.035, soft);
  P.across([[-1.18, 0.87], [-0.742, 0.87], [-0.735, 0.8], [-0.745, 0.67], [-0.81, 0.585], [-1.18, 0.57]], -0.775, 0.775, 0.03, vinyl);
  // a thin bright line under the roll, and the demister slot along the glass
  P.box([0.17, 0.842, -0.742], [0.77, 0.85, -0.729], 0.003, chrome);
  P.box([-0.6, 0.928, -1.05], [0.6, 0.945, -1.015], 0.004, plastic, [-0.11, 0, 0]);

  // the instrument hood, its cluster set back in it
  P.across([[-1.0, 0.94], [-0.84, 1.03], [-0.68, 1.04], [-0.652, 1.022], [-0.69, 1.006], [-0.8, 1.0], [-0.99, 0.9]], -0.635, -0.125, 0.018, soft);
  for (const x of [-0.635, -0.147]) P.across([[-0.95, 0.88], [-0.84, 1.028], [-0.68, 1.036], [-0.655, 1.02], [-0.715, 0.845], [-0.9, 0.84]], x, x + 0.022, 0.015, soft, 0.006);
  P.box([-0.615, 0.832, -0.742], [-0.145, 0.856, -0.7], 0.01, vinyl);
  const cluster = new THREE.Group();
  cluster.userData.ahead = true;
  cluster.position.set(-0.38, 0.932, -0.742);
  cluster.rotation.x = -0.24;
  const dial = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.45, 0.1476)), L.track(new THREE.MeshBasicMaterial({ map: clusterTex(L), color: 0x8f9a92 })));
  dial.userData.noRay = true;
  const needle = new THREE.Group();
  needle.position.set(0, -0.0062, 0.003);
  const hand = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.058, 0.0032).translate(0.022, 0, 0)), L.track(new THREE.MeshBasicMaterial({ color: 0xa8481e })));
  const cap = new THREE.Mesh(L.track(new THREE.CircleGeometry(0.008, 20)), L.track(new THREE.MeshBasicMaterial({ color: 0x0b0d0c })));
  cap.position.z = 0.001;
  needle.add(hand, cap);
  cluster.add(dial, needle);
  L.root.add(cluster);

  // ---- vents: a frame, slats tilted down, a little wheel beside them
  const vent = (x: number, y: number, z: number, w: number) => {
    const h = 0.058;
    P.box([x - w / 2, y - h / 2, z - 0.03], [x + w / 2, y + h / 2, z - 0.012], 0.004, plastic);
    for (const s of [-1, 1]) {
      P.box([x - w / 2 - 0.006, y + s * (h / 2) - 0.004, z - 0.02], [x + w / 2 + 0.006, y + s * (h / 2) + 0.004, z + 0.007], 0.003, vinyl);
      P.box([x + s * (w / 2) - 0.004, y - h / 2, z - 0.02], [x + s * (w / 2) + 0.004, y + h / 2, z + 0.007], 0.003, vinyl);
    }
    for (let i = 0; i < 5; i++) P.box([x - w / 2 + 0.003, y - 0.0215 + i * 0.0108 - 0.001, z - 0.012], [x + w / 2 - 0.003, y - 0.0215 + i * 0.0108 + 0.001, z + 0.003], 0.0009, panel, [0.35, 0, 0]);
    P.box([x - 0.004, y - 0.009, z - 0.002], [x + 0.004, y + 0.009, z + 0.008], 0.002, chrome);
  };
  vent(-0.705, 0.9, -0.712, 0.1);
  vent(0.69, 0.795, -0.728, 0.12);

  // ---- centre stack: two vents, the stereo, the heater, the ashtray
  P.across([[-0.86, 0.94], [-0.72, 0.948], [-0.688, 0.925], [-0.712, 0.6], [-0.74, 0.575], [-0.86, 0.575]], -0.12, 0.155, 0.02, panel);
  vent(-0.048, 0.885, -0.69, 0.115);
  vent(0.083, 0.885, -0.69, 0.115);
  P.box([-0.1, 0.785, -0.72], [0.135, 0.842, -0.69], 0.004, plastic);
  const lit = (tex: THREE.CanvasTexture, w: number, h: number, x: number, y: number, z: number, k = 0xffffff) => {
    const m = new THREE.Mesh(L.track(new THREE.PlaneGeometry(w, h)), L.track(new THREE.MeshBasicMaterial({ map: tex, color: k })));
    m.position.set(x, y, z);
    m.userData.noRay = true;
    L.root.add(m);
  };
  lit(screenTex(L, '97.1', '#79b98a'), 0.09, 0.022, 0.017, 0.826, -0.6885, 0x9a9a9a);
  for (const x of [-0.077, 0.112]) {
    P.rod([x, 0.814, -0.69], [x, 0.814, -0.668], 0.0125, 0.0115, plastic, 24);
    P.rod([x, 0.814, -0.69], [x, 0.814, -0.687], 0.016, 0.016, chrome, 24);
  }
  for (let i = 0; i < 6; i++) P.box([-0.048 + i * 0.022, 0.793, -0.692], [-0.03 + i * 0.022, 0.804, -0.683], 0.002, panel);
  P.box([-0.1, 0.7, -0.725], [0.135, 0.77, -0.697], 0.005, plastic);
  for (const [i, x] of [-0.062, 0.017, 0.096].entries()) {
    P.rod([x, 0.735, -0.698], [x, 0.735, -0.676], 0.021, 0.018, vinyl, 28);
    P.box([x - 0.0015, 0.737, -0.678], [x + 0.0015, 0.752, -0.6745], 0.0006, chrome, [0, 0, [0.7, -0.4, 0.2][i]]);
  }
  P.box([-0.085, 0.618, -0.735], [0.12, 0.682, -0.7], 0.008, vinyl);
  P.box([-0.02, 0.672, -0.704], [0.055, 0.679, -0.694], 0.003, chrome);

  // ---- the police set under the stack, its microphone on a clip with a coiled lead
  P.box([-0.1, 0.49, -0.86], [0.13, 0.553, -0.7], 0.006, plastic);
  P.box([-0.12, 0.485, -0.82], [-0.103, 0.6, -0.76], 0.003, chrome);
  P.box([0.133, 0.485, -0.82], [0.15, 0.6, -0.76], 0.003, chrome);
  lit(screenTex(L, 'CH 04', '#e09a3c'), 0.08, 0.02, -0.03, 0.532, -0.6985, 0x8a8a8a);
  P.rod([0.09, 0.522, -0.702], [0.09, 0.522, -0.684], 0.012, 0.011, vinyl, 20);
  for (let i = 0; i < 4; i++) P.box([-0.075 + i * 0.03, 0.5, -0.702], [-0.055 + i * 0.03, 0.509, -0.694], 0.002, panel);
  P.box([0.172, 0.64, -0.742], [0.222, 0.72, -0.708], 0.012, plastic);
  for (let i = 0; i < 4; i++) P.box([0.182, 0.665 + i * 0.01, -0.711], [0.212, 0.669 + i * 0.01, -0.7065], 0.001, panel);
  const coil: V3[] = [];
  for (let i = 0; i <= 150; i++) {
    const k = i / 150;
    const a = k * Math.PI * 2 * 19;
    const sag = Math.sin(k * Math.PI) * 0.075;
    coil.push([0.197 - k * 0.085 + Math.cos(a) * 0.0075, 0.638 - k * 0.118 - sag, -0.722 + k * 0.012 + Math.sin(a) * 0.0075]);
  }
  P.tube(coil, 0.002, hide, 300);

  // ---- glove box: its own lid, a gap all round, a push latch
  P.box([0.245, 0.655, -0.772], [0.625, 0.832, -0.733], 0.004, plastic);
  // (2026-12-26) the lid hangs on its lower edge and brings its bin out with it, as these do
  const lid = new THREE.Group();
  {
    const B = new Parts(L);
    // its little lamp, as far as it shows: the bin a shade lit, seen only while it hangs open
    const bin = L.mat({ color: 0x3a3a37, roughness: 0.8, emissive: 0x2b2519 });
    B.box([0.249, 0, -0.019], [0.621, 0.169, 0.0185], 0.012, vinyl);
    B.box([0.408, 0.141, 0.014], [0.462, 0.157, 0.0245], 0.004, chrome);
    B.box([0.262, 0.004, -0.135], [0.608, 0.01, -0.015], 0.002, bin);
    B.box([0.262, 0.004, -0.139], [0.608, 0.092, -0.133], 0.002, bin);
    for (const bx of [0.262, 0.602]) B.box([bx, 0.004, -0.135], [bx + 0.006, 0.092, -0.015], 0.002, bin);
    // what lives in one: the car's papers in their sleeve, a pen
    B.box([0.275, 0.011, -0.128], [0.4, 0.028, -0.03], 0.003, hide);
    B.rod([0.415, 0.0145, -0.03], [0.425, 0.0145, -0.125], 0.004, 0.004, plastic, 10);
    B.build(lid);
    lid.children.forEach((m) => (m.userData.ahead = true));
    lid.position.set(0, 0.659, -0.7495);
    lid.rotation.x = 0.04;
    L.root.add(lid);
  }
  const cells = new THREE.Group();
  {
    const c = makeSpareCell(L);
    c.position.set(0.52, 0.0105 + CELL_R + CARD_T, -0.076);
    c.rotation.y = 0.14;
    cells.add(c);
    cells.traverse((o) => {
      o.userData.ahead = true;
      if (!(o instanceof THREE.Mesh)) return;
      const m = L.track((o.material as THREE.MeshStandardMaterial).clone());
      m.emissive?.set(0x2b2519);
      o.material = m;
    });
    cells.visible = false;
    lid.add(cells);
  }

  // ---- steering column with its stalks, the column shift and the key
  P.rod([-0.38, 0.79, -0.86], [-0.38, 0.885, -0.525], 0.052, 0.04, vinyl, 28);
  P.rod([-0.38, 0.88, -0.543], [-0.38, 0.893, -0.496], 0.043, 0.036, plastic, 28);
  P.rod([-0.42, 0.878, -0.56], [-0.545, 0.915, -0.535], 0.005, 0.0065, plastic, 12);
  P.box([-0.578, 0.909, -0.541], [-0.535, 0.925, -0.525], 0.007, vinyl, [0, 0, -0.28]);
  P.rod([-0.342, 0.878, -0.575], [-0.2, 0.948, -0.53], 0.006, 0.0055, chrome, 12);
  P.box([-0.225, 0.938, -0.545], [-0.172, 0.966, -0.518], 0.012, plastic, [0, 0, 0.46]);
  P.rod([-0.336, 0.862, -0.6], [-0.318, 0.86, -0.592], 0.013, 0.013, chrome, 20);
  P.box([-0.318, 0.85, -0.601], [-0.29, 0.87, -0.597], 0.002, chrome);
  P.tube([[-0.292, 0.86, -0.598], [-0.285, 0.845, -0.594], [-0.287, 0.82, -0.592], [-0.294, 0.8, -0.592]], 0.0018, chrome, 12);
  P.box([-0.306, 0.765, -0.597], [-0.282, 0.802, -0.587], 0.004, hide);

  // ---- doors, their glass, the pillars and rails between them
  const pillar = L.track(new THREE.MeshBasicMaterial({ map: beadTex(L, 5), transparent: true, opacity: 0.4, color: 0x59656a, depthWrite: false, side: THREE.DoubleSide }));
  for (const s of [-1, 1]) {
    const X = (x: number) => s * x;
    const span = (a: number, b: number): [number, number] => (s > 0 ? [a, b] : [-b, -a]);
    const boxS = (a: V3, b: V3, r: number, m: THREE.Material, turn?: V3) => {
      const [x0, x1] = span(a[0], b[0]);
      P.box([x0, a[1], a[2]], [x1, b[1], b[2]], r, m, turn && [turn[0], turn[1] * s, turn[2] * s]);
    };
    const card = (z0: number, z1: number) => {
      const pts: V2[] = [[0.87, 0.13], [0.79, 0.15], [0.775, 0.5], [0.785, 0.7], [0.762, 0.86], [0.762, 0.945], [0.782, 0.958], [0.87, 0.958]];
      P.along(s > 0 ? pts : pts.map(([x, y]): V2 => [-x, y]).reverse(), z0, z1, 0.02, vinyl);
      // the cloth insert, the arm rest that is also the pull, the lever in its cup
      const mid = (z0 + z1) / 2;
      boxS([0.758, 0.665, z0 + 0.12], [0.8, 0.84, z1 - 0.08], 0.014, seat);
      boxS([0.705, 0.565, mid - 0.3], [0.79, 0.632, mid + 0.26], 0.024, side);
      boxS([0.725, 0.628, mid - 0.24], [0.758, 0.636, mid - 0.06], 0.003, plastic);
      boxS([0.746, 0.795, mid - 0.29], [0.768, 0.83, mid - 0.17], 0.008, plastic);
      boxS([0.738, 0.805, mid - 0.28], [0.75, 0.819, mid - 0.19], 0.004, chrome);
      boxS([0.72, 0.633, mid - 0.2], [0.735, 0.642, mid - 0.175], 0.002, panel);
      boxS([0.72, 0.633, mid - 0.15], [0.735, 0.642, mid - 0.125], 0.002, panel);
      boxS([0.752, 0.2, mid - 0.28], [0.79, 0.36, mid + 0.2], 0.014, panel);
      P.rod([X(0.8), 0.95, z1 - 0.12], [X(0.798), 0.982, z1 - 0.12], 0.005, 0.006, chrome, 12);
    };
    card(-1.02, 0.44);
    card(0.56, 1.5);
    P.rod([X(0.79), 0.42, -0.66], [X(0.765), 0.42, -0.66], 0.085, 0.082, panel, 32);
    for (let i = 0; i < 6; i++) boxS([0.76, 0.365 + i * 0.022, -0.72], [0.768, 0.373 + i * 0.022, -0.6], 0.002, plastic);

    P.beam([X(0.805), 0.9, -1.15], [X(0.7), 1.44, -0.335], 0.075, 0.062, 0.02, panel);
    P.beam([X(0.705), 1.418, -0.4], [X(0.7), 1.425, 1.2], 0.075, 0.05, 0.02, lining);
    P.beam([X(0.835), 0.12, 0.5], [X(0.812), 0.97, 0.5], 0.06, 0.13, 0.02, panel);
    P.beam([X(0.812), 0.93, 0.5], [X(0.708), 1.42, 0.5], 0.055, 0.1, 0.018, panel);
    P.beam([X(0.815), 0.9, 1.66], [X(0.69), 1.43, 1.12], 0.08, 0.2, 0.03, lining);
    boxS([0.76, 0.1, 1.48], [0.86, 0.95, 1.78], 0.03, vinyl);
    // window frame along the foot of the glass
    P.beam([X(0.803), 0.957, -1.05], [X(0.803), 0.957, 1.6], 0.022, 0.012, 0.004, hide);
    // seat belt: the reel's loop at the shoulder, the webbing down the pillar to the sill
    boxS([0.7, 1.24, 0.47], [0.735, 1.275, 0.53], 0.006, plastic);
    P.beam([X(0.722), 1.26, 0.44], [X(0.77), 0.3, 0.44], 0.004, 0.046, 0.001, side);
    boxS([0.735, 0.72, 0.415], [0.752, 0.775, 0.465], 0.004, chrome);

    const glass = (z0: number, z1: number, top0: number, top1: number) => {
      const g = L.track(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute([X(0.808), 0.955, z0, X(0.808), 0.955, z1, X(0.71), 1.42, top1, X(0.71), 1.42, top0], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      const m = new THREE.Mesh(g, pillar);
      m.renderOrder = 2;
      m.userData.noRay = true;
      L.root.add(m);
    };
    glass(-1.08, 0.47, -0.38, 0.47);
    glass(0.53, 1.56, 0.53, 1.14);

    // sun visor on its rod, folded up; the grab handle over the passenger doors
    const [v0, v1] = span(0.1, 0.62);
    P.box([v0, 1.382, -0.33], [v1, 1.402, -0.165], 0.009, lining, [0.09, 0, 0]);
    P.rod([X(0.11), 1.398, -0.325], [X(0.655), 1.404, -0.325], 0.005, 0.005, plastic, 10);
    if (s > 0) P.tube([[0.672, 1.4, -0.12], [0.655, 1.366, -0.1], [0.652, 1.36, 0.0], [0.655, 1.366, 0.1], [0.672, 1.4, 0.12]], 0.009, panel, 14);
    P.tube([[X(0.672), 1.4, 0.7], [X(0.655), 1.366, 0.72], [X(0.652), 1.36, 0.8], [X(0.655), 1.366, 0.88], [X(0.672), 1.4, 0.9]], 0.009, panel, 14);
  }

  // ---- headlining, header rail, dome lamp (off)
  P.across([[-0.42, 1.44], [-0.36, 1.412], [-0.2, 1.418], [0.4, 1.426], [1.1, 1.42], [1.24, 1.395], [1.28, 1.42], [1.1, 1.475], [-0.36, 1.475]], -0.72, 0.72, 0.03, lining);
  P.box([-0.07, 1.398, 0.3], [0.07, 1.424, 0.4], 0.008, plastic);
  P.box([-0.055, 1.394, 0.312], [0.055, 1.402, 0.388], 0.004, L.mat({ color: 0x8d8f8a, roughness: 0.35 }));

  // ---- seats: a sprung cushion between bolsters, the back leaning, a head restraint on its posts
  for (const x of [-0.38, 0.38]) {
    P.box([x - 0.27, 0.16, -0.06], [x + 0.27, 0.34, 0.46], 0.03, side);
    P.box([x - 0.19, 0.3, -0.1], [x + 0.19, 0.478, 0.42], 0.05, seat, [-0.05, 0, 0]);
    for (const s of [-1, 1]) {
      P.box([x + s * 0.225 - 0.055, 0.29, -0.08], [x + s * 0.225 + 0.055, 0.5, 0.42], 0.05, side, [-0.05, 0, 0]);
      P.box([x + s * 0.21 - 0.06, 0.46, 0.4], [x + s * 0.21 + 0.06, 1.06, 0.56], 0.055, side, [0.16, 0, 0]);
      P.rod([x + s * 0.055, 1.08, 0.545], [x + s * 0.055, 1.2, 0.565], 0.006, 0.006, chrome, 12);
    }
    P.box([x - 0.26, 0.44, 0.45], [x + 0.26, 1.12, 0.59], 0.05, side, [0.16, 0, 0]);
    P.box([x - 0.165, 0.46, 0.41], [x + 0.165, 1.08, 0.53], 0.05, seat, [0.16, 0, 0]);
    P.box([x - 0.135, 1.16, 0.515], [x + 0.135, 1.33, 0.62], 0.045, side, [0.12, 0, 0]);
  }
  P.box([-0.105, 0.26, -0.02], [0.105, 0.455, 0.44], 0.035, side);
  P.box([-0.1, 0.45, 0.42], [0.1, 0.6, 0.56], 0.04, side);
  P.box([-0.76, 0.16, 0.98], [0.76, 0.34, 1.5], 0.03, side);
  for (const x of [-0.5, 0, 0.5]) {
    P.box([x - 0.245, 0.3, 0.94], [x + 0.245, 0.485, 1.44], 0.055, seat, [-0.06, 0, 0]);
    P.box([x - 0.245, 0.42, 1.36], [x + 0.245, 1.02, 1.5], 0.055, seat, [0.2, 0, 0]);
  }
  P.box([-0.74, 0.88, 1.42], [0.74, 0.955, 1.92], 0.02, carpet);

  // ---- outside: bonnet with its two creases, scuttle, boot lid; snow in the corners the blades leave
  P.across([[-1.2, 0.905], [-2.2, 0.885], [-3.05, 0.83], [-3.34, 0.76], [-3.38, 0.5], [-1.2, 0.5]], -0.88, 0.88, 0.09, body, 0.05);
  for (const s of [-1, 1]) {
    P.beam([s * 0.42, 0.904, -1.3], [s * 0.36, 0.838, -3.0], 0.05, 0.018, 0.008, body);
    P.rod([s * 0.5, 0.925, -1.19], [s * 0.5, 0.94, -1.17], 0.008, 0.006, plastic, 10);
  }
  P.box([-0.8, 0.88, -1.27], [0.8, 0.922, -1.1], 0.012, plastic);
  P.across([[1.62, 0.955], [2.3, 0.94], [2.46, 0.9], [2.48, 0.5], [1.62, 0.5]], -0.86, 0.86, 0.06, body, 0.05);
  const r = rng(9);
  for (let i = 0; i < 26; i++) {
    const s = i % 2 ? 1 : -1;
    const x = s * (0.42 + r() * 0.4);
    const w = 0.05 + r() * 0.09;
    P.add(new THREE.SphereGeometry(1, 10, 5), snowMat, new THREE.Matrix4().makeScale(w, 0.012 + r() * 0.018, w * (0.5 + r() * 0.4)).setPosition(x, 0.918, -1.2 - r() * 0.1));
  }
  for (let i = 0; i < 16; i++) {
    const w = 0.12 + r() * 0.16;
    P.add(new THREE.SphereGeometry(1, 10, 5), snowMat, new THREE.Matrix4().makeScale(w, 0.02 + r() * 0.02, w * 0.6).setPosition((r() - 0.5) * 1.4, 0.94, 1.8 + r() * 0.45));
  }

  // ---- mirrors
  const only: Cabin['only'] = { o: null };
  const inside = liveMirror(L, scene, [0, 1.328, -0.43], [0.235, 0.058], eye, new THREE.Vector3(-0.05, 1.05, 3), 0, only);
  P.add(new RoundedBoxGeometry(0.256, 0.078, 0.034, 5, 0.016).translate(0, 0, -0.0165), plastic, inside.turn);
  P.rod([0, 1.335, -0.448], [0, 1.4, -0.418], 0.008, 0.011, plastic, 16);
  P.box([-0.018, 1.383, -0.43], [0.018, 1.408, -0.4], 0.006, plastic, [-LEAN * 0.4, 0, 0]);
  const outside = liveMirror(L, scene, [1.02, 1.03, -0.76], [0.17, 0.1], eye, new THREE.Vector3(1.6, 0.9, 6), 1);
  P.add(new RoundedBoxGeometry(0.2, 0.13, 0.075, 5, 0.032).translate(0, 0, -0.0365), body, outside.turn);
  P.beam([0.86, 0.965, -0.8], [0.96, 1.0, -0.79], 0.05, 0.035, 0.012, body);
  P.box([-1.12, 0.965, -0.84], [-0.92, 1.095, -0.765], 0.032, body, [0, 0.2, 0]);
  P.box([-1.1, 0.98, -0.767], [-0.94, 1.08, -0.761], 0.003, chrome, [0, 0.2, 0]);
  P.beam([-0.86, 0.965, -0.8], [-0.95, 1.0, -0.79], 0.05, 0.035, 0.012, body);
  L.root.add(inside.mesh, outside.mesh);
  P.build(L.root);

  // ---- the steering wheel, about its own axis
  const wheel = new THREE.Group();
  wheel.userData.ahead = true;
  wheel.position.set(...WHEEL_AT);
  wheel.rotation.x = -0.3;
  const spin = new THREE.Group();
  wheel.add(spin);
  L.root.add(wheel);
  const W = new Parts(L);
  W.add(new THREE.TorusGeometry(0.19, 0.0142, 16, 96), hide);
  // the grip: thicker where the hands go, the stitched seam on the inside of the rim
  for (const a of [0.55, Math.PI - 0.55]) W.add(new THREE.TorusGeometry(0.189, 0.0168, 14, 20, 0.62), hide, new THREE.Matrix4().makeRotationZ(a - 0.31));
  W.add(new THREE.TorusGeometry(0.1762, 0.0016, 6, 96), side);
  const hub = toCreasedNormals(new THREE.ExtrudeGeometry(outline([[-0.082, 0.042], [0.082, 0.042], [0.09, 0.0], [0.058, -0.062], [-0.058, -0.062], [-0.09, 0.0]], 0.026), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.013, bevelOffset: -0.013, bevelSegments: 5, curveSegments: 8 }), 0.8);
  W.add(hub, soft, new THREE.Matrix4().makeTranslation(0, 0, -0.022));
  W.rod([0, 0, -0.065], [0, 0, -0.018], 0.036, 0.055, plastic, 28);
  for (const [a, w] of [[0.1, 0.036], [Math.PI - 0.1, 0.036], [-2.2, 0.03], [-0.94, 0.03]]) {
    const [c, n] = [Math.cos(a), Math.sin(a)];
    W.beam([c * 0.066, n * 0.045, -0.022], [c * 0.182, n * 0.182, -0.002], w, 0.012, 0.005, plastic);
  }
  for (const s of [-1, 1]) {
    for (const y of [0.004, 0.021]) W.box([s * 0.122 - 0.013, y - 0.006, -0.009], [s * 0.122 + 0.013, y + 0.006, 0.0005], 0.003, panel);
    W.box([s * 0.052 - 0.017, -0.004, 0.0025], [s * 0.052 + 0.017, 0.0005, 0.0048], 0.001, plastic);
  }
  W.add(new THREE.TorusGeometry(0.0135, 0.0014, 8, 32), chrome, new THREE.Matrix4().makeTranslation(0, 0.012, 0.0045));
  W.build(spin);

  // ---- glass and wipers
  const front = windscreen(L);
  L.root.add(front.mesh);
  const rear = new THREE.Mesh(L.track(new THREE.BufferGeometry()), L.track(new THREE.MeshBasicMaterial({ map: beadTex(L, 8, true), transparent: true, opacity: 0.55, color: 0x59656a, depthWrite: false, side: THREE.DoubleSide })));
  rear.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.76, 0.95, 1.7, 0.76, 0.95, 1.7, 0.66, 1.41, 1.24, -0.66, 1.41, 1.24], 3));
  rear.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  rear.geometry.setIndex([0, 1, 2, 0, 2, 3]);
  rear.renderOrder = 2;
  rear.userData.noRay = true;
  L.root.add(rear);

  const steel = L.mat({ color: 0x3b3f42, roughness: 0.42, metalness: 0.3 });
  const rubber = L.mat({ color: 0x08090a, roughness: 0.7 });
  const glassFrame = new THREE.Group();
  glassFrame.userData.ahead = true;
  front.mesh.userData.ahead = true;
  glassFrame.position.set(0, SCREEN.y0, SCREEN.z0);
  glassFrame.rotation.x = LEAN;
  L.root.add(glassFrame);
  const arms = WIPER.pivots.map(([x, y]) => {
    const g = new THREE.Group();
    g.position.set(x, y, -0.012);
    const A = new Parts(L);
    const [r0, r1] = [WIPER.inner, WIPER.reach];
    const mid = (r0 + r1) / 2;
    A.rod([0, 0, 0.006], [0, 0, -0.016], 0.015, 0.012, steel, 20);
    A.beam([0, 0, -0.012], [0.14, 0, -0.016], 0.018, 0.008, 0.003, steel);
    A.beam([0.13, 0, -0.016], [mid, 0, -0.013], 0.009, 0.005, 0.002, steel);
    // the blade: a yoke, two claws, the spine and the rubber it holds
    A.beam([mid - 0.13, 0, -0.008], [mid + 0.13, 0, -0.008], 0.009, 0.007, 0.002, steel);
    for (const k of [-1, 1]) A.beam([mid + k * 0.2, 0, -0.005], [mid + k * 0.07, 0, -0.0085], 0.0075, 0.005, 0.002, steel);
    A.beam([r0, 0, -0.002], [r1, 0, -0.002], 0.0055, 0.004, 0.001, steel);
    A.beam([r0, 0, 0.004], [r1, 0, 0.004], 0.0035, 0.009, 0.001, rubber);
    // slush pushed along on the blade
    for (let i = 0; i < 15; i++) {
      const at = r0 + ((r1 - r0) * (i + r())) / 15;
      const w = 0.008 + r() * 0.014;
      A.add(new THREE.SphereGeometry(1, 8, 6), snowMat, new THREE.Matrix4().makeScale(w, 0.003 + r() * 0.004, 0.003).setPosition(at, 0.005, 0.001));
    }
    A.build(g);
    glassFrame.add(g);
    return g;
  });

  let phase = WIPER.pass;
  const wipe = () => {
    if (phase < WIPER.pass) return; // still on its way back
    front.u.uPrev.value = phase;
    phase = 0;
  };
  return {
    only,
    mirror: new THREE.Vector3(0, 1.328, -0.43),
    glove: {
      cells,
      open(k) {
        lid.rotation.x = 0.04 + 1.05 * k;
        cells.visible = k > 0 && !cells.userData.taken;
      },
    },
    wipe,
    update(dt, t, speed, light) {
      phase += dt;
      if (phase > WIPER.every) wipe();
      const s = phase < WIPER.pass ? Math.sin((phase / WIPER.pass) * Math.PI) ** 2 : 0;
      for (const a of arms) a.rotation.z = s * WIPER.sweep;
      front.u.uTime.value = t;
      front.u.uPhase.value = phase;
      front.u.uLit.value = light;
      // small corrections, as anyone makes on snow
      spin.rotation.z = (Math.sin(t * 0.63) * 0.05 + Math.sin(t * 1.7) * 0.02) * speed;
      const mph = speed * 34 + Math.sin(t * 0.4) * speed;
      needle.rotation.z = -(SPEED.from + ((SPEED.to - SPEED.from) * mph) / 120);
    },
  };
}
