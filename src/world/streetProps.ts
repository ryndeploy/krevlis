/**
 * The street's furniture in front of WEST TENEMENTS (2026-12-22, user request), shared by CHAPTER 01 and CHAPTER 02
 * (one street): a fire hydrant at the kerb, two iron park benches on the pavement with snow on their seats, snow banked
 * along the kerb and heaped at the roadside, soft ridges of snow along the pavement's edges. No logos or lettering.
 * The stoop and the fire escape belong to the building (tenement/exterior.ts).
 */
import * as THREE from 'three';
import type { LevelBuilder } from '../game/level';
import { SnowCaps } from './snowCap';
import { MAIN_X } from './tenement/plan';
import { gatherDecals, mergeDecals } from '../game/mergeLevel';

/** Kept clear of snow heaps: the zebra crossing, the path to the door, round Ellis's car door. */
const CLEAR: [number, number][] = [
  [-31.9, -28.9],
  [MAIN_X - 1.2, MAIN_X + 1.2],
  [-25.6, -22.4],
  [-16.0, -15.0],
];

export function buildStreetProps(L: LevelBuilder, x0: number, x1: number): number {
  const caps = new SnowCaps(23);
  const snowMat = L.mat({ color: 0x9a9f9e, roughness: 1, side: THREE.DoubleSide });
  const iron = L.mat({ color: 0x1e2224, roughness: 0.55, metalness: 0.5 });
  const wood = L.mat({ color: 0x4a3a2c, roughness: 0.85 });
  const red = L.mat({ color: 0x7e1d18, roughness: 0.55, metalness: 0.2 });
  const cyl = (r0: number, r1: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 12, rotZ = 0) => {
    const m = new THREE.Mesh(L.track(new THREE.CylinderGeometry(r0, r1, h, seg)), mat);
    m.position.set(x, y, z);
    m.rotation.z = rotZ;
    m.castShadow = true;
    m.receiveShadow = true;
    L.root.add(m);
    return m;
  };

  // ---- snow lying on the ground (user request, 2026-12-22): not moulded banks but drifts drawn into a texture and
  //      scattered at random over the pavement and the yard, thicker towards the kerb and the walls, never the same twice
  scatterSnow(L, x0, x1);
  tracks(L);

  // ---- the fire hydrant at the kerb: base flange, body, bonnet, nut, two side outlets; snow on its head
  {
    const x = -15.5;
    const z = -6.45;
    cyl(0.15, 0.15, 0.06, red, x, 0.03, z);
    cyl(0.11, 0.115, 0.5, red, x, 0.31, z);
    cyl(0.125, 0.125, 0.05, red, x, 0.585, z);
    const dome = new THREE.Mesh(L.track(new THREE.SphereGeometry(0.105, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2)), red);
    dome.position.set(x, 0.61, z);
    L.root.add(dome);
    cyl(0.025, 0.025, 0.06, red, x, 0.74, z, 6);
    for (const s of [-1, 1]) {
      cyl(0.045, 0.045, 0.09, red, x + s * 0.15, 0.42, z, 10, Math.PI / 2);
      cyl(0.05, 0.05, 0.02, red, x + s * 0.2, 0.42, z, 6, Math.PI / 2);
      caps.lump([x + s * 0.17, 0.465, z], 0.05, 0.04, 0.025);
    }
    caps.lump([x, 0.66, z], 0.12, 0.12, 0.07);
    L.colliders.push({ minX: x - 0.2, maxX: x + 0.2, minZ: z - 0.18, maxZ: z + 0.18 });
  }

  // ---- two park benches on the pavement's yard side, facing the road (-z): cast-iron ends, five wooden slats
  for (const bx of [-25.0, -39.0]) {
    const bz = -3.95;
    const H = 0.8;
    for (const s of [-1, 1]) {
      const ex = bx + s * 0.68;
      // the end frame: front leg, back leg leaning back, the seat bearer, the arm
      L.box([ex - 0.03, 0, bz - 0.24], [ex + 0.03, 0.44, bz - 0.19], iron, { shadow: true });
      L.box([ex - 0.03, 0, bz + 0.17], [ex + 0.03, H + 0.05, bz + 0.23], iron, { shadow: true });
      L.box([ex - 0.03, 0.4, bz - 0.24], [ex + 0.03, 0.44, bz + 0.2], iron, { shadow: true });
      L.box([ex - 0.03, 0.62, bz - 0.25], [ex + 0.03, 0.66, bz + 0.2], iron, { shadow: true });
      L.box([ex - 0.025, 0.44, bz - 0.24], [ex + 0.025, 0.62, bz - 0.2], iron, { shadow: true });
      caps.ridge([ex, 0.66, bz - 0.24], [ex, 0.66, bz + 0.18], 0.06, 0.03);
    }
    // three seat slats, two back slats
    for (const [z0, z1] of [
      [-0.24, -0.12],
      [-0.09, 0.03],
      [0.06, 0.18],
    ])
      L.box([bx - 0.8, 0.44, bz + z0], [bx + 0.8, 0.47, bz + z1], wood, { shadow: true });
    for (const y of [0.56, 0.72]) L.box([bx - 0.8, y, bz + 0.19], [bx + 0.8, y + 0.1, bz + 0.22], wood, { shadow: true });
    // the snow: a soft cushion over the seat, thinner and lumpy, a thin ridge along the back's top slat
    caps.bank([bx - 0.72, 0.465, bz - 0.04], [bx + 0.72, 0.465, bz - 0.04], 0.36, 0.06, 0.24);
    caps.ridge([bx - 0.78, 0.82, bz + 0.205], [bx + 0.78, 0.82, bz + 0.205], 0.05, 0.03);
    caps.lump([bx - 0.4, 0, bz - 0.38], 0.3, 0.16, 0.07);
    L.colliders.push({ minX: bx - 0.82, maxX: bx + 0.82, minZ: bz - 0.28, maxZ: bz + 0.26 });
  }

  caps.mesh(L, snowMat);
  return caps.tris;
}

