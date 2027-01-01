import type { Line } from '../../../game/dialogue';
import type { Tx } from '../../../game/text';
import type { EvidenceDef } from '../../../game/types';
import type { LogRow } from '../../../game/signLog';
import MAYA_07 from '../../../assets/voice/maya_07.mp3';
import MAYA_08 from '../../../assets/voice/maya_08.mp3';
import MAYA_09 from '../../../assets/voice/maya_09.mp3';
import AARON_44 from '../../../assets/voice/aaron_44.mp3';
import MAYA_10 from '../../../assets/voice/maya_10.mp3';
import ELLIS_27 from '../../../assets/voice/ellis_27.mp3';
import ELLIS_28 from '../../../assets/voice/ellis_28.mp3';
import ELLIS_29 from '../../../assets/voice/ellis_29.mp3';
import ELLIS_30 from '../../../assets/voice/ellis_30.mp3';
import ELLIS_31 from '../../../assets/voice/ellis_31.mp3';
import AARON_45 from '../../../assets/voice/aaron_45.mp3';
import ELLIS_32 from '../../../assets/voice/ellis_32.mp3';
import DAVID_05 from '../../../assets/voice/david_05.mp3';
import DAVID_06 from '../../../assets/voice/david_06.mp3';
import DAVID_07 from '../../../assets/voice/david_07.mp3';
import AARON_46 from '../../../assets/voice/aaron_46.mp3';
import DAVID_08 from '../../../assets/voice/david_08.mp3';
import HELENA_12 from '../../../assets/voice/helena_12.mp3';
import AARON_47 from '../../../assets/voice/aaron_47.mp3';

/**
 * CHAPTER 02 · ACT 02 "THE CASE FILE" (design: ACT 02 세부 설계, 2026-12-20 초안; 룡 said go ahead the same day).
 * Every line below is the document's script. No inner voice (C-08); a check states the thing only. Every spoken line is
 * recorded (tools/voice_elevenlabs.py, 2027-01-01).
 */

export const ACT02_STEPS = ['start', 'handover_done', 'ellis_done', 'call_done', 'board_done', 'done'] as const;
export type Act02Step = (typeof ACT02_STEPS)[number];

export const CHOICE_KEY = { ellis: 'ch02.a02.ellis', board: 'ch02.a02.board' } as const;

/** Clock (06:00 ~ 06:50). The document fixes only the ACT's span; these are inside it. */
export const CLOCK = { start: '06:00', handover: '06:05', call: '06:20' } as const;

export const OBJ = { handover: { ko: '증거 인계', en: 'Hand over the evidence' } as Tx };

export const ACT02_EVIDENCE: EvidenceDef[] = [
  {
    id: 'custody',
    no: 'E-19',
    required: true,
    name: { ko: '증거 인계서', en: 'Chain of custody form' },
    place: { ko: '경찰서 — 증거 접수 창구', en: 'Station, evidence intake' },
    summary: { ko: '녹음기와 휴대폰을 마야에게 넘긴 인계서', en: 'The recorder and the phone, released to Maya' },
    detail: { ko: '녹음기(E-09)와 휴대폰(E-05)을 감식에 넘긴 증거 인계서. 인계자 칸에 에런의 서명.', en: "The custody form for the recorder (E-09) and the phone (E-05), released to the lab. Aaron's signature in 'released by'." },
  },
  {
    id: 'prelim',
    no: 'E-20',
    required: true,
    name: { ko: '검시 예비 소견', en: 'Preliminary autopsy findings' },
    place: { ko: '경찰서 강력계 — 데이비드 전화', en: 'Station, Homicide — David on the phone' },
    summary: { ko: '후두부 한 번. 사망 시각 3시~5시', en: 'One blow to the back of the head. Death between three and five' },
    detail: { ko: '데이비드의 예비 소견. 후두부에 한 번 맞은 것이 사인. 사망 시각은 3시에서 5시 사이. 손톱 밑 검사는 보냈다.', en: "David's preliminary: one blow to the back of the head killed him. Time of death between three and five. Nail scrapings sent off." },
  },
];

