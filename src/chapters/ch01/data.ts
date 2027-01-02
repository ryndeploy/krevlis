import { MOTHER_BREAKS, MOTHER_CALL } from './motherCall';
import AARON_01 from '../../assets/voice/aaron_01.mp3';
import AARON_02 from '../../assets/voice/aaron_02.mp3';
import AARON_03 from '../../assets/voice/aaron_03.mp3';
import AARON_04 from '../../assets/voice/aaron_04.mp3';
import AARON_05 from '../../assets/voice/aaron_05.mp3';
import AARON_06 from '../../assets/voice/aaron_06.mp3';
import AARON_07 from '../../assets/voice/aaron_07.mp3';
import AARON_08 from '../../assets/voice/aaron_08.mp3';
import AARON_09 from '../../assets/voice/aaron_09.mp3';
import AARON_10 from '../../assets/voice/aaron_10.mp3';
import AARON_11 from '../../assets/voice/aaron_11.mp3';
import AARON_12 from '../../assets/voice/aaron_12.mp3';
import AARON_13 from '../../assets/voice/aaron_13.mp3';
import AARON_14 from '../../assets/voice/aaron_14.mp3';
import ELLIS_01 from '../../assets/voice/ellis_01.mp3';
import ELLIS_02 from '../../assets/voice/ellis_02.mp3';
import ELLIS_03 from '../../assets/voice/ellis_03.mp3';
import ELLIS_47 from '../../assets/voice/ellis_47.mp3';
import ELLIS_05 from '../../assets/voice/ellis_05.mp3';
import ELLIS_06 from '../../assets/voice/ellis_06.mp3';
import ELLIS_07 from '../../assets/voice/ellis_07.mp3';
import DAVID_01 from '../../assets/voice/david_01.mp3';
import DAVID_02 from '../../assets/voice/david_02.mp3';
import DAVID_03 from '../../assets/voice/david_03.mp3';
import DAVID_04 from '../../assets/voice/david_04.mp3';
import NOAH_01 from '../../assets/voice/noah_01.mp3';
import NOAH_02 from '../../assets/voice/noah_02.mp3';
import NOAH_03 from '../../assets/voice/noah_03.mp3';
import NOAH_04 from '../../assets/voice/noah_04.mp3';
import TAPE_01 from '../../assets/voice/tape_01.mp3';
import type { Line } from '../../game/dialogue';
import type { Tx } from '../../game/text';
import type { EvidenceDef, LogDef, ObjectiveDef } from '../../game/types';

/**
 * CHAPTER 01 — THE FIRST FACE. All player-facing text for the chapter, in
 * Korean and English. Story rules: Aaron does not know (or suspect) that he is
 * involved; the hints are physical (the scar, the voice) and he explains them
 * away. The tape line is the one from the opening.
 */

export const VICTIM = { ko: '네이선 콜', en: 'Nathan Cole' };

export const N = {
  aaron: { ko: '', en: '' },
  /** Aaron speaking out loud (a call, the radio, someone in the room): his lines are labelled like everyone else's. */
  says: { ko: '에런', en: 'Aaron' },
  ellis: { ko: '엘리스 (무전)', en: 'Ellis (radio)' },
  david: { ko: '데이비드 (전화)', en: 'David (phone)' },
  tape: { ko: '녹음기', en: 'Tape' },
  noah: { ko: '노아', en: 'Noah' },
} satisfies Record<string, Tx>;

// ------------------------------------------------------------------ evidence

