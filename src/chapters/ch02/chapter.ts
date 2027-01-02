import * as THREE from 'three';
import { h, input, type Layer } from '../../core/stage';
import { t } from '../../i18n';
import { PLAY_PROFILE, type CctvView } from '../../render/cctv';
import { audio, type AmbiencePlace, type PlaceAmbience, type Weather } from '../../systems/audio';
import { normalizeState, putSave, savesArePersistent, type GameState, type SaveRecord, type SlotId } from '../../systems/save';
import { settings } from '../../systems/settings';
import { CaseFile, type CaseSource, type CaseTab } from '../../game/caseFile';
import { Inventory } from '../../game/inventory';
import { weather } from '../../game/weathering';
import { GEAR, batteryPct, batteryStage, beamLevel, driveStep, lastCell, phoneStep } from '../../game/gear';
import { photographPapers } from './papers';
import { Scares } from './scares';
import { bankItem, cellItem, swapCell, toggleBank } from '../../game/gearItems';
import type { Panel } from '../../ui/panel';
import { Dialogue, type Line } from '../../game/dialogue';
import { Choice } from '../../game/choice';
import { Hud } from '../../game/hud';
import { PhoneView } from '../../game/phone';
import type { AppId, PhoneData } from '../../game/smartphone/types';
import { AARON_LAYOUT, AARON_PHONE } from '../ch01/aaronPhoneData';
import { PauseMenu } from '../../game/pauseMenu';
import { Player } from '../../game/player';
import { PlayerBody } from '../../game/playerBody';
import { over, smooth } from '../../game/over';
import { tr, type Tx } from '../../game/text';
import type { EvidenceDef, InteractKind, Interactable, InventoryItem } from '../../game/types';
import { SettingsPanel } from '../../scenes/title/settingsPanel';
import { hideProgress, showProgress } from '../../game/loadProgress';
import { quickRays } from '../../game/quickRay';
import { warmUp } from '../../game/warmUp';
import { EVIDENCE, ITEMS, ITEMS_BY_ID, LOG, OBSERVATIONS, seenThings } from '../ch01/data';
import { LOOKS } from './looks';
import type { Quality } from '../../systems/settings';
import { DOOR_NOTE } from './act06/data';
import { buildWorld, shownChain, type World, type Zone, type ZoneId } from '../../world/world';
import { buildTenementZone, type TenementZoneOpts } from '../../world/tenement/zone';
import { LEVELS } from '../../world/tenement/plan';
import SERGEANT_02 from '../../assets/voice/sergeant_02.mp3';

/**
 * CHAPTER 02 — THE MONSTER: what every ACT of the chapter shares (2026-12-19, 룡 approved structure).
 *
 * The chapter is the unit of saving and of the title's chapter names; an ACT is a stretch of the chapter's story.
 * This file builds the shared things once — the world (building, street, car, station), the player, the HUD, the
 * subtitles, the flashlight, the case file, the inventory, the pause menu and its save slots — and hands the story to
 * the ACT the save is at (`state.ch02.act`). An ACT (act01/act01.ts, ...) only says where its steps start, what can be
 * used, and what happens.
 *
 * Saving keeps format v3 as it is: `chapter: 'ch02'`, `scene: 'a<act>.<step>'`, the ACT's place in `ch02.act` /
 * `ch02.step` / `ch02.flags`; evidence, the log, the inventory and the flashlight are the game's own, shared with
 * CHAPTER 01. A loaded game restarts at the start of its step (design: 단계와 저장).
 *
 * The older CHAPTER 02 (chapter02.ts and its files) is kept as it was and is not used here.
 */

export type ChMode = 'play' | 'panel' | 'pause' | 'event' | 'done';

/** Where a step starts: a zone and a spot in it (y: the floor height, for the stairwell). */
export interface Spawn {
  zone: ZoneId;
  x: number;
  z: number;
  yaw: number;
  y?: number;
}

/** What the chapter gives an ACT to work with. */
export interface ChapterHost {
  readonly stage: HTMLElement;
  readonly world: World;
  readonly player: Player;
  readonly hud: Hud;
  readonly dialogue: Dialogue;
  readonly st: GameState;
  readonly mode: ChMode;
  readonly zoneId: ZoneId;
  /** The frights an ACT may set off (scares.ts). */
  readonly scares: Scares;
  enter(at: Spawn): void;
  /** A usable thing: the anchor's object in that zone, as the ray target. */
  add(zone: ZoneId, anchor: string, name: Tx, kind: InteractKind, onUse: () => void, enabled?: () => boolean): void;
  /** A thing that only shows its state (looks.ts): once, then it is in the case file. */
  look(zone: ZoneId, anchor: string, id: keyof typeof LOOKS, sound?: () => void): void;
  say(lines: Line[]): Promise<boolean>;
  /** A spoken choice (game/choice.ts): waits for an answer, no timer, not skippable. Resolves with the option id. */
  ask(options: { id: string; text: Tx }[]): Promise<string>;
  /** Feet and view held while fn runs (someone speaking, a beat playing). */
  run(fn: () => Promise<void>): Promise<void>;
  wait(ms: number): Promise<void>;
  /** Something moved from 0 to 1 over `ms` of game time, once a frame. */
  over(ms: number, set: (k: number) => void): Promise<void>;
  queue(fn: () => Promise<void>): void;
  addLog(id: string, notify?: boolean): void;
  setObjective(): void;
  setPlace(place: AmbiencePlace): void;
  /** Everything around him quieter (0..1, 1 as it is), over `sec` seconds. */
  hush(level: number, sec: number): void;
  /** Something on screen over the picture (a paper, a form): the pointer is freed, play waits until it resolves. */
  overlay<T>(fn: () => Promise<T>): Promise<T>;
  /** Opens a panel (the case record) like the case file; resolves when it closes. */
  showPanel(p: Panel): Promise<void>;
  /** The car's engine and road: 0 idling .. 1 cruising. */
  drive(v: number): void;
  /** What is on screen now, kept as this evidence's photo (as in CHAPTER 01). */
  photograph(id: string): string | undefined;
  /** The picture to dark (0) or back (1); `now` without easing. Resolves when it is there. */
  fade(v: 0 | 1, now?: boolean): Promise<void>;
  /** The weather where the ACTs from 02 on are, and its sound (C-03). */
  setWeather(w: Weather): void;
  /** Secures a piece of evidence (once), at a game clock time. */
  addEvidence(id: string, at: string): void;
  /** The ACT's own closing: play stops ('done') or comes back ('play'). */
  setDone(done: boolean): void;
  /** Flashlight cells taken from a place, once in a game (`id` is kept in the save). False when they were already. */
  takeCells(id: string, n: number): boolean;
  /** Sitting in the car: what is within reach can be used though a scene is playing. */
  seated: boolean;
  /** The power bank filled by a drive that is not shown. */
  fillBank(): void;
  /** Aaron's phone rings and comes up with who it is; it rings again until he takes it, then `talk` runs as the call. */
  phoneCall(contact: string, clock: string, talk: () => Promise<void>): Promise<void>;
  /** Hands the chapter to the next ACT in place: same world, the new ACT's things and its first step. */
  nextAct(n: number): Promise<void>;
}