const N = {
  aaron: { ko: '에런', en: 'Aaron' },
  ellis: { ko: '엘리스', en: 'Ellis' },
  maya: { ko: '마야', en: 'Maya' },
  helena: { ko: '헬레나', en: 'Helena' },
  david: { ko: '데이비드', en: 'David' },
} satisfies Record<string, Tx>;
const say = (who: Line['who'], name: Tx) => (ko: string, en: string, voice?: string): Line => ({ who, name, text: { ko, en }, voice });
const aaron = say('aaron', N.aaron);
const ellis = say('npc', N.ellis);
const maya = say('npc', N.maya);
const helena = say('npc', N.helena);
const david = say('phone', N.david);

// ------------------------------------------------------------------ 증거 접수 창구 — 마야
export const MAYA_OPEN: Line[] = [maya("증거 인계서야. '인계자' 칸에 서명해.", 'Chain of custody. Sign where it says released by.', MAYA_07)];
/** Without the phone: CSU's bagged one goes on the form too (E-05 comes with it). */
export const MAYA_NOPHONE: Line[] = [maya('감식반이 방에서 휴대폰을 담아 왔어. 그것도 서명해.', 'CSU bagged a phone from the room. Sign for that too.', MAYA_08)];
export const MAYA_AFTER: Line[] = [
  maya('휴대폰 먼저. 통화, 문자, 음성 메모. 테이프는 더 걸려.', 'Phone first. Calls, texts, voice memos. The tape takes longer.', MAYA_09),
  aaron('얼마나 걸려?', 'How long?', AARON_44),
  maya('휴대폰은 정오까지. 테이프는 하루 줘.', 'Phone by noon. The tape, give me the day.', MAYA_10),
];

/** The form (E-19): Aaron's own row is the one he signs. */
export const CUSTODY = {
  title: { ko: '증거 인계서', en: 'Chain of custody' } as Tx,
  sub: { ko: '사건 0214-K · 인계자 A. 밀러(강력계) → 인수자 마야(감식)', en: 'Case 0214-K · released by A. Miller (Homicide) to Maya (lab)' } as Tx,
  cols: [
    { ko: '시각', en: 'Time' },
    { ko: '증거', en: 'Item' },
    { ko: '번호', en: 'No.' },
    { ko: '인계', en: 'Transfer' },
    { ko: '인계자 서명', en: 'Released by' },
  ] as Tx[],
  recorder: { time: CLOCK.handover, name: { ko: '휴대용 녹음기', en: 'Cassette recorder' }, unit: { ko: 'E-09', en: 'E-09' }, purpose: { ko: '밀러 → 마야', en: 'Miller → Maya' } } as LogRow,
  phone: { time: CLOCK.handover, name: { ko: '피해자의 휴대폰', en: "Victim's phone" }, unit: { ko: 'E-05', en: 'E-05' }, purpose: { ko: '밀러 → 마야', en: 'Miller → Maya' } } as LogRow,
};

// ------------------------------------------------------------------ 강력계 — 엘리스
export const ELLIS_COFFEE: Line[] = [ellis('블랙, 설탕 없이. 필요해 보여서.', 'Black, no sugar. You look like you need it.', ELLIS_27)];
export const ELLIS_DESKLOG: Line[] = [ellis('데스크 기록. 4시 10분에 그 번호로 한 통. 아무도 안 받았어.', 'Desk log. Four-ten, one call from his number. Nobody picked up.', ELLIS_28)];
export const ELLIS_SUPER: Line[] = [ellis('난 건물 맡아. 관리인 말로는 모든 호실 열쇠가 자기한테 있대.', 'I’m on the building. The super says he’s got keys to every unit.', ELLIS_29)];
export const CHOICE3 = [
  { id: 'chain', text: { ko: '그럼 자물쇠보다 체인이 중요해.', en: 'Then the chain matters more than the lock.' } },
  { id: 'whereabouts', text: { ko: '관리인 동선 받아 와. 밤새 전부.', en: 'Get his whereabouts. All night.' } },
  { id: 'silent', text: { ko: '(대답하지 않음)', en: '(Say nothing)' } },
] as const;
export type Choice3 = (typeof CHOICE3)[number]['id'];
export const CHOICE3_REPLY: Record<Choice3, Line[]> = {
  chain: [ellis('그 사람 말고 누가 들어갔는지 물어볼게.', 'I’ll ask him who else has been inside.', ELLIS_30)],
  whereabouts: [ellis('그 사람을 의심해?', 'You think it’s him?', ELLIS_31), aaron('목록에 올린 것뿐이야.', 'I think it’s a list.', AARON_45)],
  silent: [ellis('…알았어. 커피나 마셔.', '...Okay. Drink your coffee.', ELLIS_32)],
};

