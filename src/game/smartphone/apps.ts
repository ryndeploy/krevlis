import { h } from '../../core/stage';
import { audio } from '../../systems/audio';
import type { PhoneState } from '../../systems/save';
import { tr, type Tx } from '../text';
import { ICONS, icon as iconOf } from './icons';
import type { PhoneHooks, Smartphone } from './os';
import type { AppId, BrowserData, CallRec, Contact, Msg, Photo, PhoneData, Thread } from './types';

export interface AppCtx {
  os: Smartphone;
  data: PhoneData;
  state: PhoneState;
  hooks: PhoneHooks;
  view: { app: AppId; page: string; arg?: string };
}

interface AppDef {
  label: Tx;
  /** Installed on this phone. */
  on(d: PhoneData): boolean;
  badge?(c: AppCtx): number;
  render(c: AppCtx): HTMLElement;
}

const T = (ko: string, en: string): Tx => ({ ko, en });
const x = (t: Tx) => tr(t);

// ================================================================ building blocks

/** App screen: a header (back arrow + title + actions), a scrolling body, optional bottom tabs. */
function page(c: AppCtx, title: string, body: (HTMLElement | null)[], opts: { tabs?: HTMLElement; actions?: HTMLElement[]; big?: boolean; cls?: string } = {}): HTMLElement {
  const head = opts.big
    ? h('div', { class: 'sp-bighead' }, [h('h2', { text: title }), h('div', { class: 'sp-actions' }, opts.actions ?? [])])
    : h('div', { class: 'sp-head' }, [
        h('button', { class: 'sp-head-back', type: 'button', 'aria-label': 'back', html: ICONS.back, onclick: () => c.os.back() }),
        h('span', { class: 'sp-head-title', text: title }),
        h('div', { class: 'sp-actions' }, opts.actions ?? []),
      ]);
  return h('div', { class: `sp-page ${opts.cls ?? ''}` }, [head, h('div', { class: 'sp-scroll' }, body), opts.tabs ?? null]);
}

/** Bottom pill tabs, like the phone app's 키패드 / 최근기록 / 연락처. */
function tabs(c: AppCtx, items: [string, Tx][], cur: string): HTMLElement {
  return h(
    'div',
    { class: 'sp-tabs' },
    items.map(([id, label]) => h('button', { class: `sp-tab${id === cur ? ' is-on' : ''}`, type: 'button', text: x(label), onclick: () => c.os.swap(id) })),
  );
}

/** Top chip tabs (전체 / 개인 / 프로모션). */
function chips(c: AppCtx, items: [string, Tx][], cur: string): HTMLElement {
  return h(
    'div',
    { class: 'sp-chips' },
    items.map(([id, label]) => h('button', { class: `sp-chip${id === cur ? ' is-on' : ''}`, type: 'button', text: x(label), onclick: () => c.os.swap(id) })),
  );
}

function row(main: string, sub: string | null, right: string | null, onclick: (() => void) | null, opts: { lead?: HTMLElement | null; cls?: string; dot?: boolean } = {}): HTMLElement {
  const kids = [
    opts.lead ?? null,
    h('div', { class: 'sp-row-main' }, [h('b', { text: main }), sub ? h('span', { class: 'sp-row-sub', text: sub }) : null]),
    right ? h('span', { class: 'sp-row-right', text: right }) : null,
    opts.dot ? h('i', { class: 'sp-dot' }) : null,
  ];
  return onclick ? h('button', { class: `sp-row ${opts.cls ?? ''}`, type: 'button', onclick }, kids) : h('div', { class: `sp-row ${opts.cls ?? ''}` }, kids);
}

function group(title: string | null, rows: HTMLElement[]): HTMLElement {
  return h('div', { class: 'sp-group' }, [title ? h('div', { class: 'sp-group-title', text: title }) : null, h('div', { class: 'sp-card' }, rows)]);
}

function avatar(name: string, hue = 0, photo?: string): HTMLElement {
  // the owner's own picture where the phone has one (Aaron, 2026-12-21); otherwise the name's first letter
  if (photo) return h('span', { class: 'sp-avatar', style: { backgroundImage: `url(${photo})`, backgroundSize: 'cover', backgroundPosition: 'center' } });
  return h('span', { class: 'sp-avatar', style: { filter: `hue-rotate(${hue}deg)` }, text: name.slice(0, 1) });
}

function hueOf(s: string): number {
  let n = 0;
  for (const ch of s) n = (n * 31 + ch.charCodeAt(0)) % 360;
  return n;
}

function empty(t: Tx): HTMLElement {
  return h('p', { class: 'sp-empty', text: x(t) });
}

function para(t: Tx | string): HTMLElement[] {
  return (typeof t === 'string' ? t : x(t)).split('\n').map((p) => h('p', { class: 'sp-text', text: p }));
}

function iconBtn(svg: string, label: string, f: () => void): HTMLElement {
  return h('button', { class: 'sp-iconbtn', type: 'button', 'aria-label': label, title: label, html: svg, onclick: f });
}

/** "2월 14일 토요일" / "Saturday, February 14" — the date line in a Relay chat (no year, as US chat apps write it). */
function fullDay(day: string): string {
  const d = new Date(`${day}T00:00:00`);
  const ko = `${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일`;
  const en = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  return x({ ko, en });
}

/** Sorted newest first by day + time. */
function newest<T extends { day: string; time?: string }>(list: T[]): T[] {
  // same minute: what came later in the list (logged later) comes first
  return list
    .map((e, i) => [e, i] as const)
    .sort(([a, ia], [b, ib]) => (b.day + (b.time ?? '')).localeCompare(a.day + (a.time ?? '')) || ib - ia)
    .map(([e]) => e);
}

function byDay<T extends { day: string }>(list: T[]): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const it of list) m.set(it.day, [...(m.get(it.day) ?? []), it]);
  return [...m.entries()];
}

// ================================================================ phone (keypad / recents / contacts)

function missedUnseen(c: AppCtx): number {
  const missed = c.os.calls().filter((r) => r.dir === 'missed').length;
  return Math.max(0, missed - (c.state.read?.__calls ?? 0));
}

function phoneApp(c: AppCtx): HTMLElement {
  const p = c.view.page === 'main' ? 'recents' : c.view.page;
  const bar = tabs(c, [['keypad', T('키패드', 'Keypad')], ['recents', T('최근기록', 'Recents')], ['contacts', T('연락처', 'Contacts')]], p);
  if (p === 'contacts') return page(c, x(T('전화', 'Phone')), contactList(c), { tabs: bar, big: true });
  if (p === 'keypad') return keypad(c, bar);
  // recents: looking clears the missed-call badge
  const calls = c.os.calls();
  const missed = calls.filter((r) => r.dir === 'missed').length;
  if ((c.state.read?.__calls ?? 0) !== missed) {
    c.state.read = { ...(c.state.read ?? {}), __calls: missed };
    c.hooks.changed();
  }
  const list = newest(calls);
  const lastMissed = list.find((r) => r.dir === 'missed');
  const banner = lastMissed
    ? h('div', { class: 'sp-banner' }, [
        h('p', { text: x({ ko: `${c.os.nameOf(lastMissed.who)}의 부재중 전화가 있습니다.`, en: `Missed call from ${c.os.nameOf(lastMissed.who)}.` }) }),
        h('button', { class: 'sp-pill', type: 'button', text: x(T('전화 걸기', 'Call back')), onclick: () => dialWho(c, lastMissed.who) }),
      ])
    : null;
  const groups = byDay(list).map(([day, rs]) =>
    group(
      c.os.dayLabel(day),
      rs.map((r) => callRow(c, r)),
    ),
  );
  return page(c, x(T('전화', 'Phone')), [banner, ...groups, list.length ? null : empty(T('통화 기록이 없습니다', 'No calls'))], { tabs: bar, big: true });
}

function callRow(c: AppCtx, r: CallRec): HTMLElement {
  const ic = r.dir === 'missed' ? ICONS.missed : r.dir === 'rejected' ? ICONS.rejected : r.dir === 'out' ? ICONS.out : ICONS.in;
  const kind = { in: T('수신', 'Incoming'), out: T('발신', 'Outgoing'), missed: T('부재중', 'Missed'), rejected: T('거절', 'Declined') }[r.dir];
  const dur = r.dur ? ` · ${Math.floor(r.dur / 60)}:${String(r.dur % 60).padStart(2, '0')}` : '';
  if (r.log) c.os.see(`call:${r.who}:${r.day}:${r.time}`, r);
  return row(c.os.nameOf(r.who), x(kind) + dur, c.os.timeLabel(r.time), () => dialWho(c, r.who), {
    lead: h('span', { class: `sp-calldir sp-calldir--${r.dir}`, html: ic }),
    cls: r.dir === 'missed' ? 'is-missed' : '',
  });
}

function dialWho(c: AppCtx, who: string): void {
  const k = c.os.contact(who);
  c.os.dial(k ? k.number : who, k?.id);
}

function keypad(c: AppCtx, bar: HTMLElement): HTMLElement {
  const show = h('div', { class: 'sp-dialnum', text: c.view.arg ?? '' });
  const match = h('div', { class: 'sp-dialmatch' });
  const update = (v: string) => {
    show.textContent = v;
    const k = c.data.contacts.find((ct) => ct.number.replace(/\D/g, '') === v.replace(/\D/g, '') && v.length > 2);
    const name = k?.name ?? c.hooks.known?.(v);
    match.textContent = name ? x(name) : '';
  };
  let val = c.view.arg ?? '';
  update(val);
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((k) =>
    h('button', {
      class: 'sp-dkey',
      type: 'button',
      text: k,
      onclick: () => {
        val = (val + k).slice(0, 16);
        audio.phoneKey('digit');
        update(val);
      },
    }),
  );
  const call = h('button', { class: 'sp-dcall', type: 'button', 'aria-label': 'call', html: ICONS.call, onclick: () => val && c.os.dial(val) });
  const del = h('button', {
    class: 'sp-ddel',
    type: 'button',
    text: '⌫',
    onclick: () => {
      val = val.slice(0, -1);
      update(val);
    },
  });
  return h('div', { class: 'sp-page sp-keypadpage' }, [h('div', { class: 'sp-dialtop' }, [show, match]), h('div', { class: 'sp-dkeys' }, keys), h('div', { class: 'sp-dfoot' }, [h('span'), call, del]), bar]);
}

// ================================================================ contacts

function initial(name: string): string {
  const ch = name.charCodeAt(0);
  if (ch >= 0xac00 && ch <= 0xd7a3) return 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'[Math.floor((ch - 0xac00) / 588)];
  return name.slice(0, 1).toUpperCase();
}

function contactList(c: AppCtx): HTMLElement[] {
  const list = [...c.data.contacts].sort((a, b) => x(a.name).localeCompare(x(b.name)));
  const favs = list.filter((k) => k.fav);
  const out: HTMLElement[] = [
    h('div', { class: 'sp-count', text: x({ ko: `전화번호가 저장된 연락처 ${list.length}개`, en: `${list.length} contacts with numbers` }) }),
    group(x(T('내 프로필', 'My profile')), [row(x(c.data.owner), c.data.device.number, null, null, { lead: avatar(x(c.data.owner), 180, c.data.ownerPhoto) })]),
  ];
  if (favs.length) out.push(group(x(T('즐겨찾기', 'Favourites')), favs.map((k) => contactRow(c, k))));
  const groups = new Map<string, Contact[]>();
  for (const k of list) groups.set(initial(x(k.name)), [...(groups.get(initial(x(k.name))) ?? []), k]);
  for (const [g, ks] of groups) out.push(group(g, ks.map((k) => contactRow(c, k))));
  return out;
}

