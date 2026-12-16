import * as THREE from 'three';
import { h, input, type Layer } from '../../core/stage';
import { applyI18n, t } from '../../i18n';
import { PLAY_PROFILE, type CctvView } from '../../render/cctv';
import { audio, type Ch02Ambience, type Ch02Place } from '../../systems/audio';
import { formatPlayTime, newCh02State, normalizeState, putSave, savesArePersistent, type GameState, type SaveRecord, type SlotId } from '../../systems/save';
import { settings } from '../../systems/settings';
import { CaseFile, type CaseSource, type CaseTab, type RadioEntry } from '../../game/caseFile';
import { Inventory } from '../../game/inventory';
import { EvidencePopup } from '../../game/evidencePopup';
import { GEAR, batteryPct, batteryStage, beamLevel } from '../../game/gear';
import type { Panel } from '../../ui/panel';
import { Dialogue, type Line } from '../../game/dialogue';
import { Hud } from '../../game/hud';
import { Choice } from '../../game/choice';
import { PauseMenu } from '../../game/pauseMenu';
import { Player } from '../../game/player';
import { tr, type Tx } from '../../game/text';
import type { EvidenceDef, InteractKind, Interactable, InventoryItem, LogDef } from '../../game/types';
import { SettingsPanel } from '../../scenes/title/settingsPanel';
import { hideProgress } from '../../game/loadProgress';
import { warmUp } from '../../game/warmUp';
import { EVIDENCE, ITEMS, ITEMS_BY_ID, LINES, LOG, RADIO, START_ITEMS } from '../ch01/data';
import { CASE_KINDS, CH02_EVIDENCE, CH02_LOG, CHOICE1, CHOICE2, FITS, FOLLOW_UPS, LINES2, LOG2, NOTES, OBJ, RECORD_FIELDS } from './data';
import { RecordForm } from './recordForm';
import { LOG_ROWS } from '../ch01/approachData';
import { SPOTS, buildCh02, type Ch02World, type Zone, type ZoneId } from './world';

type Mode = 'play' | 'panel' | 'pause' | 'event' | 'end';

/** Where the act stands; a loaded game starts again at the beginning of its step. */
type Step = 'stairs' | 'street' | 'car' | 'station' | 'brief' | 'done';

const RAY_FAR = 2.4;
const ALL_EVIDENCE: EvidenceDef[] = [...EVIDENCE, ...CH02_EVIDENCE];
const EVIDENCE_BY_ID = new Map(ALL_EVIDENCE.map((e) => [e.id, e]));
const ALL_LOG: Record<string, LogDef> = { ...LOG, ...LOG2 };
/** Radio heard in this act, by the id kept in the save's radio list. */
const RADIO2: Record<string, Line[]> = { c2_car: LINES2.carRadio };
const PLACE: Record<ZoneId, Ch02Place> = { building: 'building', street: 'street', car: 'car', station: 'station' };

/** The clock at each beat of the act (it does not run with play time: the act is a fixed 44 minutes). */
const CLOCK: Record<string, string> = {
  stairs: '05:06',
  signed: '05:08',
  street: '05:10',
  car: '05:12',
  station: '05:24',
  record: '05:40',
  brief: '05:50',
};

interface Zoned extends Interactable {
  zone: ZoneId;
}

/**
 * CHAPTER 02 — THE MONSTER, ACT 01 "AFTER THE SCENE" (design doc "KREVLIS 챕터 2 기획안과 ACT 01 설계").
 * From the third-floor stairwell, out past the officer at the door, Ellis and her car, to the station, the first case
 * record and the team briefing. Only ACT 01 is built; the act ends on its own card and returns to the title.
 *
 * Kept from CHAPTER 01 and shared with it: the player, the HUD, subtitles, the case file, the inventory, the
 * flashlight, the pause menu and its save slots. New here: the spoken choice (game/choice.ts) and the case record
 * (recordForm.ts). Aaron's phone and the battery swap are not in this act yet (see the report).
 */
export class Chapter02 implements Layer {
  private world!: Ch02World;
  private zone!: Zone;
  private player!: Player;
  private hud!: Hud;
  private dialogue!: Dialogue;
  private popup!: EvidencePopup;
  private choice: Choice | null = null;
  private ambience: Ch02Ambience | null = null;
  private st: GameState;
  private mode: Mode = 'play';
  private interactables: Zoned[] = [];
  private byHit = new Map<THREE.Object3D, Zoned>();
  private rayTargets: Record<ZoneId, THREE.Object3D[]> = { building: [], street: [], car: [], station: [] };
  private raycaster = new THREE.Raycaster();
  private focused: Zoned | null = null;
  private gameTime = 0;
  private lastT = 0;
  private waiters: { at: number; done: () => void }[] = [];
  private pending: (() => Promise<void>)[] = [];
  private runningEvent = false;
  private playTime: number;
  private pause: PauseMenu | null = null;
  private panel: { close(sound?: boolean): void } | null = null;
  private afterPanel: (() => void) | null = null;
  private note: HTMLElement | null = null;
  private noteLayer: Layer | null = null;
  private overlay: HTMLElement | null = null;
  private endRoot: HTMLElement | null = null;
  private expectUnlock = false;
  private disposed = false;
  /** The guard has asked for the log once (an ESC and a second try go straight to the paper). */
  private guardAsked = false;
  private dockState = -1;
  private unsubSettings: () => void = () => {};
  private readonly onLockChange = () => this.lockChanged();
  private readonly onStageDown = (e: MouseEvent) => {
    if ((this.mode === 'play' || this.mode === 'event') && !this.choice && !this.player.locked && !(e.target as HTMLElement).closest('button, .panel, .pause, .evp, .c2-note, .choice'))
      void this.player.lock().then((ok) => !ok && !this.disposed && this.hud.setLookHint(false));
  };

  constructor(
    private stage: HTMLElement,
    private cctv: CctvView,
    private save: SaveRecord,
    private onQuit: () => void,
  ) {
    this.st = normalizeState(save.state);
    this.st.chapter = 'ch02';
    if (!this.st.ch02) this.st.ch02 = newCh02State();
    this.playTime = save.playTimeSec;
    for (const id of START_ITEMS) if (!this.st.inventory.some((e) => e.id === id)) this.st.inventory.push({ id, at: '04:38', used: 0 });
  }

