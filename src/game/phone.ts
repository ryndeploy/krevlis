import type * as THREE from 'three';
import { h, input, type Layer } from '../core/stage';
import { audio } from '../systems/audio';
import { settings } from '../systems/settings';
import type { PhoneState } from '../systems/save';
import { tr, type Tx } from './text';
import type { Player } from './player';
import './phone.css';

/**
 * The victim's phone, opened in the world. The camera turns to the handset,
 * then a phone screen (a DOM layer sized to a phone) is shown over the room.
 * Nothing floats beside it: the screen is the only UI. Lock state and what
 * has been looked at live in `PhoneState` so they survive closing the phone.
 */

export interface PhoneMsg {
  from: 'them' | 'me';
  text: Tx;
  /** Evidence id secured the first time this thread is opened. */
  ev?: string;
}
export interface PhoneThread {
  id: string;
  who: Tx;
  time: Tx;
  msgs: PhoneMsg[];
}
export interface PhoneCall {
  time: Tx;
  who: Tx;
  kind: Tx;
  hot?: boolean;
}
export interface PhoneContact {
  name: Tx;
  number: string;
}
export interface PhonePhoto {
  id: string;
  caption: Tx;
  detail: Tx;
  /** CSS colour standing in for the picture until the photo art exists. */
  tone: string;
  ev?: string;
}
export interface PhoneNote {
  id: string;
  title: Tx;
  body: Tx;
}
export interface PhoneRecording {
  id: string;
  title: Tx;
  length: string;
  transcript: Tx;
  ev?: string;
}
export interface PhoneContent {
  passcode: string;
  clock: string;
  threads: PhoneThread[];
  calls: PhoneCall[];
  contacts: PhoneContact[];
  photos: PhonePhoto[];
  notes: PhoneNote[];
  recordings: PhoneRecording[];
}

export interface PhoneHooks {
  /** The passcode was entered correctly. */
  unlocked(): void;
  /** Something was looked at for the first time. */
  changed(): void;
  /** A flagged message, photo or recording was opened: secure it as evidence. */
  evidence(id: string): void;
  hasEvidence(id: string): boolean;
}

type App = 'messages' | 'calls' | 'contacts' | 'photos' | 'notes' | 'recordings';
type View = { kind: 'lock' } | { kind: 'home' } | { kind: 'app'; app: App; open: string | null };
interface Pose {
  yaw: number;
  pitch: number;
  fov: number;
}

const T = (ko: string, en: string): Tx => ({ ko, en });

const APPS: { app: App; glyph: string; label: Tx }[] = [
  { app: 'messages', glyph: '✉', label: T('메시지', 'Messages') },
  { app: 'calls', glyph: '✆', label: T('통화 기록', 'Calls') },
  { app: 'contacts', glyph: '◎', label: T('연락처', 'Contacts') },
  { app: 'photos', glyph: '▣', label: T('사진첩', 'Photos') },
  { app: 'notes', glyph: '≡', label: T('메모', 'Notes') },
  { app: 'recordings', glyph: '●', label: T('녹음 파일', 'Voice Memos') },
];
const APP_LABEL = Object.fromEntries(APPS.map((a) => [a.app, a.label])) as Record<App, Tx>;
/** Bottom row of the home screen: the four apps used most. */
const DOCK: App[] = ['calls', 'messages', 'photos', 'notes'];

const UI = {
  lock: T('암호를 입력하세요', 'Enter passcode'),
  wrong: T('잘못된 암호입니다', 'Wrong passcode'),
  back: T('뒤로', 'Back'),
  empty: T('기록이 없습니다', 'Nothing here'),
  logged: T('증거로 등록됨', 'Logged as evidence'),
  play: T('재생', 'Play'),
  playing: T('재생 중…', 'Playing…'),
  transcript: T('녹취', 'Transcript'),
  hint: T('ESC: 닫기  ·  숫자 키: 암호 입력', 'ESC: close  ·  number keys: passcode'),
  close: T('닫기', 'Close'),
  search: T('검색', 'Search'),
};

