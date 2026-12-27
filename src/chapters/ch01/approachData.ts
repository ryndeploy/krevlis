import type { Line } from '../../game/dialogue';
import type { Tx } from '../../game/text';
import type { LogRow } from '../../game/signLog';
import type { TenementContents } from '../../world/tenement/contents';
// voiced 2026-12-16 (tools/voice_elevenlabs.py aaron_15..16); the guard again 2026-12-28 (booth_*: the old man)
import GUARD_01 from '../../assets/voice/booth_01.mp3';
import GUARD_02 from '../../assets/voice/booth_02.mp3';
import AARON_15 from '../../assets/voice/aaron_15.mp3';
import GUARD_03 from '../../assets/voice/booth_03.mp3';
import AARON_16 from '../../assets/voice/aaron_16.mp3';
import AARON_29 from '../../assets/voice/aaron_29.mp3';
import GUARD_04 from '../../assets/voice/booth_04.mp3';
// 2026-12-22: the guard asks for the ID first, then for the signature (guard_07 new, guard_01 re-read)
import GUARD_07 from '../../assets/voice/booth_07.mp3';
import AARON_34 from '../../assets/voice/aaron_34.mp3';

/**
 * CHAPTER 01 main version (2026-12-16, user request): the walk in before the third-floor
 * corridor (the report to Ellis before leaving is a radio call: data.ts RADIO.report). Korean and English.
 *
 * Kept to the same rules as the rest of the game:
 * - No new silent thoughts ('self' lines): what Aaron sees is a short note on the thing's state.
 * - Everyone speaks English; every line here is voiced (2026-12-16: the guard behind the booth's glass, Aaron).
 * - Ellis's arrival radio stays where it was: it plays as the corridor fades in (chapter01.ts begin()).
 * - The scene log matches CHAPTER 02's (E-16): 04:29 patrol 12, 04:33-04:36 Ellis, 04:38 Miller in.
 * - Nothing here settles an undecided point.
 */

const N = {
  says: { ko: '에런', en: 'Aaron' },
  guard: { ko: '경비', en: 'Guard' },
} satisfies Record<string, Tx>;

/** The clock at each beat of the walk in (fixed, like CHAPTER 02's). */
export const APPROACH_CLOCK = { street: '04:35', lobby: '04:36', signed: '04:37' };

export const APPROACH_NOTES: Record<string, { name: Tx; body: Tx }> = {
  patrol: { name: { ko: '순찰차', en: 'Patrol car' }, body: { ko: '12호차. 경광등만 켜 두고 비어 있다.', en: 'Unit 12. Lights on, nobody in it.' } },
  ellisCar: { name: { ko: '엘리스의 차', en: "Ellis's car" }, body: { ko: '잠겨 있다. 앞유리에 눈이 얇게 앉았다.', en: 'Locked. A thin layer of snow on the windshield.' } },
  door2f: { name: { ko: '2층 복도 문', en: '2nd floor door' }, body: { ko: '잠기지 않았다. 유리창 너머로 불 켜진 복도가 보인다.', en: 'Not locked. A lit hallway beyond the wire glass.' } },
  boothDoor: { name: { ko: '경비실 문', en: 'Guard booth door' }, body: { ko: '잠겨 있다. 경비원만 드나드는 문이다.', en: 'Locked. Only the guard uses this door.' } },
  basement: { name: { ko: '지하실 문', en: 'Basement door' }, body: { ko: '잠겨 있다. 문틀에 낡은 스티커: "CAM 03".', en: 'Locked. An old sticker on the frame: "CAM 03".' } },
  sceneLog: {
    name: { ko: '현장 출입 기록부', en: 'Scene log' },
    body: {
      ko: '04:29 순찰 12호차 2명 도착, 체인 절단\n04:33 엘리스 형사 진입 — 04:36 퇴장\n04:38 A. 밀러 형사 진입 (본인 서명)',
      en: '04:29 Patrol unit 12, two officers, chain cut\n04:33 Det. Ellis in — 04:36 out\n04:38 Det. A. Miller in (signed)',
    },
  },
};

/**
 * The scene log at the guard booth (game/signLog.ts): the entries before him, and his own row, written in as the
 * page comes up; he draws the signature. CHAPTER 02 (E-16) shows the same rows with his way out added.
 */
export const LOG_ROWS: LogRow[] = [
  { time: '04:29', name: { ko: '순찰 12호차 2명', en: 'Patrol unit 12 (2)' }, unit: { ko: '순찰대', en: 'Patrol' }, purpose: { ko: '도착, 현관 체인 절단', en: 'Arrived, chain cut' }, sign: { hand: 'Unit 12' }, pen: 'gaegu' },
  { time: '04:33', name: { ko: '엘리스', en: 'Ellis' }, unit: { ko: '강력계', en: 'Homicide' }, purpose: { ko: '진입 — 04:36 퇴장', en: 'In — out 04:36' }, sign: { hand: 'Ellis' }, pen: 'brush' },
];