/** Aaron's phone taken out by the player, where an ACT has him use it. */
export interface PhoneUse {
  data: PhoneData;
  clock: string;
  /** What it comes up on (none: its home screen). */
  start?: { app: AppId; page: string; arg?: string };
  /** It has been put away. */
  closed?(): void;
}

/** One ACT of CHAPTER 02. */
export interface Act {
  /** The building as this ACT finds it. */
  readonly building: TenementZoneOpts;
  /** The ACT's own evidence (the case file lists it after CHAPTER 01's). */
  readonly evidence: EvidenceDef[];
  /** After the world is built, before the first frame: things to use, the world set as the ACT has it. */
  setup(host: ChapterHost): void;
  /** Where the current step starts. */
  spawn(): Spawn;
  /** The picture has started to fade in. `fresh`: the step starts now for the first time in this run. */
  begin(): void;
  objective(): Tx | null;
  completed(): Tx[];
  /** False while the ACT is in a talk, a ride, a form or a cut scene (saving is then refused; loading and settings stay). */
  canSave(): boolean;
  /** The checkpoint for a save made now ('a01.stairs'). */
  scene(): string;
  update?(dt: number, t: number): void;
  /** His phone may be taken out in this ACT (its key, its button). Without it the phone stays in his pocket. */
  phone?(): Promise<PhoneUse>;
  /** The filed case record, read only, for the case file's tab (null while none is filed). */
  recordSheet?(): HTMLElement | null;
}

type ActFactory = (st: GameState, quality: Quality) => Promise<Act>;

/** The ACTs built so far, by number. */
const ACTS: Record<number, ActFactory> = {
  1: async (st) => new (await import('./act01/act01')).Act01(st),
  2: async (st) => new (await import('./act02/act02')).Act02(st),
  3: async (st) => new (await import('./act03/act03')).Act03(st),
  4: async (st) => new (await import('./act04/act04')).Act04(st),
  5: async (st) => new (await import('./act05/act05')).Act05(st),
  6: async (st, q) => (await import('./act06/act06')).Act06.make(st, q),
};

const RAY_FAR = 2.4;
const PLACE: Record<ZoneId, AmbiencePlace> = { building: 'building', street: 'street', car: 'car', station: 'station', sawmill: 'street' };

/**
 * The desk sergeant, Frank Doyle (named 2026-12-24 at the user's request): he greets Aaron when spoken to, in every
 * ACT (recorded 2026-12-24, tools/voice_elevenlabs.py).
 */
const SERGEANT: Tx = { ko: '프랭크 도일 경사', en: 'Sgt. Frank Doyle' };
const SERGEANT_HELLO: Line[] = [
  { who: 'npc', name: SERGEANT, text: { ko: '에런 밀러 형사님, 수고하십니다.', en: 'Detective Aaron Miller. Keep up the good work.' }, voice: SERGEANT_02 },
];

interface Placed extends Interactable {
  zone: ZoneId;
}

/** The places in the order the story reaches them; those side by side are walked between freely. */
const STAGES: ZoneId[][] = [['building', 'street'], ['car'], ['station'], ['sawmill']];
/** From ACT 04 on he is back at the tenement, by day: the rest lies behind him. */
const behind = (id: ZoneId, act: number): ZoneId[] => (act >= 4 && STAGES[0].includes(id) ? STAGES.slice(1).flat() : STAGES.slice(0, STAGES.findIndex((s) => s.includes(id))).flat());
/** The places of the world an ACT is loaded into, beside the tenement and its street. */
const placesOf = (act: number): ZoneId[] | undefined => (act >= 4 ? [] : act === 3 ? ['car', 'station', 'sawmill'] : undefined);

export class Chapter02Shell implements Layer, ChapterHost {
  world!: World;
  player!: Player;
  private body: PlayerBody | null = null;
  hud!: Hud;
  dialogue!: Dialogue;
  scares!: Scares;
  st: GameState;
  mode: ChMode = 'play';
  zoneId: ZoneId = 'building';
  private zone!: Zone;
  private act!: Act;
  private ambience: PlaceAmbience | null = null;
  private interactables: Placed[] = [];
  private byHit = new Map<THREE.Object3D, Placed>();
  private rayTargets: Partial<Record<ZoneId, THREE.Object3D[]>> = {};
  private raycaster = new THREE.Raycaster();
  private focused: Placed | null = null;
  private focusDone = false;
  private gameTime = 0;
  private waiters: { at: number; done: () => void }[] = [];
  private pending: (() => Promise<void>)[] = [];
  private runningEvent = false;
  private playTime: number;
  private pause: PauseMenu | null = null;
  private panel: { close(sound?: boolean): void } | null = null;
  private afterPanel: (() => void) | null = null;
  private expectUnlock = false;
  private disposed = false;
  private weather: Weather | null = null;
  private choice: Choice | null = null;
  private dockState = -1;
  private unsubSettings: () => void = () => {};
  private readonly onLockChange = () => this.lockChanged();
  private readonly onStageDown = (e: MouseEvent) => {
    if ((this.mode === 'play' || this.mode === 'event') && !this.player.locked && !(e.target as HTMLElement).closest('button, .panel, .pause, .choice'))
      void this.player.lock();
  };