  private get c2() {
    return this.st.ch02;
  }
  private get f() {
    return this.st.ch02.flags;
  }
  private get step(): Step {
    return this.st.ch02.step as Step;
  }
  private set step(s: Step) {
    this.st.ch02.step = s;
  }

  // ================================================================ lifecycle

  async start(): Promise<void> {
    const quality = this.cctv.getQuality();
    this.world = buildCh02(quality);
    const r = this.cctv.renderer;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.player = new Player(document.getElementById('app')!);
    this.player.onStep = (s, k) => audio.step(s, k);
    this.cctv.attachCamera(this.player.camera);
    this.world.scene.add(this.player.camera);
    const fl = this.world.flashlight;
    fl.position.set(0.16, 0.1, 0.0);
    fl.target.position.set(0.0, 0.0, -2.5);
    this.player.camera.add(fl, fl.target);

    // every zone once, shown, for the GPU warm-up (textures and shaders), then only the one in use
    for (const z of Object.values(this.world.zones)) z.L.root.visible = true;
    await warmUp(this.world.scene, r, this.player.camera);
    hideProgress();

    this.hud = new Hud(this.stage);
    this.hud.onInventory = () => this.mode === 'play' && this.openInventory();
    this.hud.onCaseFile = () => this.mode === 'play' && this.openCase('objectives');
    this.hud.onPhone = () => this.hud.notice(tr({ ko: '이 장면에서는 휴대폰을 쓸 수 없다.', en: "The phone isn't used in this scene." }), 'log');
    this.dialogue = new Dialogue(this.hud);
    this.popup = new EvidencePopup(this.stage);
    this.buildInteractables();
    this.enterStep(this.step === 'done' ? 'done' : this.step, true);

    document.getElementById('app')!.classList.add('is-playing');
    this.unsubSettings = settings.subscribe(() => (this.cctv.renderer.shadowMap.enabled = true));
    document.addEventListener('pointerlockchange', this.onLockChange);
    this.stage.addEventListener('mousedown', this.onStageDown);
    input.push(this);
    this.cctv.setProfile(PLAY_PROFILE);
    this.cctv.setDimNow(0);
    this.cctv.setDim(1);
    this.cctv.start((dt) => this.frame(dt));
    this.ambience = audio.startCh02Ambience();
    this.ambience.setTension(0.25);
    this.ambience.setPlace(PLACE[this.zone.id], 0.1);
  }

  begin(): void {
    if (this.disposed) return;
    if (this.step === 'done') {
      void this.endAct();
      return;
    }
    this.hud.retireLookHint();
    this.setObjective();
    this.queue(() => this.beginStep());
    void this.relock();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cctv.stop();
    this.cctv.setShake(0, 0);
    this.dialogue.cancel();
    this.choice?.cancel();
    this.ambience?.stop(0.8);
    this.pause?.close(false, false);
    this.panel?.close(false);
    this.popup.dispose();
    this.closeNote(false);
    this.overlay?.remove();
    this.hud.dispose();
    this.endRoot?.remove();
    this.player.dispose();
    this.cctv.detachCamera(this.player.camera);
    this.world.dispose();
    this.cctv.renderer.shadowMap.enabled = false;
    document.getElementById('app')!.classList.remove('is-playing');
    this.unsubSettings();
    document.removeEventListener('pointerlockchange', this.onLockChange);
    this.stage.removeEventListener('mousedown', this.onStageDown);
    input.remove(this);
  }

  // ================================================================ steps and zones

  private zoneFor(s: Step): ZoneId {
    return s === 'stairs' ? 'building' : s === 'street' ? 'street' : s === 'car' ? 'car' : 'station';
  }

  /** Shows the step's zone and puts Aaron at its start. */
  private enterStep(s: Step, first = false): void {
    this.step = s;
    const zid = this.zoneFor(s);
    this.zone = this.world.show(zid);
    this.player.colliders = this.zone.L.colliders;
    this.player.surfaces = this.zone.L.surfaces;
    this.player.floorAt = this.zone.floorAt;
    const spot =
      s === 'stairs'
        ? this.f.signed
          ? SPOTS.lobby
          : SPOTS.stairs
        : s === 'street'
          ? this.f.talked
            ? SPOTS.streetCar
            : SPOTS.street
          : s === 'car'
            ? SPOTS.car
            : s === 'station'
              ? this.f.inside
                ? SPOTS.office
                : SPOTS.station
              : SPOTS.submitted;
    this.player.place(spot.x, spot.z, spot.yaw, 0, spot.y);
    this.player.canMove = s !== 'car';
    this.player.canLook = true;
    const st = this.zone.people;
    // the station's people: Ellis in the car park only until she goes for coffee; the briefing room fills when filed
    if (zid === 'station') {
      st.ellisLot.visible = !this.f.inside && s === 'station';
      for (const k of ['helena', 'maya', 'ellisIn']) st[k].visible = s === 'brief' || s === 'done';
      if (s === 'brief' || s === 'done') this.world.openBriefDoor();
    }
    if (!first) {
      this.ambience?.setPlace(PLACE[zid]);
      this.cctv.renderer.compile(this.world.scene, this.player.camera);
    }
    this.focused = null;
    this.hud.setPrompt(null);
    this.setObjective();
  }

  /** What happens as a step begins (also on a loaded game). */
  private async beginStep(): Promise<void> {
    const s = this.step;
    if (s === 'stairs' && !this.f.started) {
      this.f.started = true;
      this.addLog('c2_stairs', false);
      await this.titleCard();
    } else if (s === 'car') await this.ride();
    else if (s === 'station' && !this.f.arrived) await this.arrive();
  }

  private async changeZone(s: Step, sound?: () => void): Promise<void> {
    this.mode = 'event';
    this.hud.setCrosshair(false);
    this.player.releaseKeys();
    this.cctv.setDim(0);
    sound?.();
    await this.wait(900);
    this.enterStep(s);
    await this.wait(250);
    this.cctv.setDim(1);
    this.mode = 'play';
    this.hud.setCrosshair(true);
    this.queue(() => this.beginStep());
  }

