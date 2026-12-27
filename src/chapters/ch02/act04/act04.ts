import { applyI18n } from '../../../i18n';
import { h as el } from '../../../core/stage';
import { audio } from '../../../systems/audio';
import { playWeather, type GameState } from '../../../systems/save';
import type { Line } from '../../../game/dialogue';
import { tr, type Tx } from '../../../game/text';
import type { Collider } from '../../../game/types';
import { EvidencePopup } from '../../../game/evidencePopup';
import { ACT01_EVIDENCE } from '../act01/data';
import { ACT02_EVIDENCE } from '../act02/data';
import { ACT03_EVIDENCE } from '../act03/data';
import { photographPapers } from '../papers';
import type { TenementBuild } from '../../../world/tenement/build';
import type { TenementZoneOpts } from '../../../world/tenement/zone';
import { WALT_AT } from '../../../world/tenement/basement';
import { ENTRANCE, LEVELS, MAIN_X, STAIR } from '../../../world/tenement/plan';
import { ACT04_DOORS } from '../../../world/tenement/units';
import type { Person } from '../../../world/millScene';
import { turnTo, type Act, type ChapterHost, type Spawn } from '../chapter';
import { ACT04_EVIDENCE, ACT04_STEPS, AGAIN, ARRIVE, BREAKER, CAMERA, CLOCK, NAME, NAMES, OBJ, PEGGY, PEGGY_BOOK, THOUGHT, WALT, type Act04Step } from './data';

const [B1, F3] = [LEVELS.B1, LEVELS['3F']];
/** Before 306, where one sees into the gap. */
const AT_306: Spawn = { zone: 'building', x: 0.2, z: 2.78, y: F3, yaw: -2.15 };
const AT_CABINET: Spawn = { zone: 'building', x: -4.75, z: 25.45, y: B1, yaw: Math.PI };
const AT_CAMERA: Spawn = { zone: 'building', x: 0.05, z: 20.35, y: B1, yaw: Math.PI - 0.42 };
type Where = keyof typeof WALT_AT;

/**
 * CHAPTER 02 · ACT 04 "THE PEOPLE AROUND HIM": the tenement by day. Aaron gets out of the pool car; Peggy O'Sullivan
 * behind her chain in 306 and the notebook she holds out (E-24); down to the caretaker, Walt Cooper, in his workshop, the
 * board his keys hang on; with him to the breaker cabinet (E-25), then CAM 03 in the corridor, and up the stairs (the
 * check-only card: ACT 05 is not built).
 *
 * Steps: start → heard → workshop → cabinet → breaker → asked → done. A loaded game restarts at its step. No choice, no
 * Noah (design). B1's stair door is shut until Peggy has been heard: that keeps the design's order.
 */
export class Act04 implements Act {
  readonly building: TenementZoneOpts = { floors: ['B1', '1F', '3F'], doors: ACT04_DOORS, liftsOut: true, day: true, basement: true, ajar: '306', chair: true, live: ['B1:stair'] };
  readonly evidence = [...ACT01_EVIDENCE, ...ACT02_EVIDENCE, ...ACT03_EVIDENCE, ...ACT04_EVIDENCE];
  private host!: ChapterHost;
  private busy = false;
  private where: Where = 'bench';
  /** What stops a player walking through Walt as he stands. */
  private body: Collider | null = null;
  /** What 306 and the caretaker are called when looked at: their names once they have been talked to. */
  private readonly door: Tx = { ...NAMES.door306 };
  private readonly man: Tx = { ...NAMES.super };

  constructor(private st: GameState) {
    if (!ACT04_STEPS.includes(st.ch02.step as Act04Step)) st.ch02.step = 'start';
  }

  private get step(): Act04Step {
    return this.st.ch02.step as Act04Step;
  }

