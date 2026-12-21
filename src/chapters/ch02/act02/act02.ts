import * as THREE from 'three';
import { applyI18n } from '../../../i18n';
import { h as el, input, type Layer } from '../../../core/stage';
import { audio } from '../../../systems/audio';
import { WEATHERS, type GameState } from '../../../systems/save';
import type { Weather } from '../../../systems/audio';
import { tr, type Tx } from '../../../game/text';
import { SignLog } from '../../../game/signLog';
import { EvidencePopup } from '../../../game/evidencePopup';
import type { TenementZoneOpts } from '../../../world/tenement/zone';
import { type Act, type ChapterHost, type Spawn } from '../chapter';
import { EVIDENCE } from '../../ch01/data';
import { ACT01_EVIDENCE } from '../act01/data';
import {
  ACT02_EVIDENCE, ACT02_STEPS, CHECKS, CHOICE3, CHOICE3_REPLY, CHOICE4, CHOICE_KEY, CLOCK, CUSTODY, DAVID_CALL, ELLIS_COFFEE,
  ELLIS_DESKLOG, ELLIS_SUPER, HELENA_OUT, MAYA_AFTER, MAYA_NOPHONE, MAYA_OPEN, NAMES, OBJ, STRIP, type Act02Step, type Choice3,
} from './data';

/**
 * CHAPTER 02 · ACT 02 "THE CASE FILE" (design: ACT 02 세부 설계). In the station ACT 01 built: the evidence goes to
 * Maya on a signed custody form (E-19), Ellis brings coffee and the desk log (choice 3), David phones the preliminary
 * (E-20), the time of death goes up on the case board's timeline (choice 4), Helena's one line on the way out, the
 * pool car's keys, the car: ACT 02's closing.
 *
 * Steps: start → handover_done → ellis_done → call_done → board_done → done. A loaded game restarts at its step.
 */
export class Act02 implements Act {
  readonly building: TenementZoneOpts = { floors: ['B1', '1F', '2F', '3F', '4F'], doors: { '1F:stair': 'open' }, liftsOut: true };
  readonly evidence = [...ACT01_EVIDENCE, ...ACT02_EVIDENCE];
  private host!: ChapterHost;
  private busy = false;
  private ringing = false;
  private ringAt = 0;

  constructor(private st: GameState) {
    if (!ACT02_STEPS.includes(st.ch02.step as Act02Step)) st.ch02.step = 'start';
  }

  private get step(): Act02Step {
    return this.st.ch02.step as Act02Step;
  }
  private set step(s: Act02Step) {
    this.st.ch02.step = s;
  }
  private get f(): Record<string, boolean> {
    return this.st.ch02.flags;
  }
  /**
   * This play's weather (C-03): the one picked when the game was started. A save from before the pick (made before
   * the weather was built) gets one now, kept in its flags from here on, so it is not picked again.
   */
  private weather(): Weather {
    const have = WEATHERS.find((w) => this.f[`weather.${w}`]);
    if (have) return have;
    const w = WEATHERS[Math.floor(Math.random() * WEATHERS.length)];
    this.f[`weather.${w}`] = true;
    return w;
  }

  private has(id: string): boolean {
    return this.st.evidence.includes(id);
  }

  // ================================================================ setup

