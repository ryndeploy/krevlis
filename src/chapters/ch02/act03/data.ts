import type { Line } from '../../../game/dialogue';
import type { Tx } from '../../../game/text';
import type { EvidenceDef } from '../../../game/types';
import DENNIS_01 from '../../../assets/voice/dennis_01.mp3';
import DENNIS_02 from '../../../assets/voice/dennis_02.mp3';
import DENNIS_03 from '../../../assets/voice/dennis_03.mp3';
import DENNIS_04 from '../../../assets/voice/dennis_04.mp3';
import DENNIS_05 from '../../../assets/voice/dennis_05.mp3';
import DENNIS_06 from '../../../assets/voice/dennis_06.mp3';
import DENNIS_07 from '../../../assets/voice/dennis_07.mp3';
import DENNIS_08 from '../../../assets/voice/dennis_08.mp3';
import DENNIS_09 from '../../../assets/voice/dennis_09.mp3';
import DENNIS_10 from '../../../assets/voice/dennis_10.mp3';
import DENNIS_11 from '../../../assets/voice/dennis_11.mp3';
import DENNIS_12 from '../../../assets/voice/dennis_12.mp3';
import DENNIS_13 from '../../../assets/voice/dennis_13.mp3';
import DENNIS_14 from '../../../assets/voice/dennis_14.mp3';
import DENNIS_15 from '../../../assets/voice/dennis_15.mp3';
import DENNIS_16 from '../../../assets/voice/dennis_16.mp3';
import DENNIS_17 from '../../../assets/voice/dennis_17.mp3';
import CHLOE_01 from '../../../assets/voice/chloe_01.mp3';
import CHLOE_02 from '../../../assets/voice/chloe_02.mp3';
import CHLOE_03 from '../../../assets/voice/chloe_03.mp3';
import CHLOE_04 from '../../../assets/voice/chloe_04.mp3';
import CHLOE_05 from '../../../assets/voice/chloe_05.mp3';
import CHLOE_06 from '../../../assets/voice/chloe_06.mp3';
import AARON_40 from '../../../assets/voice/aaron_40.mp3';
import AARON_41 from '../../../assets/voice/aaron_41.mp3';
import AARON_42 from '../../../assets/voice/aaron_42.mp3';
import AARON_43 from '../../../assets/voice/aaron_43.mp3';
import AARON_48 from '../../../assets/voice/aaron_48.mp3';
import AARON_49 from '../../../assets/voice/aaron_49.mp3';
import AARON_50 from '../../../assets/voice/aaron_50.mp3';
import AARON_51 from '../../../assets/voice/aaron_51.mp3';
import NOAH_05 from '../../../assets/voice/noah_05.mp3';
import AARON_52 from '../../../assets/voice/aaron_52.mp3';
import NOAH_06 from '../../../assets/voice/noah_06.mp3';
import AARON_53 from '../../../assets/voice/aaron_53.mp3';
import NOAH_07 from '../../../assets/voice/noah_07.mp3';
import AARON_54 from '../../../assets/voice/aaron_54.mp3';
import NOAH_08 from '../../../assets/voice/noah_08.mp3';
import AARON_55 from '../../../assets/voice/aaron_55.mp3';
import AARON_56 from '../../../assets/voice/aaron_56.mp3';
import AARON_57 from '../../../assets/voice/aaron_57.mp3';
import AARON_58 from '../../../assets/voice/aaron_58.mp3';
import AARON_59 from '../../../assets/voice/aaron_59.mp3';
import AARON_60 from '../../../assets/voice/aaron_60.mp3';
import AARON_61 from '../../../assets/voice/aaron_61.mp3';
import AARON_62 from '../../../assets/voice/aaron_62.mp3';

/**
 * CHAPTER 02 · ACT 03 "THE VICTIM'S LIFE" (design: 챕터 2 기획서, 증거·조사 목록 E-21 to E-23; the lines are the script 룡
 * approved on 2026-12-25). What really happened on the 13th is for ACT 10: nobody says it here.
 */

export const ACT03_STEPS = ['start', 'talked', 'roster_done', 'locker_open', 'noah_done', 'asked'] as const;
export type Act03Step = (typeof ACT03_STEPS)[number];

/** The document says only "morning"; ACT 02 ends at 06:50 and the clock runs near real time. */
export const CLOCK = { booth: '07:30', locker: '07:45' } as const;

