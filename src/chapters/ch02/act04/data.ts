import type { Line } from '../../../game/dialogue';
import type { Tx } from '../../../game/text';
import type { EvidenceDef } from '../../../game/types';
import AARON_63 from '../../../assets/voice/aaron_63.mp3';
import AARON_64 from '../../../assets/voice/aaron_64.mp3';
import AARON_65 from '../../../assets/voice/aaron_65.mp3';
import AARON_66 from '../../../assets/voice/aaron_66.mp3';
import AARON_67 from '../../../assets/voice/aaron_67.mp3';
import AARON_68 from '../../../assets/voice/aaron_68.mp3';
import AARON_69 from '../../../assets/voice/aaron_69.mp3';
import AARON_70 from '../../../assets/voice/aaron_70.mp3';
import AARON_71 from '../../../assets/voice/aaron_71.mp3';
import AARON_72 from '../../../assets/voice/aaron_72.mp3';
import AARON_73 from '../../../assets/voice/aaron_73.mp3';
import AARON_74 from '../../../assets/voice/aaron_74.mp3';
import AARON_75 from '../../../assets/voice/aaron_75.mp3';
import AARON_76 from '../../../assets/voice/aaron_76.mp3';
import AARON_77 from '../../../assets/voice/aaron_77.mp3';
import AARON_78 from '../../../assets/voice/aaron_78.mp3';
import PEGGY_01 from '../../../assets/voice/peggy_01.mp3';
import PEGGY_02 from '../../../assets/voice/peggy_02.mp3';
import PEGGY_03 from '../../../assets/voice/peggy_03.mp3';
import PEGGY_04 from '../../../assets/voice/peggy_04.mp3';
import PEGGY_05 from '../../../assets/voice/peggy_05.mp3';
import PEGGY_06 from '../../../assets/voice/peggy_06.mp3';
import PEGGY_07 from '../../../assets/voice/peggy_07.mp3';
import PEGGY_08 from '../../../assets/voice/peggy_08.mp3';
import PEGGY_09 from '../../../assets/voice/peggy_09.mp3';
import PEGGY_10 from '../../../assets/voice/peggy_10.mp3';
import PEGGY_11 from '../../../assets/voice/peggy_11.mp3';
import WALT_01 from '../../../assets/voice/walt_01.mp3';
import WALT_02 from '../../../assets/voice/walt_02.mp3';
import WALT_03 from '../../../assets/voice/walt_03.mp3';
import WALT_04 from '../../../assets/voice/walt_04.mp3';
import WALT_05 from '../../../assets/voice/walt_05.mp3';
import WALT_06 from '../../../assets/voice/walt_06.mp3';
import WALT_07 from '../../../assets/voice/walt_07.mp3';
import WALT_08 from '../../../assets/voice/walt_08.mp3';
import WALT_09 from '../../../assets/voice/walt_09.mp3';
import PEGGY_12 from '../../../assets/voice/peggy_12.mp3';
import PEGGY_13 from '../../../assets/voice/peggy_13.mp3';
import WALT_10 from '../../../assets/voice/walt_10.mp3';

/**
 * CHAPTER 02 · ACT 04 "THE PEOPLE AROUND HIM" (design: 챕터 2 기획서, E-24 and E-25; the lines are the script 룡 approved
 * on 2026-12-27, docs/ACT04_대본초안.md). Walt never says who put the breaker down: he does not answer, and does not lie.
 */

export const ACT04_STEPS = ['start', 'heard', 'workshop', 'cabinet', 'breaker', 'asked', 'done'] as const;
export type Act04Step = (typeof ACT04_STEPS)[number];

/** He gets there at 08:40. */
export const CLOCK = { notebook: '08:55', breaker: '09:15' } as const;

