import { loadImg } from './assets';

export interface StampOpts {
  lines: string[];
  /** CSS font for the lines (size in px is derived from `size`). */
  family?: string;
  size?: number;
  border?: 'box' | 'double' | 'none';
  /** Ink colour as r,g,b. */
  ink?: [number, number, number];
  /** Where the pressure fell away (0 = left edge, 1 = right edge). */
  lightSide?: number;
  seed?: number;
}

/**
 * A rubber stamp impression drawn once onto a canvas: the lettering and border
 * are masked by a pre-made ink texture (blotchy coverage, speckled voids), and
 * the pressure fades toward one side. The canvas is meant to sit on paper with
 * `mix-blend-mode: multiply`, so the paper's fibres and stains show through.
 */
let mask: Promise<HTMLCanvasElement | null> | null = null;

/** The ink texture is a greyscale JPG; turn its brightness into alpha once. */
function inkMask(): Promise<HTMLCanvasElement | null> {
  mask ??= loadImg('ink').then((im) => {
    if (!im) return null;
    const c = document.createElement('canvas');
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < d.data.length; i += 4) {
      // keep most of the face inked; the texture only thins it and leaves pin-hole voids
      d.data[i + 3] = Math.min(255, d.data[i] * 1.7 + 50);
      d.data[i] = d.data[i + 1] = d.data[i + 2] = 0;
    }
    g.putImageData(d, 0, 0);
    return c;
  });
  return mask;
}

export async function makeStamp(o: StampOpts): Promise<HTMLCanvasElement> {
  const size = o.size ?? 72;
  const family = o.family ?? `"Special Elite", "Nanum Gothic Coding", monospace`;
  const font = `700 ${size}px ${family}`;
  try {
    await document.fonts.load(font, o.lines.join(''));
  } catch {
    /* draw with whatever is available */
  }
  const measure = document.createElement('canvas').getContext('2d')!;
  measure.font = font;
  const textW = Math.max(...o.lines.map((l) => measure.measureText(l).width));
  const lineH = size * 1.08;
  const padX = size * 0.55;
  const padY = size * 0.32;
  const W = Math.ceil(textW + padX * 2 + 16);
  const H = Math.ceil(lineH * o.lines.length + padY * 2 + 16);

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const [r, gg, b] = o.ink ?? [168, 30, 32];
  g.fillStyle = `rgb(${r},${gg},${b})`;
  g.strokeStyle = g.fillStyle;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  o.lines.forEach((l, i) => g.fillText(l, W / 2, 8 + padY + lineH * (i + 0.5)));
  if (o.border !== 'none') {
    const lw = Math.max(3, size * 0.075);
    g.lineWidth = lw;
    g.strokeRect(8 + lw / 2, 8 + lw / 2, W - 16 - lw, H - 16 - lw);
    if (o.border === 'double') {
      g.lineWidth = lw * 0.45;
      const k = lw * 2.1;
      g.strokeRect(8 + k, 8 + k, W - 16 - k * 2, H - 16 - k * 2);
    }
  }

  // ink texture: keep the ink only where the rubber actually touched the paper
  const tex = await inkMask();
  g.globalCompositeOperation = 'destination-in';
  if (tex) {
    // a different window of the texture for every stamp
    const sx = ((o.seed ?? 0) * 97) % Math.max(1, tex.width - W * 0.5);
    g.drawImage(tex, sx, 0, Math.min(tex.width - sx, tex.width), tex.height, 0, 0, W, H);
  }
  // pressure falloff toward one side
  const side = o.lightSide ?? 1;
  const grad = g.createLinearGradient(side ? 0 : W, 0, side ? W : 0, 0);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.92)');
  grad.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  c.className = 'ev-stamp-ink';
  return c;
}
