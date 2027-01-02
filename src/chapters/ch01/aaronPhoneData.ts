import ellisPhoto from '../../assets/characters/ellis_id.jpg';
import helenaPhoto from '../../assets/characters/helena_id.jpg';
import davidPhoto from '../../assets/characters/david_id.jpg';
import tomPhoto from '../../assets/characters/tom_id.jpg';
import benPhoto from '../../assets/characters/ben_id.jpg';
import aaronAvatarUrl from '../../assets/characters/aaron_avatar.jpg';
import type { Tx } from '../../game/text';
import type { HomeLayout, PhoneData } from '../../game/smartphone/types';
import picDesk from '../../assets/phone/aaron/desk.jpg';
import picBoard from '../../assets/phone/aaron/board.jpg';
import picRain from '../../assets/phone/aaron/rain.jpg';
import picBbq from '../../assets/phone/aaron/bbq.jpg';
import picRooftop from '../../assets/phone/aaron/rooftop.jpg';
import picTape from '../../assets/phone/aaron/tape.jpg';
import picKitchen from '../../assets/phone/aaron/kitchen.jpg';
import picCat from '../../assets/phone/aaron/cat.jpg';

/**
 * CHAPTER 01 — Aaron Miller's own phone (32, homicide detective). Same OS and icons as the victim's phone,
 * a different layout: an agenda widget instead of the big clock, a muted teal theme, the messenger in the
 * dock. Work runs through the messenger (the squad room, Ellis, Helena, David, Maya); the rest is a
 * thin private life. Messages that arrive during the night are gated by story flags, so the chats move
 * with the investigation. Radio traffic is never here: it is a separate system (see chapter01 radio()).
 */

const T = (ko: string, en: string): Tx => ({ ko, en });

export const AARON_LAYOUT: HomeLayout = {
  wallpaper: 'radial-gradient(120% 70% at 25% 15%, #1c2a2a 0%, #0b1111 55%, #050707 100%)',
  top: 'agenda',
  // like a real phone: a folder for work, one row of apps, a search bar, the dock
  grid: [
    { folder: T('업무', 'Work'), apps: ['mail', 'calendar', 'notes', 'recorder', 'contacts'] },
    { folder: T('도구', 'Tools'), apps: ['internet', 'store', 'settings'] },
    'gallery',
    'youtube',
    'camera',
  ],
  dock: ['phone', 'messages', 'messenger', 'chrome'],
  search: true,
  theme: 'teal',
};

const TODAY = '2026-02-14';
const YDAY = '2026-02-13';