  /** The act's opening card over the stairwell. */
  private async titleCard(): Promise<void> {
    const el = h('div', { class: 'c2-title' }, [h('div', { class: 'c2-title-ch', i18n: 'chapter.ch02' }), h('div', { class: 'c2-title-act', text: tr({ ko: 'ACT 01 — 현장 이후', en: 'ACT 01 — AFTER THE SCENE' }) }), h('div', { class: 'c2-title-time', text: `${CLOCK.stairs} · WEST TENEMENTS` })]);
    applyI18n(el);
    this.stage.append(el);
    requestAnimationFrame(() => el.classList.add('is-on'));
    await this.wait(3600);
    el.classList.remove('is-on');
    await this.wait(1200);
    el.remove();
  }

  // ================================================================ frame

  private frame(dt: number): void {
    if (this.mode === 'pause') {
      // paused, the player takes no input at all: no look turning the still picture, no key left held
      this.player.suspend();
      this.cctv.renderStill(this.world.scene, this.player.camera, this.gameTime);
      return;
    }
    this.gameTime += dt;
    const tt = this.gameTime;
    this.lastT = tt;
    if (this.waiters.length) {
      const due = this.waiters.filter((w) => w.at <= tt);
      this.waiters = this.waiters.filter((w) => w.at > tt);
      due.forEach((w) => w.done());
    }
    if (this.mode !== 'end') this.playTime += dt;
    this.player.enabled = (this.mode === 'play' || this.mode === 'event') && !this.choice && !this.note;
    const dock = this.mode !== 'end' ? 1 : 0;
    if (dock !== this.dockState) {
      this.dockState = dock;
      this.hud.setDock(dock > 0, false);
    }
    this.player.update(dt);
    this.updateGear(dt);
    this.zone.update(dt, tt, this.player.camera.position);
    this.updateFocus();
    this.checkTriggers();
    this.runQueue();
    const sway = this.zone.id === 'car' && this.world.ride.speed > 0 ? 0.0012 : 0.0006;
    this.cctv.setShake(Math.sin(tt * 0.7) * sway, Math.cos(tt * 0.53) * sway);
    this.cctv.render(this.world.scene, this.player.camera, tt, dt);
  }

  private updateGear(dt: number): void {
    const f = this.st.gear.flashlight;
    const on = this.hasItem('flashlight') && f.on;
    if (on && this.mode !== 'end') {
      const before = f.battery;
      f.battery = Math.max(0, f.battery - dt * GEAR.drainPerSec);
      if (before >= GEAR.low && f.battery < GEAR.low) this.hud.notice(t('gear.low'), 'log');
      if (f.battery <= 0) {
        f.on = false;
        audio.flashDie();
      }
    }
    const fl = this.world.flashlight;
    fl.intensity = this.hasItem('flashlight') && f.on ? 22 * beamLevel(f.battery) : 0;
    fl.color.setHex(f.battery < GEAR.low ? 0xeedcbc : 0xf1ead8);
    const k = settings.get().controls.keys;
    this.hud.setGear({ show: this.hasItem('flashlight') && this.mode !== 'end', on: f.on, pct: batteryPct(f.battery), stage: batteryStage(f.battery), swapping: false, key: k.flashlight.replace(/^Key/, ''), bank: batteryPct(this.st.gear.bank.charge), charging: false });
  }

  private toggleFlashlight(): void {
    if (!this.hasItem('flashlight')) return;
    const f = this.st.gear.flashlight;
    if (f.on) {
      f.on = false;
      audio.flashOff();
    } else if (f.battery <= 0) audio.flashDead();
    else {
      f.on = true;
      audio.flashOn();
    }
  }

  /** Walking into places sets off the story. */
  private checkTriggers(): void {
    if (this.mode !== 'play' || this.runningEvent || this.dialogue.busy) return;
    const p = this.player.pos;
    const s = this.step;
    if (s === 'stairs' && !this.f.lobby && this.player.floorY < 0.4 && p.x < 0.2) {
      this.f.lobby = true;
      this.setObjective();
    }
    if (s === 'street' && !this.f.talked && Math.hypot(p.x - 6.6, p.y - 3.3) < 2.6) this.queue(() => this.talkEllis());
    if (s === 'station' && !this.f.inside && p.y < -0.4) {
      this.f.inside = true;
      this.setObjective();
    }
    if (s === 'brief' && p.y < -22.2) this.queue(() => this.briefing());
  }

  // ================================================================ interaction

