import type { Line } from '../../../game/dialogue';
import type { Tx } from '../../../game/text';
import type { EvidenceDef } from '../../../game/types';
import ELLIS_38 from '../../../assets/voice/ellis_38.mp3';
import ELLIS_39 from '../../../assets/voice/ellis_39.mp3';
import AARON_96 from '../../../assets/voice/aaron_96.mp3';
import ELLIS_40 from '../../../assets/voice/ellis_40.mp3';
import ELLIS_41 from '../../../assets/voice/ellis_41.mp3';
import AARON_97 from '../../../assets/voice/aaron_97.mp3';
import ELLIS_42 from '../../../assets/voice/ellis_42.mp3';
import AARON_98 from '../../../assets/voice/aaron_98.mp3';
import ELLIS_43 from '../../../assets/voice/ellis_43.mp3';
import AARON_99 from '../../../assets/voice/aaron_99.mp3';
import AARON_100 from '../../../assets/voice/aaron_100.mp3';
import AARON_101 from '../../../assets/voice/aaron_101.mp3';
import AARON_102 from '../../../assets/voice/aaron_102.mp3';
import AARON_103 from '../../../assets/voice/aaron_103.mp3';
import AARON_104 from '../../../assets/voice/aaron_104.mp3';
import AARON_105 from '../../../assets/voice/aaron_105.mp3';
import AARON_106 from '../../../assets/voice/aaron_106.mp3';
import ELLIS_44 from '../../../assets/voice/ellis_44.mp3';
import AARON_107 from '../../../assets/voice/aaron_107.mp3';
import ELLIS_45 from '../../../assets/voice/ellis_45.mp3';
import ELLIS_46 from '../../../assets/voice/ellis_46.mp3';
import PEGGY_30 from '../../../assets/voice/peggy_30.mp3';
import PEGGY_31 from '../../../assets/voice/peggy_31.mp3';
import PEGGY_32 from '../../../assets/voice/peggy_32.mp3';
import PEGGY_33 from '../../../assets/voice/peggy_33.mp3';
import PEGGY_34 from '../../../assets/voice/peggy_34.mp3';
import PEGGY_35 from '../../../assets/voice/peggy_35.mp3';

/**
 * CHAPTER 02 · ACT 06 "SOMEONE WAS THERE" (the script 룡 settled on 2026-12-29, docs/ACT06_대본초안.md). The chain cannot be
 * hooked from outside by ordinary means. Left open on purpose, never said here: which of the three ways it was, who put
 * the flat's own breaker down, that Walt had put the floor's down.
 */

export const ACT06_STEPS = ['start', 'breaker', 'work', 'note', 'leave', 'done'] as const;
export type Act06Step = (typeof ACT06_STEPS)[number];

export const CLOCK = { start: '12:20', chain: '12:31', sound: '12:36', card: '12:25', end: '12:44' } as const;

/** `card` is read again in ACT 12 (his mother's letter); no answer there counts as 'keep'. */
export const CHOICE_KEY = { card: 'ch02.a06.card', room: 'ch02.a06.room' } as const;

export const OBJ = {
  breaker: { ko: '집 안 차단기 올리기', en: "Put the flat's breaker up" },
  inside: { ko: '체인을 안에서 걸어 보기', en: 'Hook the chain from inside' },
  outside: { ko: '체인을 밖에서 걸어 보기', en: 'Try to hook the chain from outside' },
  sound: { ko: '문 소리 비교하기', en: 'Compare the sound of the doors' },
  note: { ko: '수첩에 정리하기', en: 'Write it down' },
  leave: { ko: '엘리스와 경찰서로 돌아가기', en: 'Go back to the station with Ellis' },
} satisfies Record<string, Tx>;