const SHOW_MS = 550;
const PHONE_FOV = 30;
const PLAY_MS = 1800;
const UNLOCK_MS = 350;
const WRONG_MS = 700;

export class PhoneView implements Layer {
  private root: HTMLElement | null = null;
  private body: HTMLElement | null = null;
  private view: View = { kind: 'lock' };
  private trail: View[] = [];
  private code = '';
  private lockMsg: Tx | null = null;
  private busy = false;
  private playing: string | null = null;
  private raf = 0;
  private timers: number[] = [];
  private finish: (() => void) | null = null;

  constructor(
    private parent: HTMLElement,
    private player: Player,
    private content: PhoneContent,
    private state: PhoneState,
    private hooks: PhoneHooks,
    private target: THREE.Vector3,
  ) {}

  /** Turns to the handset, shows the screen until it is closed, then turns back out. */
  async run(): Promise<void> {
    const cam = this.player.camera;
    const d = this.target.clone().sub(cam.position);
    const yaw = Math.atan2(-d.x, -d.z);
    const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    // turn the shorter way round
    let from = this.player.yaw;
    while (yaw - from > Math.PI) from += Math.PI * 2;
    while (yaw - from < -Math.PI) from -= Math.PI * 2;
    await this.tween({ yaw: from, pitch: this.player.pitch, fov: cam.fov }, { yaw, pitch, fov: PHONE_FOV });

    this.view = this.state.unlocked ? { kind: 'home' } : { kind: 'lock' };
    this.mount();
    await new Promise<void>((resolve) => (this.finish = resolve));
    // keep the direction the player ends up looking, only zoom back out
    await this.tween(
      { yaw: this.player.yaw, pitch: this.player.pitch, fov: cam.fov },
      { yaw: this.player.yaw, pitch: this.player.pitch, fov: settings.get().controls.fov },
    );
  }

