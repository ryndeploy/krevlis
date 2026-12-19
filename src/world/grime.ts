/**
 * Worn, cold-street textures drawn on canvases at build time (design v2.7 extras): nothing here should look new.
 * Each is seeded, so the street looks the same every time it is built.
 *
 *  - rust steel for the recycling bays' dividers, plastic for the bins (one colour per bay, grime and scratches),
 *  - a crossing's white bars, half worn away, a skin of snow over them,
 *  - a snow drift along a kerb (white with a ragged, transparent edge), stains for a concrete floor,
 *  - a tyre's tread, and the snow and mud thrown up along a car's lower body.
 */
import * as THREE from 'three';
import type { LevelBuilder } from '../game/level';
import { canvasTex } from './kit';

/** A small seeded random (mulberry32): the same street every build. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Soft blots of a colour, many sizes: the base of every dirty surface here. */
function blots(c: CanvasRenderingContext2D, w: number, h: number, r: () => number, n: number, rgb: string, a0: number, a1: number, s0: number, s1: number): void {
  for (let i = 0; i < n; i++) {
    const x = r() * w;
    const y = r() * h;
    const s = s0 + r() * (s1 - s0);
    const g = c.createRadialGradient(x, y, 0, x, y, s);
    const a = a0 + r() * (a1 - a0);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    c.fillRect(x - s, y - s, s * 2, s * 2);
  }
}