export const EVIDENCE: EvidenceDef[] = [
  {
    id: 'scrawl',
    required: true,
    place: { ko: '거실 벽 — 침실 문 옆', en: 'Living room wall, by the bedroom door' },
    no: 'E-01',
    name: { ko: '벽의 문장', en: 'Words on the wall' },
    summary: { ko: '"그날 일은 그냥 묻어 둬"', en: '"Leave that day buried"' },
    detail: {
      ko: '거실 벽, 침실 문 옆. 검은 유성 마커로 쓴 한 문장.\n"그날 일은 그냥 묻어 둬"\n글자 끝이 아직 번져 있다. 오래되지 않았다. 필체는 고르고 침착하다. 서두른 흔적이 없다.',
      en: 'Living room wall, beside the bedroom door. One sentence in black permanent marker.\n"Leave that day buried"\nThe ends of the strokes are still smeared — it is recent. The hand is even and calm. Nobody rushed this.',
    },
  },
  {
    id: 'body',
    required: true,
    place: { ko: '거실 바닥', en: 'Living room floor' },
    no: 'E-02',
    name: { ko: '피해자 — 네이선 콜', en: 'Victim — Nathan Cole' },
    summary: { ko: '41세, 야간 경비원. 왼쪽 눈썹에 오래된 흉터.', en: '41, night guard. Old scar through the left eyebrow.' },
    detail: {
      ko: '거실 바닥, 현관 쪽을 향해 쓰러져 있다. 시트로 덮여 있음.\n후두부 둔기 손상. 저항흔 거의 없음 — 아는 사람이었거나, 뒤를 내줬다.\n왼쪽 눈썹을 가로지르는 오래된 흉터. 길이 약 2cm.',
      en: 'On the living room floor, fallen toward the door. Covered with a sheet.\nBlunt trauma to the back of the head. Almost no defensive wounds — he knew them, or turned his back.\nAn old scar across the left eyebrow, about 2 cm long.',
    },
  },
  {
    id: 'idcard',
    required: true,
    place: { ko: '시신 옆 바닥', en: 'Floor beside the body' },
    no: 'E-03',
    name: { ko: '신분증', en: 'ID card' },
    summary: { ko: '그레이브힐 제분소 경비 출입증.', en: 'Gravehill Mill security pass.' },
    detail: {
      ko: '피해자 옆에 떨어져 있던 지갑 속 출입증.\n네이선 콜, 1985년생. 그레이브힐 제분소 야간 경비.\n발급일 2021년. 5년 전이다.',
      en: 'Security pass from the wallet beside the victim.\nNathan Cole, born 1985. Night security, Gravehill Mill.\nIssued 2021. Five years ago.',
    },
  },
  {
    id: 'calendar',
    place: { ko: '현관 옆 벽', en: 'Wall by the front door' },
    no: 'E-04',
    name: { ko: '달력', en: 'Calendar' },
    summary: { ko: '2월 14일에 동그라미. "4:12".', en: 'February 14 circled. "4:12".' },
    detail: {
      ko: '현관 옆 벽에 걸린 달력. 2월.\n14일에만 동그라미가 쳐져 있고, 그 아래 "4:12"라고 적혀 있다.\n나에게 전화가 걸려 온 시각과 같다.',
      en: 'Calendar on the wall by the door. February.\nOnly the 14th is circled, with "4:12" written under it.\nThe same minute my phone rang.',
    },
  },
  {
    id: 'phone',
    place: { ko: '거실 탁자', en: 'Coffee table' },
    no: 'E-05',
    name: { ko: '피해자의 휴대폰', en: "Victim's phone" },
    summary: { ko: '04:10 발신 — 그레이브힐 경찰서 강력계. 통화 0초.', en: '04:10 outgoing — Gravehill PD Homicide. 0 seconds.' },
    detail: {
      ko: '소파 앞 탁자 위. 잠겨 있지 않았다.\n마지막 발신: 오전 4시 10분, 그레이브힐 경찰서 강력계 직통 번호. 통화 시간 0초.\n걸었다가, 아무 말도 하기 전에 끊겼다.',
      en: 'On the coffee table. Not locked.\nLast outgoing call: 4:10 a.m., the direct line to Gravehill PD Homicide. Duration 0 seconds.\nHe dialled, and it ended before he said anything.',
    },
  },
  {
    id: 'photo',
    place: { ko: '침실 책장', en: 'Bedroom bookshelf' },
    no: 'E-06',
    name: { ko: '사진 액자', en: 'Framed photo' },
    summary: { ko: '세 사람. 한 명의 얼굴이 긁혀 지워져 있다.', en: "Three people. One face scratched out." },
    detail: {
      ko: '침실 선반 위 액자. 공동주택 앞에서 찍은 세 사람.\n가운데가 피해자. 그 얼굴만 날카로운 것으로 여러 번 긁혀 있다.\n뒷면: "웨스트 공동주택, 2021년 겨울".',
      en: 'Frame on the bedroom shelf. Three people in front of the tenements.\nThe victim is in the middle. Only his face has been scratched out, again and again, with something sharp.\nOn the back: "West Tenements, winter 2021".',
    },
  },
  {
    id: 'cups',
    place: { ko: '식탁', en: 'Dining table' },
    no: 'E-07',
    name: { ko: '컵 두 개', en: 'Two cups' },
    summary: { ko: '한 잔은 비었고, 한 잔은 손대지 않았다.', en: 'One empty, one untouched.' },
    detail: {
      ko: '식탁 위 머그잔 두 개. 하나는 바닥에 커피 자국만 남았다. 다른 하나는 가득 찬 채 식어 있다.\n손님이 있었다. 피해자가 직접 내준 잔이다.',
      en: 'Two mugs on the dining table. One is down to a coffee ring. The other is full and cold.\nHe had a guest. He poured for them himself.',
    },
  },
  {
    id: 'chain',
    required: true,
    place: { ko: '현관 안쪽', en: 'Inside the front door' },
    no: 'E-08',
    name: { ko: '현관 도어 체인', en: 'Door chain' },
    summary: { ko: '안에서 걸려 있었다. 출동 대원이 절단.', en: 'Latched from inside. Cut by responders.' },
    detail: {
      ko: '현관 안쪽 도어 체인. 절단기로 잘린 단면이 새것이다.\n엘리스 말로는 도착했을 때 안에서 걸려 있었다. 침실 창문도 안에서 잠겨 있었다.\n그럼 손님은 어디로 나갔나.',
      en: 'The chain on the inside of the front door. The cut is fresh — bolt cutters.\nEllis says it was latched from the inside when they arrived. The bedroom window was locked from inside too.\nSo how did the guest leave?',
    },
  },
  {
    id: 'recorder',
    required: true,
    place: { ko: '침실 협탁', en: 'Bedside table' },
    no: 'E-09',
    name: { ko: '휴대용 녹음기', en: 'Cassette recorder' },
    summary: { ko: '"…그날 난 아무도 못 봤어요. 아무도."', en: '"…I didn\'t see anyone that day. No one."' },
    detail: {
      ko: '침대 옆 협탁. 테이프가 끝까지 감겨 있지 않았다. 누군가 이 부분까지 들었다.\n녹음된 목소리: "…그날 난 아무도 못 봤어요. 아무도."\n내 목소리와 닮았다. 녹음은 편집될 수 있다. 감정 의뢰 필요.',
      en: 'Bedside table. The tape was not rewound — someone listened up to this point.\nRecorded voice: "…I didn\'t see anyone that day. No one."\nIt sounds like my voice. Recordings can be edited. Send it for analysis.',
    },
  },
];

// ---- the victim's phone (opened in the world; see phoneData.ts)