/** A few snow-drift pictures (white, soft-edged, broken up), drawn once on canvases with alpha. */
function driftTextures(L: LevelBuilder, rnd: () => number): THREE.Texture[] {
  const out: THREE.Texture[] = [];
  for (let v = 0; v < 4; v++) {
    const S = 256;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const c = cv.getContext('2d')!;
    // many soft blobs clustered round the middle, then grains knocked out so the edge is ragged
    for (let k = 0; k < 70; k++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.pow(rnd(), 0.7) * S * 0.34;
      const x = S / 2 + Math.cos(a) * d * (v % 2 ? 1.3 : 1);
      const y = S / 2 + Math.sin(a) * d * 0.7;
      const r = S * (0.04 + rnd() * 0.1);
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      const al = 0.35 + rnd() * 0.35;
      g.addColorStop(0, `rgba(235,238,238,${al})`);
      g.addColorStop(1, 'rgba(235,238,238,0)');
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    c.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 900; k++) {
      c.fillStyle = `rgba(0,0,0,${0.2 + rnd() * 0.6})`;
      const r = 1 + rnd() * 3;
      c.fillRect(rnd() * S, rnd() * S, r, r);
    }
    const t = L.track(new THREE.CanvasTexture(cv));
    t.colorSpace = THREE.SRGBColorSpace;
    out.push(t);
  }
  return out;
}

