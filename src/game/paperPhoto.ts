import type { LogRow } from './signLog';
import { tr, type Tx } from './text';

/**
 * A photograph of a paper for the case file: a form with its rows and signature, or a page of notes. For evidence that
 * is a paper read on screen, where a picture of the room would show nothing of it (2026-12-26). 768 x 432 JPEG, as the
 * scene photos are.
 */
export type PaperSheet = { title: Tx; sub: Tx } & ({ cols: Tx[]; rows: LogRow[] } | { note: string[] });

const W = 768;
const H = 432;
const HAND = '"Nanum Pen Script", "Caveat", cursive';
const PENS: Record<string, string> = { brush: '"Nanum Brush Script"', gaegu: '"Gaegu"', gamja: '"Gamja Flower"' };

function picture(src: string): Promise<HTMLImageElement | null> {
  return new Promise((done) => {
    const i = new Image();
    i.onload = () => done(i);
    i.onerror = () => done(null);
    i.src = src;
  });
}

export async function paperPhoto(p: PaperSheet): Promise<string | undefined> {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d');
  if (!c) return undefined;
  try {
    // the fonts come in pieces by letter: every letter on the sheet is asked for
    const all = [p.title, p.sub, ...('cols' in p ? [...p.cols, ...p.rows.flatMap((r) => [r.time, r.name, r.unit, r.purpose])] : p.note)].map((s) => (typeof s === 'string' ? s : tr(s))).join('');
    await Promise.all(['"Nanum Pen Script"', '"Nanum Myeongjo"', '"Caveat"', ...Object.values(PENS)].map((f) => document.fonts.load(`30px ${f}`, all)));
  } catch {
    /* the fallback hand */
  }
  // the desk under it, lit from above left
  const desk = c.createRadialGradient(W * 0.4, H * 0.3, 60, W * 0.5, H * 0.5, W * 0.7);
  desk.addColorStop(0, '#4a4338');
  desk.addColorStop(1, '#14120f');
  c.fillStyle = desk;
  c.fillRect(0, 0, W, H);
  c.translate(W / 2, H / 2 + 14);
  c.rotate(-0.022);
  c.shadowColor = 'rgba(0,0,0,0.7)';
  c.shadowBlur = 26;
  c.shadowOffsetY = 10;
  const [pw, ph] = [680, 430];
  c.fillStyle = '#d5cfbd';
  c.fillRect(-pw / 2, -ph / 2, pw, ph);
  c.shadowColor = 'transparent';
  const shade = c.createLinearGradient(-pw / 2, -ph / 2, pw / 2, ph / 2);
  shade.addColorStop(0, 'rgba(255,250,235,0.22)');
  shade.addColorStop(1, 'rgba(40,30,10,0.28)');
  c.fillStyle = shade;
  c.fillRect(-pw / 2, -ph / 2, pw, ph);
  const x0 = -pw / 2 + 38;
  const x1 = pw / 2 - 38;
  let y = -ph / 2 + 54;
  c.fillStyle = '#23252a';
  c.font = '600 30px "Nanum Myeongjo", serif';
  c.fillText(tr(p.title), x0, y);
  c.fillStyle = '#4b4d50';
  c.font = '14px sans-serif';
  c.fillText(tr(p.sub), x0, (y += 26), x1 - x0);
  y += 16;
  const rule = (at: number, w = 1) => {
    c.strokeStyle = '#6a685f';
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x0, at);
    c.lineTo(x1, at);
    c.stroke();
  };
  if ('cols' in p) {
    const at = [0, 0.13, 0.36, 0.55, 0.77].map((k) => x0 + k * (x1 - x0));
    const wide = (i: number) => (at[i + 1] ?? x1) - at[i] - 14;
    rule(y, 2);
    c.fillStyle = '#4b4d50';
    p.cols.forEach((s, i) => c.fillText(tr(s), at[i] + 6, y + 22, wide(i)));
    y += 32;
    rule(y);
    const row = Math.min(54, (ph / 2 - 24 - y) / Math.max(4, p.rows.length));
    for (const r of p.rows) {
      c.fillStyle = r.pen && r.pen !== 'pen' ? '#26282f' : '#1c2747';
      c.font = `${r.pen === 'gaegu' || r.pen === 'gamja' ? 22 : 27}px ${r.pen && PENS[r.pen] ? `${PENS[r.pen]}, ` : ''}${HAND}`;
      [r.time, tr(r.name), tr(r.unit), tr(r.purpose)].forEach((s, i) => c.fillText(s, at[i] + 6, y + row * 0.68, wide(i)));
      if (r.sign && 'hand' in r.sign) c.fillText(r.sign.hand, at[4] + 6, y + row * 0.68, wide(4));
      else if (r.sign) {
        const i = await picture(r.sign.img);
        if (i) {
          const k = Math.min(wide(4) / i.width, (row - 6) / i.height);
          c.drawImage(i, at[4] + 6, y + (row - i.height * k) / 2, i.width * k, i.height * k);
        }
      }
      y += row;
      rule(y);
    }
    for (; y + row < ph / 2 - 16; ) rule((y += row));
  } else {
    // ruled notebook lines, written on by hand; a sentence that is too long goes on to the next line
    const step = 42;
    for (let l = y + step; l < ph / 2 - 14; l += step) rule(l, 0.7);
    c.fillStyle = '#1c2747';
    c.font = `34px ${HAND}`;
    for (const s of p.note) {
      let line = '';
      for (const w of s.split(' ')) {
        const next = line ? `${line} ${w}` : w;
        if (line && c.measureText(next).width > x1 - x0) {
          c.fillText(line, x0, (y += step) - 8);
          line = w;
        } else line = next;
      }
      c.fillText(line, x0, (y += step) - 8);
    }
  }
  return cv.toDataURL('image/jpeg', 0.8);
}