export const AARON_PHONE: PhoneData = {
  owner: T('에런 밀러', 'Aaron Miller'),
  ownerPhoto: aaronAvatarUrl,
  today: TODAY,
  device: {
    model: 'Galaxy S24',
    os: 'Android 15 · One UI 7',
    number: '(427) 555-0110',
    storage: T('256GB 중 88.6GB 사용', '88.6 GB of 256 GB used'),
    carrier: 'Lakeline',
    battery: 61,
    wifi: [
      { name: 'GPD-Office', secure: true },
      { name: 'LINKWAVE-307', secure: true },
      { name: 'Lakeline-5G-3F', secure: true },
      { name: 'Miller_Home', secure: true },
    ],
  },
  contacts: [
    { id: 'ellis', photo: ellisPhoto, name: T('엘리스 모건', 'Ellis Morgan'), number: '(427) 555-0111', sub: T('강력계 · 형사', 'Homicide · detective'), fav: true },
    { id: 'helena', photo: helenaPhoto, name: T('헬레나 워드 경위', 'Lt. Helena Ward'), number: '(427) 555-0112', sub: T('강력계 책임자', 'Homicide, unit commander'), fav: true },
    { id: 'david', photo: davidPhoto, name: T('데이비드 로웰', 'David Lowell'), number: '(427) 555-0113', sub: T('법의학자', 'Forensic pathologist') },
    { id: 'maya', name: T('마야 첸', 'Maya Chen'), number: '(427) 555-0114', sub: T('디지털 증거 분석', 'Digital forensics') },
    { id: 'mira', name: T('미라 베넷', 'Mira Bennett'), number: '(427) 555-0115', sub: T('외부 자문', 'Outside consultant') },
    { id: 'dispatch', name: T('911 상황실', '911 Dispatch'), number: '(427) 555-0116' },
    { id: 'tom', photo: tomPhoto, name: T('톰 레예스', 'Tom Reyes'), number: '(427) 555-0117', sub: T('강력계 · 형사', 'Homicide · detective') },
    { id: 'ben', photo: benPhoto, name: T('벤 카터', 'Ben Carter'), number: '(427) 555-0118', sub: T('강력계 · 신참 형사', 'Homicide · rookie detective') },
    { id: 'garage', name: T('리버사이드 정비소', 'Riverside Auto Repair'), number: '(427) 555-0119' },
    { id: 'gukbap', name: T('루비스 다이너 (24시간)', "Ruby's Diner (24h)"), number: '(427) 555-0120' },
    { id: 'chloe', name: T('클로이', 'Chloe'), number: '(427) 555-0132', sub: T('동생', 'Sister'), fav: true },
    { id: 'jin', name: T('마커스 (경찰학교 동기)', 'Marcus (academy)'), number: '(427) 555-0121' },
  ],
  calls: [
    { who: 'dispatch', dir: 'in', day: TODAY, time: '04:12', dur: 108 },
    { who: 'helena', dir: 'in', day: TODAY, time: '04:15', dur: 52 },
    { who: 'ellis', dir: 'missed', day: TODAY, time: '04:19' },
    { who: 'ellis', dir: 'out', day: TODAY, time: '04:24', dur: 31 },
    { who: 'garage', dir: 'rejected', day: YDAY, time: '15:40' },
    { who: 'tom', dir: 'in', day: YDAY, time: '18:22', dur: 40 },
    { who: 'helena', dir: 'out', day: '2026-02-12', time: '09:05', dur: 210 },
    { who: 'jin', dir: 'missed', day: '2026-02-11', time: '21:30' },
    { who: 'david', dir: 'in', day: '2026-02-09', time: '14:10', dur: 380 },
    { who: 'gukbap', dir: 'out', day: '2026-02-08', time: '02:10', dur: 25 },
  ],
  threads: [
    {
      id: 'a-sms-garage',
      members: ['garage'],
      msgs: [
        { from: 'garage', text: T('밀러 고객님, 차량 엔진오일·와이퍼 교체 완료되었습니다. 내일 오전 출고 가능합니다.', 'Mr. Miller, oil and wipers done. Pick up tomorrow morning.'), day: YDAY, time: '15:41' },
        { from: 'me', text: T('주말에 찾으러 갈게요.', "I'll come at the weekend."), day: YDAY, time: '15:50' },
      ],
    },
    {
      id: 'a-sms-court',
      title: T('할로런 카운티 지방검사실', "Halloran County DA's Office"),
      members: ['4275550140'],
      msgs: [{ from: '4275550140', text: T('[할로런 카운티 지방검사실] 사건 0209(리버사이드 공원 폭행) 송부 서류 접수. 기소 검토 중, 보완 요청 없음.', "[Halloran County DA] Case 0209 (Riverside Park assault): file received, under charging review. Nothing missing."), day: '2026-02-12', time: '16:00' }],
      promo: true,
    },
    {
      id: 'a-sms-card',
      title: T('레이크쇼어 은행', 'Lakeshore Bank'),
      members: ['72265'],
      promo: true,
      msgs: [
        { from: '72265', text: T('레이크쇼어 은행: 카드(…0533) $11.40 결제 — RUBYS DINER, 02/13/2026 11:58 PM', 'Lakeshore Bank: card ...0533 charged $11.40 at RUBYS DINER, 02/13/2026 11:58 PM'), day: YDAY, time: '23:58' },
        { from: '72265', text: T('레이크쇼어 은행: 카드(…0533) $4.29 결제 — QUIKSTOP #212, 02/12/2026 7:20 PM', 'Lakeshore Bank: card ...0533 charged $4.29 at QUIKSTOP #212, 02/12/2026 7:20 PM'), day: '2026-02-12', time: '19:20' },
      ],
    },
  ],
  chats: [
    {
      id: 'a-squad',
      title: T('강력계 형사팀', 'Homicide squad'),
      members: ['helena', 'ellis', 'tom', 'ben'],
      msgs: [
        { from: 'tom', text: T('오늘 저녁 모임 취소 맞죠?', "Tonight's dinner is off, right?"), day: YDAY, time: '18:20' },
        { from: 'helena', text: T('취소. 0209 건 보완 서류 월요일까지.', 'Off. 0209 follow-up papers by Monday.'), day: YDAY, time: '18:24' },
        { from: 'ben', text: T('오늘 야간 당직 저 혼자예요… 무슨 일 생기면 바로 연락드릴게요', "I'm alone on nights tonight… will call if anything comes up"), day: YDAY, time: '22:41' },
        { from: 'tom', text: T('ㅋㅋ 아무 일도 안 생긴다', 'lol nothing ever happens'), day: YDAY, time: '22:43' },
        { from: 'helena', text: T('웨스트 공동주택 307호 변사 신고. 04:10 피해자 휴대폰으로 강력계 대표번호 0초 발신 기록. 에런 먼저 출발.', 'Body reported, West Tenements 307. Victim’s phone called the squad line at 04:10, zero seconds. Aaron goes first.'), day: TODAY, time: '04:14' },
        { from: 'me', text: T('확인. 출발합니다.', 'Copy. On my way.'), day: TODAY, time: '04:15' },
        { from: 'ellis', text: T('저도 가요. 20분.', "I'm coming too. 20 min."), day: TODAY, time: '04:16' },
        { from: 'helena', text: T('엘리스는 관리사무소·이웃 탐문부터. 법의학은 데이비드에게 연락 갔음.', 'Ellis: building office and neighbours first. David has been called for the forensics.'), day: TODAY, time: '04:17' },
        { from: 'ben', text: T('출입 통제 완료. 3층 복도 테이프 쳤습니다.', 'Scene sealed. Tape across the 3F hallway.'), day: TODAY, time: '04:31' },
        { from: 'helena', text: T('에런, 현장 사진 들어오는 대로 올려. 손대기 전에.', 'Aaron, post scene photos as you go. Before you touch anything.'), day: TODAY, time: '04:40', flag: 'entered' },
        {
          from: 'ellis',
          text: T('맞은편 306호 할머니 진술. 4시쯤 위층에서 문 닫히는 소리 한 번, 쾅. 그 뒤로는 조용했대요.', 'Statement from the old lady across the hall, 306. Around four, a door upstairs shut once, hard. Quiet after that.'),
          day: TODAY,
          time: '04:49',
          flag: 'body',
          log: 'witness4',
        },
        { from: 'tom', text: T('관리사무소 CCTV 확인 중. 공동현관 카메라는 3일 전부터 고장이랍니다.', 'Checking the building office CCTV. The entrance camera has been broken for three days.'), day: TODAY, time: '04:52', flag: 'body' },
        { from: 'helena', text: T('데이비드 소견 받았으면 요약해서 올려. 언론이 벌써 냄새 맡았다.', "If you have David's findings, post a summary. The press already smells it."), day: TODAY, time: '04:56', flag: 'david' },
        { from: 'ben', text: T('녹음기 감정 의뢰서 양식 공유 폴더에 올려놨습니다.', 'Put the tape analysis request form in the shared folder.'), day: TODAY, time: '05:00', flag: 'tape' },
      ],
    },
    {
      id: 'a-ellis',
      members: ['ellis'],
      msgs: [
        { from: 'ellis', text: T('어제 보고서 또 혼자 올렸죠? 나한테 먼저 보여주기로 했잖아요.', 'You filed the report alone again yesterday? You said you’d show me first.'), day: '2026-02-12', time: '23:05' },
        { from: 'me', text: T('시간이 없었어.', "Didn't have time."), day: '2026-02-12', time: '23:20' },
        { from: 'ellis', text: T('시간 문제가 아니잖아요. 기록이 빠지면 나중에 곤란한 건 우리 둘이에요.', "It's not about time. If something is missing from the record, we both pay for it later."), day: '2026-02-12', time: '23:21' },
        { from: 'ellis', text: T('아까는 말이 좀 셌어요. 커피 책상에 뒀어요. 식기 전에.', 'I was harsh earlier. Coffee on your desk. Before it gets cold.'), day: YDAY, time: '08:10' },
        { from: 'me', text: T('고마워.', 'Thanks.'), day: YDAY, time: '08:31' },
        { from: 'ellis', text: T('혼자 먼저 들어가지 마요. 나 올 때까지 현관에서 기다려요.', "Don't go in alone. Wait at the door until I get there."), day: TODAY, time: '04:19' },
        { from: 'me', text: T('사진만 먼저 찍을게.', "I'll only take photos first."), day: TODAY, time: '04:25' },
        { from: 'ellis', text: T('들어갔죠.', "You went in, didn't you."), day: TODAY, time: '04:44', flag: 'entered' },
        { from: 'ellis', text: T('데이비드랑 통화했어요? 목소리가 이상하던데. 괜찮아요?', 'Did you talk to David? He sounded odd. Are you OK?'), day: TODAY, time: '04:57', flag: 'david' },
        { from: 'me', text: T('네이선 콜 어머니 댁으로 순찰 한 대 보내 줘. 전화는 내가 할게.', "Send a patrol car to Nathan Cole's mother's. I'll make the call."), day: TODAY, time: '05:04', flag: 'momText' },
        { from: 'ellis', text: T('바로 보낼게.', 'Sending one now.'), day: TODAY, time: '05:04', flag: 'momText' },
      ],
    },
    {
      id: 'a-helena',
      members: ['helena'],
      msgs: [
        { from: 'helena', text: T('0209 강변 폭행 건, 진술서 서명 누락. 오늘 중으로.', '0209 riverside assault: a statement is missing its signature. Today.'), day: '2026-02-10', time: '09:00' },
        { from: 'me', text: T('처리했습니다.', 'Done.'), day: '2026-02-10', time: '11:42' },
        { from: 'helena', text: T('자고 있었으면 미안. 지금 바로 나가. 이번 건은 위에서 보고 있다.', 'Sorry if you were asleep. Go now. Upstairs is watching this one.'), day: TODAY, time: '04:13' },
        { from: 'me', text: T('출발합니다.', 'On my way.'), day: TODAY, time: '04:14' },
        { from: 'helena', text: T('07시까지 1차 보고. 추측은 빼고 확인된 것만.', 'First report by 07:00. Only what is confirmed, no guesses.'), day: TODAY, time: '04:58', flag: 'david' },
      ],
    },
    {
      id: 'a-david',
      members: ['david'],
      msgs: [
        { from: 'david', text: T('지난주 부검 소견서 메일로 보냈어요. 커피 한 잔 빚진 걸로.', 'Sent last week’s autopsy findings by mail. You owe me a coffee.'), day: '2026-02-09', time: '14:40' },
        { from: 'me', text: T('두 잔.', 'Two.'), day: '2026-02-09', time: '15:02' },
        { from: 'david', text: T('연락 받았어요. 현장 사진 먼저, 시신은 손대지 말고. 통화로 1차 소견 줄게요.', 'Got the call. Photos first, don’t touch the body. I’ll give you first findings by phone.'), day: TODAY, time: '04:22' },
        // the nudge (2026-12-16, user request): once the scene is surveyed, a while without the photos and David asks
        { from: 'david', text: T('아직 사진 멀었어?', 'Photos still a way off?'), day: TODAY, time: '04:50', flag: 'photoNudge' },
        // and what he says to either answer (2027-01-02, user request)
        { from: 'david', text: T('알았어. 서두르지 말고 빠짐없이 찍어.', "All right. Don't rush it. Just don't miss anything."), day: TODAY, time: '04:51', flag: 'davidNotYet' },
        { from: 'david', text: T('그래. 기다리고 있을게.', "OK. I'll be here."), day: TODAY, time: '04:51', flag: 'davidWait' },
        // his answer to the photos (2027-01-02, user's words): after the dots of his writing, before he calls
        { from: 'david', text: T('고마워. 사진 확인해 볼게.', "Thanks. I'll look through the photos."), day: TODAY, time: '04:52', flag: 'photosSeen' },
        { from: 'david', text: T('흉터 비교는 문서로 정리해서 보낼게요. 혈연은 아니에요. 그건 확실해요.', "I'll write up the scar comparison. No blood relation. That much is certain."), day: TODAY, time: '04:58', flag: 'david' },
      ],
    },
    {
      id: 'a-maya',
      members: ['maya'],
      msgs: [
        { from: 'maya', text: T('주말 당직이에요. 디지털 증거 있으면 바로 넘겨줘요.', "I'm on weekend duty. Send digital evidence straight over."), day: TODAY, time: '04:33' },
        {
          from: 'maya',
          text: T('피해자 폰 찾았으면 전원 끄지 말고 비행기 모드로만. 원본 이미지 떠야 해요. 화면 사진은 참고용일 뿐이에요.', "If you found the victim's phone, don't power it off, just airplane mode. I need a full image. Screen photos are only for reference."),
          day: TODAY,
          time: '04:50',
          flag: 'phone',
        },
      ],
    },
    {
      id: 'a-classmates',
      title: T('경찰대 14기', 'Academy class of ’14'),
      members: ['jin', 'tom'],
      msgs: [
        { from: 'jin', text: T('3월 7일 토요일 12시 결혼합니다. 청첩장 보낼 주소 알려줘라', 'Getting married Sat Mar 7, noon. Send me your address for the invite'), day: '2026-02-11', time: '21:20' },
        { from: 'tom', text: T('드디어 ㅋㅋㅋ 축하한다', 'Finally lol congrats'), day: '2026-02-11', time: '21:22' },
        { from: 'jin', text: T('에런 전화 좀 받아라 살아는 있냐', 'Aaron pick up your phone, are you even alive'), day: '2026-02-11', time: '21:31' },
        { from: 'me', text: T('살아 있어. 축하해. 주소는 서로 보낼게.', "Alive. Congrats. I'll send the address to the station."), day: '2026-02-12', time: '01:10' },
      ],
    },
  ],
  mail: [
    { id: 'm-david', folder: 'inbox', from: T('데이비드 로웰', 'David Lowell'), addr: 'd.lowell@gravehill-forensic.example', subject: T('0203 강변 변사 — 부검 소견서', '0203 riverside death — autopsy findings'), day: '2026-02-09', time: '14:38', body: T('첨부: 소견서 4쪽.\n사인은 경부 압박에 의한 질식으로 추정. 상세는 첨부 참고.\n— D.', 'Attached: 4-page findings.\nCause of death likely asphyxia by neck compression. See attachment.\n— D.') },
    { id: 'm-hr', folder: 'inbox', from: T('인사과', 'Personnel'), addr: 'hr@gravehill-pd.example', subject: T('[필수] 상반기 정신건강 자가점검 안내', '[Required] H1 mental health self-check'), day: '2026-02-10', time: '10:00', body: T('전 직원은 2월 28일까지 자가점검을 완료해 주십시오. 결과는 본인에게만 통보되며 인사 평가에 반영되지 않습니다.', 'All staff must complete the self-check by Feb 28. Results go only to you and are not used in evaluations.') },
    { id: 'm-helena', folder: 'inbox', from: T('헬레나 워드', 'Helena Ward'), addr: 'h.ward@gravehill-pd.example', subject: T('주간 보고 양식 변경', 'New weekly report form'), day: '2026-02-12', time: '08:30', body: T('다음 주부터 새 양식. 증거 확보 시각 칸 추가. 빈칸 없이.', 'New form from next week. A column for when evidence was secured. No blanks.') },
    { id: 'm-ellis-fw', folder: 'inbox', from: T('엘리스 모건', 'Ellis Morgan'), addr: 'e.morgan@gravehill-pd.example', subject: T('FW: 0209 진술 녹취록', 'FW: 0209 statement transcript'), day: '2026-02-12', time: '22:58', body: T('제가 정리한 거예요. 보고서 올리기 전에 한 번만 맞춰 봐요.', 'My version. Check it against yours once before you file.') },
    { id: 'm-spam', folder: 'spam', from: T('럭키쇼핑', 'LuckyShop'), addr: 'ad@lucky.example', subject: T('(광고) 겨울 패딩 최대 70%', '(Ad) Winter coats up to 70% off'), day: '2026-02-11', time: '07:00', body: T('지금 바로 확인하세요!', 'Check it out now!') },
    { id: 'm-sent', folder: 'sent', from: T('헬레나 워드', 'Helena Ward'), addr: 'h.ward@gravehill-pd.example', subject: T('0209 강변 폭행 — 보완 서류', '0209 riverside assault — follow-up papers'), day: '2026-02-12', time: '23:02', body: T('보완 서류 첨부합니다. 서명 누락분 처리 완료.', 'Follow-up papers attached. Missing signature fixed.') },
  ],
  notes: [
    { id: 'an-rules', title: T('현장 원칙', 'Scene rules'), body: T('1. 손대기 전에 찍는다.\n2. 기록 없는 건 없는 것이다.\n3. 첫인상은 적어 두고, 믿지는 않는다.', '1. Photograph before you touch.\n2. If it isn’t recorded, it didn’t happen.\n3. Write down first impressions. Don’t trust them.'), day: '2025-06-01', time: '00:40', pinned: true },
    { id: 'an-0209', title: T('0209 강변 폭행', '0209 riverside assault'), body: T('진술 모순 3곳\n- 도착 시각 (21:10 / 21:40)\n- 우산 색\n- "모르는 사람" → 같은 헬스장', 'Three contradictions\n- arrival (21:10 / 21:40)\n- umbrella colour\n- "a stranger" → same gym'), day: '2026-02-10', time: '01:30' },
    { id: 'an-shop', title: T('사야 할 것', 'To buy'), body: T('고양이 사료 (주차장 회색이)\n면도날\n전구 — 부엌', 'Cat food (the grey one in the car park)\nRazor blades\nBulb — kitchen'), day: YDAY, time: '12:05' },
    { id: 'an-307', title: T('307호', 'Apt. 307'), body: T('04:12 상황실 연락\n04:10 피해자 → 강력계 0초\n', '04:12 dispatch call\n04:10 victim → squad line, 0 sec\n'), day: TODAY, time: '04:30', flag: 'arrived' },
  ],
  internet: {
    pages: [
      { id: 'a-news', title: T('그레이브힐 헤럴드 — 리버사이드 공원 폭행 피의자 검찰 송부', 'Gravehill Herald — Riverside Park assault case sent to DA'), url: 'gravehilldaily.example/news/0212', body: T('그레이브힐 경찰서 강력계는 지난 9일 강변 공원에서 발생한 폭행 사건 피의자를 12일 검찰에 송치했다고 밝혔다.', 'Gravehill PD Homicide referred the suspect in the Feb 9 riverside park assault to prosecutors on the 12th.') },
      { id: 'a-weather', title: T('그레이브힐 날씨 — 2월 14일', 'Gravehill weather — Feb 14'), url: 'weather.example/gravehill', body: T('새벽 -6°, 오전 약한 눈.', 'Dawn −6°, light snow in the morning.') },
    ],
    history: [
      { page: 'a-weather', day: TODAY, time: '04:20' },
      { page: 'a-news', day: '2026-02-12', time: '19:40' },
    ],
    bookmarks: ['a-news'],
    searches: [{ q: T('웨스트 공동주택 주소', 'West Tenements address'), day: TODAY, time: '04:15' }],
  },
  chrome: {
    pages: [
      { id: 'a-portal', title: T('경찰 업무포털 — 로그인', 'Police portal — sign in'), url: 'portal.gravehill-pd.example', body: T('세션이 만료되었습니다. 기관 인증서로 다시 로그인하십시오.', 'Session expired. Sign in again with your agency certificate.') },
      { id: 'a-cat', title: T('길고양이 겨울나기 — 사료와 물', 'Helping street cats through winter'), url: 'animal.example/winter-cats', body: T('물이 얼지 않게 스티로폼 상자를 이용하세요.', 'Use a polystyrene box to keep water from freezing.') },
      { id: 'a-sleep', title: T('교대근무자 수면 위생', 'Sleep hygiene for shift workers'), url: 'health.example/shift-sleep', body: T('같은 시간에 자고 같은 시간에 일어나는 것이 가장 중요합니다.', 'Same bedtime, same wake time: that matters most.') },
    ],
    history: [
      { page: 'a-portal', day: TODAY, time: '04:28' },
      { page: 'a-cat', day: YDAY, time: '12:10' },
      { page: 'a-sleep', day: '2026-02-11', time: '03:40' },
    ],
    bookmarks: ['a-portal'],
    searches: [
      { q: T('길고양이 겨울 물', 'street cat winter water'), day: YDAY, time: '12:09' },
      { q: T('잠이 안 올 때', "can't sleep"), day: '2026-02-11', time: '03:38' },
    ],
  },
  photos: [
    { id: 'a-desk', src: picDesk, album: T('카메라', 'Camera'), day: '2026-02-12', time: '23:10', caption: T('사무실 · 밤', 'The office · night'), detail: T('서류 더미와 식은 커피. 0209 건 보완 서류를 하던 밤.', 'Paper stacks and cold coffee. The night of the 0209 follow-up.') },
    { id: 'a-board', src: picBoard, album: T('수사', 'Cases'), day: '2026-02-10', time: '01:25', caption: T('0209 사건 보드', '0209 case board'), detail: T('강변 폭행 사건의 관계도. 빨간 실 세 줄.', 'Link chart for the riverside assault. Three red threads.') },
    { id: 'a-rain', src: picRain, album: T('카메라', 'Camera'), day: '2026-02-07', time: '19:44', caption: T('잠복 · 비', 'Stakeout · rain'), detail: T('차 안에서. 와이퍼를 끄고 기다렸다.', 'From the car. Wipers off, waiting.') },
    { id: 'a-bbq', src: picBbq, album: T('카메라', 'Camera'), day: '2026-01-23', time: '21:10', caption: T('팀 저녁', 'Team dinner'), detail: T('바비큐와 맥주. 엘리스가 고기를 다 태웠다.', 'Barbecue and beer. Ellis burnt all the meat.') },
    { id: 'a-rooftop', src: picRooftop, album: T('카메라', 'Camera'), day: '2026-01-30', time: '06:12', caption: T('옥상 · 새벽', 'Rooftop · dawn'), detail: T('밤샘 끝. 경찰서 옥상에서.', 'After an all-nighter. The station roof.') },
    { id: 'a-tape', src: picTape, album: T('수사', 'Cases'), day: '2026-02-03', time: '05:20', caption: T('0203 강변 변사 · 복도', '0203 riverside death · hallway'), detail: T('지난 사건 현장 기록 사진.', 'A record shot from the last case.') },
    { id: 'a-kitchen', src: picKitchen, album: T('카메라', 'Camera'), day: '2026-02-08', time: '02:05', caption: T('부엌 · 새벽 2시', 'Kitchen · 2 AM'), detail: T('전구 하나가 나갔다. 사야 할 것에 적어 둠.', 'One bulb is out. Added to the shopping list.') },
    { id: 'a-cat', src: picCat, album: T('회색이', 'The grey one'), day: YDAY, time: '12:02', caption: T('주차장 회색이', 'The grey one, car park'), detail: T('경찰서 주차장에 사는 고양이. 사료를 사 와야 한다.', 'The cat that lives in the station car park. Need to buy food.') },
  ],
  recordings: [
    { id: 'ar-0209', title: T('0209 진술 요약', '0209 statement summary'), day: '2026-02-10', time: '01:10', length: 34, transcript: T('피해자 진술. 21시 10분 도착이라고 했다가 21시 40분으로 정정. 가해자와는 모르는 사이라고 함. 헬스장 회원 명부 확인 필요.', 'Victim statement. Said he arrived 21:10, corrected to 21:40. Claims not to know the attacker. Check the gym member list.') },
    { id: 'ar-memo', title: T('메모', 'Memo'), day: YDAY, time: '12:04', length: 8, transcript: T('사료. 면도날. 전구.', 'Cat food. Razor blades. A bulb.') },
  ],
  calendar: [
    { id: 'ac-call', day: TODAY, time: '04:12', title: T('출동 — 웨스트 공동주택 307호', 'Call-out — West Tenements 307'), kind: 'case' },
    { id: 'ac-report', day: TODAY, time: '07:00', title: T('1차 보고 (워드 경위)', 'First report (Lt. Ward)'), kind: 'work', flag: 'arrived' },
    { id: 'ac-car', day: '2026-02-15', time: '11:00', title: T('정비소에서 차 찾기', 'Pick up the car'), kind: 'personal' },
    { id: 'ac-range', day: '2026-02-16', time: '14:00', title: T('정기 사격 훈련', 'Firearms qualification'), kind: 'work' },
    { id: 'ac-0209', day: '2026-02-16', time: '09:00', title: T('0209 보완 서류 마감', '0209 papers due'), kind: 'work' },
    { id: 'ac-check', day: '2026-02-28', title: T('정신건강 자가점검 마감', 'Mental health self-check due'), kind: 'work' },
    { id: 'ac-wedding', day: '2026-03-07', time: '12:00', title: T('진우 결혼식', "Jinwoo's wedding"), kind: 'personal' },
    { id: 'ac-0203', day: '2026-02-03', time: '05:00', title: T('출동 — 강변 변사', 'Call-out — riverside death'), kind: 'case' },
    { id: 'ac-0209c', day: '2026-02-09', time: '21:40', title: T('출동 — 강변 폭행', 'Call-out — riverside assault'), kind: 'case' },
  ],
  youtube: {
    videos: [
      { id: 'ay1', title: T('비 오는 밤 재즈 3시간', '3 hours of rainy night jazz'), channel: T('Night Desk', 'Night Desk'), length: '3:00:12', views: T('조회수 210만회', '2.1M views'), tone: 'linear-gradient(135deg, #22303a, #0b1014)' },
      { id: 'ay2', title: T('실제 사건으로 보는 현장 감식의 기본', 'Scene forensics basics, from real cases'), channel: T('법과학 채널', 'ForensicSci'), length: '24:31', views: T('조회수 33만회', '330K views'), tone: 'linear-gradient(135deg, #3a3a34, #121210)' },
      { id: 'ay3', title: T('길고양이에게 겨울 집 만들어 주기', 'A winter house for a street cat'), channel: T('냥이네', 'CatHouse'), length: '9:48', views: T('조회수 87만회', '870K views'), tone: 'linear-gradient(135deg, #4a4438, #1a1814)' },
      { id: 'ay4', title: T('잠이 안 올 때 듣는 빗소리', 'Rain sounds for sleepless nights'), channel: T('조용한 길', 'QuietRoad'), length: '8:00:00', views: T('조회수 540만회', '5.4M views'), tone: 'linear-gradient(135deg, #1f2b30, #090d0f)' },
    ],
    history: [
      { video: 'ay4', day: YDAY, time: '02:20' },
      { video: 'ay3', day: YDAY, time: '12:12' },
      { video: 'ay2', day: '2026-02-11', time: '23:40' },
      { video: 'ay1', day: '2026-02-10', time: '01:00' },
    ],
    searches: [
      { q: T('잠 안 올 때 빗소리', 'rain sounds sleep'), day: YDAY, time: '02:18' },
      { q: T('현장 감식 기본', 'scene forensics basics'), day: '2026-02-11', time: '23:38' },
    ],
    subs: [
      { name: T('법과학 채널', 'ForensicSci'), sub: T('구독자 64만명', '640K subscribers') },
      { name: T('Night Desk', 'Night Desk'), sub: T('구독자 120만명', '1.2M subscribers') },
    ],
    saved: ['ay2'],
  },
  store: {
    apps: [
      { id: 'messenger', name: T('Relay', 'Relay'), dev: 'Relay Labs, Inc.', version: '11.2.0', size: '310MB', installed: '2022-03-01', about: T('채팅, 단체방, 통화', 'Chats, groups, calls') },
      { id: 'portal', name: T('경찰 업무포털', 'Police portal'), dev: 'Gravehill PD', version: '2.4.7', size: '58MB', installed: '2024-09-12', about: T('업무 메일, 결재, 보안 인증 (기관 전용)', 'Work mail, approvals, security certificate (agency only)'), perms: T('카메라, 위치, 저장공간', 'Camera, location, storage') },
      { id: 'map', name: T('그레이브힐 지도', 'Gravehill Maps'), dev: 'MapCo', version: '6.1.3', size: '142MB', installed: '2022-03-01', about: T('길찾기, 대중교통', 'Directions, transit') },
      { id: 'youtube', name: T('YouTube', 'YouTube'), dev: 'Google LLC', version: '19.48.3', size: '172MB', installed: '2022-03-01', about: T('동영상 감상', 'Watch videos') },
      { id: 'chrome', name: T('WEB', 'WEB'), dev: 'WEB', version: '41.2.1', size: '214MB', installed: '2022-03-01', about: T('웹 브라우저 · seek 검색', 'Web browser · seek search') },
      { id: 'scanner', name: T('문서 스캐너', 'Doc Scanner'), dev: 'ScanLab', version: '4.0.2', size: '36MB', installed: '2025-02-20', about: T('서류를 PDF로', 'Papers to PDF') },
    ],
    updates: [
      { app: 'portal', day: YDAY, version: '2.4.7', note: T('인증서 갱신 오류 수정', 'Certificate renewal fix') },
      { app: 'messenger', day: '2026-02-10', version: '11.2.0', note: T('읽음 표시 개선', 'Read receipts improved') },
      { app: 'map', day: '2026-02-05', version: '6.1.3', note: T('겨울철 도로 정보', 'Winter road info') },
    ],
    downloads: [
      { app: T('문서 스캐너', 'Doc Scanner'), day: '2025-02-20', time: '10:12', action: T('설치', 'Installed') },
      { app: T('경찰 업무포털', 'Police portal'), day: YDAY, time: '09:00', action: T('업데이트', 'Updated') },
    ],
  },
};
