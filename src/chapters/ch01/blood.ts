import * as THREE from 'three';
import type { LevelBuilder } from '../../game/level';

/**
 * Bloodstains for the chapter 1 flat, drawn in code so that no two are the same picture.
 *
 * Each stain is one thin plane with three canvas maps of its own:
 *   map        colour + alpha: dark wet red where it is thick, drying to brown at the thin edges
 *   roughness  wet and thick reads glossy, dried and thin goes matt (so the flashlight catches the wet parts)
 *   bump       thickness: the raised rim of a dried drop, the ridges of a smear
 * What it lies on changes how it is drawn: paint soaks it up with a soft edge, wood pulls it along the
 * grain, tile and metal keep it on top with a hard edge and a shine, fabric drinks it into a soft brown
 * patch with a dark tide line. The plane sits 2 mm off its surface with a polygon offset, so it neither
 * floats visibly nor flickers against the surface behind it.
 */

export type BloodSurface = 'paint' | 'wood' | 'tile' | 'metal' | 'fabric' | 'door';
/**
 * drops: fallen straight down (round, crenated edges, a few satellites)
 * spatter: flung (elongated stains pointing the way they flew)
 * smear: something wet pulled across (streaks with gaps)
 * swipe: a short wipe (a heavy start breaking into lines)
 * run: blood that ran down a vertical face
 * contact: a light touch (fingertip ovals with ridge marks, a smudge)
 */
export type BloodKind = 'drops' | 'spatter' | 'smear' | 'swipe' | 'run' | 'contact';

export interface BloodSpec {
  kind: BloodKind;
  surface: BloodSurface;
  /** Plane size in metres: w along the plane's local x, h along its local y. */
  w: number;
  h: number;
  seed: number;
  /** 0 still wet … 1 dried. Default 0.5. */
  age?: number;
  /** Which way it travelled or was thrown in the picture, radians (0 = +x, π/2 = down the picture). */
  dir?: number;
  /** 0.3 a trace … 1 heavy. Default 0.7. */
  amount?: number;
}

interface SurfaceLook {
  /** Blur in mm: how far it soaks into the surface past the wet edge. */
  soak: number;
  /** Tide line strength (the darker rim where a stain dried from the outside in). */
  ring: number;
  /** Roughness wet → dry. */
  rough: [number, number];
  bump: number;
  /** Max opacity: thin films on metal stay see-through. */
  opacity: number;
  /** Colour shift: + browner/darker (fabric, paint), − lighter thin film (metal). */
  brown: number;
}

const LOOK: Record<BloodSurface, SurfaceLook> = {
  paint: { soak: 1.6, ring: 0.35, rough: [0.42, 0.86], bump: 0.5, opacity: 0.94, brown: 0.35 },
  door: { soak: 0.8, ring: 0.3, rough: [0.28, 0.7], bump: 0.6, opacity: 0.95, brown: 0.2 },
  wood: { soak: 1.0, ring: 0.3, rough: [0.22, 0.72], bump: 0.7, opacity: 0.95, brown: 0.15 },
  tile: { soak: 0.25, ring: 0.45, rough: [0.1, 0.5], bump: 0.9, opacity: 0.96, brown: 0 },
  metal: { soak: 0, ring: 0.55, rough: [0.08, 0.38], bump: 0.8, opacity: 0.82, brown: -0.4 },
  fabric: { soak: 3.6, ring: 0.8, rough: [0.92, 1], bump: 0.05, opacity: 0.9, brown: 0.7 },
};

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth value noise in −1…1, `cell` pixels per lattice step (x stretched by `sx`). */
function noise(w: number, h: number, cell: number, r: () => number, sx = 1): Float32Array {
  const cx = cell * sx;
  const gw = Math.ceil(w / cx) + 2;
  const gh = Math.ceil(h / cell) + 2;
  const g = Float32Array.from({ length: gw * gh }, () => r() * 2 - 1);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = y / cell;
    const y0 = Math.floor(fy);
    let ty = fy - y0;
    ty = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < w; x++) {
      const fx = x / cx;
      const x0 = Math.floor(fx);
      let tx = fx - x0;
      tx = tx * tx * (3 - 2 * tx);
      const a = g[y0 * gw + x0], b = g[y0 * gw + x0 + 1], c = g[(y0 + 1) * gw + x0], d = g[(y0 + 1) * gw + x0 + 1];
      out[y * w + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    }
  }
  return out;
}

