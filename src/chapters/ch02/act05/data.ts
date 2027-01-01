import type { Line } from '../../../game/dialogue';
import type { Tx } from '../../../game/text';
import type { EvidenceDef } from '../../../game/types';
import AARON_79 from '../../../assets/voice/aaron_79.mp3';
import AARON_80 from '../../../assets/voice/aaron_80.mp3';
import AARON_81 from '../../../assets/voice/aaron_81.mp3';
import AARON_82 from '../../../assets/voice/aaron_82.mp3';
import AARON_83 from '../../../assets/voice/aaron_83.mp3';
import AARON_84 from '../../../assets/voice/aaron_84.mp3';
import AARON_85 from '../../../assets/voice/aaron_85.mp3';
import AARON_86 from '../../../assets/voice/aaron_86.mp3';
import MAYA_11 from '../../../assets/voice/maya_11.mp3';
import AARON_87 from '../../../assets/voice/aaron_87.mp3';
import MAYA_12 from '../../../assets/voice/maya_12.mp3';
import MAYA_13 from '../../../assets/voice/maya_13.mp3';
import AARON_88 from '../../../assets/voice/aaron_88.mp3';
import MAYA_14 from '../../../assets/voice/maya_14.mp3';
import AARON_89 from '../../../assets/voice/aaron_89.mp3';
import AARON_90 from '../../../assets/voice/aaron_90.mp3';
import MAYA_15 from '../../../assets/voice/maya_15.mp3';
import AARON_91 from '../../../assets/voice/aaron_91.mp3';
import MAYA_16 from '../../../assets/voice/maya_16.mp3';
import MAYA_17 from '../../../assets/voice/maya_17.mp3';
import ELLIS_33 from '../../../assets/voice/ellis_33.mp3';
import AARON_92 from '../../../assets/voice/aaron_92.mp3';
import ELLIS_34 from '../../../assets/voice/ellis_34.mp3';
import AARON_93 from '../../../assets/voice/aaron_93.mp3';
import ELLIS_35 from '../../../assets/voice/ellis_35.mp3';
import AARON_94 from '../../../assets/voice/aaron_94.mp3';
import ELLIS_36 from '../../../assets/voice/ellis_36.mp3';
import ELLIS_37 from '../../../assets/voice/ellis_37.mp3';
import AARON_95 from '../../../assets/voice/aaron_95.mp3';
import PEGGY_14 from '../../../assets/voice/peggy_14.mp3';
import PEGGY_15 from '../../../assets/voice/peggy_15.mp3';
import PEGGY_16 from '../../../assets/voice/peggy_16.mp3';
import PEGGY_17 from '../../../assets/voice/peggy_17.mp3';
import PEGGY_18 from '../../../assets/voice/peggy_18.mp3';
import PEGGY_19 from '../../../assets/voice/peggy_19.mp3';
import PEGGY_20 from '../../../assets/voice/peggy_20.mp3';
import PEGGY_21 from '../../../assets/voice/peggy_21.mp3';
import PEGGY_22 from '../../../assets/voice/peggy_22.mp3';
import PEGGY_23 from '../../../assets/voice/peggy_23.mp3';
import PEGGY_24 from '../../../assets/voice/peggy_24.mp3';
import PEGGY_25 from '../../../assets/voice/peggy_25.mp3';
import PEGGY_26 from '../../../assets/voice/peggy_26.mp3';
import PEGGY_27 from '../../../assets/voice/peggy_27.mp3';
import PEGGY_28 from '../../../assets/voice/peggy_28.mp3';
import PEGGY_29 from '../../../assets/voice/peggy_29.mp3';

/**
 * CHAPTER 02 · ACT 05 "THE MISSING FACE" (the script 룡 settled on 2026-12-28, docs/ACT05_대본초안.md). The scratched face
 * in the middle is Nathan's. Left open on purpose, never said here: who scratched it, who took the picture, who the two
 * beside him are. Nobody ties the withdrawn statement of 2009 to the tape.
 */

export const ACT05_STEPS = ['start', 'free', 'noon', 'ellis', 'unit', 'done'] as const;
export type Act05Step = (typeof ACT05_STEPS)[number];

export const CLOCK = { start: '11:40', papers: '11:46', spot: '11:52', maya: '12:00', ellis: '12:06' } as const;

export const CHOICE_KEY = { peggy: 'ch02.a05.peggy', maya: 'ch02.a05.maya' } as const;