function contactRow(c: AppCtx, k: Contact): HTMLElement {
  return row(x(k.name), k.sub ? x(k.sub) : null, null, () => c.os.open('contacts', 'person', k.id), { lead: avatar(x(k.name), hueOf(k.id), k.photo) });
}

function contactsApp(c: AppCtx): HTMLElement {
  if (c.view.page === 'person') {
    const k = c.os.contact(c.view.arg ?? '');
    if (!k) return page(c, '', [empty(T('연락처 없음', 'No contact'))]);
    const sms = c.data.threads.find((t) => t.members.includes(k.id));
    const chat = c.data.chats.find((t) => t.members.length === 1 && t.members[0] === k.id);
    return page(c, '', [
      h('div', { class: 'sp-person' }, [avatar(x(k.name), hueOf(k.id), k.photo), h('h3', { text: x(k.name) }), k.sub ? h('span', { class: 'sp-row-sub', text: x(k.sub) }) : null]),
      h('div', { class: 'sp-person-acts' }, [
        h('button', { class: 'sp-pill', type: 'button', text: x(T('전화', 'Call')), onclick: () => c.os.dial(k.number, k.id) }),
        sms ? h('button', { class: 'sp-pill', type: 'button', text: x(T('문자', 'Text')), onclick: () => c.os.open('messages', 'thread', sms.id) }) : null,
        chat ? h('button', { class: 'sp-pill', type: 'button', text: x(T('메신저', 'Chat')), onclick: () => c.os.open('messenger', 'chat', chat.id) }) : null,
      ]),
      group(null, [row(k.number, x(T('휴대전화', 'Mobile')), null, () => c.os.dial(k.number, k.id)), k.email ? row(k.email, x(T('이메일', 'Email')), null, null) : null].filter((e): e is HTMLElement => !!e)),
    ]);
  }
  return page(c, x(T('연락처', 'Contacts')), contactList(c), { big: true });
}

// ================================================================ messages (SMS) and messenger

function visible(c: AppCtx, t: Thread): Msg[] {
  return t.msgs.filter((m) => !m.deleted && c.os.shows(m)).map((m) => {
    const at = m.flag ? c.state.at?.[`${t.id}:${m.flag}`] : undefined;
    return at ? { ...m, time: at.time } : m;
  });
}

/** Everything in a chat in the order it came: by the clock, and within one minute by what had been sent before it. */
function inOrder(c: AppCtx, t: Thread): Msg[] {
  const nth = (m: Msg) => (m.flag ? (c.state.at?.[`${t.id}:${m.flag}`]?.n ?? 0) * 2 : -1);
  const all = [
    ...visible(c, t).map((m) => ({ m, n: nth(m) })),
    ...(c.state.sent ?? []).flatMap((s, i) => (s.thread === t.id ? [{ m: { from: 'me', text: { ko: s.text, en: s.text }, day: c.data.today, time: s.time, attach: s.attach } as Msg, n: i * 2 + 1 }] : [])),
  ];
  return all.sort((a, b) => (a.m.day + a.m.time).localeCompare(b.m.day + b.m.time) || a.n - b.n).map((e) => e.m);
}

/** Set when the gallery's send button opens the thread: its send sheet comes up at once. */
let openSendSheet = false;

/** What Aaron writes by himself once the photos have gone: the redrawn chat types it into its bar and sends it. */
let autoLine: { thread: string; text: string } | null = null;

/** Puts a message of his into a chat. */
function put(c: AppCtx, thread: string, text: string): void {
  c.state.sent = [...(c.state.sent ?? []), { thread, text, time: c.hooks.clock() }];
  c.hooks.changed();
  audio.phoneUi('send');
}

/**
 * The send sheet (the + of the bar): the photos the story wants sent (Aaron's scene photos to David), and a send
 * button. Nothing is sent until it is pressed; then the photos are in the thread, the game hears of it once, and his
 * own line follows by itself (2027-01-02, user: nothing to choose here).
 */
function sendSheet(c: AppCtx, close: () => void): HTMLElement | null {
  const ob = c.hooks.outbox?.();
  if (!ob || ob.thread !== c.view.arg) return null;
  const who = c.os.nameOf(ob.to);
  const shots = ob.photos.map((id) => c.os.photos().find((p) => p.id === id)).filter((p): p is Photo => !!p);
  const ready = !ob.done && !ob.why && shots.length > 0;
  const send = () => {
    const time = c.hooks.clock();
    c.state.sent = [...(c.state.sent ?? []), ...shots.map((p) => ({ thread: ob.thread, text: '', time, attach: p.id }))];
    c.hooks.changed();
    audio.phoneUi('send');
    c.hooks.sentPhotos?.(ob.to, shots.map((p) => p.id));
    close();
    autoLine = { thread: ob.thread, text: x(ob.line) };
    c.os.refresh();
    c.os.toEnd();
  };
  const note = ob.done
    ? T('현장 사진을 이미 보냈습니다.', 'The scene photos have been sent.')
    : (ob.why ?? (shots.length ? { ko: `현장 사진 ${shots.length}장을 ${who}에게 보냅니다.`, en: `Send ${shots.length} scene photo${shots.length > 1 ? 's' : ''} to ${who}.` } : T('보낼 현장 사진이 없습니다.', 'No scene photos to send.')));
  return h('div', { class: 'sp-banner sp-sendsheet' }, [
    shots.length && !ob.done ? h('div', { class: 'sp-sendsheet-thumbs' }, shots.slice(0, 8).map((p) => h('img', { src: p.src, alt: '' }))) : null,
    h('p', { text: x(note) }),
    h('div', { class: 'sp-sendsheet-btns' }, [
      ready ? h('button', { class: 'sp-pill sp-pill--go', type: 'button', text: x(T('보내기', 'Send')), onclick: send }) : null,
      h('button', { class: 'sp-pill', type: 'button', text: x(ready ? T('취소', 'Cancel') : T('닫기', 'Close')), onclick: close }),
    ]),
  ]);
}

/** The answers he can choose from in this chat (the bar's field): the chosen one is typed, and goes. */
function answerSheet(c: AppCtx, close: () => void, write: (text: string) => Promise<boolean>): HTMLElement | null {
  const thread = c.view.arg ?? '';
  const answers = c.hooks.replies?.(thread) ?? [];
  if (!answers.length) return null;
  const answer = async (id: string, line: string) => {
    close();
    if (!(await write(line))) return; // he left the chat with it half written: nothing went
    put(c, thread, line);
    c.hooks.replied?.(thread, id);
    c.os.refresh();
    c.os.toEnd();
  };
  return h('div', { class: 'sp-banner sp-sendsheet' }, [
    h('p', { text: x(T('보낼 말을 고르세요.', 'Choose what to send.')) }),
    h('div', { class: 'sp-sendsheet-lines' }, answers.map((a) => h('button', { class: 'sp-sendline', type: 'button', text: x(a.text), onclick: () => void answer(a.id, x(a.text)) }))),
    h('div', { class: 'sp-sendsheet-btns' }, [h('button', { class: 'sp-pill', type: 'button', text: x(T('취소', 'Cancel')), onclick: close })]),
  ]);
}

/** Incoming messages not read yet: nothing before the owner's own last reply, nothing opened since. */
function unreadIn(c: AppCtx, t: Thread): number {
  const all = inOrder(c, t);
  const ms = all.filter((m) => m.from !== 'me');
  const lastMine = all.map((m) => m.from).lastIndexOf('me');
  const afterMine = all.slice(lastMine + 1).filter((m) => m.from !== 'me').length;
  return Math.max(0, Math.min(afterMine, ms.length - (c.state.read?.[t.id] ?? 0)));
}

function threadTitle(c: AppCtx, t: Thread): string {
  return t.title ? x(t.title) : t.members.map((m) => c.os.nameOf(m)).join(', ');
}

function lastOf(c: AppCtx, t: Thread): Msg | undefined {
  return inOrder(c, t).pop();
}

function threadList(c: AppCtx, list: Thread[], app: 'messages' | 'messenger'): HTMLElement[] {
  const sorted = [...list].filter((t) => lastOf(c, t)).sort((a, b) => {
    const la = lastOf(c, a)!;
    const lb = lastOf(c, b)!;
    return (lb.day + lb.time).localeCompare(la.day + la.time);
  });
  if (!sorted.length) return [empty(T('대화가 없습니다', 'No conversations'))];
  return [
    h(
      'div',
      { class: 'sp-card sp-card--threads' },
      sorted.map((t) => {
        const last = lastOf(c, t)!;
        const n = unreadIn(c, t);
        const name = threadTitle(c, t);
        const preview = last.attach && !x(last.text) ? x(T('사진', 'Photo')) : x(last.text);
        return h('button', { class: `sp-thread${app === 'messenger' ? ' sp-thread--mg' : ''}`, type: 'button', onclick: () => c.os.open(app, app === 'messages' ? 'thread' : 'chat', t.id) }, [
          app === 'messenger'
            ? mgAvatar(name, t.id, t.members.length > 1, photoOf(c, t.members[0]))
            : avatar(t.members.length > 1 ? '#' : name, hueOf(t.id), t.members.length > 1 ? undefined : photoOf(c, t.members[0])),
          // Relay names a group without its head count (a Korean chat-app habit); the sender leads the preview instead
          h('div', { class: 'sp-row-main' }, [
            h('b', { text: name + (app === 'messages' && t.members.length > 1 ? `  ${t.members.length + 1}` : '') }),
            h('span', { class: 'sp-row-sub sp-clip2', text: (app === 'messenger' && t.members.length > 1 && last.from !== 'me' ? `${c.os.nameOf(last.from).split(' ')[0]}: ` : app === 'messenger' && last.from === 'me' ? x(T('나: ', 'You: ')) : '') + preview }),
          ]),
          h('div', { class: 'sp-thread-meta' }, [h('span', { text: last.day === c.data.today ? c.os.timeLabel(last.time) : c.os.dayLabel(last.day, false) }), n ? h('b', { class: 'sp-badge sp-badge--in', text: String(n) }) : null]),
        ]);
      }),
    ),
  ];
}

