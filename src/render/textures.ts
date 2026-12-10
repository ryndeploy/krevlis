import * as THREE from 'three';

/** Deterministic PRNG so textures look the same every launch. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')!];
}

function grime(ctx: CanvasRenderingContext2D, size: number, r: () => number, count: number, alpha: number) {
  for (let i = 0; i < count; i++) {
    const x = r() * size;
    const y = r() * size;
    const rad = 8 + r() * size * 0.12;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const a = alpha * (0.3 + r() * 0.7);
    g.addColorStop(0, `rgba(20,22,18,${a})`);
    g.addColorStop(1, 'rgba(20,22,18,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}

function drips(ctx: CanvasRenderingContext2D, size: number, r: () => number, count: number) {
  for (let i = 0; i < count; i++) {
    const x = r() * size;
    const y0 = r() * size * 0.3;
    const len = size * (0.15 + r() * 0.6);
    const g = ctx.createLinearGradient(x, y0, x, y0 + len);
    g.addColorStop(0, 'rgba(30,26,20,0.35)');
    g.addColorStop(1, 'rgba(30,26,20,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y0, 1 + r() * 3, len);
  }
}

function speckle(ctx: CanvasRenderingContext2D, size: number, r: () => number, count: number) {
  for (let i = 0; i < count; i++) {
    const v = Math.floor(r() * 60);
    ctx.fillStyle = `rgba(${v},${v},${v},${r() * 0.25})`;
    ctx.fillRect(r() * size, r() * size, 1 + r() * 2, 1 + r() * 2);
  }
}

function finish(c: HTMLCanvasElement, repeatX: number, repeatY: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Off-white wall tiles with grout, cracks and grime. */
export function tileTexture(repeatX: number, repeatY: number, seed = 7): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = canvas(size);
  const r = mulberry32(seed);
  ctx.fillStyle = '#5c605c';
  ctx.fillRect(0, 0, size, size);
  const n = 8;
  const s = size / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const v = 165 + Math.floor(r() * 30);
      ctx.fillStyle = `rgb(${v},${v + 3},${v})`;
      ctx.fillRect(x * s + 2, y * s + 2, s - 4, s - 4);
      if (r() < 0.12) {
        // a chipped / missing tile
        ctx.fillStyle = `rgba(70,68,60,${0.6 + r() * 0.3})`;
        ctx.fillRect(x * s + 2 + r() * s * 0.4, y * s + 2 + r() * s * 0.4, s * (0.2 + r() * 0.4), s * (0.2 + r() * 0.4));
      }
    }
  }
  ctx.strokeStyle = 'rgba(40,40,36,0.5)';
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    let x = r() * size;
    let y = r() * size;
    ctx.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += (r() - 0.5) * 60;
      y += r() * 40;
      ctx.lineTo(x, y);
    }
    ctx.lineWidth = 0.6 + r();
    ctx.stroke();
  }
  grime(ctx, size, r, 40, 0.35);
  drips(ctx, size, r, 30);
  speckle(ctx, size, r, 1800);
  return finish(c, repeatX, repeatY);
}

/** Stained concrete / peeling plaster for the upper walls and ceiling. */
export function concreteTexture(repeatX: number, repeatY: number, seed = 13): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = canvas(size);
  const r = mulberry32(seed);
  ctx.fillStyle = '#6a6c68';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 70; i++) {
    const v = 80 + Math.floor(r() * 50);
    ctx.fillStyle = `rgba(${v},${v + 2},${v - 2},${0.08 + r() * 0.15})`;
    ctx.beginPath();
    ctx.ellipse(r() * size, r() * size, 20 + r() * 90, 10 + r() * 60, r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  grime(ctx, size, r, 60, 0.45);
  drips(ctx, size, r, 60);
  speckle(ctx, size, r, 4000);
  return finish(c, repeatX, repeatY);
}

/** Dark worn floor tiles with damp patches. */
export function floorTexture(repeatX: number, repeatY: number, seed = 21): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = canvas(size);
  const r = mulberry32(seed);
  ctx.fillStyle = '#1e1f1e';
  ctx.fillRect(0, 0, size, size);
  const n = 4;
  const s = size / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const v = 46 + Math.floor(r() * 18);
      ctx.fillStyle = `rgb(${v},${v + 1},${v})`;
      ctx.fillRect(x * s + 3, y * s + 3, s - 6, s - 6);
    }
  }
  grime(ctx, size, r, 50, 0.6);
  speckle(ctx, size, r, 3000);
  return finish(c, repeatX, repeatY);
}

/** Tile wall with a dark, smeared hand-written scrawl — a recurring motif. */
export function scrawlTexture(): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = canvas(size);
  const r = mulberry32(99);
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(25,20,18,0.75)';
  ctx.lineCap = 'round';
  for (let line = 0; line < 9; line++) {
    ctx.beginPath();
    let x = 40 + r() * 20;
    const y = 80 + line * 42 + r() * 8;
    ctx.moveTo(x, y);
    while (x < size - 40 - r() * 80) {
      x += 6 + r() * 10;
      ctx.lineTo(x, y + (r() - 0.5) * 16);
    }
    ctx.lineWidth = 1.5 + r() * 2;
    ctx.stroke();
  }
  return finish(c, 1, 1);
}
