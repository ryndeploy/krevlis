import type { Tx } from '../../../game/text';
import type { EvidenceDef } from '../../../game/types';
import type { LogRow } from '../../../game/signLog';
import type { Line } from '../../../game/dialogue';
// Recorded lines reused from the earlier CHAPTER 02 recordings (2026-12-16) ONLY where the English is word for word the
// new script's. Every other line is subtitle-only until 룡 approves new Ellis/Aaron recordings.
import ELLIS_08 from '../../../assets/voice/ellis_08.mp3';
import ELLIS_09 from '../../../assets/voice/ellis_09.mp3';
import AARON_19 from '../../../assets/voice/aaron_19.mp3';
import ELLIS_11 from '../../../assets/voice/ellis_11.mp3';
import AARON_20 from '../../../assets/voice/aaron_20.mp3';
import ELLIS_12 from '../../../assets/voice/ellis_12.mp3';
import ELLIS_14 from '../../../assets/voice/ellis_14.mp3';
import ELLIS_16 from '../../../assets/voice/ellis_16.mp3';
import ELLIS_17 from '../../../assets/voice/ellis_17.mp3';
import AARON_24 from '../../../assets/voice/aaron_24.mp3';
import ELLIS_18 from '../../../assets/voice/ellis_18.mp3';
import AARON_25 from '../../../assets/voice/aaron_25.mp3';
import ELLIS_19 from '../../../assets/voice/ellis_19.mp3';
import AARON_26 from '../../../assets/voice/aaron_26.mp3';
import AARON_27 from '../../../assets/voice/aaron_27.mp3';
import AARON_28 from '../../../assets/voice/aaron_28.mp3';
// APPROVED by 룡 2026-12-20 (STEP 13): Helena and Maya recorded 2026-12-16, word for word the new script
import HELENA_01 from '../../../assets/voice/helena_01.mp3';
import HELENA_05 from '../../../assets/voice/helena_05.mp3';
import HELENA_06 from '../../../assets/voice/helena_06.mp3';
import HELENA_07 from '../../../assets/voice/helena_07.mp3';
import HELENA_10 from '../../../assets/voice/helena_10.mp3';
// the assignments again, slower (룡 2026-12-20: helena_09 came out all at once), take 1, approved 2026-12-20
import HELENA_11 from '../../../assets/voice/helena_11.mp3';
// Maya, a third voice (Clara, mid-to-late twenties, 2026-12-20, take 1; Elaris too young, Elisabeth too old): approved by 룡 2026-12-20
import MAYA_05 from '../../../assets/voice/maya_05.mp3';
import MAYA_06 from '../../../assets/voice/maya_06.mp3';
import ELLIS_21 from '../../../assets/voice/ellis_21.mp3';
// New recordings (2026-12-19, take 1, approved by 룡 the same day): the new script's lines the old recordings did not match
import AARON_30 from '../../../assets/voice/aaron_30.mp3';
import ELLIS_23 from '../../../assets/voice/ellis_23.mp3';
import AARON_31 from '../../../assets/voice/aaron_31.mp3';
import ELLIS_24 from '../../../assets/voice/ellis_24.mp3';
import ELLIS_25 from '../../../assets/voice/ellis_25.mp3';
import AARON_32 from '../../../assets/voice/aaron_32.mp3';
import AARON_33 from '../../../assets/voice/aaron_33.mp3';
import ELLIS_26 from '../../../assets/voice/ellis_26.mp3';

/**
 * CHAPTER 02 ACT 01 "AFTER THE SCENE" — its data (design doc "KREVLIS 챕터 2 기획서", ACT 01 세부 설계, 2026-12-19 새 판).
 * Lines and texts are the document's, word for word. Contents the document leaves TBD (307's mail, the parcel ledger)
 * are not written here.
 */

/** Steps of the act, in order (design: 단계와 저장). A loaded game restarts at the start of its step. */
export type Act01Step = 'stairs' | 'lobby_done' | 'street_done' | 'arrived' | 'done';
export const ACT01_STEPS: Act01Step[] = ['stairs', 'lobby_done', 'street_done', 'arrived', 'done'];

