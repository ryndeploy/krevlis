/**
 * Worn, cold-street textures drawn on canvases at build time (design v2.7 extras): nothing here should look new.
 * The pictures were generated for this street (sprite-gen, codex) into assets/street; the stains are still drawn
 * here on a seeded canvas, so the street looks the same every time it is built.
 *
 *  - rust steel for the recycling bays' dividers, plastic for the bins (one colour per bay, grime and scratches),
 *  - a crossing's white bars, half worn away, a skin of snow over them,
 *  - a snow drift along a kerb (white with a ragged, transparent edge), stains for a concrete floor,
 *  - a tyre's tread, and the snow and mud thrown up along a car's lower body.
 */
import * as THREE from 'three';
import type { LevelBuilder } from '../game/level';
import { canvasTex } from './kit';
import { textures } from '../game/textures';
import rustUrl from '../assets/street/rust.jpg';
import plasticUrl from '../assets/street/plastic.jpg';
import treadUrl from '../assets/street/tread.jpg';
import driftUrl from '../assets/street/drift.webp';
import crossingUrl from '../assets/street/crossing.webp';
import muckUrl from '../assets/street/muck.webp';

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

function photo(L: LevelBuilder, url: string, repeat = true): THREE.Texture {
  const t = L.track(textures.load(url));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Rusted sheet steel: flaking grey paint, orange bloom heavier at the bottom, a seam and bolts. */
export function rustTex(L: LevelBuilder): THREE.Texture {
  return photo(L, rustUrl);
}

/** A light-grey moulded bin side, ribbed, scuffed, grimy at the foot: tint it with the material's colour per bay. */
export function plasticTex(L: LevelBuilder): THREE.Texture {
  return photo(L, plasticUrl);
}

/** A crossing's eight bars, worn and snow-dusted, the road between transparent: bars run along v. */
export function crossingTex(L: LevelBuilder): THREE.Texture {
  return photo(L, crossingUrl, false);
}

/** Snow banked along a kerb: solid at v = 0 (against the kerb), a ragged slushy edge toward v = 1. */
export function driftTex(L: LevelBuilder): THREE.Texture {
  const t = photo(L, driftUrl);
  // the picture has the solid snow at its top: read it top-down so v = 0 is the kerb side
  t.flipY = false;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** A tyre's tread for a cylinder's side (u round the wheel, v across it). */
export function treadTex(L: LevelBuilder): THREE.Texture {
  const t = photo(L, treadUrl);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Road muck and salty slush along a car's lower side: densest at v = 0 (the sill), thrown from both wheels. */
export function muckTex(L: LevelBuilder): THREE.Texture {
  return photo(L, muckUrl, false);
}

