import type { Line } from '../../game/dialogue';
import type { Tx } from '../../game/text';
import type { EvidenceDef, LogDef } from '../../game/types';
// voiced 2026-12-16 (tools/voice_elevenlabs.py): the silent '……' lines stay unvoiced
import GUARD_05 from '../../assets/voice/guard_05.mp3';
import AARON_17 from '../../assets/voice/aaron_17.mp3';
import GUARD_06 from '../../assets/voice/guard_06.mp3';
import ELLIS_08 from '../../assets/voice/ellis_08.mp3';
import AARON_18 from '../../assets/voice/aaron_18.mp3';
import ELLIS_09 from '../../assets/voice/ellis_09.mp3';
import ELLIS_10 from '../../assets/voice/ellis_10.mp3';
import AARON_19 from '../../assets/voice/aaron_19.mp3';
import ELLIS_11 from '../../assets/voice/ellis_11.mp3';
import AARON_20 from '../../assets/voice/aaron_20.mp3';
import ELLIS_12 from '../../assets/voice/ellis_12.mp3';
import AARON_21 from '../../assets/voice/aaron_21.mp3';
import ELLIS_13 from '../../assets/voice/ellis_13.mp3';
import ELLIS_14 from '../../assets/voice/ellis_14.mp3';
import DISPATCH_01 from '../../assets/voice/dispatch_01.mp3';
import DISPATCH_02 from '../../assets/voice/dispatch_02.mp3';
import ELLIS_15 from '../../assets/voice/ellis_15.mp3';
import AARON_22 from '../../assets/voice/aaron_22.mp3';
import ELLIS_16 from '../../assets/voice/ellis_16.mp3';
import AARON_23 from '../../assets/voice/aaron_23.mp3';
import ELLIS_17 from '../../assets/voice/ellis_17.mp3';
import AARON_24 from '../../assets/voice/aaron_24.mp3';
import ELLIS_18 from '../../assets/voice/ellis_18.mp3';
import AARON_25 from '../../assets/voice/aaron_25.mp3';
import ELLIS_19 from '../../assets/voice/ellis_19.mp3';
import ELLIS_20 from '../../assets/voice/ellis_20.mp3';
import AARON_26 from '../../assets/voice/aaron_26.mp3';
import ELLIS_21 from '../../assets/voice/ellis_21.mp3';
import SERGEANT_01 from '../../assets/voice/sergeant_01.mp3';
import AARON_16 from '../../assets/voice/aaron_16.mp3';
import HELENA_01 from '../../assets/voice/helena_01.mp3';
import AARON_27 from '../../assets/voice/aaron_27.mp3';
import HELENA_02 from '../../assets/voice/helena_02.mp3';
import HELENA_03 from '../../assets/voice/helena_03.mp3';
import HELENA_04 from '../../assets/voice/helena_04.mp3';
import HELENA_05 from '../../assets/voice/helena_05.mp3';
import MAYA_01 from '../../assets/voice/maya_01.mp3';
import MAYA_02 from '../../assets/voice/maya_02.mp3';
import HELENA_06 from '../../assets/voice/helena_06.mp3';
import ELLIS_22 from '../../assets/voice/ellis_22.mp3';
import HELENA_07 from '../../assets/voice/helena_07.mp3';
import HELENA_08 from '../../assets/voice/helena_08.mp3';
import HELENA_09 from '../../assets/voice/helena_09.mp3';
import AARON_28 from '../../assets/voice/aaron_28.mp3';

/**
 * CHAPTER 02 — THE MONSTER, ACT 01 "AFTER THE SCENE". All player-facing text for the act, Korean and English.
 *
 * Rules kept here (design doc "KREVLIS 챕터 2 기획안과 ACT 01 설계", decided 2026-12-15):
 * - What Aaron notices on a thing (NOTES) shows as a bottom subtitle, as in CHAPTER 01 (2026-12-16 user request); the
 *   text stays a plain note on the object's state. CHAPTER 01's thoughts stay as they are.
 * - Every character speaks English; the language setting changes only subtitles and UI.
 * - Noah is not seen by anyone else and does not appear in this act.
 * - Nothing here settles an undecided point (who did it, Sarah, Aaron's link to the case, the ending).
 * Every spoken line is voiced (2026-12-16, tools/voice_elevenlabs.py); the silent '……' lines stay subtitles only.
 */

