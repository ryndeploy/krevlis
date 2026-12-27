import * as THREE from 'three';
import photoUrl from '../../assets/photo/west_tenements_2021.jpg';
import idPortraitUrl from '../../assets/opening/v1.jpg'; // the victim's ID photo (the opening's E-03 print)
import type { LevelBuilder } from '../../game/level';
import { getLang } from '../../i18n';
import { paintFingerLine, strokeFoot } from '../../render/fingerBlood';

/**
 * Procedural props and textures for apartment 307. Every factory registers
 * what it allocates with the LevelBuilder, so the chapter frees it all at once.
 */

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTex(L: LevelBuilder, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const tex = L.track(new THREE.CanvasTexture(cv));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(...repeat);
  }
  return tex;
}

const KO = () => getLang() === 'ko';
const SERIF = '"Noto Serif KR", "Cormorant Garamond", serif';
const MONO = '"IBM Plex Mono", monospace';
/** A ballpoint hand: Caveat (Latin), Nanum Pen Script (Korean). */
const HAND = '"Caveat", "Nanum Pen Script", cursive';

// ---------------------------------------------------------------- surfaces

/**
 * Frost and grime on a cold window pane (2026-12-14): clear in the middle, a white rime creeping in from the edges,
 * thickest along the bottom, with a few feathered crystal streaks. Alpha carries it; the glass stays see-through.
 */
export function frostTexture(L: LevelBuilder): THREE.CanvasTexture {
  return canvasTex(L, 256, 256, (c) => {
    const W = 256;
    let seed = 1234;
    const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    c.clearRect(0, 0, W, W);
    for (let i = 0; i < 9000; i++) {
      const x = r() * W;
      const y = r() * W;
      // distance in from the nearest edge (0 at the edge), the bottom counting double
      const d = Math.min(x, W - x, y * 1.6, (W - y) * 0.6) / W;
      const a = Math.max(0, 0.5 - d * 3.2) * (0.5 + r() * 0.5);
      if (a <= 0.01) continue;
      c.fillStyle = `rgba(235,242,245,${a.toFixed(3)})`;
      c.fillRect(x, y, 1 + r() * 2, 1 + r() * 2);
    }
    // feathered streaks growing in from the bottom corners
    c.strokeStyle = 'rgba(240,246,248,0.35)';
    c.lineWidth = 1;
    for (let i = 0; i < 26; i++) {
      let x = r() < 0.5 ? r() * 60 : W - r() * 60;
      let y = W - r() * 30;
      let ang = -Math.PI / 2 + (x < W / 2 ? 0.6 : -0.6) * r();
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        x += Math.cos(ang) * 7;
        y += Math.sin(ang) * 7;
        ang += (r() - 0.5) * 0.7;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });
}

export function woodFloor(L: LevelBuilder, rx: number, rz: number): THREE.CanvasTexture {
  return canvasTex(
    L,
    512,
    512,
    (c) => {
      const r = rng(31);
      c.fillStyle = '#3a2f26';
      c.fillRect(0, 0, 512, 512);
      const plank = 64;
      for (let y = 0; y < 512; y += plank) {
        let x = -Math.floor(r() * 300);
        while (x < 512) {
          const len = 180 + r() * 260;
          const v = 48 + r() * 22;
          c.fillStyle = `rgb(${v + 10},${v},${v - 8})`;
          c.fillRect(x, y + 1, len - 2, plank - 2);
          // grain
          for (let k = 0; k < 14; k++) {
            c.strokeStyle = `rgba(20,14,10,${0.08 + r() * 0.12})`;
            c.beginPath();
            const yy = y + 4 + r() * (plank - 8);
            c.moveTo(x, yy);
            c.bezierCurveTo(x + len * 0.3, yy + (r() - 0.5) * 6, x + len * 0.7, yy + (r() - 0.5) * 6, x + len, yy);
            c.stroke();
          }
          c.fillStyle = 'rgba(10,8,6,0.8)';
          c.fillRect(x + len - 2, y, 2, plank);
          x += len;
        }
        c.fillStyle = 'rgba(8,6,4,0.9)';
        c.fillRect(0, y, 512, 1.5);
      }
      // scuffs and grime
      for (let i = 0; i < 40; i++) {
        const gx = r() * 512;
        const gy = r() * 512;
        const rad = 10 + r() * 70;
        const g = c.createRadialGradient(gx, gy, 0, gx, gy, rad);
        g.addColorStop(0, `rgba(14,12,10,${0.1 + r() * 0.25})`);
        g.addColorStop(1, 'rgba(14,12,10,0)');
        c.fillStyle = g;
        c.fillRect(gx - rad, gy - rad, rad * 2, rad * 2);
      }
    },
    [rx, rz],
  );
}

export function wallpaper(L: LevelBuilder, rx: number, ry: number): THREE.CanvasTexture {
  return canvasTex(
    L,
    512,
    512,
    (c) => {
      const r = rng(57);
      c.fillStyle = '#6f6d62';
      c.fillRect(0, 0, 512, 512);
      // faded vertical stripes with a small damask dot
      for (let x = 0; x < 512; x += 32) {
        c.fillStyle = 'rgba(90,92,80,0.5)';
        c.fillRect(x, 0, 12, 512);
        for (let y = 16; y < 512; y += 48) {
          c.fillStyle = 'rgba(60,62,54,0.35)';
          c.beginPath();
          c.ellipse(x + 22, y + (x % 64 ? 24 : 0), 3, 6, 0, 0, Math.PI * 2);
          c.fill();
        }
      }
      // water stains from the top, grime lower down
      for (let i = 0; i < 10; i++) {
        const x = r() * 512;
        const len = 80 + r() * 300;
        const g = c.createLinearGradient(x, 0, x, len);
        g.addColorStop(0, 'rgba(70,58,36,0.35)');
        g.addColorStop(1, 'rgba(70,58,36,0)');
        c.fillStyle = g;
        c.fillRect(x - 20 - r() * 30, 0, 40 + r() * 60, len);
      }
      for (let i = 0; i < 30; i++) {
        const x = r() * 512;
        const y = 300 + r() * 212;
        const rad = 20 + r() * 60;
        const g = c.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, `rgba(24,24,20,${0.1 + r() * 0.2})`);
        g.addColorStop(1, 'rgba(24,24,20,0)');
        c.fillStyle = g;
        c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    },
    [rx, ry],
  );
}

export function plainPaint(L: LevelBuilder, base: string, seed: number, rx = 1, ry = 1): THREE.CanvasTexture {
  return canvasTex(
    L,
    256,
    256,
    (c) => {
      const r = rng(seed);
      c.fillStyle = base;
      c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2000; i++) {
        const v = Math.floor(r() * 50);
        c.fillStyle = `rgba(${v},${v},${v},${r() * 0.12})`;
        c.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2);
      }
      for (let i = 0; i < 14; i++) {
        const x = r() * 256;
        const y = r() * 256;
        const rad = 10 + r() * 50;
        const g = c.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, `rgba(20,20,18,${0.08 + r() * 0.15})`);
        g.addColorStop(1, 'rgba(20,20,18,0)');
        c.fillStyle = g;
        c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    },
    [rx, ry],
  );
}

/** Smooth value noise in [-1, 1] on a w×h grid, `cell` px per lattice step. */
function noiseField(w: number, h: number, cell: number, r: () => number): Float32Array {
  const gw = Math.ceil(w / cell) + 2;
  const gh = Math.ceil(h / cell) + 2;
  const g = Float32Array.from({ length: gw * gh }, () => r() * 2 - 1);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = y / cell;
    const y0 = Math.floor(fy);
    let ty = fy - y0;
    ty = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < w; x++) {
      const fx = x / cell;
      const x0 = Math.floor(fx);
      let tx = fx - x0;
      tx = tx * tx * (3 - 2 * tx);
      const a = g[y0 * gw + x0], b = g[y0 * gw + x0 + 1], c = g[(y0 + 1) * gw + x0], d = g[(y0 + 1) * gw + x0 + 1];
      out[y * w + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    }
  }
  return out;
}

/**
 * The sentence on the living room wall, written in blood with a finger (the same
 * hand as the opening's wall: see render/fingerBlood.ts): uneven strokes that thin
 * out as the blood runs low, drag smears, fingertip presses, spatter, and blood
 * soaked into the wall's grain. Blood too thick for the wall runs down from the
 * foot of the strokes; the runs grow (see `flow`) once the player first comes
 * close and looks at the wall. The canvas is taller than the words: the top
 * SCRAWL_TEXT_H px hold the line, the rest is wall below it for the runs. Same
 * scale both ways (931 px/m).
 */
