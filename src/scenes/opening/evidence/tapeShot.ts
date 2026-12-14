import { h } from '../../../core/stage';
import { EVIDENCE_BY_ID } from '../../../chapters/ch01/data';
import TAPE_01 from '../../../assets/voice/tape_01.mp3';
import { audio } from '../../../systems/audio';
import { bgImage, everyFrame, ko, rng, typed, nextFrameAdd, type ShotCtx } from './assets';
import { filmLayers, scribble, underline } from './paperKit';

/** Case number shared by every opening document — the same as the case file and pause menu. */
export const CASE_NO = '0214-K';

// Cassette photo geometry, in 1920×1080 stage pixels (photo is 1672×941, scaled ×1.1483).
const HUB_L = { x: 656.8, y: 511, r: 112 };
const HUB_R = { x: 1263.2, y: 511, r: 112 };

/** Fetches the tape's recording ahead of its shot (the opening calls it at the start). */
export function preloadTape(): void {
  void audio.loadClip(TAPE_01);
}

/** Seconds of tape that play (audio.recorder's bed) and where its two utterances fall: tape_01.mp3 from 0.6 s in. */
const DUR = 8.6;
const SPEECH: [number, number][] = [
  [0.65, 3.2],
  [5.7, 6.35],
];

/**
 * ANALOG AUDIO EVIDENCE — the cassette from the victim's bedside table (E-09) on
 * the evidence table, its hubs turning; a waveform readout of the playback; and a
 * transcript typed as the voice speaks, corrected by hand and underlined in red.
 */