export const OBJ = {
  guard: { ko: '제분소 경비실의 경비원과 이야기하기', en: "Talk to the guard in the mill's booth" },
  roster: { ko: '제분소 경비실에서 네이선의 근무 기록 확인', en: "Check Nathan's shifts at the mill's guard booth" },
  locker: { ko: '휴게동에서 네이선의 사물함 확인', en: "Check Nathan's locker in the break building" },
  key: { ko: '경비실 열쇠함에서 사물함 열쇠 찾기', en: "Find the locker key in the booth's key cabinet" },
  ask: { ko: '경비실로 돌아가 근무 교대에 대해 묻기', en: 'Go back to the booth and ask about the shift' },
  car: { ko: '공용차로 돌아가기', en: 'Go back to the pool car' },
} satisfies Record<string, Tx>;

export const NAMES = {
  roster: { ko: '근무표', en: 'Shift roster' },
  gatelog: { ko: '출입 일지', en: 'Gate log' },
  car: { ko: '강력계 공용차', en: 'Pool car' },
  guard: { ko: '경비원', en: 'Guard' },
  dennis: { ko: '데니스 홀트', en: 'Dennis Holt' },
  keys: { ko: '열쇠함', en: 'Key cabinet' },
  key: { ko: '사물함 열쇠', en: 'Locker key' },
  locker: { ko: '네이선의 사물함', en: "Nathan's locker" },
  forms: { ko: '근무 변경 신청서', en: 'Shift change requests' },
  card: { ko: '쓰다 만 카드', en: 'An unfinished card' },
  locked: { ko: '잠김', en: 'Locked' },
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
  {
    id: 'mill_forms',
    no: 'E-23',
    required: false,
    name: { ko: '근무 변경 신청서', en: 'Shift change requests' },
    place: { ko: '제분소 — 휴게동, 네이선의 사물함', en: "Sawmill, Nathan's locker in the break building" },
    summary: { ko: '접수되지 않은 근무 변경 신청서 세 장. 이유 칸이 비어 있다.', en: 'Three shift change requests, never filed. The reason is left blank.' },
    detail: { ko: '접수되지 않은 근무 변경 신청서 세 장. 이유 칸이 비어 있다.', en: 'Three shift change requests, never filed. The reason is left blank.' },
  },
];

// ------------------------------------------------------------------ lines (the script 룡 approved, 2026-12-25)
// Dennis is voiced (tools/voice_elevenlabs.py, the voice 룡 picked on 2026-12-25). Aaron and Noah have subtitles only here, but for Aaron's call with Chloe; Noah's lines go as 'npc' so that nothing is heard.

export const NAME = {
  aaron: { ko: '에런', en: 'Aaron' },
  dennis: { ko: '데니스', en: 'Dennis' },
  noah: { ko: '노아', en: 'Noah' },
  chloe: { ko: '클로이', en: 'Chloe' },
} satisfies Record<string, Tx>;
const self = (ko: string, en: string): Line => ({ who: 'self', text: { ko, en } });
const aaron = (ko: string, en: string, voice: string): Line => ({ who: 'aaron', name: NAME.aaron, text: { ko, en }, voice });
const dennis = (ko: string, en: string, voice: string): Line => ({ who: 'npc', name: NAME.dennis, text: { ko, en }, voice });
const noah = (ko: string, en: string, voice: string): Line => ({ who: 'noah', name: NAME.noah, text: { ko, en }, voice });

/** Scene 1, the booth. He sits down with the fifth line. */
export const MEET: Line[] = [
  dennis('방문객은 여덟 시부터인데요. 아, 배지. 그럼 얘기가 다르죠.', "Visitors start at eight. Oh. A badge. That's different.", DENNIS_01),
  aaron('에런 밀러, 강력계입니다. 네이선 콜 씨 일로 왔습니다.', "Aaron Miller, Homicide. I'm here about Nathan Cole.", AARON_48),
  dennis('강력계요. …그 친구, 어디 다친 건 아니죠?', "Homicide. …Tell me he's just hurt.", DENNIS_02),
  aaron('오늘 새벽에 숨진 채 발견됐습니다. 유감입니다.', "He was found dead early this morning. I'm sorry.", AARON_49),
];
export const MEET_SIT: Line[] = [
  dennis('…커피 좀 앉아서 마실게요. 서서 들을 얘기는 아니네요.', "…I'm going to sit down with this coffee. That's not a standing-up kind of thing.", DENNIS_03),
  aaron('같이 일한 지 오래됐습니까?', 'Did you work together long?', AARON_50),
  dennis('3년이요. 퇴근하면 가끔 루비스에서 아침도 먹었어요. 늘 계란만 시켰죠.', "Three years. Sometimes we'd get breakfast at Ruby's after. He only ever ordered the eggs.", DENNIS_04),
  aaron('근무 기록과 사물함을 봐야 합니다.', 'I need to see his shifts and his locker.', AARON_51),
  dennis('근무표는 벽에 있어요. 사물함은 건너편 휴게동이고요. 전 여길 비울 수가 없어서요.', "Roster's on the wall. Lockers are in the break building, across the yard. I can't leave the booth.", DENNIS_05),
];

