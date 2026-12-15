// Writing a line "with a finger in blood" onto a 2D canvas mask (white = blood).
// Shared by the opening's blood-wall shot and the sentence on the wall in chapter 01,
// so both show the same hand.

export const FINGER_FONT = '"Nanum Pen Script", "Noto Serif KR", cursive';

/** Waits (at most 2.5 s) for the handwriting face, so the canvas never falls back to a system font. */
export async function loadFingerFont(text: string): Promise<void> {
  try {
    await Promise.race([document.fonts.load(`160px ${FINGER_FONT}`, text), new Promise((r) => setTimeout(r, 2500))]);
  } catch {
    /* draw with whatever is there */
  }
}

export interface FingerGlyph {
  ch: string;
  /** Left / right edge and centre of the glyph's cell, canvas px. */
  x0: number;
  x1: number;
  cx: number;
  /** This glyph's baseline (it wanders a little), canvas px. */
  by: number;
  /** 0 = first letter (most blood on the finger) .. 1 = last. */
  t: number;
}

export interface FingerLineOpts {
  text: string;
  /** Canvas width; the line is centred and fitted to `fill` of it. */
  width: number;
  baseY: number;
  fill?: number;
  maxSize?: number;
  /** Most the 190 px base size may grow to fit (default 1.25). */
  maxScale?: number;
  r: () => number;
  /** Optional second mask: how wet each glyph still is (later letters wetter). */
  wet?: CanvasRenderingContext2D;
}

/**
 * Each glyph is stroked with a fingertip-wide line under its own pressure,
 * slant and baseline; a faint drag smear trails in the writing direction; some
 * strokes get a second, drier pass; a fingertip press marks where it began.
 */
export function paintFingerLine(d: CanvasRenderingContext2D, o: FingerLineOpts): { size: number; glyphs: FingerGlyph[] } {
  const r = o.r;
  const chars = [...o.text];
  for (const g of [d, o.wet]) {
    if (!g) continue;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.textBaseline = 'alphabetic';
    g.fillStyle = g.strokeStyle = '#fff';
  }
  let size = 190;
  d.font = `${size}px ${FINGER_FONT}`;
  // a little air between letters: thickened by the finger, touching glyphs ran
  // together (그 + 날) and the eye read the wrong letter
  const advance = (ch: string) => d.measureText(ch).width * 1.1;
  const total = chars.reduce((s, ch) => s + advance(ch), 0);
  size = Math.min(o.maxSize ?? Infinity, size * Math.min(o.maxScale ?? 1.25, (o.width * (o.fill ?? 0.8)) / total));
  d.font = `${size}px ${FINGER_FONT}`;
  if (o.wet) o.wet.font = d.font;
  let x = (o.width - chars.reduce((s, ch) => s + advance(ch), 0)) / 2;
  const letters = chars.filter((c) => c.trim()).length;
  const glyphs: FingerGlyph[] = [];
  let n = 0;

  chars.forEach((ch, i) => {
    const adv = advance(ch);
    if (ch.trim()) {
      const t = n++ / Math.max(1, letters - 1);
      const by = o.baseY + (r() - 0.5) * 16 + i * 1.6; // the line sags slightly to the right
      const rot = ((r() - 0.5) * 7 * Math.PI) / 180;
      const sc = 0.94 + r() * 0.14;
      const press = (0.72 + r() * 0.28) * (1 - 0.25 * t); // the finger runs dry along the line
      // a fingertip, not a brush. Kept thin enough that the font's own small gaps stay
      // open: thicker, the V of ㄴ in 날 filled in and read as ㄷ (날 -> 달)
      const lw = size * (0.016 + r() * 0.02) * (1 - 0.3 * t);
      const wetness = Math.min(1, 0.15 + (i / chars.length) * 0.95 + (r() - 0.5) * 0.3);
      const draw = (g: CanvasRenderingContext2D, a: number, ox = 0, oy = 0, lwk = 1) => {
        g.save();
        g.translate(x + adv / 2 + ox, by + oy);
        g.rotate(rot);
        g.scale(sc, sc);
        g.globalAlpha = a;
        g.lineWidth = lw * lwk;
        g.strokeText(ch, -adv / 2, 0);
        g.fillText(ch, -adv / 2, 0);
        g.restore();
      };
      // drag smear: only a few px down and to the right. It used to trail 19 px sideways, which
      // laid a bar across the top of ㄴ (날 -> 달) and filled the hole of ㅇ (일, 은 read as a drop)
      for (let k = 6; k >= 1; k--) draw(d, 0.05 * press, k * 1.1, k * 0.9, 1.1);
      draw(d, press);
      if (r() < 0.5) draw(d, 0.35, (r() - 0.5) * 4, (r() - 0.5) * 4, 0.45); // a drier second pass
      if (o.wet) draw(o.wet, wetness);
      // fingertip press: where the finger lifted, ON the glyph's last stroke (its lowest,
      // rightmost ink). Never at the top: there it sat on ㄴ and read as the top bar of
      // ㄷ (날 -> 달). The same r() is still drawn so the rest of the wall keeps its look.
      const fy = by - size * (0.35 + r() * 0.3);
      const st = strokeEnd(d, x, by - size * 1.05, adv, size * 1.15);
      if (st) blob(d, st[0], st[1], Math.min(size * 0.06, lw * 0.95), press * 0.7, r);
      else blob(d, x + adv * 0.2, fy, size * 0.04, press * 0.7, r);
      // keep the letter's shape: the finger's width closed the hole of ㅇ (일, 은 read as a
      // drop) and joined strokes the font keeps apart (ㄴ's arm ran into ㅏ: 날 -> 달)
      const keep = { x, by, adv, rot, sc, size, reach: lw * 0.6 * sc + 8 };
      openGlyph(d, ch, keep);
      if (o.wet) openGlyph(o.wet, ch, keep);
      glyphs.push({ ch, x0: x, x1: x + adv, cx: x + adv / 2, by, t });
    }
    x += adv;
  });
  d.globalAlpha = 1;
  return { size, glyphs };
}