  constructor(
    readonly stage: HTMLElement,
    private cctv: CctvView,
    private save: SaveRecord,
    private onQuit: () => void,
  ) {
    this.st = normalizeState(save.state);
    this.playTime = save.playTimeSec;
  }

  // ================================================================ lifecycle

  async start(): Promise<void> {
    showProgress('merge');
    // a save from when ACT 02 ended on its own card (step 'done'): the pool car has gone, he arrives at the sawmill
    if (this.st.ch02.act === 2 && this.st.ch02.step === 'done') {
      this.st.ch02.act = 3;
      this.st.ch02.step = '';
    }
    // and one from when ACT 04 did: up the stairs, it is ACT 05
    if (this.st.ch02.act === 4 && this.st.ch02.step === 'done') {
      this.st.ch02.act = 5;
      this.st.ch02.step = '';
    }
    // and when ACT 05 did: he goes into 307, it is ACT 06
    if (this.st.ch02.act === 5 && this.st.ch02.step === 'done') {
      this.st.ch02.act = 6;
      this.st.ch02.step = '';
    }
    const make = ACTS[this.st.ch02.act] ?? ACTS[1];
    if (!ACTS[this.st.ch02.act]) console.error(`[ch02] no ACT ${this.st.ch02.act}; ACT 01 runs instead`);
    const quality = this.cctv.getQuality();
    this.act = await make(this.st, quality);
    this.world = buildWorld(quality, (scene, q) => buildTenementZone(scene, q, this.act.building).zone, placesOf(this.st.ch02.act), !!this.act.building.day);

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

    this.hud = new Hud(this.stage);
    this.hud.onInventory = () => this.mode === 'play' && this.openInventory();
    this.hud.onCaseFile = () => this.mode === 'play' && this.openCase('objectives');
    this.hud.onPhone = () => void this.usePhone();
    this.dialogue = new Dialogue(this.hud);
    this.scares = new Scares(this, (a, ms) => this.cctv.glitch(a, ms));
    this.act.setup(this);
    this.addDoors();
    this.addSergeant();
    this.addSupplies();
    this.collectRayTargets();

    // every zone shown once for the GPU warm-up, then only the one in use
    for (const z of Object.values(this.world.zones)) z.L.root.visible = true;
    this.body = await PlayerBody.create(this.player, this.world.scene, this.world.flashlight);
    if (this.body) this.body.onBeam = () => audio.flashOn();
    this.world.zones.building.flat?.mirrorOf(this.body, this.world.flashlight);
    // the story only goes on from here: what lies behind it is not made ready, nor kept on the graphics card
    const first = this.act.spawn();
    this.cold = behind(first.zone, this.st.ch02.act);
    this.scares.figure.visible = true; // made ready too: the game must not stop at the moment it is first seen
    await warmUp(this.world.scene, r, this.player.camera, this.world, STAGES.flat().filter((id) => !this.cold.includes(id)));
    this.scares.figure.visible = false;
    hideProgress();
    this.enter(first);

    document.getElementById('app')!.classList.add('is-playing');
    this.unsubSettings = settings.subscribe(() => (this.cctv.renderer.shadowMap.enabled = true));
    document.addEventListener('pointerlockchange', this.onLockChange);
    this.stage.addEventListener('mousedown', this.onStageDown);
    input.push(this);
    this.cctv.setProfile(PLAY_PROFILE);
    this.cctv.setDimNow(0);
    this.cctv.setDim(1);
    this.cctv.start((dt) => this.frame(dt));
    audio.tvsOut = (this.act.building.dark ?? []).map((f) => LEVELS[f]);
    this.ambience = audio.startPlaceAmbience();
    if (this.weather) this.ambience.setWeather(this.weather);
    this.ambience.setTension(0.3);
    this.ambience.setPlace(PLACE[this.zoneId], 0.1);
    // dev server only: for measuring and jumping to a spot from the console (stripped from builds)
    if (import.meta.env.DEV) (window as unknown as { __krev: unknown }).__krev = { player: this.player, ch: this };
  }