/** A conversation: date separators, bubbles, attachments, the read state, and a box to write in. */
function conversation(c: AppCtx, t: Thread, app: 'messages' | 'messenger'): HTMLElement {
  const msgs = inOrder(c, t);
  const incoming = msgs.filter((m) => m.from !== 'me').length;
  if ((c.state.read?.[t.id] ?? 0) < incoming) {
    c.state.read = { ...(c.state.read ?? {}), [t.id]: incoming };
    c.hooks.changed();
  }
  c.os.see(`${app}:${t.id}`);
  const group1 = t.members.length > 1;
  const out: HTMLElement[] = [];
  let day = '';
  let prev = '';
  const lastMine = [...msgs].reverse().find((m) => m.from === 'me');
  const relay = app === 'messenger';
  for (const [i, m] of msgs.entries()) {
    const next = msgs[i + 1];
    // the last message of one sender's run on one day: Relay puts the avatar and the time there
    const runEnd = !next || next.from !== m.from || next.day !== m.day;
    if (m.day !== day) {
      day = m.day;
      prev = '';
      out.push(h('div', { class: 'sp-daysep' }, [relay ? h('span', { class: 'sp-daypill', text: fullDay(m.day) }) : h('span', { text: c.os.dayLabel(m.day) })]));
    }
    c.os.see(`msg:${t.id}:${m.day}${m.time}`, m);
    const mine = m.from === 'me';
    const photo = m.attach ? c.os.photos().find((p) => p.id === m.attach) : undefined;
    const bubble = h('div', { class: 'sp-bubble' }, [
      photo ? h('button', { class: 'sp-attach', type: 'button', onclick: () => c.os.open('gallery', 'view', photo.id) }, [h('img', { src: photo.src, alt: '' })]) : null,
      x(m.text) ? h('p', { text: x(m.text) }) : null,
      c.os.evidenceButton(m),
    ]);
    if (relay) {
      // Relay: no unread counts beside bubbles; under the last own message 'Delivered' (someone has not read it,
      // the data's `unread`) or 'Read'. The time goes under each run, not beside every bubble.
      const receipt = mine && m === lastMine ? (m.unread ? x(T('전송됨', 'Delivered')) : x(T('읽음', 'Read'))) : '';
      const foot = runEnd || receipt ? [runEnd ? c.os.timeLabel(m.time) : '', receipt].filter(Boolean).join(' · ') : '';
      out.push(
        h('div', { class: `sp-msg ${mine ? 'is-me' : 'is-them'}${!mine ? (runEnd ? ' has-av' : ' no-av') : ''}${runEnd ? ' is-runend' : ''}` }, [
          !mine && group1 && prev !== m.from ? h('div', { class: 'sp-msg-from', text: c.os.nameOf(m.from) }) : null,
          h('div', { class: 'sp-msg-line' }, [!mine && runEnd ? mgAvatar(c.os.nameOf(m.from), m.from, false, photoOf(c, m.from)) : null, bubble]),
          foot ? h('div', { class: `sp-msg-foot${receipt ? ' is-receipt' : ''}`, text: foot }) : null,
        ]),
      );
      prev = m.from;
      continue;
    }
    out.push(
      h('div', { class: `sp-msg ${mine ? 'is-me' : 'is-them'}` }, [
        !mine && group1 && prev !== m.from ? h('div', { class: 'sp-msg-from', text: c.os.nameOf(m.from) }) : null,
        h('div', { class: 'sp-msg-line' }, [bubble, h('div', { class: 'sp-msg-meta' }, [h('span', { text: c.os.timeLabel(m.time) })])]),
      ]),
    );
    prev = m.from;
  }
  if (c.hooks.typing?.(t.id))
    out.push(
      h('div', { class: 'sp-msg is-them has-av is-runend sp-typing' }, [
        h('div', { class: 'sp-msg-line' }, [relay ? mgAvatar(c.os.nameOf(t.members[0]), t.members[0], false, photoOf(c, t.members[0])) : null, h('div', { class: 'sp-bubble' }, [h('i'), h('i'), h('i')])]),
        h('div', { class: 'sp-msg-foot', text: x(T('메시지 입력 중…', 'Typing…')) }),
      ]),
    );
  const field = h('input', { class: 'sp-input', type: 'text', placeholder: x(app === 'messages' ? T('메시지 입력', 'Text message') : T('메시지 보내기', 'Message')), maxlength: '120' }) as HTMLInputElement;
  // What may be sent from here (2026-12-15, user spec: nothing the story does not need). Only Aaron's phone has an
  // outbox; on it the one real send is the scene photos to David, through + and its sheet; the field offers his answers to choose from. Free text is not sent
  // anywhere (nobody answers it and the story never reads it): the field stays as a phone's bar, and a tap on it only offers the messages. The
  // victim's phone is evidence: read only, no compose bar at all. Texts typed in older saves still show (inOrder).
  const ownPhone = !!c.hooks.outbox;
  const ob = c.hooks.outbox?.();
  const photosHere = !!ob && ob.thread === t.id && !ob.done;
  field.readOnly = true;
  const canAnswer = !!c.hooks.replies?.(t.id).length;
  field.disabled = !canAnswer && !photosHere;
  field.placeholder = x(canAnswer ? T('눌러서 답장 고르기', 'Tap to choose a reply') : photosHere ? T('+를 눌러 현장 사진 보내기', 'Tap + to send the scene photos') : T('보낼 메시지 없음', 'Nothing to send'));
  const send = () => {
    if (field.disabled || field.classList.contains('is-writing')) return;
    audio.phoneUi('tab');
    showSheet(canAnswer);
  };
  field.addEventListener('click', send);
  field.addEventListener('sp-submit', send);
  /** The chosen message goes into the bar letter by letter; false if the chat was left before its end. */
  const write = async (text: string): Promise<boolean> => {
    field.classList.add('is-writing');
    const step = Math.min(70, 1400 / text.length);
    for (let i = 1; i <= text.length; i++) {
      field.value = text.slice(0, i);
      field.scrollLeft = field.scrollWidth;
      if (i === 1) field.dispatchEvent(new Event('input')); // the mic turns into the send arrow
      await new Promise((r) => setTimeout(r, step));
      if (!field.isConnected) return false;
    }
    await new Promise((r) => setTimeout(r, 260));
    return field.isConnected;
  };
  let box: HTMLElement;
  if (app === 'messenger') {
    // Relay's bar: + (attach), the field in a pill, and a mic that turns into send while there is text
    const right = h('button', { class: 'sp-mg-in-btn sp-mg-in-hash', type: 'button', 'aria-label': 'send', html: ICONS.mic, onclick: () => (canAnswer ? send() : audio.phoneUi('tab')) });
    field.addEventListener('input', () => {
      const on = field.value.trim().length > 0;
      right.classList.toggle('is-send', on);
      right.innerHTML = on ? ICONS.send : ICONS.mic;
    });
    // +: the photos the story wants sent in this thread (Aaron's scene photos to David); elsewhere only a touch
    const plus = () => {
      const ob = c.hooks.outbox?.();
      audio.phoneUi('tab');
      if (!ob || ob.thread !== t.id || field.classList.contains('is-writing')) return;
      showSheet();
    };
    box = h('div', { class: 'sp-mg-compose' }, [
      h('button', { class: `sp-mg-in-btn sp-mg-in-plus${photosHere ? ' is-ready' : ''}`, type: 'button', 'aria-label': 'attach', html: ICONS.plus, onclick: plus }),
      field,
      h('button', { class: 'sp-mg-in-btn sp-mg-in-emoji', type: 'button', 'aria-label': 'camera', html: ICONS.cam, onclick: () => c.os.open('camera') }),
      right,
    ]);
  } else {
    // like a real text-message bar: gallery, camera and + on the left, the field with a sticker button inside,
    // and a round voice button that becomes send while there is text. The gallery and camera open those apps;
    // +, sticker and voice only answer the touch (nothing to attach or record at a crime scene).
    const tap = () => audio.phoneUi('tab');
    const tool = (icon: string, label: string, onclick: () => void) =>
      h('button', { class: 'sp-sms-tool', type: 'button', 'aria-label': label, html: icon, onclick });
    const voice = h('button', { class: 'sp-sms-voice', type: 'button', 'aria-label': 'voice', html: ICONS.wave, onclick: () => (field.value.trim() ? send() : tap()) });
    field.addEventListener('input', () => {
      const on = field.value.trim().length > 0;
      voice.classList.toggle('is-send', on);
      voice.innerHTML = on ? ICONS.send : ICONS.wave;
      voice.setAttribute('aria-label', on ? 'send' : 'voice');
    });
    box = h('div', { class: 'sp-compose sp-sms-compose' }, [
      tool(ICONS.picture, 'gallery', () => c.os.open('gallery')),
      tool(ICONS.cam, 'camera', () => c.os.open('camera')),
      tool(ICONS.plus, 'attach', tap),
      h('div', { class: 'sp-sms-field' }, [field, h('button', { class: 'sp-sms-sticker', type: 'button', 'aria-label': 'sticker', html: ICONS.sticker, onclick: tap })]),
      voice,
    ]);
  }
  if (!ownPhone) box = h('div', { class: 'sp-readonly', text: x(T('피해자의 휴대폰 — 읽기만 한다 (증거 보존)', "The victim's phone — read only (evidence)")) });
  const title = threadTitle(c, t);
  const el = page(c, title, out, {
    cls: `sp-convo sp-convo--${app}`,
    actions: app === 'messenger' ? [iconBtn(ICONS.call, x(T('통화', 'Call')), () => {}), iconBtn(ICONS.menu, x(T('정보', 'Details')), () => {})] : undefined,
  });
  el.append(box);
  let sheet: HTMLElement | null = null;
  function showSheet(answer = false): void {
    sheet?.remove();
    const close = () => {
      sheet?.remove();
      sheet = null;
    };
    sheet = answer ? answerSheet(c, close, write) : sendSheet(c, close);
    if (!sheet) return;
    el.append(sheet);
    sheet.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }); // the keyboard is on the messages at once
  }
  if (openSendSheet && c.hooks.outbox?.()?.thread === t.id) showSheet();
  openSendSheet = false;
  const line = autoLine?.thread === t.id ? autoLine.text : null;
  if (line) {
    autoLine = null;
    // it goes even if he puts the phone away while writing it
    requestAnimationFrame(() => void write(line).then((here) => {
      put(c, t.id, line);
      if (!here) return;
      c.os.refresh();
      c.os.toEnd();
    }));
  }
  requestAnimationFrame(() => {
    const sc = el.querySelector('.sp-scroll');
    if (sc) sc.scrollTop = sc.scrollHeight;
  });
  return el;
}

function messagesApp(c: AppCtx): HTMLElement {
  const p = c.view.page;
  if (p === 'thread') {
    const t = c.data.threads.find((th) => th.id === c.view.arg);
    return t ? conversation(c, t, 'messages') : page(c, '', [empty(T('대화 없음', 'Not found'))]);
  }
  if (p === 'trash') {
    const del = c.data.threads.flatMap((t) => t.msgs.filter((m) => m.deleted && c.os.shows(m)).map((m) => ({ t, m })));
    return page(c, x(T('휴지통', 'Trash')), [
      h('p', { class: 'sp-note', text: x(T('삭제한 메시지는 30일 동안 보관된 뒤 영구 삭제됩니다.', 'Deleted messages are kept for 30 days.')) }),
      ...del.map(({ t, m }) => {
        c.os.see(`trash:${t.id}:${m.day}${m.time}`, m);
        return h('div', { class: 'sp-card sp-trash' }, [
          h('div', { class: 'sp-row-sub', text: `${m.from === 'me' ? x(T('보낼 메시지 → ', 'Draft to ')) : ''}${threadTitle(c, t)} · ${c.os.dayLabel(m.day, false)} ${c.os.timeLabel(m.time)}` }),
          h('p', { class: 'sp-text', text: x(m.text) }),
          c.os.evidenceButton(m),
        ]);
      }),
      del.length ? null : empty(T('휴지통이 비어 있습니다', 'Trash is empty')),
    ]);
  }
  const tab = p === 'main' ? 'all' : p;
  const list = c.data.threads.filter((t) => (tab === 'all' ? true : tab === 'promo' ? t.promo : !t.promo));
  return page(c, x(T('메시지', 'Messages')), [chips(c, [['all', T('전체', 'All')], ['personal', T('개인', 'Personal')], ['promo', T('프로모션', 'Promotions')]], tab), ...threadList(c, list, 'messages')], {
    big: true,
    actions: [iconBtn(ICONS.trash, x(T('휴지통', 'Trash')), () => c.os.open('messages', 'trash'))],
  });
}