export const OBJ = {
  peggy: { ko: '306호 주민에게 사진 보여 주기', en: 'Show the neighbour in 306 the photo' },
  peggyNoPhoto: { ko: '306호 주민에게 네이선에 대해 더 묻기', en: 'Ask the neighbour in 306 more about Nathan' },
  papers: { ko: '엘리스가 보낸 서류 확인', en: 'Look at the papers Ellis sent' },
  spot: { ko: '사진이 찍힌 자리 찾기', en: 'Find where the photo was taken' },
  maya: { ko: '마야의 전화 받기', en: "Take Maya's call" },
  ellis: { ko: '엘리스와 통화하기', en: 'Talk to Ellis' },
  unit: { ko: '307호로 가기', en: 'Go to 307' },
} satisfies Record<string, Tx>;
export const OPTIONAL: Tx = { ko: '(선택)', en: '(optional)' };

export const NAMES = {
  peggy: { ko: '페기 오설리번', en: "Peggy O'Sullivan" },
  walt: { ko: '월트 쿠퍼', en: 'Walt Cooper' },
  entrance: { ko: '건물 현관', en: 'Building entrance' },
  front: { ko: '정문', en: 'Main door' },
  unit307: { ko: '307호 문', en: 'Door 307' },
  spot: { ko: '사진과 맞춰 보기', en: 'Line up with the photo' },
} satisfies Record<string, Tx>;


/** `peggys`: he has no print of his own and goes by the one Peggy took, whose place this is. */
export function act05Evidence(peggys: boolean): EvidenceDef[] {
  const who = peggys
    ? { ko: '페기가 사진을 찍은 곳이다.', en: 'Peggy took it from here.' }
    : { ko: '사진을 찍은 사람이 서 있던 곳이다.', en: 'Whoever took it stood here.' };
  const spot: Tx = {
    ko: `공동주택 마당, 정문을 마주 보는 자리. 2021년 겨울 사진과 배경이 겹친다. ${who.ko}`,
    en: `The tenement yard, facing the main door. The background lines up with the winter 2021 photo. ${who.en}`,
  };
  const marks: Tx = {
    ko: '가늘고 단단한 것으로 여러 번 긁었다. 핀이나 칼끝으로 추정. 1월 30일 이전에 생겼다. 얼굴은 복원되지 않는다.',
    en: 'Scratched repeatedly with something thin and hard, likely a pin or a knife tip. Made before January 30. The face cannot be recovered.',
  };
  const form: Tx = {
    ko: '2022년 3월 입주. 이전 직장은 2009년까지 노스게이트 냉동창고, 그 뒤 12년은 빈칸. 끼워 둔 신문 조각은 아래쪽이 잘려 있다.',
    en: 'Moved in March 2022. Worked at Northgate Cold Storage until 2009, then twelve blank years. The clipping tucked inside is cut off at the bottom.',
  };
  return [
    { id: 'photo_spot', no: 'E-26', required: false, name: { ko: '사진 촬영 위치', en: 'Where the photo was taken' }, place: { ko: '서관 앞마당', en: 'West Tenements, the front yard' }, summary: spot, detail: spot },
    { id: 'scratch_marks', no: 'E-27', required: false, name: { ko: '긁힌 자국 분석', en: 'The scratch marks' }, place: { ko: '마야 첸 — 전화 소견', en: 'Maya Chen, by phone' }, summary: marks, detail: marks },
    { id: 'rental_form', no: 'E-32', required: true, name: { ko: '네이선의 입주 신청서', en: "Nathan's rental application" }, place: { ko: '집주인의 서류철 — 엘리스가 사진으로 보냄', en: "The landlady's files, sent by Ellis" }, summary: form, detail: form },
  ];
}

// ------------------------------------------------------------------ the two papers

/** The application: label, what he wrote. The years between are left empty. */
export const FORM = {
  title: { ko: '웨스트 공동주택 입주 신청서', en: 'West Tenements — Rental Application' },
  rows: [
    [{ ko: '이름', en: 'Name' }, { ko: '네이선 콜', en: 'Nathan Cole' }],
    [{ ko: '태어난 해', en: 'Year of birth' }, { ko: '1985', en: '1985' }],
    [{ ko: '호수', en: 'Unit' }, { ko: '307', en: '307' }],
    [{ ko: '입주일', en: 'Move-in date' }, { ko: '2022년 3월 1일', en: 'March 1, 2022' }],
  ] as [Tx, Tx][],
  jobs: { ko: '직장 (최근 것부터)', en: 'Employment (latest first)' } as Tx,
  now: [
    { ko: '2021.11 ~ 현재', en: 'Nov. 2021 – now' },
    { ko: '그레이브힐 제분소, 야간 경비', en: 'Gravehill Mill, night security' },
  ] as Tx[],
  blank: { ko: '2009 ~ 2021', en: '2009 – 2021' } as Tx,
  before: [
    { ko: '2007 ~ 2009', en: '2007 – 2009' },
    { ko: '노스게이트 냉동창고, 야간 경비', en: 'Northgate Cold Storage, night security' },
  ] as Tx[],
  why: [
    { ko: '그만둔 이유', en: 'Reason for leaving' },
    { ko: '폐업', en: 'Closed down' },
  ] as Tx[],
};