  setup(host: ChapterHost): void {
    this.host = host;
    const Z = host.world.zones.station;
    const L = Z.L;
    const A = Z.anchors;
    const P = Z.people;
    host.world.openBriefDoor();
    host.setWeather(this.weather());
    // 06:00 when the act opens, 06:20 from David's call on (CLOCK)
    host.world.setStationTime(this.step === 'start' || this.step === 'handover_done' || this.step === 'ellis_done' ? 360 : 380);
    // the briefing is over: Helena out of the room (she passes the door at the end), Ellis by Aaron's desk, Maya at intake
    P.helena.visible = false;
    P.ellisIn.visible = true;
    P.ellisIn.position.set(4.0, 5, 13.9);
    P.ellisIn.rotation.y = -Math.PI / 2;
    // Maya behind the evidence window's grille (the evidence intake on 2F, south of the corridor), standing
    P.maya.visible = true;
    P.maya.position.set(12.2, 5, 8.3);
    P.maya.rotation.y = Math.PI;
    if (P.ellisLot) P.ellisLot.visible = false;

    const wood = L.mat({ color: 0x4a3f33, roughness: 0.8 });
    const paper = L.mat({ color: 0xd9d4c2, roughness: 0.9 });
    // the evidence intake is the evidence room's window on the corridor (station plan)
    A.intake = A.evidenceWindow;
    // Ellis's two paper cups on Aaron's desk
    const cupMat = L.mat({ color: 0xe8e2d2, roughness: 0.7 });
    for (const dx of [0, 0.12]) {
      const c = new THREE.Mesh(L.track(new THREE.CylinderGeometry(0.04, 0.032, 0.12, 12)), cupMat);
      c.position.set(5.0 - dx, 5.82, 13.0);
      L.root.add(c);
    }
    A.coffee2 = L.proxy([4.95, 5.85, 13.0], [0.3, 0.16, 0.2]);
    A.ellisNow = L.proxy([4.0, 6.0, 13.9], [0.6, 1.8, 0.6]);
    // the car key board inside the Homicide door (2F), on its south wall (x 6.5..7.7)
    L.box([6.5, 6.2, 11.07], [7.7, 6.7, 11.11], wood);
    for (let i = 0; i < 6; i++) L.box([6.65 + i * 0.18, 6.42, 11.11], [6.7 + i * 0.18, 6.5, 11.12], paper);
    A.keys = L.proxy([7.1, 6.45, 11.14], [1.2, 0.6, 0.12]);
    // the pool car (x 8..10.2, z -11..-6.5, the yard 0.45 under the floor), its driver's door on the east side
    A.poolcar = L.proxy([7.95, 0.55, -8.9], [0.2, 1.2, 1.4]);

    const busyOff = () => !this.busy;
    host.add('station', 'intake', NAMES.intake, 'use', () => void this.handover(), () => busyOff() && this.step === 'start');
    host.add('station', 'ellisNow', NAMES.ellis, 'use', () => void this.ellis(), () => busyOff() && this.step === 'handover_done');
    host.add('station', 'mydesk', NAMES.phone, 'use', () => void this.call(), () => busyOff() && this.step === 'ellis_done');
    host.add('station', 'board', NAMES.board, 'use', () => void this.board(), () => busyOff() && this.step === 'call_done');
    host.add('station', 'keys', NAMES.keys, 'use', () => void this.keys(), () => busyOff() && this.step === 'board_done' && !this.f['a02.keys']);
    host.add('station', 'poolcar', NAMES.car, 'use', () => void this.car(), () => busyOff() && this.step === 'board_done' && !!this.f['a02.keys']);
    const check = (anchor: string, c: { name: Tx; state: Tx }, sound?: () => void) =>
      host.add('station', anchor, c.name, 'check', () => {
        sound?.();
        host.hud.notice(tr(c.state));
      });
    check('ellisdesk', CHECKS.ellisdesk, () => audio.locked());
    check('coffee2', CHECKS.coffee);
  }

  spawn(): Spawn {
    switch (this.step) {
      case 'start':
        // just out of the briefing room on 2F, facing the evidence window
        return { zone: 'station', x: 7.6, z: 10.0, yaw: -Math.PI / 2, y: 5 };
      case 'handover_done':
        return { zone: 'station', x: 12.2, z: 9.9, yaw: Math.PI, y: 5 };
      case 'ellis_done':
      case 'call_done':
        return { zone: 'station', x: 5.5, z: 12.1, yaw: Math.PI, y: 5 };
      default:
        return { zone: 'station', x: 7, z: 19.0, yaw: Math.PI, y: 5 };
    }
  }

  begin(): void {
    const h = this.host;
    // no card here: an ACT is a unit of planning, the player goes straight on from the briefing (룡, 2026-12-20)
    this.f['a02.started'] = true;
    if (this.step === 'ellis_done') this.startRinging();
    if (this.step === 'done') h.queue(() => this.closingCard());
  }

  // ================================================================ per frame

  update(_dt: number, t: number): void {
    const h = this.host;
    if (this.ringing && t - this.ringAt > 3) {
      this.ringAt = t;
      audio.deskRing();
    }
    if (h.mode !== 'play' || this.busy || h.dialogue.busy) return;
    // Helena at the Homicide door as he heads out (once)
    if (this.step === 'board_done' && !this.f['a02.helena'] && h.zoneId === 'station' && h.player.floorY > 4 && h.player.pos.y < 11 && h.player.pos.y > 9 && h.player.pos.x < 8) {
      this.f['a02.helena'] = true;
      void this.helena();
    }
  }