/** Relay (the messenger): three tabs at the bottom, Chats · People · Settings, a pill filter on the chats. Page ids stay main / friends / more. */
function messengerShell(c: AppCtx, tab: 'friends' | 'chats' | 'more', title: string, actions: HTMLElement[], body: (HTMLElement | null)[]): HTMLElement {
  const unread = c.data.chats.reduce((n, t) => n + unreadIn(c, t), 0);
  const navBtn = (id: 'friends' | 'chats' | 'more', svg: string, label: Tx, badge = 0) =>
    h('button', { class: `sp-mg-tab${tab === id ? ' is-on' : ''}`, type: 'button', 'aria-label': x(label), onclick: () => c.os.swap(id === 'chats' ? 'main' : id) }, [
      h('span', { class: 'sp-mg-tab-ico', html: svg }),
      h('span', { class: 'sp-mg-tab-label', text: x(label) }),
      badge ? h('b', { class: 'sp-mg-badge', text: badge > 99 ? '99+' : String(badge) }) : null,
    ]);
  return h('div', { class: 'sp-page sp-mg' }, [
    h('div', { class: 'sp-mg-head' }, [h('h2', { text: title }), h('div', { class: 'sp-actions' }, actions)]),
    h('div', { class: 'sp-scroll sp-mg-scroll' }, body),
    h('div', { class: 'sp-mg-nav' }, [navBtn('chats', ICONS.chat, T('채팅', 'Chats'), unread), navBtn('friends', ICONS.person, T('사람', 'People')), navBtn('more', ICONS.gear, T('설정', 'Settings'))]),
  ]);
}

/** The picture of a contact id ('me' is the owner), if the phone has one. */
function photoOf(c: AppCtx, id: string): string | undefined {
  return id === 'me' ? c.data.ownerPhoto : c.data.contacts.find((k) => k.id === id)?.photo;
}

/** A round profile picture (Relay); groups get two overlapping circles. */
function mgAvatar(name: string, id: string, group = false, photo?: string): HTMLElement {
  // their own picture where the phone has one (2026-12-21); otherwise the first letter on a tinted square
  if (photo && !group) return h('span', { class: 'sp-mg-av', style: { backgroundImage: `url(${photo})`, backgroundSize: 'cover', backgroundPosition: 'center' } });
  return h('span', { class: `sp-mg-av${group ? ' is-group' : ''}`, style: { filter: `hue-rotate(${hueOf(id)}deg)` }, text: group ? '' : name.slice(0, 1) }, group ? [h('i'), h('i')] : []);
}

function mgFriends(c: AppCtx): HTMLElement {
  const list = [...c.data.contacts].filter((k) => !/^\d/.test(k.number) || k.number.startsWith('010')).sort((a, b) => x(a.name).localeCompare(x(b.name)));
  const favs = list.filter((k) => k.fav);
  const one = (k: Contact) => {
    const chat = c.data.chats.find((t) => t.members.length === 1 && t.members[0] === k.id);
    return h('button', { class: 'sp-mg-friend', type: 'button', onclick: () => (chat ? c.os.open('messenger', 'chat', chat.id) : c.os.open('contacts', 'person', k.id)) }, [
      mgAvatar(x(k.name), k.id, false, k.photo),
      h('div', { class: 'sp-row-main' }, [h('b', { text: x(k.name) }), k.sub ? h('span', { class: 'sp-row-sub', text: x(k.sub) }) : null]),
    ]);
  };
  const section = (title: string, rows: HTMLElement[]) => h('div', { class: 'sp-mg-sec' }, [h('div', { class: 'sp-mg-sec-title', text: title }), ...rows]);
  return messengerShell(c, 'friends', x(T('사람', 'People')), [iconBtn(ICONS.search, x(T('검색', 'Search')), () => {}), iconBtn(ICONS.person_add, x(T('연락처 추가', 'Add contact')), () => {})], [
    h('div', { class: 'sp-mg-me' }, [mgAvatar(x(c.data.owner), 'me', false, c.data.ownerPhoto), h('div', { class: 'sp-row-main' }, [h('b', { text: x(c.data.owner) }), h('span', { class: 'sp-row-sub', text: c.data.device.number })])]),
    favs.length ? section(x({ ko: `즐겨찾기 ${favs.length}`, en: `Favorites ${favs.length}` }), favs.map(one)) : null,
    section(x({ ko: `연락처 ${list.length}`, en: `Contacts ${list.length}` }), list.map(one)),
  ]);
}

function mgChats(c: AppCtx, filter: 'all' | 'unread'): HTMLElement {
  const unread = c.data.chats.reduce((n, t) => n + unreadIn(c, t), 0);
  const list = filter === 'unread' ? c.data.chats.filter((t) => unreadIn(c, t) > 0) : c.data.chats;
  const pills = h('div', { class: 'sp-mg-pills' }, [
    h('button', { class: `sp-mg-pill${filter === 'all' ? ' is-on' : ''}`, type: 'button', text: x(T('전체', 'All')), onclick: () => c.os.swap('main') }),
    h('button', { class: `sp-mg-pill${filter === 'unread' ? ' is-on' : ''}`, type: 'button', onclick: () => c.os.swap('unread') }, [
      h('span', { text: x(T('안읽음', 'Unread')) }),
      unread ? h('b', { class: 'sp-mg-badge sp-mg-badge--inline', text: String(unread) }) : null,
    ]),
  ]);
  return messengerShell(c, 'chats', x(T('채팅', 'Chats')), [iconBtn(ICONS.search, x(T('검색', 'Search')), () => {}), iconBtn(ICONS.chat_add, x(T('새 채팅', 'New chat')), () => {})], [
    pills,
    ...threadList(c, list, 'messenger'),
  ]);
}

function mgMore(c: AppCtx): HTMLElement {
  return messengerShell(c, 'more', x(T('설정', 'Settings')), [], [
    h('div', { class: 'sp-mg-me sp-mg-me--card' }, [mgAvatar(x(c.data.owner), 'me', false, c.data.ownerPhoto), h('div', { class: 'sp-row-main' }, [h('b', { text: x(c.data.owner) }), h('span', { class: 'sp-row-sub', text: c.data.device.number })])]),
    group(null, [
      row(x(T('알림', 'Notifications')), x(T('켜짐 · 무음 시간 없음', 'On · no quiet hours')), null, null),
      row(x(T('채팅 백업', 'Chat backup')), x(T('마지막 백업 2월 9일', 'Last backup Feb 9')), null, null),
      row(x(T('저장 공간', 'Storage')), x(T('채팅 사진 1.2GB', 'Chat photos 1.2 GB')), null, null),
    ]),
  ]);
}

function messengerApp(c: AppCtx): HTMLElement {
  const p = c.view.page;
  if (p === 'chat') {
    const t = c.data.chats.find((th) => th.id === c.view.arg);
    return t ? conversation(c, t, 'messenger') : page(c, '', [empty(T('대화 없음', 'Not found'))]);
  }
  if (p === 'friends') return mgFriends(c);
  if (p === 'more') return mgMore(c);
  return mgChats(c, p === 'unread' ? 'unread' : 'all');
}

// ================================================================ mail

function mailApp(c: AppCtx): HTMLElement {
  if (c.view.page === 'read') {
    const m = c.data.mail.find((e) => e.id === c.view.arg);
    if (!m) return page(c, '', [empty(T('메일 없음', 'Not found'))]);
    c.os.see(`mail:${m.id}`, m);
    return page(c, '', [
      h('h3', { class: 'sp-mail-subj', text: x(m.subject) }),
      row(x(m.from), m.addr, `${c.os.dayLabel(m.day, false)} ${c.os.timeLabel(m.time)}`, null, { lead: avatar(x(m.from), hueOf(m.addr)) }),
      h('div', { class: 'sp-mail-body' }, para(m.body)),
      c.os.evidenceButton(m),
    ]);
  }
  const f = c.view.page === 'main' ? 'inbox' : c.view.page;
  const list = newest(c.data.mail.filter((m) => m.folder === f && c.os.shows(m)));
  return page(
    c,
    x(T('메일', 'Mail')),
    [
      chips(c, [['inbox', T('받은편지함', 'Inbox')], ['sent', T('보낸편지함', 'Sent')], ['spam', T('스팸', 'Spam')]], f),
      list.length
        ? h(
            'div',
            { class: 'sp-card' },
            list.map((m) => row(x(m.from), x(m.subject), c.os.dayLabel(m.day, false), () => c.os.open('mail', 'read', m.id), { dot: !c.os.seen(`mail:${m.id}`) && f === 'inbox' })),
          )
        : empty(T('메일이 없습니다', 'No mail')),
    ],
    { big: true },
  );
}

// ================================================================ internet / chrome

/**
 * The phone maker's own browser (인터넷): a different site and a different layout from WEB. Address bar on top,
 * the phone maker's portal name, square quick-access tiles, the records as a list, articles as plain rows, and a
 * toolbar along the bottom (back · forward · home · bookmarks · tabs · menu), as on that kind of browser.
 */
