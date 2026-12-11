import * as THREE from 'three';
import type { Tx } from '../../game/text';
import type { PhoneContent } from '../../game/phone';

/**
 * CHAPTER 01 — the victim's phone. Everything on it is Nathan Cole's: some of
 * it is about the case, most of it is just his life. The passcode is never
 * shown in the game. It is his birth year, which is only printed on the ID
 * card in the wallet by the body (E-03, "1985년생"). Nothing says it is a
 * passcode; the player has to guess that a birth year fits.
 */

const T = (ko: string, en: string): Tx => ({ ko, en });

/** Where the handset sits on the coffee table (matches scene.ts). */
export const PHONE_FOCUS = new THREE.Vector3(-2.92, 0.5, 5.62);

export const PHONE_CONTENT: PhoneContent = {
  passcode: '1985',
  clock: '04:52',
  threads: [
    {
      id: 'msg-unknown',
      who: T('발신자 정보 없음', 'No caller ID'),
      time: T('어제 23:31', 'Yesterday 23:31'),
      msgs: [
        { from: 'them', text: T('4시 전에 끝내자. 그 얘기 다시는 하고 싶지 않아.', "Let's finish by four. I don't want to talk about that again."), ev: 'ph_msg' },
        { from: 'me', text: T('오지 마요. 지난번처럼은 안 돼요.', "Don't come. It can't be like last time.") },
      ],
    },
    {
      id: 'msg-mom',
      who: T('엄마', 'Mom'),
      time: T('2/11 19:02', 'Feb 11 19:02'),
      msgs: [
        { from: 'them', text: T('토요일에 올 거지? 된장 가져갈래?', 'Coming Saturday? Want some of the soybean paste?') },
        { from: 'me', text: T('응. 토요일 저녁에 갈게요.', 'Yes. Saturday evening.') },
      ],
    },
    {
      id: 'msg-mill',
      who: T('제분소 교대 조', 'Mill shift desk'),
      time: T('2/12 17:40', 'Feb 12 17:40'),
      msgs: [
        { from: 'them', text: T('금요일 야간 바꿔 줄 수 있어요?', 'Can you swap Friday night?') },
        { from: 'me', text: T('가능해요. 대신 다음 주 화요일은 빼 주세요.', 'Yes. But take me off next Tuesday.') },
      ],
    },
  ],
  calls: [
    { time: T('04:10', '04:10'), who: T('그레이브힐 경찰서 강력계', 'Gravehill PD Homicide'), kind: T('발신 · 0초', 'Outgoing · 0 sec'), hot: true },
    { time: T('어제 23:41', 'Yesterday 23:41'), who: T('발신자 정보 없음', 'No caller ID'), kind: T('부재중', 'Missed') },
    { time: T('어제 23:40', 'Yesterday 23:40'), who: T('발신자 정보 없음', 'No caller ID'), kind: T('부재중', 'Missed') },
    { time: T('2/12 08:02', 'Feb 12 08:02'), who: T('제분소 경비실', 'Mill security desk'), kind: T('수신 · 2분', 'Incoming · 2 min') },
  ],
  contacts: [
    { name: T('엄마', 'Mom'), number: '010-····-2194' },
    { name: T('제분소 경비실', 'Mill security desk'), number: '031-···-4410' },
    { name: T('그레이브힐 경찰서 강력계', 'Gravehill PD Homicide'), number: '02-···-0110' },
    { name: T('다나 (옆집)', 'Dana (next door)'), number: '010-····-7032' },
  ],
  photos: [
    {
      id: 'pic-album',
      caption: T('2021 겨울 · 서쪽 공동주택', 'Winter 2021 · West Tenements'),
      detail: T(
        '침실 책장의 사진과 같은 사진이다. 세 사람, 공동주택 앞. 피해자는 왼쪽에 있다.\n가운데 얼굴만 날카로운 것으로 반복해서 긁혀 있다.\n뒷면: "서쪽 공동주택, 2021 겨울".',
        'The same photo as the one on the bedroom shelf. Three people in front of the tenements. The victim is on the left.\nOnly the middle face has been scratched out, again and again, with something sharp.\nOn the back: "West Tenements, winter 2021".',
      ),
      tone: 'linear-gradient(160deg, #3b4a47, #1c2526)',
      ev: 'ph_photo',
    },
    {
      id: 'pic-mom',
      caption: T('엄마 생신 · 부엌', "Mom's birthday · kitchen"),
      detail: T('국 냄비 옆에 서서 웃고 있는 엄마. 사진을 찍은 사람은 피해자다.', 'Mom laughing beside a pot of soup. He took the picture.'),
      tone: 'linear-gradient(160deg, #4a4236, #211e19)',
    },
    {
      id: 'pic-dog',
      caption: T('비 오던 날 · 모카', 'Rainy day · Mocha'),
      detail: T('현관 앞에 젖은 강아지. 목줄이 풀려 있다. 피해자의 집 현관이다.', 'A wet dog at the front door, collar undone. His own front door.'),
      tone: 'linear-gradient(160deg, #2c3a3a, #141b1b)',
    },
  ],
  notes: [
    {
      id: 'note-scar',
      title: T('눈썹', 'Eyebrow'),
      body: T('열두 살 때 자전거에서 떨어져서 생긴 흉터다. 그 뒤로 사람들은 이걸 보고 싸운 줄 안다. 아니다. 자전거였다.', 'A scar from falling off a bike at twelve. Since then people assume it was a fight. It was the bike.'),
    },
    {
      id: 'note-shop',
      title: T('장보기', 'Shopping'),
      body: T('우유 · 커피 필터 · 세탁소 찾아가기 · 엄마한테 전화.', 'Milk · coffee filters · pick up the laundry · call Mom.'),
    },
  ],
  recordings: [
    {
      id: 'rec-flower',
      title: T('메모 1 · 꽃 주문', 'Memo 1 · Flowers'),
      length: '0:12',
      transcript: T('엄마 생신 전에 꽃 주문하기. 수국으로.', 'Order flowers before Mom\'s birthday. Hydrangeas.'),
    },
    {
      id: 'rec-door',
      title: T('메모 3', 'Memo 3'),
      length: '0:40',
      transcript: T('…그 사람이 웃으면서 들어왔어. 신발도 안 벗고. 문은 내가 잠갔다. 내가 잠갔어.', "…He came in smiling. Didn't even take his shoes off. I locked the door. I locked it."),
      ev: 'ph_voice',
    },
  ],
};
