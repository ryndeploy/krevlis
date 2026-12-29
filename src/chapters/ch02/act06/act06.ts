import * as THREE from 'three';
import { applyI18n, t } from '../../../i18n';
import { h as el } from '../../../core/stage';
import { audio } from '../../../systems/audio';
import { playWeather, type GameState } from '../../../systems/save';
import type { Quality } from '../../../systems/settings';
import type { Line } from '../../../game/dialogue';
import { smooth } from '../../../game/over';
import type { Tx } from '../../../game/text';
import { EvidencePopup } from '../../../game/evidencePopup';
import type { EvidenceDef } from '../../../game/types';
import { AARON_PHONE } from '../../ch01/aaronPhoneData';
import { ACT01_EVIDENCE } from '../act01/data';
import { ACT02_EVIDENCE } from '../act02/data';
import { ACT03_EVIDENCE } from '../act03/data';
import { ACT04_EVIDENCE, AGAIN as AGAIN04 } from '../act04/data';
import { phoneByNoon } from '../act05/act05';
import { act05Evidence } from '../act05/data';
import type { TenementBuild } from '../../../world/tenement/build';
import type { TenementZoneOpts } from '../../../world/tenement/zone';
import { CHAIN_LIMIT, DOOR_WIDE, Flat307, FRONT } from '../../../world/tenement/flat307';
import { WALT_AT } from '../../../world/tenement/basement';
import { ENTRANCE, LEVELS, MAIN_X } from '../../../world/tenement/plan';
import { ACT04_DOORS } from '../../../world/tenement/units';
import type { Person } from '../../../world/millScene';
import { titleCard, turnTo, type Act, type ChapterHost, type PhoneUse, type Spawn } from '../chapter';
import { ACT06_EVIDENCE, ACT06_STEPS, CARD, CHAIN, CHOICE_KEY, CLOCK, DOOR, INTRO, NAME, NAMES, NOTE, OBJ, POWER, SOUND, textFrom, type Act06Step } from './data';

const [B1, F3] = [LEVELS.B1, LEVELS['3F']];
/** Before 307, the bag on its handle. */
const AT_307: Spawn = { zone: 'building', x: 0.15, z: 3.75, y: F3, yaw: 1.2 };
const IN_ROOM: Spawn = { zone: 'building', x: -2.3, z: 3.2, y: F3, yaw: 0.9 };
/** Before 306, where one sees into the gap (as in ACT 04 and 05). */
const AT_306 = { x: 0.2, z: 2.78 };
/** Inside at the shut door, before the rail; outside, along the wall, where one sees in through the gap. */
const AT_RAIL = { x: -1.72, z: 3.12 };
const AT_GAP = { x: -0.79, z: 3.98 }; // (short of the hall chair, z 4.29: standing in it, the next step was thrown through the wall)
/** The door a hand wide, and shut as far as the chain needs to reach. */
const HAND = 0.3;
const REACH = 0.03;

/**
 * CHAPTER 02 · ACT 06 "SOMEONE WAS THERE": 12:20, inside 307 (world/tenement/flat307.ts). Its own breaker put up, the
 * chain tried from inside and from outside (E-29), a door shut on the fourth floor and 307's compared from 306, then
 * what is left written down. The refrigerator, and Dennis's text about the birthday card, may be left out.
 *
 * Steps: start → breaker → work → note → leave → done. In `work` the order is the player's.
 */
export class Act06 implements Act {
  readonly building: TenementZoneOpts;
  readonly evidence: EvidenceDef[];
  private host!: ChapterHost;
  private busy = false;
  /** Peggy is at her gap and waits for him to shut 307's door. */
  private listening = false;
  /** The door's prompt: its words are set to what it is for (see `forWhat`). */
  private readonly doorName: Tx = { ...DOOR.plain };
  private readonly breakerName: Tx = { ...NAMES.breaker };

  static async make(st: GameState, quality: Quality): Promise<Act06> {
    return new Act06(st, await Flat307.make(quality, st.evidence.includes('photo')));
  }

