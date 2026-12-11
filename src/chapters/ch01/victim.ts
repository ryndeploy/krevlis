import * as THREE from 'three';
import type { LevelBuilder } from '../../game/level';

/**
 * The first victim on the living room floor: a body under a sheet, with one arm
 * out from under it, and the dried blood around the head. Built from code like
 * every other prop. When the player examines him the head end of the sheet is
 * folded back to the chest so the face (and the scar through the left
 * eyebrow) can be seen; it goes back when the inspect view closes.
 *
 * Local frame (the group): the body lies along X with the head toward +X,
 * across is Z, Y is up. The body is on its back; the head has fallen to its
 * right (-Z), so the left side of the face is turned up toward the room.
 */

export interface Victim {
  group: THREE.Group;
  /** World position of the face, for the inspect camera. */
  face: THREE.Vector3;
  /** 0 = covered, 1 = sheet folded back to the chest. */
  setPull(v: number): void;
}

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const G = (x: number, c: number, s: number) => Math.exp(-(((x - c) / s) ** 2));
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function canvasTex(L: LevelBuilder, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, color = true): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const tex = L.track(new THREE.CanvasTexture(cv));
  if (color) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------- pose

const HEAD = new THREE.Vector3(0.8, 0.094, -0.01);
/** Left arm, out from under the sheet: shoulder, elbow, wrist (local). */
const L_SHOULDER = new THREE.Vector3(0.5, 0.062, 0.2);
const L_ELBOW = new THREE.Vector3(0.6, 0.045, 0.45);
const L_WRIST = new THREE.Vector3(0.37, 0.034, 0.66);
const SLEEVE_R = 0.046;
const FOREARM_R = 0.033;
/** Where the sheet folds when it is pulled back. */
const FOLD_X = 0.47;

function segDist(px: number, pz: number, a: THREE.Vector3, b: THREE.Vector3): number {
  const vx = b.x - a.x;
  const vz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((px - a.x) * vx + (pz - a.z) * vz) / (vx * vx + vz * vz)));
  return Math.hypot(px - (a.x + vx * t), pz - (a.z + vz * t));
}

// ---------------------------------------------------------------- sheet

/** Height of the covered sheet at (x, z), without the loose folds. */
function sheetHeight(x: number, z: number): number {
  const softMax = (vals: number[], k = 36) => Math.log(vals.reduce((a, v) => a + Math.exp(k * v), 0)) / k;
  const hp = Math.max(0, softMax([0.17 * G(x, 0.8, 0.12), 0.235 * G(x, 0.3, 0.26), 0.2 * G(x, -0.14, 0.2), 0.12 * G(x, -0.58, 0.28), 0.13 * G(x, -0.88, 0.06), 0]));
  const w = 0.08 + 0.05 * G(x, 0.8, 0.1) + 0.15 * G(x, 0.3, 0.3) + 0.09 * G(x, -0.35, 0.4);
  const az = Math.abs(z);
  let y = az < w ? hp * Math.sqrt(1 - (az / w) ** 2) * 0.7 + hp * 0.3 : hp * 0.3 * Math.exp(-(az - w) / 0.07);
  // tented over the arm where it goes out from under the sheet
  const tent = (a: THREE.Vector3, b: THREE.Vector3, r: number, top: number) => {
    const d = segDist(x, z, a, b);
    return top * (1 - smooth(r * 0.6, r + 0.07, d));
  };
  y = Math.max(y, tent(L_SHOULDER, L_ELBOW, SLEEVE_R, 0.118), tent(L_ELBOW, L_WRIST, FOREARM_R, 0.075));
  // the ends of the sheet fall off past the head and the feet too
  y *= Math.max(0, Math.min(1, (1.05 - Math.abs(x)) / 0.12));
  return y;
}