function internetStart(
  c: AppCtx,
  b: BrowserData,
  urlBar: (text: string, focus?: boolean) => HTMLElement,
  openPage: (id: string) => void,
  focus: boolean,
): HTMLElement {
  const tap = () => audio.phoneUi('tab');
  const host = (url: string) => url.replace(/^https?:\/\//, '').split('/')[0];
  const marks = b.bookmarks.slice(0, 8).map((id) => b.pages.find((p) => p.id === id)).filter((pg): pg is NonNullable<typeof pg> => !!pg);
  const reads = b.pages.filter((pg) => !b.bookmarks.includes(pg.id)).slice(0, 4);
  const tabsOpen = Math.max(1, Math.min(99, new Set(b.history.filter((v) => c.os.shows(v)).map((v) => v.page)).size));
  const bar = urlBar('', focus);
  bar.classList.add('sp-inet-bar');
  bar.append(h('button', { class: 'sp-ntp-ic', type: 'button', 'aria-label': 'voice search', html: ICONS.mic, onclick: tap }));
  const tool = (icon: string, label: string, onclick: () => void, text?: string) =>
    h('button', { class: `sp-inet-tool${text ? ' sp-inet-count' : ''}`, type: 'button', 'aria-label': label, html: text ? '' : icon, text, onclick });
  return h('div', { class: 'sp-page sp-inet' }, [
    h('div', { class: 'sp-inet-head' }, [bar]),
    h('div', { class: 'sp-scroll' }, [
      h('div', { class: 'sp-inet-portal' }, [h('b', { text: 'Lakeline' }), h('span', { text: x(T('인터넷', 'Internet')) })]),
      h('div', { class: 'sp-inet-label', text: x(T('빠른 실행', 'Quick access')) }),
      h(
        'div',
        { class: 'sp-inet-tiles' },
        [
          ...marks.map((pg) =>
            h('button', { class: 'sp-inet-tile', type: 'button', onclick: () => openPage(pg.id) }, [
              h('span', { class: 'sp-inet-tile-ic', text: host(pg.url).slice(0, 1).toUpperCase() }),
              h('span', { class: 'sp-inet-tile-name', text: x(pg.title) }),
            ]),
          ),
          h('button', { class: 'sp-inet-tile is-add', type: 'button', onclick: tap }, [h('span', { class: 'sp-inet-tile-ic', html: ICONS.plus }), h('span', { class: 'sp-inet-tile-name', text: x(T('추가', 'Add')) })]),
        ],
      ),
      h('div', { class: 'sp-card' }, [
        row(x(T('방문 기록', 'History')), null, '›', () => c.os.open('internet', 'history')),
        row(x(T('북마크', 'Bookmarks')), null, '›', () => c.os.open('internet', 'bookmarks')),
        b.searches.length ? row(x(T('검색 기록', 'Search history')), null, '›', () => c.os.open('internet', 'searches')) : null,
      ].filter((e): e is HTMLElement => !!e)),
      reads.length ? h('div', { class: 'sp-inet-label', text: x(T('읽을거리', 'To read')) }) : null,
      reads.length ? h('div', { class: 'sp-card' }, reads.map((pg) => row(x(pg.title), host(pg.url), null, () => openPage(pg.id)))) : null,
    ]),
    h('div', { class: 'sp-inet-toolbar' }, [
      tool(ICONS.back, 'back', () => c.os.back()),
      tool(ICONS.chevron, 'forward', tap),
      tool(ICONS.house, 'home', tap),
      tool(ICONS.star, x(T('북마크', 'Bookmarks')), () => c.os.open('internet', 'bookmarks')),
      tool('', 'tabs', () => c.os.open('internet', 'history'), String(tabsOpen)),
      tool(ICONS.menu, 'menu', () => c.os.open('internet', 'history')),
    ]),
  ]);
}

function browserApp(c: AppCtx, which: 'internet' | 'chrome'): HTMLElement {
  const b: BrowserData = c.data[which];
  const name = which === 'chrome' ? x(T('WEB', 'WEB')) : x(T('인터넷', 'Internet'));
  const urlBar = (text: string, focus = false) => {
    const f = h('input', { class: 'sp-url', type: 'text', value: text, placeholder: x(T('검색어 또는 URL 입력', 'Search or type URL')) }) as HTMLInputElement;
    const go = () => {
      const q = f.value.trim();
      if (q) c.os.open(which, 'results', q);
    };
    f.addEventListener('sp-submit', go);
    f.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        go();
      }
      e.stopPropagation();
    });
    if (focus) requestAnimationFrame(() => f.focus({ preventScroll: true }));
    return h('div', { class: 'sp-urlbar' }, [h('span', { class: 'sp-url-ic', html: ICONS.search }), f]);
  };
  const pageById = (id: string) => b.pages.find((p) => p.id === id);
  const openPage = (id: string) => c.os.open(which, 'page', id);
  const p = c.view.page;
  if (p === 'page') {
    const pg = pageById(c.view.arg ?? '');
    if (!pg) return page(c, name, [empty(T('페이지를 열 수 없습니다', 'Cannot open page'))]);
    c.os.see(`${which}:page:${pg.id}`, pg);
    return h('div', { class: 'sp-page sp-web' }, [
      h('div', { class: 'sp-head' }, [h('button', { class: 'sp-head-back', type: 'button', html: ICONS.back, onclick: () => c.os.back() }), h('span', { class: 'sp-weburl', text: pg.url })]),
      h('div', { class: 'sp-scroll' }, [h('h3', { class: 'sp-webtitle', text: x(pg.title) }), ...para(pg.body), c.os.evidenceButton(pg)]),
    ]);
  }
  if (p === 'results') {
    const q = (c.view.arg ?? '').toLowerCase();
    const hits = b.pages.filter((pg) => (x(pg.title) + ' ' + x(pg.body) + ' ' + pg.url).toLowerCase().includes(q));
    return page(c, name, [
      urlBar(c.view.arg ?? ''),
      h('div', { class: 'sp-count', text: x({ ko: `"${c.view.arg}" 검색 결과`, en: `Results for "${c.view.arg}"` }) }),
      hits.length ? h('div', { class: 'sp-card' }, hits.map((pg) => row(x(pg.title), pg.url, null, () => openPage(pg.id)))) : empty(T('저장된 페이지 중 일치하는 결과가 없습니다. (오프라인)', 'No match in saved pages. (offline)')),
    ]);
  }
  if (p === 'history') {
    const vs = newest(b.history.filter((v) => c.os.shows(v)));
    return page(c, x(T('방문 기록', 'History')), byDay(vs).map(([day, list]) => group(c.os.dayLabel(day), list.map((v) => {
      const pg = pageById(v.page);
      if (v.log) c.os.see(`${which}:visit:${v.page}:${v.day}${v.time}`, v);
      return row(pg ? x(pg.title) : v.page, pg?.url ?? '', c.os.timeLabel(v.time), () => openPage(v.page));
    }))));
  }
  if (p === 'bookmarks') {
    return page(c, x(T('북마크', 'Bookmarks')), [
      h('div', { class: 'sp-card' }, b.bookmarks.map((id) => pageById(id)).filter((pg): pg is NonNullable<typeof pg> => !!pg).map((pg) => row(x(pg.title), pg.url, null, () => openPage(pg.id)))),
    ]);
  }
  if (p === 'searches') {
    const ss = newest(b.searches.filter((s) => c.os.shows(s)));
    return page(c, x(T('검색 기록', 'Search history')), byDay(ss).map(([day, list]) => group(c.os.dayLabel(day), list.map((s) => {
      c.os.see(`${which}:search:${x(s.q)}`, s);
      return h('div', { class: 'sp-row sp-row--search' }, [
        h('span', { class: 'sp-url-ic', html: ICONS.search }),
        h('button', { class: 'sp-row-main sp-linkish', type: 'button', onclick: () => c.os.open(which, 'results', x(s.q)) }, [h('b', { text: x(s.q) }), h('span', { class: 'sp-row-sub', text: c.os.timeLabel(s.time) })]),
        c.os.evidenceButton(s),
      ]);
    }))));
  }
  if (which === 'internet') return internetStart(c, b, urlBar, openPage, p === 'search');
  // WEB's start page, laid out like a phone browser's new tab: home · profile · tab count · menu on top, the search
  // service's name, a round search bar (mic, lens), two big buttons, the shortcut tiles, then a news feed.
  // The search service is the game's own ("seek"), not a real brand. History and search history stay one tap
  // away (they hold clues): they are the two big buttons, and the menu opens the bookmarks.
  const tap = () => audio.phoneUi('tab');
  const marks = b.bookmarks.slice(0, 7).map((id) => pageById(id)).filter((pg): pg is NonNullable<typeof pg> => !!pg);
  const host = (url: string) => url.replace(/^https?:\/\//, '').split('/')[0];
  const tabsOpen = Math.max(1, Math.min(99, new Set(b.history.filter((v) => c.os.shows(v)).map((v) => v.page)).size));
  const search = urlBar('', p === 'search');
  search.classList.add('sp-ntp-search');
  search.querySelector('.sp-url')?.setAttribute('placeholder', x(T('seek 검색 또는 URL 입력', 'Search seek or type URL')));
  search.append(
    h('button', { class: 'sp-ntp-ic', type: 'button', 'aria-label': 'voice search', html: ICONS.mic, onclick: tap }),
    h('button', { class: 'sp-ntp-ic', type: 'button', 'aria-label': 'lens', html: ICONS.lens, onclick: tap }),
  );
  const big = (icon: string, label: Tx, onclick: () => void) =>
    h('button', { class: 'sp-ntp-pill', type: 'button', onclick }, [h('span', { class: 'sp-ntp-pill-ic', html: icon }), h('span', { text: x(label) })]);
  const tile = (glyph: string, label: string, onclick: () => void, add = false) =>
    h('button', { class: `sp-ntp-tile${add ? ' is-add' : ''}`, type: 'button', onclick }, [
      h('span', { class: 'sp-ntp-tile-ic', html: add ? ICONS.plus : '', text: add ? undefined : glyph }),
      h('span', { class: 'sp-ntp-tile-name', text: label }),
    ]);
  // the feed: the news on the phone first, then the other saved pages that are not shortcuts
  const feed = [...b.pages]
    .sort((a, z) => Number(z.url.includes('/news')) - Number(a.url.includes('/news')))
    .filter((pg) => !b.bookmarks.includes(pg.id))
    .slice(0, 3);
  const card = (pg: (typeof b.pages)[number]) =>
    h('div', { class: 'sp-ntp-card' }, [
      h('button', { class: 'sp-ntp-card-main', type: 'button', onclick: () => openPage(pg.id) }, [
        h('b', { class: 'sp-ntp-card-title', text: x(pg.title) }),
        h('span', { class: 'sp-ntp-card-thumb', text: host(pg.url).slice(0, 1).toUpperCase() }),
      ]),
      h('div', { class: 'sp-ntp-card-foot' }, [
        h('span', { class: 'sp-ntp-src', text: host(pg.url).slice(0, 1).toUpperCase() }),
        h('span', { class: 'sp-ntp-card-from', text: host(pg.url) }),
        h('button', { class: 'sp-ntp-ic', type: 'button', 'aria-label': 'share', html: ICONS.share, onclick: tap }),
        h('button', { class: 'sp-ntp-ic', type: 'button', 'aria-label': 'more', html: ICONS.more, onclick: tap }),
      ]),
    ]);
  return h('div', { class: 'sp-page sp-ntp' }, [
    h('div', { class: 'sp-ntp-top' }, [
      h('button', { class: 'sp-ntp-ic', type: 'button', 'aria-label': 'home', html: ICONS.house, onclick: tap }),
      h('span', { class: 'sp-ntp-gap' }),
      h('button', { class: 'sp-ntp-ic sp-ntp-me', type: 'button', 'aria-label': 'profile', html: ICONS.person, onclick: tap }),
      h('button', { class: 'sp-ntp-ic sp-ntp-tabs', type: 'button', 'aria-label': 'tabs', text: String(tabsOpen), onclick: () => c.os.open(which, 'history') }),
      h('button', { class: 'sp-ntp-ic', type: 'button', 'aria-label': x(T('북마크', 'Bookmarks')), html: ICONS.more, onclick: () => c.os.open(which, 'bookmarks') }),
    ]),
    h('div', { class: 'sp-scroll' }, [
      h('div', { class: 'sp-ntp-logo', text: 'seek' }),
      search,
      h('div', { class: 'sp-ntp-pills' }, [
        big(ICONS.clock, T('방문 기록', 'History'), () => c.os.open(which, 'history')),
        b.searches.length
          ? big(ICONS.search, T('검색 기록', 'Searches'), () => c.os.open(which, 'searches'))
          : big(ICONS.person, T('시크릿 모드', 'Incognito'), tap),
      ]),
      h('div', { class: 'sp-ntp-tiles' }, [...marks.map((pg) => tile(host(pg.url).slice(0, 1).toUpperCase(), x(pg.title), () => openPage(pg.id))), tile('', x(T('새로 추가', 'Add')), tap, true)]),
      ...feed.map(card),
    ]),
  ]);
}

