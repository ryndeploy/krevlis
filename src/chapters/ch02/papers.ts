import { paperPhoto, type PaperSheet } from '../../game/paperPhoto';
import { LOG_TEXT, type LogRow } from '../../game/signLog';
import { tr } from '../../game/text';
import type { GameState } from '../../systems/save';
import { APPROACH_LOG } from '../ch01/approachData';
import { SIGNOUT_ROW } from './act01/data';
import { ACT02_EVIDENCE, CUSTODY } from './act02/data';
import { ACT04_EVIDENCE, NOTEBOOK } from './act04/data';
import { formPhoto, marksPhoto } from './act05/papers';

/**
 * The pictures of CHAPTER 02's paper evidence. Taken as each is filed, and made here for a save from before they had
 * one (2026-12-26: their card and the case file showed a black box or nothing).
 */
export async function photographPapers(st: GameState, custodySign?: string): Promise<void> {
  const by = (img?: string): LogRow['sign'] => (img ? { img } : { hand: 'A. Miller' });
  const sheets: Record<string, () => PaperSheet> = {
    scene_log: () => ({
      title: LOG_TEXT.title,
      sub: LOG_TEXT.sub,
      cols: LOG_TEXT.cols,
      rows: [...APPROACH_LOG.rows, { ...APPROACH_LOG.mine, sign: by(st.signature?.ch01) }, { ...SIGNOUT_ROW, sign: by(st.signature?.ch02) }],
    }),
    custody: () => {
      const sign = by(custodySign ?? st.signature?.ch02 ?? st.signature?.ch01);
      return { title: CUSTODY.title, sub: CUSTODY.sub, cols: CUSTODY.cols, rows: [{ ...CUSTODY.recorder, sign }, { ...CUSTODY.phone, sign }] };
    },
    // no paper came with David's call: what Aaron wrote down of it
    prelim: () => {
      const ev = ACT02_EVIDENCE[1];
      return { title: ev.name, sub: ev.place ?? ev.name, note: tr(ev.detail).split(/(?<=[.다])\s+(?=\S)/) };
    },
    noise_log: () => ({ title: ACT04_EVIDENCE[0].name, sub: { ko: '306호 P. 오설리번', en: "306, P. O'Sullivan" }, note: NOTEBOOK.map((n) => tr(n)) }),
  };
  for (const [id, sheet] of Object.entries(sheets)) {
    if (!st.evidence.includes(id) || st.photos[id]) continue;
    const pic = await paperPhoto(sheet());
    if (pic) st.photos[id] = pic;
  }
  for (const [id, draw] of [['rental_form', formPhoto], ['scratch_marks', marksPhoto]] as const) {
    if (!st.evidence.includes(id) || st.photos[id]) continue;
    const pic = await draw();
    if (pic) st.photos[id] = pic;
  }
}