export const SCRAWL_W = 2048;
export const SCRAWL_H = 1210;
const SCRAWL_TEXT_H = 512;
/** A run's longest reach (canvas px): flow progress is measured against it. */
const RUN_MAX = 680;
export interface ScrawlFlow {
  /** Seconds since the runs began to flow (0 = not yet). */
  time: { value: number };
  /**
   * How far Aaron sees blood (0 = what the record says: black permanent marker,
   * no runs; 1 = finger-written blood with runs). Never settled for the player.
   */
  seen: { value: number };
}

/** Is there letter ink (alpha > 60) within `rad` px of (x, y)? Samples a coarse grid. */
function nearInk(alpha: Uint8ClampedArray, w: number, h: number, x: number, y: number, rad: number): boolean {
  for (let dy = -rad; dy <= rad; dy += 4)
    for (let dx = -rad; dx <= rad; dx += 4) {
      if (dx * dx + dy * dy > rad * rad) continue;
      const sx = Math.round(x + dx);
      const sy = Math.round(y + dy);
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
      if (alpha[(sy * w + sx) * 4 + 3] > 60) return true;
    }
  return false;
}

export function scrawlMaterial(L: LevelBuilder): { material: THREE.MeshStandardMaterial; flow: ScrawlFlow } {
  const W = SCRAWL_W;
  const H = SCRAWL_H;
  const TH = SCRAWL_TEXT_H;
  const r = rng(9);
  const text = KO() ? '그날 일은 그냥 묻어 둬' : 'LEAVE THAT DAY BURIED';

  // ---- 1. coverage mask (white = blood): the words, written with a finger
  const mc = document.createElement('canvas');
  mc.width = W;
  mc.height = H;
  const m = mc.getContext('2d', { willReadFrequently: true })!;
  const { size, glyphs } = paintFingerLine(m, { text, width: W, baseY: TH * 0.7, fill: 0.92, maxScale: 3, r });
  const letters = m.getImageData(0, 0, W, H).data; // the words alone, before any run

  // runs: blood too thick for the wall runs straight down under gravity, each
  // from the foot of a real stroke. Early letters had the most blood and run
  // longest; a run swells where it paused, narrows as it empties, ends in a bead.
  // Every run pixel is also written to the flow map: R = distance down the run
  // (of RUN_MAX), G = when this run starts (0..1 of the stagger), B = is a run.
  const flowData = new Uint8ClampedArray(W * H * 4);
  const mark = (cx: number, cy: number, half: number, prog: number, delay: number) => {
    const y0 = Math.max(0, Math.round(cy) - 2);
    const y1 = Math.min(H - 1, Math.round(cy) + 2);
    const x0 = Math.max(0, Math.round(cx - half - 4));
    const x1 = Math.min(W - 1, Math.round(cx + half + 4));
    const pv = Math.min(255, Math.round((prog / RUN_MAX) * 255));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const k = (y * W + x) * 4;
        if (letters[k + 3] > 100) continue; // never hide the letters themselves
        if (flowData[k + 2] && flowData[k] <= pv) continue; // keep the earliest run there
        flowData[k] = pv;
        flowData[k + 1] = Math.round(delay * 255);
        flowData[k + 2] = 255;
      }
  };
  m.fillStyle = '#fff';
  for (const gl of glyphs) {
    // at most 2 runs a letter, near its two ends and thinner than the strokes: a run
    // under the middle of a stroke, or two side by side, read as a vowel's legs
    // (그 -> 구, 은 -> 유)
    const n = Math.min(2, Math.floor((1 - gl.t) * 3.4 + r() * 2.2));
    const yMin = Math.round(gl.by - size * 0.8);
    const yMax = Math.min(H - 1, Math.round(gl.by + size * 0.3));
    const taken: number[] = [];
    const gap = (gl.x1 - gl.x0) * 0.5;
    for (let k = 0; k < n; k++) {
      // a column of this glyph that has a stroke in it, away from this letter's other runs
      let dx = 0;
      let foot = -1;
      for (let tries = 0; tries < 10 && foot < 0; tries++) {
        const u = r();
        dx = gl.x0 + (gl.x1 - gl.x0) * (u < 0.5 ? 0.12 + u * 0.44 : 0.66 + (u - 0.5) * 0.44); // never the middle
        if (taken.some((tx) => Math.abs(tx - dx) < gap)) continue;
        foot = strokeFoot(letters, W, dx, yMin, yMax);
      }
      if (foot < 0) continue;
      taken.push(dx);
      const dy = foot - 3;
      const delay = Math.min(1, gl.t * 0.55 + r() * 0.45);
      const w0 = (4.5 + r() * 4.5) * (1 - 0.4 * gl.t) * (k === 0 ? 1.2 : 1);
      const len = Math.min(H - dy - 30, (90 + r() * 560) * (1 - gl.t * 0.5), RUN_MAX - 24);
      const pause = r() * len;
      const ph = r() * 6;
      let w = w0;
      for (let s2 = 0; s2 < len; s2 += 1.2) {
        const f = s2 / len;
        w = w0 * (1 - 0.55 * f) * (1 + 0.12 * Math.sin(s2 * 0.045 + ph)) * (1 + 0.5 * Math.exp(-(((s2 - pause) / 9) ** 2)));
        m.globalAlpha = 1 - 0.15 * f;
        m.beginPath();
        m.ellipse(dx, dy + s2, w / 2, 1.4, 0, 0, Math.PI * 2);
        m.fill();
        mark(dx, dy + s2, w / 2, s2, delay);
        dx += (r() - 0.5) * 0.45;
      }
      m.globalAlpha = 0.95;
      const by = dy + len + w * 0.35;
      m.beginPath();
      m.ellipse(dx, by, w * 0.85, w * 1.15, 0, 0, Math.PI * 2);
      m.fill();
      for (let yy = -w * 1.2; yy <= w * 1.2; yy += 1.5) mark(dx, by + yy, w * 0.9, len + 6, delay);
    }
  }
  m.globalAlpha = 1;
  // spatter and stray finger marks around the words
  for (let k = 0; k < 70; k++) {
    const px = W * 0.08 + r() * W * 0.84;
    const py = TH * 0.1 + r() * TH * 0.8;
    const rad = r() < 0.85 ? 1 + r() * 3.5 : 6 + r() * 10;
    m.globalAlpha = rad > 5 ? 0.25 + r() * 0.3 : 0.6 + r() * 0.4;
    const ang = r() * Math.PI;
    const stretch = 1 + r() * 1.5;
    // none touching or hanging over a letter: a drop just above ㄴ closed it into ㄷ
    // (날 -> 달). The r() calls stay the same so the rest of the wall keeps its look.
    if (nearInk(letters, W, H, px, py, rad * stretch + 40)) continue;
    m.beginPath();
    m.ellipse(px, py, rad * stretch, rad, ang, 0, Math.PI * 2);
    m.fill();
  }
  m.globalAlpha = 1;

  // ragged edges: shear thin strips of the mask by a noisy offset, both ways
  {
    const tmp = document.createElement('canvas');
    tmp.width = W;
    tmp.height = H;
    const tc = tmp.getContext('2d')!;
    const jit = noiseField(W, 2, 9, r);
    for (const horiz of [true, false]) {
      tc.clearRect(0, 0, W, H);
      tc.drawImage(mc, 0, 0);
      m.clearRect(0, 0, W, H);
      const n = horiz ? H : W;
      for (let k = 0; k < n; k += 2) {
        const o = jit[(k * 7) % W] * 2.5 + (r() - 0.5) * 0.8;
        if (horiz) m.drawImage(tmp, 0, k, W, 2, o, k, W, 2);
        else m.drawImage(tmp, k, 0, 2, H, k, o, 2, H);
      }
    }
    // soften: blood wicks a little into the wall instead of ending on a hard edge
    tc.clearRect(0, 0, W, H);
    tc.drawImage(mc, 0, 0);
    m.clearRect(0, 0, W, H);
    m.filter = 'blur(1.6px)';
    m.drawImage(tmp, 0, 0);
    m.filter = 'none';
  }

  // ---- 2. per-pixel: soak into the wall, dry rims, colour, roughness, height
  const A = m.getImageData(0, 0, W, H).data;
  const bc = document.createElement('canvas');
  bc.width = W;
  bc.height = H;
  const b = bc.getContext('2d')!;
  b.filter = 'blur(7px)';
  b.drawImage(mc, 0, 0);
  const B = b.getImageData(0, 0, W, H).data;
  const grain = noiseField(W, H, 3, r);
  const pores = noiseField(W, H, 11, r);
  const big = noiseField(W, H, 90, r);

  const col = document.createElement('canvas');
  col.width = W;
  col.height = H;
  const cctx = col.getContext('2d')!;
  const out = cctx.createImageData(W, H);
  const rough = new Uint8ClampedArray(W * H * 4);
  const bump = new Uint8ClampedArray(W * H * 4);
  for (let i = 0, p = 0; i < W * H; i++, p += 4) {
    const a = A[p + 3] / 255;
    const wall = 0.55 * grain[i] + 0.45 * pores[i];
    let cov = 0;
    if (a > 0.01) {
      const xt = (i % W) / W; // blood runs out toward the end of the line
      // runs below the words are thick, wet-laid blood: they don't break up as much
      const below = Math.min(1, Math.max(0, ((i / W) - TH * 0.6) / 60));
      // (the last letters stay readable: 둬 broke apart at 0.35)
      const thin = (0.15 + 0.25 * xt + 0.18 * big[i]) * (1 - 0.7 * below);
      // the wall's grain takes the blood unevenly: gaps where it's thin
      cov = Math.min(1, Math.max(0, (a - thin * (0.6 - wall)) / 0.35));
      cov *= 0.75 + 0.25 * Math.max(0, 1 - Math.abs(wall) * 1.4);
    }
    const blur = B[p + 3] / 255;
    const rim = Math.max(0, Math.min(1, (a - blur) * 3 + 0.25)); // edges dry first and darker
    const dry = Math.min(1, Math.max(0, 0.3 + rim * 0.5 + 0.3 * big[i] + 0.12 * pores[i] + 0.15 * ((i % W) / W)));
    // wet: red-brown 118,16,11  dried: black-red 40,7,5. Brighter and redder than
    // real life on purpose: the CCTV pass removes ~3/4 of the colour.
    out.data[p] = 118 - 78 * dry + 12 * grain[i];
    out.data[p + 1] = 16 - 9 * dry;
    out.data[p + 2] = 11 - 6 * dry;
    out.data[p + 3] = 255 * cov;
    const rv = 255 * (0.42 + 0.48 * dry); // only the thick, still-tacky centres catch light
    rough[p] = rough[p + 1] = rough[p + 2] = cov > 0.05 ? rv : 240;
    rough[p + 3] = 255;
    const hv = 128 + 40 * wall + 60 * cov * blur;
    bump[p] = bump[p + 1] = bump[p + 2] = hv;
    bump[p + 3] = 255;
  }
  cctx.putImageData(out, 0, 0);

  const map = L.track(new THREE.CanvasTexture(col));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const roughTex = L.track(new THREE.DataTexture(rough, W, H));
  roughTex.flipY = true;
  roughTex.needsUpdate = true;
  const bumpTex = L.track(new THREE.DataTexture(bump, W, H));
  bumpTex.flipY = true;
  bumpTex.needsUpdate = true;
  for (const tx of [roughTex, bumpTex]) {
    tx.magFilter = THREE.LinearFilter;
    tx.minFilter = THREE.LinearMipmapLinearFilter;
    tx.generateMipmaps = true;
  }
  const material = L.mat({
    map,
    roughnessMap: roughTex,
    roughness: 1,
    metalness: 0,
    bumpMap: bumpTex,
    bumpScale: 0.6,
    transparent: true,
    depthWrite: false,
  });

  // ---- 3. the runs grow downward: a creep that slows as the blood thickens
  const flowTex = L.track(new THREE.DataTexture(flowData, W, H));
  flowTex.flipY = true;
  flowTex.magFilter = flowTex.minFilter = THREE.NearestFilter;
  flowTex.generateMipmaps = false;
  flowTex.needsUpdate = true;
  const time = { value: 0 };
  const seen = { value: 0 };
  material.customProgramCacheKey = () => 'scrawl-flow';
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uFlowMap = { value: flowTex };
    sh.uniforms.uFlowT = time;
    sh.uniforms.uSeen = seen;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uFlowMap;\nuniform float uFlowT;\nuniform float uSeen;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          vec4 fl = texture2D(uFlowMap, vMapUv);
          if (fl.b > 0.5) {
            float tt = max(0.0, uFlowT - fl.g * 1.2);          // every run starts within ~1 s of being seen
            float head = 1.0 - exp(-tt / 4.0);                  // fast at first, then creeping
            float lead = smoothstep(head - 0.05, head, fl.r);  // the wet leading edge
            diffuseColor.rgb *= mix(1.0, 1.35, lead);
            diffuseColor.a *= 1.0 - smoothstep(head - 0.004, head + 0.002, fl.r);
            diffuseColor.a *= smoothstep(0.05, 0.4, uSeen); // the runs exist only in what Aaron sees
          }
          // the record's version: flat black-blue marker ink, a little uneven
          float ink = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          vec3 marker = vec3(0.030, 0.031, 0.038) + ink * 0.05;
          diffuseColor.rgb = mix(marker, diffuseColor.rgb, uSeen);
        }`,
      );
  };
  return { material, flow: { time, seen } };
}

// ---------------------------------------------------------------- props

export function sheetGeometry(L: LevelBuilder): THREE.BufferGeometry {
  // a sheet over someone lying on their back, head toward +X: a smooth body
  // profile (head, chest, hips, legs, feet up) with the cloth falling away to
  // the floor at the sides, plus a few loose folds
  const geo = L.track(new THREE.PlaneGeometry(2.1, 1.05, 84, 42));
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const r = rng(4);
  const G = (x: number, c: number, s: number) => Math.exp(-(((x - c) / s) ** 2));
  const softMax = (vals: number[], k = 36) => Math.log(vals.reduce((a, v) => a + Math.exp(k * v), 0)) / k;
  const height = (x: number) => Math.max(0, softMax([0.16 * G(x, 0.8, 0.11), 0.235 * G(x, 0.3, 0.26), 0.2 * G(x, -0.14, 0.2), 0.12 * G(x, -0.58, 0.28), 0.13 * G(x, -0.88, 0.06), 0]));
  const width = (x: number) => 0.07 + 0.045 * G(x, 0.8, 0.1) + 0.15 * G(x, 0.3, 0.3) + 0.09 * G(x, -0.35, 0.4);
  const folds = Array.from({ length: 6 }, () => ({ a: r() * Math.PI, f: 6 + r() * 10, p: r() * 6, amp: 0.004 + r() * 0.007 }));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const hp = height(x);
    const w = width(x);
    const az = Math.abs(z);
    let y: number;
    if (az < w) y = hp * Math.sqrt(1 - (az / w) ** 2) * 0.7 + hp * 0.3;
    else y = hp * 0.3 * Math.exp(-(az - w) / 0.07);
    // the ends of the sheet fall off past the head and the feet too
    const endFall = Math.min(1, (1.05 - Math.abs(x)) / 0.12);
    y *= Math.max(0, endFall);
    for (const f of folds) y += Math.sin((x * Math.cos(f.a) + z * Math.sin(f.a)) * f.f + f.p) * f.amp * Math.min(1, y * 12 + 0.25);
    pos.setY(i, Math.max(0.004, y));
  }
  geo.computeVertexNormals();
  return geo;
}

export function sheetTex(L: LevelBuilder): THREE.CanvasTexture {
  return canvasTex(L, 512, 256, (c) => {
    const r = rng(77);
    c.fillStyle = '#9d9c95';
    c.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 4000; i++) {
      const v = 150 + Math.floor(r() * 60);
      c.fillStyle = `rgba(${v},${v},${v - 6},0.25)`;
      c.fillRect(r() * 512, r() * 256, 1, 1);
    }
    // seeped stain near the head end
    const g = c.createRadialGradient(470, 128, 4, 470, 128, 70);
    g.addColorStop(0, 'rgba(70,16,14,0.85)');
    g.addColorStop(0.6, 'rgba(90,30,24,0.4)');
    g.addColorStop(1, 'rgba(90,30,24,0)');
    c.fillStyle = g;
    c.fillRect(380, 40, 132, 176);
  });
}

export function poolTex(L: LevelBuilder): THREE.CanvasTexture {
  return canvasTex(L, 256, 256, (c) => {
    const r = rng(12);
    c.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 7; i++) {
      const x = 128 + (r() - 0.5) * 70;
      const y = 128 + (r() - 0.5) * 50;
      const rad = 40 + r() * 50;
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(38,6,6,0.9)');
      g.addColorStop(0.7, 'rgba(40,8,8,0.7)');
      g.addColorStop(1, 'rgba(40,8,8,0)');
      c.fillStyle = g;
      c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  });
}

/**
 * Blood dragged across the floor between the pool by the head and the corridor, through the 307 doorway; thin at
 * the corridor end. Read inward (2026-12-15): he was dragged back in from the corridor to where he lies. A drag leaves
 * parallel streaks (cloth, hair, fingers), skips where the weight lifted, and
 * ragged edges. One floor decal covering world x -2.5…0.5, z 2.2…3.9.
 */
export const DRAG_AREA = { x0: -3.0, x1: 1.0, z0: 2.2, z1: 4.6 };
export function makeDragTrail(L: LevelBuilder): THREE.Mesh {
  const { x0, x1, z0, z1 } = DRAG_AREA;
  const PPM = 640;
  const W = Math.round((x1 - x0) * PPM);
  const H = Math.round((z1 - z0) * PPM);
  const r = rng(31);
  const mc = document.createElement('canvas');
  mc.width = W;
  mc.height = H;
  const m = mc.getContext('2d')!;
  m.fillStyle = '#fff';
  const P2 = (x: number, z: number) => new THREE.Vector3((x - x0) * PPM, 0, (z - z0) * PPM);
  const path = new THREE.CatmullRomCurve3(
    [P2(-2.7, 3.12), P2(-2.25, 3.09), P2(-1.85, 3.04), P2(-1.45, 2.99), P2(-1.1, 2.96), P2(-0.65, 3.04), P2(-0.15, 3.28), P2(0.32, 3.7), P2(0.62, 4.2)],
    false,
    'centripetal',
  );
  const len = path.getLength();
  const steps = Math.ceil(len / 1.5);
  // streaks across the width, each with its own strength and gaps along the way
  const K = 26;
  const streak = Array.from({ length: K }, () => ({ off: r() * 2 - 1, k: 0.35 + r() * 0.65, ph: r() * 50, f: 0.0006 + r() * 0.0018 }));
  const T = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const p = path.getPointAt(u);
    path.getTangentAt(u, T);
    const nx = -T.z;
    const nz = T.x;
    const blood = Math.max(0, 1 - 0.8 * u ** 1.3); // runs out as it goes
    const half = PPM * (0.16 - 0.06 * u) * (1 + 0.1 * Math.sin(u * 23));
    const lift = 0.55 + 0.45 * Math.sin(u * 37 + 1.3) * Math.sin(u * 11); // weight shifting
    // thin film under the streaks
    m.globalAlpha = 0.42 * blood * Math.max(0.5, lift);
    m.beginPath();
    m.ellipse(p.x, p.z, half, 2, Math.atan2(nz, nx), 0, Math.PI * 2);
    m.fill();
    for (const s of streak) {
      const on = (Math.sin(i * s.f * 6 + s.ph) * 0.6 + Math.sin(i * s.f * 2.3 + s.ph * 2) * 0.4) * 0.5 + 0.5;
      if (on < 0.25 + u * 0.4) continue; // skips get longer as it dries out
      const w = (1.5 + 5 * s.k * s.k) * (1 - 0.4 * u);
      const o = s.off * half + Math.sin(i * 0.02 + s.ph) * 3;
      m.globalAlpha = Math.min(1, blood * (0.4 + 0.6 * s.k) * lift);
      m.beginPath();
      m.ellipse(p.x + nx * o, p.z + nz * o, w, 3.5, Math.atan2(T.z, T.x) + Math.PI / 2, 0, Math.PI * 2);
      m.fill();
    }
  }
  // the heavy start where it was pulled out of the pool, and drops shed along the sides
  m.globalAlpha = 0.85;
  for (let k = 0; k < 6; k++) {
    const p = path.getPointAt(r() * 0.06);
    m.beginPath();
    m.ellipse(p.x + (r() - 0.5) * 40, p.z + (r() - 0.5) * 50, 40 + r() * 50, 25 + r() * 35, r() * 3, 0, Math.PI * 2);
    m.fill();
  }
  for (let k = 0; k < 18; k++) {
    const u = r() ** 1.4;
    const p = path.getPointAt(u);
    path.getTangentAt(u, T);
    const side = (r() < 0.5 ? -1 : 1) * PPM * (0.17 + r() * 0.12);
    const rad = 2 + r() * 6 * (1 - u);
    m.globalAlpha = 0.6 + r() * 0.4;
    m.beginPath();
    m.ellipse(p.x - T.z * side, p.z + T.x * side, rad * (1 + r()), rad, r() * 3, 0, Math.PI * 2);
    m.fill();
  }
  m.globalAlpha = 1;
  // soften the hard stamp edges a little
  const sc = document.createElement('canvas');
  sc.width = W;
  sc.height = H;
  const sx = sc.getContext('2d')!;
  sx.filter = 'blur(1.2px)';
  sx.drawImage(mc, 0, 0);
  const A = sx.getImageData(0, 0, W, H).data;
  const big = noiseField(W, H, 60, r);
  const fine = noiseField(W, H, 4, r);
  const out = sx.createImageData(W, H);
  for (let i = 0, q = 0; i < W * H; i++, q += 4) {
    const a = A[q + 3] / 255;
    // thick parts stay dark and wet; thin smear dries lighter and browner.
    // Brighter and redder than life: the CCTV pass takes most of the colour.
    const thick = Math.min(1, a * 1.3);
    const dry = Math.min(1, Math.max(0, 0.35 + 0.35 * big[i] - 0.3 * thick));
    out.data[q] = 96 - 50 * thick + 30 * dry + 10 * fine[i];
    out.data[q + 1] = 12 + 10 * dry;
    out.data[q + 2] = 9 + 6 * dry;
    out.data[q + 3] = 255 * Math.min(1, a * (0.9 + 0.2 * fine[i]));
  }
  sx.putImageData(out, 0, 0);
  const map = L.track(new THREE.CanvasTexture(sc));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mat = L.mat({ map, transparent: true, depthWrite: false, roughness: 0.4, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 });
  const mesh = new THREE.Mesh(L.track(new THREE.PlaneGeometry(x1 - x0, z1 - z0)), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set((x0 + x1) / 2, 0.0035, (z0 + z1) / 2);
  mesh.receiveShadow = true;
  mesh.userData.noRay = true;
  return mesh;
}

/**
 * Marks a code-built prop group as replaceable by the Blender model PROP_<id> in props_ch01.glb.
 * skins: canvas textures for that model's SKIN_<key> picture planes. glow: the picture also lights itself.
 */
export function tagProp(g: THREE.Group, id: string, skins: Record<string, THREE.Texture>, glow = false): void {
  g.userData.propId = id;
  g.userData.skins = skins;
  g.userData.skinGlow = glow;
}

/**
 * Puts the Blender version of every tagged prop under `roots` into place: the code-built children are
 * hidden, a clone of PROP_<id> is added in their frame, and its SKIN_* planes get the prop's textures.
 */
export function swapInProps(L: LevelBuilder, model: THREE.Object3D, roots: THREE.Object3D[]): void {
  model.visible = false;
  const tagged: THREE.Group[] = [];
  for (const r of roots) r.traverse((o) => {
    if (o.userData.propId) tagged.push(o as THREE.Group);
  });
  for (const g of tagged) {
    const src = model.getObjectByName('PROP_' + g.userData.propId);
    if (!src) {
      console.warn('[props] no PROP_' + g.userData.propId + ' in the model');
      continue;
    }
    const clone = src.clone(true);
    clone.position.set(0, 0, 0);
    clone.visible = true;
    const skins = g.userData.skins as Record<string, THREE.Texture>;
    clone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.name.startsWith('SKIN_')) return;
      // Blender suffixes repeated names (.001) and the loader drops the dot: "SKIN_news_front001"
      const base = skins[m.name.slice(5).replace(/(\.\d+|\d{3})$/, '')];
      if (!base) return;
      // glTF planes are UV-mapped with v running down the image, so the canvas is used unflipped
      const tex = L.track(base.clone());
      tex.flipY = false;
      tex.needsUpdate = true;
      m.material = g.userData.skinGlow
        ? L.mat({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.2 })
        : L.mat({ map: tex, roughness: 0.6 });
    });
    for (const c of g.children) c.visible = false;
    g.add(clone);
  }
}

/** inHand: the copy lifted in the inspect view, card only (no wallet) so its back can be seen. */
export function makeIdCard(L: LevelBuilder, inHand = false): THREE.Group {
  const g = new THREE.Group();
  const leather = L.mat({ color: 0x1f1813, roughness: 0.8 });
  const wallet = new THREE.Mesh(L.track(new THREE.BoxGeometry(0.11, 0.012, 0.09)), leather);
  if (!inHand) g.add(wallet);
  const tex = canvasTex(L, 512, 320, (c) => {
    c.fillStyle = '#d9d6cc';
    c.fillRect(0, 0, 512, 320);
    c.fillStyle = '#2d4b4a';
    c.fillRect(0, 0, 512, 64);
    c.fillStyle = '#e8e6de';
    c.font = `600 30px ${MONO}`;
    c.fillText('GRAVEHILL MILL — SECURITY', 22, 43);
    // photo box: his portrait (the opening's E-03 print), the face scratched through like the framed photo's
    // middle face (2026-12-14, user request; it used to be a grey blur that read as nothing)
    c.fillStyle = '#7d7f7a';
    c.fillRect(24, 88, 150, 190);
    if (idImg) {
      // the square portrait cut to the box's 150:190, head and shoulders
      const sh = idImg.naturalHeight * 0.9;
      const sw = sh * (150 / 190);
      c.drawImage(idImg, (idImg.naturalWidth - sw) / 2, idImg.naturalHeight * 0.04, sw, sh, 24, 88, 150, 190);
    }
    c.save();
    c.beginPath();
    c.rect(24, 88, 150, 190);
    c.clip();
    scratchFace(c, rng(37), 99, 158, 44, 56, 512);
    c.restore();
    c.fillStyle = '#1b1b1b';
    c.font = `600 40px ${SERIF}`;
    c.fillText(KO() ? '네이선 콜' : 'NATHAN COLE', 200, 130);
    c.font = `400 22px ${MONO}`;
    c.fillText('DOB 1985-09-02', 200, 178);
    c.fillText(KO() ? '야간 경비' : 'NIGHT SECURITY', 200, 212);
    c.fillText('ISSUED 2021-11-03', 200, 246);
    c.fillText('No. 0417-NC', 200, 280);
  });
  const card = new THREE.Mesh(L.track(new THREE.BoxGeometry(0.086, 0.0015, 0.054)), L.mat({ map: tex, roughness: 0.5 }));
  if (!inHand) {
    card.position.set(0.006, 0.0075, 0.002);
    card.rotation.y = 0.12;
  }
  g.add(card);
  tagProp(g, inHand ? 'idcard_hand' : 'idcard', { idcard_front: tex });
  return g;
}

export function makePhone(L: LevelBuilder): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(L.track(new THREE.BoxGeometry(0.075, 0.009, 0.155)), L.mat({ color: 0x111314, roughness: 0.35, metalness: 0.4 }));
  g.add(body);
  // screen: a generic home screen (clock, camera hole, app tiles, dock) as on modern handsets.
  // It is the wallpaper seen while the phone is on the table; the close-up uses the live UI.
  const tex = canvasTex(L, 360, 740, (c) => {
    const grad = c.createLinearGradient(0, 0, 360, 740);
    grad.addColorStop(0, '#1b4a45');
    grad.addColorStop(0.55, '#0d1f22');
    grad.addColorStop(1, '#07100f');
    c.fillStyle = grad;
    c.fillRect(0, 0, 360, 740);
    c.fillStyle = '#000';
    c.beginPath();
    c.arc(180, 22, 7, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#9fb7b4';
    c.font = `500 24px ${MONO}`;
    c.fillText('04:52', 24, 56);
    c.fillStyle = 'rgba(255,255,255,0.16)';
    c.beginPath();
    c.roundRect(20, 80, 320, 40, 20);
    c.fill();
    const tiles = [
      [0, 0], [1, 0], [2, 0], [3, 0],
      [0, 1], [1, 1],
    ];
    for (const [i, j] of tiles) {
      const x = 30 + i * 80;
      const y = 170 + j * 130;
      c.fillStyle = 'rgba(40,70,68,0.95)';
      c.beginPath();
      c.roundRect(x, y, 60, 60, 14);
      c.fill();
    }
    c.fillStyle = 'rgba(255,255,255,0.14)';
    c.beginPath();
    c.roundRect(20, 600, 320, 96, 26);
    c.fill();
    for (let i = 0; i < 4; i++) {
      c.fillStyle = 'rgba(40,70,68,0.95)';
      c.beginPath();
      c.roundRect(44 + i * 78, 618, 56, 56, 14);
      c.fill();
    }
  });
  const screen = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.068, 0.142)), L.mat({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.2 }));
  screen.rotation.x = -Math.PI / 2;
  screen.position.y = 0.0047;
  g.add(screen);
  tagProp(g, 'phone', { phone_screen: tex }, true);
  return g;
}

// ---------------------------------------------------------------- the framed photo
/**
 * The photo in the frame is a real image (src/assets/photo): three men in front of the West Tenements,
 * winter 2021. Victim on the left, a normal face on the right. The middle face is scratched out HERE in
 * code, the same way every time, so the evidence never depends on how the picture was generated.
 * Call preloadPhoto() before building the level so the texture can be drawn at once.
 */
let photoImg: HTMLImageElement | null = null;
let idImg: HTMLImageElement | null = null;
function loadPicture(url: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null); // no picture: a blank, faded print
    im.src = url;
  });
}
/** The framed photo and the ID card's portrait, both drawn into textures as the level is built. */
export async function preloadPhoto(): Promise<void> {
  if (photoImg && idImg) return;
  [photoImg, idImg] = await Promise.all([photoImg ?? loadPicture(photoUrl), idImg ?? loadPicture(idPortraitUrl)]);
}

/** The middle man's face in the photo, in 0..1 of the image (measured on the picture). */
const PHOTO_FACE = { x: 0.505, y: 0.292, rx: 0.048, ry: 0.058 };

function drawPhotoPrint(c: CanvasRenderingContext2D, W: number, H: number): void {
  const r = rng(101);
  // print paper, with a thin white border like a lab snapshot
  c.fillStyle = '#e9e6dc';
  c.fillRect(0, 0, W, H);
  const b = Math.round(W * 0.018);
  if (photoImg) c.drawImage(photoImg, b, b, W - b * 2, H - b * 2);
  else {
    c.fillStyle = '#8d918c';
    c.fillRect(b, b, W - b * 2, H - b * 2);
  }
  const iw = W - b * 2;
  const ih = H - b * 2;
  // age: a warm, faded cast and slightly lifted blacks
  c.fillStyle = 'rgba(150,120,70,0.10)';
  c.fillRect(b, b, iw, ih);
  c.fillStyle = 'rgba(235,228,210,0.06)';
  c.fillRect(b, b, iw, ih);
  // the middle face, scratched through again and again with something sharp: fine bright gouges where
  // the emulsion came off down to the paper, crossing every way, densest over the eyes and mouth
  const fx = b + PHOTO_FACE.x * iw;
  const fy = b + PHOTO_FACE.y * ih;
  const rx = PHOTO_FACE.rx * iw;
  const ry = PHOTO_FACE.ry * ih;
  scratchFace(c, r, fx, fy, rx, ry, W);
  // print surface: grain, a soft crease from the corner, a little edge wear
  printSurface(c, r, W, H);
}

/**
 * A face scratched through again and again with something sharp: fine bright gouges where the emulsion came off
 * down to the paper, crossing every way, a raw torn patch over the features. Used on the framed photo's middle
 * face and on the victim's ID photo. `W` is the canvas width (stroke weight follows it).
 */
function scratchFace(c: CanvasRenderingContext2D, r: () => number, fx: number, fy: number, rx: number, ry: number, W: number): void {
  c.save();
  // the blade stays on the face: strokes overshoot a little, never up into the wall behind
  c.beginPath();
  c.ellipse(fx, fy, rx * 1.3, ry * 1.25, 0, 0, Math.PI * 2);
  c.clip();
  c.lineCap = 'round';
  for (let i = 0; i < 140; i++) {
    const a = (r() - 0.5) * 2;
    const x0 = fx + (r() - 0.5) * rx * 2;
    const y0 = fy + (r() - 0.5) * ry * 2;
    const len = (0.3 + r() * 0.7) * rx;
    const ang = (i % 3 === 0 ? 1.2 : -0.6) + a * 0.9;
    c.strokeStyle = r() < 0.75 ? `rgba(238,234,222,${0.55 + r() * 0.4})` : `rgba(30,26,24,${0.3 + r() * 0.3})`;
    c.lineWidth = 0.6 + r() * (W / 640) * 1.6;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    c.stroke();
  }
  // the deepest gouges leave a raw, torn patch over the features
  for (let i = 0; i < 18; i++) {
    c.fillStyle = `rgba(226,220,204,${0.35 + r() * 0.35})`;
    c.beginPath();
    c.ellipse(fx + (r() - 0.5) * rx * 1.1, fy + (r() - 0.3) * ry * 1.1, rx * (0.08 + r() * 0.18), ry * (0.04 + r() * 0.08), r() * Math.PI, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

function printSurface(c: CanvasRenderingContext2D, r: () => number, W: number, H: number): void {
  const img = c.getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * 14;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  c.putImageData(img, 0, 0);
  c.strokeStyle = 'rgba(255,255,250,0.10)';
  c.lineWidth = W * 0.004;
  c.beginPath();
  c.moveTo(W * 0.78, 0);
  c.quadraticCurveTo(W * 0.86, H * 0.2, W, H * 0.3);
  c.stroke();
  const vig = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(40,30,20,0.22)');
  c.fillStyle = vig;
  c.fillRect(0, 0, W, H);
}

export function makePhoto(L: LevelBuilder): THREE.Group {
  const g = new THREE.Group();
  const frameMat = L.mat({ color: 0x2a211a, roughness: 0.7 });
  const fw = 0.24;
  const fh = 0.18;
  // the print is its own mesh (pic); the frame (back, stand) and the glass are separate meshes
  const tex = canvasTex(L, 1024, 768, (c) => drawPhotoPrint(c, 1024, 768));
  tex.anisotropy = 4;
  const back = new THREE.Mesh(L.track(new THREE.BoxGeometry(fw + 0.03, fh + 0.03, 0.012)), frameMat);
  g.add(back);
  // glossy lab print: low roughness, a little sheen
  const pic = new THREE.Mesh(L.track(new THREE.PlaneGeometry(fw, fh)), L.mat({ map: tex, roughness: 0.32, metalness: 0.02 }));
  pic.position.z = 0.0065;
  g.add(pic);
  const glass = new THREE.Mesh(L.track(new THREE.PlaneGeometry(fw, fh)), L.mat({ color: 0xffffff, transparent: true, opacity: 0.06, roughness: 0.05, metalness: 0.2 }));
  glass.position.z = 0.0075;
  g.add(glass);
  // back board: the pencil note the evidence text quotes ("West apartments, winter 2021")
  // in a hand, not type (2026-12-21): Caveat for the Latin, Nanum Pen Script for Korean; drawn again once the fonts
  // are in, as the canvas is first drawn before they may have loaded
  const drawNote = (c: CanvasRenderingContext2D) => {
    c.fillStyle = '#b9ab90';
    c.fillRect(0, 0, 512, 384);
    c.fillStyle = '#3b3328';
    c.font = `400 ${KO() ? 54 : 58}px ${HAND}`;
    c.save();
    c.translate(60, 150);
    c.rotate(-0.04);
    c.fillText(KO() ? '웨스트 공동주택,' : 'West Tenements,', 0, 0);
    c.fillText(KO() ? '2021년 겨울' : 'winter 2021', 14, 64);
    c.restore();
  };
  const noteTex = canvasTex(L, 512, 384, drawNote);
  void document.fonts.load(`400 58px ${HAND}`, KO() ? '웨스트' : 'West').then(() => {
    drawNote((noteTex.image as HTMLCanvasElement).getContext('2d')!);
    noteTex.needsUpdate = true;
  });
  const note = new THREE.Mesh(L.track(new THREE.PlaneGeometry(fw, fh)), L.mat({ map: noteTex, roughness: 0.9 }));
  note.position.z = -0.0065;
  note.rotation.y = Math.PI;
  g.add(note);
  // stand
  const stand = new THREE.Mesh(L.track(new THREE.BoxGeometry(0.03, fh * 0.8, 0.006)), frameMat);
  stand.position.set(0, -0.02, -0.04);
  stand.rotation.x = -0.35;
  g.add(stand);
  tagProp(g, 'photo', { photo_front: tex, photo_back: noteTex });
  return g;
}

export function makeCups(L: LevelBuilder): THREE.Group {
  const g = new THREE.Group();
  const ceramic = L.mat({ color: 0xcfccc2, roughness: 0.35 });
  const ceramic2 = L.mat({ color: 0x5d6b69, roughness: 0.35 });
  const cupGeo = L.track(new THREE.CylinderGeometry(0.042, 0.036, 0.095, 24, 1, true));
  const baseGeo = L.track(new THREE.CircleGeometry(0.036, 24));
  const handleGeo = L.track(new THREE.TorusGeometry(0.024, 0.006, 8, 16, Math.PI));
  const coffee = L.mat({ color: 0x1a0f0a, roughness: 0.15 });
  const ring = L.mat({ color: 0x2a1a12, roughness: 0.6 });
  const cup = (mat: THREE.Material, full: boolean, x: number, rot: number) => {
    const c = new THREE.Group();
    const wall = new THREE.Mesh(cupGeo, mat);
    (wall.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    c.add(wall);
    const b = new THREE.Mesh(baseGeo, full ? coffee : ring);
    b.rotation.x = -Math.PI / 2;
    b.position.y = full ? 0.03 : -0.044;
    if (full) b.scale.setScalar(1.12);
    c.add(b);
    const hd = new THREE.Mesh(handleGeo, mat);
    hd.position.set(0.045, 0, 0);
    hd.rotation.z = -Math.PI / 2;
    c.add(hd);
    c.position.set(x, 0.0475, 0);
    c.rotation.y = rot;
    g.add(c);
  };
  cup(ceramic, false, -0.07, 0.4);
  cup(ceramic2, true, 0.08, 2.2);
  tagProp(g, 'cups', {});
  return g;
}

export function makeRecorder(L: LevelBuilder): THREE.Group {
  const g = new THREE.Group();
  const shell = L.mat({ color: 0x222424, roughness: 0.55, metalness: 0.2 });
  const body = new THREE.Mesh(L.track(new THREE.BoxGeometry(0.15, 0.035, 0.095)), shell);
  g.add(body);
  // cassette window with a tape inside
  const winTex = canvasTex(L, 256, 160, (c) => {
    c.fillStyle = '#0e1010';
    c.fillRect(0, 0, 256, 160);
    c.fillStyle = '#c9c3b2';
    c.fillRect(20, 20, 216, 120);
    c.fillStyle = '#3a3128';
    c.beginPath();
    c.arc(80, 80, 30, 0, Math.PI * 2);
    c.arc(176, 80, 22, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#c9c3b2';
    c.beginPath();
    c.arc(80, 80, 10, 0, Math.PI * 2);
    c.arc(176, 80, 10, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#222';
    c.font = `500 16px ${MONO}`;
    c.fillText('C-60   02/14', 70, 38);
  });
  const win = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.09, 0.056)), L.mat({ map: winTex, roughness: 0.25 }));
  win.rotation.x = -Math.PI / 2;
  win.position.set(-0.015, 0.0177, 0);
  g.add(win);
  const keyMat = L.mat({ color: 0x8b8f8c, roughness: 0.4, metalness: 0.6 });
  const keyGeo = L.track(new THREE.BoxGeometry(0.014, 0.008, 0.022));
  for (let i = 0; i < 4; i++) {
    const k = new THREE.Mesh(keyGeo, i === 1 ? L.mat({ color: 0x7c1f1f, roughness: 0.5 }) : keyMat);
    k.position.set(0.045 + (i % 2) * 0.018, 0.02, -0.03 + Math.floor(i / 2) * 0.025);
    g.add(k);
  }
  const grill = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.018, 0.018, 0.002, 20)), L.mat({ color: 0x0b0b0b, roughness: 0.9 }));
  grill.position.set(0.054, 0.0185, 0.03);
  g.add(grill);
  tagProp(g, 'recorder', { recorder_window: winTex });
  return g;
}

export function calendarTex(L: LevelBuilder): THREE.CanvasTexture {
  return canvasTex(L, 512, 680, (c) => {
    c.fillStyle = '#d8d4c8';
    c.fillRect(0, 0, 512, 680);
    // photo top half: a grey harbour
    const g = c.createLinearGradient(0, 0, 0, 300);
    g.addColorStop(0, '#8b9796');
    g.addColorStop(1, '#4b5554');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 300);
    c.fillStyle = '#2b2f2e';
    c.fillRect(0, 230, 512, 70);
    c.fillStyle = '#1d1d1d';
    c.font = `600 42px ${SERIF}`;
    c.fillText(KO() ? '2월' : 'FEBRUARY', 28, 352);
    c.font = `500 18px ${MONO}`;
    c.fillText('2026', 420, 352);
    const days = KO() ? ['일', '월', '화', '수', '목', '금', '토'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    c.font = `500 18px ${MONO}`;
    days.forEach((d, i) => c.fillText(d, 36 + i * 66, 392));
    c.font = `400 24px ${MONO}`;
    for (let d = 1; d <= 28; d++) {
      const i = d - 1; // Feb 1 2026 is a Sunday
      const x = 30 + (i % 7) * 66;
      const y = 432 + Math.floor(i / 7) * 56;
      c.fillStyle = '#2a2a2a';
      c.fillText(String(d), x, y);
      if (d === 14) {
        c.strokeStyle = '#7c1f1f';
        c.lineWidth = 3;
        c.beginPath();
        c.ellipse(x + 14, y - 8, 30, 22, -0.1, 0, Math.PI * 2);
        c.stroke();
        c.fillStyle = '#7c1f1f';
        c.font = `600 18px ${MONO}`;
        c.fillText('4:12', x - 6, y + 22);
        c.font = `400 24px ${MONO}`;
      }
    }
  });
}

/** Numbered yellow evidence tent (forensics already marked the scene). */
export function makeMarker(L: LevelBuilder, n: number): THREE.Mesh {
  const tex = canvasTex(L, 128, 128, (c) => {
    c.fillStyle = '#c6a22a';
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#111';
    c.font = `700 72px ${MONO}`;
    c.textAlign = 'center';
    c.fillText(String(n), 64, 92);
  });
  const geo = L.track(new THREE.CylinderGeometry(0.0, 0.07, 0.09, 3, 1));
  const m = new THREE.Mesh(geo, L.mat({ map: tex, roughness: 0.6 }));
  m.castShadow = true;
  return m;
}

/** One repeat of police tape (0.9 m): black edge bands, bold lettering, a little grime. */
export function tapeTex(L: LevelBuilder): THREE.CanvasTexture {
  const tex = canvasTex(
    L,
    1024,
    80,
    (c) => {
      // brighter and more saturated than real tape: the CCTV pass bleaches it
      c.fillStyle = '#ffc800';
      c.fillRect(0, 0, 1024, 80);
      c.fillStyle = '#0d0d0b';
      c.fillRect(0, 0, 1024, 7);
      c.fillRect(0, 73, 1024, 7);
      c.font = `800 40px "Arial Black", Impact, ${MONO}`;
      c.textBaseline = 'middle';
      c.fillText('POLICE LINE', 24, 41);
      c.fillText('DO NOT CROSS', 24 + c.measureText('POLICE LINE').width + 70, 41);
      // dirt and creases: darker smudges, lighter stretch marks across the width
      const r = rng(5);
      for (let i = 0; i < 90; i++) {
        c.globalAlpha = 0.05 + r() * 0.08;
        c.fillStyle = r() < 0.7 ? '#3a2e10' : '#fff6c0';
        c.fillRect(r() * 1024, 0, 1 + r() * 4, 80);
      }
      c.globalAlpha = 1;
    },
    [1, 1],
  );
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Police tape as a real ribbon through the given points (Catmull-Rom), 7.5 cm
 * wide, its face turned toward `face` and twisting along the way. `torn` cuts
 * the far end ragged.
 */
export function makeTape(
  L: LevelBuilder,
  mat: THREE.Material,
  pts: THREE.Vector3[],
  face: THREE.Vector3,
  opts: { twist?: number; torn?: boolean; width?: number } = {},
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const len = curve.getLength();
  const n = Math.max(8, Math.ceil(len / 0.03));
  const hw = (opts.width ?? 0.075) / 2;
  const twist = opts.twist ?? 0;
  const r = rng(Math.round(len * 1000));
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const T = new THREE.Vector3();
  const S = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const p = curve.getPointAt(u);
    curve.getTangentAt(u, T);
    S.crossVectors(T, face).normalize();
    if (S.lengthSq() < 1e-6) S.set(0, 1, 0);
    S.applyAxisAngle(T, Math.sin(u * Math.PI * 1.3 + len) * twist);
    let ea = 0;
    let eb = 0;
    if (opts.torn && i === n) {
      ea = (r() - 0.2) * 0.04; // ragged: the two edges tore at different lengths
      eb = (r() - 0.8) * 0.04;
    }
    pos.push(p.x + S.x * hw + T.x * ea, p.y + S.y * hw + T.y * ea, p.z + S.z * hw + T.z * ea);
    pos.push(p.x - S.x * hw + T.x * eb, p.y - S.y * hw + T.y * eb, p.z - S.z * hw + T.z * eb);
    const s = (u * len) / 0.9;
    uv.push(s, 1, s, 0);
    if (i < n) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(L.track(geo), mat);
  // no shadow (2026-12-16): the tape hangs across the doorway a hand's width from the eye, and the flashlight
  // (beside the eye) threw it as a long black band across the room, the size of a wall. Thin plastic tape this
  // close gives no shadow worth having; it still takes shadows and is lit as before.
  m.castShadow = false;
  m.userData.noRay = true;
  return m;
}

/** Front page of a folded local paper: masthead, columns of grey text lines, one photo block. Unreadable on purpose. */
export function newsTex(L: LevelBuilder): THREE.CanvasTexture {
  return canvasTex(L, 384, 256, (c) => {
    c.fillStyle = '#e6e1d3';
    c.fillRect(0, 0, 384, 256);
    c.fillStyle = '#1e1e1e';
    c.font = `700 34px ${SERIF}`;
    c.fillText(KO() ? '그레이브힐 일보' : 'GRAVEHILL DAILY', 18, 42);
    c.fillRect(18, 52, 348, 3);
    c.fillStyle = '#7a776e';
    c.fillRect(18, 66, 150, 96);
    c.fillStyle = '#55524b';
    for (let col = 0; col < 2; col++) {
      for (let y = 66; y < 240; y += 9) {
        if (col === 0 && y < 170) continue;
        const x = col === 0 ? 18 : 186;
        c.fillRect(x, y, 160 - ((y * 7) % 30), 3);
      }
    }
  });
}

export function plateTex(L: LevelBuilder, text: string): THREE.CanvasTexture {
  return canvasTex(L, 128, 64, (c) => {
    c.fillStyle = '#8c8676';
    c.fillRect(0, 0, 128, 64);
    c.fillStyle = '#1a1a1a';
    c.font = `600 38px ${MONO}`;
    c.textAlign = 'center';
    c.fillText(text, 64, 46);
  });
}

/** A food item inside the fridge that can be inspected. `id` keys FRIDGE_ITEMS in data.ts. */
export interface FridgeItem {
  id: string;
  mesh: THREE.Mesh;
}

/** A two-door fridge (freezer above, fridge below). Doors swing open on their hinge side. */
export interface Fridge {
  group: THREE.Group;
  /** Inspectable food inside. Only reachable while the doors are open (the closed doors block the ray). */
  items: FridgeItem[];
  /** Interior light: on while the doors are open, if the fridge has power. */
  light: THREE.PointLight;
  /** Mains power: without it the interior light stays dark when the doors open (chapter 1: the flat's breaker is down). */
  setPower(on: boolean): void;
  /** Switches to the Blender model: drives its DOOR_* hinge nodes and uses its ITEM_* meshes. */
  bindModel(root: THREE.Object3D): void;
  /** Opens or closes the doors. Returns true when they are now open. */
  toggle(): boolean;
  /** The door hinge nodes (code doors, or the model's DOOR_* after bindModel): their meshes open and close it too. */
  doors(): THREE.Object3D[];
  /** Advances the door swing and the interior light; call every frame. */
  update(dt: number): void;
}

// about 69 degrees: the door opens only part way, so it stays visible in the room and clear of the wall
// About 80 degrees. The doors stay in the room: see the hinge note in makeFridge.
const FRIDGE_OPEN = 1.4;
const FRIDGE_SPEED = 3.2;

/*
 * Layout (game metres). The fridge stands against the west wall with its front facing +x (the room).
 * The apartment's south wall is at z 7.0 with its inner face near z 6.95, so the body now stops at
 * z 6.86 to leave a gap. The body runs from FZ0 to FZ1 along z and from BX0 (back) to BX1 (front face).
 *
 * Doors sit IN FRONT of the body (x BX1 .. BX1 + DT). Each door hangs on a hinge at its OUTER FRONT
 * corner (x BX1 + DT, z FZ1). Because the pivot is that corner, every other point of the door only
 * moves toward -z (away from the wall) and +x (into the room) as it opens. Nothing can enter the wall.
 */
const BX0 = -8.13;
const BX1 = -7.5;
const FZ0 = 6.3;
const FZ1 = 6.86;
const FH = 1.75;
const DT = 0.05; // door thickness
const W = 0.025; // carcass wall thickness, the same on both sides

export function makeFridge(L: LevelBuilder): Fridge {
  const group = new THREE.Group();
  const white = L.mat({ color: 0x3a3e3d, roughness: 0.35 });
  const inner = L.mat({ color: 0x6a7478, roughness: 0.6 });
  const metal = L.mat({ color: 0x8a8f8e, roughness: 0.3, metalness: 0.8 });
  const shelf = L.mat({ color: 0xa8b2b2, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 });
  L.root.add(group);

  // ---- body: separate meshes, open at the front, walls of equal thickness on both sides
  // the fridge is a big solid object: it stops the flashlight and the beam leaves its shadow behind it (2026-12-15:
  // it was shadow: false, so light passed straight through the body and the open doors). The glass shelves stay
  // out of it: see-through glass casting a solid shadow would be wrong.
  const b = (min: [number, number, number], max: [number, number, number], m: THREE.Material, parent: THREE.Object3D = group) =>
    L.box(min, max, m, { parent, shadow: m !== shelf });
  b([BX0, 0, FZ0], [BX1, FH, FZ0 + W], white); // side, north
  b([BX0, 0, FZ1 - W], [BX1, FH, FZ1], white); // side, south
  b([BX0, 0, FZ0], [BX0 + W, FH, FZ1], inner); // back
  b([BX0, FH - W, FZ0], [BX1, FH, FZ1], white); // top
  b([BX0, 0, FZ0], [BX1, 0.06, FZ1], white); // bottom / kick plate
  b([BX0 + W, 1.18, FZ0 + W], [BX1, 1.22, FZ1 - W], white); // freezer divider
  // inner lining so the inside reads lighter than the outside
  b([BX0 + W, 0.06, FZ0 + W], [BX0 + W + 0.005, FH - W, FZ1 - W], inner);

  // shelves and two drawers inside the body (x stays behind the front face)
  const ix0 = BX0 + W + 0.01;
  const ix1 = BX1 - 0.08; // leaves room for the door bins when closed
  const iz0 = FZ0 + W + 0.005;
  const iz1 = FZ1 - W - 0.005;
  for (const y of [0.5, 0.82, 1.45]) b([ix0, y, iz0], [ix1, y + 0.015, iz1], shelf);
  const drawer = (y0: number, y1: number) => {
    b([ix0, y0, iz0], [ix1, y1, iz1], shelf);
    b([ix1 - 0.01, y1 - 0.04, iz0 + 0.18], [ix1, y1 - 0.02, iz1 - 0.18], metal); // drawer pull
  };
  drawer(0.07, 0.27);
  drawer(0.28, 0.48);

  // ---- food (inspectable) and a few everyday things (decor)
  const items: FridgeItem[] = [];
  const food = (id: string, min: [number, number, number], max: [number, number, number], color: number, rough: number) => {
    const mesh = b(min, max, L.mat({ color, roughness: rough }));
    items.push({ id, mesh });
  };
  food('milk', [-7.95, 0.515, 6.40], [-7.85, 0.75, 6.49], 0xdfe6ea, 0.5); // milk carton
  food('eggs', [-7.92, 0.835, 6.40], [-7.64, 0.875, 6.70], 0xc9b99a, 0.7); // egg tray
  food('cake', [-7.89, 1.465, 6.41], [-7.67, 1.625, 6.63], 0xe9e4da, 0.75); // a whole cake in a white bakery box
  b([-7.785, 1.465, 6.405], [-7.775, 1.63, 6.635], L.mat({ color: 0x9a3a46, roughness: 0.5 })); // ribbon around it
  b([-7.67, 1.53, 6.47], [-7.665, 1.57, 6.53], L.mat({ color: 0xf4f1e8, roughness: 0.9 })); // pick-up sticker
  const deco = (min: [number, number, number], max: [number, number, number], color: number) =>
    b(min, max, L.mat({ color, roughness: 0.6 }));
  deco([-7.78, 0.515, 6.55], [-7.62, 0.6, 6.78], 0x8a6f4e); // food container
  deco([-7.95, 0.835, 6.74], [-7.80, 0.93, 6.82], 0x4e6a5a); // jar
  deco([-7.98, 1.235, 6.40], [-7.70, 1.33, 6.65], 0x9aa7b0); // frozen pack, freezer
  deco([-7.98, 0.10, 6.40], [-7.70, 0.20, 6.75], 0x6f8a4a); // vegetables in the drawer

  // interior light, on while the doors are open
  const light = new THREE.PointLight(0xe8f2f0, 0, 2.2, 2);
  light.position.set(-7.80, 1.4, 6.58);
  group.add(light);
  L.colliders.push({ minX: BX0, maxX: BX1 + DT, minZ: FZ0, maxZ: FZ1 });

  // ---- doors: each a pivot group at its hinge; the door mesh hangs from the pivot
  const dw = FZ1 - FZ0; // door width
  const door = (y0: number, y1: number, doorShelf: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(BX1 + DT, 0, FZ1); // outer front corner on the south side
    group.add(pivot);
    // hinge hardware, visible at the corner
    b([-0.03, y1 - 0.04, -0.03], [0.01, y1 - 0.01, 0.0], metal, pivot);
    b([-0.03, y0 + 0.01, -0.03], [0.01, y0 + 0.04, 0.0], metal, pivot);
    // door panel: local x -DT..0 (closed: x BX1..BX1+DT), local z -dw..0
    b([-DT, y0, -dw], [0, y1, 0], white, pivot);
    b([-DT - 0.002, y0 + 0.02, -dw + 0.02], [-DT, y1 - 0.02, -0.02], inner, pivot); // gasket / inner face
    // handle at the free edge (north), on the outside
    b([0, (y0 + y1) / 2 - 0.2, -dw + 0.04], [0.035, (y0 + y1) / 2 + 0.2, -dw + 0.07], metal, pivot);
    if (doorShelf) {
      // bins on the inside of the door (they fit in the gap in front of the shelves when closed)
      for (const y of [0.35, 0.65, 0.95]) {
        b([-DT - 0.06, y, -dw + 0.05], [-DT, y + 0.015, -0.05], shelf, pivot);
        b([-DT - 0.065, y, -dw + 0.05], [-DT - 0.06, y + 0.07, -0.05], shelf, pivot); // bin lip
      }
      const bottle = (y: number, z0: number, color: number) =>
        b([-DT - 0.055, y + 0.015, z0], [-DT - 0.015, y + 0.2, z0 + 0.06], L.mat({ color, roughness: 0.25 }), pivot);
      bottle(0.35, -0.48, 0x7a4a1c);
      bottle(0.35, -0.36, 0x2f6b44);
      bottle(0.65, -0.30, 0xe9e6dc);
    }
    return pivot;
  };
  let doors: THREE.Object3D[] = [door(1.22, FH, false), door(0.0, 1.18, true)];

  let open = false;
  let angle = 0;
  let lightLevel = 0;
  let powered = true;
  return {
    group,
    items,
    light,
    bindModel(root) {
      const up = root.getObjectByName('DOOR_upper');
      const low = root.getObjectByName('DOOR_lower');
      if (up && low) doors = [up, low];
      else console.warn('[fridge] model has no DOOR_upper / DOOR_lower: doors will not move');
      for (const it of items) {
        const m = root.getObjectByName('ITEM_' + it.id);
        if (m && (m as THREE.Mesh).isMesh) it.mesh = m as THREE.Mesh;
      }
      // the light was built with the code fridge, which the model hides: keep it working
      light.visible = true;
      for (const d of doors) d.rotation.y = -angle;
    },
    toggle() {
      open = !open;
      return open;
    },
    doors() {
      return doors;
    },
    setPower(on) {
      powered = on;
    },
    update(dt) {
      const target = open ? FRIDGE_OPEN : 0;
      const step = FRIDGE_SPEED * dt;
      if (angle !== target) {
        angle = Math.abs(target - angle) <= step ? target : angle + Math.sign(target - angle) * step;
        // negative turn: the free edge (north) swings out into the room (+x)
        for (const d of doors) d.rotation.y = -angle;
      }
      // behind shut doors the food is not drawn (2026-12-28, less lag)
      if (items.length && items[0].mesh.visible !== angle > 0) for (const it of items) it.mesh.visible = angle > 0;
      const lit = open && powered ? 2.4 : 0;
      lightLevel += (lit - lightLevel) * Math.min(1, dt * 8);
      light.intensity = lightLevel;
    },
  };
}
