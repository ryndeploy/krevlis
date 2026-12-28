import scratchedUrl from '../../../assets/photo/west_tenements_2021_scratched.jpg';
import { getLang } from '../../../i18n';
import { tr } from '../../../game/text';
import { CLIPPING, FORM } from './data';

/**
 * ACT 05's two papers as Ellis photographed them (upright, for the phone), and the case file's pictures of E-27 and
 * E-32. Drawn here, not image files, so that they are in the player's language.
 */

const W = 900;
const H = 1200;
const HAND = '"Nanum Pen Script", "Caveat", cursive';
const SERIF = '"Nanum Myeongjo", Georgia, serif';

function sheet(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  return [cv, cv.getContext('2d')!];
}

async function fonts(text: string): Promise<void> {
  try {
    await Promise.all(['30px "Nanum Pen Script"', '30px "Caveat"', '30px "Nanum Myeongjo"', '800 30px "Nanum Myeongjo"'].map((f) => document.fonts.load(f, text)));
  } catch {
    /* the fallback faces */
  }
}

/** The landlady's kitchen table, dim, brighter at the top left. */
function table(c: CanvasRenderingContext2D, w: number, h: number): void {
  const g = c.createRadialGradient(w * 0.35, h * 0.25, 80, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, '#5b4a37');
  g.addColorStop(1, '#1d1610');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}

/** Lines broken to a width: at spaces. */
function wrap(c: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && c.measureText(next).width > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** A light of the lamp across a sheet, and its worn edges. */
function age(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const g = c.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, 'rgba(255,250,232,0.25)');
  g.addColorStop(0.6, 'rgba(120,95,50,0.06)');
  g.addColorStop(1, 'rgba(50,35,10,0.28)');
  c.fillStyle = g;
  c.fillRect(x, y, w, h);
}

function drawForm(): HTMLCanvasElement {
  const [cv, c] = sheet(W, H);
  table(c, W, H);
  c.translate(W / 2, H / 2);
  c.rotate(0.012);
  const [w, h] = [820, 1120];
  const [x0, y0] = [-w / 2, -h / 2];
  c.shadowColor = 'rgba(0,0,0,0.6)';
  c.shadowBlur = 30;
  c.shadowOffsetY = 10;
  c.fillStyle = '#ddd6c2';
  c.fillRect(x0, y0, w, h);
  c.shadowColor = 'transparent';
  age(c, x0, y0, w, h);
  // folded in three once, for an envelope
  for (const k of [1, 2]) {
    const y = y0 + (h * k) / 3;
    c.fillStyle = 'rgba(70,55,30,0.16)';
    c.fillRect(x0, y, w, 2);
    c.fillStyle = 'rgba(255,255,245,0.35)';
    c.fillRect(x0, y + 2, w, 2);
  }
  const L = x0 + 50;
  const R = x0 + w - 50;
  const rule = (y: number, k = 1.5) => {
    c.fillStyle = '#5f594b';
    c.fillRect(L, y, R - L, k);
  };
  const type = (s: string, x: number, y: number, size: number, max = R - x, bold = false) => {
    c.fillStyle = '#2a2822';
    c.font = `${bold ? '800 ' : ''}${size}px ${SERIF}`;
    c.fillText(s, x, y, max);
  };
  const pen = (s: string, x: number, y: number, size = 56, max = R - x) => {
    c.save();
    c.translate(x, y);
    c.rotate(-0.012);
    c.fillStyle = '#1b2a55';
    c.font = `${size}px ${HAND}`;
    c.fillText(s, 0, 0, max);
    c.restore();
  };
  let y = y0 + 92;
  type(tr(FORM.title), L, y, 46, R - L, true);
  rule((y += 28), 3);
  const cut = L + 250;
  for (const [label, value] of FORM.rows) {
    y += 78;
    type(tr(label), L, y - 14, 30, 235);
    pen(tr(value), cut, y - 10);
    rule(y + 8);
  }
  y += 74;
  type(tr(FORM.jobs), L, y, 32, R - L, true);
  rule((y += 18), 3);
  const job = (when: string, what: string) => {
    y += 82;
    pen(when, L, y - 14, 44, 235);
    pen(what, cut, y - 12, 48);
    rule(y + 8);
  };
  job(tr(FORM.now[0]), tr(FORM.now[1]));
  // twelve years, the line for them left empty
  y += 92;
  pen(tr(FORM.blank), L, y - 18, 44, 235);
  rule(y + 8);
  job(tr(FORM.before[0]), tr(FORM.before[1]));
  y += 78;
  type(tr(FORM.why[0]), L, y - 14, 30, 235);
  pen(tr(FORM.why[1]), cut, y - 10);
  rule(y + 8);
  return cv;
}