/**
 * The game clock at the act's beats (2월 14일 05:06 ~ 05:50). Only the two ends are the document's.
 * `signed` 05:08 (the scene log's sign-out time) and the filing time 05:40 (act01.ts FILED_AT): confirmed by 룡, 2026-12-20.
 */
export const CLOCK = {
  stairs: '05:06',
  signed: '05:08',
  brief: '05:50',
} as const;

/** Objectives the document names (동선과 목표). Beats it gives none for keep the last one up. */
export const OBJ: Record<'stairs' | 'signout' | 'record', Tx> = {
  stairs: { ko: '1층으로 내려가기', en: 'Go down to the ground floor' },
  signout: { ko: '출입 기록에 나간 시각 서명', en: 'Sign out on the scene log' },
  record: { ko: '사건 기록 작성·제출', en: 'Write up and file the case record' },
};

/** ACT 01's evidence (증거·조사 목록, E-16 to E-18). Pop-ups state the thing only (C-08). */
export const ACT01_EVIDENCE: EvidenceDef[] = [
  {
    id: 'scene_log',
    no: 'E-16',
    required: true,
    name: { ko: '현장 출입 기록부', en: 'Scene log' },
    place: { ko: '1층 로비 — 경비실', en: 'Ground floor lobby, guard booth' },
    summary: { ko: '누가 몇 시에 307호에 들어갔는지', en: 'Who went in to 307, and when' },
    detail: {
      ko: '경비실 서류 구멍 앞의 현장 출입 기록부. 누가 몇 시에 307호에 들어갔는지 적혀 있다.',
      en: 'The scene log at the guard booth slot. Who went in to 307, and when.',
    },
  },
  {
    id: 'mailbox',
    no: 'E-17',
    required: false,
    name: { ko: '307호 우편함', en: 'Mailbox 307' },
    place: { ko: '1층 로비 — 우편함 벽', en: 'Ground floor lobby, the mailbox wall' },
    summary: { ko: '우편 다섯 통. 소인은 2월 9일부터 13일까지. 하나도 뜯지 않았다.', en: 'Five pieces of mail. Postmarked February 9 to 13. None opened.' },
    detail: {
      ko: '우편 다섯 통. 소인은 2월 9일부터 13일까지. 하나도 뜯지 않았다.\n2/9 Graves Hill Power — Account notice\n2/10 Quick Stop — Weekly deals\n2/11 Ruby’s Diner — Two for one\n2/12 Graves Hill Sawmill — Payroll\n2/13 Policy renewal notice',
      en: 'Five pieces of mail. Postmarked February 9 to 13. None opened.\n2/9 Graves Hill Power — Account notice\n2/10 Quick Stop — Weekly deals\n2/11 Ruby’s Diner — Two for one\n2/12 Graves Hill Sawmill — Payroll\n2/13 Policy renewal notice',
    },
  },
  {
    id: 'case_record1',
    no: 'E-18',
    required: true,
    name: { ko: '제출한 사건 기록(1차)', en: 'Filed case record (1st)' },
    place: { ko: '경찰서 강력계 — 에런의 책상', en: "Station, Homicide — Aaron's desk" },
    summary: { ko: '제출한 그대로의 1차 사건 기록', en: 'The first case record, as filed' },
    detail: { ko: '강력계에 제출한 1차 사건 기록. 제출한 뒤에는 고칠 수 없다.', en: 'The first case record, filed with Homicide. It cannot be changed once filed.' },
  },
];

/** The sign-out row on the scene log: under CHAPTER 01's sign-in row, the time he leaves. */
export const SIGNOUT_ROW: LogRow = {
  time: CLOCK.signed,
  name: { ko: 'A. 밀러', en: 'A. Miller' },
  unit: { ko: '강력계', en: 'Homicide' },
  // confirmed 2026-12-20 (CHAPTER 01's own log writes '퇴장' for Ellis going out, 'In — out 04:36')
  purpose: { ko: '퇴장', en: 'Out' },
};

// ------------------------------------------------------------------ lines (대본, 영어 음성 / 한국어 자막)

