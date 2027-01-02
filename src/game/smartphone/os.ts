import { h, input, type Layer } from '../../core/stage';
import { audio } from '../../systems/audio';
import { settings } from '../../systems/settings';
import type { PhoneState } from '../../systems/save';
import { tr, type Tx } from '../text';
import { earlyHint } from '../earlyHint';
import { APPS, renderApp, type AppCtx } from './apps';
import { ICONS, icon } from './icons';
import type { AppId, CallRec, Clue, Contact, HomeFolder, HomeLayout, Photo, PhoneData } from './types';
import './phone.css';

/** What the phone asks of the game. */
/** Decoded phone photos, held for the whole page: an <img> with the same address then shows at once from memory.
 *  Without this every photo was downloaded the first time it was opened (0.2-0.3 s each on the live site, an empty
 *  frame or bubble that filled in late), and again after the server's 10-minute cache ran out (2026-12-14). */
const HELD = new Map<string, HTMLImageElement>();

/** Starts downloading and decoding every photo of these phones in the background (gallery, chat attachments). */
export function preloadPhonePhotos(...phones: { photos: { src: string }[] }[]): void {
  for (const ph of phones)
    for (const { src } of ph.photos) {
      if (!src || HELD.has(src)) continue;
      const im = new Image();
      im.decoding = 'async';
      im.src = src;
      HELD.set(src, im);
      void im.decode().catch(() => undefined); // a missing file shows as before, when its page opens
    }
}

export interface PhoneHooks {
  /** The phone's state changed: save it. */
  changed(): void;
  /** The phone wants to be put away (ESC on the home screen, the close button). */
  close(): void;
  /** Game clock, "HH:MM". */
  clock(): string;
  /** Whether a story flag (or a piece of evidence) is set. Gates messages that arrive later. */
  flag(name: string): boolean;
  /** The power bank's cable is in this phone. */
  charging?(): boolean;
  evidence?(id: string): void;
  hasEvidence?(id: string): boolean;
  /** Something with a case-log entry was seen. */
  log?(id: string): void;
  /** A frame from the player's eyes, for the camera app. */
  snapshot?(): string | undefined;
  /** Outgoing call. Return true when the game takes the call over; false: it rings out unanswered. */
  dial?(contact: Contact | undefined, number: string): boolean;
  /** Calls the game made or received on this phone (newest last). */
  extraCalls?(): CallRec[];
  /**
   * Photos the story wants sent from this phone (Aaron's scene photos, to David): to whom, which thread, and which
   * photos are there now, with what he writes after them (`line`). None: nothing to send. `why` says why they cannot go yet (no photo of the victim).
   */
  outbox?(): { to: string; thread: string; photos: string[]; done: boolean; why?: Tx; line: Tx } | undefined;
  /** Messages he can answer with in this thread, without any photo. */
  replies?(thread: string): { id: string; text: Tx }[];
  /** One of them has gone. */
  replied?(thread: string, id: string): void;
  /** Somebody is writing in this thread right now. */
  typing?(thread: string): boolean;
  /** The player pressed send: the photos are in the thread now. */
  sentPhotos?(to: string, photos: string[]): void;
  /** Photos the game adds (Aaron's scene photos). */
  extraPhotos?(): Photo[];
  /** Whose a number is that is not in the contacts (one Aaron has from somewhere else). */
  known?(number: string): Tx | undefined;
  unlocked?(): void;
}

export interface PhoneSpec {
  data: PhoneData;
  layout: HomeLayout;
  state: PhoneState;
  hooks: PhoneHooks;
  /** Four digits; none = no lock screen. */
  passcode?: string;
  /** Extra class on the device (placement on screen). */
  variant: 'table' | 'hand';
  /** Only held up for a look (a text has come in): it takes no keys and no mouse, and the player walks on. */
  glance?: boolean;
}

type View = { app: AppId; page: string; arg?: string };
/** Scroll places per phone state object (one map for Aaron's phone, one for the victim's). */
const SCROLLS = new WeakMap<object, Map<string, number>>();

type Screen = { kind: 'lock' } | { kind: 'home' } | { kind: 'drawer' } | { kind: 'recents' } | { kind: 'app'; view: View };

const T = (ko: string, en: string): Tx => ({ ko, en });
const UI = {
  lock: T('암호를 입력하세요', 'Enter passcode'),
  wrong: T('잘못된 암호입니다', 'Wrong passcode'),
  apps: T('앱', 'Apps'),
  recents: T('최근 사용한 앱 없음', 'No recent apps'),
  closeAll: T('모두 닫기', 'Close all'),
  search: T('검색', 'Search'),
  incoming: T('수신 전화', 'Incoming call'),
  answer: T('받기', 'Answer'),
  decline: T('거절', 'Decline'),
  end: T('종료', 'End'),
  calling: T('전화를 거는 중…', 'Calling…'),
  cRecord: T('녹음', 'Record'),
  cVideo: T('영상통화', 'Video call'),
  cBt: T('블루투스', 'Bluetooth'),
  cSpeaker: T('스피커', 'Speaker'),
  cMute: T('내 소리 차단', 'Mute'),
  cKeypad: T('키패드', 'Keypad'),
  noAnswer: T('응답 없음', 'No answer'),
  onCall: T('통화 중', 'On call'),
  hint: T('ESC 뒤로 · H 홈 · 방향키 이동 · ENTER 선택', 'ESC back · H home · arrows move · ENTER select'),
  put: T('내려놓기', 'Put down'),
};
const DOW_KO = ['일', '월', '화', '수', '목', '금', '토'];
const DOW_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * A smartphone on screen, imitating a mobile OS: status bar, home screen, app drawer, recent apps, back /
 * home / recents keys, lock screen, incoming and in-call screens. Apps live in apps.ts and draw from the
 * phone's own PhoneData. Mouse and keyboard both work: arrows move the focus, ENTER presses, ESC goes back,
 * H goes home.
 */
