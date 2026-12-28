import * as THREE from 'three';
import scratchedUrl from '../../../assets/photo/west_tenements_2021_scratched.jpg';
import snowUrl from '../../../assets/photo/west_tenements_2021_snow.jpg';
import { applyI18n, t } from '../../../i18n';
import { h as el } from '../../../core/stage';
import { audio } from '../../../systems/audio';
import { playWeather, type GameState } from '../../../systems/save';
import { keyLabel, settings } from '../../../systems/settings';
import type { Line } from '../../../game/dialogue';
import { smooth } from '../../../game/over';
import { tr, type Tx } from '../../../game/text';
import type { PhoneData } from '../../../game/smartphone/types';
import { EvidencePopup } from '../../../game/evidencePopup';
import type { EvidenceDef } from '../../../game/types';
import { AARON_PHONE } from '../../ch01/aaronPhoneData';
import { ACT01_EVIDENCE } from '../act01/data';
import { ACT02_EVIDENCE } from '../act02/data';
import { ACT03_EVIDENCE } from '../act03/data';
import { ACT04_EVIDENCE, AGAIN as AGAIN04 } from '../act04/data';
import { photographPapers } from '../papers';
import type { TenementBuild } from '../../../world/tenement/build';
import type { TenementZoneOpts } from '../../../world/tenement/zone';
import { WALT_AT } from '../../../world/tenement/basement';
import { ENTRANCE, LEVELS, MAIN_X } from '../../../world/tenement/plan';
import { ACT04_DOORS } from '../../../world/tenement/units';
import type { Person } from '../../../world/millScene';
import { titleCard, turnTo, type Act, type ChapterHost, type PhoneUse, type Spawn } from '../chapter';
import { act05Evidence, ACT05_STEPS, AFTER, AGAIN, CHOICE_KEY, CLOCK, ELLIS, INTRO, MAYA, MAYA_CHOICE, NAME, NAMES, OBJ, OPTIONAL, PAPERS, PEGGY, PEGGY_BACK, PEGGY_CHOICE, TEXTS, YARD, type Act05Step } from './data';
import { ellisPapers } from './papers';

const [B1, F3] = [LEVELS.B1, LEVELS['3F']];
/** Before 306, where one sees into the gap (as in ACT 04). */
const AT_306: Spawn = { zone: 'building', x: 0.2, z: 2.78, y: F3, yaw: -2.15 };
/** The west corridor on 3F: the last of the doors behind him, 306 and 307 ahead. */
const HALL: Spawn = { zone: 'building', x: 0, z: 10.2, y: F3, yaw: 0 };
/** Where the photograph was taken, and what its middle is on. */
const SPOT = { x: -20.1, z: 1.6, lookX: -19.9, lookY: 2.6, lookZ: 12.4 };
const NEAR = 1.5;

/**
 * CHAPTER 02 · ACT 05 "THE MISSING FACE": the same visit, from 11:40. The photo is shown to Peggy (she stops at the
 * scratched face); Ellis sends Nathan's rental application and the clipping he had put in it (E-32), read on Aaron's
 * phone; the place in the yard the photo was taken from can be found (E-26). With the first two done, Maya rings at noon
 * (E-27 if asked), then Ellis, and he goes to 307 (the check-only card: ACT 06 is not built).
 *
 * Steps: start → free → noon → ellis → unit → done. In `free` the order is the player's. A player without the framed photo
 * hears of the same winter from a picture of Peggy's own.
 */
export class Act05 implements Act {
  // the building stays as ACT 04 had it: from there it is not put up anew
  readonly building: TenementZoneOpts = { floors: ['B1', '1F', '3F'], doors: ACT04_DOORS, liftsOut: true, day: true, basement: true, ajar: '306', chair: true, live: ['B1:stair'] };
  readonly evidence: EvidenceDef[];
  private readonly own: EvidenceDef[];
  /** He has the framed photo of the three. */
  private readonly hasPhoto: boolean;
  private host!: ChapterHost;
  private busy = false;