  private constructor(private st: GameState, private readonly flat: Flat307) {
    if (!ACT06_STEPS.includes(st.ch02.step as Act06Step)) st.ch02.step = 'start';
    this.building = { floors: ['B1', '1F', '3F'], doors: ACT04_DOORS, liftsOut: true, day: true, basement: true, ajar: '306', chair: true, live: ['B1:stair'], flat };
    this.evidence = [...ACT01_EVIDENCE, ...ACT02_EVIDENCE, ...ACT03_EVIDENCE, ...ACT04_EVIDENCE, ...act05Evidence(!st.evidence.includes('photo')), ...ACT06_EVIDENCE];
  }

  private get step(): Act06Step {
    return this.st.ch02.step as Act06Step;
  }

  private get at(): number {
    return ACT06_STEPS.indexOf(this.step);
  }

  private get tb(): TenementBuild {
    return this.host.world.zones.building.building!;
  }

  private get walt(): Person {
    return this.host.world.zones.building.walt!;
  }

  private flag(id: string): boolean {
    return !!this.st.ch02.flags[id];
  }

  private mark(id: string): void {
    this.st.ch02.flags[id] = true;
  }

  private go(step: Act06Step): void {
    this.st.ch02.step = step;
    this.host.setObjective();
  }

  private get inside(): boolean {
    return this.host.player.pos.x < FRONT.x;
  }

  setup(host: ChapterHost): void {
    this.host = host;
    host.setWeather(playWeather(this.st));
    host.world.setStreetNoon();
    const tb = this.tb;
    // as ACT 05 left them: 306 shut, Walt at his bench
    tb.chained!.set(0);
    tb.chained!.peep(1);
    tb.chained!.book.visible = false;
    tb.basement!.cabinet(0);
    tb.basement!.key.visible = true;
    tb.openDoor('B1:stair');
    const { x, z, yaw, pose } = WALT_AT.bench;
    this.walt.group.position.set(x, B1, z);
    this.walt.group.rotation.y = yaw;
    this.walt.pose(pose);
    this.walt.lips = () => host.dialogue.lips(NAME.walt);
    // 307, as far as he has come in it
    const f = this.flat;
    f.bagged = !this.flag('a06.bag');
    f.handle(0);
    if (this.at > ACT06_STEPS.indexOf('breaker')) {
      f.powerOn(true);
      f.tvOn();
    }
    f.hang(this.flag('a06.fitted') ? 'loose' : 'none');
    f.turn(this.flag('a06.bag') ? DOOR_WIDE : 0);

    const free = () => !this.busy && !host.dialogue.busy;
    const calm = () => free() && !this.listening;
    host.add('street', 'entrance', NAMES.entrance, 'use', () => void this.frontDoor({ zone: 'building', x: MAIN_X, z: 13.4, y: 0, yaw: Math.PI }), free);
    host.add('building', 'front', NAMES.front, 'use', () => void this.frontDoor({ zone: 'street', x: ENTRANCE.x, z: ENTRANCE.z - 1.2, yaw: 0 }), calm);
    host.add('building', 'walt_bench', NAMES.walt, 'check', () => void this.talkWalt(), calm);
    host.add('building', 'unit:306', NAMES.peggy, 'check', () => void this.peggy(), () => calm() && this.at >= ACT06_STEPS.indexOf('work'));
    host.add('building', 'flat:door', this.doorName, 'use', () => void this.door(), free);
    host.add('building', 'flat:bag', this.doorName, 'use', () => void this.door(), () => free() && !this.flag('a06.bag'));
    for (const at of ['flat:rail', 'flat:frame']) host.add('building', at, NAMES.rail, 'use', () => void this.hook(), () => calm() && this.canHook);
    host.add('building', 'flat:breaker', this.breakerName, 'use', () => void this.breaker(), () => free() && this.step === 'breaker');
    host.add('building', 'flat:fridge', NAMES.fridge, 'use', () => void this.fridge(), calm);
    this.name();
  }

  spawn(): Spawn {
    return this.at > 1 && this.step !== 'done' ? IN_ROOM : AT_307;
  }

  begin(): void {
    if (this.step !== 'start') return;
    this.busy = true;
    this.host.queue(() => this.intro());
  }