  begin(): void {
    if (this.disposed) return;
    this.hud.retireLookHint();
    this.setObjective();
    this.lightLeft();
    void photographPapers(this.st); // papers filed in a save from before they were photographed
    this.act.begin();
    void this.relock();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.choice?.cancel();
    this.cctv.stop();
    this.cctv.setShake(0, 0);
    this.dialogue.cancel();
    this.ambience?.stop(0.8);
    this.pause?.close(false, false);
    this.panel?.close(false);
    this.phone?.dispose();
    this.hud.dispose();
    this.body?.dispose();
    this.scares.dispose();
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

  // ================================================================ host

  /** Places off the graphics card: behind him in the story. */
  private cold: ZoneId[] = [];

  enter(at: Spawn): void {
    this.zoneId = at.zone;
    this.zone = this.world.show(at.zone);
    const cold = behind(at.zone, this.st.ch02.act);
    this.world.rest(cold.filter((id) => !this.cold.includes(id)));
    this.cold = cold;
    this.player.colliders = this.zone.L.colliders;
    this.player.surfaces = this.zone.L.surfaces;
    this.player.floorAt = this.zone.floorAt;
    this.player.place(at.x, at.z, at.yaw, 0, at.y ?? 0);
    this.player.canMove = true;
    this.player.canLook = true;
    this.focused = null;
    this.hud?.setPrompt(null);
    this.setObjective();
  }

  add(zone: ZoneId, anchor: string, name: Tx, kind: InteractKind, onUse: () => void, enabled?: () => boolean, done?: () => boolean): void {
    const hit = this.world.zones[zone].anchors[anchor];
    if (!hit) {
      console.error(`[ch02] no anchor "${anchor}" in ${zone}`);
      return;
    }
    const it: Placed = { zone, id: anchor, name, kind, hit, onUse, enabled, done };
    this.interactables.push(it);
    this.byHit.set(hit, it);
  }

  look(zone: ZoneId, anchor: string, id: keyof typeof LOOKS, sound?: () => void): void {
    const c = LOOKS[id];
    this.add(zone, anchor, c.name, 'check', () => {
      sound?.();
      this.st.examined.push(id);
      void this.say([{ who: 'self', text: c.state }]);
    }, undefined, () => this.st.examined.includes(id));
  }

  /** Doors found locked since the game was opened. */
  private locked = new Set<string>();

  /**
   * The station's doors, the same in every ACT: an open one swings open or shut; a locked one only answers as a
   * locked door does in CHAPTER 01 (the sound), with its state. Not saved: a loaded game finds them shut.
   */
  private addDoors(): void {
    // the tenement's units (2026-12-20): every unit door the building put up answers as CHAPTER 01's locked doors
    // do, the same words (no new line); a unit an ACT opens (units.ts) has no anchor left to answer from
    for (const key of Object.keys(this.world.zones.building.anchors)) {
      const m = /^unit:(\d{3})$/.exec(key);
      if (!m || this.act.building.doors?.[m[1]] === 'open' || this.act.building.ajar === m[1]) continue;
      if (this.byHit.has(this.world.zones.building.anchors[key])) continue; // the ACT's own
      this.add('building', key, { ko: `${m[1]}호 문`, en: `Door ${m[1]}` }, 'check', () => {
        audio.locked();
        this.locked.add(key);
        void this.say([{ who: 'self', text: OBSERVATIONS.door305.body }]);
      }, undefined, () => this.locked.has(key));
    }
    for (const d of this.world.stationDoors)
      this.add('station', `door:${d.id}`, d.name, 'use', () => {
        // the staff door is the desk sergeant's: it opens on his buzzer (설계안: 경사가 버저로 엶), no line
        if (d.id === 'staff' && !d.open && !d.locked) audio.doorBuzzer();
        if (this.world.useStationDoor(d)) audio.door();
        else {
          audio.locked();
          this.locked.add(d.id);
          void this.say([{ who: 'self', text: { ko: '잠겨 있다.', en: 'Locked.' } }]);
        }
      }, undefined, () => d.locked === true && this.locked.has(d.id));
    for (const d of this.world.sawmillDoors)
      this.add('sawmill', `door:${d.id}`, d.name, 'use', () => {
        if (this.world.useSawmillDoor(d)) audio.door();
        else audio.locked();
      });
  }

  /** The desk sergeant at the station's front desk: he looks up from his log and says hello (nothing is recorded). */
  private addSergeant(): void {
    const sarge = this.world.zones.station.people.sarge;
    if (!sarge) return; // no station in this world
    this.add('station', 'sarge', SERGEANT, 'check', () => {
      sarge.userData.talk = true;
      void this.run(async () => {
        await this.say(SERGEANT_HELLO);
      }).finally(() => (sarge.userData.talk = false));
    }, () => sarge.visible && !this.dialogue.busy);
  }

  // ---------------------------------------------------------------- flashlight cells, the power bank (2026-12-26)

  seated = false;
  private swapping = false;

  takeCells(id: string, n: number): boolean {
    const g = this.st.gear;
    if (g.picked.includes(id)) return false;
    g.picked.push(id);
    g.spares += n;
    audio.batteryPick();
    this.hud.notice(`${t('gear.picked')}${n > 1 ? ` ×${n}` : ''}`, 'log');
    return true;
  }

  fillBank(): void {
    if (!this.hasItem('my_phone') || this.st.gear.bank.charge >= 100) return;
    this.st.gear.bank.charge = 100;
    this.hud.notice(t('gear.bankFilled'), 'log');
  }

  /** Moves something from 0 to 1 (or back) over `ms` of game time, easing at both ends. */
  private async swing(set: (k: number) => void, from: 0 | 1, ms: number): Promise<void> {
    await this.over(ms, (k) => set(from ? 1 - smooth(k) : smooth(k)));
  }

  /** Where the cells are, the same in every ACT: Ellis's glove box, reached while riding, and the squad's cabinet. */
  private addSupplies(): void {
    const g = this.st.gear;
    const A = this.world.zones;
    if (A.car.anchors.glove) {
      const box = A.car.anchors.glove.userData.box as { open(k: number): void; cells: THREE.Object3D };
      let busy = false;
      this.add('car', 'glove', { ko: '글러브박스', en: 'Glove box' }, 'use', () => {
        busy = true;
        void (async () => {
          audio.panelDoor();
          await this.swing((k) => box.open(k), 0, 450);
          await this.wait(450);
          if (this.takeCells('car_glove', 1)) box.cells.visible = !(box.cells.userData.taken = true);
          await this.wait(500);
          await this.swing((k) => box.open(k), 1, 350);
          audio.panelDoor();
          busy = false;
        })();
      }, () => this.seated && !busy && !g.picked.includes('car_glove'));
    }
    if (A.station.anchors.supplies) {
      const cab = A.station.anchors.supplies.userData.box as { open(k: number): void; cells: THREE.Object3D; isOpen?: boolean };
      cab.cells.userData.taken = g.picked.includes('station_supplies');
      let open = !!cab.isOpen;
      this.add('station', 'supplyCells', { ko: '예비 건전지', en: 'Spare batteries' }, 'pickup', () => {
        if (this.takeCells('station_supplies', 2)) cab.cells.visible = !(cab.cells.userData.taken = true);
      }, () => open && !g.picked.includes('station_supplies'));
      // the doors stay open once opened
      this.add('station', 'supplies', { ko: '비품함', en: 'Supply cabinet' }, 'use', () => {
        open = cab.isOpen = true;
        audio.panelDoor();
        void this.swing((k) => cab.open(k), 0, 700);
      }, () => !open);
    }
  }

  /** Nearly out of light with no cell to be had where he is: the one still in the bag (gear.ts, lastCell). */
  private lightLeft(): void {
    const g = this.st.gear;
    const here = ({ station: 'station_supplies', car: 'car_glove', sawmill: 'mill_glove' } as Partial<Record<ZoneId, string>>)[this.zoneId];
    if (this.hasItem('flashlight') && lastCell(g, !!here && !g.picked.includes(here))) this.hud.notice(t('gear.lastCell'), 'log');
  }

  private async replaceBattery(): Promise<void> {
    if (this.swapping || this.st.gear.spares <= 0) return;
    this.swapping = true;
    const done = await swapCell(this.st.gear, (ms) => this.wait(ms), () => this.disposed);
    this.swapping = false;
    if (!done) return;
    if (this.st.gear.flashlight.on && !this.body) audio.flashOn();
    this.hud.notice(t('gear.swapped'), 'log');
  }

  setWeather(w: Weather): void {
    this.weather = w;
    this.world.setStationWeather(w);
    this.world.setSawmillWeather(w);
    this.world.setStreetWeather(w);
    this.ambience?.setWeather(w);
  }

  async nextAct(n: number): Promise<void> {
    const make = ACTS[n];
    if (!make) {
      console.error(`[ch02] no ACT ${n}`);
      return;
    }
    this.st.ch02.act = n;
    this.st.ch02.step = '';
    this.interactables = [];
    this.byHit.clear();
    this.focused = null;
    this.hud.setPrompt(null);
    const next = await make(this.st, this.cctv.getQuality());
    if (this.disposed) return;
    // the sawmill is not in the world while he is at the station: put up now, in the dark of the drive
    const far = next.spawn().zone === 'sawmill' && !this.world.sawmillDoors.length;
    if (far) await this.world.addSawmill();
    // back at the tenement by day, or 307 now open in it: it and its street are put up anew
    const day = !!next.building.day && (!this.act.building.day || !!next.building.flat);
    if (day) this.world.newDay((scene, q) => buildTenementZone(scene, q, next.building).zone);
    if (this.disposed) return;
    // the new ACT takes over only here: the frames drawn while the sawmill goes up must not reach one not set up yet
    this.act = next;
    audio.tvsOut = (next.building.dark ?? []).map((f) => LEVELS[f]);
    this.act.setup(this);
    this.addDoors();
    this.addSergeant();
    this.addSupplies();
    this.collectRayTargets();
    // no cut between ACTs (룡 2026-12-20: an ACT is a planning unit): the player stays where he is when the
    // next ACT starts in the same place; only a different zone moves him
    const at = this.act.spawn();
    const back = this.cold.includes(at.zone); // an ACT that goes back to an earlier place: made ready again
    if (day || at.zone !== this.zoneId) this.enter(at);
    this.world.zones.building.flat?.mirrorOf(this.body, this.world.flashlight);
    for (const id of day ? STAGES[0] : far || back ? [at.zone] : []) {
      await warmUp(this.world.scene, this.cctv.renderer, this.player.camera, this.world, id);
      if (this.disposed) return;
    }
    if (day) this.zone = this.world.show(this.zoneId);
    this.ambience?.setPlace(PLACE[this.zoneId]);
    this.setObjective();
    this.act.begin();
  }

  async fade(v: 0 | 1, now = false): Promise<void> {
    if (now) this.cctv.setDimNow(v);
    else {
      this.cctv.setDim(v);
      await this.wait(1100);
    }
  }

  setPlace(place: AmbiencePlace): void {
    this.ambience?.setPlace(place);
  }

  async overlay<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this.mode;
    this.mode = 'panel';
    this.hud.setCrosshair(false);
    this.hud.setPrompt(null);
    this.focused = null;
    this.player.releaseKeys();
    this.release();
    audio.inspectOpen();
    try {
      return await fn();
    } finally {
      if (!this.disposed) {
        this.mode = prev === 'event' ? 'event' : 'play';
        this.hud.setCrosshair(true);
        void this.relock();
      }
    }
  }

