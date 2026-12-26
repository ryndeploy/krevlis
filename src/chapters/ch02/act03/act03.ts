import { applyI18n } from '../../../i18n';
import { h as el } from '../../../core/stage';
import { audio } from '../../../systems/audio';
import { playWeather, type GameState } from '../../../systems/save';
import type { Line } from '../../../game/dialogue';
import { tr, type Tx } from '../../../game/text';
import type { EvidenceDef } from '../../../game/types';
import { EvidencePopup } from '../../../game/evidencePopup';
import { ACT01_EVIDENCE } from '../act01/data';
import { ACT02_EVIDENCE } from '../act02/data';
import type { TenementZoneOpts } from '../../../world/tenement/zone';
import type { Act, ChapterHost, Spawn } from '../chapter';
import { NOAH, type MillScene } from '../../../world/millScene';
import { ACT03_EVIDENCE, ACT03_STEPS, AFTER, AGAIN, ASK, ASK_FORMS, ASK_LOG, CHOICE, CHOICE_KEY, CHOICE_REPLY, CLOCK, MEET, MEET_SIT, NAME, NAMES, NOAH_LINES, OBJ, THOUGHT, type Act03Step, type Choice } from './data';

/** Nathan's phone, CHAPTER 01: the memo with the locker's number. */
const MEMO = 'note:note-codes';
const LOCKER_CODE = [3, 3, 1, 7];
const BOOTH: Spawn = { zone: 'sawmill', x: 4.72, z: 3.42, yaw: Math.atan2(1.04, 0.49) };
const AT_LOCKER: Spawn = { zone: 'sawmill', x: 8.72, z: 18.7, yaw: Math.PI };

/**
 * CHAPTER 02 · ACT 03 "THE VICTIM'S LIFE": the sawmill. Aaron gets out of the pool car, Dennis Holt in the guard
 * booth, the shift roster (E-21) and the gate log (E-22) there, Nathan's locker in the break building (E-23), Noah behind
 * him, back to Dennis with the question of the shift, and the car (the check-only card: ACT 04 is not built).
 *
 * Steps: start → talked → roster_done → locker_open → noah_done → asked. A loaded game restarts at its step.
 */
export class Act03 implements Act {
  readonly building: TenementZoneOpts = { floors: ['1F'], liftsOut: true };
  readonly evidence = [...ACT01_EVIDENCE, ...ACT02_EVIDENCE, ...ACT03_EVIDENCE];
  private host!: ChapterHost;
  private busy = false;
  /** Seconds he has had the open locker before him. */
  private looked = 0;
  /** Noah has spoken and goes once he is out of sight. */
  private leaving = false;
  /** What Dennis is called when looked at: his name once he has been talked to. */
  private readonly guard: Tx = { ...NAMES.guard };

  constructor(private st: GameState) {
    if (!ACT03_STEPS.includes(st.ch02.step as Act03Step)) st.ch02.step = 'start';
    // saved before Dennis was here: he has still to be talked to (the roster, taken, stays taken)
    if (st.ch02.step !== 'start' && !st.ch02.flags['a03.talked']) st.ch02.step = 'start';
  }

  private get step(): Act03Step {
    return this.st.ch02.step as Act03Step;
  }

  setup(host: ChapterHost): void {
    this.host = host;
    host.setWeather(playWeather(this.st));
    const mill = this.mill;
    mill.dennis.pose(this.step === 'start' ? 'stand' : 'sit');
    mill.dennis.lips = () => host.dialogue.lips(NAME.dennis);
    if (this.step !== 'start') Object.assign(this.guard, NAMES.dennis);
    if (this.step === 'locker_open' || this.step === 'noah_done' || this.step === 'asked') mill.locker.open(true);
    this.showNoah(this.step === 'locker_open');
    const free = (id: string) => () => !this.busy && this.step !== 'start' && !this.st.evidence.includes(id);
    host.add('sawmill', 'dennis', this.guard, 'check', () => void this.dennis(), () => !this.busy && !host.dialogue.busy);
    host.add('sawmill', 'keys', NAMES.keys, 'use', () => this.takeKey(), () => !this.busy && (this.step === 'talked' || this.step === 'roster_done') && !this.memo && !this.flag('a03.key'));
    host.add('sawmill', 'locker', NAMES.locker, 'use', () => void this.locker(), () => !this.busy && (this.step === 'start' || this.step === 'talked' || this.step === 'roster_done'));
    host.add('sawmill', 'forms', NAMES.forms, 'examine', () => void this.take(ACT03_EVIDENCE[2]), () => free('mill_forms')() && (this.step === 'locker_open' || this.step === 'noah_done' || this.step === 'asked'));
    host.add('sawmill', 'roster', NAMES.roster, 'use', () => void this.take(ACT03_EVIDENCE[0]), free('mill_roster'));
    host.add('sawmill', 'gatelog', NAMES.gatelog, 'use', () => void this.take(ACT03_EVIDENCE[1]), free('mill_gatelog'));
    host.add('sawmill', 'poolglove', { ko: '공용차 글러브박스', en: 'Pool car glove box' }, 'use', () => {
      audio.carDoor();
      host.takeCells('mill_glove', 1);
    }, () => !this.busy && !host.dialogue.busy && this.step !== 'asked' && !this.st.gear.picked.includes('mill_glove'));
    host.add('sawmill', 'poolcar', NAMES.car, 'use', () => void this.leave(), () => !this.busy && this.step === 'asked');
  }