export const OBJ = {
  peggy: { ko: '3층 306호 주민과 이야기하기', en: 'Talk to the neighbour in 306, on the third floor' },
  walt: { ko: '지하 작업실에서 관리인 찾기', en: 'Find the super in the basement workshop' },
  board: { ko: '작업실 벽의 열쇠 보드 확인', en: 'Check the key board on the workshop wall' },
  breaker: { ko: '차단기함에서 3층 차단기 확인', en: 'Check the third-floor breaker in the cabinet' },
  camera: { ko: '지하 복도의 카메라 확인', en: 'Check the camera in the basement corridor' },
  leave: { ko: '계단으로 올라가기', en: 'Go back up the stairs' },
} satisfies Record<string, Tx>;

export const NAMES = {
  door306: { ko: '306호 문', en: 'Door 306' },
  peggy: { ko: '페기 오설리번', en: "Peggy O'Sullivan" },
  notebook: { ko: '페기의 소음 공책', en: "Peggy's noise notebook" },
  stairDoor: { ko: '지하 문', en: 'Basement door' },
  entrance: { ko: '건물 현관', en: 'Building entrance' },
  front: { ko: '정문', en: 'Main door' },
  super: { ko: '관리인', en: 'Super' },
  walt: { ko: '월트 쿠퍼', en: 'Walt Cooper' },
  board: { ko: '열쇠 보드', en: 'Key board' },
  breaker: { ko: '3층 차단기', en: 'Third-floor breaker' },
  camera: { ko: 'CAM 03', en: 'CAM 03' },
} satisfies Record<string, Tx>;

export const ACT04_EVIDENCE: EvidenceDef[] = [
  {
    id: 'noise_log',
    no: 'E-24',
    required: false,
    name: { ko: '페기의 소음 공책', en: "Peggy's noise notebook" },
    place: { ko: '서관 306호 문 앞', en: 'West Tenements, the door of 306' },
    summary: { ko: '306호 주민의 소음 기록. 14일 4시쯤 문 닫히는 소리 한 번.', en: "A neighbour's noise log. On the 14th, around four: one door, shut hard." },
    detail: { ko: '306호 주민의 소음 기록. 14일 4시쯤 문 닫히는 소리 한 번.', en: "A neighbour's noise log. On the 14th, around four: one door, shut hard." },
  },
  {
    id: 'breaker',
    no: 'E-25',
    required: true,
    name: { ko: '차단기함과 열쇠', en: 'The breaker cabinet and its key' },
    place: { ko: '서관 지하 — 전기실, 관리인 작업실', en: 'West Tenements basement, electrical room and workshop' },
    summary: {
      ko: '3층 차단기는 지금 올라가 있다. 열쇠는 잠기지 않는 작업실 벽에 걸려 있어 누구나 쓸 수 있었다.',
      en: 'The third-floor breaker is up now. Its key hangs in an unlocked room. Anyone could have used it.',
    },
    detail: {
      ko: '3층 차단기는 지금 올라가 있다. 열쇠는 잠기지 않는 작업실 벽에 걸려 있어 누구나 쓸 수 있었다.',
      en: 'The third-floor breaker is up now. Its key hangs in an unlocked room. Anyone could have used it.',
    },
  },
];

/** What Peggy wrote (E-24), one line each. */
export const NOTEBOOK: Tx[] = [
  { ko: '2/9  23:20  파이프. 또.', en: '2/9  23:20  Pipes. Again.' },
  { ko: '2/11  15:10  앞집 드릴. 5분. 미리 말해 줬음. 착한 사람.', en: '2/11  15:10  Drill, across the hall. 5 min. Told me first. Nice man.' },
  { ko: '2/12  02:30  위층 발소리.', en: '2/12  02:30  Footsteps upstairs.' },
  { ko: '2/14  4시쯤  문. 한 번. 쾅.', en: '2/14  about 4  Door. Once. Hard.' },
  { ko: '2/14  —  그 뒤로 조용함.', en: '2/14  —  Quiet after that.' },
];

// ------------------------------------------------------------------ lines
// Everyone who speaks is recorded (tools/voice_elevenlabs.py, 2027-01-02); thoughts and texts are subtitles only.