export async function tapeShot(ctx: ShotCtx, layer: HTMLElement, t0: number): Promise<void> {
  const ev = EVIDENCE_BY_ID.get('recorder');
  const evNo = ev?.no ?? 'E-09';

  // ---- the cassette, on a camera rig that pushes in later
  const cam = h('div', { class: 'ev-tape-cam' });
  bgImage(cam, 'cassette');
  const hubs = [HUB_L, HUB_R].map((p) => {
    const el = h('div', { class: 'ev-hub' });
    bgImage(el, 'cassette');
    Object.assign(el.style, {
      left: `${p.x - p.r}px`,
      top: `${p.y - p.r}px`,
      width: `${p.r * 2}px`,
      height: `${p.r * 2}px`,
      backgroundPosition: `${-(p.x - p.r)}px ${-(p.y - p.r)}px`,
    });
    cam.append(el);
    return el;
  });
  // the evidence officer's marker on the label
  const label = h('div', { class: 'ev-tape-label' }, [
    h('div', { class: 'ev-tl-1' }, [h('span', { class: 'ev-tl-no', text: evNo }), h('span', { text: ko() ? '화자 미상' : 'speaker unknown' })]),
    h('div', { class: 'ev-tl-2', text: ko() ? `사건 ${CASE_NO} · 녹음일 미상 · A면` : `Case ${CASE_NO} · rec. date unknown · side A` }),
  ]);
  cam.append(label);

  // ---- waveform readout
  const wave = h('canvas', { class: 'ev-wave', width: '1040', height: '120' });
  const clock = h('span', { class: 'ev-wave-clock', text: '00:00.00 / 00:08.60' });
  const panel = h('div', { class: 'ev-wave-panel' }, [
    h('div', { class: 'ev-wave-head' }, [
      h('span', { class: 'ev-wave-play', text: '▶' }),
      h('span', {
        text: ko()
          ? `FILE ${evNo}-A  ·  휴대용 카세트 녹음기  ·  모노 1ch  ·  4.76 cm/s  ·  ${DUR.toFixed(1)}초`
          : `FILE ${evNo}-A  ·  portable cassette recorder  ·  mono 1ch  ·  4.76 cm/s  ·  ${DUR.toFixed(1)}s`,
      }),
      clock,
    ]),
    wave,
  ]);

  // ---- the transcript sheet
  const tl = (s: string) => typed(s, s.length * 7);
  const strikeWord = h('span', { class: 'ev-strike' }, [tl(ko() ? '아무것도' : 'anything')]);
  const nobody1 = h('span', { class: 'ev-mark' }, [tl(ko() ? '아무도' : 'anyone')]);
  const nobody2 = h('span', { class: 'ev-mark' }, [tl(ko() ? '아무도.' : 'No one.')]);
  const row1 = h('div', { class: 'ev-tr-row ev-typing' }, [
    h('span', { class: 'ev-tr-time', text: '00:00.6' }),
    h('span', { class: 'ev-tr-text' }, ko()
      ? [tl('…그날 난 '), strikeWord, tl(' '), nobody1, tl(' 못 봤어요.')]
      : [tl("…I didn't see "), strikeWord, tl(' '), nobody1, tl(' that day.')]),
  ]);
  const row2 = h('div', { class: 'ev-tr-row ev-typing' }, [
    h('span', { class: 'ev-tr-time', text: '00:05.7' }),
    h('span', { class: 'ev-tr-text' }, [nobody2]),
  ]);
  const notes = [
    scribble(ko() ? '같은 화자 — 성문 감정 의뢰' : 'same speaker? — voice analysis', 'ev-note-a'),
    scribble(ko() ? '편집 흔적 확인할 것' : 'check for edits', 'ev-note-b'),
  ];
  const lines = [underline(nobody1, 1), underline(nobody2, 2)];
  const sheet = h('div', { class: 'ev-paper ev-transcript' }, [
    h('div', { class: 'ev-tr-head' }, [
      typed(ko() ? '녹 취 록' : 'TRANSCRIPT', 11),
      h('span', { class: 'ev-tr-docno' }, [typed(`${CASE_NO}-T01`, 12)]),
    ]),
    h('div', { class: 'ev-tr-meta' }, [
      typed(ko() ? `증거물   ${evNo}  카세트테이프 (A면)` : `EXHIBIT  ${evNo}  audio cassette (side A)`, 13),
      h('br'),
      typed(ko() ? '화  자   미상' : 'SPEAKER  unknown', 14),
      h('br'),
      typed(ko() ? '수  거   2026.02.14  침실 협탁 (테이프 미회수)' : 'SEIZED   2026.02.14  bedside table (not rewound)', 16),
      h('br'),
      typed(ko() ? '작성자   감식반 녹취 담당' : 'BY       forensic transcription', 15),
    ]),
    h('div', { class: 'ev-rule' }),
    row1,
    row2,
    h('div', { class: 'ev-rule' }),
    ...notes,
  ]);
  bgImage(sheet, 'paper');
  for (const n of [...notes, ...lines]) n.classList.add('is-hidden');

  const [grain, dust] = filmLayers();
  layer.append(cam, panel, sheet, grain, dust);
  nextFrameAdd(layer, 'is-on');

  // ---- running animation: hubs, waveform, typing, flicker
  const peaks = speechPeaks(420);
  const g = wave.getContext('2d')!;
  const chars = (row: HTMLElement) => [...row.querySelectorAll<HTMLElement>('.ev-tr-text .ev-typed > span')];
  const row1Chars = chars(row1);
  const row2Chars = chars(row2);
  const strikeAt = (() => {
    const first = strikeWord.querySelector('.ev-typed > span');
    return first ? row1Chars.indexOf(first as HTMLElement) + [...strikeWord.querySelectorAll('.ev-typed > span')].length : -1;
  })();
  let angL = 0;
  let angR = 0;
  let last = 0;
  const jitter = rng(9);
  const stop = everyFrame((now) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    const tt = Math.max(0, ctx.now() - t0); // seconds into the shot
    const tape = Math.min(DUR, tt); // tape position
    const playing = tt < DUR;
    if (playing) {
      angL += dt * 112; // full supply reel turns slower than the take-up reel
      angR += dt * 205;
    }
    hubs[0].style.transform = `rotate(${angL}deg)`;
    hubs[1].style.transform = `rotate(${angR}deg)`;
    drawWave(g, peaks, tape / DUR, playing, jitter);
    clock.textContent = `${fmt(tape)} / ${fmt(DUR)}`;
    // the typist keeps pace with the voice
    reveal(row1Chars, progress(tape, SPEECH[0]));
    reveal(row2Chars, progress(tape, [SPEECH[1][0], SPEECH[1][0] + 1.2]));
    strikeWord.classList.toggle('is-struck', strikeAt > 0 && row1Chars[Math.min(row1Chars.length - 1, strikeAt + 1)]?.classList.contains('on'));
    // the picture breathes very slightly while the tape runs
    const f = playing ? 1 - jitter() * 0.05 : 1;
    cam.style.filter = `saturate(0.62) contrast(1.06) brightness(${(0.82 * f).toFixed(3)})`;
  });

  let stopTape = () => {};
  try {
    stopTape = audio.recorder(DUR, TAPE_01);
    await ctx.until(t0 + 1.4);
    layer.classList.add('is-push'); // camera eases in and the sheet slides onto the table
    audio.move();
    await ctx.until(t0 + 6.4);
    lines[0].classList.remove('is-hidden');
    await ctx.until(t0 + 7.0);
    notes[0].classList.remove('is-hidden');
    await ctx.until(t0 + 7.9);
    lines[1].classList.remove('is-hidden');
    await ctx.until(t0 + 8.4);
    notes[1].classList.remove('is-hidden');
    await ctx.until(t0 + 9.4);
  } finally {
    stop();
    // skipped mid-tape: the voice and hiss stop with the picture (played through, they have long finished)
    if (ctx.skipped) stopTape();
  }
}