  hush(level: number, sec: number): void {
    this.ambience?.duck(level, sec);
  }

  private phone: PhoneView | null = null;

  private phoneView(data: PhoneData, clock: string): PhoneView {
    return new PhoneView(this.stage, this.player, {
      data,
      layout: AARON_LAYOUT,
      state: this.st.aaronPhone,
      variant: 'hand',
      hooks: {
        changed: () => {},
        clock: () => clock,
        charging: () => this.st.gear.bank.connected,
        flag: (name) => !!this.st.flags[name] || this.st.evidence.includes(name),
        log: () => {},
        snapshot: () => undefined,
        outbox: () => undefined, // his own phone, with nothing the story wants sent
      },
    });
  }

  /** The player takes his phone out (its key, its button), in an ACT that has him use it. */
  private async usePhone(): Promise<void> {
    if (!this.act.phone) return this.hud.notice(tr({ ko: '이 장면에서는 휴대폰을 쓸 수 없다.', en: "The phone isn't used in this scene." }), 'log');
    const ready = () => this.mode === 'play' && !this.phone && !this.dialogue.talking && !this.disposed;
    if (!ready()) return;
    const use = await this.act.phone();
    if (!ready()) return;
    await this.overlay(async () => {
      if (this.torchOn) audio.flashOff(); // into the coat
      const view = (this.phone = this.phoneView(use.data, use.clock));
      const away = view.run();
      if (use.start) view.os?.open(use.start.app, use.start.page, use.start.arg);
      await away;
      this.phone = null;
    });
    if (!this.disposed) use.closed?.();
  }