const N = {
  aaron: { ko: '에런', en: 'Aaron' },
  ellis: { ko: '엘리스', en: 'Ellis' },
  helena: { ko: '헬레나', en: 'Helena' },
  maya: { ko: '마야', en: 'Maya' },
} satisfies Record<string, Tx>;

const ellis = (ko: string, en: string, voice?: string): Line => ({ who: 'npc', name: N.ellis, text: { ko, en }, voice });
const aaron = (ko: string, en: string, voice?: string): Line => ({ who: 'aaron', name: N.aaron, text: { ko, en }, voice });

/** Save keys of the two choices (save.ts: 'ch02.a01.street', 'ch02.a01.car'). */
export const CHOICE_KEY = { street: 'ch02.a01.street', car: 'ch02.a01.car' } as const;

/** 거리 — 엘리스, up to choice 1. */
export const STREET_OPEN: Line[] = [
  ellis('밀러. 위에 꽤 오래 있었네.', 'Miller. You were up there a while.', ELLIS_08),
  aaron('층 전체가 깜깜해. 차단기가 내려갔어.', "Whole floor's dark. Breaker's down.", AARON_30),
  ellis('관리인 오는 중이야. 감식반 올 때까지 순찰이 문 지킬 거고.', "Super's on his way. Patrol holds the door till CSU gets here.", ELLIS_09),
  ellis('무전 목소리가 좀 이상하던데. 괜찮아?', 'You sounded off on the radio. You okay?', ELLIS_23),
];

export type Choice1 = 'fine' | 'scar' | 'silent';
/** 선택 1. ② needs the body (E-02, always found). ③ is saying nothing. */
export const CHOICE1: { id: Choice1; text: Tx }[] = [
  { id: 'fine', text: { ko: '"긴 밤이었어. 그뿐이야."', en: '"Long night. That\'s all."' } },
  { id: 'scar', text: { ko: '"피해자한테 흉터가 있어. 왼쪽 눈썹. 나랑 같아."', en: '"The victim has a scar. Left eyebrow. Same as mine."' } },
  { id: 'silent', text: { ko: '(대답하지 않음)', en: '(Say nothing)' } },
];
/** What follows each answer. 'silent' is preceded by a pause (엘리스가 잠시 보다가), see act01.ts. */
export const STREET_REPLY: Record<Choice1, Line[]> = {
  fine: [aaron('긴 밤이었어. 그뿐이야.', "Long night. That's all.", AARON_19), ellis('그래. 타, 내가 운전할게.', "Yeah. Get in, I'll drive.", ELLIS_11)],
  scar: [
    aaron('피해자한테 흉터가 있어. 왼쪽 눈썹. 나랑 같아.', 'The victim has a scar. Left eyebrow. Same as mine.', AARON_20),
    ellis('…같은 쪽?', '...Same side?', ELLIS_12),
    aaron('같은 쪽. 데이비드가 확인했어. 혈연은 아니래.', "Same side. David checked. We're not related.", AARON_31),
    ellis('…알았어. 타.', '...Okay. Get in.', ELLIS_24),
  ],
  silent: [ellis('…알았어. 차 열려 있어.', "...Okay. Car's open.", ELLIS_14)],
};

/** 차 안, up to choice 2. The radio chatter before it (상황실 배경 교신 두어 줄) has no script yet: TBD, left out. */
export const CAR_OPEN: Line[] = [ellis('감식반이 방에서 녹음기를 기록했더라.', 'CSU logged a tape recorder from the room.', ELLIS_25)];

