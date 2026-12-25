import type { Tx } from './text';

/** How a speaking mouth stands: the jaw's drop and the lips drawn round, both 0..1. */
export interface Lips {
  open: number;
  round: number;
}
export const SHUT: Lips = { open: 0, round: 0 };
/** The mouth `t` seconds into a line. */
export type LipTrack = (t: number) => Lips;

const STEP = 0.02;
const clips = new WeakMap<AudioBuffer, LipTrack>();

/** From a recording: the jaw follows how loud it is, the lips draw round where the sound is low and dark (oo, oh). */
export function lipsFromClip(buf: AudioBuffer): LipTrack {
  const had = clips.get(buf);
  if (had) return had;
  const d = buf.getChannelData(0);
  const w = Math.round(buf.sampleRate * STEP);
  const loud: number[] = [];
  const cross: number[] = [];
  for (let i = 0; i + w <= d.length; i += w) {
    let e = 0;
    let c = 0;
    for (let k = i; k < i + w; k++) {
      e += d[k] * d[k];
      if (k > i && d[k] >= 0 !== d[k - 1] >= 0) c++;
    }
    loud.push(Math.sqrt(e / w));
    cross.push(c / STEP);
  }
  const top = [...loud].sort((a, b) => a - b)[Math.floor(loud.length * 0.95)] || 1;
  const at = loud.map((v, i): Lips => {
    const k = Math.min(1, Math.max(0, v / top - 0.08) * 1.1);
    const hiss = cross[i] > 5200; // s, f, sh: loud enough, but the teeth are together
    return { open: hiss ? Math.min(0.15, k) : Math.pow(k, 0.8) * 0.85, round: hiss ? 0 : Math.max(0, 1 - cross[i] / 1300) * k * 0.7 };
  });
  const track: LipTrack = (t) => at[Math.floor(t / STEP)] ?? SHUT;
  clips.set(buf, track);
  return track;
}

const VOWEL: Record<string, Lips> = {
  a: { open: 0.8, round: 0 },
  e: { open: 0.5, round: 0 },
  i: { open: 0.4, round: 0 },
  y: { open: 0.35, round: 0 },
  o: { open: 0.6, round: 0.6 },
  u: { open: 0.35, round: 0.7 },
};

/** Without a recording: the English words' syllables (they all speak English), laid over the time the line is up. */
export function lipsFromText(text: Tx, dur: number): LipTrack {
  const beats: { at: number; len: number; lips: Lips }[] = [];
  let t = 0;
  for (const m of text.en.toLowerCase().matchAll(/[a-z']+|[.,?!…—]/g)) {
    if (!/[a-z]/.test(m[0])) {
      t += m[0] === ',' ? 0.8 : 1.6;
      continue;
    }
    for (const v of m[0].replace(/(?<=[^aeiouy][a-z]*[^aeiouyl])e\b/, '').match(/[aeiouy]+/g) ?? ['e']) {
      beats.push({ at: t, len: 1, lips: VOWEL[v[0]] });
      t += 1;
    }
    t += 0.15;
  }
  const beat = Math.min(0.21, (dur * 0.92) / Math.max(1, t)); // a slow talker's syllable, or what fits
  return (s) => {
    const u = s / beat;
    const b = beats.find((q) => u >= q.at && u < q.at + q.len);
    if (!b) return SHUT;
    const k = Math.sin(((u - b.at) / b.len) * Math.PI);
    return { open: b.lips.open * k, round: b.lips.round * Math.sqrt(k) };
  };
}