  private get at(): number {
    return ACT04_STEPS.indexOf(this.step);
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

  private go(step: Act04Step): void {
    this.st.ch02.step = step;
    this.host.setObjective();
  }

  setup(host: ChapterHost): void {
    this.host = host;
    host.setWeather(playWeather(this.st));
    const tb = this.tb;
    // the building as this step finds it
    this.walt.lips = () => host.dialogue.lips(NAME.walt);
    this.stand(this.at < 3 ? 'bench' : this.at === 3 ? 'cabinet' : 'corridor');
    tb.basement!.cabinet(this.at >= 3 ? 1 : 0);
    tb.basement!.key.visible = this.at < 3;
    tb.chained!.set(this.at >= 1 ? 1 : 0);
    tb.chained!.book.visible = this.at >= 1 && !this.st.evidence.includes('noise_log');
    if (this.at >= 1) Object.assign(this.door, NAMES.peggy);
    if (this.at >= 2) {
      Object.assign(this.man, NAMES.walt);
      this.openStairDoor();
    }

    const free = () => !this.busy && !host.dialogue.busy;
    host.add('street', 'entrance', NAMES.entrance, 'use', () => void this.frontDoor({ zone: 'building', x: MAIN_X, z: 13.4, y: 0, yaw: Math.PI }), free);
    host.add('building', 'front', NAMES.front, 'use', () => void this.frontDoor({ zone: 'street', x: ENTRANCE.x, z: ENTRANCE.z - 1.2, yaw: 0 }), free);
    host.add('building', 'notebook', NAMES.notebook, 'use', () => void this.notebook(), () => free() && tb.chained!.book.visible);
    host.add('building', 'unit:306', this.door, 'check', () => void this.peggy(), free);
    host.add('building', 'doorb1', NAMES.stairDoor, 'use', () => this.stairDoor(), () => free() && !this.stairDoorOpen);
    for (const w of Object.keys(WALT_AT) as Where[]) host.add('building', `walt_${w}`, this.man, 'check', () => void this.talk(), () => free() && this.where === w);
    host.add('building', 'keyBoard', NAMES.board, 'check', () => void this.board(), () => free() && this.at < 3 && !this.flag('a04.board'));
    host.add('building', 'breaker3F', NAMES.breaker, 'examine', () => void this.breaker(), () => free() && this.step === 'cabinet');
    host.add('building', 'cam03', NAMES.camera, 'check', () => void this.camera(), () => free() && this.step === 'breaker');
  }

  spawn(): Spawn {
    switch (this.step) {
      case 'start':
        return { zone: 'street', x: -18.6, z: -6.5, yaw: Math.PI };
      case 'heard':
        return AT_306;
      case 'workshop':
        return { zone: 'building', x: -19.3, z: 17.2, y: B1, yaw: 0 };
      case 'cabinet':
        return AT_CABINET;
      case 'breaker':
      case 'asked':
        return AT_CAMERA;
      case 'done':
        return { zone: 'building', x: (STAIR.doorX0 + STAIR.doorX1) / 2, z: STAIR.doorZ + 0.9, y: B1, yaw: Math.PI };
    }
  }

  begin(): void {
    if (this.flag('a04.arrived')) return;
    this.busy = true;
    this.host.queue(() => this.arrive());
  }

  /** The car stops in the dark, a door; he stands by it on the pavement. */
  private async arrive(): Promise<void> {
    const h = this.host;
    await h.run(async () => {
      await h.fade(0, true);
      h.drive(0);
      await h.wait(900);
      h.setPlace('street');
      audio.carDoor();
      await h.wait(500);
      await h.fade(1);
      audio.phoneBuzz([180, 90, 180]);
      await h.wait(700);
      await h.say(ARRIVE);
    });
    this.st.ch02.flags['a04.arrived'] = true;
    this.busy = false;
  }

  /** In or out: the front door is never locked. */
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

  // ---------------------------------------------------------------- 306

  private async peggy(): Promise<void> {
    const h = this.host;
    this.busy = true;
    if (this.step !== 'start') {
      await h.run(async () => void (await h.say([this.tb.chained!.book.visible ? AGAIN.peggyBook : AGAIN.peggy])));
      this.busy = false;
      return;
    }
    const c = this.tb.chained!;
    await h.run(async () => {
      audio.knock();
      await turnTo(h, 1.35, F3 + 1.5, 3.46, 900, AT_306);
      await h.wait(900);
      audio.door();
      await this.ease(650, (k) => c.set(k));
      await h.say(PEGGY);
      c.book.visible = true;
      audio.paper();
      void turnTo(h, 1.13, F3 + 1.14, 3.39, 700);
      await h.say(PEGGY_BOOK);
    });
    Object.assign(this.door, NAMES.peggy);
    this.busy = false;
    this.go('heard');
  }

  private async notebook(): Promise<void> {
    const h = this.host;
    const ev = ACT04_EVIDENCE[0];
    this.busy = true;
    audio.paper();
    h.addEvidence(ev.id, CLOCK.notebook);
    await photographPapers(this.st);
    await h.overlay(() => new EvidencePopup(h.stage).show(ev, this.st.photos[ev.id]));
    this.tb.chained!.book.visible = false; // handed back
    audio.paper();
    void h.say([THOUGHT.notebook]);
    this.busy = false;
  }

  // ---------------------------------------------------------------- down to B1

  private stairDoorOpen = false;

  /** Shut until Peggy has been heard; then it opens, once. */
  private stairDoor(): void {
    if (this.step === 'start') {
      audio.locked();
      this.host.hud.notice(tr(OBJ.peggy));
      return;
    }
    audio.door(true);
    this.openStairDoor();
  }

  private openStairDoor(): void {
    this.stairDoorOpen = true;
    this.tb.openDoor('B1:stair');
  }

  // ---------------------------------------------------------------- Walt

  /** Where he is: at his bench, by the cabinet, in the corridor. */
  private stand(w: Where): void {
    const L = this.host.world.zones.building.L;
    if (this.body) L.colliders.splice(L.colliders.indexOf(this.body), 1);
    this.body = null;
    this.where = w;
    const { x, z, yaw, pose } = WALT_AT[w];
    this.walt.group.position.set(x, B1, z);
    this.walt.group.rotation.y = yaw;
    this.walt.pose(pose);
    if (w === 'bench') return; // the bench and the stool stop him there
    // wider than he is: his face stays the better part of a metre off (user, 2026-12-27)
    this.body = { minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.6, maxZ: z + 0.6, yMin: B1 - 0.05, yMax: B1 + 2 };
    L.colliders.push(this.body);
  }

  /** Lines with him: he looks up at Aaron while they last. */
  private async speak(lines: Line[]): Promise<void> {
    const w = this.walt;
    w.look = this.host.player.camera.position;
    w.talk = true;
    try {
      await this.host.say(lines);
    } finally {
      w.talk = false;
    }
  }

  private head(): { x: number; y: number; z: number } {
    const p = this.walt.group.position;
    return { x: p.x, y: B1 + (this.where === 'bench' ? 1.18 : 1.6), z: p.z + (this.where === 'bench' ? 0.25 : 0) };
  }

  private async talk(): Promise<void> {
    const h = this.host;
    this.busy = true;
    const first = this.step === 'heard';
    await h.run(async () => {
      const p = this.head();
      void turnTo(h, p.x, p.y, p.z, 600);
      await this.speak(first ? WALT : [AGAIN.walt]);
    });
    this.busy = false;
    if (!first) return;
    Object.assign(this.man, NAMES.walt);
    this.go('workshop');
    if (this.flag('a04.board')) void this.toCabinet();
  }

  private async board(): Promise<void> {
    const h = this.host;
    this.busy = true;
    await h.run(async () => void (await h.say([THOUGHT.board])));
    this.st.ch02.flags['a04.board'] = true;
    this.busy = false;
    h.setObjective();
    if (this.step === 'workshop') void this.toCabinet();
  }

  // ---------------------------------------------------------------- the cabinet

  /** He takes the key off the board and they go across: a cut, and he opens it. */
  private async toCabinet(): Promise<void> {
    const h = this.host;
    this.busy = true;
    await h.run(async () => {
      await h.wait(500);
      await h.fade(0);
      await h.fade(0, true);
      this.tb.basement!.key.visible = false;
      audio.pickup();
      this.stand('cabinet');
      h.enter(AT_CABINET);
      h.player.canMove = h.player.canLook = false;
      await h.wait(900);
      await h.fade(1);
      audio.click();
      await h.wait(450);
      audio.panelDoor();
      await this.ease(1100, (k) => this.tb.basement!.cabinet(k));
    });
    this.go('cabinet');
    this.busy = false;
  }

  private async breaker(): Promise<void> {
    const h = this.host;
    const ev = ACT04_EVIDENCE[1];
    this.busy = true;
    const photo = h.photograph(ev.id);
    h.addEvidence(ev.id, CLOCK.breaker);
    await h.overlay(() => new EvidencePopup(h.stage).show(ev, photo));
    await h.run(async () => {
      const p = this.head();
      void h.wait(1500).then(() => turnTo(h, p.x, p.y, p.z, 900));
      await this.speak(BREAKER);
      await h.wait(300);
      // out into the corridor, he comes along
      await h.fade(0);
      await h.fade(0, true);
      this.stand('corridor');
      h.enter(AT_CAMERA);
      h.player.canMove = h.player.canLook = false;
      await h.wait(700);
      await h.fade(1);
    });
    this.go('breaker');
    this.busy = false;
  }

  private async camera(): Promise<void> {
    const h = this.host;
    this.busy = true;
    await h.run(async () => {
      await this.speak(CAMERA);
    });
    this.go('asked');
    this.busy = false;
  }

  // ---------------------------------------------------------------- up the stairs

  /** Gazed at 306's peephole for, and how long it has been dark. */
  private gaze = 0;
  private dark = 0;

  /** 306's peephole: its light goes out as he comes to the door, and comes back. Somebody was looking (once). */
  private peephole(dt: number): void {
    if (this.dark > 0) {
      this.dark += dt;
      const back = this.dark - 2.6;
      this.tb.chained!.peep(back > 0 ? Math.min(1, back / 0.25) : Math.max(0, 1 - this.dark / 0.16));
      if (back > 0.25) this.dark = 0;
      return;
    }
    const h = this.host;
    if (this.flag('a04.peep') || this.step !== 'start' || h.zoneId !== 'building' || h.mode !== 'play' || this.busy || h.dialogue.busy) return;
    const eye = h.player.camera.position;
    const to = { x: 1.1 - eye.x, y: F3 + 1.51 - eye.y, z: 3 - eye.z };
    const far = Math.hypot(to.x, to.y, to.z);
    const a = h.player.forward();
    this.gaze = far < 3.2 && (to.x * a.x + to.y * a.y + to.z * a.z) / far > 0.9 ? this.gaze + dt : 0;
    if (this.gaze < 0.35) return;
    this.st.ch02.flags['a04.peep'] = true;
    this.dark = dt;
  }

  update(dt: number): void {
    const h = this.host;
    this.peephole(dt);
    // once 306 has been heard, the chair by 307 faces him whenever he has not been looking
    const chair = h.world.zones.building.chair;
    if (chair && h.mode === 'play' && !this.busy && h.zoneId === 'building') {
      chair.awake = this.at >= 1;
      chair.update(dt, h.player.camera.position, h.player.forward());
    }
    if (h.mode !== 'play' || this.busy || this.step !== 'asked' || h.zoneId !== 'building') return;
    const p = h.player;
    // on his way along the corridor to the stairs, the lamps go out toward him (once)
    if (!this.flag('a04.lamps') && this.tb.hall && !h.dialogue.busy && p.floorY < B1 + 0.1 && p.pos.y < 21.1 && p.pos.y > 19.5 && p.pos.x < -2.2 && p.pos.x > -8 && Math.sin(p.yaw) > 0.8) {
      const hall = this.tb.hall;
      this.st.ch02.flags['a04.lamps'] = true;
      this.busy = true;
      void h.scares.corridor(hall.count, (i, k) => hall.set(i, k), B1).finally(() => (this.busy = false));
      return;
    }
    if (p.pos.x > STAIR.x1 && p.pos.x < STAIR.x0 && p.pos.y > STAIR.landZ && p.floorY > B1 + 0.6) void this.leave();
  }

  /** The stairs again: nothing is built past here yet. */
  private async leave(): Promise<void> {
    this.busy = true;
    this.go('done');
    await this.closingCard();
    this.busy = false;
  }

  /** `set` from 0 to 1 over `ms`, easing at both ends. */
  private async ease(ms: number, set: (k: number) => void): Promise<void> {
    const n = Math.max(1, Math.round(ms / 16));
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      set(k * k * (3 - 2 * k));
      await this.host.wait(16);
    }
  }