export const THOUGHT = {
  roster: self('13일 밤, 네이선 콜. 그 시간에 집에 있었는데.', 'Night of the 13th, N. Cole. But he was at home.'),
  gatelog: self('…글씨가 다르다. 두 줄만.', '…Different handwriting. Just two lines.'),
  locker: self('콜. 여기다.', 'Cole. This one.'),
  open: self('근무 변경 신청서. 세 장. 하나도 내지 않았어.', 'Shift change requests. Three of them. He never turned one in.'),
  card: self('…여기서 멈췄다.', '…He stopped here.'),
  forms: self('야간에서 주간으로. 이유 칸은 비어 있다.', 'Nights to days. He left the reason blank.'),
} satisfies Record<string, Line>;

/** Scene 4: the first line comes from behind him. "Three years" is what Dennis told only Aaron; nobody says so. */
export const NOAH_LINES: Line[] = [
  noah('집에 안 갔네.', "You didn't go home.", NOAH_05),
  aaron('노아. 여긴 어떻게 왔어?', 'Noah. How did you get out here?', AARON_52),
  noah('네가 안 자고 돌아다니니까. 얼굴이 말이 아니야.', "You're up and wandering around, so here I am. You look awful.", NOAH_06),
  aaron('일하는 중이야.', "I'm working.", AARON_53),
  noah('알아. 그 사람, 3년을 같이 일했잖아. 친구 얘기는 쉽게 안 해.', "I know. Three years, those two. He won't give up a friend easily.", NOAH_07),
  aaron('그럼 어떻게 물어야 하는데.', 'So how do I ask him?', AARON_54),
  noah('꼭 물어야 해? 저 사람도 밤을 새웠어.', "Do you have to? He's been up all night too.", NOAH_08),
];

/** Scene 5: the shift. The pairs after it only for what he has recorded. */
export const ASK: Line[] = [
  aaron('근무표에는 13일 밤이 네이선 씨로 되어 있더군요.', 'The roster has Nathan down for the night of the 13th.', AARON_55),
  dennis('원래는 레이 차례였어요. 레이 델가도. 애가 열이 나서 네이선이 바꿔 줬죠.', "That was Ray's night. Ray Delgado. His kid had a fever, so Nathan took it.", DENNIS_06),
  aaron('대신 네이선 씨가 부탁한 건요?', 'And what did Nathan want in return?', AARON_56),
  dennis('다음 주 화요일에 쉬게 해 달라고요. 이유는 저도 몰라요. 부탁 같은 거 잘 안 하는 친구라, 그냥 그러려니 했죠.', "Next Tuesday off. Don't know why. He hardly ever asked for anything, so nobody made a thing of it.", DENNIS_07),
  aaron('레이 씨는 지금 어디 있습니까?', "Where's Ray now?", AARON_57),
  dennis('집이요. 오늘은 쉬는 날이에요. 애 옆에 있겠죠.', "Home. He's off today. With the kid, I'd guess.", DENNIS_08),
  aaron('그런데 네이선 씨는 어젯밤 집에 있었습니다. 그럼 여긴 누가 섰습니까?', 'But Nathan was home last night. So who was on here?', AARON_58),
  dennis('저는 있었죠. 제분소가 아직 여기 있잖아요.', "Well, I was. Mill's still here, isn't it?", DENNIS_09),
];
export const ASK_FORMS: Line[] = [
  aaron('사물함에 근무 변경 신청서가 있었습니다. 낮 근무로 옮기려 했더군요.', 'There were shift change requests in his locker. He wanted days.', AARON_59),
  dennis('…낮으로요? 저한텐 한마디도 안 했는데.', '…Days? He never said a word to me.', DENNIS_10),
];
export const ASK_LOG: Line[] = [
  aaron('일지에 글씨가 다른 줄이 있더군요.', 'Some lines in the log are in a different hand.', AARON_60),
  dennis('새벽 네 시에 손이 얼면요, 저도 제 글씨를 못 알아봐요.', "Four in the morning with frozen fingers, I can't read my own.", DENNIS_11),
];