export const CLIPPING = {
  paper: { ko: '그레이브힐 헤럴드', en: 'The Gravehill Herald' } as Tx,
  date: { ko: '2009년 11월', en: 'November 2009' } as Tx,
  head: { ko: '냉동창고에서 작업자 숨진 채 발견', en: 'Worker Found Dead at Cold Storage Plant' } as Tx,
  body: {
    ko: '노스게이트 냉동창고에서 밤사이 작업자 한 명이 숨졌다. 경찰은 사고로 보고 있다. 당시 근무하던 24세 야간 경비원은 처음에 누군가 나가는 것을 봤다고 말했으나, 이틀 뒤 진술을 거둬들였다. 경찰은',
    en: 'A worker died overnight at Northgate Cold Storage. Police believe it was an accident. The night guard on duty, 24, first said he had seen someone leaving. Two days later he withdrew the statement. Police',
  } as Tx,
};

/** Written on the back of the print Peggy took. */
export const PEGGY_BACK: Tx = { ko: '2021년 겨울', en: 'Winter 2021' };

/** Ellis's messages on his phone (Relay): the one of the morning, and these. */
export const TEXTS = {
  morning: { ko: '난 집주인한테 붙잡혔어. 306호랑 관리인 좀 부탁해.', en: 'Stuck with the landlord. Can you take 306 and the super?' },
  found: { ko: '집주인 서류철에서 네이선 거 찾았어. 사진으로 보낼게.', en: "Found Nathan's papers in the landlady's files. Sending pictures." },
  two: { ko: '두 장이야. 두 번째 거 꼭 봐.', en: 'Two pages. Look at the second one.' },
  form: { ko: '입주 신청서', en: 'Rental application' },
  clip: { ko: '신문 조각', en: 'Newspaper clipping' },
  album: { ko: '받은 사진', en: 'Received' },
  open: { ko: '엘리스가 보낸 사진 보기', en: "see Ellis's pictures" },
} satisfies Record<string, Tx>;

// ------------------------------------------------------------------ lines
// Everyone who speaks is recorded (tools/voice_elevenlabs.py, 2027-01-02); thoughts and texts are subtitles only.

export const NAME = {
  aaron: { ko: '에런', en: 'Aaron' },
  ellisText: { ko: '엘리스 (문자)', en: 'Ellis (text)' },
  ellis: { ko: '엘리스', en: 'Ellis' },
  maya: { ko: '마야', en: 'Maya' },
  peggy: { ko: '페기', en: 'Peggy' },
  walt: { ko: '월트', en: 'Walt' },
} satisfies Record<string, Tx>;
const self = (ko: string, en: string): Line => ({ who: 'self', text: { ko, en } });
const aaron = (ko: string, en: string, voice: string): Line => ({ who: 'aaron', name: NAME.aaron, text: { ko, en }, voice });
const by = (name: Tx) => (ko: string, en: string): Line => ({ who: 'npc', name, text: { ko, en } });
/** Someone in the same place, recorded. */
const voiced = (name: Tx) => (ko: string, en: string, voice: string): Line => ({ who: 'npc', name, text: { ko, en }, voice });
const peggy = voiced(NAME.peggy);
/** Maya and Ellis are on the phone. */
const onPhone = (name: Tx) => (ko: string, en: string, voice: string): Line => ({ who: 'phone', name, text: { ko, en }, voice });
const maya = onPhone(NAME.maya);
const ellis = onPhone(NAME.ellis);

/** Scene 1: a quarter to twelve, every door on the floors knocked on. */
export const INTRO = {
  doors: self('열두 집을 두드렸다. 다들 같은 말을 한다. 조용한 사람.', 'Twelve doors. They all say the same thing. Quiet man.'),
  texts: [{ ...by(NAME.ellisText)(TEXTS.found.ko, TEXTS.found.en) }, { ...by(NAME.ellisText)(TEXTS.two.ko, TEXTS.two.en) }] as Line[],
  photo: self('다들 지난주 얘기만 한다. 이 사진은 5년 전이다.', 'Everyone talks about last week. This picture is five years old.'),
};