// ------------------------------------------------------------------ 에런 책상 — 데이비드 전화
export const DAVID_CALL: Line[] = [
  david('밀러. 예비 소견이니까 인용하지 마.', 'Miller. Preliminary, so don’t quote me.', DAVID_05),
  david('후두부에 한 번. 그게 사인이야.', 'One blow, back of the head. That’s what killed him.', DAVID_06),
  david('사망 시각은 3시에서 5시 사이. 정밀 검시 전엔 더 못 좁혀.', 'Time of death, between three and five. I can’t narrow it before the full exam.', DAVID_07),
  aaron('손톱 밑은?', 'Anything under the nails?', AARON_46),
  david('보냈어. 내일 물어봐.', 'Sent off. Ask me tomorrow.', DAVID_08),
];

// ------------------------------------------------------------------ 사건 보드 — 시간 띠, 선택 4
export const STRIP = {
  title: { ko: '사건 보드 — 시간 띠', en: 'Case board — timeline' } as Tx,
  tod: { ko: '사망 추정 시각', en: 'Est. time of death' } as Tx,
  todSpan: '03:00 – 05:00',
  door: { ko: '위층 문 닫히는 소리', en: 'A door shuts upstairs' } as Tx,
  call: { ko: '데스크로 온 0초 통화', en: 'A zero-second call to the desk' } as Tx,
  found: { ko: '순찰대 도착', en: 'Patrol arrives' } as Tx,
  left: { ko: '에런이 307호를 나옴', en: 'Aaron leaves 307' } as Tx,
  log: { ko: '경비실 출입 기록 서명 (E-16)', en: 'Scene log signed (E-16)' } as Tx,
  pin: { ko: 'ENTER 사망 추정 시각 꽂기', en: 'ENTER pin the time of death' } as Tx,
  first: { ko: '먼저 볼 것', en: 'Look at first' } as Tx,
};
/** 선택 4: what goes up under 먼저 볼 것 (recorded only, compared in ACT 12). */
export const CHOICE4: { id: string; text: Tx; when?: 'phone' | 'door' }[] = [
  { id: 'call', text: { ko: '04:10 통화', en: 'The 04:10 call' }, when: 'phone' },
  { id: 'door', text: { ko: '4시쯤 문 소리', en: 'The door around four' }, when: 'door' },
  { id: 'chain', text: { ko: '체인', en: 'The chain' } },
  { id: 'words', text: { ko: '벽 문장', en: 'The words on the wall' } },
];

// ------------------------------------------------------------------ 나가기 — 헬레나
export const HELENA_OUT: Line[] = [
  helena('밀러. 직장과 생활. 이론 말고 사람을 가져와.', 'Miller. His job, his life. Bring me people, not theories.', HELENA_12),
  aaron('알겠습니다.', 'Yes, ma’am.', AARON_47),
];

/** Checks (C-08: the thing's state only), the document's words. */
export const CHECKS = {
  ellisdesk: { name: { ko: '엘리스의 책상', en: "Ellis's desk" }, state: { ko: '서랍 여전히 잠김', en: 'Drawer still locked' } },
  coffee: { name: { ko: '엘리스가 둔 커피', en: 'The coffee Ellis left' }, state: { ko: '종이컵 둘. 하나는 에런 몫', en: "Two paper cups. One is Aaron's" } },
} satisfies Record<string, { name: Tx; state: Tx }>;

export const NAMES = {
  intake: { ko: '증거 접수 창구', en: 'Evidence intake' } as Tx,
  ellis: { ko: '엘리스', en: 'Ellis' } as Tx,
  phone: { ko: '책상 전화', en: 'Desk phone' } as Tx,
  board: { ko: '사건 보드', en: 'Case board' } as Tx,
  keys: { ko: '차량 열쇠 보드', en: 'Car key board' } as Tx,
  car: { ko: '강력계 공용차', en: 'Pool car' } as Tx,
};
