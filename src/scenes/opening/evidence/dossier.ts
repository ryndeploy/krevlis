import { h } from '../../../core/stage';
import { EVIDENCE_BY_ID, VICTIM } from '../../../chapters/ch01/data';
import { t, type StringKey } from '../../../i18n';
import { audio } from '../../../systems/audio';
import { bgImage, ko, photo, typed, nextFrameAdd, type ShotCtx } from './assets';
import { evTag, filmLayers, postIt, redact, scribble, tapeStrip, underline } from './paperKit';
import { makeStamp } from './stamp';
import { CASE_NO } from './tapeShot';

const SVG = 'http://www.w3.org/2000/svg';

/** One piece of paper or print on the folder, in 1920×1080 stage pixels. */
function piece(el: HTMLElement, x: number, y: number, w: number, rot: number, hgt?: number): HTMLElement {
  el.classList.add('ev-piece');
  Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px` });
  if (hgt) el.style.height = `${hgt}px`;
  el.style.setProperty('--r', `${rot}deg`);
  return el;
}

/** A print: photo + optional evidence tag, white border, held by tape or a clip. */
function print(key: Parameters<typeof photo>[0], opts: { tag?: string; ts?: string; cls?: string; hold?: 'tape' | 'clip' } = {}): HTMLElement {
  const kids: HTMLElement[] = [photo(key)];
  if (opts.ts) kids.push(h('div', { class: 'ev-cctv-ts', text: opts.ts }));
  if (opts.tag) kids.push(evTag(opts.tag));
  if (opts.hold === 'tape') kids.push(tapeStrip());
  if (opts.hold === 'clip') kids.push(h('div', { class: 'ev-clip' }));
  return h('div', { class: `ev-print ${opts.cls ?? ''}` }, kids);
}

function sheet(cls: string, kids: (HTMLElement | SVGElement | string)[], paperPos = '50% 50%'): HTMLElement {
  const el = h('div', { class: `ev-paper ${cls}` }, kids as HTMLElement[]);
  bgImage(el, 'paper');
  el.style.backgroundPosition = paperPos;
  return el;
}

const line = (...kids: (HTMLElement | string)[]) => h('div', { class: 'ev-line' }, kids as HTMLElement[]);
const T = (s: string, seed: number) => typed(s, seed);

/**
 * THE MIRROR CASE DOSSIER — an open case folder; each victim's record lands on it
 * in turn (a typed report, an index card, a notebook page, a statement, a family
 * snapshot — no two alike), then red string ties them together and the case
 * stamp comes down on top of everything.
 */
export async function dossierShot(ctx: ShotCtx, layer: HTMLElement, t0: number): Promise<void> {
  const note = t('op.note');
  const vText = (i: number) => t(`op.v${i}` as StringKey).replace(/^[^—]*—\s*/, ''); // the trait, without "피해자 N —"
  const body = EVIDENCE_BY_ID.get('body');
  const idcard = EVIDENCE_BY_ID.get('idcard');
  const scrawl = EVIDENCE_BY_ID.get('scrawl');
  const stampsP = Promise.all([
    makeStamp({ lines: [t('op.stamp')], size: 104, border: 'double', seed: 1, lightSide: 1 }),
    makeStamp({ lines: [ko() ? '1차 현장' : 'PRIMARY SCENE'], size: 30, border: 'box', seed: 2, lightSide: 0, family: '"Nanum Gothic Coding", "Special Elite", monospace' }),
    makeStamp({ lines: [ko() ? '대조 요망' : 'CROSS-CHECK'], size: 30, border: 'box', seed: 3, family: '"Nanum Gothic Coding", "Special Elite", monospace' }),
    makeStamp({ lines: [ko() ? '미해결' : 'UNSOLVED'], size: 34, border: 'double', seed: 4, lightSide: 0, family: '"Nanum Gothic Coding", "Special Elite", monospace' }),
  ]);

  const desk = h('div', { class: 'ev-desk' });
  bgImage(desk, 'folder');
  const tab = h('div', { class: 'ev-folder-label' }, [T(t('op.files.title'), 2), h('br'), T(`${ko() ? '사건 번호' : 'CASE NO.'} ${CASE_NO}  —  `, 3), redact(6, 1)]);
  desk.append(tab);

  // ---------------------------------------------------------------- victim 1 — the typed report
  const v1Trait = h('span', {}, [T(vText(1), 101)]);
  const g1 = [
    piece(print('scene1', { tag: body?.no ?? 'E-02', cls: 'ev-print-wide' }), 70, 610, 360, -6),
    piece(
      sheet('ev-report', [
        h('div', { class: 'ev-doc-head' }, [T(ko() ? '사건 기록' : 'CASE RECORD', 104), h('span', { class: 'ev-doc-no' }, [T(`${CASE_NO}-01`, 105)])]),
        h('div', { class: 'ev-rule' }),
        line(T(ko() ? `피 해 자   ${VICTIM.ko} (41)` : `VICTIM    ${VICTIM.en} (41)`, 106)),
        line(T(ko() ? '직    업   야간 경비원' : 'OCCUPATION night guard', 107)),
        line(T(ko() ? '발    견   2026.02.14  04:12' : 'FOUND     2026.02.14  04:12', 108)),
        line(T(ko() ? '장    소   웨스트 공동주택 307호' : 'PLACE     West Tenements, Apt. 307', 109)),
        line(T(ko() ? '사    인   후두부 둔기 손상' : 'CAUSE     blunt trauma, occiput', 110)),
        line(T(ko() ? '신체 특징  ' : 'MARKS     ', 111), v1Trait),
        line(T(ko() ? '현장 문구  ' : 'ON WALL   ', 112), T(scrawl?.summary[ko() ? 'ko' : 'en'] ?? '', 113)),
        h('div', { class: 'ev-rule' }),
        line(T(ko() ? '참고 증거  ' : 'EXHIBITS  ', 114), T(`${body?.no ?? 'E-02'} · ${idcard?.no ?? 'E-03'} · ${scrawl?.no ?? 'E-01'} · `, 115), redact(4, 2)),
        h('div', { class: 'ev-stamp-slot ev-slot-1' }),
      ], '30% 20%'),
      120,
      170,
      420,
      -2,
    ),
    piece(print('v1', { tag: idcard?.no ?? 'E-03', hold: 'clip', cls: 'ev-print-id' }), 395, 140, 190, 5),
    piece(print('cctv1', { ts: 'CAM 07  2026-02-14  04:12:44', cls: 'ev-print-cctv', hold: 'tape' }), 300, 690, 380, 3),
    piece(postIt(note, 'ev-pi-1'), 430, 470, 150, 7),
  ];
  const u1 = underline(v1Trait, 1);
  u1.classList.add('is-hidden');

  // ---------------------------------------------------------------- victim 2 — index card + hand
  const v2Trait = h('span', {}, [T(vText(2), 201)]);
  const g2 = [
    piece(print('hand', { tag: 'M2-07', cls: 'ev-print-wide' }), 560, 440, 340, 2.5),
    piece(
      h('div', { class: 'ev-card' }, [
        line(T(ko() ? '피해자 2' : 'VICTIM 2', 202), h('span', { class: 'ev-card-no' }, [T('M-2', 203)])),
        line(T(ko() ? '성명 ' : 'NAME ', 204), redact(5, 3)),
        line(T(ko() ? '연령 ' : 'AGE  ', 205), redact(2, 4), T(ko() ? '   발견 ' : '   FOUND ', 206), redact(6, 5)),
        line(v2Trait),
        scribble(note, 'ev-card-note', 'red'),
      ]),
      600,
      170,
      330,
      3.5,
    ),
    piece(print('v2', { cls: 'ev-print-polaroid', hold: 'tape' }), 820, 120, 200, -5),
    piece(print('cctv2', { ts: 'CAM 02  ████-██-██  ██:██', cls: 'ev-print-cctv' }), 640, 760, 330, -2),
  ];
  const u2 = underline(v2Trait, 2);
  u2.classList.add('is-hidden');

  // ---------------------------------------------------------------- victim 3 — a torn notebook page
  const v3Trait = scribble(`${ko() ? '피해자 3' : 'Victim 3'} — ${vText(3)}`, 'ev-nb-l', 'pencil');
  const g3 = [
    piece(
      h('div', { class: 'ev-notebook' }, [
        scribble(ko() ? '02.' : 'Feb.', 'ev-nb-date', 'pencil'),
        v3Trait,
        h('div', { class: 'ev-nb-l ev-hand ev-hand-pencil' }, [ko() ? '주변인 진술 — ' : 'neighbours — ', redact(8, 6)]),
        h('div', { class: 'ev-nb-l ev-hand ev-hand-pencil' }, [ko() ? '마지막 목격 — ' : 'last seen — ', redact(6, 7)]),
        scribble(`→ ${note}`, 'ev-nb-l ev-nb-red', 'red'),
      ]),
      930,
      360,
      330,
      -3,
      420,
    ),
    piece(print('v3', { cls: 'ev-print-sq', hold: 'tape' }), 1130, 300, 210, 6),
    piece(print('nails', { tag: 'M3-11', cls: 'ev-print-wide' }), 900, 730, 300, -4),
  ];

  // ---------------------------------------------------------------- victim 4 — a statement, its sentence blacked out
  const g4 = [
    piece(
      sheet('ev-statement', [
        h('div', { class: 'ev-doc-head' }, [T(ko() ? '진술 기록' : 'STATEMENT', 401), h('span', { class: 'ev-doc-no' }, [T('M-4  D-', 402), redact(3, 8)])]),
        h('div', { class: 'ev-rule' }),
        line(T(ko() ? '진술인  ' : 'GIVEN BY ', 403), redact(6, 9)),
        line(T(ko() ? '특이사항 ' : 'NOTE     ', 404), T(vText(4), 405)),
        h('div', { class: 'ev-rule' }),
        line(T('“', 406), redact(13, 10), T('”', 407)),
        line(T('“', 408), redact(13, 10), T('”', 409)),
        line(T('“', 410), redact(13, 10), T('”', 411)),
        scribble(ko() ? '같은 문장 — 3회' : 'same sentence ×3', 'ev-st-margin', 'pen'),
        h('div', { class: 'ev-stamp-slot ev-slot-2' }),
      ], '70% 60%'),
      1260,
      150,
      400,
      1.5,
    ),
    piece(print('v4', { cls: 'ev-print-id', hold: 'clip' }), 1560, 120, 180, -3),
    piece(postIt(note, 'ev-pi-4'), 1540, 470, 150, -6),
  ];

  // ---------------------------------------------------------------- victim 5 — the family photo
  const g5 = [
    piece(print('family', { tag: 'M5-02', cls: 'ev-print-old' }), 1320, 610, 420, -4),
    piece(print('v5', { cls: 'ev-print-sq', hold: 'tape' }), 1680, 560, 170, 7),
    piece(
      sheet('ev-slip', [line(T(ko() ? '피해자 5 — ' : 'VICTIM 5 — ', 501), T(vText(5), 502)), scribble(note, 'ev-slip-note', 'red'), h('div', { class: 'ev-stamp-slot ev-slot-3' })], '10% 90%'),
      1440,
      910,
      380,
      2,
    ),
  ];

  const groups = [g1, g2, g3, g4, g5];
  for (const g of groups) desk.append(...g);

  // red string between the files, pinned
  const strings = document.createElementNS(SVG, 'svg');
  strings.setAttribute('class', 'ev-strings');
  strings.setAttribute('viewBox', '0 0 1920 1080');
  const pins: [number, number][] = [
    [520, 240],
    [760, 210],
    [1080, 420],
    [1460, 220],
    [1520, 660],
  ];
  const links: [number, number][] = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [0, 2],
    [2, 4],
  ];
  const paths = links.map(([a, b]) => {
    const [x1, y1] = pins[a];
    const [x2, y2] = pins[b];
    const sag = Math.hypot(x2 - x1, y2 - y1) * 0.07;
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', `M ${x1} ${y1} Q ${(x1 + x2) / 2} ${(y1 + y2) / 2 + sag} ${x2} ${y2}`);
    p.setAttribute('pathLength', '1');
    strings.append(p);
    return p;
  });
  const pinEls = pins.map(([x, y]) => {
    const c = document.createElementNS(SVG, 'circle');
    c.setAttribute('cx', String(x));
    c.setAttribute('cy', String(y));
    c.setAttribute('r', '7');
    c.setAttribute('class', 'ev-pin');
    strings.append(c);
    return c;
  });
  desk.append(strings);

  const stampWrap = h('div', { class: 'ev-big-stamp' });
  desk.append(stampWrap);

  const [grain, dust] = filmLayers();
  const grade = h('div', { class: 'ev-grade' });
  layer.append(desk, grade, grain, dust);
  nextFrameAdd(layer, 'is-on');

  // place the small stamps once they are drawn (they sit on their documents)
  void stampsP.then(([big, s1, s2, s3]) => {
    stampWrap.append(big);
    const slots = desk.querySelectorAll<HTMLElement>('.ev-stamp-slot');
    [s1, s2, s3].forEach((s, i) => slots[i]?.append(s));
  });

  // ---- sequence
  for (let i = 0; i < groups.length; i++) {
    await ctx.until(t0 + 0.6 + i * 2.2);
    if (ctx.skipped) return;
    for (let k = 0; k < groups[i].length; k++) {
      const el = groups[i][k];
      window.setTimeout(() => {
        el.classList.add('is-on');
        if (k === 0 || el.classList.contains('ev-paper')) audio.move();
      }, k * 260);
    }
    // the trait gets its red line once the paper has settled
    if (i === 0) window.setTimeout(() => u1.classList.remove('is-hidden'), 1300);
    if (i === 1) window.setTimeout(() => u2.classList.remove('is-hidden'), 1300);
  }
  await ctx.until(t0 + 11.2);
  if (ctx.skipped) return;
  pinEls.forEach((p) => p.classList.add('is-on'));
  paths.forEach((p, i) => window.setTimeout(() => p.classList.add('is-on'), 120 + i * 140));
  await ctx.until(t0 + 12.4);
  if (ctx.skipped) return;
  stampWrap.classList.add('is-on');
  desk.classList.add('is-thud');
  audio.boom();
  await ctx.until(t0 + 14.8);
}
