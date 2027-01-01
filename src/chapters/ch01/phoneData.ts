import type { Tx } from '../../game/text';
import type { HomeLayout, PhoneData } from '../../game/smartphone/types';
// the framed print as he shot it with the phone: the frame's own drawing (drawPhotoPrint), face already scratched
import westTenements from '../../assets/photo/west_tenements_2021_scratched.jpg';
import picMom from '../../assets/phone/victim/mom.jpg';
import picMocha from '../../assets/phone/victim/mocha.jpg';
import picBooth from '../../assets/phone/victim/guardbooth.jpg';
import picLaundry from '../../assets/phone/victim/laundry.jpg';
import picBag from '../../assets/phone/victim/bag.jpg';
import picDawn from '../../assets/phone/victim/dawn.jpg';
import picBus from '../../assets/phone/victim/bus.jpg';
import picHydrangea from '../../assets/phone/victim/hydrangea.jpg';
import picGate from '../../assets/phone/victim/gate.jpg';
import picParts from '../../assets/phone/victim/parts.jpg';
import picPath from '../../assets/phone/victim/path.jpg';
import picTowel from '../../assets/phone/victim/towel.jpg';
import picRamen from '../../assets/phone/victim/ramen.jpg';
import picRiver from '../../assets/phone/victim/river.jpg';
import picHardware from '../../assets/phone/victim/hardware.jpg';
import picChain from '../../assets/phone/victim/chain_night.jpg';
import picTenement from '../../assets/phone/victim/tenement.jpg';
// Nathan's own voice, the only place it is heard (tools/voice_elevenlabs.py MEMOS, 2026-12-16)
import memoFlower from '../../assets/voice/nathan_01.mp3';
import memoShift from '../../assets/voice/nathan_02.mp3';
import memoDoor from '../../assets/voice/nathan_03.mp3';

/**
 * CHAPTER 01 — the victim's phone. Everything on it is Nathan Cole's: some of it is about the case,
 * most of it is just his life (his mother, the night shifts at the mill, a neighbour's dog, ramen).
 * The passcode is never shown in the game. It is his birth year, which is only printed on the ID card in
 * the wallet by the body (E-03, "1985년생"). Nothing says it is a passcode; the player has to guess.
 *
 * Clues on it (each can be registered as evidence from the phone):
 *   E-10 ph_msg     the no-caller-ID message, "4시 전에 끝내자"
 *   E-11 ph_photo   the West Tenements photo, middle face scratched
 *   E-12 ph_voice   voice memo 3, "문은 내가 잠갔다"
 *   E-13 ph_draft   a deleted, unsent message (messages > trash)
 *   E-14 ph_search  what he searched an hour before (WEB, the 'chrome' app id)
 * None of it names or points at anyone; it only says he was afraid of a visitor and locked himself in.
 */

const T = (ko: string, en: string): Tx => ({ ko, en });

export const PHONE_PASSCODE = '1985';

/** Samsung-like: black wallpaper, big clock, grey icons, search bar, four apps in the dock. */
export const VICTIM_LAYOUT: HomeLayout = {
  wallpaper: '#000',
  top: 'clock',
  grid: ['camera', 'store', 'chrome', 'youtube', 'gallery', 'notes', 'calendar', 'recorder', 'contacts'],
  dock: ['phone', 'messages', 'internet', 'settings'],
  search: true,
  theme: 'grey',
};

const TODAY = '2026-02-14';
const YDAY = '2026-02-13';