/** Scene 2: Peggy and the photo. */
export const PEGGY = {
  hello: [peggy('또 왔네, 허니. 해가 떠도 복도는 똑같이 춥지?', "You again, honey. Sun's up and this hall's no warmer, is it?", PEGGY_14)],
  offer: [aaron('사진 한 장만 봐 주시겠습니까.', 'Would you look at a picture for me?', AARON_79)],
  glasses: [peggy('안경. …잠깐만.', 'Glasses. …Hold on.', PEGGY_15)],
  yard: [
    peggy('우리 마당이네. 저 배수관, 저때도 새고 있었어.', "That's our yard. That drainpipe was leaking even then.", PEGGY_16),
    peggy('가운데 저 외투, 네이선이네. 이사 와서도 내내 저거였지.', "That coat in the middle, that's Nathan. He was still wearing it when he moved in.", PEGGY_17),
    aaron('얼굴도 봐 주시겠습니까.', 'Would you look at the face?', AARON_80),
  ],
  face: [
    peggy('…얼굴을 누가 이래 놨어.', '…Who did that to him?', PEGGY_18),
    aaron('저희도 모릅니다.', "We don't know either.", AARON_81),
    peggy('그 사람이 이걸 꺼내 놓고 살았다고?', 'And he kept it out? Like that?', PEGGY_19),
  ],
  more: [
    aaron('옆의 두 분은 아십니까?', 'Do you know the other two?', AARON_82),
    peggy('우리 건물 사람은 아니야. 그건 확실해.', "Not from this building. That much I'm sure of.", PEGGY_20),
    peggy('이만 가져가. 오래 보고 싶은 사진이 아니네.', "Take it back. That's not a picture I want to look at long.", PEGGY_21),
  ],
  stop: [
    aaron('여기까지 하죠.', "That's all right.", AARON_83),
    peggy('…미안해, 허니. 모르는 걸 안다고는 못 해.', "…I'm sorry, honey. I can't say I know what I don't.", PEGGY_22),
  ],
  winter: [
    aaron('네이선 씨는 그때 307호에 살았습니까?', 'Was Nathan living in 307 back then?', AARON_84),
    peggy('아니. 저 겨울엔 307호가 비어 있었어. 이사 온 건 봄이야.', 'No. 307 was empty that winter. He moved in come spring.', PEGGY_23),
    aaron('그럼 저 마당엔 왜 있었을까요.', 'Then what was he doing in that yard?', AARON_85),
    peggy('그건 나도 이제야 궁금하네.', "Now that you ask, I'd like to know myself.", PEGGY_24),
  ],
  // for one who never found the print: she has a picture of her own
  known: [aaron('네이선 씨를 예전부터 아셨습니까?', 'Had you known Nathan long?', AARON_86)],
  hers: [
    peggy('그 사람 나온 사진이 하나 있어. 첫눈이라 찍은 거야. 사람을 찍은 게 아니라.', "I've got one picture with him in it. I took it for the first snow, not for him.", PEGGY_25),
    peggy('여기 가운데. 웃고 있네. 저 사람 웃는 건 이거 하나야.', "There, in the middle. Smiling. It's the only one I have of him smiling.", PEGGY_26),
  ],
  back: [peggy('뒤에 적어 놨지. 2021년 겨울.', 'I wrote it on the back. Winter 2021.', PEGGY_27)],
};
export const PEGGY_CHOICE = [
  { id: 'more', text: { ko: '옆의 두 분은 아십니까?', en: 'Do you know the other two?' } },
  { id: 'stop', text: { ko: '여기까지 하죠.', en: "That's all right." } },
];

/** Scene 3: the yard. */
export const YARD = {
  order: self('배수관, 차양, 그 옆의 창문. 순서대로다.', 'Drainpipe, canopy, the window beside it. All in order.'),
  here: self('여기다.', 'Here.'),
  someone: self('셋이 저기 섰다. 그럼 여기에도 누가 서 있었다.', 'Three of them stood there. So somebody stood here.'),
  // not "from the window", as the draft had it: 306 looks on the street, and her picture is taken standing in the yard
  hers: self('페기는 여기서 찍었다. 네이선은 저기 서 있었고.', 'Peggy took hers from here. Nathan was standing right there.'),
};