export type Choice2 = 'anyone' | 'me' | 'notheard';
export const CHOICE2: { id: Choice2; text: Tx }[] = [
  { id: 'anyone', text: { ko: '"그냥 목소리야. 누구 거든 될 수 있어."', en: '"Just a voice. Could be anyone\'s."' } },
  { id: 'me', text: { ko: '"잠깐 내 목소리 같았어."', en: '"For a second it sounded like me."' } },
  { id: 'notheard', text: { ko: '"제대로 안 들어 봤어."', en: '"Haven\'t really listened to it."' } },
];
/** Aaron's answer, then Ellis's. 'me' has 1.5 s of silence between them (1.5초 침묵), see act01.ts. */
export const CAR_REPLY: Record<Choice2, { aaron: Line; ellis: Line }> = {
  anyone: { aaron: aaron('그냥 목소리야. 누구 거든 될 수 있어.', "Just a voice. Could be anyone's.", AARON_32), ellis: ellis('누구 건지는 마야가 알려 주겠지.', 'Maya will tell us whose.', ELLIS_16) },
  me: { aaron: aaron('잠깐 내 목소리 같았어.', 'For a second it sounded like me.', AARON_33), ellis: ellis('그럼 그것부터 확인받자. 절차대로.', 'Then we get it checked first. By the book.', ELLIS_17) },
  notheard: { aaron: aaron('제대로 안 들어 봤어.', "Haven't really listened to it.", AARON_24), ellis: ellis('그래.', 'Okay.', ELLIS_18) },
};

/** Only with the phone (E-05). */
export const CAR_PHONE: Line[] = [
  aaron('4시 10분에 우리 데스크로 전화했어. 0초.', 'He called our desk at four-ten. Zero seconds.', AARON_25),
  ellis('데스크 기록 뽑아 볼게.', "I'll pull the desk log.", ELLIS_19),
];
export const CAR_WRITEUP: Line[] = [
  ellis('보낸 건 데이비드한테 넘겼어. 워드 팀장은 브리핑 전에 정리된 기록 전부 원해.', 'What you sent me is with David. Ward wants the full write-up before the briefing.', ELLIS_26),
  aaron('드릴 거야.', "She'll have it.", AARON_26),
];
/** (도착) in the car park. */
export const CAR_ARRIVE: Line[] = [ellis('먼저 들어가. 커피 사 갈게.', "Go on in. I'll grab coffee.", ELLIS_21)];

// ------------------------------------------------------------------ the case record (사건 기록 화면)

/** The eight fields, in the document's order; the number is its key (1-8). */
export const RECORD_FIELDS: { id: string; label: Tx }[] = [
  { id: 'name', label: { ko: '사건명', en: 'Case name' } },
  { id: 'victim', label: { ko: '피해자 정보', en: 'Victim' } },
  { id: 'place', label: { ko: '사건 장소', en: 'Location' } },
  { id: 'scene', label: { ko: '현장 상태', en: 'Scene condition' } },
  { id: 'evidence', label: { ko: '현장 증거', en: 'Scene evidence' } },
  { id: 'belongings', label: { ko: '피해자 소지품 및 휴대폰 자료', en: "Victim's belongings and phone data" } },
  { id: 'people', label: { ko: '관련 인물', en: 'People involved' } },
  { id: 'followup', label: { ko: '추가 확인 필요 사항', en: 'Needs further checking' } },
];

/** 사건명: the classification picked by hand. Helena calls the case by it at the briefing. */
export const RECORD_KINDS: { id: 'homicide' | 'unattended' | 'unknown'; label: Tx }[] = [
  { id: 'homicide', label: { ko: '살인', en: 'Homicide' } },
  { id: 'unattended', label: { ko: '변사', en: 'Unattended death' } },
  { id: 'unknown', label: { ko: '미상', en: 'Undetermined' } },
];

/**
 * 추가 확인 필요 사항: only the questions the evidence gathered raises. These three are the document's examples with
 * an obvious source. TBD (룡 결정 필요): the full list, and what raises '정전 원인' (no evidence stands for the breaker).
 */
export const RECORD_CHECKS: { id: string; needs?: string; text: Tx }[] = [
  { id: 'q_tape', needs: 'recorder', text: { ko: '녹음 분석', en: 'Analyse the recording' } },
  { id: 'q_chain', needs: 'chain', text: { ko: '체인 외부 조작 가능성', en: 'Could the chain be worked from outside' } },
  { id: 'q_tod', needs: 'body', text: { ko: '정확한 사망 시각', en: 'The exact time of death' } },
  { id: 'q_words', needs: 'scrawl', text: { ko: '벽 문장의 의미', en: 'What the words on the wall mean' } },
  { id: 'q_call', needs: 'phone', text: { ko: '04:10 통화', en: 'The 04:10 call' } },
  { id: 'q_buy', needs: 'ph_search', text: { ko: '체인을 산 이유(2월 9일)', en: 'Why he bought the chain (February 9)' } },
  { id: 'q_mail', needs: 'mailbox', text: { ko: '9일부터 우편을 안 꺼낸 이유', en: 'Why the mail sat from the 9th' } },
  // always: every player sat through the third floor's blackout in CHAPTER 01
  { id: 'q_power', text: { ko: '정전 원인', en: 'What cut the power' } },
];