// ---------------------------------------------------------------- shapes (white on a clear mask)

type Ctx = CanvasRenderingContext2D;

/** A drop that fell straight down: round with a wavy, spined edge and a few satellite specks. */
function drop(c: Ctx, r: () => number, x: number, y: number, rad: number, k = 1): void {
  c.globalAlpha = Math.min(1, (0.75 + r() * 0.25) * k);
  c.beginPath();
  const n = 30;
  const ph = r() * 9;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = rad * (1 + 0.07 * Math.sin(a * 5 + ph) + 0.05 * Math.sin(a * 9 + ph * 2) + (r() - 0.5) * 0.05);
    if (i === 0) c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    else c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.fill();
  if (rad < 2.5) return;
  // spines: short arms with a bead at the end, more on larger drops
  const spines = Math.floor(3 + r() * rad * 0.5);
  for (let i = 0; i < spines; i++) {
    const a = r() * Math.PI * 2;
    const d = rad * (1.1 + r() * 0.45);
    const br = rad * (0.06 + r() * 0.1);
    c.globalAlpha = 0.6 + r() * 0.3;
    c.lineWidth = br * 1.2;
    c.beginPath();
    c.moveTo(x + Math.cos(a) * rad * 0.9, y + Math.sin(a) * rad * 0.9);
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    c.strokeStyle = '#fff';
    c.stroke();
    c.beginPath();
    c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, br, 0, Math.PI * 2);
    c.fill();
  }
  // satellites
  const sats = Math.floor(r() * 4);
  for (let i = 0; i < sats; i++) {
    const a = r() * Math.PI * 2;
    const d = rad * (1.7 + r() * 1.8);
    c.globalAlpha = 0.5 + r() * 0.4;
    c.beginPath();
    c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.6 + r() * rad * 0.12, 0, Math.PI * 2);
    c.fill();
  }
}

/** A flung drop: an ellipse along its flight with the little tail stain thrown on ahead of it. */
function flung(c: Ctx, r: () => number, x: number, y: number, len: number, wid: number, a: number): void {
  c.globalAlpha = 0.7 + r() * 0.3;
  c.beginPath();
  c.ellipse(x, y, len, wid, a, 0, Math.PI * 2);
  c.fill();
  // the leading edge is heavier; a narrow neck and a tail drop beyond it
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  c.beginPath();
  c.ellipse(x + ca * len * 0.45, y + sa * len * 0.45, len * 0.5, wid * 1.05, a, 0, Math.PI * 2);
  c.fill();
  if (len > 2.5 && r() < 0.8) {
    c.lineWidth = Math.max(0.6, wid * 0.3);
    c.strokeStyle = '#fff';
    c.beginPath();
    c.moveTo(x + ca * len, y + sa * len);
    c.lineTo(x + ca * len * (1.5 + r() * 0.6), y + sa * len * (1.5 + r() * 0.6));
    c.stroke();
    c.beginPath();
    c.arc(x + ca * len * (1.6 + r() * 0.7), y + sa * len * (1.6 + r() * 0.7), wid * (0.25 + r() * 0.25), 0, Math.PI * 2);
    c.fill();
  }
}

/**
 * Streaks along a path: lines side by side over a continuous film, each with its own pressure and gaps.
 * Sized in millimetres (`mm` px each): seen from a metre or two the texture is minified, and anything under a few
 * millimetres averages away to nothing.
 */