function sheetGeometry(L: LevelBuilder): THREE.BufferGeometry {
  const geo = L.track(new THREE.PlaneGeometry(2.1, 1.05, 96, 48));
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const r = rng(4);
  const folds = Array.from({ length: 6 }, () => ({ a: r() * Math.PI, f: 6 + r() * 10, p: r() * 6, amp: 0.004 + r() * 0.007 }));
  const wrinkle = (x: number, z: number, y: number) => {
    let d = 0;
    for (const f of folds) d += Math.sin((x * Math.cos(f.a) + z * Math.sin(f.a)) * f.f + f.p) * f.amp * Math.min(1, y * 12 + 0.25);
    return d;
  };
  const pulled = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = sheetHeight(x, z);
    pos.setY(i, Math.max(0.004, y + wrinkle(x, z, y)));
    // pulled back: everything past the fold line lies folded over onto the
    // chest, a little shorter, with a soft roll at the fold
    const roll = 0.022 * G(x - FOLD_X, 0, 0.05);
    let px = x;
    let py: number;
    if (x > FOLD_X) {
      px = FOLD_X - (x - FOLD_X) * 0.82;
      const under = sheetHeight(px, z) + wrinkle(px, z, sheetHeight(px, z));
      py = under + 0.012 * smooth(0, 0.04, x - FOLD_X) + roll + wrinkle(x * 1.3, z, 0.1) * 0.6;
    } else {
      py = y + wrinkle(x, z, y) + roll * smooth(FOLD_X - 0.12, FOLD_X, x);
    }
    pulled[i * 3] = px;
    pulled[i * 3 + 1] = Math.max(0.004, py);
    pulled[i * 3 + 2] = z * (x > FOLD_X ? 0.97 : 1);
  }
  geo.computeVertexNormals();
  // morph target normals from a throwaway copy
  const tmp = new THREE.BufferGeometry();
  tmp.setAttribute('position', new THREE.BufferAttribute(pulled, 3));
  tmp.setIndex(geo.getIndex());
  tmp.computeVertexNormals();
  geo.morphAttributes.position = [new THREE.BufferAttribute(pulled, 3)];
  geo.morphAttributes.normal = [tmp.getAttribute('normal') as THREE.BufferAttribute];
  tmp.dispose();
  return geo;
}

function sheetTex(L: LevelBuilder): THREE.CanvasTexture {
  // u runs along the body (u = 1 at the head end), v across
  return canvasTex(L, 512, 256, (c) => {
    const r = rng(77);
    c.fillStyle = '#9d9c95';
    c.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 4000; i++) {
      const v = 150 + Math.floor(r() * 60);
      c.fillStyle = `rgba(${v},${v},${v - 6},0.25)`;
      c.fillRect(r() * 512, r() * 256, 1, 1);
    }
    // blood soaked up from the floor at the head end: dark, dry at the edge
    for (let i = 0; i < 5; i++) {
      const x = 492 + (r() - 0.5) * 30;
      const y = 124 + (r() - 0.5) * 50;
      const rad = 22 + r() * 30;
      const g = c.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, 'rgba(58,14,12,0.85)');
      g.addColorStop(0.75, 'rgba(70,24,20,0.45)');
      g.addColorStop(1, 'rgba(90,50,36,0)');
      c.fillStyle = g;
      c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  });
}

// ---------------------------------------------------------------- head

/**
 * The head is a sculpted sphere. Its own frame: face toward +Z, up +Y, +X is
 * his left. `shape` and the texture both work from the unit direction.
 */
function headShape(dx: number, dy: number, dz: number): number {
  const ax = Math.abs(dx);
  const front = smooth(0.1, 0.6, dz);
  let d = 0;
  // nose: bridge and tip, nostrils either side
  d += front * G(dx, 0, 0.065) * (0.026 * G(dy, -0.17, 0.085) + 0.008 * G(dy, 0.1, 0.12));
  d += front * 0.007 * G(ax, 0.075, 0.035) * G(dy, -0.25, 0.04);
  // brow ridge, eye sockets, the eyes in them
  d += front * 0.008 * G(dy, 0.34, 0.06) * G(ax, 0.3, 0.2);
  d -= front * 0.013 * G(ax, 0.33, 0.09) * G(dy, 0.21, 0.065);
  d += front * 0.007 * G(ax, 0.33, 0.055) * G(dy, 0.21, 0.04);
  // cheekbones, slack cheeks under them
  d += front * 0.007 * G(ax, 0.52, 0.12) * G(dy, 0.03, 0.09);
  d -= front * 0.004 * G(ax, 0.45, 0.1) * G(dy, -0.25, 0.1);
  // lips and chin
  d += front * 0.006 * G(dx, 0, 0.17) * G(dy, -0.44, 0.045);
  d += front * 0.003 * G(dx, 0, 0.17) * G(dy, -0.53, 0.04);
  d += front * 0.011 * G(dx, 0, 0.2) * G(dy, -0.74, 0.1);
  // jaw narrows toward the chin; temples are a little hollow
  d -= 0.012 * smooth(-0.15, -0.8, dy) * ax;
  d -= 0.004 * G(ax, 0.72, 0.1) * G(dy, 0.4, 0.12) * front;
  // ears
  d += 0.02 * G(dy, 0.06, 0.13) * G(ax, 0.98, 0.07) * G(dz, -0.06, 0.25);
  // the scar is a thin raised line through the left eyebrow
  d += 0.0012 * scarMask(dx, dy) * front;
  return d;
}