// ------------------------------------------------------------------ helpers

function fmt(s: number): string {
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${String(m).padStart(2, '0')}:${r.toFixed(2).padStart(5, '0')}`;
}

function progress(t: number, [a, b]: [number, number]): number {
  return Math.max(0, Math.min(1, (t - a) / (b - a)));
}

function reveal(chars: HTMLElement[], k: number): void {
  const n = Math.round(chars.length * k);
  for (let i = 0; i < chars.length; i++) chars[i].classList.toggle('on', i < n);
}

/** A speech-shaped envelope for the tape: hiss, then syllable bursts inside the two utterances. */
function speechPeaks(n: number): Float32Array {
  const r = rng(21);
  const out = new Float32Array(n);
  let syl = 0;
  let sylAmp = 0.6;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * DUR;
    let v = 0.04 + r() * 0.05; // tape hiss
    const inside = SPEECH.some(([a, b]) => t >= a && t <= b);
    if (inside) {
      syl += (DUR / n) * (4.2 + r() * 2.5);
      if (syl > 1) {
        syl -= 1;
        sylAmp = r() < 0.18 ? 0.12 : 0.35 + r() * 0.6; // some syllables swallowed
      }
      v += sylAmp * Math.pow(Math.sin(syl * Math.PI), 0.7) * (0.7 + r() * 0.3);
    }
    out[i] = Math.min(1, v);
  }
  return out;
}

function drawWave(g: CanvasRenderingContext2D, peaks: Float32Array, k: number, playing: boolean, r: () => number): void {
  const { width: W, height: H } = g.canvas;
  g.clearRect(0, 0, W, H);
  const mid = H / 2;
  const n = peaks.length;
  const bw = W / n;
  const head = Math.floor(k * n);
  for (let i = 0; i < n; i++) {
    let v = peaks[i];
    if (playing && Math.abs(i - head) < 5) v = Math.min(1, v * (0.75 + r() * 0.6) + r() * 0.06);
    const hh = Math.max(1, v * (H * 0.46));
    g.fillStyle = i < head ? 'rgba(126, 178, 170, 0.92)' : 'rgba(150, 160, 158, 0.28)';
    g.fillRect(i * bw, mid - hh, Math.max(1, bw - 0.6), hh * 2);
  }
  g.fillStyle = 'rgba(150, 160, 158, 0.25)';
  g.fillRect(0, mid, W, 1);
  // playhead
  g.fillStyle = 'rgba(190, 52, 46, 0.95)';
  g.fillRect(Math.min(W - 2, k * W), 0, 2, H);
}