  private buildInteractables(): void {
    const Z = this.world.zones;
    const add = (zone: ZoneId, id: string, name: Tx, kind: InteractKind, onUse: () => void, enabled?: () => boolean) => {
      const hit = Z[zone].anchors[id];
      if (!hit) {
        console.error(`[ch02] no anchor "${id}" in ${zone}`);
        return;
      }
      const it: Zoned = { zone, id, name, kind, hit, onUse, enabled };
      this.interactables.push(it);
      this.byHit.set(hit, it);
    };
    const noteOf = (zone: ZoneId, id: string, key: string, kind: InteractKind = 'check') => add(zone, id, NOTES[key].name, kind, () => this.showNote(key));
    // building
    noteOf('building', 'door3f', 'door3f');
    noteOf('building', 'door2f', 'door2f');
    noteOf('building', 'basement', 'basement');
    noteOf('building', 'boothDoor', 'boothDoor');
    add('building', 'scene_log', CH02_EVIDENCE[0].name, 'examine', () => void this.signOut());
    add('building', 'mailbox', CH02_EVIDENCE[1].name, 'investigate', () => void this.mailbox());
    add('building', 'front', { ko: '현관문', en: 'Front door' }, 'check', () => void this.frontDoor());
    // street
    noteOf('street', 'patrol', 'patrol', 'investigate');
    add('street', 'carDoor', { ko: '조수석 문', en: 'Passenger door' }, 'use', () => void this.getInCar());
    add('street', 'ellis', N2.ellis, 'check', () => !this.f.talked && this.queue(() => this.talkEllis()), () => !this.f.talked);
    // station
    add('station', 'sarge', N2.sergeant, 'check', () => void this.sergeant());
    add('station', 'mydesk', { ko: '내 책상 — 사건 기록', en: 'My desk — case record' }, 'use', () => this.openRecord(), () => this.c2.record.status !== 'submitted');
    noteOf('station', 'ellisdesk', 'ellisDesk');
    noteOf('station', 'board', 'board', 'investigate');
    noteOf('station', 'coffee', 'coffee', 'investigate');
    add('station', 'briefdoor', NOTES.briefLocked.name, 'check', () => this.showNote('briefLocked'), () => this.c2.record.status !== 'submitted');

    for (const zid of Object.keys(Z) as ZoneId[]) {
      Z[zid].L.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const mat = m.material as THREE.Material;
        if (this.byHit.has(m) || (!mat.transparent && !m.userData.noRay)) this.rayTargets[zid].push(m);
      });
    }
  }

  private updateFocus(): void {
    let found: Zoned | null = null;
    if (this.mode === 'play' && !this.dialogue.talking && !this.choice && !this.note) {
      this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.player.camera);
      this.raycaster.far = RAY_FAR;
      const hits = this.raycaster.intersectObjects(this.rayTargets[this.zone.id], false);
      for (const hit of hits) {
        const it = this.byHit.get(hit.object);
        // an interactable's ray box is an invisible proxy by design: only what holds it has to be shown.
        // Anything else counts only when it and all that holds it are shown (a hidden person is not in the way)
        if (!shownChain(it ? hit.object.parent : hit.object)) continue;
        if (it && it.enabled && !it.enabled()) continue;
        if (it) found = it;
        break;
      }
    }
    if (found !== this.focused) {
      this.focused = found;
      this.hud.setPrompt(found ? found.kind : null, found ? tr(found.name) : '');
    }
  }

  /**
   * What he notices on a thing: a subtitle at the bottom, as in chapter 1's observations (no voice, no
   * panel). 2026-12-16, user request: the paper card in the middle of the screen is gone.
   */
  private showNote(key: string): void {
    const n = NOTES[key];
    this.markExamined(key);
    void this.say([{ who: 'self', text: n.body }]);
  }

  private closeNote(sound = true): void {
    if (!this.note) return;
    if (sound) audio.back();
    const el = this.note;
    this.note = null;
    if (this.noteLayer) input.remove(this.noteLayer);
    this.noteLayer = null;
    el.classList.remove('is-on');
    setTimeout(() => el.remove(), 220);
  }

  // ================================================================ story: the building

  /**
   * Out past the guard booth (2026-12-16, user request): the guard asks from behind the glass, Aaron gives the time,
   * the log comes up and he signs his way out by drawing (a new signature, kept apart from the one going in). ESC
   * puts it back unsigned. Signed: the paper goes back in, the guard's last line, then the log as evidence (E-16).
   */
  private async signOut(): Promise<void> {
    if (this.mode !== 'play' || this.dialogue.busy) return;
    if (this.f.signed) {
      await this.openLog(true);
      return;
    }
    const Z = this.world.zones.building;
    await this.run(async () => {
      // the camera stays where it was when E was pressed (2026-12-16, user request)
      if (!this.guardAsked) await this.say(LINES2.officer.slice(0, 2));
    });
    if (this.disposed) return;
    this.guardAsked = true;
    const sig = await this.openLog(false);
    if (!sig || this.disposed) return;
    this.st.signature = { ...this.st.signature, ch02: sig };
    await this.run(async () => {
      audio.paper();
      void this.slidePaper(Z.anchors.logPaper, 0.3);
      await this.say(LINES2.officer.slice(2));
    });
    if (this.disposed) return;
    const got = await this.showEvidence('scene_log');
    if (!got) return;
    this.f.signed = true;
    this.addLog('c2_signed');
    this.setObjective();
  }

  /** The scene log on screen: his way out to sign (resolves with the signature), or, signed, to look at (null). */
  private async openLog(readOnly: boolean): Promise<string | null> {
    const prev = this.mode;
    this.mode = 'panel';
    this.hud.setCrosshair(false);
    this.hud.setPrompt(null);
    this.player.releaseKeys();
    this.release();
    audio.inspectOpen();
    const { SignLog } = await import('../../game/signLog');
    const s = this.st.signature;
    const rows = [...LOG_ROWS, { ...CH02_LOG.inRow, sign: s?.ch01 ? { img: s.ch01 } : { hand: 'A. Miller' } }];
    const mine = { ...CH02_LOG.mine, sign: readOnly && s?.ch02 ? { img: s.ch02 } : undefined };
    const sig = await new SignLog(this.stage, { rows, mine, readOnly }).run();
    if (this.disposed) return null;
    this.mode = prev === 'event' ? 'event' : 'play';
    this.hud.setCrosshair(true);
    void this.relock();
    return sig;
  }

  /** The log paper going back in through the slot (along +z, into the booth), over a moment. */
  private async slidePaper(paper: THREE.Object3D, dz: number): Promise<void> {
    const z0 = paper.position.z;
    for (let i = 1; i <= 24 && !this.disposed; i++) {
      paper.position.z = z0 + dz * (i / 24);
      await this.wait(16);
    }
    paper.visible = false;
  }

  private async mailbox(): Promise<void> {
    const got = await this.showEvidence('mailbox');
    if (got) this.addLog('c2_mail');
  }

  private async frontDoor(): Promise<void> {
    if (!this.f.signed) {
      this.showNote('frontLocked');
      return;
    }
    await this.changeZone('street', () => audio.door(true));
  }

  /** The record card for a new piece of evidence; logging it is the card's action. Resolves true once it is in. */
  private async showEvidence(id: string): Promise<boolean> {
    const ev = EVIDENCE_BY_ID.get(id)!;
    if (this.st.evidence.includes(id)) {
      this.hud.notice(t('evidence.already'), 'log');
      return true;
    }
    this.mode = 'panel';
    this.release();
    this.hud.setCrosshair(false);
    audio.inspectOpen();
    const photo = this.grabFrame(768, 432);
    const r = await this.popup.show(ev, photo);
    this.mode = 'play';
    this.hud.setCrosshair(true);
    void this.relock();
    if (r !== 'confirm') return false;
    this.collect(id, photo);
    return true;
  }

  private collect(id: string, photo?: string): void {
    if (this.st.evidence.includes(id)) return;
    this.st.evidence.push(id);
    this.st.evidenceAt[id] = CLOCK[id === 'scene_log' ? 'signed' : id === 'case_record' ? 'record' : 'signed'];
    if (photo) this.st.photos[id] = photo;
    audio.pickup();
    this.hud.notice(t('game.evidenceAdded'), 'evidence');
  }

  // ================================================================ story: the street

  private async talkEllis(): Promise<void> {
    if (this.f.talked) return;
    this.mode = 'event';
    this.player.canMove = false;
    this.player.releaseKeys();
    this.turnToward(this.world.zones.street.anchors.ellisHead.position);
    await this.say(LINES2.ellisA);
    const pick = (await this.ask(CHOICE1)) as keyof typeof LINES2.street;
    if (!pick) return;
    this.st.choices['ch02.a01.street'] = pick;
    await this.say(LINES2.street[pick]);
    this.f.talked = true;
    this.addLog('c2_ellis');
    this.player.canMove = true;
    this.mode = 'play';
    this.setObjective();
  }

  private async getInCar(): Promise<void> {
    if (!this.f.talked) {
      this.showNote('carLocked');
      return;
    }
    await this.changeZone('car', () => audio.carDoor());
  }

  // ================================================================ story: the car

  private async ride(): Promise<void> {
    this.mode = 'event';
    const R = this.world.ride;
    const A = this.ambience;
    this.f.rideDone = false;
    A?.setDrive(0);
    await this.wait(1200);
    audio.carDoor();
    await this.wait(1400);
    // pulling away
    for (let i = 1; i <= 40 && !this.disposed; i++) {
      R.speed = i / 40;
      A?.setDrive(i / 40);
      await this.wait(60);
    }
    this.hearRadio('c2_car');
    await this.say(LINES2.carRadio);
    await this.wait(2500);
    R.landmark('ruby');
    await this.wait(5000);
    this.turnToward(this.world.zones.car.anchors.ellisHead.position, 0.2);
    await this.say(LINES2.carA);
    const pick = (await this.ask(CHOICE2)) as keyof typeof LINES2.car;
    if (!pick) return;
    this.st.choices['ch02.a01.car'] = pick;
    await this.say(LINES2.car[pick]);
    await this.wait(3000);
    R.landmark('quik');
    if (this.st.evidence.includes('phone')) {
      await this.wait(3500);
      await this.say(LINES2.carCall);
    }
    await this.wait(4500);
    await this.say(LINES2.carB);
    await this.wait(5000);
    for (let i = 39; i >= 0 && !this.disposed; i--) {
      R.speed = i / 40;
      A?.setDrive(i / 40);
      await this.wait(60);
    }
    if (this.disposed) return;
    this.f.rideDone = true;
    this.mode = 'play';
    await this.changeZone('station', () => audio.carDoor());
  }

  // ================================================================ story: the station

  private async arrive(): Promise<void> {
    this.f.arrived = true;
    this.addLog('c2_station');
    await this.run(async () => {
      this.turnToward(new THREE.Vector3(1.6, 1.6, 14.6));
      await this.say(LINES2.arrive);
    });
    // she heads off for coffee: gone at the next blink of the CCTV picture
    this.cctv.glitch(0.3, 160);
    this.world.zones.station.people.ellisLot.visible = false;
    this.setObjective();
  }

  private async sergeant(): Promise<void> {
    if (this.dialogue.busy) return;
    await this.run(async () => {
      this.turnToward(this.world.zones.station.anchors.sargeHead.position);
      await this.say(LINES2.sergeant);
    });
    this.markExamined('sergeant');
  }

  private openRecord(): void {
    const evidence = this.st.evidence
      .map((id) => EVIDENCE_BY_ID.get(id))
      .filter((e): e is EvidenceDef => !!e && e.id !== 'case_record')
      .map((e) => ({ id: e.id, no: e.no, name: e.name }));
    const followUps = FOLLOW_UPS.filter((q) => (q.needs.evidence ? this.st.evidence.includes(q.needs.evidence) : q.needs.log ? this.st.log.includes(q.needs.log) : true));
    audio.paper();
    this.openPanel(
      new RecordForm(this.stage, {
        evidence,
        followUps,
        record: this.c2.record,
        changed: () => {},
        submit: () => (this.afterPanel = () => void this.submitted()),
      }),
    );
  }

  private async submitted(): Promise<void> {
    const r = this.c2.record;
    r.status = 'submitted';
    r.submittedAt = CLOCK.record;
    audio.paper();
    this.collect('case_record');
    this.addLog('c2_record');
    this.step = 'brief';
    this.world.openBriefDoor();
    audio.door();
    const S = this.world.zones.station.people;
    for (const k of ['helena', 'maya', 'ellisIn']) S[k].visible = true;
    this.setObjective();
    void this.relock();
  }

  /** Evidence filed only in boxes outside where it fits (data.ts FITS): never shown as wrong, only mentioned once. */
  private misfiled(): string[] {
    const out: string[] = [];
    for (const [field, ids] of Object.entries(this.c2.record.fields)) for (const id of ids) if (FITS[id] && !FITS[id].includes(field)) out.push(id);
    return out;
  }

  private async briefing(): Promise<void> {
    if (this.step !== 'brief') return;
    this.mode = 'event';
    this.hud.setCrosshair(false);
    this.player.releaseKeys();
    this.player.canMove = false;
    this.cctv.setDim(0);
    await this.wait(700);
    // a seat at the table, facing the screen
    this.player.place(1.75, -24.6, Math.PI / 2 + 0.35, -0.05, -0.47);
    this.zone.people.ellisIn.visible = true;
    this.cctv.setDim(1);
    this.ambience?.setTension(0.35);
    await this.wait(900);
    this.turnToward(this.world.zones.station.anchors.helenaHead.position);
    const r = this.c2.record;
    await this.say(LINES2.briefOpen);
    const kind = (r.kind || 'unknown') as keyof typeof LINES2.briefKind;
    await this.say(LINES2.briefKind[kind] ?? LINES2.briefKind.unknown);
    await this.say(LINES2.briefSplit);
    this.showSplit();
    await this.wait(5200);
    this.hideSplit();
    await this.say(this.st.evidence.includes('phone') ? LINES2.mayaPhone : LINES2.mayaNoPhone);
    if (this.st.choices['ch02.a01.car'] === 'me' || r.checks.includes('q_voice')) await this.say(LINES2.tapeFirst);
    if (this.st.choices['ch02.a01.street'] === 'scar') await this.say(LINES2.scarAgain);
    const mis = this.misfiled();
    if (mis.length) {
      this.f.misfiled = true;
      await this.say(mis.length === 1 && mis[0] === 'chain' ? LINES2.misfiledChain : LINES2.misfiled);
    }
    await this.say(LINES2.briefClose);
    this.addLog('c2_brief');
    this.step = 'done';
    await this.wait(1200);
    await this.endAct();
  }

  /** What the record says, split as Helena puts it: what is placed (confirmed) and what was ticked (to check). */
  private showSplit(): void {
    const r = this.c2.record;
    const known = RECORD_FIELDS.flatMap((f) => (r.fields[f.id] ?? []).map((id) => EVIDENCE_BY_ID.get(id)).filter(Boolean)) as EvidenceDef[];
    const open = FOLLOW_UPS.filter((q) => r.checks.includes(q.id));
    this.overlay = h('div', { class: 'c2-split' }, [
      h('div', { class: 'c2-split-col' }, [h('div', { class: 'c2-split-head', i18n: 'brief.known' }), ...known.map((e) => h('div', { class: 'c2-split-row', text: `${e.no}  ${tr(e.name)}` }))]),
      h('div', { class: 'c2-split-col' }, [
        h('div', { class: 'c2-split-head', i18n: 'brief.unknown' }),
        ...(open.length ? open.map((q) => h('div', { class: 'c2-split-row', text: tr(q.text) })) : [h('div', { class: 'c2-split-row is-empty', text: '—' })]),
      ]),
    ]);
    applyI18n(this.overlay);
    this.stage.append(this.overlay);
    requestAnimationFrame(() => this.overlay?.classList.add('is-on'));
  }

  private hideSplit(): void {
    const el = this.overlay;
    this.overlay = null;
    if (!el) return;
    el.classList.remove('is-on');
    setTimeout(() => el.remove(), 400);
  }

  private async endAct(): Promise<void> {
    this.step = 'done';
    this.mode = 'end';
    this.hud.setCrosshair(false);
    this.release();
    this.dialogue.cancel();
    this.cctv.setDim(0);
    this.ambience?.stop(2.5);
    this.ambience = null;
    await this.wait(1400);
    const r = this.c2.record;
    const kind = CASE_KINDS.find((k) => k.id === r.kind);
    const placed = Object.values(r.fields).reduce((n, ids) => n + ids.length, 0);
    this.endRoot = h('div', { class: 'ch-end' }, [
      h('div', { class: 'ch-end-label', i18n: 'end.act01.label' }),
      h('div', { class: 'ch-end-title', i18n: 'end.act01.title' }),
      h('div', { class: 'ch-end-rule' }),
      h('div', { class: 'ch-end-stats' }, [
        h('div', {}, [h('span', { i18n: 'end.act01.record' }), h('b', { text: kind ? tr(kind.name) : '—' })]),
        h('div', {}, [h('span', { i18n: 'end.evidence' }), h('b', { text: String(placed) })]),
        h('div', {}, [h('span', { i18n: 'end.time' }), h('b', { text: formatPlayTime(this.playTime) })]),
      ]),
      h('div', { class: 'ch-end-next', i18n: 'end.act01.next' }),
      h('button', { class: 'ch-end-btn', type: 'button', i18n: 'end.toTitle' }),
    ]);
    applyI18n(this.endRoot);
    this.endRoot.querySelector('button')!.addEventListener('click', () => this.finish());
    this.stage.append(this.endRoot);
    requestAnimationFrame(() => this.endRoot?.classList.add('is-on'));
    audio.boom();
  }

  private finish(): void {
    if (this.disposed) return;
    audio.select();
    this.onQuit();
  }

  // ================================================================ helpers for events

  /** Runs a short scene: the player stops walking and looking until it is over. */
  private async run(fn: () => Promise<void>): Promise<void> {
    const prev = this.mode;
    // the view is held too while someone speaks, not only the feet (2026-12-16, user request)
    const prevLook = this.player.canLook;
    this.mode = 'event';
    this.player.canMove = false;
    this.player.canLook = false;
    this.player.releaseKeys();
    try {
      await fn();
    } finally {
      if (!this.disposed) this.player.canLook = prevLook;
      if (!this.disposed && this.mode === 'event') {
        this.mode = prev === 'event' ? 'play' : prev;
        this.player.canMove = this.step !== 'car';
      }
    }
  }

  private say(lines: Line[]): Promise<boolean> {
    return this.dialogue.play(lines);
  }

  private async ask(options: { id: string; text: Tx }[]): Promise<string> {
    this.release();
    this.hud.setCrosshair(false);
    this.choice = new Choice(this.stage, options);
    const id = await this.choice.run();
    this.choice = null;
    if (!this.disposed) {
      this.hud.setCrosshair(true);
      void this.relock();
    }
    return id;
  }

  /** Eases the view toward a point. */
  private turnToward(p: THREE.Vector3, yawOnly = 0): void {
    const P = this.player;
    const eye = P.camera.position;
    const yaw1 = Math.atan2(-(p.x - eye.x), -(p.z - eye.z));
    const pitch1 = yawOnly ? 0 : Math.atan2(p.y - eye.y, Math.hypot(p.x - eye.x, p.z - eye.z));
    const yaw0 = P.yaw;
    const pitch0 = P.pitch;
    let dy = (yaw1 - yaw0) % (Math.PI * 2);
    if (dy > Math.PI) dy -= Math.PI * 2;
    if (dy < -Math.PI) dy += Math.PI * 2;
    void (async () => {
      const steps = 40;
      for (let i = 1; i <= steps && !this.disposed; i++) {
        const k = i / steps;
        const e = k * k * (3 - 2 * k);
        P.yaw = yaw0 + dy * e;
        P.pitch = pitch0 + (pitch1 - pitch0) * e;
        await this.wait(16);
      }
    })();
  }

  private hearRadio(id: string): void {
    if (!this.st.radio.some((r) => r.id === id)) this.st.radio.push({ id, at: CLOCK.car });
  }

  private wait(ms: number): Promise<void> {
    return new Promise((done) => this.waiters.push({ at: this.gameTime + ms / 1000, done }));
  }

  private queue(fn: () => Promise<void>): void {
    this.pending.push(fn);
  }

  private runQueue(): void {
    if (this.runningEvent || !this.pending.length || this.mode !== 'play' || this.dialogue.busy || this.choice) return;
    const fn = this.pending.shift()!;
    this.runningEvent = true;
    void fn().finally(() => {
      this.runningEvent = false;
      if (this.mode === 'event' && !this.disposed && !this.choice) {
        this.mode = 'play';
        this.hud.setCrosshair(true);
      }
    });
  }

  private addLog(id: string, notify = true): void {
    if (this.st.log.includes(id)) return;
    this.st.log.push(id);
    if (notify) this.hud.notice(t('game.logAdded'), 'log');
  }

  private markExamined(id: string): void {
    if (!this.st.examined.includes(id)) this.st.examined.push(id);
  }

  private hasItem(id: string): boolean {
    return this.st.inventory.some((e) => e.id === id);
  }

  private grabFrame(W: number, H: number): string | undefined {
    try {
      this.cctv.render(this.world.scene, this.player.camera, this.lastT, 0);
      const src = this.cctv.renderer.domElement;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      let sw = src.width;
      let sh = sw * (H / W);
      if (sh > src.height) {
        sh = src.height;
        sw = sh * (W / H);
      }
      c.getContext('2d')!.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, W, H);
      return c.toDataURL('image/jpeg', 0.72);
    } catch {
      return undefined;
    }
  }

  // ================================================================ objectives

  private currentObjective(): Tx | null {
    const f = this.f;
    switch (this.step) {
      case 'stairs':
        return !f.lobby && !f.signed ? OBJ.stairs : !f.signed ? OBJ.sign : OBJ.out;
      case 'street':
        return f.talked ? OBJ.car : OBJ.ellis;
      case 'car':
        return OBJ.ride;
      case 'station':
        return f.inside ? OBJ.desk : OBJ.enter;
      case 'brief':
        return OBJ.brief;
      default:
        return null;
    }
  }

  private completedObjectives(): Tx[] {
    const f = this.f;
    const order: [boolean, Tx][] = [
      [!!f.lobby || !!f.signed, OBJ.stairs],
      [!!f.signed, OBJ.sign],
      [this.step !== 'stairs', OBJ.out],
      [!!f.talked, OBJ.ellis],
      [['car', 'station', 'brief', 'done'].includes(this.step), OBJ.car],
      [['station', 'brief', 'done'].includes(this.step), OBJ.ride],
      [!!f.inside, OBJ.enter],
      [this.c2.record.status === 'submitted', OBJ.desk],
      [this.step === 'done', OBJ.brief],
    ];
    return order.filter(([d]) => d).map(([, o]) => o);
  }

  private setObjective(): void {
    const o = this.currentObjective();
    if (o) this.hud.setObjective(tr(o));
  }

  // ================================================================ input and menus

  onKey(e: KeyboardEvent): boolean {
    const k = settings.get().controls.keys;
    if (this.mode === 'end') {
      if (['Enter', 'NumpadEnter', 'Space', 'Escape'].includes(e.code)) this.finish();
      return true;
    }
    if (e.code === 'Escape') {
      if (this.mode === 'play' || this.mode === 'event') this.openPause();
      return true;
    }
    if (this.mode !== 'play' && this.mode !== 'event') return true;
    if (e.repeat) return e.code === k.interact;
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      this.dialogue.skip();
      return true;
    }
    if (e.code === k.flashlight) {
      this.toggleFlashlight();
      return true;
    }
    if (this.mode === 'event') return e.code === k.interact || e.code === k.caseBoard || e.code === k.notebook;
    if (e.code === k.interact) {
      this.focused?.onUse();
      return true;
    }
    if (e.code === k.caseBoard) {
      this.openCase('objectives');
      return true;
    }
    if (e.code === k.notebook) {
      this.openCase('log');
      return true;
    }
    if (e.code === k.inventory) {
      this.openInventory();
      return true;
    }
    if (e.code === 'KeyO') {
      this.hud.peekObjective();
      return true;
    }
    return false;
  }

  private lockChanged(): void {
    if (this.disposed) return;
    const locked = this.player.locked;
    if (!locked && !this.expectUnlock && this.player.lockDroppedAtOnce()) {
      this.player.lockUnreliable = true;
      this.expectUnlock = false;
      this.hud.setLookHint(this.mode === 'play');
      return;
    }
    this.hud.setLookHint(!locked && this.mode === 'play' && !this.choice);
    if (!locked && !this.expectUnlock && (this.mode === 'play' || this.mode === 'event') && !this.choice) this.openPause();
    this.expectUnlock = false;
  }

  private release(): void {
    if (this.player.locked) {
      this.expectUnlock = true;
      this.player.unlock();
    }
  }

  private async relock(): Promise<void> {
    this.player.regain();
    if (!this.disposed) this.hud.setLookHint(true, true);
  }

  private caseSource(): CaseSource {
    const r = this.c2.record;
    const scripts = LINES as Record<string, Line[]>;
    return {
      evidence: () =>
        this.st.evidence
          .map((id) => EVIDENCE_BY_ID.get(id))
          .filter((e): e is EvidenceDef => !!e)
          .map((e) => (e.id === 'case_record' ? { ...e, detail: this.recordText() } : e)),
      allEvidence: () => ALL_EVIDENCE,
      evidenceTotal: ALL_EVIDENCE.length,
      photo: (id) => this.st.photos[id],
      evidenceAt: (id) => this.st.evidenceAt[id] ?? ALL_LOG[id]?.time,
      related: () => [],
      log: () => this.st.log.map((id) => ALL_LOG[id]).filter(Boolean),
      radio: () => {
        const entry = (at: string, lines: Line[]): RadioEntry => ({ at, lines: lines.filter((l) => l.who !== 'self').map((l) => ({ name: l.name, text: l.text })) });
        const radio = this.st.radio.filter((x) => RADIO[x.id] || RADIO2[x.id]).map((x) => entry(x.at, RADIO[x.id] ?? RADIO2[x.id]));
        const calls = this.st.calls.filter((c) => c.script && scripts[c.script]).map((c) => entry(c.at, scripts[c.script!]));
        return [...radio, ...calls].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
      },
      objective: () => this.currentObjective(),
      completed: () => (r ? this.completedObjectives() : []),
    };
  }

  /** The filed record, as the case file shows it (E-18). */
  private recordText(): Tx {
    const r = this.c2.record;
    const kind = CASE_KINDS.find((k) => k.id === r.kind);
    const line = (lang: 'ko' | 'en') => {
      const rows = [`${lang === 'ko' ? '분류' : 'Type'}: ${kind ? kind.name[lang] : '—'}`];
      for (const f of RECORD_FIELDS) rows.push(`${f.name[lang]}: ${(r.fields[f.id] ?? []).map((id) => EVIDENCE_BY_ID.get(id)?.no ?? id).join(', ') || '—'}`);
      const qs = FOLLOW_UPS.filter((q) => r.checks.includes(q.id)).map((q) => q.text[lang]);
      rows.push(`${lang === 'ko' ? '추가 확인' : 'Follow-up'}: ${qs.join(' · ') || '—'}`);
      return `${lang === 'ko' ? `${r.submittedAt} 제출. 고칠 수 없다.` : `Filed ${r.submittedAt}. Cannot be changed.`}\n${rows.join('\n')}`;
    };
    return { ko: line('ko'), en: line('en') };
  }

  private openCase(tab: CaseTab): void {
    this.openPanel(new CaseFile(this.stage, this.caseSource(), tab));
  }

  private openInventory(): void {
    this.openPanel(new Inventory(this.stage, { items: () => this.inventoryItems(), useItem: (id) => this.useItem(id) }));
  }

  private inventoryItems(): InventoryItem[] {
    return this.st.inventory
      .filter((e) => e.id !== 'my_phone')
      .map((e) => {
        const d = ITEMS_BY_ID.get(e.id);
        if (!d) return null;
        const it: InventoryItem = { id: d.id, name: d.name, summary: d.summary, detail: d.detail, place: d.place, at: e.at, used: e.used, usable: d.use === 'flashlight' || d.use === 'notebook' };
        if (d.use === 'flashlight') {
          const g = this.st.gear.flashlight;
          const pct = batteryPct(g.battery);
          it.state = g.on ? { ko: `켜짐 · ${pct}%`, en: `On · ${pct}%` } : { ko: `꺼짐 · ${pct}%`, en: `Off · ${pct}%` };
          it.useLabel = g.on ? { ko: '끄기', en: 'Turn off' } : { ko: '켜기', en: 'Turn on' };
          it.meter = pct;
        } else if (d.use === 'notebook') it.useLabel = { ko: '수사 기록 펼치기', en: 'Open the case log' };
        return it;
      })
      .filter((x): x is InventoryItem => x !== null)
      .sort((a, b) => ITEMS.findIndex((i) => i.id === a.id) - ITEMS.findIndex((i) => i.id === b.id));
  }

  private useItem(id: string): boolean {
    const d = ITEMS_BY_ID.get(id);
    const e = this.st.inventory.find((x) => x.id === id);
    if (!d || !e) return false;
    e.used++;
    if (d.use === 'flashlight') {
      this.toggleFlashlight();
      return false;
    }
    if (d.use === 'notebook') {
      this.afterPanel = () => this.openCase('log');
      return true;
    }
    return false;
  }

  private openPanel(p: Panel): void {
    const prev = this.mode;
    this.mode = 'panel';
    this.hud.setCrosshair(false);
    this.release();
    audio.inspectOpen();
    this.panel = p;
    p.onClose = () => {
      this.panel = null;
      this.mode = prev === 'event' ? 'event' : 'play';
      this.hud.setCrosshair(true);
      const next = this.afterPanel;
      this.afterPanel = null;
      if (next) next();
      else void this.relock();
    };
    p.open();
  }

  private openPause(): void {
    if (this.pause && !this.pause.isClosed) return;
    const prev = this.mode;
    this.mode = 'pause';
    this.hud.setCrosshair(false);
    this.release();
    this.player.releaseKeys();
    this.dialogue.pause();
    this.ambience?.duck(0.25, 0.3);
    audio.select();
    this.pause = new PauseMenu(this.stage, {
      resume: () => {
        this.pause = null;
        this.ambience?.duck(1, 0.4);
        this.dialogue.resume();
        this.mode = prev === 'event' ? 'event' : 'play';
        this.hud.setCrosshair(true);
        void this.relock();
      },
      save: (slot) => this.writeSave(slot),
      openCase: () => new CaseFile(this.stage, this.caseSource(), 'evidence'),
      openSettings: () => new SettingsPanel(this.stage, (s) => this.cctv.renderSizeFor(s)),
      toTitle: () => {
        this.pause = null;
        this.dialogue.cancel();
        this.choice?.cancel();
        this.onQuit();
      },
    });
    this.pause.open();
  }

  // ================================================================ saving

  private buildRecord(slot: SlotId): SaveRecord {
    const now = Date.now();
    // a ride or a briefing in progress loads from its start (the step's own spawn)
    const state: GameState = {
      ...this.st,
      evidence: [...this.st.evidence],
      examined: [...this.st.examined],
      log: [...this.st.log],
      inventory: this.st.inventory.map((e) => ({ ...e })),
      evidenceAt: { ...this.st.evidenceAt },
      calls: this.st.calls.map((c) => ({ ...c })),
      radio: this.st.radio.map((r) => ({ ...r })),
      choices: { ...this.st.choices },
      flags: { ...this.st.flags },
      ch02: JSON.parse(JSON.stringify(this.st.ch02)),
      chapter: 'ch02',
      scene: `a01.${this.step}`,
      player: null,
    };
    const existing = slot === this.save.slot ? this.save : null;
    return { version: 3, slot, createdAt: existing?.createdAt ?? now, updatedAt: now, playTimeSec: this.playTime, state };
  }

  private async writeSave(slot: SlotId): Promise<boolean> {
    const rec = this.buildRecord(slot);
    await putSave(rec);
    this.save = rec;
    return savesArePersistent();
  }
}

/** Speaker names used on interactables. */
const N2 = {
  ellis: { ko: '엘리스', en: 'Ellis' },
  sergeant: { ko: '당직 경사', en: 'Desk sergeant' },
} satisfies Record<string, Tx>;


/** True when the object and everything above it are shown. */
export function shownChain(o: THREE.Object3D | null): boolean {
  for (let n = o; n; n = n.parent) if (!n.visible) return false;
  return true;
}
