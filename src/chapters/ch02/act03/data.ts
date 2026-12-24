import type { Tx } from '../../../game/text';
import type { EvidenceDef } from '../../../game/types';

/**
 * CHAPTER 02 · ACT 03 "THE VICTIM'S LIFE" (design: 챕터 2 기획서, 증거·조사 목록 E-21, E-22). Only what the document fixes
 * is here. Its script is not written yet, so there is no line, no Tommy, no Noah; nor what is in Nathan's locker (E-23).
 */

export const ACT03_STEPS = ['start', 'roster_done'] as const;
export type Act03Step = (typeof ACT03_STEPS)[number];

/** The document says only "morning"; ACT 02 ends at 06:50 and the clock runs near real time. */
export const CLOCK = { booth: '07:30' } as const;

export const OBJ = {
  roster: { ko: '제분소 경비실에서 네이선의 근무 기록 확인', en: "Check Nathan's shifts at the mill's guard booth" },
  car: { ko: '공용차로 돌아가기', en: 'Go back to the pool car' },
} satisfies Record<string, Tx>;

export const NAMES = {
  roster: { ko: '근무표', en: 'Shift roster' },
  gatelog: { ko: '출입 일지', en: 'Gate log' },
  car: { ko: '강력계 공용차', en: 'Pool car' },
} satisfies Record<string, Tx>;

export const ACT03_EVIDENCE: EvidenceDef[] = [
  {
    id: 'mill_roster',
    no: 'E-21',
    required: true,
    name: { ko: '제분소 근무표', en: 'Mill shift roster' },
    place: { ko: '제분소 — 경비실 벽', en: 'Sawmill, on the guard booth wall' },
    summary: { ko: '네이선은 13일 밤 근무로 되어 있었다', en: 'Nathan was down for the night of the 13th' },
    detail: { ko: '제분소 경비실의 2월 근무표. 네이선 콜은 13일 밤 근무로 되어 있었다.', en: "The guard booth's February roster. Nathan Cole was down for the night of the 13th." },
  },
  {
    id: 'mill_gatelog',
    no: 'E-22',
    required: false,
    name: { ko: '경비실 출입 일지', en: 'Gate log' },
    place: { ko: '제분소 — 경비실 책상', en: 'Sawmill, on the guard booth desk' },
    summary: { ko: '근무표와 글씨가 다른 줄이 있다', en: 'Some lines are in a different hand from the roster' },
    detail: { ko: '제분소 정문의 출입 일지. 근무표와 글씨가 다른 줄이 있다.', en: "The mill gate's log. Some lines are in a different hand from the roster." },
  },
];