export class Smartphone implements Layer {
  readonly root: HTMLElement;
  private screen: HTMLElement;
  private status: HTMLElement;
  private dim: HTMLElement;
  private cur: Screen;
  private stack: View[] = [];
  private recent: AppId[] = [];
  /** Where each app was left (its page and back stack), so a recents card resumes it there, as a phone does. */
  private left = new Map<AppId, { view: View; stack: View[] }>();
  /** The screen the recents key was pressed on: back (or the recents key again) returns to it. */
  private beforeRecents: Screen | null = null;
  private code = '';
  private lockMsg: Tx | null = null;
  private busy = false;
  private timers: number[] = [];
  private tickId = 0;
  /** Running call screen, drawn over everything. */
  private callLayer: HTMLElement | null = null;
  private callTimer = 0;
  private cleanup: (() => void)[] = [];

  constructor(
    parent: HTMLElement,
    private spec: PhoneSpec,
  ) {
    this.cur = spec.passcode && !spec.state.unlocked ? { kind: 'lock' } : { kind: 'home' };
    this.status = h('div', { class: 'sp-status' });
    this.screen = h('div', { class: 'sp-screen' });
    this.dim = h('div', { class: 'sp-dim' });
    const nav = h('div', { class: 'sp-nav' }, [
      this.navBtn('recents', 'Recent apps', () => this.showRecents()),
      this.navBtn('home', 'Home', () => this.home()),
      this.navBtn('back', 'Back', () => this.back()),
    ]);
    const device = h('div', { class: `sp-device sp-device--${spec.variant} sp-theme--${spec.layout.theme}` }, [
      h('div', { class: 'sp-punch' }),
      this.status,
      this.screen,
      nav,
      this.dim,
    ]);
    this.root = h('div', { class: `sp sp--${spec.variant}${spec.glance ? ' sp--glance' : ''}`, role: 'dialog', 'aria-modal': spec.glance ? 'false' : 'true' }, [
      device,
      // the key line under the phone only the first few times it comes up; then it is in the briefing
      !spec.glance && earlyHint('phone') ? h('div', { class: 'sp-hint', text: tr(UI.hint) }) : null,
    ]);
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root && !this.callLayer) this.spec.hooks.close(); // never in the middle of a call
    });
    parent.append(this.root);
    if (!spec.glance) input.push(this);
    this.applyBrightness();
    this.draw();
    this.tickId = window.setInterval(() => this.drawStatus(), 1000);
  }

  get data(): PhoneData {
    return this.spec.data;
  }
  get state(): PhoneState {
    return this.spec.state;
  }
  get hooks(): PhoneHooks {
    return this.spec.hooks;
  }

  dispose(): void {
    this.rememberScroll();
    input.remove(this);
    clearInterval(this.tickId);
    clearInterval(this.callTimer);
    for (const id of this.timers) clearTimeout(id);
    for (const f of this.cleanup) f();
    this.cleanup = [];
    this.root.remove();
  }

  /** Something to undo when the screen changes or the phone closes (a playing recording, a camera feed). */
  onLeave(f: () => void): void {
    this.cleanup.push(f);
  }

  after(ms: number, f: () => void): void {
    this.timers.push(window.setTimeout(f, ms));
  }

  // ------------------------------------------------------------ keys

  onKey(e: KeyboardEvent): boolean {
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    if (this.cur.kind === 'lock' && !this.callLayer) {
      if (/^[0-9]$/.test(e.key)) this.press(e.key);
      else if (e.code === 'Backspace') this.press('del');
      else if (e.code === 'Escape') this.spec.hooks.close();
      return true;
    }
    if (typing && e.code !== 'Escape' && e.code !== 'Enter' && e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return false;
    // Q hangs up a live call on the call screen, as the hint says (the call card's own Q never sees the key while
    // the phone is up: the phone takes the keys first)
    if (e.code === 'KeyQ' && !e.repeat && this.callLayer?.classList.contains('sp-in-call')) {
      this.callLayer.querySelector<HTMLElement>('.sp-lc-end')?.click();
      return true;
    }
    // the phone key (R by default) puts the phone away again; not in the middle of a call
    if (e.code === settings.get().controls.keys.phone && !e.repeat) {
      if (!this.callLayer) this.spec.hooks.close();
      return true;
    }
    // on the phone app's keypad the keyboard's digits dial, Backspace takes one back, Enter calls
    if (!this.callLayer && (/^[0-9*#]$/.test(e.key) || e.code === 'Backspace')) {
      const pad = this.screen.querySelector('.sp-keypadpage');
      const key =
        e.code === 'Backspace'
          ? pad?.querySelector('.sp-dialnum')?.textContent && pad.querySelector<HTMLElement>('.sp-ddel')
          : [...(pad?.querySelectorAll<HTMLElement>('.sp-dkey') ?? [])].find((k) => k.textContent === e.key);
      if (pad && key) {
        key.click();
        pad.querySelector<HTMLElement>('.sp-dcall')?.focus({ preventScroll: true });
        return true;
      }
    }
    switch (e.code) {
      case 'Escape':
      case 'Backspace':
        if (this.callLayer) return true;
        this.back();
        return true;
      case 'KeyH':
        if (!this.callLayer) this.home();
        return true;
      case 'ArrowDown':
      case 'ArrowRight':
      case 'KeyS':
      case 'KeyD':
        this.moveFocus(1);
        return true;
      case 'ArrowUp':
      case 'ArrowLeft':
      case 'KeyW':
      case 'KeyA':
        this.moveFocus(-1);
        return true;
      case 'Enter':
      case 'NumpadEnter':
      case 'Space': {
        const a = document.activeElement as HTMLElement | null;
        if (a && this.root.contains(a) && a !== document.body) {
          if (typing && e.code === 'Space') return false;
          if (!typing) a.click();
          else if (e.code === 'Enter') a.dispatchEvent(new CustomEvent('sp-submit'));
        } else this.moveFocus(1);
        return true;
      }
    }
    return true;
  }

  /** Arrow keys walk the buttons of the screen in reading order. */
  private moveFocus(d: number): void {
    const scope = this.callLayer ?? this.screen;
    const list = [...scope.querySelectorAll<HTMLElement>('button:not([disabled]), input, [tabindex="0"]')].filter((el) => el.offsetParent !== null);
    if (!list.length) return;
    const i = list.indexOf(document.activeElement as HTMLElement);
    const next = list[i < 0 ? (d > 0 ? 0 : list.length - 1) : (i + d + list.length) % list.length];
    next.focus();
    next.scrollIntoView({ block: 'nearest' });
    audio.phoneUi('focus');
  }

  // ------------------------------------------------------------ navigation

  /** Opens an app (or a page inside one) on top of the current view. */
  open(app: AppId, page = 'main', arg?: string): void {
    if (this.cur.kind === 'app') this.stack.push(this.cur.view);
    else this.stack = [];
    this.recent = [app, ...this.recent.filter((a) => a !== app)].slice(0, 6);
    this.show({ kind: 'app', view: { app, page, arg } });
    audio.phoneUi('open');
  }

  /** Replaces the current page without growing the back stack (tabs inside an app). */
  swap(page: string, arg?: string): void {
    if (this.cur.kind !== 'app') return;
    this.show({ kind: 'app', view: { app: this.cur.view.app, page, arg } });
    audio.phoneUi('tab');
  }

  back(): void {
    // the lock screen: back puts the phone down (as Esc does) and never gets past the passcode (2026-12-15: the
    // back key used to fall through to the home screen and opened the victim's phone without its passcode)
    if (this.cur.kind === 'lock') {
      audio.phoneKey('back');
      this.spec.hooks.close();
      return;
    }
    audio.phoneUi('close');
    if (this.cur.kind === 'recents' && this.beforeRecents) {
      this.leaveRecents();
      return;
    }
    if (this.cur.kind === 'home') {
      this.spec.hooks.close();
      return;
    }
    if (this.cur.kind === 'app') {
      const prev = this.stack.pop();
      if (prev) {
        this.show({ kind: 'app', view: prev });
        return;
      }
    }
    this.show({ kind: 'home' });
  }

  home(): void {
    if (this.cur.kind === 'lock') return;
    audio.phoneUi('close');
    this.stack = [];
    this.show({ kind: 'home' });
  }

  private showRecents(): void {
    if (this.cur.kind === 'lock') return;
    // pressed again on the recents screen: back to where it was opened from, as a phone does
    if (this.cur.kind === 'recents') {
      audio.phoneUi('close');
      this.leaveRecents();
      return;
    }
    audio.phoneUi('open');
    this.beforeRecents = this.cur;
    this.show({ kind: 'recents' });
  }

  private leaveRecents(): void {
    const b = this.beforeRecents;
    this.beforeRecents = null;
    if (b?.kind === 'app') this.resume(b.view.app);
    else this.show(b && b.kind !== 'recents' ? b : { kind: 'home' });
  }

  /** Brings an app back where it was left (a recents card); an app not used yet opens at its start. */
  private resume(app: AppId): void {
    const at = this.left.get(app);
    if (!at) {
      this.open(app);
      return;
    }
    this.stack = [...at.stack];
    this.recent = [app, ...this.recent.filter((a) => a !== app)];
    this.show({ kind: 'app', view: at.view });
    audio.phoneUi('open');
  }

  /** Redraws the current screen (after state changed). */
  refresh(): void {
    this.draw(false);
  }

  /** Something came into this thread, or its other side began to write: shown at once if it is open, down at its end. */
  arrived(thread: string): void {
    const s = this.cur;
    if (s.kind !== 'app' || (s.view.app !== 'messages' && s.view.app !== 'messenger')) return;
    if (s.view.arg !== undefined && s.view.arg !== thread) return;
    if (this.screen.querySelector('.is-writing, .sp-sendsheet')) return; // not under what he is writing
    this.refresh();
    if (s.view.arg === thread) this.toEnd();
  }

  private banner: HTMLElement | null = null;

  /** A message that has just come in, let down from the top of the screen for `ms`; a touch opens its chat. */
  alert(a: { app: 'messages' | 'messenger'; thread: string; from: string; kind: string; text: string }, ms: number): void {
    const s = this.cur;
    if (s.kind === 'lock' || (s.kind === 'app' && s.view.arg === a.thread)) return; // he is looking at it
    this.banner?.remove();
    const el = h('button', { class: 'sp-alert', type: 'button', tabindex: '-1', onclick: () => {
      el.remove();
      this.open(a.app, a.app === 'messages' ? 'thread' : 'chat', a.thread);
    } }, [h('span', { class: 'sp-alert-head' }, [h('b', { text: a.from }), h('span', { text: a.kind })]), h('span', { class: 'sp-alert-text', text: a.text })]);
    this.banner = el;
    this.root.querySelector('.sp-device')?.append(el);
    this.after(ms, () => el.remove());
  }

  /** Put back into the pocket after a glance. */
  lower(): void {
    this.root.classList.add('is-down');
  }

  /** The open chat down to its newest message (after the redraw has put the old place back). */
  toEnd(): void {
    requestAnimationFrame(() => {
      const sc = this.screen.querySelector('.sp-scroll');
      if (sc) sc.scrollTop = sc.scrollHeight;
    });
  }

  private show(s: Screen): void {
    // a locked phone shows nothing but its lock screen, whatever asked for another page (2026-12-15: the back key
    // once got past it; this keeps any later path from doing the same). Only the passcode check unlocks it.
    if (this.spec.passcode && !this.state.unlocked && s.kind !== 'lock') s = { kind: 'lock' };
    for (const f of this.cleanup) f();
    this.cleanup = [];
    this.rememberScroll();
    this.cur = s;
    if (s.kind === 'app') this.left.set(s.view.app, { view: s.view, stack: [...this.stack] });
    if (s.kind !== 'recents') this.beforeRecents = null;
    this.draw();
  }

  /**
   * Where each screen was scrolled to, so coming back (from a photo, a message, any page) puts the list where it
   * was instead of at the top (2026-12-14, user request). Kept per phone state, so it lasts while the phone is put
   * away and taken out again in this session.
   */
  private get scrolls(): Map<string, number> {
    let m = SCROLLS.get(this.spec.state);
    if (!m) SCROLLS.set(this.spec.state, (m = new Map()));
    return m;
  }

  private screenKey(s: Screen = this.cur): string {
    return s.kind === 'app' ? `app|${s.view.app}|${s.view.page}|${s.view.arg ?? ''}` : s.kind;
  }

  private rememberScroll(): void {
    const sc = this.screen.querySelector('.sp-scroll');
    if (sc) this.scrolls.set(this.screenKey(), sc.scrollTop);
  }

  private draw(focusTop = true): void {
    this.drawStatus();
    const s = this.cur;
    const keep = focusTop ? this.scrolls.get(this.screenKey()) : this.screen.querySelector('.sp-scroll')?.scrollTop;
    let el: HTMLElement;
    if (s.kind === 'lock') el = this.lockView();
    else if (s.kind === 'home') el = this.homeView();
    else if (s.kind === 'drawer') el = this.drawerView();
    else if (s.kind === 'recents') el = this.recentsView();
    else el = renderApp(this.ctx(s.view), s.view);
    this.screen.className = `sp-screen sp-screen--${s.kind === 'app' ? s.view.app : s.kind}`;
    this.screen.replaceChildren(el);
    if (keep) {
      const sc = this.screen.querySelector('.sp-scroll');
      if (sc) sc.scrollTop = keep;
      // pages that scroll themselves after drawing (a chat jumps to its newest message) do it in the next frame:
      // put the remembered place back after them
      requestAnimationFrame(() => {
        if (sc?.isConnected) sc.scrollTop = keep;
      });
    }
  }

  private ctx(v: View): AppCtx {
    return {
      os: this,
      data: this.spec.data,
      state: this.spec.state,
      hooks: this.spec.hooks,
      view: v,
    };
  }

  // ------------------------------------------------------------ shared helpers for apps

  /** Marks something as looked at; logs it in the case file the first time. */
  see(key: string, clue?: Clue): void {
    if (!this.state.seen.includes(key)) {
      this.state.seen.push(key);
      this.hooks.changed();
    }
    if (clue?.log) this.hooks.log?.(clue.log);
  }

  seen(key: string): boolean {
    return this.state.seen.includes(key);
  }

  /** Whether an item gated by a story flag is there yet. */
  shows(c: Clue): boolean {
    return !c.flag || this.hooks.flag(c.flag);
  }

  /** "Register as evidence" for an item that holds a clue, or the mark that it was. */
  evidenceButton(c: Clue): HTMLElement | null {
    if (!c.ev || !this.hooks.evidence) return null;
    if (this.hooks.hasEvidence?.(c.ev)) return h('div', { class: 'sp-ev sp-ev--done', text: tr(T('✓ 증거로 등록됨', '✓ Logged as evidence')) });
    const id = c.ev;
    return h('button', {
      class: 'sp-ev',
      type: 'button',
      text: tr(T('증거로 등록', 'Register as evidence')),
      onclick: () => {
        this.hooks.evidence?.(id);
        audio.pickup();
        this.refresh();
      },
    });
  }

  contact(id: string): Contact | undefined {
    return this.data.contacts.find((c) => c.id === id);
  }

  /** Display name for a contact id or a bare number. */
  nameOf(id: string): string {
    if (id === 'me') return tr(T('나', 'Me'));
    if (id === 'private') return tr(T('발신자 정보 없음', 'No caller ID'));
    const c = this.contact(id);
    const known = c ? c.name : this.hooks.known?.(id);
    return known ? tr(known) : id;
  }

  /** "어제", "2월 12일 목요일", or the time for today. */
  dayLabel(day: string, long = true): string {
    const today = this.data.today;
    if (day === today) return tr(T('오늘', 'Today'));
    const d = new Date(`${day}T00:00:00`);
    const t0 = new Date(`${today}T00:00:00`);
    const diff = Math.round((t0.getTime() - d.getTime()) / 86400000);
    if (diff === 1) return tr(T('어제', 'Yesterday'));
    const m = d.getMonth() + 1;
    const dd = d.getDate();
    // another year carries its year, as a phone shows it: without it last March read as next month (2026-12-15,
    // user report: Mom's birthday photo from 2025 looked dated after the murder)
    if (d.getFullYear() !== t0.getFullYear()) {
      const y = d.getFullYear();
      return tr({ ko: `${y}년 ${m}월 ${dd}일`, en: `${m}/${dd}/${y}` });
    }
    const ko = long ? `${m}월 ${dd}일 ${DOW_KO[d.getDay()]}요일` : `${m}월 ${dd}일`;
    const en = long ? `${DOW_EN[d.getDay()]}, ${m}/${dd}` : `${m}/${dd}`;
    return tr({ ko, en });
  }

  /** "오전 4:52" style time. */
  timeLabel(time: string): string {
    const [hh, mm] = time.split(':').map(Number);
    const am = hh < 12;
    const h12 = hh % 12 === 0 ? 12 : hh % 12;
    return tr({ ko: `${am ? '오전' : '오후'} ${h12}:${String(mm).padStart(2, '0')}`, en: `${h12}:${String(mm).padStart(2, '0')} ${am ? 'AM' : 'PM'}` });
  }

  /** All photos the phone holds: its own, camera shots, and what the game adds. */
  photos(): Photo[] {
    const shots: Photo[] = (this.state.shots ?? []).map((s) => ({
      id: s.id,
      src: s.src,
      album: T('카메라', 'Camera'),
      day: this.data.today,
      time: s.time,
      caption: T('방금 찍은 사진', 'Just taken'),
    }));
    return [...this.data.photos, ...(this.hooks.extraPhotos?.() ?? []), ...shots].filter((p) => this.shows(p));
  }

  calls(): CallRec[] {
    const dialed: CallRec[] = (this.state.dialed ?? []).map((d) => ({ who: d.who, dir: 'out', day: this.data.today, time: d.time, dur: 0 }));
    return [...this.data.calls.filter((c) => this.shows(c)), ...dialed, ...(this.hooks.extraCalls?.() ?? [])];
  }

  // ------------------------------------------------------------ status bar and brightness

  private drawStatus(): void {
    const st = this.state;
    const bat = Math.max(1, Math.round(this.data.device.battery - (st.drain ?? 0)));
    const wifi = st.wifi !== false && !st.airplane;
    this.status.replaceChildren(
      h('span', { class: 'sp-st-left' }, [
        h('span', { class: 'sp-st-carrier', text: st.airplane ? '' : this.data.device.carrier }),
        h('b', { text: this.hooks.clock() }),
      ]),
      h('span', { class: 'sp-st-right' }, [
        st.silent ? h('span', { class: 'sp-ico', html: ICONS.mute }) : null,
        st.airplane ? h('span', { class: 'sp-ico', html: ICONS.plane }) : null,
        wifi ? h('span', { class: 'sp-ico', html: ICONS.wifi }) : null,
        st.airplane ? null : h('span', { class: 'sp-ico', html: ICONS.signal }),
        h('span', { class: this.hooks.charging?.() ? 'sp-bat is-charging' : 'sp-bat' }, [h('i', { style: { width: `${bat}%` } }), h('em', { text: String(bat) })]),
      ]),
    );
  }

  applyBrightness(): void {
    const b = this.state.brightness ?? 0.7;
    this.dim.style.opacity = String((1 - b) * 0.75);
  }

  // ------------------------------------------------------------ lock screen

  private lockView(): HTMLElement {
    const dots = h(
      'div',
      { class: 'sp-dots' },
      [0, 1, 2, 3].map((i) => h('i', { class: i < this.code.length ? 'on' : undefined })),
    );
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k) =>
      k === ''
        ? h('span', { class: 'sp-key sp-key--empty' })
        : h('button', { class: 'sp-key', type: 'button', text: k, onclick: () => this.press(k === '⌫' ? 'del' : k) }),
    );
    return h('div', { class: this.lockMsg ? 'sp-lock is-bad' : 'sp-lock', style: { background: this.spec.layout.wallpaper } }, [
      h('div', { class: 'sp-lock-time', text: this.hooks.clock() }),
      h('div', { class: 'sp-lock-date', text: this.dateLine() }),
      h('div', { class: 'sp-lock-msg', text: tr(this.lockMsg ?? UI.lock) }),
      dots,
      h('div', { class: 'sp-keypad' }, keys),
      h('button', {
        class: 'sp-putdown',
        type: 'button',
        text: tr(UI.put),
        onclick: () => {
          audio.phoneKey('back');
          this.hooks.close();
        },
      }),
    ]);
  }

  private press(k: string): void {
    if (this.busy) return;
    if (k === 'del') this.code = this.code.slice(0, -1);
    else if (this.code.length < 4) this.code += k;
    else return;
    audio.phoneKey(k === 'del' ? 'del' : 'digit'); // a keypad click, never the CCTV crackle of menu select
    this.lockMsg = null;
    this.draw();
    if (this.code.length < 4) return;
    this.busy = true;
    // exact four-digit string compare: the keypad and the number keys only ever add single digits
    if (this.code === String(this.spec.passcode).trim()) {
      this.state.unlocked = true;
      audio.phoneKey('ok');
      this.hooks.unlocked?.();
      this.hooks.changed();
      this.after(350, () => {
        this.busy = false;
        this.code = '';
        this.show({ kind: 'home' });
      });
      return;
    }
    audio.phoneKey('error');
    this.lockMsg = UI.wrong;
    this.draw();
    this.after(700, () => {
      this.busy = false;
      this.code = '';
      this.lockMsg = null;
      if (this.cur.kind === 'lock') this.draw();
    });
  }

  private dateLine(): string {
    const d = new Date(`${this.data.today}T00:00:00`);
    return tr({ ko: `${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW_KO[d.getDay()]}요일`, en: `${DOW_EN[d.getDay()]}, ${d.toLocaleString('en', { month: 'short' })} ${d.getDate()}` });
  }

  // ------------------------------------------------------------ home, drawer, recents

  private appButton(app: AppId): HTMLElement {
    const a = APPS[app];
    const n = a.badge?.(this.ctx({ app, page: 'main' })) ?? 0;
    return h('button', { class: 'sp-app', type: 'button', 'aria-label': tr(a.label), onclick: () => this.open(app) }, [
      h('span', { class: `sp-icon sp-icon--${app}`, html: icon(app) }),
      h('span', { class: 'sp-label', text: tr(a.label) }),
      n > 0 ? h('b', { class: 'sp-badge', text: String(n) }) : null,
    ]);
  }

  private homeView(): HTMLElement {
    const L = this.spec.layout;
    const top =
      L.top === 'clock'
        ? h('div', { class: 'sp-home-clock' }, [h('small', { text: this.timeLabel(this.hooks.clock()).split(' ')[0] }), h('b', { text: this.timeLabel(this.hooks.clock()).split(' ')[1] ?? '' })])
        : this.agendaWidget();
    return h('div', { class: 'sp-home', style: { background: L.wallpaper } }, [
      top,
      h('div', { class: 'sp-home-spacer' }),
      h('div', { class: 'sp-grid' }, L.grid.map((a) => (typeof a === 'string' ? this.appButton(a) : this.folderButton(a)))),
      L.search
        ? h('button', { class: 'sp-search', type: 'button', onclick: () => this.open('chrome', 'search') }, [
            h('span', { class: 'sp-search-g', html: ICONS.search }),
            h('span', { class: 'sp-search-text', text: tr(UI.search) }),
            h('span', { class: 'sp-search-g', html: ICONS.mic }),
            h('span', { class: 'sp-search-g', html: ICONS.lens }),
          ])
        : null,
      h('div', { class: 'sp-dock' }, [
        ...L.dock.map((a) => this.appButton(a)),
        h('button', { class: 'sp-app', type: 'button', 'aria-label': tr(UI.apps), onclick: () => this.showDrawer() }, [
          h('span', { class: 'sp-icon sp-icon--drawer', html: ICONS.drawer }),
          h('span', { class: 'sp-label', text: tr(UI.apps) }),
        ]),
      ]),
    ]);
  }

  /** A folder tile: the first four apps' icons in a 2x2; tapping opens a panel over the home screen. */
  private folderButton(f: HomeFolder): HTMLElement {
    const n = f.apps.reduce((s, a) => s + (APPS[a].badge?.(this.ctx({ app: a, page: 'main' })) ?? 0), 0);
    const btn = h('button', { class: 'sp-app', type: 'button', 'aria-label': tr(f.folder) }, [
      h('span', { class: 'sp-folder' }, f.apps.slice(0, 4).map((a) => h('span', { class: `sp-folder-mini sp-icon--${a}`, html: icon(a) }))),
      h('span', { class: 'sp-label', text: tr(f.folder) }),
      n > 0 ? h('b', { class: 'sp-badge', text: String(n) }) : null,
    ]);
    btn.addEventListener('click', () => {
      audio.phoneUi('open');
      const home = btn.closest('.sp-home');
      if (!home) return;
      const panel = h('div', { class: 'sp-folder-open' }, [
        h('div', { class: 'sp-folder-panel' }, [h('div', { class: 'sp-folder-title', text: tr(f.folder) }), h('div', { class: 'sp-grid sp-grid--folder' }, f.apps.map((a) => this.appButton(a)))]),
      ]);
      panel.addEventListener('click', (e) => {
        if (e.target === panel) panel.remove();
      });
      home.append(panel);
    });
    return btn;
  }

  /** Aaron's home top: a big clock like the phone's own clock widget (seconds ticking), the date, next calendar items. */
  private agendaWidget(): HTMLElement {
    const today = this.data.today;
    const next = this.data.calendar.filter((e) => e.day >= today && this.shows(e)).sort((a, b) => (a.day + (a.time ?? '')).localeCompare(b.day + (b.time ?? ''))).slice(0, 2);
    const [ap, hm] = this.timeLabel(this.hooks.clock()).split(' ');
    const sec = h('span', { class: 'sp-agenda-sec' });
    const tick = () => {
      if (!sec.isConnected && sec.dataset.on) return;
      sec.dataset.on = '1';
      sec.textContent = ':' + String(new Date().getSeconds()).padStart(2, '0');
      setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    tick();
    return h('button', { class: 'sp-agenda', type: 'button', onclick: () => this.open('calendar') }, [
      h('div', { class: 'sp-agenda-time' }, [h('small', { text: ap ?? '' }), h('b', { text: hm ?? '' }), sec]),
      h('div', { class: 'sp-agenda-date', text: this.dateLine() }),
      ...next.map((e) => h('div', { class: 'sp-agenda-row' }, [h('i', { class: `k-${e.kind}` }), h('span', { text: `${e.day === today ? '' : this.dayLabel(e.day, false) + ' '}${e.time ?? ''} ${tr(e.title)}` })])),
    ]);
  }

  private showDrawer(): void {
    audio.phoneUi('open');
    this.show({ kind: 'drawer' });
  }

  private drawerView(): HTMLElement {
    const all = (Object.keys(APPS) as AppId[]).filter((a) => APPS[a].on(this.data));
    all.sort((a, b) => tr(APPS[a].label).localeCompare(tr(APPS[b].label)));
    return h('div', { class: 'sp-drawer' }, [h('div', { class: 'sp-drawer-title', text: tr(UI.apps) }), h('div', { class: 'sp-grid sp-grid--drawer' }, all.map((a) => this.appButton(a)))]);
  }

  private recentsView(): HTMLElement {
    if (!this.recent.length) return h('div', { class: 'sp-recents' }, [h('p', { class: 'sp-empty', text: tr(UI.recents) })]);
    return h('div', { class: 'sp-recents' }, [
      h(
        'div',
        { class: 'sp-recents-row' },
        this.recent.map((a) =>
          h('button', { class: 'sp-recent-card', type: 'button', onclick: () => this.resume(a) }, [
            h('span', { class: 'sp-icon', html: icon(a) }),
            h('b', { text: tr(APPS[a].label) }),
          ]),
        ),
      ),
      h('button', {
        class: 'sp-pill',
        type: 'button',
        text: tr(UI.closeAll),
        onclick: () => {
          this.recent = [];
          this.left.clear();
          this.home();
        },
      }),
    ]);
  }

  private navBtn(kind: 'recents' | 'home' | 'back', label: string, f: () => void): HTMLElement {
    return h('button', { class: `sp-nav-btn sp-nav-${kind}`, type: 'button', 'aria-label': label, html: ICONS[`nav_${kind}`], onclick: () => !this.callLayer && f() });
  }

  // ------------------------------------------------------------ calls

  private callScreen(who: Contact | undefined, number: string, label: Tx, btns: HTMLElement[], extra?: HTMLElement): HTMLElement {
    const name = who ? tr(who.name) : number;
    return h('div', { class: 'sp-call' }, [
      h('div', { class: 'sp-call-label', text: tr(label) }),
      // the caller's picture where the phone has one (2026-12-21)
      who?.photo
        ? h('div', { class: 'sp-call-avatar sp-call-avatar--photo', style: { backgroundImage: `url(${who.photo})` } })
        : h('div', { class: 'sp-call-avatar', text: name.slice(0, 1) }),
      h('div', { class: 'sp-call-name', text: name }),
      h('div', { class: 'sp-call-num', text: who ? `${who.sub ? tr(who.sub) + ' · ' : ''}${who.number}` : '' }),
      extra ?? null,
      h('div', { class: 'sp-call-btns' }, btns),
    ]);
  }

  private setCall(el: HTMLElement | null): void {
    clearInterval(this.callTimer);
    this.callLayer?.remove();
    this.callLayer = el;
    if (el) {
      this.screen.parentElement?.append(el);
      // keyboard focus goes to the call's main button: end on a live call (never the decorative record button,
      // whose focus box read as a stray square), the first button on the ringing screen
      requestAnimationFrame(() => (el.querySelector<HTMLElement>('.sp-lc-end') ?? el.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true }));
    }
  }

  /** The ringing screen. The game resolves the call through the callbacks. */
  showIncoming(who: Contact | undefined, number: string, answer: () => void, decline: () => void): void {
    const yes = h('button', { class: 'sp-cbtn sp-cbtn--yes', type: 'button', 'aria-label': tr(UI.answer), html: ICONS.c_answer, onclick: answer });
    const no = h('button', { class: 'sp-cbtn sp-cbtn--no', type: 'button', 'aria-label': tr(UI.decline), html: ICONS.c_hangup, onclick: decline });
    const el = this.callScreen(who, number, UI.incoming, [no, yes]);
    el.classList.add('is-ringing');
    this.setCall(el);
    // ringing is heard, not seen: the buzz sound plays (chapter startRingBuzz); the phone on screen stays still
  }

  /**
   * The live-call screen, laid out like a real phone's: the status (or the timer) on top, the name large,
   * a 3 x 2 grid of call controls and a round end button. The controls only light up (no game effect);
   * video and mute are greyed out as on the reference.
   */
  private liveCall(who: Contact | undefined, number: string, status: HTMLElement, end: () => void): HTMLElement {
    const name = who ? tr(who.name) : number;
    const ctl = (ic: string, label: Tx, off = false) => {
      const b = h('button', { class: `sp-lc-ctl${off ? ' is-off' : ''}`, type: 'button', disabled: off || undefined }, [
        h('span', { class: 'sp-lc-ic', html: ICONS[ic as keyof typeof ICONS] }),
        h('span', { text: tr(label) }),
      ]);
      if (!off) b.addEventListener('click', () => (b.classList.toggle('is-on'), audio.phoneUi('toggle')));
      return b;
    };
    const hang = h('button', { class: 'sp-lc-end', type: 'button', 'aria-label': tr(UI.end), html: ICONS.c_hangup, onclick: end });
    return h('div', { class: 'sp-call sp-call--live' }, [
      status,
      who?.photo ? h('div', { class: 'sp-lc-photo', style: { backgroundImage: `url(${who.photo})` } }) : null,
      h('div', { class: 'sp-lc-name', text: name }),
      h('div', { class: 'sp-lc-sub', text: who ? `${who.sub ? tr(who.sub) + ' · ' : ''}${who.number}` : '' }),
      h('div', { class: 'sp-lc-grid' }, [
        ctl('c_record', UI.cRecord),
        ctl('c_video', UI.cVideo, true),
        ctl('c_bt', UI.cBt),
        ctl('c_speaker', UI.cSpeaker),
        ctl('c_mute', UI.cMute, true),
        ctl('c_keypad', UI.cKeypad),
      ]),
      h('div', { class: 'sp-lc-endrow' }, [hang]),
    ]);
  }

  /**
   * The in-call screen. `elapsed` gives the call's seconds (the game's call clock, which a pause holds). While `canEnd`
   * says no, the end button is dimmed; it lights up when the call may be hung up (the game itself holds back `end`).
   */
  showInCall(who: Contact | undefined, number: string, elapsed: () => number, end: () => void, canEnd: () => boolean = () => true): void {
    const timer = h('div', { class: 'sp-lc-status', text: '00:00' });
    const el = this.liveCall(who, number, timer, end);
    // marks a call in progress: the game shows the call's subtitles beside the phone (main.css)
    el.classList.add('sp-in-call');
    this.setCall(el);
    // aria-disabled, not disabled: the button keeps the keyboard focus, so Enter hangs up once it lights up
    const hang = el.querySelector<HTMLElement>('.sp-lc-end');
    const tick = () => {
      hang?.setAttribute('aria-disabled', String(!canEnd()));
      const s = Math.max(0, Math.floor(elapsed()));
      timer.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    };
    tick();
    this.callTimer = window.setInterval(tick, 250);
  }

  /** Dialled, not picked up yet; the game goes on to showInCall when it is. */
  showCalling(who: Contact | undefined, number: string): void {
    const el = this.liveCall(who, number, h('div', { class: 'sp-lc-status', text: tr(UI.calling) }), () => {});
    el.querySelector('.sp-lc-end')?.setAttribute('aria-disabled', 'true');
    this.setCall(el);
  }

  clearCall(): void {
    this.setCall(null);
    this.refresh();
  }

  get inCallScreen(): boolean {
    return this.callLayer !== null;
  }

  /** Dials a number. The game may take the call; otherwise it rings out unanswered. */
  dial(number: string, contactId?: string): void {
    const who = contactId ? this.contact(contactId) : this.data.contacts.find((c) => c.number.replace(/\D/g, '') === number.replace(/\D/g, ''));
    if (this.hooks.dial?.(who, number)) return;
    const st = this.state;
    st.dialed = [...(st.dialed ?? []), { who: who?.id ?? number, time: this.hooks.clock() }];
    this.hooks.changed();
    audio.phoneUi('open');
    const end = () => {
      this.clearCall();
      audio.phoneUi('close');
    };
    const status = h('div', { class: 'sp-lc-status', text: tr(UI.calling) });
    this.setCall(this.liveCall(who, number, status, end));
    const stop = audio.ringback();
    this.after(5200, () => {
      stop();
      if (!this.callLayer) return;
      status.textContent = tr(UI.noAnswer);
      this.after(1400, () => this.callLayer && end());
    });
    this.onLeave(stop);
  }
}