EVIDENCE.push(
  {
    id: 'ph_msg',
    no: 'E-10',
    place: { ko: '피해자의 휴대폰 — 메시지', en: "Victim's phone — messages" },
    name: { ko: '발신자 없는 문자', en: 'Message with no caller ID' },
    summary: { ko: '"4시 전에 끝내자. 그 얘기 다시는 하고 싶지 않아."', en: '"Let\'s finish by four. I don\'t want to talk about that again."' },
    detail: {
      ko: '어젯밤 23:31. 발신자 정보 없음.\n"4시 전에 끝내자. 그 얘기 다시는 하고 싶지 않아."\n피해자의 답장: "오지 마요. 지난번처럼은 안 돼요." 답장은 읽음 표시만 남아 있고, 그 뒤로 기록이 없다.',
      en: 'Last night, 23:31. No caller ID.\n"Let\'s finish by four. I don\'t want to talk about that again."\nHis reply: "Don\'t come. It can\'t be like last time." Read, and nothing after it.',
    },
  },
  {
    id: 'ph_photo',
    no: 'E-11',
    place: { ko: '피해자의 휴대폰 — 사진첩', en: "Victim's phone — photos" },
    name: { ko: '사진첩의 같은 사진', en: 'The same photo, in his album' },
    summary: { ko: '가운데 얼굴이 긁혀 있다. 뒷면 "웨스트 공동주택, 2021년 겨울".', en: 'The middle face is scratched out. Back: "West Tenements, winter 2021".' },
    detail: {
      ko: '피해자의 사진첩. 침실 책장의 사진과 같은 사진이다. 세 사람, 공동주택 앞.\n피해자는 가운데. 그 얼굴만 날카로운 것으로 반복해서 긁혀 있다.\n뒷면: "웨스트 공동주택, 2021년 겨울".',
      en: 'His album. The same photo as the bedroom shelf. Three people in front of the tenements.\nHe is in the middle. Only his face is scratched out, again and again.\nBack: "West Tenements, winter 2021".',
    },
  },
  {
    id: 'ph_voice',
    no: 'E-12',
    place: { ko: '피해자의 휴대폰 — 녹음 파일', en: "Victim's phone — voice memos" },
    name: { ko: '음성 메모 3 (0:40)', en: 'Voice memo 3 (0:40)' },
    summary: { ko: '"문은 내가 잠갔다. 내가 잠갔어."', en: '"I locked the door. I locked it."' },
    detail: {
      ko: '피해자가 남긴 음성 메모. 어젯밤 23:50경.\n"…그 사람이 웃으면서 들어왔어. 발도 안 닦고. 문은 내가 잠갔다. 내가 잠갔어."\n목소리는 떨리지만 또렷하다. 마지막 몇 초는 잡음에 묻혀 있다.',
      en: 'A voice memo he left, around 23:50 last night.\n"…He came in smiling. Didn\'t even wipe his feet. I locked the door. I locked it."\nThe voice shakes but is clear. The last few seconds are lost in noise.',
    },
  },
  {
    id: 'ph_draft',
    no: 'E-13',
    place: { ko: '피해자의 휴대폰 — 메시지 휴지통', en: "Victim's phone — deleted messages" },
    name: { ko: '지워진 답장', en: 'A deleted reply' },
    summary: { ko: '"4시에 와요. 체인은 걸어 둘게요."', en: '"Come at four. I\'ll keep the chain on."' },
    detail: {
      ko: '발신자 없는 번호에게 쓴 답장. 오늘 00:47 작성, 보내지 않고 지웠다.\n"4시에 와요. 체인은 걸어 둘게요. 얼굴 보고 얘기하고 끝내요."\n23:36에는 "오지 마요"라고 보냈다. 한 시간 사이에 마음이 바뀌었거나, 바꾸려다 그만뒀다.',
      en: 'A reply to the no-caller-ID number, written at 00:47 today, never sent, deleted.\n"Come at four. I\'ll keep the chain on. We talk face to face and end it."\nAt 23:36 he had sent "Don\'t come." Within the hour he changed his mind, or almost did.',
    },
  },
  {
    id: 'ph_search',
    no: 'E-14',
    place: { ko: '피해자의 휴대폰 — WEB 기록', en: "Victim's phone — WEB history" },
    name: { ko: '검색 기록 "도어체인"', en: 'Search: "door chain"' },
    summary: { ko: '"도어체인 밖에서 여는 법". 어젯밤 23:51, 그리고 오늘 03:02에 다시.', en: '"Open door chain from outside". 23:51 last night, and again at 03:02.' },
    detail: {
      ko: 'WEB 검색: "도어체인 밖에서 여는 법" (어젯밤 23:51).\n같은 질문 글을 오늘 03:02에 한 번 더 열었다. 강력계로 전화를 걸기 한 시간쯤 전이다.\n9일에는 체인 설치 나사를 검색했고, 철물점에서 체인을 샀다. 산 지 닷새 된 체인이었다.',
      en: 'WEB search: "open door chain from outside" (23:51 last night).\nHe opened the same Q&A page again at 03:02 today, about an hour before he called Homicide.\nOn the 9th he searched for chain screws and bought a chain at the hardware store. He had owned the chain for five days.',
    },
  },
);

// found in the flat with the flashlight (2026-12-13). Optional: it never blocks progress.
EVIDENCE.push({
  id: 'blood_door',
  no: 'E-15',
  place: { ko: '현관문 안쪽 — 문짝 아래와 가장자리', en: 'Front door, inner face — low on the leaf and its edge' },
  name: { ko: '현관문의 혈흔', en: 'Blood on the front door' },
  summary: { ko: '문짝 안쪽 아래, 무릎보다 낮은 곳에 쓸린 핏자국', en: 'Blood brushed onto the inner face, below the knee' },
  detail: {
    ko: '현관문 문짝 안쪽 면 아래쪽과 열리는 쪽 가장자리에 쓸린 핏자국. 모두 무릎보다 낮다.\n쓸린 결이 바닥의 끌린 자국과 같은 방향이다. 바깥에서 안쪽으로. 바깥 면 아래에도 작은 방울 몇 개.\n손으로 짚은 자국은 없다.',
    en: 'Blood brushed onto the lower inner face of the door and along its opening edge, all of it below the knee.\nThe streaks run the same way as the drag marks on the floor: from outside, in. A few small drops low on the outer face too.\nNo hand marks.',
  },
});

export const EVIDENCE_BY_ID = new Map(EVIDENCE.map((e) => [e.id, e]));

/**
 * Evidence that bears on other evidence, shown as links in the case file. Each pair is written once and
 * shown both ways. The note says what ties them (what Aaron noticed), never what it means.
 */
export const RELATED: { a: string; b: string; why: Tx }[] = [
  { a: 'photo', b: 'ph_photo', why: { ko: '같은 사진. 가운데 얼굴이 똑같이 긁혀 있다.', en: 'The same photo, the same face scratched out.' } },
  { a: 'photo', b: 'idcard', why: { ko: '둘 다 2021년. 사진은 겨울, 출입증은 그해 발급.', en: 'Both 2021: the photo that winter, the pass issued that year.' } },
  { a: 'calendar', b: 'phone', why: { ko: '04:10 발신, 달력의 4:12. 2분 차이.', en: 'Called at 04:10; the calendar says 4:12. Two minutes apart.' } },
  { a: 'chain', b: 'cups', why: { ko: '손님이 있었는데, 문은 안에서 걸려 있었다.', en: 'He had a guest, yet the door was chained from inside.' } },
  { a: 'chain', b: 'ph_voice', why: { ko: '"문은 내가 잠갔다." 체인도 안에서 걸려 있었다.', en: '"I locked the door." The chain was on from inside too.' } },
  { a: 'recorder', b: 'ph_voice', why: { ko: '둘 다 녹음된 목소리. 감정 의뢰 대상.', en: 'Both are recorded voices. Both go for analysis.' } },
  { a: 'scrawl', b: 'ph_msg', why: { ko: '"그 얘기 다시는" / "그날 일은 묻어 둬". 같은 일을 말한다.', en: '"Never talk about that again" / "Leave that day buried". The same thing.' } },
  { a: 'cups', b: 'ph_msg', why: { ko: '"4시 전에 끝내자." 그리고 컵이 두 개.', en: '"Let\'s finish by four." And two cups.' } },
  { a: 'chain', b: 'ph_draft', why: { ko: '"체인은 걸어 둘게요." 체인은 정말 안에서 걸려 있었다.', en: '"I\'ll keep the chain on." It was, from inside.' } },
  { a: 'ph_msg', b: 'ph_draft', why: { ko: '같은 번호. "오지 마요" 한 시간 뒤의 지운 답장.', en: 'The same number. The deleted reply an hour after "Don\'t come".' } },
  { a: 'chain', b: 'ph_search', why: { ko: '밖에서 체인을 여는 법을 찾아봤다. 체인은 안에서 걸린 채였다.', en: 'He looked up how a chain opens from outside. It was still hooked inside.' } },
  { a: 'body', b: 'idcard', why: { ko: '신원 확인. 네이선 콜.', en: 'Identification: Nathan Cole.' } },
];