  private async intro(): Promise<void> {
    const h = this.host;
    await h.run(async () => {
      await h.fade(0, true);
      h.setPlace('building');
      h.enter(AT_307);
      await titleCard(h, [{ cls: 'c2-title-time', text: `${CLOCK.start} · WEST TENEMENTS` }], 1700);
      h.player.canMove = h.player.canLook = false;
      await h.fade(1);
      await this.radio(INTRO.radio);
    });
    this.go('breaker');
    this.busy = false;
  }

  /** Ellis over the radio: a breath of static, then subtitles. */
  private async radio(lines: Line[]): Promise<void> {
    audio.radioStatic(0.35);
    await this.host.wait(350);
    await this.host.say(lines);
  }

  private async frontDoor(at: Spawn): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const h = this.host;
    await h.run(async () => {
      audio.door(true);
      await h.wait(700);
      h.enter(at);
      h.setPlace(at.zone === 'street' ? 'street' : 'building');
      await h.wait(200);
    });
    this.busy = false;
  }

  private async talkWalt(): Promise<void> {
    const h = this.host;
    const w = this.walt;
    this.busy = true;
    await h.run(async () => {
      const p = w.group.position;
      void turnTo(h, p.x, B1 + 1.18, p.z + 0.25, 600);
      w.look = h.player.camera.position;
      w.talk = true;
      try {
        await h.say([AGAIN04.walt]);
      } finally {
        w.talk = false;
      }
    });
    this.busy = false;
  }

  // ---------------------------------------------------------------- 307's door

  /** What a hand on the door does now. */
  private get forWhat(): keyof typeof DOOR {
    if (this.listening) return 'slam';
    if (this.flag('a06.chain') || !this.flag('a06.fitted')) return 'plain';
    if (!this.flag('a06.inside')) return this.inside && this.hooked ? 'pull' : 'plain';
    if (this.inside) return 'plain';
    return this.flag('a06.hand') ? 'reach' : 'hand';
  }

  private name(): void {
    Object.assign(this.doorName, DOOR[this.forWhat]);
    Object.assign(this.breakerName, this.flag('a06.panel') ? NAMES.main : NAMES.breaker);
  }

  private async swing(to: number, ms: number, ease = smooth): Promise<void> {
    const from = this.flat.open;
    await this.host.over(ms, (k) => this.flat.turn(from + (to - from) * ease(k)));
    this.flat.turn(to);
  }

  /** Out in the corridor within the door's reach, or in the doorway as it shuts: a step back first. */
  private async clear(): Promise<void> {
    const p = this.host.player.pos;
    if (p.x > -1.5 && p.x < -0.72 && p.y > 2.2 && p.y < 3.8 && this.flat.open > 0.5) {
      if (this.inside) await turnTo(this.host, -1.2, F3 + 1.4, 3.3, 420, AT_RAIL);
      else await turnTo(this.host, -1.1, F3 + 1.3, 3.05, 420, { x: 0.25, z: 3.4 });
      return;
    }
    if (this.inside || Math.hypot(p.x - FRONT.hinge.x, p.y - FRONT.hinge.z) > 1.22) return;
    await turnTo(this.host, FRONT.hinge.x, F3 + 1.3, 3.05, 420, { x: 0.25, z: 3.4 });
  }

  private async door(): Promise<void> {
    if (this.busy) return;
    const what = this.forWhat;
    if (this.step === 'start') return;
    this.busy = true;
    const h = this.host;
    if (what === 'slam') await h.run(() => this.slam());
    else if (what === 'pull') await h.run(() => this.pull());
    else if (what === 'hand') await h.run(() => this.hand());
    else if (what === 'reach') await h.run(() => this.reach());
    else
      await h.run(async () => {
        if (!this.flag('a06.bag')) {
          // the bag off the handle, then the door
          audio.paper();
          this.flat.bagged = false;
          this.mark('a06.bag');
          await h.wait(500);
        }
        await this.clear();
        audio.door();
        await this.swing(this.flat.open > 0.5 ? 0 : DOOR_WIDE, 850);
      });
    this.name();
    this.busy = false;
    if (what === 'reach') await this.chained();
  }

  // ---------------------------------------------------------------- the breaker

  private async breaker(): Promise<void> {
    const h = this.host;
    this.busy = true;
    const at = new THREE.Vector3();
    this.flat.anchors['flat:breaker'].getWorldPosition(at);
    if (!this.flag('a06.panel')) {
      await h.run(async () => {
        void turnTo(h, at.x, at.y, at.z, 600);
        await h.say(POWER.panel);
      });
      this.mark('a06.panel');
      this.name();
      this.busy = false;
      return;
    }
    await h.run(async () => {
      await turnTo(h, at.x, at.y, at.z, 350);
      await h.over(260, (k) => this.flat.handle(smooth(k)));
      audio.relay();
      this.flat.powerOn();
      await h.wait(1050);
      this.flat.tvOn();
      await h.wait(350);
      // to the set, by itself across the room
      await turnTo(h, -1.34, F3 + 0.88, 5.8, 1000);
      await h.wait(600);
      await h.say([POWER.tv]);
    });
    this.go('work');
    this.busy = false;
  }

  // ---------------------------------------------------------------- the chain

  /** Its end is in the rail. */
  private hooked = false;

  private get canHook(): boolean {
    return this.step === 'work' && this.inside && !this.hooked && !this.flag('a06.inside');
  }

  /** From inside: the new chain put on the frame, its end into the hole and across. */
  private async hook(): Promise<void> {
    const h = this.host;
    const f = this.flat;
    this.busy = true;
    await h.run(async () => {
      if (f.open > 0.004) {
        audio.door();
        await Promise.all([this.swing(0, 700), turnTo(h, -1.2, F3 + 1.45, 3.35, 700, AT_RAIL)]);
      } else await turnTo(h, -1.2, F3 + 1.45, 3.35, 500, AT_RAIL);
      if (!this.flag('a06.fitted')) {
        // four screws: not shown
        await h.fade(0);
        f.hang('loose');
        this.mark('a06.fitted');
        audio.click();
        await h.wait(450);
        audio.click();
        await h.fade(1);
      }
      await h.wait(250);
      await this.lift();
      audio.click();
      await h.over(420, (k) => f.hang('on', smooth(k)));
      this.hooked = true;
      await h.say([CHAIN.hooked]);
    });
    this.name();
    this.busy = false;
  }

  /** The hanging end lifted to the hole. */
  private async lift(): Promise<void> {
    await this.host.over(420, (k) => this.flat.hang('lift', smooth(k)));
    this.flat.hang('on', 0);
  }

  /** Against the chain: as far as it lets the door go; then off again. */
  private async pull(): Promise<void> {
    const h = this.host;
    const f = this.flat;
    await turnTo(h, -1.1, F3 + 1.4, 3.42, 400, AT_RAIL);
    audio.locked();
    await this.swing(CHAIN_LIMIT, 260);
    await h.say([CHAIN.tug]);
    await this.swing(0, 300);
    audio.click();
    await h.over(350, (k) => f.hang('on', 1 - smooth(k)));
    await h.over(300, (k) => f.hang('lift', 1 - smooth(k)));
    f.hang('loose');
    this.hooked = false;
    this.mark('a06.inside');
    h.setObjective();
  }

  /** From the corridor, a hand's width open: the chain is too short. */
  private async hand(): Promise<void> {
    const h = this.host;
    const f = this.flat;
    await this.clear();
    audio.door();
    await Promise.all([this.swing(HAND, 800), turnTo(h, -1.06, F3 + 1.43, 3.3, 800, AT_GAP)]);
    await h.wait(300);
    await h.over(650, (k) => f.hang('reach', smooth(k)));
    await h.wait(200);
    h.photograph('chain_test');
    await h.say([CHAIN.hand]);
    await h.over(400, (k) => f.hang('reach', 1 - smooth(k)));
    f.hang('loose');
    this.mark('a06.hand');
  }

  /** Shut until it would reach: nothing gets in. */
  private async reach(): Promise<void> {
    const h = this.host;
    if (this.flat.open > 1) await this.clear();
    audio.door();
    await Promise.all([this.swing(REACH, 700), turnTo(h, -1.06, F3 + 1.43, 3.4, 700, AT_GAP)]);
    await h.wait(350);
    await h.say([CHAIN.reach]);
  }

  /** Both tried: string too, in the dark; then Ellis, and it is filed. */
  private async chained(): Promise<void> {
    const h = this.host;
    this.busy = true;
    await h.run(async () => {
      await h.fade(0);
      audio.click();
      await h.wait(700);
      audio.locked();
      await h.wait(700);
      await h.fade(1);
      await this.radio(CHAIN.radio);
      if (this.st.evidence.includes('ph_search')) await h.say([CHAIN.searched]);
    });
    this.mark('a06.chain');
    h.addEvidence('chain_test', CLOCK.chain);
    await h.overlay(() => new EvidencePopup(h.stage).show(ACT06_EVIDENCE[0], this.st.photos.chain_test));
    this.name();
    this.busy = false;
    this.both();
  }

  // ---------------------------------------------------------------- the doors, heard from 306

  private async peggy(): Promise<void> {
    const h = this.host;
    const c = this.tb.chained!;
    this.busy = true;
    if (this.flag('a06.sound')) {
      await h.run(async () => void (await h.say([SOUND.again])));
      this.busy = false;
      return;
    }
    await h.run(async () => {
      audio.knock();
      await turnTo(h, 1.35, F3 + 1.5, 3.46, 900, AT_306);
      await h.wait(900);
      audio.door();
      await h.over(650, (k) => c.set(smooth(k)));
      await h.say(SOUND.ask);
      h.hush(0.35, 0.4);
      await h.wait(1100);
      // on the fourth floor, over their heads
      audio.slam(FRONT.x, LEVELS['4F'] + 1, 3);
      await h.wait(1300);
      await h.say(SOUND.first);
    });
    this.listening = true;
    this.name();
    this.busy = false;
  }

  /** 307's own, thrown shut by him. */
  private async slam(): Promise<void> {
    const h = this.host;
    const c = this.tb.chained!;
    await this.clear();
    if (this.flat.open < 0.9) {
      audio.door();
      await this.swing(1.1, 500);
      await h.wait(150);
    }
    await this.swing(0, 230, (k) => k * k);
    audio.slam(FRONT.x, F3 + 1, 3);
    await h.wait(1200);
    await turnTo(h, 1.35, F3 + 1.5, 3.46, 900, AT_306);
    await h.say(SOUND.second);
    h.hush(0.05, 0.4);
    await h.wait(2000);
    await h.say(SOUND.after);
    h.hush(1, 2);
    await h.over(500, (k) => c.set(1 - smooth(k)));
    audio.door();
    this.listening = false;
    this.mark('a06.sound');
    // the notebook's line on the door upstairs is written over (chapter.ts, caseSource)
    if (this.st.log.includes('witness4')) h.hud.notice(t('game.logAdded'), 'log');
    else h.addLog('witness4');
    this.both();
  }

  private both(): void {
    if (this.step === 'work' && this.flag('a06.chain') && this.flag('a06.sound')) this.go('note');
    else this.host.setObjective();
  }

  // ---------------------------------------------------------------- the refrigerator, the card

  private async fridge(): Promise<void> {
    const h = this.host;
    audio.locked();
    const open = this.flat.fridge();
    // (still to be had with the notebook closed: it opens by itself the moment he is back in the room)
    if (!open || this.at < ACT06_STEPS.indexOf('work') || this.step === 'done' || this.flag('a06.cake')) return;
    this.mark('a06.cake');
    this.busy = true;
    await h.run(async () => {
      // before it, clear of the doors, the box on the top shelf before his eyes
      await turnTo(h, -9.75, F3 + 1.5, 6.52, 900, { x: -8.45, z: 6.35 });
      await h.wait(400);
      await h.say([CARD.cake]);
      if (!this.flag('a03.card')) return;
      await h.wait(900);
      audio.phoneBuzz([180, 90, 180]);
      await h.wait(700);
      await h.say(CARD.texts.map((x) => textFrom(NAME.dennis, x)));
      const pick = (await h.ask(CARD.choice)) || 'keep';
      this.st.choices[CHOICE_KEY.card] = pick;
      const [mine, his] = CARD.answer[pick];
      await h.say([textFrom(NAME.aaronText, mine), textFrom(NAME.dennis, his)]);
      if (pick === 'note') await h.say([{ who: 'self', text: CARD.memo }]);
    });
    this.busy = false;
  }

  async phone(): Promise<PhoneUse> {
    const data = await phoneByNoon();
    const pick = this.st.choices[CHOICE_KEY.card];
    if (pick) {
      const day = AARON_PHONE.today;
      const time = CLOCK.card;
      const [mine, his] = CARD.answer[pick];
      const from = '(427) 555-0162';
      data.threads = [
        {
          id: 'a6-dennis',
          title: NAME.dennisFull,
          members: [from],
          msgs: [...CARD.texts.map((text) => ({ from, text, day, time })), { from: 'me', text: mine, day, time }, { from, text: his, day, time }],
        },
        ...data.threads,
      ];
    }
    return { data, clock: this.at >= ACT06_STEPS.indexOf('note') ? CLOCK.sound : this.flag('a06.chain') ? CLOCK.chain : pick ? CLOCK.card : CLOCK.start };
  }

  // ---------------------------------------------------------------- what is left

  update(): void {
    const h = this.host;
    if (h.mode !== 'play' || this.busy || h.dialogue.busy || h.zoneId !== 'building') return;
    this.name();
    const p = h.player.pos;
    if (Math.abs(h.player.camera.position.y - F3 - 1.6) > 1) return;
    if (!this.flag('a06.in') && this.at >= 1 && p.x < -1.7) {
      this.mark('a06.in');
      void h.say([INTRO.inside]);
    } else if (this.step === 'note' && p.x < -1.9 && p.y > 1.1) void this.write();
    else if (this.step === 'leave' && p.x > -0.75) void this.leave();
  }

  private async write(): Promise<void> {
    const h = this.host;
    this.busy = true;
    await h.run(async () => {
      await h.wait(500);
      audio.paper();
      await h.wait(400);
      await h.say(NOTE.open);
      const pick = (await h.ask(NOTE.choice)) || 'way';
      this.st.choices[CHOICE_KEY.room] = pick;
      await h.say([NOTE.after[pick]]);
      await h.wait(500);
      await this.radio(NOTE.radio);
    });
    this.go('leave');
    this.busy = false;
  }

  private async leave(): Promise<void> {
    const h = this.host;
    this.busy = true;
    await h.run(async () => {
      h.hush(0.3, 1.5);
      await turnTo(h, -3.2, F3 + 1.25, 3.2, 1500);
      await h.say(NOTE.leave);
      await h.wait(600);
      h.hush(1, 2);
    });
    this.go('done');
    await this.closingCard();
    this.busy = false;
  }

  /** CHECK-ONLY (확인용): marks where the built story ends for now (ACT 07 is not built). Goes when CHAPTER 02 is bundled. */
  private async closingCard(): Promise<void> {
    const h = this.host;
    h.setDone(true);
    audio.boom();
    const root = el('div', { class: 'ch-end' }, [
      el('div', { class: 'ch-end-label', i18n: 'end.act06.label' }),
      el('div', { class: 'ch-end-title', i18n: 'end.act06.title' }),
      el('div', { class: 'ch-end-rule' }),
      el('div', { class: 'ch-end-next', i18n: 'end.act06.next' }),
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
    // back in the corridor, to look round and to save
    h.setDone(false);
  }

  objective(): Tx | null {
    switch (this.step) {
      case 'start':
        return null;
      case 'breaker':
        return OBJ.breaker;
      case 'work': {
        const left: Tx[] = [];
        if (!this.flag('a06.chain')) left.push(this.flag('a06.inside') ? OBJ.outside : OBJ.inside);
        if (!this.flag('a06.sound')) left.push(OBJ.sound);
        return { ko: left.map((o) => o.ko).join('\n'), en: left.map((o) => o.en).join('\n') };
      }
      case 'note':
        return OBJ.note;
      case 'leave':
        return OBJ.leave;
      case 'done':
        return null;
    }
  }

  completed(): Tx[] {
    const out: Tx[] = [];
    if (this.at > 1) out.push(OBJ.breaker);
    if (this.flag('a06.inside')) out.push(OBJ.inside);
    if (this.flag('a06.chain')) out.push(OBJ.outside);
    if (this.flag('a06.sound')) out.push(OBJ.sound);
    if (this.at > 3) out.push(OBJ.note);
    return out;
  }

  canSave(): boolean {
    return !this.busy && !this.listening && !this.hooked;
  }

  scene(): string {
    return `a06.${this.step}`;
  }
}