export const NAMES = {
  peggy: { ko: '페기 오설리번', en: "Peggy O'Sullivan" },
  walt: { ko: '월트 쿠퍼', en: 'Walt Cooper' },
  entrance: { ko: '건물 현관', en: 'Building entrance' },
  front: { ko: '정문', en: 'Main door' },
  breaker: { ko: '분전반', en: 'Breaker panel' },
  main: { ko: '메인 차단기 올리기', en: 'Put the main breaker up' },
  fridge: { ko: '냉장고', en: 'Refrigerator' },
  rail: { ko: '체인 걸어 보기', en: 'Hook the chain' },
} satisfies Record<string, Tx>;
/** What the door's prompt says, by what it is for just then. */
export const DOOR = {
  plain: { ko: '307호 문', en: 'Door 307' },
  pull: { ko: '체인을 건 채 문 밀어 보기', en: 'Push the door against the chain' },
  hand: { ko: '손이 들어갈 만큼 열고 걸어 보기', en: 'Open it a hand wide and try the chain' },
  reach: { ko: '체인이 닿을 만큼 닫고 걸어 보기', en: 'Close it until the chain reaches and try' },
  slam: { ko: '307호 문 세게 닫기', en: 'Slam door 307' },
} satisfies Record<string, Tx>;

const chain: Tx = {
  ko: '같은 체인으로 시험. 손이 들어갈 만큼 열면 체인이 구멍에 닿지 않고, 닿을 만큼 닫으면 손이 들어가지 않는다. 끈으로는 풀 수는 있어도 걸지 못했다. 시험한 방법으로는 밖에서 걸리지 않았다.',
  en: "Tested with the same chain. Open the door enough for a hand and the chain won't reach the hole; close it enough to reach and no hand fits. String could take it off but not put it on. It could not be hooked from outside by any method tried.",
};
export const ACT06_EVIDENCE: EvidenceDef[] = [
  { id: 'chain_test', no: 'E-29', required: true, name: { ko: '체인 재현 결과', en: 'The chain, tried again' }, place: { ko: '307호 현관문', en: 'Unit 307, the front door' }, summary: chain, detail: chain },
];

/** The notebook's line on the door upstairs (CHAPTER 01, 04:53), once the two doors have been heard. */
export const DOOR_NOTE: Tx = { ko: '문 닫히는 소리. 위층인지 307호인지 구별되지 않음', en: 'A door shuts. Upstairs or 307, no way to tell' };

// ------------------------------------------------------------------ lines
// Everyone who speaks is recorded (tools/voice_elevenlabs.py, 2027-01-02); thoughts and texts are subtitles only.

export const NAME = {
  aaron: { ko: '에런', en: 'Aaron' },
  aaronText: { ko: '에런 (문자)', en: 'Aaron (text)' },
  radio: { ko: '엘리스 (무전)', en: 'Ellis (radio)' },
  dennis: { ko: '데니스 (문자)', en: 'Dennis (text)' },
  dennisFull: { ko: '데니스 홀트', en: 'Dennis Holt' },
  peggy: { ko: '페기', en: 'Peggy' },
  walt: { ko: '월트', en: 'Walt' },
} satisfies Record<string, Tx>;
const self = (ko: string, en: string): Line => ({ who: 'self', text: { ko, en } });
const aaron = (ko: string, en: string, voice: string): Line => ({ who: 'aaron', name: NAME.aaron, text: { ko, en }, voice });
/** Someone in the same place, recorded. */
const voiced = (name: Tx) => (ko: string, en: string, voice: string): Line => ({ who: 'npc', name, text: { ko, en }, voice });
const peggy = voiced(NAME.peggy);
const radio = (ko: string, en: string, voice: string): Line => ({ who: 'radio', name: NAME.radio, text: { ko, en }, voice });

/** Scene 1: twenty past twelve, before the door and through it. */
export const INTRO = {
  radio: [
    radio('감식은 끝났어. 이제 만져도 돼.', "CSU's finished. You can touch things now.", ELLIS_38),
    radio('순찰한테 같은 체인 하나 사 오라고 했어. 문고리에 걸린 봉투.', "I had patrol buy the same chain. It's in the bag on the doorknob.", ELLIS_39),
    aaron('고마워. 넌 어디야?', 'Thanks. Where are you?', AARON_96),
    radio('아직 집주인. 이제 커피까지 내왔어. 구해 줘.', "Still the landlady. Now there's coffee. Save me.", ELLIS_40),
  ],
  inside: self('낮에 보니 좁다. 새벽엔 끝이 안 보였는데.', "It's small by daylight. Before dawn I couldn't see the end of it."),
};