/** Streaks running down from the top: rain and melt down a wall or a bin. */
function streaks(c: CanvasRenderingContext2D, w: number, h: number, r: () => number, n: number, rgb: string, a: number): void {
  for (let i = 0; i < n; i++) {
    const x = r() * w;
    const len = h * (0.2 + r() * 0.8);
    const g = c.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, `rgba(${rgb},${a * (0.4 + r() * 0.6)})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    c.fillRect(x, 0, 1 + r() * 3, len);
  }
}

function wrap(t: THREE.Texture): THREE.Texture {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Rusted sheet steel: grey-brown, orange bloom at the bottom and round bolt lines, streaks down. */
export function rustTex(L: LevelBuilder, seed = 11): THREE.CanvasTexture {
  const r = rng(seed);
  return wrap(
    canvasTex(L, 512, 512, (c) => {
      c.fillStyle = '#5a554f';
      c.fillRect(0, 0, 512, 512);
      blots(c, 512, 512, r, 260, '70,62,54', 0.15, 0.4, 8, 60);
      blots(c, 512, 512, r, 140, '122,70,34', 0.2, 0.55, 6, 40);
      // the bottom rots first
      const g = c.createLinearGradient(0, 330, 0, 512);
      g.addColorStop(0, 'rgba(110,58,26,0)');
      g.addColorStop(1, 'rgba(110,58,26,0.7)');
      c.fillStyle = g;
      c.fillRect(0, 330, 512, 182);
      streaks(c, 512, 512, r, 90, '96,52,24', 0.45);
      // seams and bolts
      c.fillStyle = 'rgba(30,26,22,0.6)';
      for (const x of [0, 256]) c.fillRect(x, 0, 3, 512);
      for (let y = 24; y < 512; y += 96)
        for (const x of [12, 244, 268, 500]) {
          c.beginPath();
          c.arc(x, y, 3, 0, Math.PI * 2);
          c.fill();
        }
    }),
  ) as THREE.CanvasTexture;
}

/** Moulded plastic of one colour, scuffed pale where hands and lids rub, grime down from the lid, scratches. */
export function plasticTex(L: LevelBuilder, hex: number, seed: number): THREE.CanvasTexture {
  const r = rng(seed);
  const col = new THREE.Color(hex);
  const base = `rgb(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)})`;
  return canvasTex(L, 256, 256, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 256, 256);
    // moulded ribs
    c.fillStyle = 'rgba(0,0,0,0.16)';
    for (let x = 20; x < 256; x += 54) c.fillRect(x, 30, 6, 210);
    blots(c, 256, 256, r, 60, '25,24,20', 0.1, 0.35, 6, 30);
    streaks(c, 256, 256, r, 40, '20,18,14', 0.5);
    // a grubby band along the bottom, splashed from the ground
    const g = c.createLinearGradient(0, 190, 0, 256);
    g.addColorStop(0, 'rgba(40,36,30,0)');
    g.addColorStop(1, 'rgba(40,36,30,0.75)');
    c.fillStyle = g;
    c.fillRect(0, 190, 256, 66);
    // scratches: thin pale lines
    c.strokeStyle = 'rgba(220,215,200,0.35)';
    c.lineWidth = 1;
    for (let i = 0; i < 45; i++) {
      const x = r() * 256;
      const y = r() * 256;
      const a = r() * Math.PI;
      const l = 6 + r() * 26;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      c.stroke();
    }
  });
}

/** Stains on a concrete pad: dark wet patches, a rust ring or two, leaked bin juice. Transparent between. */
export function stainTex(L: LevelBuilder, seed = 23): THREE.CanvasTexture {
  const r = rng(seed);
  return canvasTex(L, 512, 512, (c) => {
    c.clearRect(0, 0, 512, 512);
    blots(c, 512, 512, r, 40, '18,16,12', 0.25, 0.6, 20, 90);
    blots(c, 512, 512, r, 16, '70,44,20', 0.2, 0.45, 10, 40);
    c.strokeStyle = 'rgba(60,36,18,0.35)';
    c.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.arc(80 + r() * 350, 80 + r() * 350, 20 + r() * 20, 0, Math.PI * 2);
      c.stroke();
    }
  });
}

/**
 * A crossing's bars, for a plane laid over the road: across the texture's u run the bars, v runs along them.
 * White paint worn through in patches and along the wheel tracks, grey with dirt, a thin skin of snow over it all.
 */
export function crossingTex(L: LevelBuilder, bars: number, seed = 31): THREE.CanvasTexture {
  const r = rng(seed);
  const W = 1024;
  const H = 1024;
  return canvasTex(L, W, H, (c) => {
    c.clearRect(0, 0, W, H);
    const pitch = W / bars;
    for (let i = 0; i < bars; i++) {
      c.fillStyle = 'rgba(214,212,200,0.9)';
      c.fillRect(i * pitch + pitch * 0.25, 0, pitch * 0.5, H);
    }
    // wear: cut the paint away in blots, heavier along the two wheel tracks
    c.globalCompositeOperation = 'destination-out';
    blots(c, W, H, r, 320, '0,0,0', 0.4, 0.95, 4, 34);
    for (const v of [0.3, 0.7]) {
      const y = v * H;
      for (let i = 0; i < 160; i++) {
        const s = 6 + r() * 30;
        const x = r() * W;
        const yy = y + (r() - 0.5) * H * 0.18;
        const g = c.createRadialGradient(x, yy, 0, x, yy, s);
        g.addColorStop(0, 'rgba(0,0,0,0.9)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.fillRect(x - s, yy - s, s * 2, s * 2);
      }
    }
    // dirt over what is left
    c.globalCompositeOperation = 'source-atop';
    blots(c, W, H, r, 200, '90,88,80', 0.2, 0.5, 6, 40);
    // a thin skin of snow over road and bars alike, thicker at the ends away from the tracks
    c.globalCompositeOperation = 'source-over';
    blots(c, W, H, r, 260, '200,204,206', 0.05, 0.22, 10, 60);
    for (const y of [0, H]) {
      const g = c.createLinearGradient(0, y, 0, y === 0 ? 110 : H - 110);
      g.addColorStop(0, 'rgba(196,200,202,0.55)');
      g.addColorStop(1, 'rgba(196,200,202,0)');
      c.fillStyle = g;
      c.fillRect(0, y === 0 ? 0 : H - 110, W, 110);
    }
  });
}

/** Snow banked along a kerb: solid at v = 0 (against the kerb), thinning to a ragged, grey-edged nothing at v = 1. */
export function driftTex(L: LevelBuilder, seed = 41): THREE.CanvasTexture {
  const r = rng(seed);
  const W = 1024;
  const H = 128;
  const t = canvasTex(L, W, H, (c) => {
    c.clearRect(0, 0, W, H);
    // the edge line wanders
    let e = 0.55;
    for (let x = 0; x < W; x += 4) {
      e = Math.min(0.92, Math.max(0.25, e + (r() - 0.5) * 0.08));
      const g = c.createLinearGradient(0, 0, 0, H * e);
      g.addColorStop(0, 'rgba(206,210,212,1)');
      g.addColorStop(0.7, 'rgba(176,180,182,0.9)');
      g.addColorStop(1, 'rgba(120,122,122,0)');
      c.fillStyle = g;
      c.fillRect(x, 0, 4, H * e);
    }
    // slush: grey dirt sprayed onto it from the road
    blots(c, W, H, r, 220, '96,96,92', 0.15, 0.45, 2, 12);
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** A tyre's tread for a cylinder's side (u round the wheel, v across it): blocks, a centre groove, worn grey. */
export function treadTex(L: LevelBuilder): THREE.CanvasTexture {
  const r = rng(53);
  const t = canvasTex(L, 512, 64, (c) => {
    c.fillStyle = '#161616';
    c.fillRect(0, 0, 512, 64);
    c.fillStyle = '#070707';
    // the centre groove and two side grooves
    for (const y of [14, 30, 46]) c.fillRect(0, y, 512, 4);
    // cross-cuts, staggered
    for (let x = 0; x < 512; x += 16) {
      c.fillRect(x, 0, 3, 14);
      c.fillRect(x + 8, 18, 3, 12);
      c.fillRect(x, 34, 3, 12);
      c.fillRect(x + 8, 50, 3, 14);
    }
    // packed snow in the grooves here and there
    blots(c, 512, 64, r, 60, '150,152,150', 0.15, 0.4, 2, 8);
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/**
 * The muck a car throws up on itself in a snowy street: along the bottom of the sides (v = 0 the sill), brown-grey
 * spray fading upward, thicker behind each wheel, salt-white crust at the very bottom. Transparent above.
 */
export function muckTex(L: LevelBuilder, seed = 61): THREE.CanvasTexture {
  const r = rng(seed);
  const W = 1024;
  const H = 256;
  return canvasTex(L, W, H, (c) => {
    c.clearRect(0, 0, W, H);
    const g = c.createLinearGradient(0, H, 0, 0);
    g.addColorStop(0, 'rgba(70,62,50,0.85)');
    g.addColorStop(0.45, 'rgba(70,62,50,0.25)');
    g.addColorStop(1, 'rgba(70,62,50,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    // the spray: fans of small drops thrown inward from the wheels at either end
    for (const wx of [0.03, 0.97])
      for (let i = 0; i < 700; i++) {
        const a = Math.PI * (0.55 + r() * 0.4);
        const d = r() * r() * 260;
        const x = wx * W + Math.cos(a) * d * (wx < 0.5 ? -1 : 1);
        const y = H - 20 - Math.sin(a) * d * 0.6;
        c.fillStyle = `rgba(${60 + r() * 30},${54 + r() * 24},${44 + r() * 20},${0.3 + r() * 0.5})`;
        c.fillRect(x, y, 1 + r() * 3, 1 + r() * 3);
      }
    // salt and snow crusted along the bottom edge
    for (let x = 0; x < W; x += 3) {
      const h = 6 + r() * 22;
      c.fillStyle = `rgba(196,198,194,${0.4 + r() * 0.45})`;
      c.fillRect(x, H - h, 3, h);
    }
  });
}