// ------------------------------------------------------------------ inventory (Aaron's own things)

/** What an inventory item does when used. */
export type ItemUse = 'phone' | 'flashlight' | 'notebook' | null;

export interface ItemDef {
  id: string;
  name: Tx;
  summary: Tx;
  detail: Tx;
  use: ItemUse;
  /** Where it came from, when it was not found at the scene. */
  place: Tx;
}

/** Aaron's own things. Kept apart from evidence: these are tools, not findings. */
export const ITEMS: ItemDef[] = [
  {
    id: 'my_phone',
    name: { ko: '휴대폰', en: 'Phone' },
    summary: { ko: '업무용. 통화 기록과 부재중 전화.', en: 'Work phone. Calls and missed calls.' },
    detail: {
      ko: '경찰서에서 지급한 업무용 휴대폰. 오전 4시 12분, 이 전화로 출동 연락을 받았다.\n배터리 61%. 신호는 약하다.',
      en: 'Department-issued work phone. At 4:12 a.m. the call-out came on this.\nBattery 61%. Weak signal.',
    },
    use: 'phone',
    place: { ko: '소지품 — 출동 전부터', en: 'Carried — since before the call-out' },
  },
  {
    id: 'flashlight',
    name: { ko: '손전등', en: 'Flashlight' },
    summary: { ko: '알루미늄 손전등. 켜고 끈다.', en: 'Aluminium flashlight. On and off.' },
    detail: {
      ko: '현장용 알루미늄 손전등. 스위치가 뻑뻑하다.\n이 건물은 복도 형광등부터 믿을 수가 없다.',
      en: 'An aluminium scene light. The switch is stiff.\nIn this building even the hall lights cannot be trusted.',
    },
    use: 'flashlight',
    place: { ko: '소지품 — 차에서 챙김', en: 'Carried — taken from the car' },
  },
  {
    id: 'keys',
    name: { ko: '열쇠 꾸러미', en: 'Keys' },
    summary: { ko: '차 열쇠와 집 열쇠.', en: 'Car key and house key.' },
    detail: {
      ko: '차 열쇠 하나, 집 열쇠 하나. 낡은 열쇠고리.\n여기서는 쓸 데가 없다.',
      en: 'One car key, one house key, on a worn ring.\nNo use for them here.',
    },
    use: null,
    place: { ko: '소지품 — 출동 전부터', en: 'Carried — since before the call-out' },
  },
  {
    id: 'notebook',
    name: { ko: '수첩', en: 'Notebook' },
    summary: { ko: '현장 메모. 수사 기록을 연다.', en: 'Scene notes. Opens the case log.' },
    detail: {
      ko: '손때 묻은 수첩. 현장에서 본 것을 시간 순으로 적는다.\n사용하면 수사 기록을 펼친다.',
      en: 'A well-thumbed notebook. What I see at a scene goes in here, in order.\nUse it to open the case log.',
    },
    use: 'notebook',
    place: { ko: '소지품 — 출동 전부터', en: 'Carried — since before the call-out' },
  },
  {
    id: 'badge',
    name: { ko: '경찰 신분증', en: 'Police ID' },
    summary: { ko: '그레이브힐 경찰서 강력계 형사.', en: 'Detective, Gravehill PD Homicide.' },
    detail: {
      ko: '그레이브힐 경찰서 강력계. 형사 에런 밀러.\n사진 속 얼굴이 지금보다 덜 지쳐 보인다.',
      en: 'Gravehill PD, Homicide. Detective Aaron Miller.\nThe face in the photo looks less tired than now.',
    },
    use: null,
    place: { ko: '소지품 — 출동 전부터', en: 'Carried — since before the call-out' },
  },
];

export const ITEMS_BY_ID = new Map(ITEMS.map((i) => [i.id, i]));

/** Everything Aaron carries from the start; the game clock time they count as acquired. */
export const START_ITEMS = ['my_phone', 'flashlight', 'keys', 'notebook', 'badge'];

// ------------------------------------------------------------------ phone calls to Aaron's phone

export interface CallerDef {
  id: string;
  name: Tx;
  /** Shown under the name on the incoming-call card. */
  sub: Tx;
  number: string;
}

export const CALLERS: Record<string, CallerDef> = {
  david: {
    id: 'david',
    name: { ko: '데이비드', en: 'David' },
    sub: { ko: '법의학자', en: 'Forensic pathologist' },
    number: '(427) 555-0113',
  },
  mother: {
    id: 'mother',
    name: { ko: '네이선의 어머니', en: "Nathan's mother" },
    sub: { ko: '유족', en: 'Next of kin' },
    number: '(427) 555-0123',
  },
  dispatch: {
    id: 'dispatch',
    name: { ko: '상황실', en: 'Dispatch' },
    sub: { ko: '그레이브힐 경찰서', en: 'Gravehill PD' },
    number: '(427) 555-0116',
  },
};

// ------------------------------------------------------------------ objectives