/** 칸별 정답 대응표 (2026-12-20): a piece is filed right if any of its fields holds it. Never shown. */
export const FIELD_FIT: Record<string, string[]> = {
  scrawl: ['evidence', 'scene'],
  body: ['victim', 'scene'],
  idcard: ['victim', 'belongings'],
  chain: ['scene', 'evidence'],
  recorder: ['evidence'],
  phone: ['belongings'],
  ph_msg: ['belongings'],
  ph_photo: ['belongings'],
  ph_voice: ['belongings'],
  ph_draft: ['belongings'],
  ph_search: ['belongings'],
  photo: ['belongings', 'people'],
  calendar: ['belongings', 'evidence'],
  cups: ['evidence'],
  blood_door: ['scene', 'evidence'],
  scene_log: ['people', 'place'],
  mailbox: ['place', 'belongings'],
};
/** Which misfiled piece Helena names: required first in this order, then the optional ones as listed in FIELD_FIT. */
export const MISFILE_ORDER = ['chain', 'body', 'scrawl', 'recorder', 'idcard', 'scene_log'];
/** The one misfile line recorded (approved 2026-12-20, recorded 2026-12-16, word for word the document's example): the chain under belongings. */
export const MISFILE_VOICE: Record<string, string> = { 'chain:belongings': HELENA_07 };
/** Helena letting the misfiled piece sit before she hands out the work (룡 asked for it 2026-12-20; recorded take 1, approved 2026-12-20). */
export const MISFILE_HMM: Line = { who: 'npc', name: N.helena, text: { ko: '음...', en: 'Hmm...' }, voice: HELENA_10 };
/** Short names for Helena's one line (the document's example: "Your chain's filed under personal effects."). */
export const SHORT_EVIDENCE: Record<string, Tx> = {
  scrawl: { ko: '벽 문장', en: 'wall writing' },
  body: { ko: '시신', en: 'body' },
  idcard: { ko: '신분증', en: 'ID' },
  chain: { ko: '체인', en: 'chain' },
  recorder: { ko: '녹음기', en: 'recorder' },
  phone: { ko: '휴대폰', en: 'phone' },
  ph_msg: { ko: '휴대폰 문자', en: 'text message' },
  ph_photo: { ko: '휴대폰 사진', en: 'phone photo' },
  ph_voice: { ko: '음성 메모', en: 'voice memo' },
  ph_draft: { ko: '지워진 답장', en: 'deleted reply' },
  ph_search: { ko: '검색 기록', en: 'search history' },
  photo: { ko: '사진', en: 'photo' },
  calendar: { ko: '달력', en: 'calendar' },
  cups: { ko: '컵', en: 'cups' },
  blood_door: { ko: '문 혈흔', en: 'door blood' },
  scene_log: { ko: '출입 기록부', en: 'scene log' },
  mailbox: { ko: '우편함', en: 'mail' },
};
export const SHORT_FIELD: Record<string, Tx> = {
  name: { ko: '사건명', en: 'case name' },
  victim: { ko: '피해자 정보', en: 'victim' },
  place: { ko: '사건 장소', en: 'location' },
  scene: { ko: '현장 상태', en: 'scene condition' },
  evidence: { ko: '현장 증거', en: 'scene evidence' },
  belongings: { ko: '소지품', en: 'personal effects' },
  people: { ko: '관련 인물', en: 'people involved' },
  followup: { ko: '추가 확인 필요 사항', en: 'follow-ups' },
};
/** 택배 수령 대장 (선택, 증거 번호 없음): the pop-up. */
export const PARCEL_LEDGER = {
  name: { ko: '택배 수령 대장', en: 'Parcel log' } as Tx,
  state: { ko: '307호 마지막 수령은 2월 8일. 그 뒤로는 없다.', en: "307's last parcel: February 8. Nothing after." } as Tx,
};
/** The whiteboard's two columns. */
export const BOARD_HEAD = { known: { ko: '확인됨', en: 'KNOWN' } as Tx, open: { ko: '확인 필요', en: 'TO CHECK' } as Tx };