function streaks(c: Ctx, r: () => number, pts: THREE.Vector2[], width: number, fade: (u: number) => number, gaps: number, mm: number): void {
  const curve = new THREE.SplineCurve(pts);
  const len = curve.getLength();
  const steps = Math.ceil(len / 1.2);
  const K = 18;
  const st = Array.from({ length: K }, () => ({ off: r() * 2 - 1, k: 0.35 + r() * 0.65, ph: r() * 50, f: 0.004 + r() * 0.012 }));
  const T = new THREE.Vector2();
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const p = curve.getPointAt(u);
    T.copy(curve.getTangentAt(u));
    const nx = -T.y;
    const ny = T.x;
    const f = fade(u);
    if (f <= 0) continue;
    const half = width * (0.55 + 0.45 * f) * (1 + 0.08 * Math.sin(u * 19));
    c.globalAlpha = 0.5 * f;
    c.beginPath();
    c.ellipse(p.x, p.y, half, Math.max(1.6, 2 * mm), Math.atan2(ny, nx), 0, Math.PI * 2);
    c.fill();
    for (const s of st) {
      const on = (Math.sin(i * s.f * 6 + s.ph) * 0.6 + Math.sin(i * s.f * 2.3 + s.ph * 2) * 0.4) * 0.5 + 0.5;
      if (on < gaps + (1 - f) * 0.45) continue;
      const w = (1.4 + 4.5 * s.k * s.k) * mm * (0.5 + 0.5 * f);
      const o = s.off * half;
      c.globalAlpha = Math.min(1, f * (0.4 + 0.6 * s.k));
      c.beginPath();
      c.ellipse(p.x + nx * o, p.y + ny * o, w, Math.max(2.2, 2.5 * mm), Math.atan2(T.y, T.x) + Math.PI / 2, 0, Math.PI * 2);
      c.fill();
    }
  }
}