  /** Beside the pool car's driver's door, facing the booth; then in the booth, facing Dennis, or before the open locker. */
  spawn(): Spawn {
    if (this.step === 'start') return { zone: 'sawmill', x: 11.4, z: 5, yaw: Math.PI / 2 };
    return this.step === 'locker_open' || this.step === 'noah_done' ? AT_LOCKER : BOOTH;
  }

  begin(): void {
    if (this.st.ch02.flags['a03.arrived']) return;
    this.busy = true;
    this.host.queue(() => this.arrive());
  }

  /** Out of the driver's seat (design STEP 05: 차에서 내리는 짧은 장면): from the dark, up from the seat beside the open door. */
  private async arrive(): Promise<void> {
    const h = this.host;
    const p = h.player;
    const SEAT = { x: 11.82, down: 0.5 };
    const at = this.spawn();
    await h.run(async () => {
      await h.fade(0, true);
      h.drive(0);
      p.pos.x = SEAT.x;
      p.floorY = -SEAT.down;
      await h.wait(900);
      audio.carDoor();
      await h.wait(350);
      const lit = h.fade(1);
      const N = 90;
      for (let i = 1; i <= N; i++) {
        await h.wait(16);
        const k = i / N;
        const up = k * k * (3 - 2 * k);
        p.pos.x = SEAT.x + (at.x - SEAT.x) * up;
        p.floorY = -SEAT.down * (1 - up);
      }
      p.floorY = 0;
      audio.carDoor();
      await lit;
    });
    this.st.ch02.flags['a03.arrived'] = true;
    this.busy = false;
  }

  private get mill(): MillScene {
    return this.host.world.mill!;
  }

  /** He has read the locker's number in Nathan's phone. */
  private get memo(): boolean {
    return this.st.phone.seen.includes(MEMO);
  }

  private flag(id: string): boolean {
    return !!this.st.ch02.flags[id];
  }

  private go(step: Act03Step): void {
    this.st.ch02.step = step;
    this.host.setObjective();
  }

  /** Eases his view round to a point, over `ms`; and his feet to a spot, if one is given. */
  private async turnTo(x: number, y: number, z: number, ms: number, to?: { x: number; z: number }): Promise<void> {
    const p = this.host.player;
    const from = { x: p.pos.x, z: p.pos.y, yaw: p.yaw, pitch: p.pitch };
    const end = to ?? from;
    const yaw = Math.atan2(end.x - x, end.z - z);
    const pitch = Math.atan2(y - p.camera.position.y, Math.hypot(x - end.x, z - end.z));
    const by = Math.atan2(Math.sin(yaw - from.yaw), Math.cos(yaw - from.yaw)); // the short way round
    const n = Math.max(1, Math.round(ms / 16));
    for (let i = 1; i <= n; i++) {
      const k = (i / n) * (i / n) * (3 - (2 * i) / n);
      p.yaw = from.yaw + by * k;
      p.pitch = from.pitch + (pitch - from.pitch) * k;
      p.pos.set(from.x + (end.x - from.x) * k, from.z + (end.z - from.z) * k);
      await this.host.wait(16);
    }
  }

  // ---------------------------------------------------------------- Dennis