export const OBJECTIVES: Record<string, ObjectiveDef> = {
  // the walk in (CHAPTER 01, 2026-12-16)
  street: { id: 'street', text: { ko: '건물로 들어간다', en: 'Go into the building' } },
  signin: { id: 'signin', text: { ko: '경비실 창구의 출입 기록부에 서명한다', en: 'Sign in on the scene log at the guard booth' } },
  climb: { id: 'climb', text: { ko: '계단으로 3층까지 올라간다', en: 'Take the stairs up to the third floor' } },
  enter: { id: 'enter', text: { ko: '307호 현장에 들어간다', en: 'Enter apartment 307' } },
  survey: { id: 'survey', text: { ko: '현장을 조사한다 — 피해자와 단서를 확인', en: 'Survey the scene — the victim and the clues' } },
  photos: { id: 'photos', text: { ko: '현장 사진을 데이비드에게 보낸다 — 휴대폰 메신저', en: 'Send the scene photos to David — phone messenger' } },
  recorder: { id: 'recorder', text: { ko: '침실의 녹음기를 확인한다', en: 'Check the recorder in the bedroom' } },
  // after David's call and the tape, while a key piece of evidence is still missing: the bathroom beat waits for
  // all of them (checkNoah), so the objective says so instead of promising a sound that will not come (2026-12-14)
  clues: { id: 'clues', text: { ko: '현장에서 놓친 단서를 마저 찾는다', en: 'Find the clues still missing at the scene' } },
  sound: { id: 'sound', text: { ko: '욕실 쪽 소리를 확인한다', en: 'Check the sound from the bathroom' } },
  mother: { id: 'mother', text: { ko: '울리는 네이선의 휴대폰을 확인한다', en: "Check Nathan's phone, it is ringing" } },
  motherDial: { id: 'motherDial', text: { ko: '네이선의 어머니에게 전화한다 — (427) 555-0123', en: "Call Nathan's mother — (427) 555-0123" } },
  leave: { id: 'leave', text: { ko: '현장을 떠난다 — 복도 끝 계단', en: 'Leave — the stairwell at the end of the hall' } },
};

// ------------------------------------------------------------------ case log

export const LOG: Record<string, LogDef> = {
  // the walk in and the first report (CHAPTER 01, 2026-12-16)
  approach: { id: 'approach', time: '04:35', text: { ko: '웨스트 공동주택 앞 도착. 순찰 12호차 대기 중.', en: 'At West Tenements. Patrol unit 12 outside.' } },
  signin: { id: 'signin', time: '04:37', text: { ko: '경비실 창구의 출입 기록부에 진입 서명.', en: 'Signed in on the scene log at the guard booth.' } },
  report: { id: 'report', time: '05:05', text: { ko: '엘리스에게 현장 보고. 엘리스가 데이비드에게 전달.', en: 'Reported the scene to Ellis. She passes it to David.' } },
  arrive: { id: 'arrive', time: '04:38', text: { ko: '웨스트 공동주택 3층 도착. 307호, 출입 통제 중.', en: 'Arrived, West Tenements, 3rd floor. Apt. 307 taped off.' } },
  enter: { id: 'enter', time: '04:41', text: { ko: '현장 진입. 시신은 거실 바닥.', en: 'Entered the scene. Body on the living room floor.' } },
  scrawl: { id: 'scrawl', time: '04:43', text: { ko: '벽의 문장 확인 — 작성된 지 얼마 안 됨.', en: 'Wall writing noted — recent.' } },
  body: { id: 'body', time: '04:45', text: { ko: '피해자 확인. 왼쪽 눈썹 흉터. (잠깐 얼굴을 잘못 봤다. 조명 탓.)', en: 'Victim examined. Scar, left eyebrow. (Misread the face for a moment. The light.)' } },
  idcard: { id: 'idcard', time: '04:46', text: { ko: '신원 확인 — 네이선 콜, 41세.', en: 'ID confirmed — Nathan Cole, 41.' } },
  calendar: { id: 'calendar', time: '04:47', text: { ko: '달력의 4:12 — 내가 전화를 받은 시각.', en: 'Calendar reads 4:12 — when I got the call.' } },
  phone: { id: 'phone', time: '04:48', text: { ko: '피해자, 04:10 강력계로 발신. 0초.', en: 'Victim called Homicide at 04:10. Zero seconds.' } },
  photo: { id: 'photo', time: '04:50', text: { ko: '사진 속 가운데 인물, 얼굴이 지워져 있음. 2021년 겨울.', en: 'Middle figure in the photo scratched out. Winter 2021.' } },
  cups: { id: 'cups', time: '04:51', text: { ko: '컵 두 개 — 방문자가 있었다.', en: 'Two cups — there was a visitor.' } },
  power: { id: 'power', time: '04:42', text: { ko: '307호 전기 끊김 — 분전반 메인 차단기가 내려가 있음. 현장 보존, 손대지 않음.', en: 'No power in 307 — the main breaker is down. Left as found.' } },
  blood_door: { id: 'blood_door', time: '04:44', text: { ko: '현관문 아래쪽 혈흔 — 끌린 자국과 같은 방향.', en: 'Blood low on the front door — same direction as the drag marks.' } },
  chain: { id: 'chain', time: '04:52', text: { ko: '체인과 창문 모두 안에서 잠김. 밀실.', en: 'Chain and window both locked from inside. A closed room.' } },
  witness4: { id: 'witness4', time: '04:53', text: { ko: '엘리스(메신저): 306호, 4시쯤 위층 문 닫히는 소리 한 번.', en: 'Ellis (chat): 306 heard a door upstairs shut once, around four.' } },
  ph_cal: { id: 'ph_cal', time: '04:49', text: { ko: '피해자 캘린더: 오늘 04:00, 제목 없는 일정.', en: 'Victim calendar: an untitled event today at 04:00.' } },
  ph_chainpic: { id: 'ph_chainpic', time: '04:49', text: { ko: '피해자 사진 휴지통: 00:52 현관 체인 사진, 같은 날 삭제.', en: 'Victim photo trash: the door chain at 00:52, deleted that night.' } },
  ph_draft: { id: 'ph_draft', time: '04:49', text: { ko: '지워진 답장: "4시에 와요. 체인은 걸어 둘게요."', en: 'Deleted reply: "Come at four. I\'ll keep the chain on."' } },
  ph_search: { id: 'ph_search', time: '04:49', text: { ko: '피해자 검색 기록: 도어체인을 밖에서 여는 법.', en: 'Victim searched how a door chain opens from outside.' } },
  photosSent: { id: 'photosSent', time: '04:54', text: { ko: '현장 사진을 데이비드에게 전송.', en: 'Sent the scene photos to David.' } },
  david: { id: 'david', time: '04:55', text: { ko: '데이비드: 흉터 위치가 나와 같다. 혈연 관계 없음.', en: 'David: the scar sits where mine does. No blood relation.' } },
  recorder: { id: 'recorder', time: '04:58', text: { ko: '녹음기 재생. 목소리가 나와 닮았다 — 편집 가능성.', en: 'Played the tape. The voice resembles mine — possibly edited.' } },
  noah: { id: 'noah', time: '05:03', text: { ko: '노아가 현장에 왔다. 오늘은 여기까지.', en: 'Noah came by. That is enough for tonight.' } },
  mother: { id: 'mother', time: '05:04', text: { ko: '네이선 콜의 어머니에게 전화로 사망 사실을 알림. 순찰대가 댁으로 감.', en: "Called Nathan Cole's mother and told her. A patrol car went to her." } },
  leave: { id: 'leave', time: '05:06', text: { ko: '현장 이탈. 녹음기는 감정 의뢰.', en: 'Left the scene. Tape sent for analysis.' } },
};