/** 0..1, how close (dx, dy) is to the scar through the left eyebrow. */
function scarMask(dx: number, dy: number): number {
  const a = { x: 0.3, z: 0.445 };
  const b = { x: 0.375, z: 0.285 };
  const vx = b.x - a.x;
  const vy = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((dx - a.x) * vx + (dy - a.z) * vy) / (vx * vx + vy * vy)));
  const dist = Math.hypot(dx - (a.x + vx * t), dy - (a.z + vy * t));
  // tapered ends
  const taper = Math.sin(Math.PI * Math.max(0.05, Math.min(0.95, t)));
  return 1 - smooth(0.011 * taper, 0.022 * taper + 0.003, dist);
}

function headTex(L: LevelBuilder): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  return canvasTex(L, W, H, (c) => {
    const img = c.createImageData(W, H);
    const r = rng(41);
    const noise = new Float32Array(W * H);
    for (let i = 0; i < noise.length; i++) noise[i] = r();
    for (let y = 0; y < H; y++) {
      const theta = ((y + 0.5) / H) * Math.PI;
      for (let x = 0; x < W; x++) {
        const phi = ((x + 0.5) / W) * Math.PI * 2;
        const dx = -Math.cos(phi) * Math.sin(theta);
        const dy = Math.cos(theta);
        const dz = Math.sin(phi) * Math.sin(theta);
        const ax = Math.abs(dx);
        const n = noise[y * W + x];
        const front = smooth(0.1, 0.5, dz);
        // pale, greyed skin
        let R = 104 + n * 8;
        let Gc = 97 + n * 7;
        let B = 94 + n * 6;
        // lividity where blood settled: the low (right, -X) side and the back
        const low = smooth(-0.2, -0.85, dx) * 0.6 + smooth(0.1, -0.7, dz) * 0.4;
        R -= 18 * low;
        Gc -= 30 * low;
        B -= 12 * low;
        // grey-blue lips, ashen under the eyes
        const lips = G(dx, 0, 0.16) * G(dy, -0.45, 0.035) * front;
        R -= 34 * lips;
        Gc -= 34 * lips;
        B -= 22 * lips;
        const under = G(ax, 0.34, 0.11) * G(dy, 0.12, 0.05) * front;
        R -= 20 * under;
        Gc -= 21 * under;
        B -= 11 * under;
        // half-closed eyes: lids, then a dull slit
        const lid = G(ax, 0.33, 0.1) * G(dy, 0.21, 0.05) * front;
        R -= 16 * lid;
        Gc -= 17 * lid;
        B -= 13 * lid;
        const slit = Math.exp(-(((ax - 0.33) / 0.075) ** 2) - ((dy - 0.2 + 0.25 * (ax - 0.33) ** 2) / 0.009) ** 2) * front;
        R = R * (1 - slit) + 40 * slit;
        Gc = Gc * (1 - slit) + 39 * slit;
        B = B * (1 - slit) + 39 * slit;
        // a little grey stubble along the jaw
        const jaw = smooth(-0.35, -0.6, dy) * smooth(0.05, 0.4, dz + 0.3) * (n > 0.55 ? 1 : 0) * 0.35;
        R -= 34 * jaw;
        Gc -= 34 * jaw;
        B -= 32 * jaw;
        // eyebrows: dark and thick; the scar cuts through the left one
        const scar = scarMask(dx, dy);
        for (const s of [-1, 1]) {
          const ex = (dx - 0.33 * s) / 0.165;
          const ey = (dy - 0.36 + 0.03 * ex * ex) / 0.042;
          const brow = Math.exp(-(ex * ex * ex * ex) - ey * ey) * front * (0.55 + 0.45 * n);
          const keep = s > 0 ? 1 - scar : 1;
          const k = Math.min(1, brow * 1.7) * keep;
          R = R * (1 - k) + 22 * k;
          Gc = Gc * (1 - k) + 19 * k;
          B = B * (1 - k) + 18 * k;
        }
        // the scar: paler and a little pink, shiny old tissue
        if (dx > 0) {
          const k = scar * front * 0.9;
          R = R * (1 - k) + 150 * k;
          Gc = Gc * (1 - k) + 124 * k;
          B = B * (1 - k) + 120 * k;
        }
        // short dark hair, greying at the temples
        const line = dz > 0 ? 0.6 - 0.42 * (1 - dz) : 0.18 - 0.62 * -dz;
        const hair = smooth(line - 0.07, line + 0.05, dy + (n - 0.5) * 0.06) * (ax > 0.93 && dy < 0.35 ? 0 : 1);
        if (hair > 0) {
          const grey = G(ax, 0.8, 0.15) * G(dy, 0.35, 0.2) * 0.5;
          const hv = 30 + n * 20 + grey * 50;
          R = R * (1 - hair) + hv * hair;
          Gc = Gc * (1 - hair) + (hv - 4) * hair;
          B = B * (1 - hair) + (hv - 7) * hair;
        }
        // matted, dried blood where the back of the head was struck
        const wound = G(dx, -0.2, 0.35) * G(dz, -0.85, 0.25) * G(dy, 0.1, 0.4);
        if (wound > 0.05) {
          const k = Math.min(0.9, wound * 1.3) * (0.7 + 0.3 * n);
          R = R * (1 - k) + 46 * k;
          Gc = Gc * (1 - k) + 12 * k;
          B = B * (1 - k) + 10 * k;
        }
        const o = (y * W + x) * 4;
        img.data[o] = R;
        img.data[o + 1] = Gc;
        img.data[o + 2] = B;
        img.data[o + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
  });
}

function headGeometry(L: LevelBuilder): THREE.BufferGeometry {
  const R = 0.1;
  const geo = L.track(new THREE.SphereGeometry(R, 96, 64));
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const d = headShape(v.x, v.y, v.z);
    v.multiplyScalar(R + d);
    // a head, not a ball: narrower, taller, the jaw lower and further forward
    v.x *= 0.76;
    v.y *= 1.12;
    v.z *= 0.98;
    if (v.y < 0) v.z += -v.y * 0.12;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------- limbs

function limb(L: LevelBuilder, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, mat: THREE.Material): THREE.Mesh {
  const len = a.distanceTo(b);
  const geo = L.track(new THREE.CylinderGeometry(r1, r0, len, 20, 1, false));
  // round the ends off
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  const capA = new THREE.Mesh(L.track(new THREE.SphereGeometry(r0, 16, 12)), mat);
  capA.position.set(0, -len / 2, 0);
  const capB = new THREE.Mesh(L.track(new THREE.SphereGeometry(r1, 16, 12)), mat);
  capB.position.set(0, len / 2, 0);
  m.add(capA, capB);
  return m;
}

/** A hand lying palm up, fingers half curled the way they stiffen. */
function makeHand(L: LevelBuilder, skin: THREE.Material, tips: THREE.Material): THREE.Group {
  // hand frame: fingers along +X, palm normal +Y, thumb toward +Z
  const g = new THREE.Group();
  const palmGeo = L.track(new THREE.SphereGeometry(0.05, 20, 14));
  palmGeo.scale(1, 0.32, 0.86);
  const palm = new THREE.Mesh(palmGeo, skin);
  palm.position.set(0.045, 0.0, 0);
  g.add(palm);
  const fingers: [number, number, number][] = [
    [0.037, 0.024, 0.0085],
    [0.04, 0.008, 0.009],
    [0.038, -0.009, 0.0085],
    [0.032, -0.025, 0.0075],
  ];
  fingers.forEach(([len, z, rad], i) => {
    const curl = 0.55 + i * 0.12;
    const base = new THREE.Vector3(0.088, 0.004, z);
    const mid = base.clone().add(new THREE.Vector3(Math.cos(curl * 0.6) * len * 0.55, Math.sin(curl * 0.6) * len * 0.55, 0));
    const tip = mid.clone().add(new THREE.Vector3(Math.cos(curl * 1.6) * len * 0.5, Math.sin(curl * 1.6) * len * 0.5, 0));
    g.add(limb(L, base, mid, rad, rad * 0.95, skin));
    g.add(limb(L, mid, tip, rad * 0.95, rad * 0.85, tips));
  });
  const tb = new THREE.Vector3(0.03, 0.006, 0.038);
  const tm = new THREE.Vector3(0.055, 0.016, 0.058);
  const tt = new THREE.Vector3(0.075, 0.026, 0.062);
  g.add(limb(L, tb, tm, 0.011, 0.01, skin));
  g.add(limb(L, tm, tt, 0.01, 0.009, tips));
  return g;
}

// ---------------------------------------------------------------- blood

function poolTextures(L: LevelBuilder): { map: THREE.CanvasTexture; rough: THREE.CanvasTexture } {
  const S = 512;
  // one set of blobs drives both the colour and the roughness map
  const r = rng(12);
  const blobs = Array.from({ length: 11 }, (_, i) => ({
    x: S * 0.5 + (r() - 0.5) * S * (i < 4 ? 0.2 : 0.42) + (i > 7 ? S * 0.12 : 0),
    y: S * 0.5 + (r() - 0.5) * S * 0.3,
    rad: S * (0.07 + r() * 0.1),
  }));
  const field = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let f = 0;
      for (const b of blobs) f += Math.exp(-(((x - b.x) ** 2 + (y - b.y) ** 2) / (b.rad * b.rad)));
      // a ragged edge: the floor is not level and the boards drink some in
      const u = x / S;
      const v = y / S;
      f += 0.09 * Math.sin(u * 23 + Math.sin(v * 7) * 2) * Math.sin(v * 19 + 1.3) + 0.05 * Math.sin(u * 61 + v * 37) + 0.035 * Math.sin(u * 97 - v * 71);
      // a run along the gap between two boards
      f += 0.5 * Math.exp(-(((v - 0.56) / 0.012) ** 2)) * smooth(0.95, 0.6, u) * smooth(0.45, 0.6, u);
      field[y * S + x] = f;
    }
  }
  const nr = rng(5);
  const grain = new Float32Array(S * S).map(() => nr());
  const map = canvasTex(L, S, S, (c) => {
    const img = c.createImageData(S, S);
    for (let i = 0; i < S * S; i++) {
      const f = field[i];
      const n = grain[i];
      const o = i * 4;
      // f > 0.5 is the pool; the rim dries first and darkest, with a faint
      // watery halo just outside it
      const inside = smooth(0.46, 0.54, f);
      const rim = inside * (1 - smooth(0.55, 0.9, f));
      const halo = smooth(0.3, 0.46, f) * (1 - inside);
      let R = 50 - rim * 12 + n * 6;
      let Gc = 9 - rim * 3 + n * 2;
      let B = 8 - rim * 2 + n * 2;
      let A = inside * (0.86 + rim * 0.12);
      if (halo > 0) {
        R = 86;
        Gc = 46;
        B = 30;
        A = Math.max(A, halo * 0.2);
      }
      // hairline cracks in the dried rim
      if (rim > 0.3 && n > 0.985) {
        R = 20;
        Gc = 6;
        B = 5;
      }
      img.data[o] = R;
      img.data[o + 1] = Gc;
      img.data[o + 2] = B;
      img.data[o + 3] = A * 255;
    }
    c.putImageData(img, 0, 0);
  });
  const rough = canvasTex(
    L,
    S,
    S,
    (c) => {
      const img = c.createImageData(S, S);
      for (let i = 0; i < S * S; i++) {
        // still a little tacky in the middle, matte where it dried
        const v = 0.28 + 0.6 * (1 - smooth(0.6, 1.4, field[i])) + grain[i] * 0.05;
        const o = i * 4;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = Math.min(1, v) * 255;
        img.data[o + 3] = 255;
      }
      c.putImageData(img, 0, 0);
    },
    false,
  );
  return { map, rough };
}

/** A short dried drag mark: a few parallel streaks fading out. */
function smearTex(L: LevelBuilder): THREE.CanvasTexture {
  return canvasTex(L, 256, 96, (c) => {
    const r = rng(23);
    for (let i = 0; i < 9; i++) {
      const y = 30 + r() * 36;
      const w = 2 + r() * 5;
      const len = 120 + r() * 110;
      const g = c.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, 'rgba(48,10,8,0.75)');
      g.addColorStop(0.6, 'rgba(58,18,12,0.35)');
      g.addColorStop(1, 'rgba(70,30,20,0)');
      c.fillStyle = g;
      c.fillRect(0, y, len, w);
    }
  });
}