export const N = {
  says: { ko: '에런', en: 'Aaron' },
  ellis: { ko: '엘리스', en: 'Ellis' },
  guard: { ko: '경비', en: 'Guard' },
  sergeant: { ko: '당직 경사', en: 'Desk sergeant' },
  helena: { ko: '헬레나 워드', en: 'Helena Ward' },
  maya: { ko: '마야', en: 'Maya' },
  dispatch: { ko: '상황실 (무전)', en: 'Dispatch (radio)' },
} satisfies Record<string, Tx>;

export const ACT_TITLE: Tx = { ko: 'ACT 01 — 현장 이후', en: 'ACT 01 — AFTER THE SCENE' };

// ------------------------------------------------------------------ evidence (new in CHAPTER 02)

export const CH02_EVIDENCE: EvidenceDef[] = [
  {
    id: 'scene_log',
    required: true,
    no: 'E-16',
    place: { ko: '서관 공동주택 1층 로비 — 경비실 창구', en: 'West Tenements lobby — the guard booth' },
    name: { ko: '현장 출입 기록부', en: 'Scene log' },
    summary: { ko: '307호 현장에 누가 언제 들어가고 나왔는지 적은 기록.', en: 'Who went in and out of the 307 scene, and when.' },
    detail: {
      ko: '경비실 창구의 출입 기록부.\n04:29 순찰 12호차 2명 도착, 체인 절단\n04:33 엘리스 형사 진입 — 04:36 퇴장(306호 목격자 청취)\n04:38 A. 밀러 형사 진입\n05:06 A. 밀러 형사 퇴장 (본인 서명)\n감식반 도착 전까지 3층 출입 통제.',
      en: 'The scene log at the guard booth window.\n04:29 Patrol unit 12, two officers, chain cut\n04:33 Det. Ellis in — 04:36 out (witness in 306)\n04:38 Det. A. Miller in\n05:06 Det. A. Miller out (signed)\nThird floor closed until CSU arrives.',
    },
  },
  {
    id: 'mailbox',
    no: 'E-17',
    place: { ko: '1층 로비 — 307호 우편함', en: 'Lobby — mailbox 307' },
    name: { ko: '307호 우편함', en: 'Mailbox 307' },
    summary: { ko: '2월 9일 소인부터 우편물이 그대로 쌓여 있다.', en: 'Mail left in it from the February 9 postmark on.' },
    detail: {
      ko: '우편함 307, 이름표 "N. COLE". 잠금이 헐거워 문이 조금 열려 있다.\n전기 요금 고지서, 전단 몇 장, 제분소 급여 명세 봉투. 가장 오래된 소인은 2월 9일.\n9일부터 아무도 우편물을 꺼내지 않았다.',
      en: 'Mailbox 307, name tag "N. COLE". The lock is loose; the door hangs open a little.\nAn electric bill, a few flyers, a pay envelope from the mill. The oldest postmark is February 9.\nNobody has taken the mail out since the 9th.',
    },
  },
  {
    id: 'case_record',
    no: 'E-18',
    place: { ko: '그레이브힐 경찰서 강력계', en: 'Gravehill PD, Homicide' },
    name: { ko: '제출한 사건 기록', en: 'Filed case record' },
    summary: { ko: '에런이 브리핑 전에 정리해 제출한 1차 사건 기록.', en: 'The first case record Aaron filed before the briefing.' },
    detail: {
      ko: '사건번호 0214-K의 1차 사건 기록. 제출한 뒤에는 고칠 수 없다.\n수사 파일의 "사건 기록" 탭에서 제출한 내용을 볼 수 있다.',
      en: 'The first record for case 0214-K. It cannot be changed once filed.\nThe case file\'s "Case record" tab shows what was filed.',
    },
  },
];

// ------------------------------------------------------------------ the case record (station, Aaron's desk)

export interface RecordField {
  id: string;
  name: Tx;
  hint: Tx;
}