interface GlyphFrame {
  x: number;
  by: number;
  adv: number;
  rot: number;
  sc: number;
  size: number;
  /** How far the finger's width and smear spread past the font's own stroke, px. */
  reach: number;
}

/**
 * Puts back what the finger's width took from a glyph's shape. The glyph is drawn
 * again thin, in the font's own stroke, and two kinds of pixel are cleared on `g`:
 *  - its counters, the background it encloses (the hole of ㅇ, the inside of ㅁ);
 *  - pixels within `reach` of two separate strokes of it that are not ink in the thin
 *    glyph: the bridge the thick finger built between strokes the font keeps apart.
 * Strokes that touch in the font (ㄹ, the ㄴ of 날 itself) are one piece and keep
 * their joins.
 */
function openGlyph(g: CanvasRenderingContext2D, ch: string, f: GlyphFrame): void {
  const pad = Math.ceil(f.reach) + 4;
  const x0 = Math.max(0, Math.floor(f.x - pad));
  const y0 = Math.max(0, Math.floor(f.by - f.size * 1.1));
  const w = Math.min(g.canvas.width - x0, Math.ceil(f.adv + pad * 2));
  const h = Math.min(g.canvas.height - y0, Math.ceil(f.size * 1.5));
  if (w <= 0 || h <= 0) return;
  const tc = document.createElement('canvas');
  tc.width = w;
  tc.height = h;
  const t = tc.getContext('2d', { willReadFrequently: true })!;
  t.font = g.font;
  t.textBaseline = 'alphabetic';
  t.fillStyle = '#fff';
  t.translate(f.x + f.adv / 2 - x0, f.by - y0);
  t.rotate(f.rot);
  t.scale(f.sc, f.sc);
  t.fillText(ch, -f.adv / 2, 0);
  const ta = t.getImageData(0, 0, w, h).data;
  const n = w * h;
  const ink = new Uint8Array(n);
  for (let i = 0; i < n; i++) ink[i] = ta[i * 4 + 3] > 110 ? 1 : 0;

  // label the strokes (4-connected pieces of ink); 0 = background
  const lab = new Int32Array(n);
  const stack: number[] = [];
  let pieces = 0;
  for (let i = 0; i < n; i++) {
    if (!ink[i] || lab[i]) continue;
    lab[i] = ++pieces;
    stack.push(i);
    while (stack.length) {
      const p = stack.pop()!;
      const px = p % w;
      for (const q of [p - 1, p + 1, p - w, p + w]) {
        if (q < 0 || q >= n || (q === p - 1 && px === 0) || (q === p + 1 && px === w - 1)) continue;
        if (ink[q] && !lab[q]) {
          lab[q] = pieces;
          stack.push(q);
        }
      }
    }
  }
  const clear = new Uint8Array(n);

  // counters: background the outside cannot reach
  const out = new Uint8Array(n);
  for (let xx = 0; xx < w; xx++) stack.push(xx, (h - 1) * w + xx);
  for (let yy = 0; yy < h; yy++) stack.push(yy * w, yy * w + w - 1);
  while (stack.length) {
    const p = stack.pop()!;
    if (out[p] || ink[p]) continue;
    out[p] = 1;
    const px = p % w;
    if (px > 0) stack.push(p - 1);
    if (px < w - 1) stack.push(p + 1);
    if (p >= w) stack.push(p - w);
    if (p < n - w) stack.push(p + w);
  }
  for (let i = 0; i < n; i++) if (!ink[i] && !out[i]) clear[i] = 1;

  // bridges: background within reach of two different strokes (a BFS out from every
  // stroke at once; where two fronts meet, the pixel is near both)
  if (pieces > 1) {
    const R = Math.ceil(f.reach);
    const owner = new Int32Array(n);
    const dist = new Uint16Array(n).fill(65535);
    let front: number[] = [];
    for (let i = 0; i < n; i++)
      if (ink[i]) {
        owner[i] = lab[i];
        dist[i] = 0;
        front.push(i);
      }
    for (let s = 1; s <= R && front.length; s++) {
      const next: number[] = [];
      for (const p of front) {
        const px = p % w;
        for (const q of [p - 1, p + 1, p - w, p + w]) {
          if (q < 0 || q >= n || (q === p - 1 && px === 0) || (q === p + 1 && px === w - 1) || ink[q]) continue;
          if (dist[q] === 65535) {
            dist[q] = s;
            owner[q] = owner[p];
            next.push(q);
          } else if (owner[q] !== owner[p] && owner[q] !== -1) {
            owner[q] = -1; // reached from two strokes
          }
        }
      }
      front = next.filter((q) => owner[q] !== -1);
    }
    for (let i = 0; i < n; i++) if (owner[i] === -1) clear[i] = 1;
    // widen the cut a little so the soft edge added later cannot close it again
    const wide = clear.slice();
    for (let i = 0; i < n; i++)
      if (owner[i] === -1)
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const q = i + dy * w + dx;
            if (q >= 0 && q < n && !ink[q]) wide[q] = 1;
          }
    clear.set(wide);
  }

  const img = g.getImageData(x0, y0, w, h);
  for (let i = 0; i < n; i++) if (clear[i]) img.data[i * 4 + 3] = 0;
  g.putImageData(img, x0, y0);
}