// ------------------------------------------------------------------ dialogue

export const LINES = {
  arrivalRadio: [
    { who: 'radio', name: N.ellis, text: { ko: '밀러, 도착했어? 307호야. 테이프 안쪽.', en: "Miller, you here? It's 307. Inside the tape." }, voice: ELLIS_01 },
    { who: 'aaron', name: N.says, text: { ko: '도착했어. 들어간다.', en: "I'm here. Going in." }, voice: AARON_06 },
    { who: 'radio', name: N.ellis, text: { ko: '체인이 안에서 걸려 있어서 잘랐어. 손댄 건 그것뿐이야.', en: 'The chain was on from the inside, so we cut it. That is all we touched.' }, voice: ELLIS_02 },
    { who: 'aaron', name: N.says, text: { ko: '알았어.', en: 'Copy.' }, voice: AARON_07 },
    { who: 'radio', name: N.ellis, text: { ko: '난 아래층에서 목격자 받을게. 다 보면 불러.', en: "I'm taking witnesses downstairs. Call me when you're done." }, voice: ELLIS_03 },
    { who: 'aaron', name: N.says, text: { ko: '그래. 끝나면 부를게.', en: 'Will do.' }, voice: AARON_08 },
  ] satisfies Line[],
  // E on the recorder before David's call (2026-12-14, user request: the tape waits for David, who points to it)
  recorderWait: [
    { who: 'self', text: { ko: '…녹음기. 아직 손대지 말자. 현장부터 보고.', en: '…A recorder. Hands off for now. The scene first.' } },
  ] satisfies Line[],
  enter: [
    { who: 'self', text: { ko: '…불이 하나도 안 켜져 있다.', en: '…Not a single light on.' } },
    { who: 'self', text: { ko: '…공기가 차다. 창문은 닫혀 있는데.', en: '…The air is cold. The windows are shut.' } },
  ] satisfies Line[],
  bodyFlash: [
    { who: 'self', text: { ko: '……', en: '……' }, dur: 1.4 },
    { who: 'self', text: { ko: '…방금… 내 얼굴이… 보였는데…', en: '…Just now… that was… my face…' } },
    { who: 'self', text: { ko: '…아니야. 피곤해서 그래… 불빛 때문이겠지.', en: "…No. I'm just tired… it's the light." } },
  ] satisfies Line[],
  davidCall: [
    { who: 'phone', name: N.david, text: { ko: '에런, 나야. 사진 받았어.', en: "Aaron, it's me. Got your photos." }, voice: DAVID_01 },
    { who: 'aaron', name: N.says, text: { ko: '뭐 나왔어?', en: "What've you got?" }, voice: AARON_01 },
    { who: 'phone', name: N.david, text: { ko: '흉터 말이야. 왼쪽 눈썹, 길이랑 각도까지… 자네 거랑 같은 자리야.', en: 'The scar. Left eyebrow, the length, the angle… same place as yours.' }, voice: DAVID_02 },
    { who: 'aaron', name: N.says, text: { ko: '우연이겠지.', en: 'Coincidence.' }, voice: AARON_02 },
    { who: 'phone', name: N.david, text: { ko: '혹시 몰라서 기록도 돌려 봤어. 혈연 관계는 없어. 서류상으론 남이야.', en: "I ran the records just in case. No blood relation. On paper you're strangers." }, voice: DAVID_03 },
    { who: 'aaron', name: N.says, text: { ko: '그럼 별거 아니네. 다른 건?', en: "Then it's nothing. Anything else?" }, voice: AARON_03 },
    { who: 'phone', name: N.david, text: { ko: '침실에 녹음기가 있다던데. 그것도 확인해.', en: "They said there's a recorder in the bedroom. Check that too." }, voice: DAVID_04 },
    { who: 'aaron', name: N.says, text: { ko: '확인할게. 다시 전화할게.', en: "I'll check it. I'll call you back." }, voice: AARON_04 },
  ] satisfies Line[],
  davidCallAfterTape: [
    { who: 'phone', name: N.david, text: { ko: '에런, 나야. 사진 받았어.', en: "Aaron, it's me. Got your photos." }, voice: DAVID_01 },
    { who: 'aaron', name: N.says, text: { ko: '뭐 나왔어?', en: "What've you got?" }, voice: AARON_01 },
    { who: 'phone', name: N.david, text: { ko: '흉터 말이야. 왼쪽 눈썹, 길이랑 각도까지… 자네 거랑 같은 자리야.', en: 'The scar. Left eyebrow, the length, the angle… same place as yours.' }, voice: DAVID_02 },
    { who: 'aaron', name: N.says, text: { ko: '우연이겠지.', en: 'Coincidence.' }, voice: AARON_02 },
    { who: 'phone', name: N.david, text: { ko: '혹시 몰라서 기록도 돌려 봤어. 혈연 관계는 없어. 서류상으론 남이야.', en: "I ran the records just in case. No blood relation. On paper you're strangers." }, voice: DAVID_03 },
    { who: 'aaron', name: N.says, text: { ko: '그럼 별거 아니네. 고마워, 데이비드.', en: "Then it's nothing. Thanks, David." }, voice: AARON_05 },
  ] satisfies Line[],
  motherCall: [...MOTHER_CALL, ...MOTHER_BREAKS],
  tape: [
    { who: 'tape', name: N.tape, text: { ko: '(잡음)', en: '(hiss)' }, dur: 1.6 },
    { who: 'tape', name: N.tape, text: { ko: '…그날 난 아무도 못 봤어요. 아무도.', en: "…I didn't see anyone that day. No one." }, voice: TAPE_01 },
  ] satisfies Line[],
  afterTape: [
    { who: 'self', text: { ko: '……내 목소리 같다.', en: '…That sounds like me.' } },
    { who: 'self', text: { ko: '아니. 이런 말을 한 적 없다. 누가 짜깁기한 거다.', en: 'No. I never said that. Someone cut this together.' } },
  ] satisfies Line[],
  soundCue: [{ who: 'self', text: { ko: '…욕실 쪽에서 소리가 났다.', en: '…Something in the bathroom.' } }] satisfies Line[],
  noah: [
    { who: 'noah', name: N.noah, text: { ko: '에런.', en: 'Aaron.' }, dur: 2, voice: NOAH_01 },
    { who: 'noah', name: N.noah, text: { ko: '오늘은 여기까지 해.', en: "That's enough for tonight." }, voice: NOAH_02 },
    { who: 'aaron', name: N.says, text: { ko: '노아? 언제 왔어.', en: 'Noah? When did you get here?' }, voice: AARON_11 },
    { who: 'noah', name: N.noah, text: { ko: '그 테이프, 네 목소리 아니야. 그렇게 들릴 뿐이야.', en: "That tape isn't your voice. It only sounds like it." }, voice: NOAH_03 },
    { who: 'noah', name: N.noah, text: { ko: '편집된 거야. 감정 맡기고, 오늘은 집에 가.', en: "It's been edited. Send it off. Go home." }, voice: NOAH_04 },
    { who: 'aaron', name: N.says, text: { ko: '…그래. 알았어.', en: '…Yeah. All right.' }, voice: AARON_12 },
  ] satisfies Line[],
  noahGone: [
    { who: 'self', text: { ko: '……', en: '……' }, dur: 1.2 },
    { who: 'self', text: { ko: '노아 말이 맞다. 편집된 거다. 내일 다시 본다.', en: "Noah's right. It's edited. I'll look again tomorrow." } },
  ] satisfies Line[],
};