/** One dried drop with a darker edge; `drip` stretches it into a run. */
function dropTex(L: LevelBuilder, drip: boolean): THREE.CanvasTexture {
  return canvasTex(L, 64, drip ? 128 : 64, (c) => {
    const h = drip ? 128 : 64;
    if (drip) {
      const g = c.createLinearGradient(0, 20, 0, h);
      g.addColorStop(0, 'rgba(46,9,8,0.9)');
      g.addColorStop(1, 'rgba(46,9,8,0)');
      c.fillStyle = g;
      c.fillRect(29, 24, 6, h - 30);
    }
    const g = c.createRadialGradient(32, 24, 2, 32, 24, 20);
    g.addColorStop(0, 'rgba(50,10,8,0.92)');
    g.addColorStop(0.8, 'rgba(34,6,5,0.95)');
    g.addColorStop(1, 'rgba(34,6,5,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(32, 24, 20, 0, Math.PI * 2);
    c.fill();
  });
}

function decalMat(L: LevelBuilder, map: THREE.Texture, rough = 0.75, roughnessMap?: THREE.Texture): THREE.MeshStandardMaterial {
  const m = L.mat({ map, roughness: rough, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  if (roughnessMap) m.roughnessMap = roughnessMap;
  return m;
}

// ---------------------------------------------------------------- build

export function buildVictim(L: LevelBuilder, root: THREE.Object3D, at: THREE.Vector3, rotY: number): Victim {
  const group = new THREE.Group();
  group.position.copy(at);
  group.rotation.y = rotY;
  root.add(group);

  const skin = L.mat({ color: 0x6a625e, roughness: 0.82 });
  const tips = L.mat({ color: 0x5c5559, roughness: 0.8 });
  const shirt = L.mat({ color: 0x2a303b, roughness: 0.92 });
  const cast = L.castShadows;

  // --- the sheet
  const sheetMat = L.mat({ map: sheetTex(L), roughness: 1, side: THREE.DoubleSide });
  const sheet = new THREE.Mesh(sheetGeometry(L), sheetMat);
  sheet.castShadow = cast;
  sheet.receiveShadow = true;
  sheet.morphTargetInfluences = [0];
  group.add(sheet);

  // --- under the sheet: only drawn while it is pulled back, so nothing can
  // show through the cloth when it is down
  const under = new THREE.Group();
  under.visible = false;
  group.add(under);
  const headMesh = new THREE.Mesh(headGeometry(L), L.mat({ map: headTex(L), roughness: 0.82 }));
  // head frame -> body frame: the top of the head toward +X, the face turned
  // a little to his right (-Z), so his left brow is turned up toward the light
  const turn = THREE.MathUtils.degToRad(28);
  const up = new THREE.Vector3(1, 0, 0);
  const fwd = new THREE.Vector3(0, Math.cos(turn), -Math.sin(turn));
  const left = new THREE.Vector3().crossVectors(up, fwd);
  headMesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(left, up, fwd));
  headMesh.position.copy(HEAD);
  headMesh.castShadow = cast;
  under.add(headMesh);
  under.add(limb(L, new THREE.Vector3(0.5, 0.085, 0), new THREE.Vector3(0.72, 0.082, -0.01), 0.054, 0.048, skin));
  // shoulders and chest in a dark uniform shirt: a squared-off ellipsoid
  const torsoGeo = L.track(new THREE.SphereGeometry(1, 32, 20));
  {
    const tp = torsoGeo.attributes.position as THREE.BufferAttribute;
    const sq = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
    for (let i = 0; i < tp.count; i++) tp.setXYZ(i, sq(tp.getX(i), 0.45) * 0.34, sq(tp.getY(i), 0.8) * 0.1, sq(tp.getZ(i), 0.55) * 0.18);
    torsoGeo.computeVertexNormals();
  }
  const torso = new THREE.Mesh(torsoGeo, shirt);
  torso.position.set(0.22, 0.1, 0);
  torso.castShadow = cast;
  under.add(torso);

  // --- the left arm, out from under the sheet the whole time: sleeve to the
  // elbow, then the forearm bent back and the wrist folded wrong
  const arm = new THREE.Group();
  group.add(arm);
  arm.add(limb(L, L_SHOULDER, L_ELBOW, SLEEVE_R, 0.042, shirt));
  arm.add(limb(L, L_ELBOW, L_WRIST, FOREARM_R, 0.026, skin));
  const hand = makeHand(L, skin, tips);
  hand.position.copy(L_WRIST);
  // fingers pointing back toward the body and out, palm up, bent at the wrist
  const dir = L_WRIST.clone().sub(L_ELBOW).normalize();
  const yaw = Math.atan2(-dir.z, dir.x);
  hand.rotation.set(0, yaw + 0.95, 0.12);
  arm.add(hand);
  arm.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = cast;
  });

  // --- blood, dried for hours. The pool sits under the back of the head and
  // ran a little toward the door; a short smear, a few drops on the floor and
  // the baseboard. Nothing sprayed.
  const { map, rough } = poolTextures(L);
  const pool = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.86, 0.86)), decalMat(L, map, 1, rough));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0.95, 0.002, -0.06);
  group.add(pool);
  const smear = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.42, 0.16)), decalMat(L, smearTex(L), 0.85));
  smear.rotation.set(-Math.PI / 2, 0, -0.5);
  smear.position.set(1.32, 0.0025, 0.3);
  group.add(smear);
  const dropFloor = dropTex(L, false);
  const dropWall = dropTex(L, true);
  const dr = rng(31);
  const floorDrops: [number, number, number][] = [
    [1.48, 0.52, 0.03],
    [1.55, 0.38, 0.022],
    [1.62, 0.6, 0.018],
    [1.3, -0.48, 0.025],
    [1.18, 0.62, 0.02],
    [1.7, 0.2, 0.016],
  ];
  for (const [x, z, s] of floorDrops) {
    const m = new THREE.Mesh(L.track(new THREE.PlaneGeometry(s, s)), decalMat(L, dropFloor, 0.6));
    m.rotation.set(-Math.PI / 2, 0, dr() * Math.PI * 2);
    m.position.set(x, 0.0028, z);
    group.add(m);
  }

  group.updateMatrixWorld(true);
  // drops on the baseboard of the wall by the door (world space)
  const wallX = -1.205;
  for (const [y, z, s] of [
    [0.16, 3.72, 0.018],
    [0.23, 3.8, 0.014],
    [0.11, 3.88, 0.012],
  ] as const) {
    const m = new THREE.Mesh(L.track(new THREE.PlaneGeometry(s, s * 2)), decalMat(L, dropWall, 0.6));
    m.rotation.y = -Math.PI / 2;
    m.position.set(wallX, y - s * 0.5, z);
    root.add(m);
  }

  const face = new THREE.Vector3(0.025, 0.035, 0.07).applyQuaternion(headMesh.quaternion).add(HEAD);
  group.localToWorld(face);

  return {
    group,
    face,
    setPull(v: number) {
      const k = Math.max(0, Math.min(1, v));
      sheet.morphTargetInfluences![0] = k;
      under.visible = k > 0.02;
    },
  };
}

/** World-space colliders for the body and the arm. */
export const VICTIM_COLLIDERS = [
  { minX: -4.0, maxX: -2.15, minZ: 2.78, maxZ: 3.5 },
  { minX: -2.95, maxX: -2.4, minZ: 3.45, maxZ: 3.9 },
];