// ------------------------------------------------------------------ the station (경찰서)

/** 조사 대상, 확인: the object's state only (C-08), the document's words. */
export const STATION_CHECK: Record<'board' | 'ellisdesk', { name: Tx; state: Tx }> = {
  board: { name: { ko: '사건 보드', en: 'Case board' }, state: { ko: '아직 비어 있음', en: 'Still empty' } },
  ellisdesk: { name: { ko: '엘리스의 책상', en: "Ellis's desk" }, state: { ko: '서랍 잠김', en: 'Drawer locked' } },
};

// Helena and Maya: voices approved by 룡 2026-12-20 (STEP 13; Maya's is Clara). Aaron keeps his recorded lines.
const helena = (ko: string, en: string, voice?: string): Line => ({ who: 'npc', name: N.helena, text: { ko, en }, voice });
const maya = (ko: string, en: string, voice?: string): Line => ({ who: 'npc', name: N.maya, text: { ko, en }, voice });

/** 경찰서 — 브리핑(요지), in the document's order. */
export const BRIEF_OPEN: Line[] = [
  helena('네이선 콜, 41세. 안에서 잠기고 체인까지 걸려 있었다. 말해 봐.', 'Nathan Cole, forty-one. Locked from inside, chain on. Talk to me.', HELENA_01),
  aaron('후두부 둔기 손상. 벽에 문장. 테이프 하나.', 'Blunt force, back of the head. A sentence on the wall. A tape.', AARON_27),
  helena('아는 것과 안다고 생각하는 것. 따로.', 'What we know, and what we only think we know. Separately.', HELENA_05),
];
/** Maya: with the phone, or without it. */
export const BRIEF_MAYA = {
  phone: [maya('테이프랑 휴대폰은 내가 맡을게. 하루만 줘.', 'Tape and phone are mine. Give me the day.', MAYA_05)],
  noPhone: [maya('테이프는 내가. 나머지는 감식반이 가져오는 대로.', "Tape's mine. CSU brings me the rest.", MAYA_06)],
};
/** Only after choice 2 ② ('me'). */
export const BRIEF_TAPE_FIRST: Line[] = [helena('마야, 테이프부터.', 'Maya, the tape goes first.', HELENA_06)];
export const BRIEF_CLOSE: Line[] = [
  helena('엘리스는 건물과 관리인. 밀러는 피해자 직장과 생활. 언론엔 한 마디도 안 돼.', 'Ellis, the building and the super. Miller, his job, his life. Not a word to the press.', HELENA_11),
  aaron('알겠습니다.', 'Got it.', AARON_28),
];
// TBD (룡 결정 필요): how Helena calls the case by its classification (no line in the script); the desk sergeant's greeting.

// ------------------------------------------------------------------ the stairwell and the lobby (계단실·로비)

/** 조사 대상, 확인 (design table): the object's state only. */
export const BUILDING_CHECK = {
  door2f: { name: { ko: '2층 복도 문', en: '2F corridor door' }, state: { ko: '잠김. 유리창 너머 복도', en: 'Locked. The corridor through the glass' } },
  doorb1: { name: { ko: 'B1 계단실 문', en: 'B1 stair door' }, state: { ko: "잠김. 'CAM 03' 스티커", en: "Locked. A 'CAM 03' sticker" } },
  lift: { name: { ko: '고장 난 엘리베이터', en: 'Broken elevator' }, state: { ko: 'OUT OF ORDER 종이, 표시등 꺼짐', en: 'OUT OF ORDER sign, indicator dark' } },
} satisfies Record<string, { name: Tx; state: Tx }>;