export const NAME = {
  aaron: { ko: '에런', en: 'Aaron' },
  ellis: { ko: '엘리스 (문자)', en: 'Ellis (text)' },
  peggy: { ko: '페기', en: 'Peggy' },
  walt: { ko: '월트', en: 'Walt' },
} satisfies Record<string, Tx>;
const self = (ko: string, en: string): Line => ({ who: 'self', text: { ko, en } });
const aaron = (ko: string, en: string, voice: string): Line => ({ who: 'aaron', name: NAME.aaron, text: { ko, en }, voice });
const by = (name: Tx) => (ko: string, en: string): Line => ({ who: 'npc', name, text: { ko, en } });
/** Someone in the same place, recorded. */
const voiced = (name: Tx) => (ko: string, en: string, voice: string): Line => ({ who: 'npc', name, text: { ko, en }, voice });
const peggy = voiced(NAME.peggy);
const walt = voiced(NAME.walt);

export const ARRIVE: Line[] = [
  by(NAME.ellis)('난 집주인한테 붙잡혔어. 306호랑 관리인 좀 부탁해.', 'Stuck with the landlord. Can you take 306 and the super?'),
  self('몇 시간 만에 다시 왔다. 낮에 보니 그냥 낡은 건물이네.', "Back after a few hours. By daylight it's just an old building."),
];

/** Scene 2: Peggy on her chain. */
export const PEGGY: Line[] = [
  peggy('라디에이터 고치러 왔으면 석 달 늦었어.', "If you're here for the radiator, you're three months late.", PEGGY_01),
  aaron('경찰입니다. 에런 밀러 형사예요.', "Police, ma'am. Detective Aaron Miller.", AARON_63),
  peggy('새벽에도 한 명 왔었는데. 추운데 거기 서 있지 마, 허니. 복도 난방은 그 관리인이 아낀다고 꺼 놨어.', "One of you came by before dawn. Don't stand there freezing, honey. That super turns the hall heat off to save a dime.", PEGGY_02),
  aaron('4시쯤 문 닫히는 소리를 들으셨다고요.', 'You heard a door shut around four.', AARON_64),
  peggy('한 번. 쾅 하고. 위에서 난 줄 알았지. 이 건물은 벽이 종이라, 소리가 어디서 오는지 나도 몰라.', "Once. Hard. I took it for upstairs. The walls here are paper. Half the time I couldn't tell you where a noise comes from.", PEGGY_03),
  aaron('그 뒤로는요?', 'And after that?', AARON_65),
  peggy('조용했어. 그게 이상했지. 여긴 조용한 적이 없거든.', "Quiet. That was the odd part. It's never quiet here.", PEGGY_04),
  aaron('네이선 콜 씨는 어떤 분이었습니까?', 'What was Nathan Cole like?', AARON_66),
  peggy('조용한 청년이었어. 라디에이터도 그 사람이 고쳐 줬지. 관리인은 안 고쳐도.', 'A quiet young man. He fixed my radiator once. More than that super ever did.', PEGGY_05),
  peggy('어제 저녁에 봤어. 흰 상자를 두 손으로 들고 올라오더라고.', 'I saw him last evening. Coming up with a white box in both hands.', PEGGY_06),
  peggy('떨어뜨릴까 봐 한 계단씩. 그 사람이 웃는 건 처음 봤지.', "One step at a time, so he wouldn't drop it. First time I ever saw that man smile.", PEGGY_07),
  aaron('찾아오는 사람은 없었고요?', 'Did anyone come to see him?', AARON_67),
  peggy('…남의 집 얘기는 안 해, 허니.', "…I don't talk about other people's doors, honey.", PEGGY_08),
  aaron('그 사람이 왜 죽었는지 알아야 합니다.', 'I need to know why he died.', AARON_68),
  peggy('…한 명 있었어. 지난주쯤. 화요일이었나, 수요일이었나. 눈이 왔었는데.', '…There was one. Last week or so. Tuesday, maybe Wednesday. It was snowing.', PEGGY_09),
  aaron('얼굴은 보셨습니까?', 'Did you see a face?', AARON_69),
  peggy('등만. 그것도 잠깐. 키가 컸는지도 모르겠어. 문구멍으로 보면 다 커 보이잖아.', "A back. Just for a second. I couldn't even say tall. Everybody's tall through a peephole.", PEGGY_10),
];
/** Scene 3: she holds the notebook out. */
export const PEGGY_BOOK: Line[] = [peggy('이거나 봐. 관리인한테 따지려고 적어 둔 거야. 다 보면 돌려주고.', 'Here. I keep it to argue with that super. I want it back.', PEGGY_11)];