/** The six fields evidence goes into (keys 1-6). The case name and the follow-ups are set apart, above and below. */
export const RECORD_FIELDS: RecordField[] = [
  { id: 'victim', name: { ko: '피해자 정보', en: 'Victim' }, hint: { ko: '신원, 신체 특징', en: 'Identity, marks' } },
  { id: 'place', name: { ko: '사건 장소', en: 'Location' }, hint: { ko: '주소, 출입', en: 'Address, access' } },
  { id: 'scene', name: { ko: '현장 상태', en: 'Scene condition' }, hint: { ko: '발견 당시 모습', en: 'As found' } },
  { id: 'physical', name: { ko: '현장 증거', en: 'Physical evidence' }, hint: { ko: '현장에 남은 것', en: 'Left at the scene' } },
  { id: 'belongings', name: { ko: '피해자 소지품 · 휴대폰 자료', en: "Victim's effects · phone data" }, hint: { ko: '피해자의 물건과 기록', en: 'His things and records' } },
  { id: 'people', name: { ko: '관련 인물', en: 'Persons involved' }, hint: { ko: '현장에 있던 사람, 목격자', en: 'At the scene, witnesses' } },
];

export const CASE_KINDS: { id: string; name: Tx }[] = [
  { id: 'homicide', name: { ko: '살인', en: 'Homicide' } },
  { id: 'unattended', name: { ko: '변사', en: 'Unattended death' } },
  { id: 'unknown', name: { ko: '미상', en: 'Undetermined' } },
];

/**
 * Where each piece of evidence fits (any one of these is fine). Never shown as right or wrong on screen and never
 * blocks filing: a piece placed only in fields outside its list is noted, mentioned once at the briefing and kept
 * for ACT 12.
 */
export const FITS: Record<string, string[]> = {
  scrawl: ['physical', 'scene'],
  body: ['victim', 'scene'],
  idcard: ['victim', 'belongings'],
  calendar: ['physical', 'belongings', 'scene'],
  phone: ['belongings'],
  photo: ['belongings', 'physical'],
  cups: ['physical', 'scene'],
  chain: ['scene', 'physical'],
  recorder: ['physical', 'belongings'],
  ph_msg: ['belongings'],
  ph_photo: ['belongings'],
  ph_voice: ['belongings'],
  ph_draft: ['belongings'],
  ph_search: ['belongings'],
  blood_door: ['physical', 'scene'],
  scene_log: ['place', 'people'],
  mailbox: ['victim', 'belongings', 'place'],
};

export interface FollowUp {
  id: string;
  text: Tx;
  /** Shown only when this evidence (or log entry) is in hand. */
  needs: { evidence?: string; log?: string };
}

export const FOLLOW_UPS: FollowUp[] = [
  { id: 'q_voice', needs: { evidence: 'recorder' }, text: { ko: '녹음 속 목소리 분석', en: 'Analyse the voice on the tape' } },
  { id: 'q_chain', needs: { evidence: 'chain' }, text: { ko: '체인을 밖에서 걸 수 있었는지', en: 'Could the chain be set from outside?' } },
  { id: 'q_call', needs: { evidence: 'phone' }, text: { ko: '04:10 강력계로 건 0초 통화', en: 'The zero-second call to Homicide at 04:10' } },
  { id: 'q_photo', needs: { evidence: 'photo' }, text: { ko: '사진 속 네이선의 얼굴을 긁은 사람', en: "Who scratched out Nathan's face in the photo" } },
  { id: 'q_power', needs: { log: 'power' }, text: { ko: '307호 정전 원인 (메인 차단기)', en: 'Why 307 lost power (main breaker)' } },
  { id: 'q_cups', needs: { evidence: 'cups' }, text: { ko: '컵 두 개 — 방문자 신원', en: 'Two cups — who the visitor was' } },
  { id: 'q_scar', needs: { evidence: 'body' }, text: { ko: '피해자 왼쪽 눈썹 흉터의 내력', en: "History of the victim's eyebrow scar" } },
  { id: 'q_wall', needs: { evidence: 'scrawl' }, text: { ko: '벽 문장의 필적', en: 'Handwriting on the wall' } },
  { id: 'q_mail', needs: { evidence: 'mailbox' }, text: { ko: '2월 9일부터 우편을 꺼내지 않은 이유', en: 'Why the mail stopped being collected on Feb 9' } },
];