  private async dennis(): Promise<void> {
    const h = this.host;
    const d = this.mill.dennis;
    this.busy = true;
    d.look = h.player.camera.position;
    d.talk = true;
    try {
      if (this.step === 'start') await this.meet();
      else if (this.step === 'noah_done') await this.ask();
      else {
        const pick = this.st.choices[CHOICE_KEY] as Choice | undefined;
        await h.run(async () => void (await h.say([this.step === 'asked' && pick ? AGAIN[pick] : AGAIN.before])));
      }
    } finally {
      d.talk = false;
      this.busy = false;
      h.setObjective();
    }
  }

  private async meet(): Promise<void> {
    const h = this.host;
    const g = this.mill.dennis.group.position;
    await h.run(async () => {
      void this.turnTo(g.x + 0.28, 1.56, g.z + 0.25, 600);
      await h.say(MEET);
      this.mill.dennis.sitDown();
      void h.wait(500).then(() => this.turnTo(g.x + 0.12, 1.2, g.z + 0.1, 1700));
      await h.say(MEET_SIT);
    });
    Object.assign(this.guard, NAMES.dennis);
    this.st.ch02.flags['a03.talked'] = true;
    this.go(this.st.evidence.includes('mill_roster') ? 'roster_done' : 'talked');
  }

  /** The shift: he talks round it. The choice is kept for ACT 10. */
  private async ask(): Promise<void> {
    const h = this.host;
    let answered = false;
    const g = this.mill.dennis.group.position;
    const has = (id: string) => this.st.evidence.includes(id);
    await h.run(async () => {
      void this.turnTo(g.x + 0.12, 1.2, g.z + 0.1, 600);
      await h.say([...ASK, ...(has('mill_forms') ? ASK_FORMS : []), ...(has('mill_gatelog') ? ASK_LOG : [])]);
      const pick = (await h.ask(CHOICE.map((c) => ({ id: c.id, text: c.text })))) as Choice;
      if (!pick) return; // left for the title with the question open
      answered = true;
      this.st.choices[CHOICE_KEY] = pick;
      await h.say(CHOICE_REPLY[pick]);
    });
    if (answered) this.go('asked');
  }

  // ---------------------------------------------------------------- Nathan's locker

  private takeKey(): void {
    this.st.ch02.flags['a03.key'] = true;
    audio.pickup();
    this.host.hud.notice(tr(NAMES.key));
    this.host.setObjective();
  }

  /** With the number from Nathan's phone, or the booth's key. Without either: locked, and the objective says where a key is. */
  private async locker(): Promise<void> {
    const h = this.host;
    const can = this.step === 'roster_done' && (this.memo || this.flag('a03.key'));
    if (!can) {
      audio.locked();
      h.hud.notice(tr(NAMES.locked));
      if (this.step === 'roster_done') this.st.ch02.flags['a03.tried'] = true;
      h.setObjective();
      return;
    }
    this.busy = true;
    const l = this.mill.locker;
    await h.run(async () => {
      await this.turnTo(8.592, 0.98, 19.5, 800, { x: AT_LOCKER.x, z: AT_LOCKER.z });
      await h.wait(250);
      if (this.memo) {
        for (let k = 0; k < 4; k++) {
          l.wheel(k, LOCKER_CODE[k]);
          audio.click();
          await h.wait(330);
        }
      } else {
        l.turnKey();
        await h.wait(900);
      }
      audio.click();
      await h.wait(300);
      l.unlock();
      audio.panelDoor();
      l.open();
      await this.turnTo(8.75, 1.67, 19.85, 1100);
      // he is there before a word is said: nothing of the bench is in view now
      this.showNoah(true);
      await h.say([THOUGHT.open]);
    });
    this.looked = 0;
    this.go('locker_open');
    this.busy = false;
  }

  // ---------------------------------------------------------------- Noah

  /** On the bench or not. */
  private showNoah(on: boolean): void {
    this.mill.noah.group.visible = on;
    if (!on) this.mill.lamps = 1;
  }

  /** How far his spot is from the middle of the view: 1 straight ahead, 0 square to the side. */
  private facingNoah(): number {
    const p = this.host.player;
    const x = NOAH.x - p.pos.x;
    const z = NOAH.z - p.pos.y;
    return (-Math.sin(p.yaw) * x - Math.cos(p.yaw) * z) / (Math.hypot(x, z) || 1);
  }