/** Scene 2: the flat's own breaker. */
export const POWER = {
  panel: [
    self('3층 차단기는 월트가 올렸다. 그런데 이 집만 아직 깜깜하다.', "Walt put the floor's breaker back up. This flat is still dark."),
    self('이건 따로 내려간 거다. 이 집 안에서.', 'This one went down on its own. From in here.'),
  ],
  tv: self('…보고 있었구나.', "…He'd been watching something."),
};

/** Scene 3: the chain. */
export const CHAIN = {
  hooked: self('끝의 구멍에 넣고, 옆으로 민다. 일 초.', 'Into the hole at the end, then slide it across. One second.'),
  tug: self('손가락 두 개. 더는 안 열린다.', 'Two fingers wide. No further.'),
  hand: self('손은 들어간다. 체인이 안 닿는다.', "My hand fits. The chain won't reach."),
  reach: self('이제 닿겠지. 손이 못 들어간다.', "Now it would reach. My hand won't fit."),
  radio: [
    radio('어때?', 'Well?', ELLIS_41),
    aaron('밖에서는 못 걸어.', "You can't hook it from out here.", AARON_97),
    radio('끈은? 인터넷엔 고무줄로 하는 거 많던데.', "What about string? The internet's full of rubber-band tricks.", ELLIS_42),
    aaron('그건 푸는 방법이야. 거는 건 달라. 들어서 구멍에 넣어 줘야 해.', "That's for taking it off. Putting it on is different. Somebody has to lift it into the hole.", AARON_98),
    radio('그럼 안에서 건 거네.', 'So it was done from inside.', ELLIS_43),
    aaron('응. 누가 걸었는지는 몰라도.', 'Yeah. Whoever did it.', AARON_99),
  ],
  searched: self('네이선이 찾은 것도 푸는 법이었다.', 'What Nathan looked up was how it comes off, too.'),
};

/** Scene 4: one door upstairs, one here, heard from 306. */
export const SOUND = {
  ask: [
    aaron('소리만 들어 주시면 됩니다. 두 번입니다.', 'I just need you to listen. Twice.', AARON_100),
    peggy('귀는 아직 멀쩡해, 허니. 눈이 문제지.', "My ears are fine, honey. It's the eyes that went.", PEGGY_30),
    aaron('엘리스, 닫아.', 'Ellis. Shut it.', AARON_101),
  ],
  first: [peggy('그래, 저거야. 위라고 했잖아.', "There. That's it. I told you, upstairs.", PEGGY_31), aaron('한 번 더 듣겠습니다.', 'One more.', AARON_102)],
  second: [peggy('똑같네. 또 위야.', 'Same thing. Upstairs again.', PEGGY_32), aaron('방금은 307호였습니다.', 'That was 307.', AARON_103)],
  after: [
    peggy('…바로 내 앞이었다고?', '…Right across from me?', PEGGY_33),
    aaron('아직 모릅니다. 둘이 똑같이 들린다는 것만 압니다.', "We don't know that. Only that they sound the same.", AARON_104),
    peggy('그날 문구멍을 안 봤어. 위층인 줄 알고.', "I didn't go to the peephole that night. I thought it was upstairs.", PEGGY_34),
    aaron('안 보시길 잘했습니다.', "I'm glad you didn't.", AARON_105),
  ],
  again: peggy('오늘은 문을 두 번 잠글 거야.', "I'm locking up twice tonight.", PEGGY_35),
};