  /** Stops everything at once (the chapter is being left). */
  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.unmount();
    const done = this.finish;
    this.finish = null;
    done?.();
  }

  onKey(e: KeyboardEvent): boolean {
    if (this.view.kind === 'lock') {
      if (/^[0-9]$/.test(e.key)) this.press(e.key);
      else if (e.code === 'Backspace') this.press('del');
      else if (e.code === 'Escape') this.shut();
      return true; // modal: nothing behind the phone reacts
    }
    if (e.code === 'Escape' || e.code === 'Backspace') this.back();
    return true;
  }

  // ------------------------------------------------------------ camera

  private tween(a: Pose, b: Pose): Promise<void> {
    return new Promise((resolve) => {
      const t0 = performance.now();
      const step = (now: number) => {
        const k0 = Math.min(1, (now - t0) / SHOW_MS);
        const k = 1 - Math.pow(1 - k0, 3);
        this.pose(a.yaw + (b.yaw - a.yaw) * k, a.pitch + (b.pitch - a.pitch) * k, a.fov + (b.fov - a.fov) * k);
        if (k0 < 1) this.raf = requestAnimationFrame(step);
        else resolve();
      };
      this.raf = requestAnimationFrame(step);
    });
  }

  private pose(yaw: number, pitch: number, fov: number): void {
    this.player.yaw = yaw;
    this.player.pitch = pitch;
    const cam = this.player.camera;
    cam.fov = fov;
    cam.updateProjectionMatrix();
    cam.rotation.set(pitch, yaw, 0);
  }

  // ------------------------------------------------------------ mounting

  private mount(): void {
    this.body = h('div', { class: 'phn-body' });
    this.root = h('div', { class: 'phn', role: 'dialog', 'aria-modal': 'true' }, [
      h('div', { class: 'phn-device' }, [
        h('div', { class: 'phn-status' }, [h('span', { text: this.content.clock }), h('span', { text: '▮▮▮' })]),
        this.body,
      ]),
      h('div', { class: 'phn-hint', text: tr(UI.hint) }),
    ]);
    // a click on the dimmed room outside the phone closes it too
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.shut();
    });
    this.parent.append(this.root);
    input.push(this);
    this.draw();
  }

  private unmount(): void {
    input.remove(this);
    this.root?.remove();
    this.root = null;
    this.body = null;
    for (const id of this.timers) window.clearTimeout(id);
    this.timers = [];
    this.playing = null;
  }

  private shut(): void {
    this.unmount();
    const done = this.finish;
    this.finish = null;
    done?.();
  }

  // ------------------------------------------------------------ navigation

  private draw(): void {
    if (!this.body) return;
    const v = this.view;
    this.body.replaceChildren(
      v.kind === 'lock' ? this.lockView() : v.kind === 'home' ? this.homeView() : this.appView(v.app, v.open),
    );
  }

  private go(v: View): void {
    this.trail.push(this.view);
    this.view = v;
    audio.select();
    this.draw();
  }

  private openItem(app: App, id: string): void {
    this.view = { kind: 'app', app, open: id };
    audio.select();
    this.draw();
  }

  private back(): void {
    audio.back();
    const v = this.view;
    if (v.kind === 'home') {
      this.shut();
      return;
    }
    if (v.kind === 'app' && v.open !== null) {
      this.view = { kind: 'app', app: v.app, open: null };
      this.draw();
      return;
    }
    this.view = this.trail.pop() ?? { kind: 'home' };
    this.draw();
  }

  // ------------------------------------------------------------ lock screen

  private lockView(): HTMLElement {
    const dots = h(
      'div',
      { class: 'phn-dots' },
      [0, 1, 2, 3].map((i) => h('i', { class: i < this.code.length ? 'on' : undefined })),
    );
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k) =>
      k === ''
        ? h('span', { class: 'phn-key phn-key--empty' })
        : h('button', {
            class: 'phn-key',
            type: 'button',
            'aria-label': k === '⌫' ? 'delete' : k,
            text: k,
            onclick: () => this.press(k === '⌫' ? 'del' : k),
          }),
    );
    return h('div', { class: this.lockMsg ? 'phn-lock phn-lock--bad' : 'phn-lock' }, [
      h('div', { class: 'phn-clock-big', text: this.content.clock }),
      h('div', { class: 'phn-lock-msg', text: tr(this.lockMsg ?? UI.lock) }),
      dots,
      h('div', { class: 'phn-keypad' }, keys),
      this.closeButton(),
    ]);
  }

  private press(k: string): void {
    if (this.busy) return;
    if (k === 'del') this.code = this.code.slice(0, -1);
    else if (this.code.length < 4) this.code += k;
    else return;
    audio.select();
    this.lockMsg = null;
    this.draw();
    if (this.code.length === 4) this.check();
  }

  private check(): void {
    this.busy = true;
    if (this.code === this.content.passcode) {
      this.state.unlocked = true;
      this.hooks.unlocked();
      this.timers.push(
        window.setTimeout(() => {
          this.busy = false;
          this.code = '';
          this.view = { kind: 'home' };
          this.draw();
        }, UNLOCK_MS),
      );
      return;
    }
    audio.back();
    this.lockMsg = UI.wrong;
    this.draw();
    this.timers.push(
      window.setTimeout(() => {
        this.busy = false;
        this.code = '';
        this.lockMsg = null;
        this.draw();
      }, WRONG_MS),
    );
  }

  // ------------------------------------------------------------ home screen

  /** Mouse way out of the phone; ESC does the same. */
  private closeButton(): HTMLElement {
    return h('button', { class: 'phn-close', type: 'button', text: tr(UI.close), onclick: () => this.shut() });
  }

  private homeView(): HTMLElement {
    return h('div', { class: 'phn-home' }, [
      h('div', { class: 'phn-clock-big phn-clock-small', text: this.content.clock }),
      h('div', { class: 'phn-search' }, [h('span', { class: 'phn-search-dot' }), h('span', { text: tr(UI.search) })]),
      h('div', { class: 'phn-grid' }, APPS.map((a) => this.appButton(a.app))),
      h('div', { class: 'phn-dock' }, DOCK.map((app) => this.appButton(app))),
      this.closeButton(),
    ]);
  }

  private appButton(app: App): HTMLElement {
    const a = APPS.find((x) => x.app === app)!;
    const n = this.unseen(app);
    return h('button', { class: 'phn-app', type: 'button', 'aria-label': tr(a.label), onclick: () => this.go({ kind: 'app', app, open: null }) }, [
      h('span', { class: 'phn-icon', 'aria-hidden': 'true', text: a.glyph }),
      h('span', { class: 'phn-label', text: tr(a.label) }),
      n > 0 ? h('b', { class: 'phn-badge', text: String(n) }) : null,
    ]);
  }

  private keysOf(app: App): string[] {
    switch (app) {
      case 'messages':
        return this.content.threads.map((t) => t.id);
      case 'photos':
        return this.content.photos.map((p) => p.id);
      case 'notes':
        return this.content.notes.map((n) => n.id);
      case 'recordings':
        return this.content.recordings.map((r) => r.id);
      default:
        return [];
    }
  }

  private unseen(app: App): number {
    return this.keysOf(app).filter((k) => !this.state.seen.includes(k)).length;
  }

  /** A small mark on anything not yet looked at. */
  private fresh(key: string): HTMLElement | null {
    return this.state.seen.includes(key) ? null : h('i', { class: 'phn-new' });
  }

  private chip(ev: string | undefined): HTMLElement | null {
    return ev && this.hooks.hasEvidence(ev) ? h('span', { class: 'phn-chip', text: tr(UI.logged) }) : null;
  }

  /** Marks an item as looked at, and secures its evidence the first time. */
  private seeItem(key: string, ev?: string): void {
    if (!this.state.seen.includes(key)) {
      this.state.seen.push(key);
      this.hooks.changed();
    }
    if (ev) this.hooks.evidence(ev);
  }

  // ------------------------------------------------------------ apps

  private appView(app: App, open: string | null): HTMLElement {
    const head = h('div', { class: 'phn-head' }, [
      h('button', { class: 'phn-back', type: 'button', 'aria-label': tr(UI.back), text: '‹', onclick: () => this.back() }),
      h('span', { class: 'phn-title', text: tr(APP_LABEL[app]) }),
    ]);
    const inner = open === null ? this.listView(app) : this.detailView(app, open);
    return h('div', { class: 'phn-app-view' }, [head, h('div', { class: 'phn-scroll' }, [inner])]);
  }

  private listView(app: App): HTMLElement {
    const c = this.content;
    switch (app) {
      case 'messages':
        return h(
          'div',
          { class: 'phn-list' },
          c.threads.map((th) => {
            const last = th.msgs[th.msgs.length - 1];
            return h('button', { class: 'phn-row', type: 'button', onclick: () => this.openItem('messages', th.id) }, [
              h('div', { class: 'phn-row-main' }, [
                h('b', { text: tr(th.who) }),
                h('span', { class: 'phn-sub', text: last ? tr(last.text) : '' }),
              ]),
              h('time', { class: 'phn-time', text: tr(th.time) }),
              this.fresh(th.id),
            ]);
          }),
        );
      case 'calls':
        return h(
          'div',
          { class: 'phn-list' },
          c.calls.map((r) =>
            h('div', { class: r.hot ? 'phn-row phn-row--hot' : 'phn-row' }, [
              h('div', { class: 'phn-row-main' }, [h('b', { text: tr(r.who) }), h('span', { class: 'phn-sub', text: tr(r.kind) })]),
              h('time', { class: 'phn-time', text: tr(r.time) }),
            ]),
          ),
        );
      case 'contacts':
        return h(
          'div',
          { class: 'phn-list' },
          c.contacts.map((k) =>
            h('div', { class: 'phn-row' }, [
              h('div', { class: 'phn-row-main' }, [h('b', { text: tr(k.name) }), h('span', { class: 'phn-sub mono', text: k.number })]),
            ]),
          ),
        );
      case 'photos':
        return h(
          'div',
          { class: 'phn-grid-photos' },
          c.photos.map((p) =>
            h('button', { class: 'phn-tile', type: 'button', style: { background: p.tone }, onclick: () => this.openItem('photos', p.id) }, [
              h('span', { class: 'phn-tile-cap', text: tr(p.caption) }),
              this.fresh(p.id),
            ]),
          ),
        );
      case 'notes':
        return h(
          'div',
          { class: 'phn-list' },
          c.notes.map((n) =>
            h('button', { class: 'phn-row', type: 'button', onclick: () => this.openItem('notes', n.id) }, [
              h('div', { class: 'phn-row-main' }, [h('b', { text: tr(n.title) })]),
              this.fresh(n.id),
            ]),
          ),
        );
      case 'recordings':
        return h(
          'div',
          { class: 'phn-list' },
          c.recordings.map((r) => {
            const heard = this.state.seen.includes(r.id);
            return h('div', { class: 'phn-row phn-rec' }, [
              h('div', { class: 'phn-row-main' }, [
                h('b', { text: tr(r.title) }),
                h('span', { class: 'phn-sub mono', text: r.length }),
                heard ? h('p', { class: 'phn-transcript', text: `${tr(UI.transcript)}: ${tr(r.transcript)}` }) : null,
                heard ? this.chip(r.ev) : null,
              ]),
              h('button', {
                class: 'phn-play',
                type: 'button',
                text: this.playing === r.id ? tr(UI.playing) : tr(UI.play),
                disabled: this.playing !== null,
                onclick: () => this.play(r),
              }),
            ]);
          }),
        );
    }
  }

  private play(r: PhoneRecording): void {
    if (this.playing !== null) return;
    this.playing = r.id;
    this.draw();
    this.timers.push(
      window.setTimeout(() => {
        this.playing = null;
        this.seeItem(r.id, r.ev);
        this.draw();
      }, PLAY_MS),
    );
  }

  private detailView(app: App, id: string): HTMLElement {
    const c = this.content;
    if (app === 'messages') {
      const th = c.threads.find((x) => x.id === id);
      if (!th) return h('p', { class: 'phn-body-text', text: tr(UI.empty) });
      this.seeItem(th.id);
      for (const m of th.msgs) if (m.ev) this.hooks.evidence(m.ev);
      return h('div', { class: 'phn-thread' }, [
        h('div', { class: 'phn-sub', text: tr(th.who) + '  ·  ' + tr(th.time) }),
        ...th.msgs.map((m) =>
          h('div', { class: `phn-bubble phn-bubble--${m.from}` }, [h('p', { text: tr(m.text) }), this.chip(m.ev)]),
        ),
      ]);
    }
    if (app === 'photos') {
      const p = c.photos.find((x) => x.id === id);
      if (!p) return h('p', { class: 'phn-body-text', text: tr(UI.empty) });
      this.seeItem(p.id, p.ev);
      return h('div', { class: 'phn-photo-view' }, [
        h('div', { class: 'phn-photo', style: { background: p.tone } }, [h('span', { class: 'phn-tile-cap', text: tr(p.caption) })]),
        h('p', { class: 'phn-body-text', text: tr(p.detail) }),
        this.chip(p.ev),
      ]);
    }
    if (app === 'notes') {
      const n = c.notes.find((x) => x.id === id);
      if (!n) return h('p', { class: 'phn-body-text', text: tr(UI.empty) });
      this.seeItem(n.id);
      return h('div', { class: 'phn-note' }, [h('h3', { text: tr(n.title) }), h('p', { class: 'phn-body-text', text: tr(n.body) })]);
    }
    return h('p', { class: 'phn-body-text', text: tr(UI.empty) });
  }
}