  private async noah(): Promise<void> {
    this.busy = true;
    const h = this.host;
    const p = h.player.pos;
    // from closer than an arm's length he goes back to the locker: a flat shape is not to be stood in
    const back = Math.hypot(p.x - NOAH.x, p.y - NOAH.z) < 1.35 ? { x: AT_LOCKER.x, z: AT_LOCKER.z } : undefined;
    this.mill.lamps = 0.3;
    await h.run(async () => {
      const first = h.say(NOAH_LINES.slice(0, 1));
      await h.wait(700);
      await this.turnTo(NOAH.x, 0.86, NOAH.z, 1100, back);
      await first;
      await h.say(NOAH_LINES.slice(1));
    });
    this.leaving = true;
    this.go('noah_done');
    this.busy = false;
  }

  update(dt: number): void {
    const h = this.host;
    const far = Math.hypot(h.player.pos.x - NOAH.x, h.player.pos.y - NOAH.z);
    if (this.leaving && (this.facingNoah() < 0 || far > 9 || far < 0.9)) {
      this.leaving = false;
      this.showNoah(false);
    }
    if (h.mode !== 'play' || this.busy) return;
    const { x, y: z } = h.player.pos;
    if (this.step === 'locker_open') {
      this.looked += dt;
      if (this.st.evidence.includes('mill_forms') ? !h.dialogue.busy : this.looked > 14 || this.facingNoah() > 0.35 || z < 18) void this.noah();
    } else if (this.step === 'roster_done' && !this.flag('a03.found') && !h.dialogue.busy && Math.hypot(x - 8.75, z - 19.5) < 1.7) {
      this.think('a03.found', THOUGHT.locker);
    } else if (this.step === 'asked' && !this.flag('a03.after') && !h.dialogue.busy && z > 5.3) {
      this.think('a03.after', AFTER[(this.st.choices[CHOICE_KEY] as Choice) ?? 'leave']);
    }
  }

  /** A thought of his own, once. */
  private think(flag: string, line: Line): void {
    this.st.ch02.flags[flag] = true;
    void this.host.say([line]);
  }

  /** A paper, looked at and filed. The roster is the required one. */
  private async take(ev: EvidenceDef): Promise<void> {
    this.busy = true;
    const h = this.host;
    audio.paper();
    const photo = h.photograph(ev.id);
    h.addEvidence(ev.id, ev.id === 'mill_forms' ? CLOCK.locker : CLOCK.booth);
    await h.overlay(() => new EvidencePopup(h.stage).show(ev, photo));
    if (ev.required && this.step === 'talked') this.go('roster_done');
    void h.say([ev.id === 'mill_forms' ? THOUGHT.forms : ev.id === 'mill_gatelog' ? THOUGHT.gatelog : THOUGHT.roster]);
    this.busy = false;
  }

  /** The car again: nothing is built past here yet. */
  private async leave(): Promise<void> {
    this.busy = true;
    audio.carDoor();
    await this.closingCard();
    this.busy = false;
  }

  /** CHECK-ONLY (확인용): marks where the built story ends for now (ACT 04 is not built). Goes when CHAPTER 02 is bundled. */
  private async closingCard(): Promise<void> {
    const h = this.host;
    h.setDone(true);
    audio.boom();
    const root = el('div', { class: 'ch-end' }, [
      el('div', { class: 'ch-end-label', i18n: 'end.act03.label' }),
      el('div', { class: 'ch-end-title', i18n: 'end.act03.title' }),
      el('div', { class: 'ch-end-rule' }),
      el('div', { class: 'ch-end-next', i18n: 'end.act03.next' }),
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
    // back in the yard, to look round and to save
    h.setDone(false);
  }

  objective(): Tx | null {
    switch (this.step) {
      case 'start':
        return OBJ.guard;
      case 'talked':
        return OBJ.roster;
      case 'roster_done':
        return this.flag('a03.tried') && !this.memo && !this.flag('a03.key') ? OBJ.key : OBJ.locker;
      case 'locker_open':
        return OBJ.locker;
      case 'noah_done':
        return OBJ.ask;
      case 'asked':
        return OBJ.car;
    }
  }

  completed(): Tx[] {
    const at = ACT03_STEPS.indexOf(this.step);
    return [OBJ.guard, OBJ.roster, OBJ.locker, OBJ.ask].filter((_, i) => at > [0, 1, 3, 4][i]);
  }

  canSave(): boolean {
    return !this.busy;
  }

  scene(): string {
    return `a03.${this.step}`;
  }
}