/** Scene 4: the papers, and what follows from them and from Peggy. */
export const PAPERS = {
  form: self('2009년에서 2021년. 열두 해가 비어 있다.', '2009 to 2021. Twelve years, blank.'),
  clip: [
    self('1985년생. 그해 스물넷. 야간 경비원.', 'Born in 1985. Twenty-four that year. A night guard.'),
    self('봤다고 했다가, 이틀 뒤에 거둬들였다.', 'He said he saw someone. Two days later, he took it back.'),
  ],
  both: self('입주는 2022년 봄. 사진은 그 전 겨울이다. 살기도 전에 여기 와 있었어.', 'He moved in spring of 2022. The photo is the winter before. He was here before he lived here.'),
};

/** Scene 5: noon, Maya. */
export const MAYA = {
  open: [
    maya('약속한 정오야. 휴대폰 끝났어.', "Noon, like I said. The phone's done.", MAYA_11),
    aaron('말해 줘.', 'Go ahead.', AARON_87),
    maya('4시 10분 통화는 진짜야. 0초. 조작된 흔적은 없어.', 'The four-ten call is real. Zero seconds. Nobody faked it.', MAYA_12),
    maya('발신자 없는 문자는 통신사에 요청해 뒀어. 오늘 안엔 안 와.', "The texts with no caller ID, I've asked the carrier. Not today.", MAYA_13),
    aaron('테이프는?', 'And the tape?', AARON_88),
    maya('하루 달라고 했잖아. 아직 반나절이야.', "I said a day. It's been half of one.", MAYA_14),
  ],
  ask: aaron('사진첩에 네이선 얼굴만 긁힌 사진이 있어.', "There's a photo in his album. His own face, scratched out.", AARON_89),
  askBlind: aaron('사진첩에 이상한 건 없었어?', 'Anything odd in his photos?', AARON_90),
  marks: [
    maya('봤어. 인화한 걸 폰으로 다시 찍은 거야. 1월 30일 새벽 2시 40분. 그땐 벌써 긁혀 있었고.', 'Saw it. A phone shot of a print. January 30th, two-forty in the morning. Already scratched by then.', MAYA_15),
    aaron('얼굴을 살릴 수 있어?', 'Can you bring the face back?', AARON_91),
    maya('아니. 종이에서 떨어져 나간 건 없는 거야.', "No. What's gone from the paper is gone.", MAYA_16),
    maya('자국은 가늘고 깊어. 핀이나 칼끝. 사진만 본 거라 추정이야.', "The lines are thin and deep. A pin, or the tip of a knife. That's a guess, from a picture of a picture.", MAYA_17),
  ],
};
export const MAYA_CHOICE = (seen: boolean) => [
  { id: 'marks', text: seen ? { ko: '사진첩의 긁힌 사진은?', en: 'What about the scratched photo in his album?' } : MAYA.askBlind.text },
  { id: 'end', text: { ko: '알았어. 끊을게.', en: 'Got it. Talk later.' } },
];

/** Scene 6: Ellis. */
export const ELLIS: Line[] = [
  ellis('봤어? 두 번째 거.', 'Did you see it? The second one.', ELLIS_33),
  aaron('봤어. 아래는 누가 자른 거야?', 'I saw it. Who cut the bottom off?', AARON_92),
  ellis('집주인 말로는, 받을 때부터 그랬대. 네이선이 직접 끼워서 냈고.', 'The landlady says it came that way. Nathan put it in there himself.', ELLIS_34),
  aaron('자기 손으로?', 'Himself?', AARON_93),
  ellis('나중에 알게 되느니 먼저 말하겠다고 했대. 다 말한 건 아니지만.', "Said he'd rather she heard it from him. He just didn't tell her all of it.", ELLIS_35),
  aaron('원래 기록이 남아 있을까.', 'Would the file still exist?', AARON_94),
  ellis('17년 전 사고야. 있으면 보관실이겠지. 들어가면 찾아볼게.', "A seventeen-year-old accident. If it's anywhere, it's in the records room. I'll look when we're back.", ELLIS_36),
  ellis('근데 에런, 이건 우리 사건이 아니야. 알지?', "But Aaron, this one isn't our case. You know that, right?", ELLIS_37),
  aaron('알아. 그래도 네이선 사건이잖아.', "I know. It's still Nathan's.", AARON_95),
];
export const AFTER: Line[] = [
  self('다들 조용한 사람이라고 했다. 조용해진 거였다.', "Everyone called him a quiet man. He'd gone quiet."),
  self('307호. 체인부터 다시 본다.', '307. I start over with the chain.'),
];

/** Spoken to again. */
export const AGAIN = {
  more: peggy('사진은 이제 됐어, 허니.', 'No more pictures, honey.', PEGGY_28),
  stop: peggy('그 배수관, 아직도 새. 가서 봐.', 'That drainpipe still leaks. Go and see.', PEGGY_29),
};