// ================================================================ camera

function cameraApp(c: AppCtx): HTMLElement {
  const img = h('img', { class: 'sp-viewfinder-img', alt: '' }) as HTMLImageElement;
  const feed = () => {
    const s = c.hooks.snapshot?.();
    if (s) img.src = s;
  };
  feed();
  const id = window.setInterval(feed, 700);
  c.os.onLeave(() => clearInterval(id));
  const shots = c.state.shots ?? [];
  const last = shots[shots.length - 1];
  const thumb = h('button', { class: 'sp-cam-thumb', type: 'button', 'aria-label': 'gallery', onclick: () => last && c.os.open('gallery', 'view', last.id) }, [last ? h('img', { src: last.src, alt: '' }) : null]);
  const flash = h('div', { class: 'sp-cam-flash' });
  const shutter = h('button', {
    class: 'sp-shutter',
    type: 'button',
    'aria-label': 'shutter',
    html: ICONS.shutter,
    onclick: () => {
      const s = c.hooks.snapshot?.();
      if (!s) return;
      audio.phoneUi('shutter');
      flash.classList.remove('is-on');
      void flash.offsetWidth;
      flash.classList.add('is-on');
      const list = [...(c.state.shots ?? []), { id: `shot-${Date.now()}`, src: s, time: c.hooks.clock() }].slice(-12);
      c.state.shots = list;
      c.hooks.changed();
      c.os.refresh();
    },
  });
  return h('div', { class: 'sp-page sp-camera' }, [
    h('div', { class: 'sp-viewfinder' }, [img, h('div', { class: 'sp-grid3' }), flash]),
    h('div', { class: 'sp-cam-modes' }, [h('span', { text: x(T('동영상', 'Video')) }), h('b', { text: x(T('사진', 'Photo')) }), h('span', { text: x(T('더보기', 'More')) })]),
    h('div', { class: 'sp-cam-bar' }, [thumb, shutter, h('span', { class: 'sp-cam-count', text: `${shots.length}/12` })]),
  ]);
}

// ================================================================ gallery

/** On a photo the story wants sent (not yet sent): opens the chat with its send sheet. Opening the photo sends nothing. */
function shareButton(c: AppCtx, ph: Photo): HTMLElement | null {
  const ob = c.hooks.outbox?.();
  if (!ob || ob.done || !ob.photos.includes(ph.id)) return null;
  return h('button', {
    class: 'sp-pill sp-share',
    type: 'button',
    text: x({ ko: `${c.os.nameOf(ob.to)}에게 보내기`, en: `Send to ${c.os.nameOf(ob.to)}` }),
    onclick: () => {
      openSendSheet = true;
      c.os.open('messenger', 'chat', ob.thread);
    },
  });
}

function galleryApp(c: AppCtx): HTMLElement {
  const all = c.os.photos();
  const live = all.filter((p) => !p.deleted);
  const p = c.view.page;
  if (p === 'view') {
    const ph = all.find((q) => q.id === c.view.arg);
    if (!ph) return page(c, '', [empty(T('사진 없음', 'Not found'))]);
    c.os.see(`photo:${ph.id}`, ph);
    const pool = ph.deleted ? all.filter((q) => q.deleted) : newest(live);
    const i = pool.indexOf(ph);
    const img = h('img', { class: 'sp-photo', src: ph.src, alt: '' });
    const frame = h('div', { class: 'sp-photo-frame', tabindex: '0', title: x(T('눌러서 확대', 'Tap to zoom')) }, [img]);
    frame.addEventListener('click', () => frame.classList.toggle('is-zoom'));
    const nav = (d: number) => {
      const q = pool[(i + d + pool.length) % pool.length];
      if (q) c.os.swap('view', q.id);
    };
    return page(c, `${c.os.dayLabel(ph.day, false)} ${c.os.timeLabel(ph.time)}`, [
      frame,
      h('div', { class: 'sp-photo-nav' }, [
        h('button', { class: 'sp-pill', type: 'button', text: '‹', onclick: () => nav(-1) }),
        h('span', { text: `${i + 1} / ${pool.length}` }),
        h('button', { class: 'sp-pill', type: 'button', text: '›', onclick: () => nav(1) }),
      ]),
      h('div', { class: 'sp-photo-info' }, [
        h('b', { text: x(ph.caption) }),
        h('span', { class: 'sp-row-sub', text: `${x(ph.album)} · ${c.os.dayLabel(ph.day)} ${c.os.timeLabel(ph.time)}${ph.deleted ? x({ ko: ` · ${c.os.dayLabel(ph.deleted, false)} 삭제됨`, en: ` · deleted ${c.os.dayLabel(ph.deleted, false)}` }) : ''}` }),
        ...(ph.detail ? para(ph.detail) : []),
        c.os.evidenceButton(ph),
        shareButton(c, ph),
      ]),
    ], { cls: 'sp-photopage' });
  }
  const grid = (list: Photo[]) =>
    byDay(newest(list)).map(([day, ps]) =>
      h('div', { class: 'sp-group' }, [
        h('div', { class: 'sp-group-title', text: c.os.dayLabel(day) }),
        h('div', { class: 'sp-thumbs' }, ps.map((q) => h('button', { class: 'sp-thumb', type: 'button', onclick: () => c.os.open('gallery', 'view', q.id) }, [h('img', { src: q.src, alt: x(q.caption) }), c.os.seen(`photo:${q.id}`) ? null : h('i', { class: 'sp-dot' })]))),
      ]),
    );
  if (p === 'album') {
    const name = c.view.arg ?? '';
    const list = name === '__trash' ? all.filter((q) => q.deleted) : live.filter((q) => x(q.album) === name);
    return page(c, name === '__trash' ? x(T('휴지통', 'Trash')) : name, [
      name === '__trash' ? h('p', { class: 'sp-note', text: x(T('휴지통의 항목은 30일 후 영구 삭제됩니다.', 'Items are removed after 30 days.')) }) : null,
      ...grid(list),
      list.length ? null : empty(T('사진 없음', 'No photos')),
    ]);
  }
  const tab = p === 'main' ? 'pics' : p;
  const bar = tabs(c, [['pics', T('사진', 'Pictures')], ['albums', T('앨범', 'Albums')]], tab);
  if (tab === 'albums') {
    const albums = new Map<string, Photo[]>();
    for (const q of live) albums.set(x(q.album), [...(albums.get(x(q.album)) ?? []), q]);
    const trash = all.filter((q) => q.deleted);
    const cards = [...albums.entries()].map(([n, ps]) => h('button', { class: 'sp-album', type: 'button', onclick: () => c.os.open('gallery', 'album', n) }, [h('img', { src: newest(ps)[0].src, alt: '' }), h('b', { text: n }), h('span', { text: String(ps.length) })]));
    cards.push(h('button', { class: 'sp-album sp-album--trash', type: 'button', onclick: () => c.os.open('gallery', 'album', '__trash') }, [h('span', { class: 'sp-album-ic', html: ICONS.trash }), h('b', { text: x(T('휴지통', 'Trash')) }), h('span', { text: String(trash.length) })]));
    return page(c, x(T('앨범', 'Albums')), [h('div', { class: 'sp-albums' }, cards)], { big: true, tabs: bar });
  }
  return page(c, x(T('사진', 'Pictures')), grid(live), { big: true, tabs: bar });
}

// ================================================================ notes

function notesApp(c: AppCtx): HTMLElement {
  if (c.view.page === 'note') {
    const n = c.data.notes.find((e) => e.id === c.view.arg);
    if (!n) return page(c, '', [empty(T('메모 없음', 'Not found'))]);
    c.os.see(`note:${n.id}`, n);
    return page(c, '', [h('div', { class: 'sp-note-date', text: `${c.os.dayLabel(n.day)} ${c.os.timeLabel(n.time)}` }), h('h3', { class: 'sp-note-title', text: x(n.title) }), ...para(n.body), c.os.evidenceButton(n)], { cls: 'sp-notepage' });
  }
  const list = [...c.data.notes].filter((n) => c.os.shows(n)).sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || (b.day + b.time).localeCompare(a.day + a.time));
  return page(c, x(T('메모', 'Notes')), [
    h('div', { class: 'sp-count', text: x({ ko: `메모 ${list.length}개`, en: `${list.length} notes` }) }),
    h(
      'div',
      { class: 'sp-notes' },
      list.map((n) =>
        h('button', { class: 'sp-notecard', type: 'button', onclick: () => c.os.open('notes', 'note', n.id) }, [
          h('b', { text: (n.pinned ? '📌 ' : '') + x(n.title) }),
          h('span', { class: 'sp-clip3', text: x(n.body) }),
          h('small', { text: c.os.dayLabel(n.day, false) }),
          c.os.seen(`note:${n.id}`) ? null : h('i', { class: 'sp-dot' }),
        ]),
      ),
    ),
  ], { big: true });
}

// ================================================================ calendar