export const VICTIM_PHONE: PhoneData = {
  owner: T('네이선 콜', 'Nathan Cole'),
  today: TODAY,
  device: {
    model: 'Galaxy A34',
    os: 'Android 15 · One UI 7',
    number: '(427) 555-0122',
    storage: T('128GB 중 41.2GB 사용', '41.2 GB of 128 GB used'),
    carrier: 'Lakeline',
    battery: 23,
    wifi: [
      { name: 'LINKWAVE-307', secure: true, connected: true },
      { name: 'Lakeline-5G-3F', secure: true },
      { name: 'Lakeline-9A21', secure: true },
      { name: 'Gravehill_Mill_Guest', secure: false },
    ],
  },
  contacts: [
    { id: 'mom', name: T('엄마', 'Mom'), number: '(427) 555-0123', fav: true },
    { id: 'mill', name: T('제분소 경비실', 'Mill security desk'), number: '(427) 555-0124', sub: T('그레이브힐 제분소', 'Gravehill Mill') },
    { id: 'jae', name: T('레이 (교대)', 'Ray (shift)'), number: '(427) 555-0125', sub: T('제분소 야간조', 'Mill night shift') },
    { id: 'police', name: T('그레이브힐 경찰서 강력계', 'Gravehill PD Homicide'), number: '(427) 555-0126' },
    { id: 'dana', name: T('다나 (옆집)', 'Dana (next door)'), number: '(427) 555-0127', sub: T('308호', 'Apt. 308') },
    { id: 'landlord', name: T('집주인 코발스키 부인', 'Mrs. Kowalski (landlady)'), number: '(427) 555-0128' },
    { id: 'vet', name: T('리버사이드 동물병원', 'Riverside Animal Clinic'), number: '(427) 555-0129' },
    { id: 'clinic', name: T('그레이브힐 정형외과', 'Gravehill Orthopedics'), number: '(427) 555-0130' },
    { id: 'hw', name: T('밀 스트리트 철물점', 'Mill Street Hardware'), number: '(427) 555-0131' },
  ],
  calls: [
    { who: 'police', dir: 'out', day: TODAY, time: '04:10', dur: 0, log: 'phone' },
    { who: 'private', dir: 'missed', day: YDAY, time: '23:41' },
    { who: 'private', dir: 'missed', day: YDAY, time: '23:40' },
    { who: 'mom', dir: 'out', day: YDAY, time: '19:12', dur: 264 },
    { who: 'jae', dir: 'in', day: YDAY, time: '16:05', dur: 48 },
    { who: '1-800-555-0199', dir: 'rejected', day: YDAY, time: '11:20' },
    { who: 'mill', dir: 'in', day: '2026-02-12', time: '08:02', dur: 131 },
    { who: 'landlord', dir: 'out', day: '2026-02-11', time: '13:44', dur: 95 },
    { who: 'hw', dir: 'out', day: '2026-02-09', time: '10:31', dur: 37 },
    { who: 'mom', dir: 'in', day: '2026-02-08', time: '20:15', dur: 612 },
    { who: 'vet', dir: 'missed', day: '2026-02-06', time: '15:02' },
    { who: 'clinic', dir: 'out', day: '2026-02-04', time: '09:18', dur: 74 },
  ],
  threads: [
    {
      id: 'msg-unknown',
      title: T('발신자 정보 없음', 'No caller ID'),
      members: ['private'],
      msgs: [
        { from: 'private', text: T('이번 주 안에 한 번 보자.', "Let's meet once this week."), day: '2026-02-10', time: '22:05' },
        { from: 'private', text: T('4시 전에 끝내자. 그 얘기 다시는 하고 싶지 않아.', "Let's finish by four. I don't want to talk about that again."), day: YDAY, time: '23:31', ev: 'ph_msg' },
        { from: 'me', text: T('오지 마요. 지난번처럼은 안 돼요.', "Don't come. It can't be like last time."), day: YDAY, time: '23:36' },
        {
          from: 'me',
          text: T('4시에 와요. 체인은 걸어 둘게요. 얼굴 보고 얘기하고 끝내요.', "Come at four. I'll keep the chain on. We talk face to face and end it."),
          day: TODAY,
          time: '00:47',
          deleted: true,
          ev: 'ph_draft',
        },
      ],
    },
    {
      id: 'msg-mom',
      members: ['mom'],
      msgs: [
        { from: 'mom', text: T('밥은 먹고 다니니. 요즘 야간 많지?', 'Are you eating? Lots of night shifts lately?'), day: '2026-02-08', time: '18:40' },
        { from: 'me', text: T('먹어요. 걱정 마요.', "I'm eating. Don't worry."), day: '2026-02-08', time: '19:02' },
        { from: 'mom', text: T('토요일에 올 거지? 스튜 좀 싸 줄까?', 'Coming Saturday? Want some of the stew?'), day: '2026-02-11', time: '19:02' },
        { from: 'me', text: T('응. 토요일 저녁에 갈게요.', 'Yes. Saturday evening.'), day: '2026-02-11', time: '19:20' },
        { from: 'mom', text: T('', ''), attach: 'v-mom', day: '2026-02-11', time: '19:21' },
        { from: 'mom', text: T('작년 생일 사진 찾았다', 'Found last birthday’s photo'), day: '2026-02-11', time: '19:21' },
        { from: 'mom', text: T('목소리가 안 좋던데 무슨 일 있니', 'You sounded off. Is something wrong?'), day: YDAY, time: '19:20' },
        { from: 'me', text: T('아니에요. 피곤해서 그래요. 내일 봬요.', "No. Just tired. See you tomorrow."), day: YDAY, time: '19:31' },
      ],
    },
    {
      id: 'msg-jae',
      members: ['jae'],
      msgs: [
        { from: 'jae', text: T('금요일 야간 좀 바꿔 줄 수 있어요? 애가 열이 나서', 'Can you swap Friday night? My kid has a fever'), day: '2026-02-12', time: '17:40' },
        { from: 'me', text: T('가능해. 대신 다음 주 화요일은 빼 줘.', 'Sure. Take me off next Tuesday though.'), day: '2026-02-12', time: '17:52' },
        { from: 'jae', text: T('살았다, 고마워요. 커피 살게요', 'Thanks man, coffee on me'), day: '2026-02-12', time: '17:53' },
        { from: 'jae', text: T('경비실 3번 카메라 또 나갔어요. 월요일에 업체 온대요', 'Camera 3 at the booth is out again. Tech comes Monday'), day: YDAY, time: '16:10' },
      ],
    },
    {
      id: 'msg-dana',
      members: ['dana'],
      msgs: [
        { from: 'dana', text: T('모카가 또 307호 앞에서 기다려요 ㅋㅋ 간식 주지 마세요!', 'Mocha is waiting at 307 again lol. No treats!'), day: '2026-02-03', time: '08:15' },
        { from: 'me', text: T('한 개만 줬어요.', 'Only one.'), day: '2026-02-03', time: '08:40' },
        { from: 'dana', text: T('', ''), attach: 'v-mocha', day: '2026-02-07', time: '17:02' },
        { from: 'dana', text: T('비 맞고 들어왔어요. 수건 고마웠어요', 'Came in soaked. Thanks for the towel'), day: '2026-02-07', time: '17:03' },
      ],
    },
    {
      id: 'msg-landlord',
      members: ['landlord'],
      msgs: [
        { from: 'landlord', text: T('3층 복도 형광등 이번 주에 갈아요. 공동현관 비번은 그대로예요.', 'Changing the 3F hallway lights this week. Entrance code stays the same.'), day: '2026-02-11', time: '13:30' },
        { from: 'me', text: T('네. 현관에 체인 하나 달아도 될까요? 구멍 두 개 정도요.', 'OK. Can I put a chain on my door? Two small holes.'), day: '2026-02-11', time: '13:40' },
        { from: 'landlord', text: T('그 정도는 괜찮아요. 나갈 때 메워만 줘요', "That's fine. Just fill them when you move out"), day: '2026-02-11', time: '13:46' },
      ],
    },
    {
      id: 'msg-card',
      title: T('레이크쇼어 은행', 'Lakeshore Bank'),
      members: ['72265'],
      promo: true,
      msgs: [
        { from: '72265', text: T('레이크쇼어 은행: 카드(…2208) $16.48 결제 — MILL ST HARDWARE, 02/09/2026 10:58 AM', 'Lakeshore Bank: card ...2208 charged $16.48 at MILL ST HARDWARE, 02/09/2026 10:58 AM'), day: '2026-02-09', time: '10:58' },
        { from: '72265', text: T('레이크쇼어 은행: 카드(…2208) $8.75 결제 — QUIKSTOP RIVERSIDE, 02/13/2026 9:47 PM', 'Lakeshore Bank: card ...2208 charged $8.75 at QUIKSTOP RIVERSIDE, 02/13/2026 9:47 PM'), day: YDAY, time: '21:47' },
      ],
    },
    {
      id: 'msg-courier',
      title: T('USPS', 'USPS'),
      members: ['28777'],
      promo: true,
      msgs: [{ from: '28777', text: T('USPS: 소포가 배달되었습니다. 위치: 건물 현관 우편함 옆. 02/05/2026 2:22 PM', 'USPS: your package was delivered in/at the mailroom by the front entrance. 02/05/2026 2:22 PM'), day: '2026-02-05', time: '14:22' }],
    },
    {
      id: 'msg-promo',
      title: T('프라이스웨이 마켓', 'Priceway Market'),
      members: ['4275550188'],
      promo: true,
      msgs: [{ from: '4275550188', text: T('프라이스웨이: 주말 특가! 시리얼 1+1, 다진 소고기 30% 할인. 수신 거부는 STOP', 'Priceway: Weekend deals! Cereal BOGO, ground beef 30% off. Reply STOP to opt out'), day: '2026-02-12', time: '10:00' }],
    },
  ],
  chats: [],
  mail: [],
  notes: [
    {
      id: 'note-shop',
      title: T('장보기', 'Shopping'),
      body: T('우유\n커피 필터\n세탁소 찾아가기\n모카 간식 (다나 몰래)\n엄마한테 전화', 'Milk\nCoffee filters\nPick up the laundry\nTreats for Mocha (don’t tell Dana)\nCall Mom'),
      day: '2026-02-12',
      time: '09:10',
      pinned: true,
    },
    {
      id: 'note-codes',
      title: T('번호들', 'Numbers'),
      body: T('건물 출입 코드 0214#\n제분소 사물함 3317\n와이파이 LINKWAVE-307 / cole1985!\n우편함 307번', 'Building entry code 0214#\nMill locker 3317\nWi-Fi LINKWAVE-307 / cole1985!\nMailbox 307'),
      day: '2025-11-02',
      time: '21:30',
    },
    {
      id: 'note-shift',
      title: T('2월 근무', 'February shifts'),
      body: T('야간: 2, 3, 6, 7, 10, 11, 13(레이 대신)\n휴무: 14 — 엄마 집\n17 화요일 빼기', 'Nights: 2, 3, 6, 7, 10, 11, 13 (for Ray)\nOff: 14 — Mom’s\nTake off Tue 17'),
      day: '2026-02-12',
      time: '17:55',
    },
    {
      id: 'note-scar',
      title: T('눈썹', 'Eyebrow'),
      body: T(
        '열두 살 때 자전거에서 떨어져서 생긴 흉터다. 그 뒤로 사람들은 이걸 보고 싸운 줄 안다. 아니다. 자전거였다.',
        'A scar from falling off a bike at twelve. Since then people assume it was a fight. It was the bike.',
      ),
      day: '2025-08-19',
      time: '02:14',
    },
    {
      id: 'note-chain',
      title: T('체인', 'Chain'),
      body: T(
        '나사 4개, 드릴 비트 3mm\n문틀 쪽이 약함 — 긴 나사로\n안에서 걸면 밖에서는 손가락만 들어온다',
        '4 screws, 3 mm drill bit\nThe frame side is weak — use long screws\nHooked from inside, only fingers fit through from outside',
      ),
      day: '2026-02-09',
      time: '11:40',
    },
  ],
  internet: {
    pages: [
      { id: 'weather', title: T('그레이브힐 날씨 — 2월 14일 토요일', 'Gravehill weather — Sat, Feb 14'), url: 'weather.naver.example/gravehill', body: T('새벽 -6°, 낮 1°. 오전 중 약한 눈. 체감온도 -11°.', 'Dawn −6°, day 1°. Light snow in the morning. Feels like −11°.') },
      { id: 'bus', title: T('강변 정류장 — 7번 버스 도착 정보', 'Riverside stop — bus 7 arrivals'), url: 'bus.gravehill.example/stop/1142', body: T('첫차 05:20 · 막차 00:10 (주말 동일)', 'First 05:20 · last 00:10 (weekends too)') },
      { id: 'mill', title: T('그레이브힐 제분소 사내 공지', 'Gravehill Mill notices'), url: 'intra.gravehillmill.example/notice', body: T('[공지] 2월 야간 근무 교대표 변경 · 경비실 CCTV 3번 교체 예정 (2/16)', '[Notice] February night roster changed · Booth CCTV 3 replaced (2/16)') },
    ],
    history: [
      { page: 'weather', day: YDAY, time: '22:10' },
      { page: 'bus', day: YDAY, time: '18:02' },
      { page: 'mill', day: '2026-02-12', time: '07:58' },
    ],
    bookmarks: ['mill', 'bus'],
    searches: [
      { q: T('그레이브힐 날씨', 'gravehill weather'), day: YDAY, time: '22:09' },
      { q: T('수국 꽃배달', 'hydrangea delivery'), day: '2026-02-10', time: '12:30' },
    ],
  },
  chrome: {
    pages: [
      {
        id: 'chain-q',
        title: T('현관 도어체인, 밖에서 열 수 있나요? — 생활 Q&A', 'Can a door chain be opened from outside? — Home Q&A'),
        url: 'qna.example/home/88213',
        body: T(
          'Q. 혼자 사는데 체인을 달았습니다. 이거 밖에서 풀 수 있나요?\nA. 틈으로 고무줄이나 끈을 걸어 푸는 방법이 알려져 있습니다. 걸쇠가 미끄러지는 형태라면 특히요. 레버식이나 걸쇠 막힘형을 권합니다.\nA. 결국 문을 열어 주는 건 안쪽 사람입니다.',
          'Q. I live alone and put on a door chain. Can it be undone from outside?\nA. There are known tricks with a rubber band or string through the gap, especially with sliding latches. Get a lever type or a blocked latch.\nA. In the end, it is the person inside who opens the door.',
        ),
        ev: 'ph_search',
      },
      { id: 'ramen', title: T('인스턴트 라면 업그레이드 10가지', '10 ways to upgrade instant ramen'), url: 'blog.example/ramen-hacks', body: T('1. 달걀 하나와 슬라이스 치즈 …', '1. An egg and a slice of American cheese …') },
      { id: 'hydrangea', title: T('수국 꽃말과 관리법', 'Hydrangeas: meaning and care'), url: 'flower.example/hydrangea', body: T('수국의 꽃말은 "진심". 물을 좋아하는 꽃입니다.', 'Hydrangeas mean “sincerity”. They love water.') },
      { id: 'parttime', title: T('야간 경비 수면 패턴 관리하는 법', 'Sleep for night-shift guards'), url: 'health.example/night-shift', body: T('퇴근 후 바로 암막 커튼, 카페인은 새벽 2시 전까지.', 'Blackout curtains right after the shift; no caffeine after 2 AM.') },
    ],
    history: [
      { page: 'chain-q', day: TODAY, time: '03:02' },
      { page: 'chain-q', day: YDAY, time: '23:52' },
      { page: 'ramen', day: YDAY, time: '21:40' },
      { page: 'parttime', day: '2026-02-11', time: '09:12' },
      { page: 'hydrangea', day: '2026-02-10', time: '12:31' },
    ],
    bookmarks: ['parttime', 'hydrangea'],
    searches: [
      { q: T('도어체인 밖에서 여는 법', 'open door chain from outside'), day: YDAY, time: '23:51', ev: 'ph_search' },
      { q: T('인스턴트 라면 맛있게', 'instant ramen hacks'), day: YDAY, time: '21:39' },
      { q: T('현관 체인 설치 나사', 'door chain screws'), day: '2026-02-09', time: '09:55' },
      { q: T('야간근무 잠 안올때', "can't sleep after night shift"), day: '2026-02-11', time: '09:10' },
    ],
  },
  photos: [
    { id: 'v-booth', src: picBooth, album: T('카메라', 'Camera'), day: '2026-02-11', time: '03:29', caption: T('경비실 · 새벽 3시 반', 'Security booth · half past three'), detail: T('제분소 경비실에서 찍은 것이다. 모니터 네 대 가운데 3번만 꺼져 있다.\n책상에는 순찰 일지와 식은 커피.', 'Taken in the mill security booth. Four monitors, and only number 3 is dark.\nOn the desk, the patrol log and a coffee gone cold.') },
    { id: 'v-laundry', src: picLaundry, album: T('카메라', 'Camera'), day: YDAY, time: '14:10', caption: T('세탁소 다녀옴', 'Back from the cleaners'), detail: T('작업복 두 벌과 바지. 장보기 메모에 있던 "세탁소 찾아가기"다.', 'Two work shirts and a pair of trousers. "Pick up the laundry", from his shopping note.') },
    { id: 'v-bag', src: picBag, album: T('카메라', 'Camera'), day: YDAY, time: '21:56', caption: T('편의점 봉투', 'Convenience store bag'), detail: T('라면 한 봉지, 맥주 한 캔. 결제 문자는 21시 47분이다.', 'One pack of ramen, one can of beer. The card was charged at 21:47.') },
    { id: 'v-dawn', src: picDawn, album: T('카메라', 'Camera'), day: '2026-02-11', time: '06:48', caption: T('퇴근 전 · 마당', 'Before clocking out · the yard'), detail: T('제분소 마당. 아직 해가 뜨기 전이다.', 'The mill yard. The sun is not up yet.') },
    { id: 'v-bus', src: picBus, album: T('카메라', 'Camera'), day: '2026-02-11', time: '08:14', caption: T('퇴근 · 강변 정류장', 'Heading home · Riverside stop'), detail: T('야간 근무를 마치고 버스를 기다리며 찍었다.', 'Taken while waiting for the bus after the night shift.') },
    { id: 'v-hydrangea', src: picHydrangea, album: T('카메라', 'Camera'), day: '2026-02-10', time: '12:08', caption: T('꽃집 · 수국', 'Flower shop · hydrangeas'), detail: T('엄마 생신 선물로 고르던 꽃이다. 12분 뒤에 꽃 주문 메모를 녹음했다.', 'Flowers he was choosing for his mother\'s birthday. He recorded the memo about ordering them twelve minutes later.') },
    { id: 'v-gate', src: picGate, album: T('카메라', 'Camera'), day: '2026-02-10', time: '21:48', caption: T('출근 · 제분소 정문', 'Going in · the mill gate'), detail: T('눈 오는 정문. 야간 근무는 22시부터다.', 'The gate in the snow. The night shift starts at 22:00.') },
    { id: 'v-parts', src: picParts, album: T('카메라', 'Camera'), day: '2026-02-09', time: '11:32', caption: T('식탁 위 · 체인과 나사', 'Kitchen table · chain and screws'), detail: T('철물점에서 사 온 것들. 나사가 네 개다.', 'What he bought at the hardware store. Four screws.') },
    { id: 'v-path', src: picPath, album: T('카메라', 'Camera'), day: '2026-02-08', time: '17:24', caption: T('강변길', 'The river path'), detail: T('눈 쌓인 산책로. 발자국은 한 줄이다.', 'The path under snow. A single line of footprints.') },
    { id: 'v-towel', src: picTowel, album: T('모카', 'Mocha'), day: '2026-02-07', time: '16:55', caption: T('모카 · 수건', 'Mocha · towel'), detail: T('비 맞은 모카를 수건으로 감싸 준 뒤에 찍었다.', 'Mocha, wet from the rain, wrapped in his towel.') },
    { id: 'v-ramen', src: picRamen, album: T('카메라', 'Camera'), day: YDAY, time: '22:07', caption: T('라면 · 맥주 한 캔', 'Ramen · one can of beer'), detail: T('부엌 식탁 위. 그릇도 캔도 하나다.', 'On the kitchen table. One bowl, one can.') },
    { id: 'v-river', src: picRiver, album: T('카메라', 'Camera'), day: '2026-02-08', time: '17:31', caption: T('강변 · 해 질 녘', 'Riverside · dusk'), detail: T('강변 산책로에서. 하늘이 붉다.', 'From the river path. A red sky.') },
    { id: 'v-hardware', src: picHardware, album: T('카메라', 'Camera'), day: '2026-02-09', time: '10:49', caption: T('밀 스트리트 철물점 · 체인 진열대', 'Mill Street Hardware · chain rack'), detail: T('도어체인 여러 종류. 어느 걸 살지 비교하려고 찍은 듯하다.', 'Several kinds of door chain. Probably taken to compare.') },
    { id: 'v-mom', src: picMom, album: T('엄마', 'Mom'), day: '2025-02-14', time: '15:20', caption: T('엄마 생신 · 부엌', "Mom's birthday · kitchen"), detail: T('국 냄비 옆에 서서 웃고 있는 엄마. 피해자가 찍었다.', 'Mom laughing beside a pot of soup. He took it.') },
    { id: 'v-mocha', src: picMocha, album: T('모카', 'Mocha'), day: '2026-02-07', time: '16:48', caption: T('비 오던 날 · 모카', 'Rainy day · Mocha'), detail: T('옆집 다나의 강아지. 피해자의 현관 앞에서 젖은 채로.', "Dana's dog, soaked, at his front door.") },
    {
      id: 'v-west',
      src: westTenements,
      album: T('스캔', 'Scans'),
      day: '2026-01-30',
      time: '02:40',
      caption: T('2021 겨울 · 웨스트 공동주택', 'Winter 2021 · West Tenements'),
      detail: T(
        '침실 책장의 사진을 찍어 둔 것이다. 세 사람, 공동주택 앞. 피해자는 가운데.\n그 얼굴은 이미 긁힌 채로 찍혀 있다. 원본은 그 전에 긁혔다.\n뒷면 메모: "웨스트 공동주택, 2021년 겨울".',
        'A photo of the print on the bedroom shelf. Three people in front of the tenements. He is in the middle.\nHis face is already scratched in this shot: the print was scratched before.\nNote on the back: "West Tenements, winter 2021".',
      ),
      ev: 'ph_photo',
    },
    { id: 'v-tenement', src: picTenement, album: T('스캔', 'Scans'), day: '2026-01-30', time: '02:41', caption: T('2021 겨울 · 마당', 'Winter 2021 · courtyard'), detail: T('같은 날 같은 마당. 눈이 수북하다.', 'The same courtyard, the same day. Snow piled deep.') },
    {
      id: 'v-chain',
      src: picChain,
      album: T('카메라', 'Camera'),
      day: TODAY,
      time: '00:52',
      caption: T('현관 · 플래시', 'Front door · flash'),
      detail: T('어두운 현관. 안쪽에서 걸어 둔 체인을 플래시로 찍었다. 오늘 0시 52분. 같은 날 지웠다.', 'The dark front door, the chain hooked from inside, shot with flash at 00:52 today. Deleted the same night.'),
      deleted: TODAY,
      log: 'ph_chainpic',
    },
  ],
  recordings: [
    { id: 'rec-flower', title: T('메모 1 · 꽃 주문', 'Memo 1 · Flowers'), day: '2026-02-10', time: '12:20', length: 12, transcript: T('엄마 생신 전에 꽃 주문하기. 수국으로.', "Order flowers before Mom's birthday. Hydrangeas."), voice: memoFlower },
    { id: 'rec-shift', title: T('메모 2', 'Memo 2'), day: '2026-02-11', time: '03:30', length: 21, transcript: T('3번 카메라 또 꺼짐. 03시 28분. 재부팅해도 안 됨. 아침에 보고.', 'Camera 3 off again. 03:28. Reboot does nothing. Report in the morning.'), voice: memoShift },
    {
      id: 'rec-door',
      title: T('메모 3', 'Memo 3'),
      day: YDAY,
      time: '23:50',
      length: 40,
      transcript: T('…그 사람이 웃으면서 들어왔어. 발도 안 닦고. 문은 내가 잠갔다. 내가 잠갔어.', "…He came in smiling. Didn't even wipe his feet. I locked the door. I locked it."),
      ev: 'ph_voice',
      voice: memoDoor,
    },
  ],
  calendar: [
    { id: 'c-mom', day: TODAY, time: '18:00', title: T('엄마 집 저녁', "Dinner at Mom's"), kind: 'personal' },
    { id: 'c-four', day: TODAY, time: '04:00', title: T('(제목 없음)', '(No title)'), note: T('알림: 10분 전', 'Alert: 10 min before'), kind: 'personal', log: 'ph_cal' },
    { id: 'c-cctv', day: '2026-02-16', time: '10:00', title: T('경비실 CCTV 교체', 'Booth CCTV replacement'), kind: 'work' },
    { id: 'c-off', day: '2026-02-17', title: T('휴무 (레이랑 바꿈)', 'Off (swapped with Ray)'), kind: 'work' },
    { id: 'c-clinic', day: '2026-02-04', time: '09:30', title: T('정형외과 — 어깨', 'Orthopedics — shoulder'), kind: 'personal' },
    { id: 'c-rent', day: '2026-02-25', title: T('월세', 'Rent'), kind: 'personal' },
    { id: 'c-n10', day: '2026-02-10', time: '22:00', title: T('야간', 'Night shift'), kind: 'work' },
    { id: 'c-n11', day: '2026-02-11', time: '22:00', title: T('야간', 'Night shift'), kind: 'work' },
    { id: 'c-n13', day: YDAY, time: '22:00', title: T('야간 (레이 대신) — 취소', 'Night (for Ray) — cancelled'), kind: 'work' },
    { id: 'c-bday', day: TODAY, title: T('엄마 생신', "Mom's birthday"), kind: 'personal' },
  ],
  youtube: {
    videos: [
      { id: 'y1', title: T('혼자 사는 남자의 겨울 집밥', 'Winter meals for one'), channel: T('자취왕', 'SoloCook'), length: '12:41', views: T('조회수 38만회', '380K views'), tone: 'linear-gradient(135deg, #5a4a3a, #1e1914)' },
      { id: 'y2', title: T('야간 근무자를 위한 10분 스트레칭', '10-min stretch for night workers'), channel: T('바른몸', 'StraightBody'), length: '10:05', views: T('조회수 12만회', '120K views'), tone: 'linear-gradient(135deg, #3c4c4a, #141a19)' },
      { id: 'y3', title: T('현관 도어체인 직접 다는 법 (5분)', 'Install a door chain yourself (5 min)'), channel: T('집수리 아저씨', 'FixItUncle'), length: '5:12', views: T('조회수 9.1만회', '91K views'), tone: 'linear-gradient(135deg, #4a4a46, #161614)' },
      { id: 'y4', title: T('비 오는 날 강변 산책 ASMR', 'Riverside walk in the rain ASMR'), channel: T('조용한 길', 'QuietRoad'), length: '1:02:10', views: T('조회수 4.4만회', '44K views'), tone: 'linear-gradient(135deg, #2c3b40, #0e1416)' },
      { id: 'y5', title: T('강아지가 문 앞에서 기다리는 이유', 'Why dogs wait at the door'), channel: T('멍멍연구소', 'DogLab'), length: '8:30', views: T('조회수 51만회', '510K views'), tone: 'linear-gradient(135deg, #5b5040, #201b15)' },
    ],
    history: [
      { video: 'y4', day: TODAY, time: '01:20' },
      { video: 'y3', day: '2026-02-09', time: '09:40' },
      { video: 'y1', day: YDAY, time: '21:00' },
      { video: 'y2', day: '2026-02-11', time: '09:00' },
      { video: 'y5', day: '2026-02-07', time: '18:10' },
    ],
    searches: [
      { q: T('도어체인 설치', 'door chain install'), day: '2026-02-09', time: '09:38' },
      { q: T('잠 오는 소리', 'sleep sounds'), day: TODAY, time: '01:18' },
    ],
    subs: [
      { name: T('자취왕', 'SoloCook'), sub: T('구독자 41만명', '410K subscribers') },
      { name: T('바른몸', 'StraightBody'), sub: T('구독자 8.2만명', '82K subscribers') },
      { name: T('조용한 길', 'QuietRoad'), sub: T('구독자 2.1만명', '21K subscribers') },
    ],
    saved: ['y2', 'y1'],
  },
  store: {
    apps: [
      { id: 'youtube', name: T('YouTube', 'YouTube'), dev: 'Google LLC', version: '19.48.3', size: '172MB', installed: '2023-04-02', about: T('동영상 감상', 'Watch videos') },
      { id: 'chrome', name: T('WEB', 'WEB'), dev: 'WEB', version: '41.2.1', size: '214MB', installed: '2023-04-02', about: T('웹 브라우저 · seek 검색', 'Web browser · seek search') },
      { id: 'bank', name: T('그레이브힐뱅크', 'Gravehill Bank'), dev: 'Gravehill Bank', version: '5.2.1', size: '96MB', installed: '2023-04-05', about: T('계좌 조회, 이체', 'Accounts and transfers') },
      { id: 'delivery', name: T('배달이요', 'DeliverYo'), dev: 'DY Corp', version: '12.0.4', size: '84MB', installed: '2024-01-15', about: T('음식 배달', 'Food delivery') },
      { id: 'cctvview', name: T('SecuView 모바일', 'SecuView Mobile'), dev: 'SecuView', version: '3.1.0', size: '41MB', installed: '2025-06-10', about: T('경비실 CCTV 원격 보기 (회사 계정)', 'Remote booth CCTV (company account)'), perms: T('카메라, 저장공간, 알림', 'Camera, storage, notifications') },
      { id: 'flashlight', name: T('손전등', 'Flashlight'), dev: 'Simple Tools', version: '1.8', size: '4MB', installed: '2026-02-09', about: T('밝은 손전등', 'A bright flashlight') },
    ],
    updates: [
      { app: 'cctvview', day: '2026-02-12', version: '3.1.0', note: T('녹화 목록 오류 수정', 'Fixed recording list error') },
      { app: 'chrome', day: '2026-02-10', version: '132.0.6834', note: T('보안 업데이트', 'Security update') },
      { app: 'youtube', day: '2026-02-03', version: '19.48.3', note: T('성능 개선', 'Performance') },
    ],
    downloads: [
      { app: T('손전등', 'Flashlight'), day: '2026-02-09', time: '22:14', action: T('설치', 'Installed') },
      { app: T('SecuView 모바일', 'SecuView Mobile'), day: '2026-02-12', time: '07:55', action: T('업데이트', 'Updated') },
      { app: T('잠금 화면 알림 끄기', 'Lock screen notifications off'), day: '2026-02-09', time: '22:20', action: T('설정 변경', 'Setting changed') },
    ],
  },
};