// ------------------------------------------------------------------ objectives and log

export const OBJ: Record<string, Tx> = {
  stairs: { ko: '계단으로 1층까지 내려간다', en: 'Take the stairs down to the lobby' },
  sign: { ko: '경비실 창구의 출입 기록부에 서명한다', en: 'Sign out on the scene log at the guard booth' },
  out: { ko: '밖으로 나간다', en: 'Go outside' },
  ellis: { ko: '밖에 있는 엘리스에게 간다', en: 'Go to Ellis outside' },
  car: { ko: '엘리스의 차에 탄다 — 조수석', en: "Get in Ellis's car — passenger side" },
  ride: { ko: '경찰서로 이동 중', en: 'On the way to the station' },
  enter: { ko: '경찰서로 들어간다', en: 'Go into the station' },
  desk: { ko: '강력계 내 책상에서 사건 기록을 작성한다', en: 'Write up the case record at your desk in Homicide' },
  brief: { ko: '브리핑실로 간다', en: 'Go to the briefing room' },
};

export const LOG2: Record<string, LogDef> = {
  c2_stairs: { id: 'c2_stairs', time: '05:06', text: { ko: '307호 현장에서 나옴. 3층 계단실.', en: 'Left the 307 scene. Third-floor stairwell.' } },
  c2_signed: { id: 'c2_signed', time: '05:08', text: { ko: '출입 기록부에 퇴장 서명. 05:06.', en: 'Signed out on the scene log. 05:06.' } },
  c2_mail: { id: 'c2_mail', time: '05:08', text: { ko: '307호 우편함 — 2월 9일 소인부터 쌓여 있음.', en: 'Mailbox 307 — mail piled up from the Feb 9 postmark.' } },
  c2_ellis: { id: 'c2_ellis', time: '05:10', text: { ko: '엘리스와 합류. 엘리스 차로 경찰서 이동.', en: "Met Ellis. To the station in Ellis's car." } },
  c2_station: { id: 'c2_station', time: '05:24', text: { ko: '그레이브힐 경찰서 도착.', en: 'Arrived at Gravehill PD.' } },
  c2_record: { id: 'c2_record', time: '05:40', text: { ko: '1차 사건 기록 제출.', en: 'First case record filed.' } },
  c2_brief: { id: 'c2_brief', time: '05:50', text: { ko: '팀 브리핑. 에런: 피해자 직장과 생활 담당.', en: "Team briefing. Aaron: the victim's work and life." } },
};

// ------------------------------------------------------------------ what can be looked at (state only, no thoughts)

export const NOTES: Record<string, { name: Tx; body: Tx }> = {
  door2f: { name: { ko: '2층 복도 문', en: '2nd floor door' }, body: { ko: '잠기지 않았다. 유리창 너머로 불 켜진 복도가 보인다.', en: 'Not locked. A lit hallway beyond the wire glass.' } },
  door3f: { name: { ko: '3층 복도 문', en: '3rd floor door' }, body: { ko: '현장 쪽. 감식반 전까지 통제 중.', en: 'The scene side. Closed until CSU arrives.' } },
  boothDoor: { name: { ko: '경비실 문', en: 'Guard booth door' }, body: { ko: '잠겨 있다. 경비원만 드나드는 문이다.', en: 'Locked. Only the guard uses this door.' } },
  basement: { name: { ko: '지하실 문', en: 'Basement door' }, body: { ko: '잠겨 있다. 문틀에 낡은 스티커: "CAM 03".', en: 'Locked. An old sticker on the frame: "CAM 03".' } },
  frontLocked: { name: { ko: '현관문', en: 'Front door' }, body: { ko: '경비실 창구의 출입 기록부에 먼저 서명해야 한다.', en: 'The scene log at the guard booth first.' } },
  carLocked: { name: { ko: '조수석 문', en: 'Passenger door' }, body: { ko: '엘리스가 아직 밖에 서 있다.', en: 'Ellis is still standing outside.' } },
  ellisDesk: { name: { ko: '엘리스의 책상', en: "Ellis's desk" }, body: { ko: '서랍이 잠겨 있다. 맨 위 서랍만.', en: 'The drawer is locked. Only the top one.' } },
  briefLocked: { name: { ko: '브리핑실 문', en: 'Briefing room door' }, body: { ko: '사건 기록을 제출해야 들어갈 수 있다.', en: 'File the case record first.' } },
  board: { name: { ko: '사건 보드', en: 'Case board' }, body: { ko: '0214-K 칸은 아직 비어 있다.', en: 'The 0214-K column is still empty.' } },
  coffee: { name: { ko: '커피 머신', en: 'Coffee machine' }, body: { ko: '전원 표시등만 켜져 있다. 포트는 비었다.', en: 'Only the power light is on. The pot is empty.' } },
  patrol: { name: { ko: '순찰차', en: 'Patrol car' }, body: { ko: '12호차. 경광등만 켜 두고 비어 있다.', en: 'Unit 12. Lights on, nobody in it.' } },
};