  // ================================================================ the steps

  /** 증거 인계서 (E-19): Maya, the form, Aaron signs; without the phone CSU's bagged one is signed for too (E-05). */
  private async handover(): Promise<void> {
    this.busy = true;
    const h = this.host;
    const phone = this.has('phone');
    await h.run(async () => {
      await h.say(phone ? MAYA_OPEN : [...MAYA_OPEN, ...MAYA_NOPHONE]);
    });
    const rows = [CUSTODY.recorder];
    const sig = await h.overlay(() =>
      new SignLog(h.stage, { rows, mine: CUSTODY.phone, title: CUSTODY.title, sub: CUSTODY.sub, cols: CUSTODY.cols }).run(),
    );
    if (!sig) {
      this.busy = false;
      return;
    }
    audio.paper();
    if (!phone) h.addEvidence('phone', CLOCK.handover);
    h.addEvidence('custody', CLOCK.handover);
    await h.overlay(() => new EvidencePopup(h.stage).show(ACT02_EVIDENCE[0], undefined));
    await h.run(async () => {
      await h.say(MAYA_AFTER);
    });
    this.step = 'handover_done';
    h.setObjective();
    this.busy = false;
  }

  /** Ellis with the coffee: the desk log (with the phone), the super's keys, choice 3. */
  private async ellis(): Promise<void> {
    this.busy = true;
    const h = this.host;
    await h.run(async () => {
      await h.say([...ELLIS_COFFEE, ...(this.has('phone') ? ELLIS_DESKLOG : []), ...ELLIS_SUPER]);
      const pick = (await h.ask(CHOICE3.map((c) => ({ id: c.id, text: c.text })))) as Choice3;
      this.st.choices[CHOICE_KEY.ellis] = pick;
      if (pick === 'silent') await h.wait(1500);
      await h.say(CHOICE3_REPLY[pick]);
    });
    this.step = 'ellis_done';
    h.setObjective();
    this.busy = false;
    await h.wait(1500);
    this.startRinging();
  }

  private startRinging(): void {
    this.ringing = true;
    this.ringAt = -99;
  }

  /** David on the desk phone: the preliminary (E-20). He stays put while on the phone. */
  private async call(): Promise<void> {
    this.busy = true;
    this.host.world.setStationTime(380);
    this.ringing = false;
    const h = this.host;
    audio.door();
    await h.run(async () => {
      await h.wait(400);
      await h.say(DAVID_CALL);
    });
    h.addEvidence('prelim', CLOCK.call);
    await h.overlay(() => new EvidencePopup(h.stage).show(ACT02_EVIDENCE[1], undefined));
    this.step = 'call_done';
    h.setObjective();
    this.busy = false;
  }

  /** The case board: pin the time of death on the timeline (the known times show with it), then choice 4. */
  private async board(): Promise<void> {
    this.busy = true;
    const h = this.host;
    await h.overlay(() => new TimeStrip(h.stage, this.marks()).run());
    const opts = CHOICE4.filter((c) => !c.when || (c.when === 'phone' ? this.has('phone') : this.st.log.includes('witness4')));
    await h.run(async () => {
      const pick = await h.ask(opts.map((c) => ({ id: c.id, text: c.text })));
      this.st.choices[CHOICE_KEY.board] = pick;
      audio.paper();
    });
    this.step = 'board_done';
    h.setObjective();
    this.busy = false;
  }

  /** The timeline's marks (사건 보드 시간 띠): the time of death, and what is known when it is known. */
  private marks(): Mark[] {
    const m: Mark[] = [{ from: 180, to: 300, text: STRIP.tod, label: STRIP.todSpan, band: true }];
    if (this.st.log.includes('witness4')) m.push({ from: 240, text: STRIP.door, label: '04:00~' });
    if (this.has('phone')) m.push({ from: 250, text: STRIP.call, label: '04:10' });
    m.push({ from: 306, text: STRIP.left, label: '05:06' }, { from: 308, text: STRIP.log, label: '05:08' });
    return m;
  }