function calendarApp(c: AppCtx): HTMLElement {
  const [ym, sel0] = (c.view.arg ?? `${c.data.today.slice(0, 7)}|${c.data.today}`).split('|');
  const sel = sel0 ?? `${ym}-01`;
  const [Y, M] = ym.split('-').map(Number);
  const first = new Date(Y, M - 1, 1);
  const days = new Date(Y, M, 0).getDate();
  const evs = c.data.calendar.filter((e) => c.os.shows(e));
  const pad = (n: number) => String(n).padStart(2, '0');
  const go = (dy: number, dm: number) => {
    const d = new Date(Y, M - 1 + dm, 1);
    const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    c.os.swap('main', `${key}|${key}-${pad(Math.min(dy, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()))}`);
  };
  const cells: HTMLElement[] = ['일', '월', '화', '수', '목', '금', '토'].map((d, i) => h('span', { class: `sp-cal-dow${i === 0 ? ' is-sun' : ''}`, text: x({ ko: d, en: 'SMTWTFS'[i] }) }));
  for (let i = 0; i < first.getDay(); i++) cells.push(h('span'));
  for (let d = 1; d <= days; d++) {
    const key = `${ym}-${pad(d)}`;
    const mine = evs.filter((e) => e.day === key);
    const kinds = [...new Set(mine.map((e) => e.kind))];
    cells.push(
      h('button', { class: `sp-cal-day${key === sel ? ' is-sel' : ''}${key === c.data.today ? ' is-today' : ''}`, type: 'button', onclick: () => c.os.swap('main', `${ym}|${key}`) }, [
        h('span', { text: String(d) }),
        h('span', { class: 'sp-cal-dots' }, kinds.map((k) => h('i', { class: `k-${k}` }))),
      ]),
    );
  }
  const today = evs.filter((e) => e.day === sel).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
  const list = today.map((e) => {
    c.os.see(`cal:${e.id}`, e);
    return h('div', { class: `sp-event k-${e.kind}` }, [
      h('span', { class: 'sp-event-time', text: e.time ? c.os.timeLabel(e.time) : x(T('하루 종일', 'All day')) }),
      h('div', { class: 'sp-row-main' }, [h('b', { text: x(e.title) }), e.note ? h('span', { class: 'sp-row-sub', text: x(e.note) }) : null, c.os.evidenceButton(e)]),
    ]);
  });
  return page(c, x(T('캘린더', 'Calendar')), [
    h('div', { class: 'sp-cal-head' }, [
      h('button', { class: 'sp-pill', type: 'button', text: '‹', onclick: () => go(1, -1) }),
      h('b', { text: x({ ko: `${Y}년 ${M}월`, en: `${first.toLocaleString('en', { month: 'long' })} ${Y}` }) }),
      h('button', { class: 'sp-pill', type: 'button', text: '›', onclick: () => go(1, 1) }),
    ]),
    h('div', { class: 'sp-cal-grid' }, cells),
    h('div', { class: 'sp-group-title', text: c.os.dayLabel(sel) }),
    ...(list.length ? list : [empty(T('일정 없음', 'No events'))]),
  ], { big: true });
}

// ================================================================ recorder

function recorderApp(c: AppCtx): HTMLElement {
  const recs = newest(c.data.recordings.filter((r) => c.os.shows(r)));
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  if (c.view.page === 'rec') {
    const r = recs.find((e) => e.id === c.view.arg);
    if (!r) return page(c, '', [empty(T('파일 없음', 'Not found'))]);
    let pos = c.state.recPos?.[r.id] ?? 0;
    let playing = false;
    let tick = 0;
    let stopVoice: () => void = () => {};
    // the memo's recording, fetched once; `run` drops a load that lands after the memo was stopped or restarted,
    // so two takes never play over each other
    let clip: Promise<AudioBuffer | null> | null = null;
    let run = 0;
    const bar = h('i', { style: { width: `${(pos / r.length) * 100}%` } });
    const time = h('span', { class: 'sp-rec-time', text: `${fmt(pos)} / ${fmt(r.length)}` });
    const words = x(r.transcript);
    const heard = h('p', { class: 'sp-text sp-rec-words', text: c.os.seen(`rec:${r.id}`) ? words : words.slice(0, Math.floor((pos / r.length) * words.length)) });
    const btn = h('button', { class: 'sp-recplay', type: 'button', 'aria-label': 'play', html: ICONS.play });
    const ev = h('div');
    const save = () => {
      c.state.recPos = { ...(c.state.recPos ?? {}), [r.id]: pos >= r.length ? 0 : pos };
      c.hooks.changed();
    };
    const stop = () => {
      if (!playing) return;
      playing = false;
      run++;
      clearInterval(tick);
      stopVoice();
      stopVoice = () => {};
      btn.innerHTML = ICONS.play;
      save();
    };
    const start = () => {
      if (pos >= r.length) pos = 0;
      playing = true;
      btn.innerHTML = ICONS.pause;
      stopVoice();
      if (!r.voice) {
        stopVoice = audio.voiceLine('tape', Math.max(0.5, r.length - pos));
        clock();
        return;
      }
      // the clock starts with the sound, from where the memo was left (recPos), through the phone's speaker
      const my = ++run;
      clip ??= audio.loadClip(r.voice);
      void clip.then((buf) => {
        if (!playing || my !== run) return;
        stopVoice = buf ? audio.voiceClip(buf, 'phone', pos) : audio.voiceLine('phone', Math.max(0.5, r.length - pos));
        clock();
      });
    };
    const clock = () => {
      const t0 = performance.now() - pos * 1000;
      tick = window.setInterval(() => {
        pos = Math.min(r.length, (performance.now() - t0) / 1000);
        bar.style.width = `${(pos / r.length) * 100}%`;
        time.textContent = `${fmt(pos)} / ${fmt(r.length)}`;
        if (!c.os.seen(`rec:${r.id}`)) heard.textContent = words.slice(0, Math.floor((pos / r.length) * words.length));
        if (pos >= r.length) {
          stop();
          c.os.see(`rec:${r.id}`, r);
          heard.textContent = words;
          ev.replaceChildren(c.os.evidenceButton(r) ?? h('span'));
        }
      }, 100);
    };
    btn.addEventListener('click', () => (playing ? stop() : start()));
    c.os.onLeave(stop);
    if (c.os.seen(`rec:${r.id}`)) ev.append(c.os.evidenceButton(r) ?? h('span'));
    return page(c, x(r.title), [
      h('div', { class: 'sp-rec-wave' }, Array.from({ length: 36 }, (_, i) => h('i', { style: { height: `${18 + Math.abs(Math.sin(i * 1.7 + r.length)) * 60}%` } }))),
      h('div', { class: 'sp-rec-bar' }, [bar]),
      time,
      h('div', { class: 'sp-rec-ctrl' }, [btn]),
      h('div', { class: 'sp-row-sub', text: `${c.os.dayLabel(r.day)} ${c.os.timeLabel(r.time)}` }),
      h('div', { class: 'sp-group-title', text: x(T('음성 → 텍스트', 'Transcript')) }),
      heard,
      ev,
    ]);
  }
  return page(c, x(T('녹음기', 'Recorder')), [
    recs.length
      ? h('div', { class: 'sp-card' }, recs.map((r) => row(x(r.title), `${c.os.dayLabel(r.day, false)} ${c.os.timeLabel(r.time)}`, fmt(r.length), () => c.os.open('recorder', 'rec', r.id), { dot: !c.os.seen(`rec:${r.id}`) })))
      : empty(T('녹음 파일 없음', 'No recordings')),
  ], { big: true });
}

// ================================================================ settings

function toggle(on: boolean, f: (v: boolean) => void): HTMLElement {
  const b = h('button', { class: `sp-toggle${on ? ' is-on' : ''}`, type: 'button', role: 'switch', 'aria-checked': String(on) }, [h('i')]);
  b.addEventListener('click', () => f(!on));
  return b;
}

function settingsApp(c: AppCtx): HTMLElement {
  const st = c.state;
  const d = c.data.device;
  const set = (k: 'wifi' | 'silent' | 'airplane', v: boolean) => {
    st[k] = v;
    c.hooks.changed();
    audio.phoneUi('toggle');
    c.os.refresh();
  };
  const sw = (label: Tx, sub: Tx | null, on: boolean, f: (v: boolean) => void) => h('div', { class: 'sp-row' }, [h('div', { class: 'sp-row-main' }, [h('b', { text: x(label) }), sub ? h('span', { class: 'sp-row-sub', text: x(sub) }) : null]), toggle(on, f)]);
  const p = c.view.page;
  const bat = Math.max(1, Math.round(d.battery - (st.drain ?? 0)));
  if (p === 'wifi') {
    const on = st.wifi !== false && !st.airplane;
    return page(c, 'Wi-Fi', [
      h('div', { class: 'sp-card' }, [sw(T('사용', 'On'), null, on, (v) => set('wifi', v))]),
      on ? group(x(T('사용 가능한 네트워크', 'Available networks')), d.wifi.map((w) => row(w.name, w.connected ? x(T('연결됨', 'Connected')) : w.secure ? x(T('보안', 'Secured')) : x(T('개방', 'Open')), null, null, { lead: h('span', { class: 'sp-ico', html: ICONS.wifi }) }))) : null,
    ]);
  }
  if (p === 'display') {
    const range = h('input', { class: 'sp-range', type: 'range', min: '10', max: '100', value: String(Math.round((st.brightness ?? 0.7) * 100)) }) as HTMLInputElement;
    range.addEventListener('input', () => {
      st.brightness = Number(range.value) / 100;
      c.os.applyBrightness();
    });
    range.addEventListener('change', () => c.hooks.changed());
    return page(c, x(T('디스플레이', 'Display')), [h('div', { class: 'sp-card' }, [h('div', { class: 'sp-row' }, [h('div', { class: 'sp-row-main' }, [h('b', { text: x(T('밝기', 'Brightness')) }), range])])]), h('p', { class: 'sp-note', text: x(T('방향키 ←→ 로도 조절할 수 있습니다.', 'Arrow keys also work on the slider.')) })]);
  }
  if (p === 'sound') return page(c, x(T('소리 및 진동', 'Sounds')), [h('div', { class: 'sp-card' }, [sw(T('무음', 'Silent'), T('전화가 와도 진동만 합니다', 'Vibrate only'), !!st.silent, (v) => set('silent', v))])]);
  if (p === 'battery') {
    const use: [Tx, number][] = [[T('화면', 'Screen'), 34], [T('메신저', 'Messenger'), 18], [T('카메라', 'Camera'), 11], [T('인터넷', 'Internet'), 9], [T('시스템', 'System'), 8]];
    return page(c, x(T('배터리', 'Battery')), [
      h('div', { class: 'sp-batbig' }, [h('b', { text: `${bat}%` }), h('span', { text: x(bat > 20 ? T('남은 사용 시간 약 9시간', 'About 9 h left') : T('충전이 필요합니다', 'Charge soon')) })]),
      group(x(T('최근 충전 후 사용량', 'Usage since charge')), use.map(([n, v]) => h('div', { class: 'sp-row' }, [h('div', { class: 'sp-row-main' }, [h('b', { text: x(n) }), h('div', { class: 'sp-meter' }, [h('i', { style: { width: `${v * 2}%` } })])]), h('span', { class: 'sp-row-right', text: `${v}%` })]))),
    ]);
  }
  if (p === 'time') return page(c, x(T('날짜 및 시간', 'Date & time')), [h('div', { class: 'sp-card' }, [row(x(T('자동 날짜 및 시간', 'Automatic')), x(T('네트워크 제공 시간 사용', 'Network time')), null, null), row(x(T('날짜', 'Date')), c.os.dayLabel(c.data.today), null, null), row(x(T('시간', 'Time')), c.os.timeLabel(c.hooks.clock()), null, null), row(x(T('표준 시간대', 'Time zone')), 'GMT+09:00', null, null)])]);
  if (p === 'about') return page(c, x(T('휴대전화 정보', 'About phone')), [h('div', { class: 'sp-card' }, [row(x(T('이름', 'Name')), x(c.data.owner), null, null), row(x(T('전화번호', 'Number')), d.number, null, null), row(x(T('모델', 'Model')), d.model, null, null), row(x(T('소프트웨어', 'Software')), d.os, null, null), row(x(T('저장공간', 'Storage')), x(d.storage), null, null), row(x(T('통신사', 'Carrier')), d.carrier, null, null)])]);
  const item = (label: Tx, sub: string, to: string) => row(x(label), sub, '›', () => c.os.open('settings', to));
  return page(c, x(T('설정', 'Settings')), [
    group(null, [row(x(c.data.owner), x(T('계정', 'Account')), null, () => c.os.open('settings', 'about'), { lead: avatar(x(c.data.owner), 180, c.data.ownerPhoto) })]),
    h('div', { class: 'sp-card' }, [
      h('div', { class: 'sp-row' }, [h('div', { class: 'sp-row-main' }, [h('b', { text: x(T('비행기 탑승 모드', 'Airplane mode')) })]), toggle(!!st.airplane, (v) => set('airplane', v))]),
      item(T('Wi-Fi', 'Wi-Fi'), st.airplane || st.wifi === false ? x(T('꺼짐', 'Off')) : d.wifi.find((w) => w.connected)?.name ?? x(T('연결 안 됨', 'Not connected')), 'wifi'),
    ]),
    h('div', { class: 'sp-card' }, [item(T('소리 및 진동', 'Sounds'), st.silent ? x(T('무음', 'Silent')) : x(T('소리', 'Sound')), 'sound'), item(T('디스플레이', 'Display'), `${Math.round((st.brightness ?? 0.7) * 100)}%`, 'display'), item(T('배터리', 'Battery'), `${bat}%`, 'battery')]),
    h('div', { class: 'sp-card' }, [item(T('날짜 및 시간', 'Date & time'), c.hooks.clock(), 'time'), item(T('휴대전화 정보', 'About phone'), d.model, 'about')]),
  ], { big: true });
}