  constructor(private st: GameState) {
    if (!ACT05_STEPS.includes(st.ch02.step as Act05Step)) st.ch02.step = 'start';
    this.hasPhoto = st.evidence.includes('photo');
    this.own = act05Evidence(!this.hasPhoto);
    this.evidence = [...ACT01_EVIDENCE, ...ACT02_EVIDENCE, ...ACT03_EVIDENCE, ...ACT04_EVIDENCE, ...this.own];
  }

  private get step(): Act05Step {
    return this.st.ch02.step as Act05Step;
  }

  private get at(): number {
    return ACT05_STEPS.indexOf(this.step);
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

  private go(step: Act05Step): void {
    this.st.ch02.step = step;
    this.host.setObjective();
  }

  setup(host: ChapterHost): void {
    this.host = host;
    host.setWeather(playWeather(this.st));
    host.world.setStreetNoon();
    const tb = this.tb;
    // two hours on: 306 shut again, Walt back at his bench, his cabinet locked and its key on the board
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

    const free = () => !this.busy && !host.dialogue.busy;
    host.add('street', 'entrance', NAMES.entrance, 'use', () => void this.frontDoor({ zone: 'building', x: MAIN_X, z: 13.4, y: 0, yaw: Math.PI }), free);
    host.add('building', 'front', NAMES.front, 'use', () => void this.frontDoor({ zone: 'street', x: ENTRANCE.x, z: ENTRANCE.z - 1.2, yaw: 0 }), free);
    host.add('building', 'unit:306', NAMES.peggy, 'check', () => void this.peggy(), free);
    host.add('building', 'unit:307', NAMES.unit307, 'check', () => void this.unit307(), free);
    host.add('building', 'walt_bench', NAMES.walt, 'check', () => void this.talkWalt(), free);
    // the place itself: something to use in the air before him while he stands there and looks at the door
    const street = host.world.zones.street;
    street.anchors.photoSpot ??= street.L.proxy([SPOT.x + 0.02, 1.6, SPOT.z + 1.9], [2.6, 1.7, 0.1]);
    host.add('street', 'photoSpot', NAMES.spot, 'check', () => void this.matchPhoto(), () => free() && this.seeking && this.near() < NEAR && host.player.pos.y < SPOT.z + 1.2);
    void ellisPapers(); // drawn now, not when the phone comes out
    this.loadPrints();
  }

  spawn(): Spawn {
    return HALL;
  }

  begin(): void {
    if (this.step !== 'start') return;
    this.busy = true;
    this.host.queue(() => this.intro());
  }

  /** Twenty to twelve: the hours between are not shown. */
  private async intro(): Promise<void> {
    const h = this.host;
    await h.run(async () => {
      await h.fade(0, true);
      h.setPlace('building');
      h.enter(HALL);
      await titleCard(h, [{ cls: 'c2-title-time', text: `${CLOCK.start} · WEST TENEMENTS` }], 1700);
      h.player.canMove = h.player.canLook = false;
      await h.fade(1);
      await h.say([INTRO.doors]);
      await h.wait(400);
      audio.phoneBuzz([180, 90, 180]);
      await h.wait(700);
      await h.say(INTRO.texts);
      if (this.hasPhoto) await h.say([INTRO.photo]);
    });
    this.go('free');
    this.busy = false;
    h.hud.keyHint(`${t('hud.phone')} ${tr(TEXTS.open)} [${keyLabel(settings.get().controls.keys.phone)}]`, 6000);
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

  // ---------------------------------------------------------------- the prints, in the hand and through the gap

  /** The photo as a thing: its picture on one side, paper on the other. */
  private print!: THREE.Group;

  private loadPrints(): void {
    const L = this.host.world.zones.building.L;
    const g = new THREE.Group();
    g.name = 'PROP_PRINT';
    g.visible = false;
    const map = L.track(new THREE.TextureLoader().load(this.hasPhoto ? scratchedUrl : snowUrl));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const geo = L.track(new THREE.PlaneGeometry(0.152, 0.114));
    const front = new THREE.Mesh(geo, L.track(new THREE.MeshBasicMaterial({ map, color: this.hasPhoto ? 0xb4b4b0 : 0xffffff })));
    const back = new THREE.Mesh(geo, L.track(new THREE.MeshBasicMaterial({ map: L.track(backTexture(this.hasPhoto ? '' : tr(PEGGY_BACK))), color: 0xa8a8a2 })));
    back.rotation.y = Math.PI;
    back.position.z = -0.0006;
    for (const m of [front, back]) {
      m.userData.noRay = true;
      m.castShadow = false;
      g.add(m);
    }
    this.tb.floors['3F']!.add(g);
    this.print = g;
  }

  /** Where the print is: before his eyes, handed over at the gap, or in the dark behind the door. */
  private place(where: 'eyes' | 'below' | 'gap' | 'inside', flip = false): { p: THREE.Vector3; q: THREE.Quaternion } {
    const cam = this.host.player.camera;
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), flip ? Math.PI : 0);
    if (where === 'eyes' || where === 'below') {
      cam.updateMatrixWorld();
      // hers is held closer: the three stand small in it, and he has to see that Nathan smiles
      const p = new THREE.Vector3(0, where === 'eyes' ? -0.008 : -0.34, where === 'eyes' ? (this.hasPhoto ? -0.2 : -0.13) : -0.24).applyMatrix4(cam.matrixWorld);
      return { p, q: cam.getWorldQuaternion(new THREE.Quaternion()).multiply(turn) };
    }
    // its picture to the one behind the door (+x)
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2 - 0.25, 0));
    return { p: new THREE.Vector3(where === 'gap' ? 1.06 : 1.42, F3 + (where === 'gap' ? 1.27 : 1.22), where === 'gap' ? 3.36 : 3.45), q };
  }

  private async carry(to: ReturnType<Act05['place']>, ms: number): Promise<void> {
    const g = this.print;
    const p = g.position.clone();
    const q = g.quaternion.clone();
    await this.host.over(ms, (k) => {
      g.position.lerpVectors(p, to.p, smooth(k));
      g.quaternion.slerpQuaternions(q, to.q, smooth(k));
    });
  }

  private put(at: ReturnType<Act05['place']>): void {
    this.print.position.copy(at.p);
    this.print.quaternion.copy(at.q);
    this.print.visible = true;
  }

  // ---------------------------------------------------------------- 306

  private async peggy(): Promise<void> {
    const h = this.host;
    const c = this.tb.chained!;
    this.busy = true;
    if (this.flag('a05.peggy')) {
      const spot = this.st.choices[CHOICE_KEY.peggy] === 'more' ? AGAIN.more : AGAIN.stop;
      await h.run(async () => void (await h.say([spot])));
      this.busy = false;
      return;
    }
    await h.run(async () => {
      audio.knock();
      await turnTo(h, 1.35, F3 + 1.5, 3.46, 900, AT_306);
      await h.wait(900);
      audio.door();
      await h.over(650, (k) => c.set(smooth(k)));
      await h.say(PEGGY.hello);
      if (this.hasPhoto) await this.scratched();
      else await this.firstSnow();
      await h.say(PEGGY.winter);
      await h.wait(300);
      await h.over(500, (k) => c.set(1 - smooth(k)));
      audio.door();
    });
    this.mark('a05.peggy');
    h.setObjective();
    this.busy = false;
    await this.together();
  }

  /** She looks at the photo of the three, and stops at the middle one. */
  private async scratched(): Promise<void> {
    const h = this.host;
    this.put(this.place('below'));
    audio.paper();
    await this.carry(this.place('eyes'), 700);
    await h.say(PEGGY.offer);
    await h.wait(700);
    await this.carry(this.place('gap'), 900);
    await h.wait(250);
    audio.paper();
    await this.carry(this.place('inside'), 700);
    this.print.visible = false;
    await h.say(PEGGY.glasses);
    await h.wait(1500);
    await h.say(PEGGY.yard);
    // nothing but the clock on her wall
    h.hush(0.08, 0.6);
    await h.wait(500);
    for (let i = 0; i < 4; i++) {
      audio.wallClock(i % 2);
      await h.wait(1000);
    }
    await h.say(PEGGY.face);
    h.hush(1, 2.5);
    const pick = (await h.ask(PEGGY_CHOICE)) || 'stop';
    this.st.choices[CHOICE_KEY.peggy] = pick;
    await h.say(pick === 'more' ? PEGGY.more : PEGGY.stop);
    this.put(this.place('inside'));
    audio.paper();
    await this.carry(this.place('gap'), 600);
    await this.carry(this.place('below'), 700);
    this.print.visible = false;
  }

  /** He has no photo to show: she has one, of the first snow. */
  private async firstSnow(): Promise<void> {
    const h = this.host;
    await h.say(PEGGY.known);
    this.put(this.place('inside'));
    audio.paper();
    void this.carry(this.place('gap'), 900).then(() => this.carry(this.place('eyes'), 900));
    await h.say(PEGGY.hers);
    audio.paper();
    await this.carry(this.place('eyes', true), 600);
    await h.say(PEGGY.back);
    await this.carry(this.place('below', true), 600);
    this.print.visible = false;
  }

  // ---------------------------------------------------------------- his phone: what Ellis sent

  async phone(): Promise<PhoneUse> {
    const { form, clip } = await ellisPapers();
    const day = AARON_PHONE.today;
    const time = CLOCK.start;
    const data: PhoneData = {
      ...AARON_PHONE,
      chats: AARON_PHONE.chats.map((c) =>
        c.id !== 'a-ellis'
          ? c
          : {
              ...c,
              msgs: [
                ...c.msgs,
                { from: 'ellis', text: TEXTS.morning, day, time: '08:40' },
                { from: 'ellis', text: TEXTS.found, day, time },
                { from: 'ellis', text: { ko: '', en: '' }, day, time, attach: 'a05-form' },
                { from: 'ellis', text: { ko: '', en: '' }, day, time, attach: 'a05-clip' },
                { from: 'ellis', text: TEXTS.two, day, time },
              ],
            },
      ),
      photos: [
        { id: 'a05-form', src: form, album: TEXTS.album, day, time, caption: TEXTS.form },
        { id: 'a05-clip', src: clip, album: TEXTS.album, day, time, caption: TEXTS.clip },
        ...AARON_PHONE.photos,
      ],
    };
    return {
      data,
      clock: this.at >= ACT05_STEPS.indexOf('ellis') ? CLOCK.ellis : this.step === 'noon' ? CLOCK.maya : this.flag('a05.spot') ? CLOCK.spot : CLOCK.start,
      // the first time it comes up on what she sent
      start: this.step === 'free' && !this.flag('a05.papers') ? { app: 'messenger', page: 'chat', arg: 'a-ellis' } : undefined,
      closed: () => void this.read(),
    };
  }

  /** The phone is put away: what he makes of the papers he has looked at. */
  private async read(): Promise<void> {
    if (this.step !== 'free' || this.busy || this.flag('a05.papers')) return;
    const h = this.host;
    const seen = (id: string) => this.st.aaronPhone.seen.includes(`photo:${id}`);
    const lines: Line[] = [];
    if (seen('a05-form') && !this.flag('a05.form')) {
      this.mark('a05.form');
      lines.push(PAPERS.form);
    }
    if (seen('a05-clip') && !this.flag('a05.clip')) {
      this.mark('a05.clip');
      lines.push(...PAPERS.clip);
    }
    if (!lines.length) return;
    this.busy = true;
    await h.run(async () => void (await h.say(lines)));
    if (this.flag('a05.form') && this.flag('a05.clip')) {
      await this.file('rental_form', CLOCK.papers);
      this.mark('a05.papers');
    }
    h.setObjective();
    this.busy = false;
    await this.together();
  }

  private async file(id: string, at: string): Promise<void> {
    const h = this.host;
    const ev = this.own.find((e) => e.id === id)!;
    h.addEvidence(id, at);
    await photographPapers(this.st);
    await h.overlay(() => new EvidencePopup(h.stage).show(ev, this.st.photos[id]));
  }

  /** Peggy heard and the papers read, in whichever order: the two put side by side. */
  private async together(): Promise<void> {
    if (this.step !== 'free' || !this.flag('a05.peggy') || !this.flag('a05.papers')) return;
    const h = this.host;
    this.busy = true;
    await h.run(async () => {
      await h.wait(700);
      await h.say([PAPERS.both]);
    });
    this.since = 0;
    this.go('noon');
    this.busy = false;
  }

  // ---------------------------------------------------------------- the yard

  /** The print held up at the edge of the picture, out in the yard. */
  private card: HTMLElement | null = null;

  /** The place is still to be found, and he has a picture to find it by. */
  private get seeking(): boolean {
    return !this.flag('a05.spot') && this.step !== 'start' && (this.hasPhoto || this.flag('a05.peggy'));
  }

  private near(): number {
    const p = this.host.player.pos;
    return Math.hypot(p.x - SPOT.x, p.y - SPOT.z);
  }

  private holdCard(): void {
    const h = this.host;
    const on = this.seeking && h.zoneId === 'street' && h.mode === 'play' && !this.busy;
    if (!on) {
      if (this.card && !this.card.classList.contains('is-match')) {
        this.card.remove();
        this.card = null;
      }
      return;
    }
    if (!this.card) {
      this.card = el('div', { class: 'a5-print' }, [el('img', { src: this.hasPhoto ? scratchedUrl : snowUrl, alt: '' })]);
      h.stage.append(this.card);
    }
    // the nearer he is to where it was taken from, the straighter and clearer he holds it
    const f = h.player.forward();
    const to = { x: SPOT.lookX - h.player.pos.x, z: SPOT.lookZ - h.player.pos.y };
    const faces = Math.max(0, (f.x * to.x + f.z * to.z) / Math.hypot(to.x, to.z));
    const k = Math.max(0, 1 - Math.max(0, this.near() - NEAR * 0.6) / 9) * faces;
    this.card.style.setProperty('--k', k.toFixed(3));
  }

  private async matchPhoto(): Promise<void> {
    const h = this.host;
    const card = this.card;
    this.busy = true;
    await h.run(async () => {
      card?.classList.add('is-match');
      audio.paper();
      await turnTo(h, SPOT.lookX, SPOT.lookY, SPOT.lookZ, 1300, SPOT);
      await h.wait(900);
      await h.say([YARD.here]);
      card?.classList.add('is-gone');
      await h.wait(1500);
      await h.say([this.hasPhoto ? YARD.someone : YARD.hers]);
    });
    card?.remove();
    this.card = null;
    this.mark('a05.spot');
    h.photograph('photo_spot');
    await this.file('photo_spot', CLOCK.spot);
    h.setObjective();
    this.busy = false;
  }

  // ---------------------------------------------------------------- noon

  private since = 0;

  private async maya(): Promise<void> {
    const h = this.host;
    this.busy = true;
    let asked = false;
    await h.run(async () => {
      h.hush(0.35, 1);
      await h.phoneCall('maya', CLOCK.maya, async () => {
        await h.say(MAYA.open);
        const pick = (await h.ask(MAYA_CHOICE(this.hasPhoto))) || 'end';
        this.st.choices[CHOICE_KEY.maya] = pick;
        asked = pick === 'marks';
        if (asked) await h.say([this.hasPhoto ? MAYA.ask : MAYA.askBlind, ...MAYA.marks]);
      });
      h.hush(1, 1);
    });
    if (asked) await this.file('scratch_marks', CLOCK.maya);
    this.since = 0;
    this.go('ellis');
    this.busy = false;
  }

  private async ellis(): Promise<void> {
    const h = this.host;
    this.busy = true;
    await h.run(async () => {
      h.hush(0.35, 1);
      await h.phoneCall('ellis', CLOCK.ellis, async () => void (await h.say(ELLIS)));
      h.hush(1, 1);
      await h.wait(900);
      await h.say(AFTER);
    });
    this.go('unit');
    this.busy = false;
  }

  update(dt: number): void {
    const h = this.host;
    this.holdCard();
    if (h.mode !== 'play' || this.busy || h.dialogue.busy) return;
    if (this.seeking && h.zoneId === 'street' && !this.flag('a05.yard')) {
      this.mark('a05.yard');
      void h.say([YARD.order]);
      return;
    }
    if (this.step !== 'noon' && this.step !== 'ellis') return;
    this.since += dt;
    if (this.step === 'noon' && this.since > 6) void this.maya();
    else if (this.step === 'ellis' && this.since > 4) void this.ellis();
  }

  // ---------------------------------------------------------------- 307

  private async unit307(): Promise<void> {
    if (this.step !== 'unit') {
      audio.locked();
      return;
    }
    this.busy = true;
    this.go('done');
    await this.closingCard();
    this.busy = false;
  }

  /** CHECK-ONLY (확인용): marks where the built story ends for now (ACT 06 is not built). Goes when CHAPTER 02 is bundled. */
  private async closingCard(): Promise<void> {
    const h = this.host;
    h.setDone(true);
    audio.boom();
    const root = el('div', { class: 'ch-end' }, [
      el('div', { class: 'ch-end-label', i18n: 'end.act05.label' }),
      el('div', { class: 'ch-end-title', i18n: 'end.act05.title' }),
      el('div', { class: 'ch-end-rule' }),
      el('div', { class: 'ch-end-next', i18n: 'end.act05.next' }),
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
      case 'free': {
        // both are open at once, in any order; the yard beside them
        const left: Tx[] = [];
        if (!this.flag('a05.peggy')) left.push(this.hasPhoto ? OBJ.peggy : OBJ.peggyNoPhoto);
        if (!this.flag('a05.papers')) left.push(OBJ.papers);
        if (this.seeking) left.push({ ko: `${OPTIONAL.ko} ${OBJ.spot.ko}`, en: `${OPTIONAL.en} ${OBJ.spot.en}` });
        return { ko: left.map((o) => o.ko).join('\n'), en: left.map((o) => o.en).join('\n') };
      }
      case 'noon':
        return OBJ.maya;
      case 'ellis':
        return OBJ.ellis;
      case 'unit':
        return OBJ.unit;
      case 'done':
        return null;
    }
  }

  completed(): Tx[] {
    const out: Tx[] = [];
    if (this.flag('a05.peggy')) out.push(this.hasPhoto ? OBJ.peggy : OBJ.peggyNoPhoto);
    if (this.flag('a05.papers')) out.push(OBJ.papers);
    if (this.flag('a05.spot')) out.push(OBJ.spot);
    return [...out, ...[OBJ.maya, OBJ.ellis, OBJ.unit].slice(0, Math.max(0, this.at - 2))];
  }

  canSave(): boolean {
    return !this.busy;
  }

  scene(): string {
    return `a05.${this.step}`;
  }
}

/** The back of a print: paper, and what was written on it. */
function backTexture(text: string): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 384;
  const c = cv.getContext('2d')!;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    c.fillStyle = '#d6cfbd';
    c.fillRect(0, 0, 512, 384);
    c.fillStyle = '#2a3352';
    c.font = '64px "Nanum Pen Script", "Caveat", cursive';
    c.textAlign = 'center';
    c.fillText(text, 256, 206, 460);
    tex.needsUpdate = true;
  };
  draw();
  if (text) void document.fonts.load('64px "Nanum Pen Script"', text).then(draw, () => undefined);
  return tex;
}