/** Drift patches lying flat, scattered: along the kerb, along the yard's edge, a few loose on the pavement. */
function scatterSnow(L: LevelBuilder, x0: number, x1: number): void {
  let seed = 4242;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const mats = driftTextures(L, rnd).map((map) =>
    L.mat({ map, transparent: true, depthWrite: false, roughness: 1, color: 0xd2d6d5, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  const geo = L.track(new THREE.PlaneGeometry(1, 1));
  const laid: THREE.Mesh[] = [];
  const clear = (x: number) => CLEAR.some(([a, b]) => x > a - 0.3 && x < b + 0.3);
  let n = 0;
  const put = (x: number, z: number, w: number, d: number) => {
    if (clear(x)) return;
    const m = new THREE.Mesh(geo, mats[Math.floor(rnd() * mats.length)]);
    m.rotation.set(-Math.PI / 2, 0, (rnd() - 0.5) * 0.9 + (rnd() < 0.5 ? 0 : Math.PI));
    m.scale.set(w, d, 1);
    m.position.set(x, 0.012 + (n++ % 7) * 0.0008, z);
    m.receiveShadow = true;
    m.userData.noRay = true;
    m.renderOrder = 1;
    L.root.add(m);
    laid.push(m);
  };
  // along the kerb: closer together, irregular gaps
  for (let x = x0; x < x1; x += 0.6 + rnd() * 2.2) if (rnd() < 0.75) put(x, -6.6 - rnd() * 0.35, 1 + rnd() * 2.2, 0.6 + rnd() * 0.6);
  // along the yard's edge
  for (let x = x0; x < x1; x += 0.8 + rnd() * 2.6) if (rnd() < 0.7) put(x, -3.55 - rnd() * 0.3, 0.9 + rnd() * 2, 0.5 + rnd() * 0.6);
  // thicker where the plough left it by the kerb: clusters of patches, larger
  for (const [a, b] of [[-44.5, -42.0], [-37.0, -34.6], [-6.8, -4.6], [0.5, 3.0]])
    for (let k = 0; k < 4; k++) put(a + rnd() * (b - a), -6.85 + rnd() * 0.4, 1.2 + rnd() * 1.5, 0.8 + rnd() * 0.6);
  // (2026-12-22, more cover) a second, denser pass along the kerb and the yard's edge
  for (let x = x0; x < x1; x += 0.5 + rnd() * 1.2) put(x, -6.75 - rnd() * 0.3 + rnd() * 0.5, 0.8 + rnd() * 1.8, 0.5 + rnd() * 0.7);
  for (let x = x0; x < x1; x += 0.6 + rnd() * 1.4) put(x, -3.7 - rnd() * 0.45, 0.8 + rnd() * 1.6, 0.5 + rnd() * 0.7);
  // the road: banked along both kerbs where the plough threw it, slush in the gutter
  for (let x = -66; x < 20; x += 0.6 + rnd() * 1.6) if (rnd() < 0.8) put(x, -7.5 - rnd() * 0.35, 1 + rnd() * 2, 0.5 + rnd() * 0.5);
  for (let x = -66; x < 20; x += 0.6 + rnd() * 1.6) if (rnd() < 0.8) put(x, -14.95 + rnd() * 0.35, 1 + rnd() * 2, 0.5 + rnd() * 0.5);
  // the yard, all over but the cleared path to the door and the stoop
  for (let k = 0; k < 140; k++) {
    const x = x0 + rnd() * (x1 - x0);
    const z = -3.1 + Math.pow(rnd(), 1.4) * 15;
    if (Math.abs(x - MAIN_X) < 1.4 && z < 12.6) continue;
    put(x, z, 0.8 + rnd() * 2.4, 0.6 + rnd() * 1.8);
  }
  // loose on the pavement, kept off the trodden middle
  for (let k = 0; k < 60; k++) {
    const x = x0 + rnd() * (x1 - x0);
    const z = rnd() < 0.5 ? -6.3 + rnd() * 0.5 : -4.4 + rnd() * 0.6;
    put(x, z, 0.5 + rnd() * 1.4, 0.4 + rnd() * 0.9);
  }
  // (2026-12-22, less lag) hundreds of patches become one mesh per picture
  gatherDecals(laid, (d) => L.track(d));
  mergeDecals(laid, (g) => L.track(g));
}

/**
 * Tyre tracks and footprints (2026-12-22, user request): pressed into the snow as pictures, not geometry.
 * The road: a thin skin of snow over each lane with the two wheel lines worn through it. The walks: prints in pairs,
 * not quite straight, from the pavement to the stoop and along the pavement, some of them crossing.
 */
function tracks(L: LevelBuilder): void {
  let seed = 977;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // ---- a lane: x along the canvas, the lane's width across it; snow everywhere but the wheel lines
  const lane = (() => {
    const W = 1024;
    const H = 128;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const c = cv.getContext('2d')!;
    for (let k = 0; k < 2600; k++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const r = 2 + rnd() * 9;
      c.fillStyle = `rgba(205,210,210,${0.05 + rnd() * 0.12})`;
      c.beginPath();
      c.ellipse(x, y, r * 2.2, r, 0, 0, Math.PI * 2);
      c.fill();
    }
    // the wheel lines (a car is 1.8 m across; the lane plane is 3 m): worn through, edges ragged
    c.globalCompositeOperation = 'destination-out';
    for (const v of [0.5 - 0.27, 0.5 + 0.27]) {
      for (let x = 0; x < W; x += 2) {
        const w = 10 + Math.sin(x * 0.02) * 2 + rnd() * 3;
        c.fillStyle = 'rgba(0,0,0,0.9)';
        c.fillRect(x, v * H - w / 2 + (rnd() - 0.5) * 2, 3, w);
      }
    }
    const t = L.track(new THREE.CanvasTexture(cv));
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(90 / 30, 1);
    return t;
  })();
  const laneMat = L.mat({ map: lane, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const z of [-10.4, -13.25]) {
    const m = new THREE.Mesh(L.track(new THREE.PlaneGeometry(90, 3)), laneMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(-23, 0.008, z);
    m.receiveShadow = true;
    m.userData.noRay = true;
    L.root.add(m);
  }

  // ---- footprints: one boot print, drawn once; laid in pairs along a walk
  /**
   * One print, in one of several states (user request, 2026-12-22: not all crisp): 0 crisp, 1 smeared (the foot
   * slid on landing: dragged forward, the tread blurred), 2 half (only the toe or only the heel bit in), 3 old (filled
   * with new snow, faint and soft), 4 scuffed (twisted, a sideways swipe). Grain is knocked out of all of them.
   */
  const bootTex = (variant: number) => {
    const cv = document.createElement('canvas');
    cv.width = 64;
    cv.height = 160;
    const c = cv.getContext('2d')!;
    // a boot's sole pressed into the snow (user request: the real shape under a shoe): a wide rounded toe, the
    // ball, a narrow waist under the arch that barely touches, a separate square-ish heel; lugs in the tread
    const outline = () => {
      c.beginPath();
      c.moveTo(32, 4);
      c.bezierCurveTo(50, 4, 58, 22, 58, 42); // toe round to the outer ball
      c.bezierCurveTo(58, 62, 52, 78, 46, 92); // outer edge narrowing
      c.lineTo(42, 100); // waist, outer
      c.lineTo(24, 100); // waist, inner (the arch side cuts in further)
      c.bezierCurveTo(16, 84, 7, 62, 7, 42);
      c.bezierCurveTo(7, 20, 16, 4, 32, 4);
      c.closePath();
      // the heel: a separate block, rounded at the back
      c.moveTo(14, 112);
      c.lineTo(50, 112);
      c.bezierCurveTo(52, 140, 46, 156, 32, 156);
      c.bezierCurveTo(18, 156, 12, 140, 14, 112);
      c.closePath();
    };
    outline();
    c.fillStyle = 'rgba(168,173,175,0.72)';
    c.fill();
    // the arch's faint touch between ball and heel
    c.fillStyle = 'rgba(160,165,167,0.25)';
    c.fillRect(24, 100, 18, 12);
    // tread: chevrons across the forefoot, blocks on the heel, all cut darker into the print
    c.save();
    outline();
    c.clip();
    c.strokeStyle = 'rgba(78,82,84,0.7)';
    c.lineWidth = 3.2;
    for (let y = 14; y < 98; y += 9) {
      c.beginPath();
      c.moveTo(4, y + 6);
      c.lineTo(32, y);
      c.lineTo(60, y + 6);
      c.stroke();
    }
    c.fillStyle = 'rgba(78,82,84,0.7)';
    for (let y = 117; y < 154; y += 10) for (let x = 15; x < 50; x += 10) c.fillRect(x + ((y / 10) % 2 ? 4 : 0), y, 5, 5);
    c.restore();
    // a soft rim of kicked snow round the whole print
    outline();
    c.strokeStyle = 'rgba(205,209,210,0.35)';
    c.lineWidth = 2.5;
    c.stroke();
    if (variant === 1 || variant === 4) {
      // drag the whole print along itself (smear) or across (scuff), fading as it goes
      const copy = document.createElement('canvas');
      copy.width = cv.width;
      copy.height = cv.height;
      copy.getContext('2d')!.drawImage(cv, 0, 0);
      for (let k = 1; k <= 6; k++) {
        c.globalAlpha = 0.3 * (1 - k / 7);
        if (variant === 1) c.drawImage(copy, (rnd() - 0.5) * 4, -k * 8);
        else c.drawImage(copy, k * 6, (rnd() - 0.5) * 6);
      }
      c.globalAlpha = 1;
    }
    c.globalCompositeOperation = 'destination-out';
    if (variant === 2) {
      // only half bit in: wipe the heel or the toe away with a soft edge
      const toe = rnd() < 0.5;
      const g = c.createLinearGradient(0, toe ? 70 : 110, 0, toe ? 110 : 70);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,1)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 160);
    }
    if (variant === 3) {
      c.fillStyle = 'rgba(0,0,0,0.55)';
      c.fillRect(0, 0, 64, 160);
    }
    // grain: fresh snow sifted into every print
    for (let k = 0; k < 260; k++) {
      c.fillStyle = `rgba(0,0,0,${0.2 + rnd() * 0.6})`;
      const r = 1 + rnd() * 2.5;
      c.fillRect(rnd() * 64, rnd() * 160, r, r);
    }
    c.globalCompositeOperation = 'source-over';
    const t = L.track(new THREE.CanvasTexture(cv));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const bootMats = [0, 1, 1, 2, 2, 3, 3, 3, 4, 4].map((v) =>
    L.mat({ map: bootTex(v), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, opacity: 0.35 + rnd() * 0.5, side: THREE.DoubleSide }),
  );
  const bootGeo = L.track(new THREE.PlaneGeometry(0.13, 0.32));
  const prints: THREE.Mesh[] = [];
  /** prints from a to b: a stride of 0.7 m, feet 0.16 m apart, the line drifting a little. */
  const walk = (ax: number, az: number, bx: number, bz: number) => {
    const len = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / len;
    const dz = (bz - az) / len;
    const yaw = Math.atan2(-dx, -dz);
    let drift = 0;
    for (let d = 0, k = 0; d < len; d += 0.35 + (rnd() - 0.5) * 0.05, k++) {
      drift += (rnd() - 0.5) * 0.04;
      const side = (k % 2 ? 1 : -1) * (0.07 + rnd() * 0.04) + drift;
      // now and then a step lost under drift or trodden over
      if (rnd() < 0.1) continue;
      const m = new THREE.Mesh(bootGeo, bootMats[Math.floor(rnd() * bootMats.length)]);
      const sc = 0.92 + rnd() * 0.16;
      m.scale.set(sc, sc * (0.95 + rnd() * 0.15), 1);
      m.rotation.order = 'YXZ';
      m.rotation.set(-Math.PI / 2, yaw + (k % 2 ? -0.14 : 0.14) + (rnd() - 0.5) * 0.35, 0);
      m.position.set(ax + dx * d - dz * side, 0.02, az + dz * d + dx * side);
      // left and right feet are mirror images (the arch on the inside)
      if (k % 2 === 0) m.scale.x *= -1;
      m.userData.noRay = true;
      L.root.add(m);
      prints.push(m);
    }
  };
  // from the cars to the door, both ways, and along the pavement
  walk(-24.0, -6.9, MAIN_X - 0.3, -3.3);
  walk(MAIN_X + 0.25, -3.4, MAIN_X + 0.3, 10.4);
  walk(MAIN_X - 0.35, 10.4, MAIN_X - 0.25, -3.4);
  walk(-12.6, -6.9, MAIN_X + 0.6, -3.5);
  walk(-40, -5.0, -8, -5.3);
  walk(4, -5.4, -30, -5.0);
  // (2026-12-22, less lag) a few hundred prints become one mesh per look
  gatherDecals(prints, (d) => L.track(d));
  mergeDecals(prints, (g) => L.track(g));
}