  phoneCall(contact: string, clock: string, talk: () => Promise<void>): Promise<void> {
    const who = AARON_PHONE.contacts.find((c) => c.id === contact)!;
    return this.overlay(async () => {
      while (!this.disposed) {
        if (this.torchOn) audio.flashOff(); // into the coat
        const view = (this.phone = this.phoneView(AARON_PHONE, clock));
        const away = view.run();
        const stopRing = audio.phoneVibration();
        const taken = await new Promise<boolean>((res) => {
          view.os?.showIncoming(who, who.number, () => res(true), () => res(false));
          void this.wait(7000).then(() => res(false));
        });
        stopRing();
        if (this.disposed) return;
        audio.phoneUi(taken ? 'open' : 'close');
        if (taken) {
          const from = this.gameTime;
          view.os?.showInCall(who, who.number, () => this.gameTime - from, () => {}, () => false);
          await talk();
          if (this.disposed) return;
          audio.phoneUi('close');
        }
        view.os?.clearCall();
        view.close();
        await away;
        this.phone = null;
        if (taken) return;
        await this.wait(2200);
      }
    });
  }

  drive(v: number): void {
    this.ambience?.setDrive(v);
  }

  showPanel(p: Panel): Promise<void> {
    return new Promise((done) => {
      this.openPanel(p);
      const close = p.onClose;
      p.onClose = () => {
        close();
        done();
      };
    });
  }