/** One-line thoughts on first look at each evidence item. */
export const FIRST_LOOK: Record<string, Line[]> = {
  scrawl: [{ who: 'self', text: { ko: '…누구한테 하는 말이지.', en: '…Who is that meant for?' } }],
  idcard: [{ who: 'self', text: { ko: '2021년. 5년 전이다.', en: '2021. Five years ago.' } }],
  calendar: [{ who: 'self', text: { ko: '4시 12분. 전화가 걸려 온 시각이다.', en: '4:12. When the call came.' } }],
  phone: [{ who: 'self', text: { ko: '우리한테 걸었다. 그리고 아무 말도 못 했다.', en: 'He called us. And never got a word out.' } }],
  photo: [{ who: 'self', text: { ko: '가운데 얼굴만. 누군지 알고 지운 거다.', en: 'Only the middle face. Whoever did this knew who it was.' } }],
  cups: [{ who: 'self', text: { ko: '손님이 있었다.', en: 'He had company.' } }],
  chain: [{ who: 'self', text: { ko: '안에서 걸린 체인. 그럼 나간 사람은 없다.', en: 'Chained from inside. Then nobody left.' } }],
  blood_door: [{ who: 'self', text: { ko: '무릎 아래에만 묻어 있다.', en: 'Only below the knee.' } }],
};

/** Things to look at that are not evidence. */
/** Food inside the fridge that can be inspected (ids match FridgeItem.id in props.ts). Plain detail, no evidence. */
export const FRIDGE_ITEMS: Record<string, { name: Tx; body: Tx }> = {
  milk: {
    name: { ko: '우유', en: 'Milk' },
    body: { ko: '유통기한이 이틀 지났다. 뚜껑이 한 번 열렸다 닫힌 자국이 있다.', en: 'Two days past its date. The cap has been opened and closed once.' },
  },
  cake: {
    name: { ko: '케이크', en: 'Cake' },
    // the cake he was taking to his mother tonight: February 14 is her birthday (2026-12-27, user's decision; his
    // calendar: dinner at 18:00; his note: off on the 14th, Mom's). Whole and in its box
    body: { ko: '흰 상자에 든 케이크. 아직 손대지 않았다. 옆면 스티커: "2/13 픽업". 오늘 저녁 어디 가져가려던 걸까.', en: 'A cake in a white box, untouched. A sticker on the side: "Pick-up 2/13". Meant for somewhere tonight?' },
  },
};