/** Scene 5 (optional): the cake, and the card in Nathan's locker (only if he read it in ACT 03). */
export const CARD = {
  cake: self('상자는 그대로다. 오늘 저녁이었다.', "The box hasn't moved. It was for tonight."),
  texts: [
    { ko: '형사님, 회사에서 네이선 사물함을 비우래요.', en: "Detective, they want Nathan's locker cleared out." },
    { ko: '어머니께 쓰던 카드가 있네요. 어떻게 할까요?', en: "There's a card he was writing to his mom. What should I do with it?" },
  ] as Tx[],
  choice: [
    { id: 'send', text: { ko: '그대로 보낸다', en: 'Send it as it is' } },
    { id: 'note', text: { ko: '메모와 함께 보낸다', en: 'Send it with a note' } },
    { id: 'keep', text: { ko: '보내지 않는다', en: "Don't send it" } },
  ],
  answer: {
    send: [{ ko: '그대로 보내 주세요. 덧붙이지 말고요.', en: "Send it as it is. Don't add anything." }, { ko: '네. 오늘 부칠게요.', en: "Okay. It'll go out today." }],
    note: [{ ko: '제가 몇 자 적겠습니다. 같이 보내 주세요.', en: "I'll write a few words. Send them together." }, { ko: '네. 기다릴게요.', en: "Okay. I'll wait for it." }],
    keep: [{ ko: '아직은 보내지 마세요. 제가 맡겠습니다.', en: "Don't send it yet. I'll hold on to it." }, { ko: '네. 봉투에 넣어 둘게요.', en: "Okay. I'll put it in an envelope." }],
  } as Record<string, [Tx, Tx]>,
  /** What he writes, with 'note'. */
  memo: { ko: '네이선 씨 사물함에 있던 카드입니다. 끝까지 쓰지는 못했습니다. 에런 밀러 형사', en: "This was in Nathan's locker. He didn't get to finish it. Det. Aaron Miller" } as Tx,
};
export const textFrom = (name: Tx, text: Tx): Line => ({ who: 'npc', name, text });

/** Scene 6: what is left. */
export const NOTE = {
  open: [
    self('창문도, 체인도 안에서 잠겼다.', 'The window and the chain, both locked from inside.'),
    self('네이선은 복도에서 끌려 들어왔다. 체인은 그다음이다.', 'Nathan was dragged in from the hall. The chain came after.'),
  ],
  choice: [
    { id: 'nathan', text: { ko: '네이선이 직접 걸었다', en: 'Nathan hooked it himself' } },
    { id: 'way', text: { ko: '우리가 모르는 방법이 있다', en: "There's a way we haven't found" } },
    { id: 'inside', text: { ko: '체인을 끊을 때, 누가 아직 안에 있었다', en: 'Someone was still inside when we cut it' } },
  ],
  after: {
    nathan: self('그 몸으로 일어나서. …할 수 있었을까.', 'On his feet, in that state. …Could he have?'),
    way: self('내가 못 찾은 걸 수도 있다.', "Maybe I just haven't found it."),
    inside: self('04:29. 우리가 문을 열어 준 거다.', '04:29. Then we opened the door for them.'),
  } as Record<string, Line>,
  radio: [
    aaron('엘리스. 순찰이 처음 들어왔을 때, 집 안을 다 봤대?', 'Ellis. When patrol first came in, did they check the whole flat?', AARON_106),
    radio('방마다 봤대. 혹시 살아 있는 사람이 있나 하고.', 'Every room, they said. In case anyone was still alive.', ELLIS_44),
    aaron('문 뒤는?', 'Behind the doors?', AARON_107),
    radio('…그건 안 물어봤어. 물어볼게.', "…I didn't ask. I will.", ELLIS_45),
    radio('이제 들어가자. 보관실, 네 시면 닫아.', "Let's head back. The records room closes at four.", ELLIS_46),
  ],
  leave: [
    self('나간 사람은 없다고 생각했다. 새벽엔.', "Nobody left. That's what I thought, before dawn."),
    self('누군가 있었다.', 'Someone was here.'),
  ],
};