/** A run down a vertical face: from `y` down `len` px, narrowing, ending in a bead. */
function run(c: Ctx, r: () => number, x: number, y: number, len: number, wid: number): void {
  let xx = x;
  const steps = Math.max(4, Math.floor(len));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    xx += (r() - 0.5) * 0.35;
    const w = wid * (1 - 0.35 * u) * (0.9 + 0.2 * Math.sin(u * 13 + x));
    c.globalAlpha = 0.85;
    c.beginPath();
    c.ellipse(xx, y + u * len, w, 1.4, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 0.95;
  c.beginPath();
  c.ellipse(xx, y + len, wid * 1.15, wid * 1.45, 0, 0, Math.PI * 2);
  c.fill();
}

/** A fingertip print: an oval of blood with the ridges showing through as thin clear arcs. */
function fingertip(c: Ctx, r: () => number, x: number, y: number, rx: number, ry: number, a: number, k: number): void {
  const fc = document.createElement('canvas');
  const s = Math.ceil(Math.max(rx, ry) * 2.6);
  fc.width = fc.height = s;
  const f = fc.getContext('2d')!;
  f.fillStyle = '#fff';
  f.globalAlpha = k;
  f.beginPath();
  f.ellipse(s / 2, s / 2, rx, ry, 0, 0, Math.PI * 2);
  f.fill();
  // ridges: a loop pattern, removed in thin arcs (the print is partial: some ridges filled in)
  f.globalCompositeOperation = 'destination-out';
  f.globalAlpha = 0.75;
  f.lineWidth = Math.max(0.5, rx * 0.07);
  const cy = s / 2 + ry * (0.15 + r() * 0.2);
  for (let i = 1; i < 12; i++) {
    if (r() < 0.2) continue;
    const rr = i * rx * 0.13;
    f.beginPath();
    f.ellipse(s / 2 + (r() - 0.5) * 1.5, cy, rr * 0.8, rr, 0, Math.PI * (1.05 + r() * 0.1), Math.PI * (1.95 - r() * 0.1));
    f.stroke();
  }
  // a pressed side: one half heavier
  f.globalCompositeOperation = 'source-over';
  const prev = c.globalAlpha;
  c.globalAlpha = 1;
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.drawImage(fc, -s / 2, -s / 2);
  c.restore();
  c.globalAlpha = prev;
}

function drawShape(c: Ctx, r: () => number, s: Required<BloodSpec>, W: number, H: number, ppm: number): void {
  c.fillStyle = '#fff';
  c.strokeStyle = '#fff';
  const mm = ppm / 1000; // px per millimetre
  const amt = s.amount;
  const dx = Math.cos(s.dir);
  const dy = Math.sin(s.dir);
  switch (s.kind) {
    case 'drops': {
      // a walked trail of drops: spaced along the travel direction, not evenly
      const n = Math.round(4 + amt * 12);
      const span = Math.hypot(W * dx, H * dy) * 0.8;
      for (let i = 0; i < n; i++) {
        const u = (i + r() * 0.8) / n - 0.5;
        const side = (r() - 0.5) * Math.min(W, H) * 0.35;
        const x = W / 2 + dx * u * span - dy * side;
        const y = H / 2 + dy * u * span + dx * side;
        const big = r() < 0.25;
        // a drop from standing height spreads to 1–2.5 cm across
        drop(c, r, x, y, (big ? 10 + r() * 5 : 5.5 + r() * 4) * mm * (0.75 + amt * 0.4));
        // a drop landing in a drop: a second rim overlapping
        if (big && r() < 0.5) drop(c, r, x + (r() - 0.5) * 10 * mm, y + (r() - 0.5) * 10 * mm, 5 * mm + r() * 4 * mm, 0.7);
      }
      break;
    }
    case 'spatter': {
      // flung off something in motion: stains grow longer and thinner along the arc, smallest at the far end
      const n = Math.round(10 + amt * 30);
      for (let i = 0; i < n; i++) {
        const u = r();
        const x = W * (0.1 + 0.8 * u) + (r() - 0.5) * W * 0.12;
        const y = H * (0.5 + 0.3 * Math.sin(u * 2.4 - 1.2)) + (r() - 0.5) * H * 0.45;
        const size = (1 - 0.5 * u) * (2.2 + r() * 2.2) * mm * (0.8 + amt);
        const a = s.dir + (r() - 0.5) * 0.35;
        flung(c, r, x, y, size * (1.6 + u * 2.6), size * (0.9 - u * 0.3), a);
      }
      // a fine mist at the near end
      for (let i = 0; i < 30 * amt; i++) {
        c.globalAlpha = 0.4 + r() * 0.4;
        c.beginPath();
        c.arc(W * (0.05 + r() * 0.35), H * (0.2 + r() * 0.6), 0.4 + r() * 0.8 * mm, 0, Math.PI * 2);
        c.fill();
      }
      break;
    }
    case 'smear':
    case 'swipe': {
      // along the travel direction across the picture, with a slight curve
      const swipe = s.kind === 'swipe';
      const L = Math.min(W / Math.max(0.2, Math.abs(dx)), H / Math.max(0.2, Math.abs(dy))) * 0.82;
      const bend = (r() - 0.5) * 0.25;
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 5; i++) {
        const u = i / 5 - 0.5;
        const b = Math.sin((u + 0.5) * Math.PI) * bend * L;
        pts.push(new THREE.Vector2(W / 2 + dx * u * L - dy * b, H / 2 + dy * u * L + dx * b));
      }
      const width = (swipe ? 55 : 60) * mm * (0.6 + 0.5 * amt);
      const fade = swipe ? (u: number) => Math.max(0, 1 - u ** 1.6) * (u < 0.06 ? 0.6 + u * 6 : 1) : (u: number) => Math.max(0, 1 - 0.75 * u ** 1.2);
      streaks(c, r, pts, width, fade, swipe ? 0.18 : 0.25, mm);
      if (swipe) {
        // where the wipe started: a heavier patch
        c.globalAlpha = 0.85;
        for (let k = 0; k < 4; k++) {
          c.beginPath();
          c.ellipse(pts[0].x + (r() - 0.5) * width, pts[0].y + (r() - 0.5) * width, width * (0.3 + r() * 0.4), width * (0.25 + r() * 0.3), r() * 3, 0, Math.PI * 2);
          c.fill();
        }
      }
      // a few drops shed off the sides
      for (let k = 0; k < 6 * amt; k++) {
        const p = pts[1 + Math.floor(r() * 3)];
        drop(c, r, p.x + (r() - 0.5) * width * 2.6, p.y + (r() - 0.5) * width * 2.6, (1 + r() * 2.5) * mm);
      }
      break;
    }
    case 'run': {
      // a band of blood along the top (where it reached the face) and runs of uneven length below it
      const top = H * 0.08;
      c.globalAlpha = 0.9;
      for (let k = 0; k < 7; k++) {
        c.beginPath();
        c.ellipse(W * (0.15 + 0.7 * r()), top + r() * 8 * mm, W * (0.08 + r() * 0.12), (4 + r() * 6) * mm, 0, 0, Math.PI * 2);
        c.fill();
      }
      const n = Math.round(2 + amt * 5);
      for (let i = 0; i < n; i++) {
        const x = W * (0.18 + 0.64 * ((i + r() * 0.7) / n));
        const len = (H - top) * (0.25 + r() * 0.65) * (0.6 + 0.4 * amt);
        run(c, r, x, top + 4 * mm, len, (2 + r() * 2.5) * mm);
      }
      break;
    }
    case 'contact': {
      // fingertips in a loose arc and a short smudge where the hand slid off
      const n = 2 + Math.floor(r() * 3);
      const cx = W * 0.5;
      const cy = H * 0.5;
      for (let i = 0; i < n; i++) {
        const a = s.dir + (i - (n - 1) / 2) * 0.32 + (r() - 0.5) * 0.1;
        const d = 18 * mm + r() * 6 * mm;
        fingertip(c, r, cx + Math.cos(a) * d, cy + Math.sin(a) * d, (6 + r() * 2) * mm, (8.5 + r() * 2.5) * mm, a + Math.PI / 2, 0.55 + r() * 0.35 * amt);
      }
      const back = new THREE.Vector2(-Math.cos(s.dir), -Math.sin(s.dir));
      streaks(
        c,
        r,
        [new THREE.Vector2(cx, cy), new THREE.Vector2(cx + back.x * 20 * mm, cy + back.y * 20 * mm), new THREE.Vector2(cx + back.x * 42 * mm, cy + back.y * 44 * mm)],
        14 * mm,
        (u) => Math.max(0, 0.7 - u * 0.8),
        0.35,
        mm,
      );
      break;
    }
  }
  c.globalAlpha = 1;
}