  private async helena(): Promise<void> {
    this.busy = true;
    const h = this.host;
    const H = h.world.zones.station.people.helena;
    H.position.set(5.5, 5, 10.0);
    H.rotation.y = -Math.PI / 2;
    H.visible = true;
    await h.run(async () => {
      await h.say(HELENA_OUT);
    });
    H.visible = false;
    this.busy = false;
  }

  private async keys(): Promise<void> {
    this.f['a02.keys'] = true;
    audio.paper();
    this.host.hud.notice(tr({ ko: '공용차 열쇠', en: 'Pool car keys' }));
  }

  private async car(): Promise<void> {
    this.busy = true;
    audio.carDoor();
    this.step = 'done';
    await this.closingCard();
    this.busy = false;
  }

  /** CHECK-ONLY (확인용): marks where the built story ends for now (ACT 03 is not built). Goes when CHAPTER 02 is bundled. */
  private async closingCard(): Promise<void> {
    const h = this.host;
    h.setDone(true);
    audio.boom();
    const root = el('div', { class: 'ch-end' }, [
      el('div', { class: 'ch-end-label', i18n: 'end.act02.label' }),
      el('div', { class: 'ch-end-title', i18n: 'end.act02.title' }),
      el('div', { class: 'ch-end-rule' }),
      el('div', { class: 'ch-end-next', i18n: 'end.act02.next' }),
      el('div', { class: 'ch-end-next', i18n: 'end.act01.save' }),
      el('button', { class: 'ch-end-btn ch-end-btn--next', type: 'button', i18n: 'end.continue' }),
    ]);
    applyI18n(root);
    h.stage.append(root);
    requestAnimationFrame(() => root.classList.add('is-on'));
    await new Promise<void>((done) => {
      const finish = () => {
        window.removeEventListener('keydown', onKey);
        done();
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
        e.preventDefault();
        finish();
      };
      window.addEventListener('keydown', onKey);
      root.querySelector('.ch-end-btn--next')!.addEventListener('click', finish);
    });
    audio.select();
    root.classList.remove('is-on');
    setTimeout(() => root.remove(), 600);
    // ACT 03 is not built: back in the lot by the car, to save
    h.enter(this.spawnDone());
    h.setDone(false);
  }

  private spawnDone(): Spawn {
    return { zone: 'station', x: 6.9, z: -8.8, yaw: -Math.PI / 2, y: -0.45 };
  }

  // ================================================================ act contract

  objective(): Tx | null {
    return this.step === 'start' ? OBJ.handover : null;
  }

  completed(): Tx[] {
    return this.step === 'start' ? [] : [OBJ.handover];
  }

  canSave(): boolean {
    return !this.busy;
  }

  scene(): string {
    return `a02.${this.step}`;
  }

  /** CHAPTER 01's evidence goes on being listed (unused here, kept for the case file's order). */
  static readonly base = EVIDENCE;
}

interface Mark {
  /** Minutes after midnight. */
  from: number;
  to?: number;
  text: Tx;
  label?: string;
  band?: boolean;
}

/** The case board's timeline (03:00 ~ 05:30): ENTER pins the time of death; the known times show with it. */
class TimeStrip implements Layer {
  private root: HTMLElement;
  private resolve!: () => void;
  private pinned = false;
  private readonly t0 = 170;
  private readonly t1 = 320;

  constructor(
    private parent: HTMLElement,
    private marks: Mark[],
  ) {
    this.root = el('div', { class: 'tstrip', role: 'dialog' });
    this.draw();
  }

  private x(min: number): string {
    return `${((min - this.t0) / (this.t1 - this.t0)) * 100}%`;
  }