/** Scene 4: the workshop. */
export const WALT: Line[] = [
  walt('아까 그 형사한테 다 말했는데.', 'I already told the other one.', WALT_01),
  aaron('에런 밀러입니다. 저한테도 말씀해 주시죠.', 'Aaron Miller. Tell me too.', AARON_70),
  walt('월세 안 밀렸고, 시끄럽지도 않았고. 끝.', "Paid on time. Didn't make noise. That's it.", WALT_02),
  aaron('모든 호실 열쇠를 갖고 계시다면서요.', 'I hear you have keys to every unit.', AARON_71),
  walt('관리인이니까. 체인은 열쇠로 못 열어요.', "I'm the super. A key won't open a chain.", WALT_03),
  aaron('이 방은 늘 열어 두십니까?', 'Is this room always open?', AARON_72),
  walt('잠글 게 없어서. 자물쇠 달아 달라고 집주인한테 말은 했어요.', 'Nothing to steal. I asked the landlord for a lock.', WALT_04),
  aaron('차단기함을 보여 주십시오.', 'Show me the breaker cabinet.', AARON_73),
];

/** Scene 5: before the open cabinet. */
export const BREAKER: Line[] = [
  aaron('새벽에는 3층 전체가 깜깜했습니다.', 'The whole third floor was dark this morning.', AARON_74),
  walt('지금은 들어와요. 아까 내가 올렸으니까.', "It's on now. I put it back up.", WALT_05),
  aaron('그럼 내려가 있었던 거군요.', 'So it was down.', AARON_75),
  walt('오래된 건물이에요. 툭하면 떨어져요.', "It's an old building. They trip.", WALT_06),
  aaron('떨어진 겁니까, 누가 내린 겁니까?', 'Did it trip, or did somebody pull it?', AARON_76),
  walt('…배선 갈아 달라고 집주인한테 3년째 말했어요. 집주인한테 물어봐요.', "…Three years I've been asking the landlord to rewire. Ask the landlord.", WALT_07),
  aaron('집주인이 아니라 쿠퍼 씨한테 묻는 겁니다.', "I'm asking you, Mr. Cooper.", AARON_77),
  walt('열쇠는 벽에 있고, 문은 열려 있어요. 누구든 내려올 수 있어요. 그게 답이에요.', "The key's on the wall. The door's open. Anybody can come down here. That's your answer.", WALT_08),
];

/** Scene 6: CAM 03. */
export const CAMERA: Line[] = [
  aaron('저 카메라, 녹화됩니까?', 'That camera. Does it record?', AARON_78),
  walt('녹화기는 내 방에 있어요. 집주인 거라, 집주인 허락부터 받아요.', "The recorder's in my room. It's the landlord's. Get their say-so first.", WALT_09),
  self('되냐고 물었는데, 어디 있는지만 말했다.', 'I asked if it works. He told me where it is.'),
];

export const THOUGHT = {
  notebook: self('할머니는 시계를 보고 적었다. 우리 신고 기록보다 꼼꼼해.', "She wrote by the clock. It's better than our own call log."),
  board: self("고리마다 이름표가 있다. '전기실'. 누구나 읽을 수 있게.", "Every hook has a tag. 'ELECTRICAL.' Easy for anyone to read."),
};

/** Spoken to again. */
export const AGAIN = {
  peggyBook: peggy('공책 볼 거야, 말 거야? 문 열어 두면 추워.', "You want the notebook or not? I'm letting the cold in.", PEGGY_12),
  peggy: peggy('그 관리인한테 라디에이터 얘기 좀 해 줘.', 'Tell that super about my radiator.', PEGGY_13),
  walt: walt('더 물을 거면 집주인한테 해요.', 'Anything else, ask the landlord.', WALT_10),
};