export const APPROACH_LOG: { rows: LogRow[]; mine: LogRow } = {
  rows: LOG_ROWS,
  mine: { time: '04:38', name: { ko: 'A. 밀러', en: 'A. Miller' }, unit: { ko: '강력계', en: 'Homicide' }, purpose: { ko: '현장 조사(307호)', en: 'Scene, apt. 307' } },
};

/**
 * What CHAPTER 01 finds on and in the building's shared things (world/tenement/contents.ts, design v2.6 4 and 7).
 * The ledger's lines: the draft 룡 approved (2026-12-19). No names (the recipient is written as the resident), nothing
 * about the case, nothing for 305–308; the last three are still in the lobby's pile, so no one has signed for them.
 * 307's mailbox: a sealed envelope with no sender, seen through the door; not evidence.
 */
export const APPROACH_BUILDING: TenementContents = {
  liftsOut: true,
  ledger: [
    { date: '02/09', unit: '118', to: { ko: '입주자', en: 'Resident' }, item: { ko: '소형 상자', en: 'Small box' }, signed: true, pen: 'gamja' },
    { date: '02/10', unit: '212', to: { ko: '입주자', en: 'Resident' }, item: { ko: '서류 봉투', en: 'Document envelope' }, signed: true, pen: 'pen' },
    { date: '02/11', unit: '409', to: { ko: '입주자', en: 'Resident' }, item: { ko: '대형 상자', en: 'Large box' }, signed: true, pen: 'gaegu' },
    { date: '02/12', unit: '223', to: { ko: '입주자', en: 'Resident' }, item: { ko: '비닐 포장', en: 'Plastic-wrapped parcel' }, signed: false, pen: 'gamja' },
    { date: '02/13', unit: '116', to: { ko: '입주자', en: 'Resident' }, item: { ko: '상자 2개', en: '2 boxes' }, signed: false, pen: 'pen' },
    { date: '02/13', unit: '414', to: { ko: '입주자', en: 'Resident' }, item: { ko: '소형 상자', en: 'Small box' }, signed: false, pen: 'gaegu' },
  ],
  // 룡's choice (2026-12-19): an envelope with no sender, addressed by hand. Looked at only, through the box's door:
  // not opened, not evidence (design v2.6 3)
  mail307: { address: ['Nathan Cole', 'West Tenements, Apt. 307'], postmark: '12 FEB 2026', noSender: true },
};

/** The ledger on screen (game/paperView.ts): its heading and columns. */
export const LEDGER_PAGE = {
  title: { ko: '택배 수령 대장', en: 'Parcel ledger' },
  cols: [
    { ko: '날짜', en: 'Date' },
    { ko: '호수', en: 'Unit' },
    { ko: '받는 사람', en: 'For' },
    { ko: '물건', en: 'Item' },
    { ko: '가져간 사람 서명', en: 'Taken by (sign)' },
  ],
} satisfies { title: Tx; cols: Tx[] };

export const APPROACH_LINES = {
  // the guard checks the ID first (Aaron holds it to the glass: game/idCard.ts), then asks for the signature
  idAsk: [
    { who: 'npc', name: N.guard, text: { ko: '형사님. 신분증 확인 가능하십니까?', en: 'Detective. Can I see your ID?' }, voice: GUARD_07 },
    { who: 'aaron', name: N.says, text: { ko: '네, 그럼요.', en: 'Yeah, of course.' }, voice: AARON_34 },
  ] satisfies Line[],
  officerIn: [
    { who: 'npc', name: N.guard, text: { ko: '확인되셨습니다. 서명 부탁드립니다.', en: "You're all set. Your signature, please." }, voice: GUARD_01 },
    { who: 'aaron', name: N.says, text: { ko: '네.', en: 'Sure.' }, voice: AARON_29 },
  ] satisfies Line[],
  // after the signature (the booth's guard, behind the glass; 2026-12-16: Aaron no longer reads the time out)
  guardAfter: [
    { who: 'npc', name: N.guard, text: { ko: '307호는 3층입니다. 12호차 두 명이랑 엘리스 형사님만 올라갔다 내려왔습니다.', en: "307's on three. Only unit twelve and Detective Ellis have been up, and they came back down." }, voice: GUARD_02 },
    { who: 'aaron', name: N.says, text: { ko: '엘리스는?', en: "Where's Ellis?" }, voice: AARON_15 },
    { who: 'npc', name: N.guard, text: { ko: '목격자 만나고 계십니다. 올라가시면 무전 주실 겁니다.', en: "With a witness. She'll radio you when you're up." }, voice: GUARD_03 },
    { who: 'aaron', name: N.says, text: { ko: '고마워요.', en: 'Thanks.' }, voice: AARON_16 },
  ] satisfies Line[],
  officerStop: [{ who: 'npc', name: N.guard, text: { ko: '형사님, 출입 기록부 먼저요.', en: 'Detective — the log first.' }, voice: GUARD_04 }] satisfies Line[],
};