/**
 * The end of a glyph's last stroke inside the cell (x, y, w, h): the solid ink
 * pixel nearest the cell's bottom-right corner, or null. Only fully pressed ink counts
 * (alpha > 200), so smears and the neighbours' dry passes are ignored.
 */
function strokeEnd(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): [number, number] | null {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const cw = Math.min(g.canvas.width - x0, Math.ceil(w));
  const ch = Math.min(g.canvas.height - y0, Math.ceil(h));
  if (cw <= 0 || ch <= 0) return null;
  const a = g.getImageData(x0, y0, cw, ch).data;
  let best = Infinity;
  let out: [number, number] | null = null;
  for (let yy = 0; yy < ch; yy += 2)
    for (let xx = 0; xx < cw; xx += 2) {
      if (a[(yy * cw + xx) * 4 + 3] <= 200) continue;
      const k = -(xx + yy * 1.2);
      if (k < best) {
        best = k;
        out = [x0 + xx, y0 + yy];
      }
    }
  return out;
}

export function blob(g: CanvasRenderingContext2D, x: number, y: number, rad: number, a: number, r: () => number): void {
  g.save();
  g.globalAlpha = a;
  g.fillStyle = '#fff';
  g.beginPath();
  g.ellipse(x, y, rad * (0.8 + r() * 0.4), rad * (0.8 + r() * 0.5), r() * Math.PI, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/**
 * The lowest inked pixel in column x between rows yMin and yMax (alpha > 128),
 * or -1. Runs start here so they always leave from a real stroke.
 */
export function strokeFoot(alpha: Uint8ClampedArray, width: number, x: number, yMin: number, yMax: number): number {
  const cx = Math.round(x);
  for (let y = yMax; y > yMin; y--) if (alpha[(y * width + cx) * 4 + 3] > 128) return y;
  return -1;
}