// ================================================================ youtube

function youtubeApp(c: AppCtx): HTMLElement {
  const y = c.data.youtube;
  const vid = (id: string) => y.videos.find((v) => v.id === id);
  const card = (id: string, sub?: string) => {
    const v = vid(id);
    if (!v) return null;
    return h('button', { class: 'sp-yt', type: 'button', onclick: () => c.os.open('youtube', 'video', v.id) }, [
      h('span', { class: 'sp-yt-thumb', style: { background: v.tone } }, [h('em', { text: v.length })]),
      h('div', { class: 'sp-row-main' }, [h('b', { class: 'sp-clip2', text: x(v.title) }), h('span', { class: 'sp-row-sub', text: `${x(v.channel)}${v.views ? ' · ' + x(v.views) : ''}${sub ? ' · ' + sub : ''}` })]),
    ]);
  };
  const p = c.view.page;
  if (p === 'video') {
    const v = vid(c.view.arg ?? '');
    if (!v) return page(c, 'YouTube', [empty(T('동영상 없음', 'Not found'))]);
    const [mm, ss] = v.length.split(':').map(Number);
    const len = mm * 60 + ss;
    let pos = 0;
    let tick = 0;
    const bar = h('i');
    const btn = h('button', { class: 'sp-yt-play', type: 'button', 'aria-label': 'play', html: ICONS.play });
    const stop = () => {
      clearInterval(tick);
      tick = 0;
      btn.innerHTML = ICONS.play;
    };
    btn.addEventListener('click', () => {
      if (tick) return stop();
      btn.innerHTML = ICONS.pause;
      tick = window.setInterval(() => {
        pos = Math.min(len, pos + 1);
        bar.style.width = `${(pos / len) * 100}%`;
        if (pos >= len) stop();
      }, 1000);
    });
    c.os.onLeave(stop);
    const saved = y.saved.includes(v.id);
    return page(c, 'YouTube', [
      h('div', { class: 'sp-yt-player', style: { background: v.tone } }, [btn, h('div', { class: 'sp-yt-bar' }, [bar])]),
      h('h3', { class: 'sp-webtitle', text: x(v.title) }),
      h('span', { class: 'sp-row-sub', text: `${x(v.channel)}${v.views ? ' · ' + x(v.views) : ''}` }),
      saved ? h('div', { class: 'sp-note', text: x(T('나중에 볼 동영상에 저장됨', 'Saved to Watch later')) }) : null,
    ]);
  }
  const tab = p === 'main' ? 'home' : p;
  const bar = tabs(c, [['home', T('홈', 'Home')], ['subs', T('구독', 'Subscriptions')], ['library', T('보관함', 'Library')]], tab);
  if (tab === 'subs') return page(c, 'YouTube', [h('div', { class: 'sp-card' }, y.subs.map((s) => row(x(s.name), x(s.sub), null, null, { lead: avatar(x(s.name), hueOf(x(s.name))) })))], { big: true, tabs: bar });
  if (tab === 'library') {
    const hist = newest(y.history);
    return page(c, x(T('보관함', 'Library')), [
      h('div', { class: 'sp-group-title', text: x(T('시청 기록', 'History')) }),
      ...hist.map((e) => {
        if (e.log) c.os.see(`yt:${e.video}:${e.day}`, e);
        return card(e.video, `${c.os.dayLabel(e.day, false)} ${c.os.timeLabel(e.time)}`);
      }),
      h('div', { class: 'sp-group-title', text: x(T('나중에 볼 동영상', 'Watch later')) }),
      ...y.saved.map((id) => card(id)),
      h('div', { class: 'sp-group-title', text: x(T('검색 기록', 'Search history')) }),
      h('div', { class: 'sp-card' }, newest(y.searches).map((s) => row(x(s.q), `${c.os.dayLabel(s.day, false)} ${c.os.timeLabel(s.time)}`, null, null, { lead: h('span', { class: 'sp-url-ic', html: ICONS.search }) }))),
    ], { big: true, tabs: bar });
  }
  const seen = new Set<string>();
  const feed = [...newest(y.history).map((e) => e.video), ...y.saved, ...y.videos.map((v) => v.id)].filter((id) => !seen.has(id) && seen.add(id));
  return page(c, 'YouTube', feed.map((id) => card(id)), { big: true, tabs: bar });
}

// ================================================================ store

function storeApp(c: AppCtx): HTMLElement {
  const s = c.data.store;
  const p = c.view.page;
  if (p === 'app') {
    const a = s.apps.find((e) => e.id === c.view.arg);
    if (!a) return page(c, '', [empty(T('앱 없음', 'Not found'))]);
    const ups = s.updates.filter((u) => u.app === a.id);
    return page(c, x(a.name), [
      h('div', { class: 'sp-person' }, [h('span', { class: 'sp-icon sp-icon--big', html: APPS[a.id as AppId] ? iconOf(a.id as AppId) : ICONS.drawer }), h('h3', { text: x(a.name) }), h('span', { class: 'sp-row-sub', text: a.dev })]),
      h('div', { class: 'sp-card' }, [row(x(T('버전', 'Version')), a.version, null, null), row(x(T('크기', 'Size')), a.size, null, null), row(x(T('설치일', 'Installed')), c.os.dayLabel(a.installed), null, null), a.perms ? row(x(T('권한', 'Permissions')), x(a.perms), null, null) : null].filter((e): e is HTMLElement => !!e)),
      ...para(a.about),
      ups.length ? group(x(T('업데이트 내역', 'Update history')), ups.map((u) => row(u.version, x(u.note), c.os.dayLabel(u.day, false), null))) : null,
      APPS[a.id as AppId] ? h('button', { class: 'sp-pill sp-pill--wide', type: 'button', text: x(T('열기', 'Open')), onclick: () => c.os.open(a.id as AppId) }) : null,
    ]);
  }
  const tab = p === 'main' ? 'installed' : p;
  const bar = tabs(c, [['installed', T('설치됨', 'Installed')], ['updates', T('업데이트', 'Updates')], ['history', T('기록', 'History')]], tab);
  if (tab === 'updates')
    return page(c, x(T('스토어', 'Store')), [h('div', { class: 'sp-card' }, newest(s.updates).map((u) => {
      const a = s.apps.find((e) => e.id === u.app);
      return row(`${a ? x(a.name) : u.app} ${u.version}`, x(u.note), c.os.dayLabel(u.day, false), a ? () => c.os.open('store', 'app', a.id) : null);
    }))], { big: true, tabs: bar });
  if (tab === 'history')
    return page(c, x(T('스토어', 'Store')), byDay(newest(s.downloads.filter((e) => c.os.shows(e)))).map(([day, list]) => group(c.os.dayLabel(day), list.map((e) => {
      if (e.log) c.os.see(`store:${x(e.app)}:${e.day}`, e);
      return h('div', { class: 'sp-row' }, [h('div', { class: 'sp-row-main' }, [h('b', { text: x(e.app) }), h('span', { class: 'sp-row-sub', text: `${x(e.action)} · ${c.os.timeLabel(e.time)}` })]), c.os.evidenceButton(e)]);
    }))), { big: true, tabs: bar });
  return page(c, x(T('스토어', 'Store')), [h('div', { class: 'sp-count', text: x({ ko: `설치된 앱 ${s.apps.length}개`, en: `${s.apps.length} apps installed` }) }), h('div', { class: 'sp-card' }, s.apps.map((a) => row(x(a.name), `${a.size} · ${a.version}`, '›', () => c.os.open('store', 'app', a.id), { lead: h('span', { class: 'sp-icon sp-icon--sm', html: APPS[a.id as AppId] ? iconOf(a.id as AppId) : ICONS.drawer }) })))], { big: true, tabs: bar });
}

// ================================================================ registry

export const APPS: Record<AppId, AppDef> = {
  phone: { label: T('전화', 'Phone'), on: () => true, badge: missedUnseen, render: phoneApp },
  messages: { label: T('메시지', 'Messages'), on: () => true, badge: (c) => c.data.threads.filter((t) => !t.promo).reduce((n, t) => n + unreadIn(c, t), 0), render: messagesApp },
  messenger: { label: T('Relay', 'Relay'), on: (d) => d.chats.length > 0, badge: (c) => c.data.chats.reduce((n, t) => n + unreadIn(c, t), 0), render: messengerApp },
  contacts: { label: T('연락처', 'Contacts'), on: () => true, render: contactsApp },
  mail: { label: T('메일', 'Mail'), on: (d) => d.mail.length > 0, badge: (c) => c.data.mail.filter((m) => m.folder === 'inbox' && c.os.shows(m) && !c.os.seen(`mail:${m.id}`)).length, render: mailApp },
  internet: { label: T('인터넷', 'Internet'), on: () => true, render: (c) => browserApp(c, 'internet') },
  // 'chrome' is the data id; on the phone it is WEB, a browser of the game's own
  chrome: { label: T('WEB', 'WEB'), on: () => true, render: (c) => browserApp(c, 'chrome') },
  camera: { label: T('카메라', 'Camera'), on: () => true, render: cameraApp },
  gallery: { label: T('사진첩', 'Gallery'), on: () => true, render: galleryApp },
  notes: { label: T('메모', 'Notes'), on: () => true, render: notesApp },
  calendar: { label: T('캘린더', 'Calendar'), on: () => true, render: calendarApp },
  recorder: { label: T('녹음기', 'Recorder'), on: () => true, render: recorderApp },
  settings: { label: T('설정', 'Settings'), on: () => true, render: settingsApp },
  youtube: { label: T('YouTube', 'YouTube'), on: () => true, render: youtubeApp },
  store: { label: T('스토어', 'Store'), on: () => true, render: storeApp },
};

export function renderApp(c: AppCtx, v: { app: AppId }): HTMLElement {
  return APPS[v.app].render(c);
}