// ------------------------------------------------------------------ lines

/** The scene log on the way out (game/signLog.ts): his row going in (with the signature from then), and out. */
export const CH02_LOG = {
  inRow: { time: '04:38', name: { ko: 'A. 밀러', en: 'A. Miller' }, unit: { ko: '강력계', en: 'Homicide' }, purpose: { ko: '현장 조사(307호)', en: 'Scene, apt. 307' } },
  mine: { time: '05:06', name: { ko: 'A. 밀러', en: 'A. Miller' }, unit: { ko: '강력계', en: 'Homicide' }, purpose: { ko: '퇴장', en: 'Out' } },
} satisfies Record<string, { time: string; name: Tx; unit: Tx; purpose: Tx }>;

export const LINES2 = {
  officer: [
    { who: 'npc', name: N.guard, text: { ko: '형사님. 나가시는 시각 적어 주십시오.', en: 'Detective. Need your out-time on the log.' }, voice: GUARD_05 },
    { who: 'aaron', name: N.says, text: { ko: '다섯 시 육 분.', en: 'Five-oh-six.' }, voice: AARON_17 },
    { who: 'npc', name: N.guard, text: { ko: '감사합니다. 감식반 오기 전까지 아무도 못 올라갑니다.', en: 'Thank you. Nobody goes up until CSU.' }, voice: GUARD_06 },
  ] satisfies Line[],
  ellisA: [
    { who: 'npc', name: N.ellis, text: { ko: '밀러. 위에 꽤 오래 있었네.', en: 'Miller. You were up there a while.' }, voice: ELLIS_08 },
    { who: 'aaron', name: N.says, text: { ko: '그 집은 깜깜해. 메인 차단기가 내려가 있어.', en: "His place is dark. Main breaker's down." }, voice: AARON_18 },
    { who: 'npc', name: N.ellis, text: { ko: '관리인 오는 중이야. 감식반 올 때까지 순찰이 문 지킬 거고.', en: "Super's on his way. Patrol holds the door till CSU gets here." }, voice: ELLIS_09 },
    { who: 'npc', name: N.ellis, text: { ko: '괜찮아? 뭐 본 사람 얼굴이야.', en: 'You okay? You look like you saw something.' }, voice: ELLIS_10 },
  ] satisfies Line[],
  street: {
    fine: [
      { who: 'aaron', name: N.says, text: { ko: '긴 밤이었어. 그뿐이야.', en: "Long night. That's all." }, voice: AARON_19 },
      { who: 'npc', name: N.ellis, text: { ko: '그래. 타, 내가 운전할게.', en: "Yeah. Get in, I'll drive." }, voice: ELLIS_11 },
    ],
    scar: [
      { who: 'aaron', name: N.says, text: { ko: '피해자한테 흉터가 있어. 왼쪽 눈썹. 나랑 같아.', en: 'The victim has a scar. Left eyebrow. Same as mine.' }, voice: AARON_20 },
      { who: 'npc', name: N.ellis, text: { ko: '…같은 쪽?', en: '...Same side?' }, voice: ELLIS_12 },
      { who: 'aaron', name: N.says, text: { ko: '같은 쪽.', en: 'Same side.' }, voice: AARON_21 },
      { who: 'npc', name: N.ellis, text: { ko: '그럼 무슨 뜻인지는 데이비드한테 듣자. 타.', en: 'Then we let David tell us what it means. Get in.' }, voice: ELLIS_13 },
    ],
    silent: [
      { who: 'aaron', name: N.says, text: { ko: '……', en: '……' }, dur: 2.2 },
      { who: 'npc', name: N.ellis, text: { ko: '…알았어. 차 열려 있어.', en: "...Okay. Car's open." }, voice: ELLIS_14 },
    ],
  } satisfies Record<string, Line[]>,
  carRadio: [
    { who: 'radio', name: N.dispatch, text: { ko: '…12호차, 웨스트 공동주택에서 대기. 감식반 도착 예정 육 시.', en: '...Unit twelve, hold at West Tenements. CSU ETA oh-six-hundred.' }, voice: DISPATCH_01 },
    { who: 'radio', name: N.dispatch, text: { ko: '…확인. 12호차 대기.', en: '...Copy. Twelve holding.' }, voice: DISPATCH_02 },
  ] satisfies Line[],
  carA: [{ who: 'npc', name: N.ellis, text: { ko: '상황실 말로는 테이프를 감식에 보냈다며.', en: 'Dispatch says you sent a tape to the lab.' }, voice: ELLIS_15 }] satisfies Line[],
  car: {
    anyone: [
      { who: 'aaron', name: N.says, text: { ko: '목소리야. 누구 것이든 될 수 있어.', en: "A voice. Could be anyone's." }, voice: AARON_22 },
      { who: 'npc', name: N.ellis, text: { ko: '누구 건지는 마야가 알려 주겠지.', en: 'Maya will tell us whose.' }, voice: ELLIS_16 },
    ],
    me: [
      { who: 'aaron', name: N.says, text: { ko: '내 목소리 같아.', en: 'It sounds like me.' }, voice: AARON_23 },
      { who: 'npc', name: N.ellis, text: { ko: '……', en: '……' }, dur: 1.5 },
      { who: 'npc', name: N.ellis, text: { ko: '그럼 그것부터 확인받자. 절차대로.', en: 'Then we get it checked first. By the book.' }, voice: ELLIS_17 },
    ],
    notheard: [
      { who: 'aaron', name: N.says, text: { ko: '제대로 안 들어 봤어.', en: "Haven't really listened to it." }, voice: AARON_24 },
      { who: 'npc', name: N.ellis, text: { ko: '그래.', en: 'Okay.' }, voice: ELLIS_18 },
    ],
  } satisfies Record<string, Line[]>,
  carCall: [
    { who: 'aaron', name: N.says, text: { ko: '4시 10분에 우리 데스크로 전화했어. 0초.', en: 'He called our desk at four-ten. Zero seconds.' }, voice: AARON_25 },
    { who: 'npc', name: N.ellis, text: { ko: '데스크 기록 뽑아 볼게.', en: "I'll pull the desk log." }, voice: ELLIS_19 },
  ] satisfies Line[],
  carB: [
    { who: 'npc', name: N.ellis, text: { ko: '워드 팀장이 브리핑 전에 정리된 기록 원해.', en: 'Ward wants a write-up before the briefing.' }, voice: ELLIS_20 },
    { who: 'aaron', name: N.says, text: { ko: '드릴 거야.', en: "She'll have it." }, voice: AARON_26 },
  ] satisfies Line[],
  arrive: [{ who: 'npc', name: N.ellis, text: { ko: '먼저 들어가. 커피 사 갈게.', en: "Go on in. I'll grab coffee." }, voice: ELLIS_21 }] satisfies Line[],
  sergeant: [
    { who: 'npc', name: N.sergeant, text: { ko: '밀러. 워드 팀장 벌써 와 있어.', en: "Miller. Ward's already in." }, voice: SERGEANT_01 },
    { who: 'aaron', name: N.says, text: { ko: '고마워요.', en: 'Thanks.' }, voice: AARON_16 },
  ] satisfies Line[],
  briefOpen: [
    { who: 'npc', name: N.helena, text: { ko: '네이선 콜, 41세. 안에서 잠기고 체인까지 걸려 있었다. 말해 봐.', en: 'Nathan Cole, forty-one. Locked from inside, chain on. Talk to me.' }, voice: HELENA_01 },
    { who: 'aaron', name: N.says, text: { ko: '후두부 둔기 손상. 벽에 문장. 테이프 하나.', en: 'Blunt force, back of the head. A sentence on the wall. A tape.' }, voice: AARON_27 },
  ] satisfies Line[],
  briefKind: {
    homicide: [{ who: 'npc', name: N.helena, text: { ko: '살인으로 올렸군. 좋아.', en: 'Filed as a homicide. Good.' }, voice: HELENA_02 }],
    unattended: [{ who: 'npc', name: N.helena, text: { ko: '변사로 올렸다. 일단 그렇게 둔다.', en: 'Filed as an unattended death. We leave it there for now.' }, voice: HELENA_03 }],
    unknown: [{ who: 'npc', name: N.helena, text: { ko: '미상. 지금은 그게 정직하지.', en: "Undetermined. For now, that's honest." }, voice: HELENA_04 }],
  } satisfies Record<string, Line[]>,
  briefSplit: [
    { who: 'npc', name: N.helena, text: { ko: '아는 것과 안다고 생각하는 것. 따로.', en: 'What we know, and what we only think we know. Separately.' }, voice: HELENA_05 },
  ] satisfies Line[],
  mayaPhone: [{ who: 'npc', name: N.maya, text: { ko: '테이프랑 휴대폰은 내가 맡을게. 하루만 줘.', en: 'Tape and phone are mine. Give me the day.' }, voice: MAYA_01 }] satisfies Line[],
  mayaNoPhone: [{ who: 'npc', name: N.maya, text: { ko: '테이프는 내가. 나머지는 감식반이 가져오는 대로.', en: "Tape's mine. CSU brings me the rest." }, voice: MAYA_02 }] satisfies Line[],
  tapeFirst: [{ who: 'npc', name: N.helena, text: { ko: '마야, 테이프부터.', en: 'Maya, the tape goes first.' }, voice: HELENA_06 }] satisfies Line[],
  scarAgain: [{ who: 'npc', name: N.ellis, text: { ko: '흉터는 데이비드가 한 번 더 봐야 해.', en: 'David should look at the scar again.' }, voice: ELLIS_22 }] satisfies Line[],
  misfiledChain: [{ who: 'npc', name: N.helena, text: { ko: '체인이 소지품 칸에 들어가 있네. 다음 검토 때 정리하지.', en: "Your chain's filed under personal effects. We'll sort it at review." }, voice: HELENA_07 }] satisfies Line[],
  misfiled: [{ who: 'npc', name: N.helena, text: { ko: '몇 개는 칸이 어긋나 있어. 다음 검토 때 정리하지.', en: "A few things are in the wrong boxes. We'll sort it at review." }, voice: HELENA_08 }] satisfies Line[],
  briefClose: [
    { who: 'npc', name: N.helena, text: { ko: '엘리스는 건물과 관리인. 밀러는 피해자 직장과 생활. 언론엔 한 마디도 안 돼.', en: 'Ellis, the building and the super. Miller, his job, his life. Not a word to the press.' }, voice: HELENA_09 },
    { who: 'aaron', name: N.says, text: { ko: '알겠습니다.', en: 'Got it.' }, voice: AARON_28 },
  ] satisfies Line[],
};

export const CHOICE1: { id: 'fine' | 'scar' | 'silent'; text: Tx }[] = [
  { id: 'fine', text: { ko: '"긴 밤이었어. 그뿐이야."', en: '"Long night. That\'s all."' } },
  { id: 'scar', text: { ko: '"피해자한테 흉터가 있어. 나랑 같아."', en: '"The victim has a scar. Same as mine."' } },
  { id: 'silent', text: { ko: '(대답하지 않는다)', en: '(Say nothing)' } },
];

export const CHOICE2: { id: 'anyone' | 'me' | 'notheard'; text: Tx }[] = [
  { id: 'anyone', text: { ko: '"목소리야. 누구 것이든 될 수 있어."', en: '"A voice. Could be anyone\'s."' } },
  { id: 'me', text: { ko: '"내 목소리 같아."', en: '"It sounds like me."' } },
  { id: 'notheard', text: { ko: '"제대로 안 들어 봤어."', en: '"Haven\'t really listened to it."' } },
];
