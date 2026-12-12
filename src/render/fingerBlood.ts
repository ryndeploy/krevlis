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
  const advance = (ch: string) => d.measureText(ch).width * 1.04;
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
      const lw = size * (0.03 + r() * 0.03) * (1 - 0.3 * t); // a fingertip, not a brush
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
      for (let k = 6; k >= 1; k--) draw(d, 0.05 * press, k * 3.2, k * 1.3, 1.25); // drag smear
      draw(d, press);
      if (r() < 0.5) draw(d, 0.35, (r() - 0.5) * 4, (r() - 0.5) * 4, 0.45); // a drier second pass
      if (o.wet) draw(o.wet, wetness);
      blob(d, x + adv * 0.2, by - size * (0.35 + r() * 0.3), size * 0.06, press * 0.7, r); // fingertip press
      glyphs.push({ ch, x0: x, x1: x + adv, cx: x + adv / 2, by, t });
    }
    x += adv;
  });
  d.globalAlpha = 1;
  return { size, glyphs };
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