function drawClipping(): HTMLCanvasElement {
  const [cv, c] = sheet(W, H);
  table(c, W, H);
  const w = 760;
  const size = getLang() === 'ko' ? 46 : 44;
  const step = 70;
  c.font = `${size}px ${SERIF}`;
  const body = wrap(c, tr(CLIPPING.body), w - 90);
  c.font = `800 62px ${SERIF}`;
  const head = wrap(c, tr(CLIPPING.head), w - 90);
  const h = 170 + head.length * 74 + 40 + body.length * step + 6; // the scissors went close under the last line
  c.translate(W / 2, H / 2);
  c.rotate(-0.02);
  const [x0, y0] = [-w / 2, -h / 2];
  // three sides torn out straight, the bottom cut by hand
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x0 + w, y0 + 4);
  c.lineTo(x0 + w - 4, y0 + h - 16);
  c.lineTo(x0 + w * 0.69, y0 + h - 4);
  c.lineTo(x0 + w * 0.67, y0 + h - 9);
  c.lineTo(x0 + w * 0.31, y0 + h + 7);
  c.lineTo(x0 + w * 0.29, y0 + h + 1);
  c.lineTo(x0 + 3, y0 + h + 12);
  c.closePath();
  c.shadowColor = 'rgba(0,0,0,0.6)';
  c.shadowBlur = 24;
  c.shadowOffsetY = 8;
  c.fillStyle = '#cdbf98';
  c.fill();
  c.shadowColor = 'transparent';
  c.save();
  c.clip();
  age(c, x0, y0, w, h + 14);
  // the print of the other side, showing through
  c.fillStyle = 'rgba(60,50,30,0.05)';
  for (let y = y0 + 24; y < y0 + h; y += 23) c.fillRect(x0 + 30, y, w - 60, 9);
  c.fillStyle = '#2b2720';
  const L = x0 + 45;
  let y = y0 + 66;
  c.font = `800 34px ${SERIF}`;
  c.fillText(tr(CLIPPING.paper), L, y);
  c.font = `30px ${SERIF}`;
  c.textAlign = 'right';
  c.fillText(tr(CLIPPING.date), x0 + w - 45, y);
  c.textAlign = 'left';
  c.fillRect(L, (y += 20), w - 90, 3);
  c.font = `800 62px ${SERIF}`;
  for (const s of head) c.fillText(s, L, (y += 74));
  y += 28;
  c.font = `${size}px ${SERIF}`;
  for (const s of body) c.fillText(s, L, (y += step));
  c.restore();
  return cv;
}

export interface Sent {
  form: string;
  clip: string;
}
const made = new Map<string, Promise<Sent>>();

/** The two pictures Ellis sent, in the language on now. */
export function ellisPapers(): Promise<Sent> {
  const lang = getLang();
  let p = made.get(lang);
  if (!p) {
    p = (async () => {
      const all = [...FORM.rows.flat(), FORM.title, FORM.jobs, FORM.blank, ...FORM.now, ...FORM.before, ...FORM.why, ...Object.values(CLIPPING)].map(tr).join('');
      await fonts(all);
      return { form: drawForm().toDataURL('image/jpeg', 0.85), clip: drawClipping().toDataURL('image/jpeg', 0.85) };
    })();
    made.set(lang, p);
  }
  return p;
}

async function picture(src: string): Promise<HTMLImageElement> {
  const i = new Image();
  i.src = src;
  await i.decode();
  return i;
}

/** E-32 for the case file: both papers side by side, 768 x 432 as the scene photos are. */
export async function formPhoto(): Promise<string | undefined> {
  try {
    const { form, clip } = await ellisPapers();
    const [cv, c] = sheet(768, 432);
    table(c, 768, 432);
    const [a, b] = await Promise.all([picture(form), picture(clip)]);
    c.drawImage(a, 0, 60, W, 700, 0, 0, 450, 350 * 1.235);
    c.drawImage(b, 0, 180, W, 1000, 462, 40, 300, 333);
    return cv.toDataURL('image/jpeg', 0.8);
  } catch {
    return undefined;
  }
}

/** E-27: the scratched face, close. */
export async function marksPhoto(): Promise<string | undefined> {
  try {
    const i = await picture(scratchedUrl);
    const [cv, c] = sheet(768, 432);
    const k = i.width / 1024;
    c.drawImage(i, 325 * k, 110 * k, 384 * k, 216 * k, 0, 0, 768, 432);
    return cv.toDataURL('image/jpeg', 0.82);
  } catch {
    return undefined;
  }
}