/** Builds one stain. The plane faces +Z; the caller turns and places it against its surface. */
export function makeBlood(L: LevelBuilder, spec: BloodSpec): THREE.Mesh {
  const s: Required<BloodSpec> = { age: 0.5, dir: 0, amount: 0.7, ...spec };
  const look = LOOK[s.surface];
  const r = rng(s.seed * 7919 + 13);
  // about 1 px per mm, capped at 512 px a side
  const ppm = Math.min(1000, 512 / Math.max(s.w, s.h));
  const W = Math.max(16, Math.round(s.w * ppm));
  const H = Math.max(16, Math.round(s.h * ppm));
  const mm = ppm / 1000;

  const mc = document.createElement('canvas');
  mc.width = W;
  mc.height = H;
  const m = mc.getContext('2d')!;
  drawShape(m, r, s, W, H, ppm);

  // soaked: the mask spread a little into the surface; on wood it wicks along the grain (x)
  const sc = document.createElement('canvas');
  sc.width = W;
  sc.height = H;
  const sx = sc.getContext('2d')!;
  const soak = look.soak * mm;
  if (soak > 0.3) {
    sx.filter = `blur(${soak.toFixed(2)}px)`;
    sx.drawImage(mc, 0, 0);
    sx.filter = 'none';
  }
  if (s.surface === 'wood') {
    sx.globalAlpha = 0.22;
    for (const o of [-5, -3, -1.5, 1.5, 3, 5]) sx.drawImage(mc, o * mm, 0);
    sx.globalAlpha = 1;
  }
  const sharp = m.getImageData(0, 0, W, H).data;
  const soft = sx.getImageData(0, 0, W, H).data;

  const big = noise(W, H, 40 * mm + 6, r);
  const fine = noise(W, H, 2.2 * mm + 1.2, r);
  // wood grain: long thin bands along x
  const grain = s.surface === 'wood' ? noise(W, H, 3 * mm + 1, r, 14) : null;

  const col = new ImageData(W, H);
  const rough = new ImageData(W, H);
  const bump = new ImageData(W, H);
  const [r0, r1] = look.rough;
  for (let i = 0, q = 0; i < W * H; i++, q += 4) {
    const a0 = sharp[q + 3] / 255;
    const as = soft[q + 3] / 255;
    // hard surfaces keep the wet edge; soft ones take the soaked edge
    let a = soak > 0.3 ? Math.max(a0 * (1 - Math.min(1, look.soak / 4)), as) : a0;
    if (grain) a *= 0.78 + 0.22 * (0.5 + 0.5 * grain[i]);
    if (a < 0.004) {
      col.data[q + 3] = 0;
      continue;
    }
    const thick = Math.min(1, a0 * 1.25);
    // the tide line: strongest part-way into the stain's edge
    const edge = Math.max(0, as * (1 - as) * 4 - 0.15) * look.ring;
    const dry = Math.min(1, Math.max(0, 0.2 + s.age * 0.6 + 0.3 * big[i] - 0.45 * thick + (1 - a) * 0.25));
    // Always darker than what it lies on: the CCTV pass takes most of the colour, so a stain has to read by
    // its darkness. Thick and wet: near-black red. Thin and dry: dark brown (never pink).
    const br = look.brown;
    let R = 86 - 40 * thick + 10 * dry + 8 * fine[i] - 26 * edge - 10 * br;
    let G = 13 + 11 * dry + 5 * br * dry - 4 * edge;
    let B = 10 + 6 * dry - 2 * edge;
    if (br < 0) {
      // thin film on metal: a little redder where thin
      R += -br * 22 * (1 - thick);
      G += -br * 3 * (1 - thick);
    }
    col.data[q] = Math.max(0, Math.min(255, R));
    col.data[q + 1] = Math.max(0, Math.min(255, G));
    col.data[q + 2] = Math.max(0, Math.min(255, B));
    // thin parts still read: alpha rises quickly from the edge in
    const alpha = Math.min(look.opacity, Math.pow(a, 0.7) * (0.9 + 0.16 * fine[i]) + edge * 0.25);
    col.data[q + 3] = 255 * alpha;
    // wet and thick → glossy; dry and thin → matt
    const rv = r0 + (r1 - r0) * Math.min(1, dry * 0.75 + (1 - thick) * 0.35);
    rough.data[q] = rough.data[q + 1] = rough.data[q + 2] = 255 * rv;
    rough.data[q + 3] = 255;
    const bv = Math.min(1, thick * 0.75 + edge * 0.6 + 0.08 * fine[i]);
    bump.data[q] = bump.data[q + 1] = bump.data[q + 2] = 255 * bv;
    bump.data[q + 3] = 255;
  }
  const canvasOf = (img: ImageData): HTMLCanvasElement => {
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    cv.getContext('2d')!.putImageData(img, 0, 0);
    return cv;
  };
  const map = new THREE.CanvasTexture(canvasOf(col));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const roughnessMap = new THREE.CanvasTexture(canvasOf(rough));
  const bumpMap = L.track(new THREE.CanvasTexture(canvasOf(bump)));
  const mat = L.mat({
    map,
    roughnessMap,
    roughness: 1,
    metalness: 0,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  mat.bumpMap = bumpMap;
  mat.bumpScale = look.bump * 1.5;
  const mesh = new THREE.Mesh(L.track(new THREE.PlaneGeometry(s.w, s.h)), mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.renderOrder = 1;
  mesh.userData.noRay = true;
  mesh.userData.blood = s.kind;
  return mesh;
}

/** The plane sits this far off its surface (2 mm), and the polygon offset keeps it in front without a visible gap. */
export const BLOOD_LIFT = 0.002;

type V3 = [number, number, number];

/**
 * Places a stain. `face` is the way the surface faces (the stain's normal):
 * 'up' a floor or table top, '+x' '-x' '+z' '-z' a wall or the front of a cabinet. `at` is the surface
 * point at the stain's centre; the stain is lifted BLOOD_LIFT off it. On a floor the picture's x runs
 * along world x and its y along world +z; on a wall its y runs down.
 */
export function placeBlood(L: LevelBuilder, spec: BloodSpec, face: 'up' | '+x' | '-x' | '+z' | '-z', at: V3, parent: THREE.Object3D = L.root): THREE.Mesh {
  const b = makeBlood(L, spec);
  const [x, y, z] = at;
  const d = BLOOD_LIFT;
  switch (face) {
    case 'up':
      b.rotation.x = -Math.PI / 2;
      b.position.set(x, y + d, z);
      break;
    case '+x':
      b.rotation.y = Math.PI / 2;
      b.position.set(x + d, y, z);
      break;
    case '-x':
      b.rotation.y = -Math.PI / 2;
      b.position.set(x - d, y, z);
      break;
    case '+z':
      b.position.set(x, y, z + d);
      break;
    case '-z':
      b.rotation.y = Math.PI;
      b.position.set(x, y, z - d);
      break;
  }
  parent.add(b);
  return b;
}