  photograph(id: string): string | undefined {
    const W = 768;
    const H = 432;
    try {
      this.cctv.render(this.world.scene, this.player.camera, this.gameTime, 0);
      const src = this.cctv.renderer.domElement;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      // the middle of the picture, where the thing he looks at is
      const sw = Math.min(src.width, (src.height * W) / H) * 0.6;
      const sh = (sw * H) / W;
      c.getContext('2d')!.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, W, H);
      this.st.photos[id] = c.toDataURL('image/jpeg', 0.72);
    } catch {
      // no picture, as before
    }
    return this.st.photos[id];
  }

  addEvidence(id: string, at: string): void {
    if (this.st.evidence.includes(id)) return;
    this.st.evidence.push(id);
    this.st.evidenceAt[id] = at;
    this.hud.notice(t('game.evidenceAdded'), 'evidence');
  }

  setDone(done: boolean): void {
    this.mode = done ? 'done' : 'play';
    this.hud.setCrosshair(!done);
    this.hud.setPrompt(null);
    this.focused = null;
    this.player.releaseKeys();
    if (done) this.release();
    else void this.relock();
  }

  async run(fn: () => Promise<void>): Promise<void> {
    const prev = this.mode;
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
        this.player.canMove = true;
      }
    }
  }

  say(lines: Line[]): Promise<boolean> {
    return this.dialogue.play(lines);
  }

  async ask(options: { id: string; text: Tx }[]): Promise<string> {
    // the mouse is needed to pick: free it, and give the look back after
    this.release();
    this.hud.setCrosshair(false);
    this.choice = new Choice(this.stage, options);
    const id = await this.choice.run();
    this.choice = null;
    if (!this.disposed && !this.phone) {
      this.hud.setCrosshair(true);
      void this.relock();
    }
    return id;
  }

  wait(ms: number): Promise<void> {
    return new Promise((done) => this.waiters.push({ at: this.gameTime + ms / 1000, done }));
  }

  over(ms: number, set: (k: number) => void): Promise<void> {
    return over(ms, () => this.gameTime, () => this.wait(1), set, () => this.disposed);
  }

  queue(fn: () => Promise<void>): void {
    this.pending.push(fn);
  }

  addLog(id: string, notify = true): void {
    if (this.st.log.includes(id)) return;
    this.st.log.push(id);
    if (notify) this.hud.notice(t('game.logAdded'), 'log');
  }

  setObjective(): void {
    const o = this.act?.objective();
    if (!this.hud) return;
    if (o) this.hud.setObjective(tr(o));
    else this.hud.clearObjective();
  }

  // ================================================================ frame

  private frame(dt: number): void {
    if (this.mode === 'pause') {
      this.player.suspend();
      this.cctv.renderStill(this.world.scene, this.player.camera, this.gameTime);
      return;
    }
    this.gameTime += dt;
    const tt = this.gameTime;
    if (this.waiters.length) {
      const due = this.waiters.filter((w) => w.at <= tt);
      this.waiters = this.waiters.filter((w) => w.at > tt);
      due.forEach((w) => w.done());
    }
    if (this.mode !== 'done') this.playTime += dt;
    this.player.enabled = this.mode === 'play' || this.mode === 'event';
    const dock = this.mode === 'done' ? 0 : this.act.phone ? 2 : 1;
    if (dock !== this.dockState) {
      this.dockState = dock;
      this.hud.setDock(dock > 0, dock === 2);
    }
    this.player.update(dt);
    this.body?.setTorch(this.hasItem('flashlight'), this.torchOn, !!this.phone);
    this.body?.update(dt);
    weather(dt, this.zone.sky?.(this.player.camera.position) ?? null);
    this.updateGear(dt);
    this.zone.update(dt, tt, this.player.camera.position);
    this.act.update?.(dt, tt);
    // what he looks at: 40 looks a second are enough, a faster screen need not search the room on every frame
    this.focusIn -= dt;
    if (this.focusIn <= 0) {
      this.focusIn = 1 / 40;
      this.updateFocus();
    }
    this.runQueue();
    this.cctv.setShake(Math.sin(tt * 0.7) * 0.0006, Math.cos(tt * 0.53) * 0.0006);
    this.cctv.render(this.world.scene, this.player.camera, tt, dt);
  }

  private runQueue(): void {
    if (this.runningEvent || !this.pending.length || this.mode !== 'play' || this.dialogue.busy) return;
    const fn = this.pending.shift()!;
    this.runningEvent = true;
    void fn().finally(() => {
      this.runningEvent = false;
    });
  }

  /** The torch burns. His phone out: it is in the coat, off, until the phone is put away (2026-12-28, user). */
  private get torchOn(): boolean {
    return this.hasItem('flashlight') && this.st.gear.flashlight.on && !this.phone;
  }

  private updateGear(dt: number): void {
    const f = this.st.gear.flashlight;
    const has = this.hasItem('flashlight');
    if (this.torchOn && this.mode !== 'done') {
      const before = f.battery;
      f.battery = Math.max(0, f.battery - dt * GEAR.drainPerSec);
      if (before >= GEAR.low && f.battery < GEAR.low) this.hud.notice(t('gear.low'), 'log');
      if (f.battery <= 0) {
        f.on = false;
        audio.flashDie();
        this.hud.notice(t('gear.dead'), 'log');
        this.lightLeft();
        if (this.st.gear.spares > 0) this.hud.notice(t('gear.swapHint'), 'log');
      }
    }
    const g = this.st.gear;
    if (this.hasItem('my_phone') && this.mode !== 'done') {
      const said = phoneStep(g, this.st.aaronPhone, dt, false);
      if (said) {
        if (said !== 'low') audio.chargeDone();
        this.hud.notice(t(said === 'full' ? 'gear.charged' : said === 'low' ? 'gear.phoneLow' : 'gear.bankDrained'), 'log');
      }
      if (this.zoneId === 'car' && this.world.ride.speed > 0) {
        const was = g.bank.charge;
        driveStep(g, dt);
        if (was < 100 && g.bank.charge >= 100) this.hud.notice(t('gear.bankFilled'), 'log');
      }
    }
    const fl = this.world.flashlight;
    fl.intensity = this.torchOn && (this.body?.beam ?? true) ? 22 * beamLevel(f.battery) * this.scares.torch : 0;
    fl.shadow.autoUpdate = fl.intensity > 0; // switched off, it throws no shadow to draw
    fl.color.setHex(f.battery < GEAR.low ? 0xeedcbc : 0xf1ead8);
    const k = settings.get().controls.keys;
    this.hud.setGear({ show: has && this.mode !== 'done', on: this.torchOn, pct: batteryPct(f.battery), stage: batteryStage(f.battery), swapping: this.swapping, key: k.flashlight.replace(/^Key/, ''), spares: g.spares, charging: g.bank.connected });
  }

  private toggleFlashlight(): void {
    if (!this.hasItem('flashlight') || this.swapping) return;
    const f = this.st.gear.flashlight;
    if (f.on) {
      f.on = false;
      audio.flashOff();
    } else if (f.battery <= 0) audio.flashDead();
    else {
      f.on = true;
      if (!this.body) audio.flashOn(); // else it clicks once the torch is up
    }
  }

  private hasItem(id: string): boolean {
    return this.st.inventory.some((e) => e.id === id);
  }

  // ================================================================ interaction

  private collectRayTargets(): void {
    for (const z of Object.values(this.world.zones)) {
      const list: THREE.Object3D[] = [];
      z.L.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const mat = m.material as THREE.Material;
        if (this.byHit.has(m) || (!mat.transparent && !m.userData.noRay)) list.push(m);
      });
      quickRays(list);
      this.rayTargets[z.id] = list;
    }
  }

  private focusIn = 0;

  /** Seated in the moving car, his hands free: not while an answer is being chosen. */
  private reaching(): boolean {
    return this.mode === 'event' && this.seated && !this.choice;
  }

  private updateFocus(): void {
    let found: Placed | null = null;
    if ((this.mode === 'play' && !this.dialogue.talking) || this.reaching()) {
      this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.player.camera);
      this.raycaster.far = RAY_FAR;
      const hits = this.raycaster.intersectObjects(this.rayTargets[this.zoneId] ?? [], false);
      for (const hit of hits) {
        const it = this.byHit.get(hit.object);
        if (!shownChain(it ? hit.object.parent : hit.object)) continue;
        if (it && it.enabled && !it.enabled()) continue;
        if (it) found = it;
        break;
      }
    }
    const done = !!found?.done?.();
    if (found !== this.focused || done !== this.focusDone) {
      this.focused = found;
      this.focusDone = done;
      this.hud.setPrompt(found ? found.kind : null, found ? tr(found.name) : '', done);
    }
  }

  // ================================================================ input and menus

  onKey(e: KeyboardEvent): boolean {
    const k = settings.get().controls.keys;
    if (this.mode === 'done') return true;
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
    if (e.code === k.interact && this.reaching()) {
      if (!this.focused?.done?.()) this.focused?.onUse();
      return true;
    }
    if (this.mode === 'event') return e.code === k.interact || e.code === k.caseBoard || e.code === k.notebook;
    if (e.code === k.interact) {
      if (!this.focused?.done?.()) this.focused?.onUse();
      return true;
    }
    if (e.code === k.phone && this.act.phone) {
      void this.usePhone();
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
      return;
    }
    if (!locked && !this.expectUnlock && (this.mode === 'play' || this.mode === 'event')) this.openPause();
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
  }

  private caseSource(): CaseSource {
    const all = [...EVIDENCE, ...this.act.evidence];
    const byId = new Map(all.map((e) => [e.id, e]));
    return {
      evidence: () => {
        const defs = [...new Set(this.st.evidence)].map((id) => byId.get(id)).filter((d): d is EvidenceDef => !!d);
        return [...defs.filter((d) => d.required), ...defs.filter((d) => !d.required)];
      },
      allEvidence: () => all,
      evidenceTotal: all.length,
      photo: (id) => this.st.photos[id],
      evidenceAt: (id) => this.st.evidenceAt[id] ?? LOG[id]?.time,
      related: () => [],
      // both doors heard from 306 (ACT 06): the line on the door upstairs is written over
      log: () =>
        this.st.log
          .map((id) => LOG[id])
          .filter(Boolean)
          .map((l) => (l.id === 'witness4' && this.st.ch02.flags['a06.sound'] ? { ...l, text: DOOR_NOTE } : l)),
      seen: () => [...seenThings(this.st.examined), ...this.st.examined.flatMap((id) => (id in LOOKS ? [{ name: LOOKS[id as keyof typeof LOOKS].name, text: LOOKS[id as keyof typeof LOOKS].state, chapter: 2 }] : []))],
      radio: () => [],
      objective: () => this.act.objective(),
      completed: () => this.act.completed(),
      record: () => this.act.recordSheet?.() ?? null,
    };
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
          if (this.swapping) it.usable = false;
          if (!g.on && g.battery <= 0) {
            it.usable = false;
            it.noUseText = { ko: '건전지가 다 됐다. 예비 건전지로 갈아 끼워야 한다.', en: 'The battery is flat. Swap in a spare.' };
          }
        } else if (d.use === 'notebook') it.useLabel = { ko: '수사 기록 펼치기', en: 'Open the case log' };
        return it;
      })
      .filter((x): x is InventoryItem => x !== null)
      .sort((a, b) => ITEMS.findIndex((i) => i.id === a.id) - ITEMS.findIndex((i) => i.id === b.id))
      .concat(cellItem(this.st.gear, this.swapping) ?? [], this.hasItem('my_phone') ? bankItem(this.st.gear, this.st.aaronPhone) : []);
  }

  private useItem(id: string): boolean {
    if (id === 'power_bank') {
      this.hud.notice(t(toggleBank(this.st.gear, this.st.aaronPhone)), 'log');
      return false;
    }
    if (id === 'spare_battery') {
      if (this.swapping || this.st.gear.spares <= 0) {
        audio.locked();
        return false;
      }
      this.afterPanel = () => {
        void this.relock();
        void this.replaceBattery();
      };
      return true;
    }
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

  /** Saving is refused in a talk, a beat, a panel, or whatever the ACT holds closed (C-09); loading and settings stay. */
  private canSave(prev: ChMode): boolean {
    return prev === 'play' && !this.dialogue.busy && !this.runningEvent && this.act.canSave();
  }

  private openPause(): void {
    if (this.pause && !this.pause.isClosed) return;
    const prev = this.mode;
    const saveOk = this.canSave(prev);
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
      canSave: () => saveOk,
      openCase: () => new CaseFile(this.stage, this.caseSource(), 'objectives'),
      openSettings: () => new SettingsPanel(this.stage, (s) => this.cctv.renderSizeFor(s)),
      toTitle: () => {
        this.pause = null;
        this.dialogue.cancel();
        this.onQuit();
      },
    });
    this.pause.open();
  }

  // ================================================================ saving

  /** CHAPTER 02's save, v3 as it is: the ACT's step and flags; it loads back to the start of that step. */
  private async writeSave(slot: SlotId): Promise<boolean> {
    const now = Date.now();
    const state: GameState = {
      ...this.st,
      evidence: [...this.st.evidence],
      examined: [...this.st.examined],
      log: [...this.st.log],
      inventory: this.st.inventory.map((e) => ({ ...e })),
      evidenceAt: { ...this.st.evidenceAt },
      flags: { ...this.st.flags },
      choices: { ...this.st.choices },
      ch02: { ...this.st.ch02, flags: { ...this.st.ch02.flags }, record: { ...this.st.ch02.record, fields: { ...this.st.ch02.record.fields }, checks: [...this.st.ch02.record.checks] } },
      chapter: 'ch02',
      scene: this.act.scene(),
      player: null,
    };
    const existing = slot === this.save.slot ? this.save : null;
    const rec: SaveRecord = { version: 3, slot, createdAt: existing?.createdAt ?? now, updatedAt: now, playTimeSec: this.playTime, state };
    await putSave(rec);
    this.save = rec;
    return savesArePersistent();
  }
}