  private draw(): void {
    const ticks = [180, 210, 240, 270, 300].map((m) =>
      el('div', { class: 'tstrip-tick', style: `left:${this.x(m)}` }, [el('span', { text: `0${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` })]),
    );
    const shown = this.marks.filter((m) => !m.band || this.pinned);
    let row = 0;
    const items = shown.map((m) =>
      m.band
        ? el('div', { class: 'tstrip-band', style: `left:${this.x(m.from)};width:calc(${this.x(m.to!)} - ${this.x(m.from)})` }, [
            el('span', { class: 'tstrip-fit', 'data-a': tr(m.text), 'data-b': m.label ?? '' }),
          ])
        : el('div', { class: `tstrip-pin${m.from > 280 ? ' tstrip-pin--end' : ''}`, style: `left:${this.x(m.from)};top:${100 + row++ * 56}px` }, [el('b', { text: m.label ?? '' }), el('span', { class: 'tstrip-fit', 'data-a': tr(m.text), 'data-b': '' })]),
    );
    this.root.replaceChildren(
      el('div', { class: 'tstrip-card' }, [
        el('div', { class: 'tstrip-title' }, [el('span', { class: 'tstrip-fit', 'data-a': tr(STRIP.title), 'data-b': '' })]),
        el('div', { class: 'tstrip-line' }, [...ticks, ...items]),
        el('div', { class: 'tstrip-hint' }, [el('span', { class: 'tstrip-fit', 'data-a': this.pinned ? 'ENTER' : tr(STRIP.pin), 'data-b': '' })]),
      ]),
    );
    if (this.root.isConnected) this.fit();
  }

  /** Board writing in the marker hands, loaded (with exactly the characters on the board) before anything is drawn. */
  private async loadFonts(): Promise<void> {
    const text = [...this.marks.flatMap((m) => [tr(m.text), m.label ?? '']), tr(STRIP.title), tr(STRIP.pin), '0123456789:–'].join('');
    await Promise.all([document.fonts.load(`40px "Permanent Marker"`, text), document.fonts.load(`40px "Nanum Pen Script"`, text)]).catch(() => {});
  }

  /**
   * Every label must sit inside its box: measured, then made smaller (down to 70 %), then split on two lines
   * (its text / its time) at full size again, and made smaller again if two lines are still too wide.
   */
  private fit(): void {
    const line = this.root.querySelector('.tstrip-line') as HTMLElement;
    const right = line.getBoundingClientRect().right;
    for (const s of this.root.querySelectorAll<HTMLElement>('.tstrip-fit')) {
      const box = s.parentElement as HTMLElement;
      const band = box.classList.contains('tstrip-band');
      const a = s.dataset.a ?? '';
      const b = s.dataset.b ?? '';
      // a band's room is its own width; a pin's is from where it stands to the board's edge (or its left edge, when it hangs left)
      const r = box.getBoundingClientRect();
      const room = !box.closest('.tstrip-line') ? box.clientWidth : band ? box.clientWidth - 16 : box.classList.contains('tstrip-pin--end') ? r.right - line.getBoundingClientRect().left : right - r.left - 14;
      const base = parseFloat(getComputedStyle(box).fontSize);
      const tryAt = (lines: string[]): boolean => {
        // Nanum Pen Script draws small beside Permanent Marker: the Korean runs are set larger to match
        const runs = (t: string) => t.split(/([\u3131-\uD79D][\u3131-\uD79D\s]*)/).filter(Boolean).map((x) => (/[\u3131-\uD79D]/.test(x) ? el('span', { class: 'tstrip-ko', text: x }) : document.createTextNode(x)));
        s.replaceChildren(...lines.flatMap((t, i) => (i ? [el('br'), ...runs(t)] : runs(t))));
        for (let k = 1; k >= 0.7; k -= 0.05) {
          s.style.fontSize = `${base * k}px`;
          if (s.scrollWidth <= room) return true;
        }
        return false;
      };
      if (tryAt([b && band ? `${a} ${b}` : a])) continue;
      if (b && band) tryAt([a, b]);
      else {
        // no time to split at: break the text itself in two at the middle space
        const at = a.indexOf(' ', Math.floor(a.length / 2));
        const cut = at > 0 ? at : a.lastIndexOf(' ');
        tryAt(cut > 0 ? [a.slice(0, cut), a.slice(cut + 1)] : [a]);
      }
    }
  }

  async run(): Promise<void> {
    await this.loadFonts();
    this.parent.append(this.root);
    this.fit();
    input.push(this);
    requestAnimationFrame(() => this.root.classList.add('is-on'));
    return new Promise<void>((r) => (this.resolve = r));
  }

  onKey(e: KeyboardEvent): boolean {
    if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return true;
    if (!this.pinned) {
      this.pinned = true;
      audio.paper();
      this.draw();
      return true;
    }
    input.remove(this);
    this.root.remove();
    this.resolve();
    return true;
  }
}