  /** CHECK-ONLY (확인용): marks where the built story ends for now (ACT 05 is not built). Goes when CHAPTER 02 is bundled. */
  private async closingCard(): Promise<void> {
    const h = this.host;
    h.setDone(true);
    audio.boom();
    const root = el('div', { class: 'ch-end' }, [
      el('div', { class: 'ch-end-label', i18n: 'end.act04.label' }),
      el('div', { class: 'ch-end-title', i18n: 'end.act04.title' }),
      el('div', { class: 'ch-end-rule' }),
      el('div', { class: 'ch-end-next', i18n: 'end.act04.next' }),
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
    // back on the stairs, to look round and to save
    h.setDone(false);
  }

  objective(): Tx | null {
    switch (this.step) {
      case 'start':
        return OBJ.peggy;
      case 'heard':
        return OBJ.walt;
      case 'workshop':
        return OBJ.board;
      case 'cabinet':
        return OBJ.breaker;
      case 'breaker':
        return OBJ.camera;
      case 'asked':
        return OBJ.leave;
      case 'done':
        return null;
    }
  }

  completed(): Tx[] {
    return [OBJ.peggy, OBJ.walt, OBJ.board, OBJ.breaker, OBJ.camera, OBJ.leave].slice(0, this.at);
  }

  canSave(): boolean {
    return !this.busy;
  }

  scene(): string {
    return `a04.${this.step}`;
  }
}