/** Eases his view round to a point, over `ms`; and his feet to a spot, if one is given. */
export async function turnTo(host: ChapterHost, x: number, y: number, z: number, ms: number, to?: { x: number; z: number }): Promise<void> {
  const p = host.player;
  const from = { x: p.pos.x, z: p.pos.y, yaw: p.yaw, pitch: p.pitch };
  const end = to ?? from;
  const yaw = Math.atan2(end.x - x, end.z - z);
  const pitch = Math.atan2(y - p.camera.position.y, Math.hypot(x - end.x, z - end.z));
  const by = Math.atan2(Math.sin(yaw - from.yaw), Math.cos(yaw - from.yaw)); // the short way round
  await host.over(ms, (t) => {
    const k = smooth(t);
    p.yaw = from.yaw + by * k;
    p.pitch = from.pitch + (pitch - from.pitch) * k;
    if (to) p.pos.set(from.x + (end.x - from.x) * k, from.z + (end.z - from.z) * k);
  });
}

/** A plain card over the picture (the chapter's name, the ACT's, the time and place) for a few seconds. */
export async function titleCard(host: ChapterHost, lines: { cls: string; text: string }[], holdMs = 3200): Promise<void> {
  const el = h('div', { class: 'c2-title' }, lines.map((l) => h('div', { class: l.cls, text: l.text })));
  host.stage.append(el);
  host.player.canMove = false;
  host.player.canLook = false;
  host.player.releaseKeys();
  requestAnimationFrame(() => el.classList.add('is-on'));
  await host.wait(holdMs);
  el.classList.remove('is-on');
  await host.wait(1200);
  el.remove();
  host.player.canMove = true;
  host.player.canLook = true;
}