export const OBSERVATIONS: Record<string, { name: Tx; body: Tx }> = {
  door305: { name: { ko: '305호 문', en: 'Door 305' }, body: { ko: '잠겨 있다. 안쪽은 조용하다.', en: 'Locked. Quiet inside.' } },
  door306: { name: { ko: '306호 문', en: 'Door 306' }, body: { ko: '잠겨 있다. 문틈으로 불빛도 소리도 새어 나오지 않는다.', en: 'Locked. No light under the door, and no sound.' } },
  door308: { name: { ko: '308호 문', en: 'Door 308' }, body: { ko: '잠겨 있다. 문 앞에 신문이 사흘 치 쌓여 있다.', en: 'Locked. Three days of newspapers on the mat.' } },
  stairs: { name: { ko: '3층 복도 문 나가기', en: 'Leave by the 3rd floor door' }, body: { ko: '아직 현장을 다 보지 못했다.', en: "I'm not done with the scene yet." } },
  window: { name: { ko: '침실 창문', en: 'Bedroom window' }, body: { ko: '안에서 걸쇠가 잠겨 있다. 바깥은 3층 높이, 발 디딜 곳이 없다.', en: 'Latched from inside. Three floors up, nothing to stand on outside.' } },
  mirror: { name: { ko: '욕실 거울', en: 'Bathroom mirror' }, body: { ko: '김이 서렸던 자국이 마르고 있다. 비친 건 나뿐이다.', en: 'Old condensation drying on the glass. Only me in it.' } },
  tv: { name: { ko: '텔레비전', en: 'Television' }, body: { ko: '꺼져 있다. 대기 전원 불빛도 없다. 화면에 먼지가 없다. 최근까지 켜져 있었다.', en: 'Off, not even the standby light. No dust on the screen — it was on until recently.' } },
  fridge: { name: { ko: '냉장고', en: 'Fridge' }, body: { ko: '안쪽 불이 켜지지 않는다. 그래도 아직 서늘하다. 우유, 달걀, 상자에 든 케이크.', en: 'The light inside stays off. Still cool, though. Milk, eggs, a boxed cake.' } },
  microwave: { name: { ko: '전자레인지', en: 'Microwave' }, body: { ko: '시계 창이 꺼져 있다. 버튼을 눌러도 아무 반응이 없다.', en: 'The clock is dark. The buttons do nothing.' } },
  breaker: { name: { ko: '분전반', en: 'Breaker panel' }, body: { ko: '메인 차단기가 내려가 있다. 나머지는 다 올라가 있는데, 집 안 어디에도 전기가 안 들어온다.\n감식이 끝날 때까지 손대지 않는다.', en: 'The main breaker is down. The rest are up, and nothing in the flat has power.\nNot touching it until forensics are done.' } },
  // the attack, as the blood reads (2026-12-15, user's decision): a first blow to the head in the kitchen, standing;
  // he got as far as the corridor; dragged back in on the floor, past the door, to the living room. Observations
  // only: nothing here says who.
  blood_hall: { name: { ko: '복도 벽의 혈흔', en: 'Blood on the corridor wall' }, body: { ko: '벽 아래쪽 타일에 쓸린 핏자국. 바닥의 끌린 자국은 여기서 시작된다. 여기까지 나왔다가, 다시 안으로 끌려 들어갔다.', en: 'Blood brushed low on the tiles. The drag marks on the floor start here. He got this far, then was dragged back inside.' } },
  blood_kitchen: { name: { ko: '부엌 바닥의 핏방울', en: 'Drops on the kitchen floor' }, body: { ko: '조리대 앞에 둥근 핏방울 몇 개. 위에서 곧게 떨어졌다. 서 있을 때 흘린 피다. 상판 모서리에도 문질린 자국. 처음 맞은 곳은 여기다.', en: 'A few round drops in front of the counter, fallen straight down: he was standing when he bled here. A smear on the edge of the counter too. This is where the first blow landed.' } },
  bed: { name: { ko: '침대', en: 'Bed' }, body: { ko: '잠든 흔적이 없다. 이불이 각 잡혀 개어져 있다.', en: 'Not slept in. The blanket is folded with corners.' } },
  tub: { name: { ko: '욕조', en: 'Bathtub' }, body: { ko: '말라 있다. 배수구 근처에 물방울 몇 개.', en: 'Dry. A few drops near the drain.' } },
};

/** What of these has been looked at (`examined` in the save), in that order, for the case file. */
export const seenThings = (examined: string[]): { name: Tx; text: Tx }[] =>
  examined.flatMap((id) => {
    const o = id.startsWith('fridge_') ? FRIDGE_ITEMS[id.slice(7)] : OBSERVATIONS[id];
    return o && id !== 'stairs' ? [{ name: o.name, text: o.body }] : [];
  });

/**
 * The flat's wall light switches (the flat has no power: none of them lights anything). Each flips with its
 * own sound; the first one tried anywhere says what is wrong, after that each switch has its own line.
 * Not observations: they do not count toward what has been looked at.
 */
export const SWITCHES: Record<string, { name: Tx; sound: 'click' | 'dead' | 'buzz'; line: Tx }> = {
  sw_entry: { name: { ko: '조명 스위치', en: 'Light switch' }, sound: 'click', line: { ko: '딸깍. 천장 등이 켜지지 않는다.', en: 'Click. The ceiling light stays dark.' } },
  sw_bed: { name: { ko: '침실 조명 스위치', en: 'Bedroom light switch' }, sound: 'dead', line: { ko: '스위치가 힘없이 넘어간다. 침실도 깜깜하다.', en: 'The switch flops over. The bedroom stays dark.' } },
  sw_bath: { name: { ko: '욕실 조명 스위치', en: 'Bathroom light switch' }, sound: 'click', line: { ko: '딸깍. 욕실 전구도 죽어 있다.', en: 'Click. The bathroom bulb is dead too.' } },
  sw_kitchen: { name: { ko: '부엌 조명 스위치', en: 'Kitchen light switch' }, sound: 'buzz', line: { ko: '윙, 하고 아주 잠깐 울리다 끊긴다. 불은 안 들어온다.', en: 'A faint hum, for a moment, then nothing. No light.' } },
};
export const SWITCH_FIRST: Tx = { ko: '…전기가 안 들어온다. 집 전체가.', en: "…No power. The whole flat." };

/**
 * Radio traffic: plays by itself while Aaron keeps working, through the radio filter, and stays readable in
 * the case file's radio tab. A separate channel from his phone (calls, messenger): never shown in its apps.
 */
export const RADIO: Record<string, Line[]> = {
  arrival: LINES.arrivalRadio,
  witness: [
    { who: 'radio', name: N.ellis, text: { ko: '밀러, 같은 층 306호. 할머니가 4시쯤 위층에서 문 닫히는 소리를 한 번 들었대.', en: 'Miller, 306, same floor. The old lady heard a door upstairs shut once, around four.' }, voice: ELLIS_47 },
    { who: 'aaron', name: N.says, text: { ko: '한 번만?', en: 'Just once?' }, voice: AARON_09 },
    { who: 'radio', name: N.ellis, text: { ko: '쾅, 한 번. 발소리는 못 들었고. 자세한 건 팀 채팅방에 올릴게.', en: 'One bang. No footsteps. I will post the rest in the group chat.' }, voice: ELLIS_05 },
    { who: 'aaron', name: N.says, text: { ko: '고마워, 엘리스.', en: 'Thanks, Ellis.' }, voice: AARON_10 },
  ],
  // Ellis calls first when he heads out, then the report goes
  // (2026-12-16, user request). Voiced 2026-12-16 (tools/voice_elevenlabs.py ellis_06 .. aaron_14).
  report: [
    { who: 'radio', name: N.ellis, text: { ko: '밀러, 위는 어때? 괜찮아?', en: "Miller. How's it up there? You okay?" }, voice: ELLIS_06 },
    { who: 'aaron', name: N.says, text: { ko: '응. 여긴 다 봤어.', en: "Yeah. I'm done up here." }, voice: AARON_13 },
    { who: 'aaron', name: N.says, text: { ko: '정리해서 나머지 기록도 보내줄게.', en: "I'll put it together and send you the rest of the records." }, voice: AARON_14 },
    { who: 'radio', name: N.ellis, text: { ko: '지금 데이비드랑 얘기 중이야. 보내, 내가 넘길게.', en: "I'm talking with David right now. Send it over, I'll pass it on." }, voice: ELLIS_07 },
  ],
};