/** Kept in the save for ACT 10: let go, Dennis tells it himself; pressed, he does not. */
export const CHOICE_KEY = 'ch02.a03.dennis';
export const CHOICE = [
  { id: 'press', text: { ko: '대답이 아닙니다.', en: "That's not an answer." } },
  { id: 'leave', text: { ko: '오늘은 여기까지 하죠.', en: "Let's leave it there." } },
] as const;
export type Choice = (typeof CHOICE)[number]['id'];
export const CHOICE_REPLY: Record<Choice, Line[]> = {
  press: [
    aaron('대답이 아닙니다. 네이선 씨 자리에 누가 있었습니까?', "That's not an answer. Who was in Nathan's place?", AARON_61),
    dennis('형사님. 전 오늘 아침에 친구가 죽었다는 얘길 들었어요.', 'Detective. I found out this morning my friend is dead.', DENNIS_12),
    dennis('근무표에 있는 대로예요. 더 드릴 말씀은 없네요.', "It's what the roster says. That's all I've got.", DENNIS_13),
  ],
  leave: [
    aaron('오늘은 여기까지 하죠. 생각나는 게 있으면 전화 주십시오.', "Let's leave it there. If anything comes back to you, call me.", AARON_62),
    dennis('…네. 그 친구, 좋은 사람이었어요. 그건 적어 주세요.', '…Yeah. He was a good guy. Write that part down.', DENNIS_14),
  ],
};
/** Spoken to again. */
export const AGAIN = {
  before: dennis('휴게동은 마당 건너편이에요. 불은 켜져 있을 거예요.', "Break building's across the yard. Lights should be on.", DENNIS_15),
  press: dennis('근무표는 벽에 있어요, 형사님.', "Roster's on the wall, Detective.", DENNIS_16),
  leave: dennis('운전 조심하세요. 다들 졸린 시간이에요.', "Drive safe. Everybody's half asleep this time of day.", DENNIS_17),
};
/** Scene 6: on the way to the car. */
export const AFTER: Record<Choice, Line> = {
  press: self('화를 낸 게 아니다. 겁을 먹었다.', "That wasn't anger. He was scared."),
  leave: self('네이선 자리에 누가 있었는지는, 끝까지 말하지 않았다.', "He never did say who was in Nathan's place."),
};

/** Nathan's card for his mother's birthday (February 14), in his locker: nobody has to find it (2026-12-27, approved by 룡). */
export const CARD: Tx = { ko: '엄마, 생신 축하해요.\n올해는 꼭', en: 'Happy birthday, Mom.\nThis year I will' };

/**
 * Chloe, Aaron's sister, rings him in the car before he drives back (2026-12-27, the script 룡 approved). Everybody has
 * this call, voiced on both ends (her voice picked by 룡 on 2026-12-28). The answer is kept for her texts in later ACTs.
 */
const chloe = (ko: string, en: string, voice: string): Line => ({ who: 'phone', name: NAME.chloe, text: { ko, en }, voice });
export const CHLOE_KEY = 'ch02.a03.chloe';
export const CHLOE: Line[] = [
  chloe('오빠! 또 밤샜지.', 'Aaron! You were up all night again.', CHLOE_01),
  aaron('…어떻게 알았어.', '…How did you know?', AARON_40),
  chloe('목소리가 다 말해 줘. 아빠가 이번 주에 밥 먹으러 오래.', 'Your voice gives you away. Dad says come for dinner this week.', CHLOE_02),
];
export const CHLOE_CHOICE = [
  { id: 'go', text: { ko: '갈게.', en: "I'll come." } },
  { id: 'busy', text: { ko: '이번 주는 힘들 것 같아.', en: "I don't think I can this week." } },
  { id: 'silent', text: { ko: '(대답하지 않는다)', en: '(Say nothing)' } },
] as const;
export type ChloeChoice = (typeof CHLOE_CHOICE)[number]['id'];
export const CHLOE_REPLY: Record<ChloeChoice, Line[]> = {
  go: [aaron('갈게.', "I'll come.", AARON_41), chloe('진짜지? 아빠한테 말한다? 취소 없기!', "For real? I'm telling Dad. No take-backs!", CHLOE_03)],
  busy: [aaron('이번 주는 힘들 것 같아.', "I don't think I can this week.", AARON_42), chloe('알았어. 그럼 내가 도시락 싸서 쳐들어간다.', "Fine. Then I'm packing a lunch and storming your office.", CHLOE_04)],
  silent: [chloe('…오빠? 무슨 일 있어?', '…Aaron? Is something wrong?', CHLOE_05)],
};
export const CHLOE_END: Line[] = [
  aaron('클로이. …집에 가면 문 잘 잠그고.', 'Chloe. …Lock your door when you get home.', AARON_43),
  chloe('갑자기? 알았어. 오빠도 밥 먹어.', 'Where did that come from? Okay. You eat something too.', CHLOE_06),
];
