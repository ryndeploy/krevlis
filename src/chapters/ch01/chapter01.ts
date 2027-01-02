import { loadFingerFont } from '../../render/fingerBlood';
import * as THREE from 'three';
import { h, input, type Layer } from '../../core/stage';
import { demoEndNodes, tell } from '../../demo/demo';
import { applyI18n, t } from '../../i18n';
import { PLAY_PROFILE, type CctvView } from '../../render/cctv';
import { audio, type GameAmbience } from '../../systems/audio';
import { formatPlayTime, normalizeState, putSave, SLOT_IDS, savesArePersistent, type CallStatus, type GameState, type SaveRecord, type SlotId } from '../../systems/save';
import { keyLabel, settings } from '../../systems/settings';
import { CaseFile, type CaseSource, type CaseTab, type RadioEntry } from '../../game/caseFile';
import { Inventory } from '../../game/inventory';
import { batteryPct, batteryStage, beamLevel, GEAR, lastCell, phoneStep } from '../../game/gear';
import { bankItem, cellItem, swapCell, toggleBank } from '../../game/gearItems';
import type { Panel } from '../../ui/panel';
import { Dialogue, type Line } from '../../game/dialogue';
import { Hud } from '../../game/hud';
import { InspectView } from '../../game/inspect';
import { PhoneView } from '../../game/phone';
import { PHONE_PASSCODE, VICTIM_LAYOUT, VICTIM_PHONE } from './phoneData';
import { AARON_LAYOUT, AARON_PHONE } from './aaronPhoneData';
import { Smartphone } from '../../game/smartphone/os';
import type { CallRec, Photo } from '../../game/smartphone/types';
import { preloadPhonePhotos, type PhoneHooks } from '../../game/smartphone/os';
import { PauseMenu } from '../../game/pauseMenu';
import { Player } from '../../game/player';
import { PlayerBody } from '../../game/playerBody';
import { Doorways } from '../../render/doorways';
import { FLAT_ROOMS, STREET_ROOMS } from './rooms';
import { weather } from '../../game/weathering';
import { over, smooth } from '../../game/over';
import { tr, type Tx } from '../../game/text';
import type { EvidenceDef, InteractKind, Interactable, InventoryItem } from '../../game/types';
import type { Surface } from '../../systems/audio';
import { CallCard, type Caller } from '../../game/myPhone';
import { BUZZ_PATTERNS, claim, markBuzzed, vibrate, type BuzzKind } from '../../game/phoneBuzz';
import { SettingsPanel } from '../../scenes/title/settingsPanel';
import { CALLERS, EVIDENCE, EVIDENCE_BY_ID, FIRST_LOOK, FRIDGE_ITEMS, ITEMS, ITEMS_BY_ID, LINES, LOG, OBJECTIVES, OBSERVATIONS, RADIO, RELATED, seenThings, START_ITEMS, SWITCHES, SWITCH_FIRST } from './data';
import { BeamDust } from '../../game/beamDust';
import { preloadPhoto, type FridgeItem } from './props';
import { loadAssets, mergeStats } from '../../game/assets';
import { mergeLevel, mergeScenery, onePass } from '../../game/mergeLevel';
import { quickRays } from '../../game/quickRay';
import { hideProgress, showProgress } from '../../game/loadProgress';
import { warmUp } from '../../game/warmUp';
import { chapterProgress } from '../../game/progress';
import { CH01_ASSETS } from './assets';
import { buildCh01,NOAH_SPOT, SPAWN, type Ch01Scene } from './scene';
import { BathDoor } from './bathDoor';
import { Choice } from '../../game/choice';
import { MOTHER_BREAKS, MOTHER_CALL, MOTHER_CHOICE, MOTHER_KEY, MOTHER_REPLY, MOTHER_SEEN, MOTHER_TEXTS, RingingScreen, type MotherChoice } from './motherCall';

type Mode = 'play' | 'inspect' | 'panel' | 'pause' | 'event' | 'end';

const RAY_FAR = 2.3;
/** The stairwell door at the corridor's south end (scene.ts, z 12.4): where the view turns for Ellis's radio. */
const STAIR_DOOR = { x: 0, y: 1.3, z: 12.3 };
/** Play seconds with the photo objective up and nothing sent before David texts to ask (updatePhotoNudge). */
const PHOTO_NUDGE_S = 75;
/** The photo guide (2026-12-20): Aaron's line at this many scene photos (fewer if David needs fewer: the body). */
const PHOTO_LINE_AT = 3;
/** Game seconds after that line, unsent, before the second reminder (or stepping out of 307, whichever first). */
const PHOTO_REMIND_S = 90;
/** A thought about a thing he looks at: it comes once, so it stays long enough to be read. */
const thought = (text: Tx): Line => ({ who: 'self', text, dur: Math.min(9, 1.2 + tr(text).length * (/[가-힣]/.test(tr(text)) ? 0.085 : 0.045)) });
/** How far to the side of his back the somebody in the mirror stands (m). */
const BEHIND = 0.34;
/** How far small props are turned toward the camera when picked up. */
const TILT: Record<string, number> = { idcard: 1.15, phone: 1.15, recorder: 0.8, photo: 0.05 };
/**
 * How each evidence item is inspected. 'pickup': lifted to the centre of the screen and turned with the
 * mouse (small hand-held things: cards, photos, letters, notes, keys). Anything not listed is 'fixed':
 * looked at where it lies, with the camera left exactly where the player aimed it (cups, furniture,
 * calendar, the recorder on the nightstand): no automatic turn or zoom, whatever the size.
 */
/**
 * The interaction kind of each evidence item in the room (see InteractKind). Listed one by one on purpose:
 * hand-held things are examined (turned in the hand), the rest are investigated where they are, the victim's
 * phone is checked (its screen takes over).
 */
const EVIDENCE_KIND: Record<string, InteractKind> = {
  scrawl: 'investigate', // writing on the wall
  body: 'investigate',
  calendar: 'investigate',
  cups: 'investigate',
  chain: 'investigate', // the door chain
  blood_door: 'investigate', // low on the front door's inner face
  recorder: 'investigate', // on the nightstand; its tape is played from the inspect view
  idcard: 'examine',
  photo: 'examine',
  phone: 'check',
};

const INSPECT_MODE: Record<string, { mode: 'pickup' | 'fixed'; sides?: 'front' | 'both' }> = {
  // the card's back carries nothing for the case: front only
  idcard: { mode: 'pickup', sides: 'front' },
  // the back has the pencilled "West apartments, winter 2021"
  photo: { mode: 'pickup', sides: 'both' },
};

/** A phone number without its brackets and dashes. */
const digits = (n: string): string => n.replace(/\D/g, '');
/** His mother's number, dialled with the area code or without it (a local call). */
const isMother = (n: string): boolean => {
  const all = digits(CALLERS.mother.number);
  return digits(n) === all || digits(n) === all.slice(3);
};

/**
 * CHAPTER 01 — THE FIRST FACE. Owns the level, the player and every
 * investigation system for the chapter, and the story beats that tie them
 * together. Leaving (title / chapter end) disposes all of it.
 */
export class Chapter01 implements Layer {
  private world!: Ch01Scene;
  private player!: Player;
  private body: PlayerBody | null = null;
  private hud!: Hud;
  private dialogue!: Dialogue;
  private inspect!: InspectView;
  /** Evidence was logged since the last tag; the top-right "증거기록" tag shows once the view closes. */
  private evidenceTag = false;
  private phoneView: PhoneView | null = null;
  /** Aaron's own phone while it is out. */
  private myPhone: PhoneView | null = null;
  private fridgeOpenedOnce = false;
  private phoneOpen = false;
  /** When the last "already logged" notice went up, so holding E does not stack them. */
  private alreadyAt = -1e9;
  private lastT = 0;
  /** Game time in seconds: it stands still while the game is paused (events, lights and timers run on it). */
  private gameTime = 0;
  /** Game time at which Ellis's radio plays: set on stepping out of 307 with the scene done (checkTriggers). */
  private reportAt: number | null = null;
  /** Waits on game time (see wait()); resolved in frame(). */
  private waiters: { at: number; done: () => void }[] = [];
  /** Stops the phone's buzz while it rings; held so a pause can silence it. */
  private stopRingBuzz: (() => void) | null = null;
  /** Seconds until the next look for new messages on Aaron's phone. */
  private inboxCheckIn = 0;
  private ambience: GameAmbience | null = null;
  private st: GameState;
  private mode: Mode = 'play';
  private interactables: Interactable[] = [];
  private byHit = new Map<THREE.Object3D, Interactable>();
  private rayTargets: THREE.Object3D[] = [];
  private raycaster = new THREE.Raycaster();
  private focused: Interactable | null = null;
  private focusDone = false;
  /** Flashlight on (the shared equipment state, saved with the game; see game/gear.ts). */
  private get flashOn(): boolean {
    // a phone in his hand, his own or Nathan's: the torch is in the coat, off, until it is put away (2026-12-28, 2027-01-02, user)
    return this.hasItem('flashlight') && this.st.gear.flashlight.on && !this.myPhone && !this.glance && !this.phoneOpen && !this.phoneView;
  }
  /** A battery swap is under way: the switch and a second swap are ignored until it ends. */
  private swapping = false;
  private sceneLevel = 1;
  /** Dust in the flashlight beam (game/beamDust.ts). */
  private dust: BeamDust | null = null;
  private sceneLevelTarget = 1;
  private playTime: number;
  private pending: (() => Promise<void>)[] = [];
  private runningEvent = false;
  private noahArmed = false;
  private noahQueued = false;
  /** 0 hidden, 1 inventory only, 2 inventory and phone (what the HUD dock shows now). */
  private dockState = -1;
  private pause: PauseMenu | null = null;
  private panel: { close(sound?: boolean): void } | null = null;
  private expectUnlock = false;
  private disposed = false;
  private dripTimer = 0;
  /** Aaron's phone on screen (incoming / in-call card). */
  private call!: CallCard;
  /** Run after the open panel closes (an item used from the inventory that opens something else). */
  private afterPanel: (() => void) | null = null;
  /** Bumped to call off a pending retry of David's call. */
  private davidRetry = 0;
  private endRoot: HTMLElement | null = null;
  private unsubSettings: () => void = () => {};
  private readonly onLockChange = () => this.lockChanged();
  private readonly onStageDown = (e: MouseEvent) => {
    if ((this.mode === 'play' || this.mode === 'event') && !this.player.locked && !(e.target as HTMLElement).closest('button, .panel, .pause, .ins-panel'))
      void this.player.lock().then((ok) => !ok && !this.disposed && this.hud.setLookHint(false)); // drag-look works from this press
  };

  constructor(
    private stage: HTMLElement,
    private cctv: CctvView,
    private save: SaveRecord,
    private onQuit: () => void,
    /** Set only when CHAPTER 02 is switched on (config.ts): the end card's continue button. */
    private onNext?: (state: GameState, playTimeSec: number) => void,
  ) {
    this.st = normalizeState(save.state);
    this.playTime = save.playTimeSec;
    for (const id of START_ITEMS) if (!this.st.inventory.some((e) => e.id === id)) this.st.inventory.push({ id, at: '04:38', used: 0 });
  }

  // ================================================================ lifecycle

  async start(): Promise<void> {
    const quality = this.cctv.getQuality();
    preloadPhonePhotos(VICTIM_PHONE, AARON_PHONE); // in the background, while the level loads
    await preloadPhoto();
    await loadFingerFont('그날 일은 그냥 묻어 둬 LEAVE THAT DAY BURIED'); // the wall's handwriting must be ready before the wall is painted
    const t0 = performance.now();
    this.world = buildCh01(quality);
    this.momScreen = new RingingScreen(this.world.L, { x: -2.92, y: 0.425, z: 5.62, ry: 0.5 });
    // Blender models; a missing/broken file keeps the code-built stand-in
    await loadAssets(CH01_ASSETS, this.world, (d, n) => showProgress('models', d, n));
    // static meshes sharing a material become one draw call (doors, the fridge, interactables,
    // evidence, the body and anything that moves or hides stay separate: see game/mergeLevel.ts)
    showProgress('merge');
    const W = this.world;
    // everything inside the flat takes shadows: a mesh that does not (three's default for a plain new Mesh, e.g. the
    // ceiling fittings' glass domes) is lit by the corridor lights straight through the walls, a faint shape on the
    // ceiling with every light off. The flat is west of the corridor wall (x < -1.1).
    {
      const box = new THREE.Box3();
      W.scene.updateMatrixWorld(true);
      W.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || m.receiveShadow) return;
        if (box.setFromObject(m).max.x < -1.1) m.receiveShadow = true;
      });
    }
    // (2026-12-27, less lag) first what a name kept apart though nothing in it moves by itself: the flat's doors stand
    // open for good, so that whole file; the fridge but its two doors and the food, then each of those as one thing;
    // and every prop, which is lifted or left whole
    const own = (o: THREE.Object3D, keep: THREE.Object3D[] = [], byName = false): void => void mergeLevel(o, keep, (g) => W.L.track(g), true, true, byName);
    const doorsFile = W.L.root.getObjectByName('asset:furn-doors');
    if (doorsFile) {
      // but the bathroom's, which moves once (bathDoor.ts)
      this.bath = new BathDoor(doorsFile, W.L.colliders);
      own(doorsFile, [this.bath.leaf]);
      own(this.bath.leaf);
    }
    const fridgeFile = W.L.root.getObjectByName('asset:fridge');
    if (fridgeFile) {
      const apart = [...W.fridge.doors(), ...W.fridge.items.map((i) => i.mesh)];
      own(fridgeFile, apart);
      for (const o of apart) own(o);
    }
    // (2026-12-29, less lag) and what is furniture whatever its parts are called: the wall cupboards' doors, the one that
    // fell off, the tap, the television stand's doors, the shoes by the door
    for (const id of ['furn-extra', 'furn-living', 'shoes']) {
      const file = W.L.root.getObjectByName('asset:' + id);
      if (file) mergeScenery(file, (g) => W.L.track(g));
    }
    W.L.root.traverseVisible((o) => {
      if (o.userData.propId) for (const c of [...o.children]) if (c.visible && /^PROP_/.test(c.name)) own(c, [], true);
    });
    const merge = mergeLevel(W.L.root, [...Object.values(W.anchors), ...Object.values(W.models), W.noah, W.mirror.mesh, ...(this.bath ? [this.bath.leaf] : []), ...W.fridge.items.map((i) => i.mesh)], (g) => W.L.track(g), true, true);
    onePass(W.L.root);
    const r = this.cctv.renderer;
    // shadows on at every quality: walls must stop the flashlight (low quality keeps furniture out of them)
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;

    this.player = new Player(document.getElementById('app')!);
    this.player.colliders = this.world.L.colliders;
    this.player.surfaces = this.world.L.surfaces;
    this.player.onStep = (s, k) => {
      audio.step(s, k);
      this.walked++;
      this.lastStep = this.gameTime;
      this.stepOn = s;
    };
    this.cctv.attachCamera(this.player.camera);
    this.world.scene.add(this.player.camera);
    const fl = this.world.flashlight;
    // held up beside the head, a little above the eye and to the right (2026-12-16). A bulb below the eye
    // (tried: 32 cm down, at the chest) threw every shadow upward: a chair's back climbed the wall above the
    // chair. From above, shadows fall down and away behind things onto the floor, the way a ceiling light's
    // do, and stay readable. The floor under a table now gets the table's real shadow, so no painted
    // floor shadows are needed (they were tried and showed as a dark mat under the dining table).
    // Aimed back toward the crosshair, so the beam's centre still meets what the player looks at.
    fl.position.set(0.16, 0.1, 0.0);
    fl.target.position.set(0.0, 0.0, -2.5);
    this.player.camera.add(fl, fl.target);
    this.dust = new BeamDust();
    this.world.scene.add(this.dust.points);
    // GPU warm-up with progress (textures, then shaders), see game/warmUp.ts
    this.body = await PlayerBody.create(this.player, this.world.scene, this.world.flashlight);
    if (this.body) this.body.onBeam = () => audio.flashOn();
    this.world.mirror.body = this.body?.root ?? null;
    this.world.mirror.pose = () => this.body?.mirrored() ?? null;
    await warmUp(this.world.scene, r, this.player.camera);
    hideProgress();
    const loadMs = Math.round(performance.now() - t0);

    const pose = this.st.player;
    if (pose) this.player.place(pose.x, pose.z, pose.yaw, pose.pitch);
    else this.player.place(SPAWN.x, SPAWN.z, SPAWN.yaw);
    // dev server only: lets a tester jump to a spot from the console (stripped from builds)
    if (import.meta.env.DEV) (window as unknown as { __krev: unknown }).__krev = { player: this.player, ch: this, merge: mergeStats, level: merge, loadMs };

    this.hud = new Hud(this.stage);
    this.hud.onInventory = () => {
      if (this.mode === 'play') this.openInventory();
    };
    this.hud.onCaseFile = () => {
      if (this.mode === 'play') this.openCase('objectives');
    };
    this.hud.onPhone = () => void this.openMyPhone();
    this.call = new CallCard(this.stage);
    this.call.onOpen = () => void this.openMyPhone();
    this.dialogue = new Dialogue(this.hud);
    this.inspect = new InspectView(this.stage, this.cctv, this.player);
    this.buildInteractables();

    document.getElementById('app')!.classList.add('is-playing');
    this.unsubSettings = settings.subscribe(() => this.applyQuality());
    document.addEventListener('pointerlockchange', this.onLockChange);
    this.stage.addEventListener('mousedown', this.onStageDown);
    input.push(this);

    this.cctv.setProfile(PLAY_PROFILE);
    this.cctv.setDimNow(0);
    this.prewarm();
    // (2026-12-28, less lag) from here on, what no doorway shows is left out
    const W1 = this.world;
    const outside = W1.scene.getObjectByName('outside');
    this.doorways = [new Doorways(W1.L.root, FLAT_ROOMS, new Set([W1.mirror.mesh, W1.noah, ...(this.bath ? [this.bath.leaf] : [])])), ...(outside ? [new Doorways(outside, STREET_ROOMS, new Set())] : [])];
    this.cctv.setDim(1);
    this.cctv.start((dt, tt) => this.frame(dt, tt));
    audio.tvsOut = [0]; // the whole floor has no power
    this.ambience = audio.startGameAmbience();
    this.ambience.setTension(this.st.flags.noahDone ? 0.15 : 0.3);
  }

  /** Starts the story beats; call once the screen starts fading in. */
  begin(): void {
    if (this.disposed) return;
    // a finished chapter loads straight to its closing card
    if (this.st.flags.left && this.canLeave()) {
      void this.endChapter();
      return;
    }
    this.st.flags.left = false;
    // where the story stands: the objective and the required-evidence count are already up when the picture fades
    // in (2026-12-14, user request; the objective used to come 1.6 s later)
    const obj = this.currentObjective();
    if (obj) this.hud.setObjective(tr(obj));
    this.hud.pinProgress(...this.steps());
    if (!this.st.flags.arrived) {
      this.st.flags.arrived = true;
      this.addLog('arrive', false);
      // no walking and no turning until the first five lines are through (2026-12-14 four lines, walking only;
      // 2026-12-15 five lines, the view held too, user request): the player hears where they are before setting off
      this.holdStill(true);
      this.queue(async () => {
        await this.wait(1800);
        await this.radio('arrival', 5, () => this.holdStill(false));
      });
    }
    // 'click to look around' is shown on the street only, up to the building's door (approach.ts); never up here
    // (2026-12-16, user request: it used to show while the arrival lines played)
    this.hud.retireLookHint();
    this.lightLeft();
    // where the story stands: the bathroom beat waits for David and the key evidence
    this.checkNoah();
    if (!this.st.flags.photosSent) this.davidAnswers(); // else with the call below
    this.checkDavid();
    // a loaded or new game does not take the mouse by itself either: one click on the game does (like every window)
    void this.relock();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.endKeyOff();
    this.cctv.stop();
    this.cctv.setShake(0, 0);
    this.dialogue.cancel();
    this.ambience?.stop(0.8);
    this.pause?.close(false, false);
    this.panel?.close(false);
    this.inspect.dispose();
    this.phoneView?.dispose();
    this.myPhone?.dispose();
    this.glance?.os.dispose();
    this.call.dispose();
    this.choice?.cancel();
    this.davidRetry++;
    this.hud.dispose();
    this.endRoot?.remove();
    this.body?.dispose();
    this.player.dispose();
    this.cctv.detachCamera(this.player.camera);
    this.dust?.dispose();
    this.world.dispose();
    this.cctv.renderer.shadowMap.enabled = false;
    document.getElementById('app')!.classList.remove('is-playing');
    this.unsubSettings();
    document.removeEventListener('pointerlockchange', this.onLockChange);
    this.stage.removeEventListener('mousedown', this.onStageDown);
    input.remove(this);
  }

  /**
   * Three.js builds a shader and uploads a texture the first time an object
   * is drawn. Without this, turning toward something new (another door, the
   * bedroom) stalls a frame while that happens. Here everything is drawn
   * once, culling off and every hidden thing shown, while the screen is black.
   */
  private prewarm(): void {
    const r = this.cctv.renderer;
    const scene = this.world.scene;
    const culled: THREE.Object3D[] = [];
    scene.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (mat) {
        for (const m of Array.isArray(mat) ? mat : [mat]) {
          for (const v of Object.values(m)) if (v instanceof THREE.Texture) r.initTexture(v);
        }
      }
      if (o.frustumCulled) {
        o.frustumCulled = false;
        culled.push(o);
      }
    });
    const noah = this.world.noah;
    noah.visible = true;
    // also the light states the story switches between (flashlight off, dim)
    this.cctv.render(scene, this.player.camera, 0, 0);
    noah.visible = false;
    culled.forEach((o) => (o.frustumCulled = true));
    this.inspect.prewarm(Object.values(this.world.models));
  }

  /** Shadows stay on at every quality (walls must stop the flashlight); a change redraws the corridor tubes' shadow maps. */
  private applyQuality(): void {
    this.cctv.renderer.shadowMap.enabled = true;
    this.world.flashlight.castShadow = true;
    for (const l of this.world.staticShadows) l.shadow.needsUpdate = true;
  }

  // ================================================================ frame

  private frame(dt: number, _t: number): void {
    // paused, the whole game stands still: no time, no events, no lights or animation; the last picture stays
    if (this.mode === 'pause') {
      // paused, the player takes no input at all: no look turning the still picture, no key left held
      this.player.suspend();
      this.cctv.renderStill(this.world.scene, this.player.camera, this.gameTime);
      return;
    }
    this.gameTime += dt;
    const t = this.gameTime;
    this.lastT = t;
    if (this.waiters.length) {
      const due = this.waiters.filter((w) => w.at <= t);
      this.waiters = this.waiters.filter((w) => w.at > t);
      due.forEach((w) => w.done());
    }
    if (this.mode !== 'end') this.playTime += dt;
    this.player.enabled = this.mode === 'play' || this.mode === 'event';
    // the dock stays up through lines, windows (inventory, case file) and examining things; it goes only while a
    // phone is in hand (and in the ending; a paused frame returns before this, the pause menu covering the game)
    const dock = !this.phoneUp() && this.mode !== 'end' ? (this.hasItem('my_phone') ? 2 : 1) : 0;
    if (dock !== this.dockState) {
      this.dockState = dock;
      this.hud.setDock(dock > 0, dock === 2);
    }
    this.player.update(dt);
    this.body?.setTorch(this.hasItem('flashlight'), this.flashOn, !!this.myPhone || !!this.glance);
    this.body?.update(dt);
    weather(dt, null); // up here his coat only dries
    this.inspect.update(dt);
    this.inboxCheckIn -= dt;
    if (this.inboxCheckIn <= 0) {
      this.inboxCheckIn = 0.5;
      this.checkInbox();
    }
    this.world.fridge.update(dt);
    this.updateGear(dt);
    this.updatePhotoNudge(dt);
    this.updatePhotoGuide();
    this.updateGlance();
    this.updateLights(dt, t);
    this.dust?.update(dt, this.player.camera, this.world.flashlight, this.world.flashlight.intensity / 22, this.cctv.renderer);
    for (const f of this.world.animate) f(dt);
    // the street outside the bedroom window keeps the game clock (night, dawn, a grey morning)
    this.world.outside.setMinutes(4 * 60 + 38 + this.playTime / 60);
    this.updateFocus();
    this.checkTriggers();
    this.checkMirror(dt);
    this.checkBath(dt);
    this.checkFollow();
    this.checkMom(dt);
    this.runQueue();
    // slight handheld sway in the post pass, stronger when the scene dims
    const sway = 0.0006 + (1 - this.sceneLevel) * 0.0012;
    this.cctv.setShake(Math.sin(t * 0.7) * sway, Math.cos(t * 0.53) * sway);
    if (this.inspect.showsModel) this.inspect.renderModel(t, dt);
    else this.draw(t, dt);
  }

  private doorways: Doorways[] = [];
  /** The room as Aaron sees it. */
  private draw(t: number, dt: number): void {
    for (const d of this.doorways) d.update(this.player.camera);
    this.cctv.render(this.world.scene, this.player.camera, t, dt);
  }

  private updateLights(dt: number, t: number): void {
    this.sceneLevel += (this.sceneLevelTarget - this.sceneLevel) * Math.min(1, dt * 3);
    for (const l of this.world.lights) {
      if (l.unstable && t > l.next) {
        l.until = t + 0.08 + Math.random() * 0.4;
        l.dip = Math.random() < 0.25 ? 0.05 : 0.35 + Math.random() * 0.4;
        l.next = t + (this.noahArmed ? 1.5 + Math.random() * 3 : 5 + Math.random() * 12);
        if (this.isNear(l.light.position, 6)) audio.zap(0.6);
      }
      let k = 1;
      if (t < l.until) k = Math.random() < 0.5 ? l.dip : 1;
      l.level += (k - l.level) * Math.min(1, dt * 30);
      const v = l.level * this.sceneLevel;
      l.light.intensity = l.base * v;
      if (l.tube) l.tube.emissiveIntensity = (l.tubeBase ?? 1) * v;
    }
    const fl = this.world.flashlight;
    const b = this.st.gear.flashlight.battery;
    // weaker as the cell runs down; nearly flat, the filament breathes slowly (no strobing)
    const breathe = b < GEAR.critical ? 0.9 + 0.1 * Math.sin(t * 1.3) : 1;
    fl.intensity = this.flashOn && (this.body?.beam ?? true) ? 22 * (0.35 + 0.65 * this.sceneLevel) * beamLevel(b) * breathe : 0;
    fl.shadow.autoUpdate = fl.intensity > 0; // switched off, it throws no shadow to draw
    fl.color.setHex(b < GEAR.low ? 0xeedcbc : 0xf1ead8);
  }

  private isNear(p: THREE.Vector3, d: number): boolean {
    return Math.hypot(p.x - this.player.pos.x, p.z - this.player.pos.y) < d;
  }

  // ================================================================ interaction

  private buildInteractables(): void {
    const A = this.world.anchors;
    const add = (it: Interactable) => {
      this.interactables.push(it);
      this.byHit.set(it.hit, it);
    };
    // things that only give a thought give it once; what does something (the fridge's doors, switches, the stairs) stays
    const seen = (id: string) => () => this.st.examined.includes(id);
    for (const ev of EVIDENCE) {
      const hit = A[ev.id];
      if (!hit) continue;
      // the phone is used in the world (see openPhone), not examined as a card
      const kind = EVIDENCE_KIND[ev.id];
      if (!kind) console.error(`[ch01] evidence "${ev.id}" has no interaction kind in EVIDENCE_KIND`);
      if (ev.id === 'phone') add({ id: 'phone', name: ev.name, hit, kind: kind ?? 'check', onUse: () => (this.momRinging ? this.lookAtMom() : void this.openPhone()) });
      else add({ id: ev.id, name: ev.name, hit, kind: kind ?? 'investigate', onUse: () => void this.examineEvidence(ev.id) });
    }
    for (const id of ['door305', 'door306', 'door308']) {
      add({ id, name: OBSERVATIONS[id].name, hit: A[id], kind: 'check', done: seen(id), onUse: () => void this.lockedDoor(id) });
    }
    add({ id: 'stairs', name: OBSERVATIONS.stairs.name, hit: A.stairs, kind: 'check', onUse: () => void this.useStairs() });
    for (const id of ['window', 'mirror', 'tv', 'bed', 'tub', 'microwave', 'blood_hall', 'blood_kitchen']) {
      add({ id, name: OBSERVATIONS[id].name, hit: A[id], kind: 'investigate', done: seen(id), onUse: () => void this.observe(id) });
    }
    // the flat has no power: the switches flip and nothing lights; the breaker panel shows why
    for (const id of Object.keys(SWITCHES)) {
      if (A[id]) add({ id, name: SWITCHES[id].name, hit: A[id], kind: 'check', onUse: () => this.flipSwitch(id) });
    }
    add({ id: 'breaker', name: OBSERVATIONS.breaker.name, hit: A.breaker, kind: 'investigate', done: seen('breaker'), onUse: () => void this.checkBreaker() });
    add({ id: 'fridge', name: OBSERVATIONS.fridge.name, hit: A.fridge, kind: 'investigate', onUse: () => void this.useFridge() });
    // the doors themselves open and close it too: swung open, they stand outside the fridge's ray box
    const fridgeIt = this.byHit.get(A.fridge)!;
    for (const d of this.world.fridge.doors()) this.byHit.set(d, fridgeIt);
    // spare flashlight batteries: equipment, taken straight into gear (not evidence, not the inventory list)
    for (const id of Object.keys(this.world.spares)) {
      if (this.st.gear.picked.includes(id)) this.world.spares[id].visible = false;
      add({ id, name: { ko: '예비 건전지', en: 'Spare battery' }, hit: A[id], kind: 'pickup', enabled: () => !this.st.gear.picked.includes(id), onUse: () => this.pickSpare(id) });
    }
    // food inside the fridge: only reachable while the doors are open (the closed doors block the ray).
    // Only the items listed in FRIDGE_ITEMS can be looked at; the egg tray is scenery (2026-12-14).
    for (const it of this.world.fridge.items) {
      if (!FRIDGE_ITEMS[it.id]) continue;
      add({ id: `fridge_${it.id}`, name: FRIDGE_ITEMS[it.id].name, hit: it.mesh, kind: 'examine', done: seen(`fridge_${it.id}`), onUse: () => void this.inspectFridgeItem(it) });
    }
    // everything solid and shown blocks the ray; decals, tape and hidden stand-ins (code-built
    // fallbacks under a hidden group, e.g. the code fridge once the Blender one loads) do not
    const shown = (o: THREE.Object3D): boolean => {
      for (let n: THREE.Object3D | null = o; n; n = n.parent) if (!n.visible) return false;
      return true;
    };
    this.world.L.root.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const m = o as THREE.Mesh;
      const mat = m.material as THREE.Material;
      if (this.byHit.has(m) || (!mat.transparent && shown(m) && !m.userData.noRay)) this.rayTargets.push(m);
    });
    quickRays(this.rayTargets);
  }

  private updateFocus(): void {
    let found: Interactable | null = null;
    // while someone is talking (a call, the radio, Noah) nothing can be examined: the prompt does not show and E /
    // a click do nothing, so a conversation is never cut off by a thought about the cup. Walking and looking stay free
    if (this.mode === 'play' && !this.dialogue.talking) {
      this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.player.camera);
      this.raycaster.far = RAY_FAR;
      const hits = this.raycaster.intersectObjects(this.rayTargets, false);
      // a hit on a child mesh counts for the interactable above it (the eggs on the ITEM_eggs tray)
      const owner = (o: THREE.Object3D): Interactable | undefined => {
        for (let n: THREE.Object3D | null = o; n; n = n.parent) {
          const j = this.byHit.get(n);
          if (j) return j;
        }
        return undefined;
      };
      for (let i = 0; i < hits.length; i++) {
        const it = owner(hits[i].object);
        if (it && it.enabled && !it.enabled()) continue;
        // the fridge's ray box wraps the whole fridge, food included: look past it for a food item,
        // stopping at the first other solid thing (a closed door, a shelf in front)
        if (it?.id === 'fridge' && hits[i].object === it.hit) {
          for (const h of hits.slice(i + 1)) {
            const j = owner(h.object);
            if (j?.id.startsWith('fridge_')) { found = j; break; }
            // stop at anything solid that is not food, the fridge's own doors included (a closed door hides the food)
            if (!j || j.id === 'fridge') break;
          }
          if (found) break;
        }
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

  // ================================================================ input

  onKey(e: KeyboardEvent): boolean {
    const k = settings.get().controls.keys;
    if (this.mode === 'end') {
      // with CHAPTER 02 to go on to, ENTER is the card's continue (its own key listener); the rest still leave to the title
      if (this.onNext && (e.code === 'Enter' || e.code === 'NumpadEnter')) return true;
      if (['Enter', 'NumpadEnter', 'Space', 'Escape'].includes(e.code)) void this.finishChapter();
      return true;
    }
    // a ringing or live call takes its own keys (E answer, Q decline / end) before anything else
    if ((this.mode === 'play' || this.mode === 'event') && !e.repeat && this.call.onKey(e, k.interact)) return true;
    if (e.code === 'Escape') {
      if (this.mode === 'play' || this.mode === 'event') this.openPause();
      return true;
    }
    if (this.mode !== 'play' && this.mode !== 'event') return true;
    if (e.repeat) return e.code === k.interact || e.code === k.caseBoard;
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
      if (this.focused && !this.focused.done?.()) this.focused.onUse();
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
    if (e.code === k.phone) {
      void this.openMyPhone();
      return true;
    }
    if (e.code === 'KeyO') {
      this.hud.peekObjective();
      this.showProgress();
      return true;
    }
    return false;
  }

  private lockChanged(): void {
    if (this.disposed) return;
    const locked = this.player.locked;
    // a lock the page granted and took straight back is not the player pressing ESC:
    // no pause menu (it would stop all movement); drag-to-look from here on. A release the game made itself (a
    // window or the phone coming up right after the click) is not that (2026-12-15: it used to switch the mouse to
    // drag-only for the rest of the game)
    if (!locked && !this.expectUnlock && this.player.lockDroppedAtOnce()) {
      this.player.lockUnreliable = true;
      if (__DEMO__) tell('lock');
      this.expectUnlock = false;
      this.hud.setLookHint(this.mode === 'play');
      return;
    }
    this.hud.setLookHint(!locked && this.mode === 'play');
    if (!locked && !this.expectUnlock && (this.mode === 'play' || this.mode === 'event')) this.openPause();
    this.expectUnlock = false;
  }

  /** Release the mouse for a menu without it counting as "player pressed ESC". */
  private release(): void {
    if (this.player.locked) {
      this.expectUnlock = true;
      this.player.unlock();
    }
  }

  /**
   * Back to the game after a window (inventory, case file, a phone, the inspect view, the pause menu): the view does
   * not follow the mouse straight away (2026-12-14, user request): the hand that closed the window would turn it. The
   * next click on the game takes the mouse again (onStageDown), the hint says so.
   */
  private async relock(): Promise<void> {
    this.player.regain();
    if (!this.disposed) this.hud.setLookHint(true, true);
  }

  // ================================================================ menus

  private caseSource(): CaseSource {
    return {
      // once each (a Set), required first then optional, each group in the order it was secured
      evidence: () => {
        const defs = [...new Set(this.st.evidence)].map((id) => EVIDENCE_BY_ID.get(id)).filter((d): d is EvidenceDef => !!d);
        return [...defs.filter((d) => d.required), ...defs.filter((d) => !d.required)];
      },
      allEvidence: () => EVIDENCE,
      evidenceTotal: EVIDENCE.length,
      photo: (id) => this.st.photos[id],
      evidenceAt: (id) => this.st.evidenceAt[id] ?? LOG[id]?.time,
      related: (id) =>
        RELATED.filter((r) => r.a === id || r.b === id)
          .map((r) => ({ other: r.a === id ? r.b : r.a, why: r.why }))
          .filter((r) => this.st.evidence.includes(r.other))
          .map((r) => {
            const ev = EVIDENCE_BY_ID.get(r.other)!;
            return { id: ev.id, no: ev.no, name: ev.name, why: r.why };
          }),
      log: () => this.st.log.map((id) => LOG[id]).filter(Boolean),
      seen: () => seenThings(this.st.examined),
      radio: () => this.radioLog(),
      objective: () => this.currentObjective(),
      completed: () => this.completedObjectives(),
    };
  }

  private openCase(tab: CaseTab): void {
    this.openPanel(new CaseFile(this.stage, this.caseSource(), tab));
  }

  /** A phone is in hand: Aaron's own, or the victim's on the table. */
  private phoneUp(): boolean {
    return !!this.myPhone || this.phoneOpen;
  }

  /** Aaron's inventory: a window of its own, apart from the case file. */
  private openInventory(): void {
    this.openPanel(new Inventory(this.stage, { items: () => this.inventoryItems(), useItem: (id) => this.useItem(id) }));
  }

  /** Opens a side window (case file, inventory) over the game, which waits behind it. */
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

  // ================================================================ inventory

  /** The game clock: the call-out was 04:38; a minute played is a minute on the scene. */
  private clock(): string {
    const m = 4 * 60 + 38 + Math.floor(this.playTime / 60);
    return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }

  private hasItem(id: string): boolean {
    return this.st.inventory.some((e) => e.id === id);
  }

  private inventoryItems(): InventoryItem[] {
    const missed = this.st.calls.filter((c) => c.status === 'missed').length;
    return this.st.inventory
      .filter((e) => e.id !== 'my_phone') // the phone is its own tool (HUD button, key), never an inventory entry
      .map((e) => {
        const d = ITEMS_BY_ID.get(e.id);
        if (!d) return null;
        const it: InventoryItem = { id: d.id, name: d.name, summary: d.summary, detail: d.detail, place: d.place, at: e.at, used: e.used, usable: d.use !== null };
        if (d.use === 'flashlight') {
          const g = this.st.gear;
          const pct = batteryPct(g.flashlight.battery);
          it.state = this.flashOn ? { ko: `켜짐 · ${pct}%`, en: `On · ${pct}%` } : { ko: `꺼짐 · ${pct}%`, en: `Off · ${pct}%` };
          it.useLabel = this.flashOn ? { ko: '끄기', en: 'Turn off' } : { ko: '켜기', en: 'Turn on' };
          it.meter = pct;
          if (!this.flashOn && g.flashlight.battery <= 0) {
            it.usable = false;
            it.noUseText = { ko: '건전지가 다 됐다. 예비 건전지로 갈아 끼워야 한다.', en: 'The battery is flat. Swap in a spare.' };
          }
          if (this.swapping) it.usable = false;
        } else if (d.use === 'phone') {
          it.useLabel = { ko: '휴대폰 열기', en: 'Open phone' };
          if (missed) it.state = { ko: `부재중 전화 ${missed}통`, en: `${missed} missed` };
        } else if (d.use === 'notebook') it.useLabel = { ko: '수사 기록 펼치기', en: 'Open the case log' };
        return it;
      })
      .filter((x): x is InventoryItem => x !== null)
      .sort((a, b) => ITEMS.findIndex((i) => i.id === a.id) - ITEMS.findIndex((i) => i.id === b.id))
      .concat(cellItem(this.st.gear, this.swapping) ?? [], this.hasItem('my_phone') ? bankItem(this.st.gear, this.st.aaronPhone) : []);
  }

  /** Uses an inventory item. Returns true when the case file should close for what the item opens. */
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
      // close the inventory first, so the swap is seen in the world and on the HUD
      this.afterPanel = () => {
        void this.relock();
        void this.replaceBattery();
      };
      return true;
    }
    const d = ITEMS_BY_ID.get(id);
    const e = this.st.inventory.find((x) => x.id === id);
    if (!d || !e || !d.use) return false;
    e.used++;
    if (d.use === 'flashlight') {
      this.toggleFlashlight();
      return false;
    }
    if (d.use === 'notebook') {
      this.afterPanel = () => this.openCase('log');
      return true;
    }
    this.afterPanel = () => void this.openMyPhone();
    return true;
  }

  /**
   * The flashlight switch (F, or the inventory button). Nothing happens without the flashlight, or while a
   * battery is being swapped; a flat battery gives only a dead click.
   */
  private toggleFlashlight(): void {
    if (!this.hasItem('flashlight') || this.swapping) return;
    const f = this.st.gear.flashlight;
    if (f.on) {
      f.on = false;
      audio.flashOff();
    } else if (f.battery <= 0) {
      audio.flashDead();
      return;
    } else {
      f.on = true;
      if (!this.body) audio.flashOn(); // else it clicks once the torch is up
    }
    const e = this.st.inventory.find((x) => x.id === 'flashlight');
    if (e) e.used++;
  }

  /** Game time drains the battery while the beam is on (never when off, never while paused: frame() stops first). */
  /** Play seconds since "send the photos to David" became the objective (not saved: a reload starts it over). */
  private photoWait = 0;
  /** Game time of the second photo reminder; not saved (a load counts the 90 s again). */
  private photoRemindAt: number | null = null;

  /**
   * David's nudge (2026-12-16, user request): the player may not know the photos are meant to be sent. Once the
   * scene is surveyed (the photo objective is up), PHOTO_NUDGE_S seconds of play without sending them and David
   * texts "아직 사진 멀었어?". Once only; the flag opens the message (aaronPhoneData) and the phone buzzes for it.
   */
  private updatePhotoNudge(dt: number): void {
    const f = this.st.flags;
    if (!f.photoHint || f.photosSent || f.photoNudge) return;
    this.photoWait += dt;
    if (this.photoWait >= PHOTO_NUDGE_S) f.photoNudge = true;
  }

  /**
   * The photo guide (2026-12-20, user request). At the third scene photo (or the body's, if David needs fewer)
   * Aaron says once that he should send them; then, still unsent after PHOTO_REMIND_S of game time or on stepping
   * out of 307, the phone buzzes once and the bottom of the screen says which key opens it. Sending cancels both.
   * Flags: photoLine, photoRemind (ch01 flags, saved). The 90 s count is not saved.
   */
  private checkPhotoLine(): void {
    const f = this.st.flags;
    if (f.photoLine || f.photosSent) return;
    // the third photo (proposal approved 2026-12-20: David's 04:22 text is on the phone from the start, so the
    // line never waits for a text; David strictly needs the body's photo only, but the line keeps to the third)
    if (Object.keys(this.st.photos).length < PHOTO_LINE_AT) return;
    f.photoLine = true;
    this.queue(async () => {
      if (this.st.flags.photosSent) return;
      await this.say([{ who: 'self', text: { ko: '증거는 모았으니까, 데이비드한테 보내자.', en: "I've got the evidence. Send it to David." } }]);
    });
  }

  private updatePhotoGuide(): void {
    const f = this.st.flags;
    if (f.photosSent || f.photoRemind || !f.photoLine) {
      this.photoRemindAt = null;
      return;
    }
    if (this.photoRemindAt === null) this.photoRemindAt = this.gameTime + PHOTO_REMIND_S;
    const out = this.player.pos.x > -0.9;
    if (this.mode !== 'play' || this.runningEvent || this.dialogue.busy) return;
    if (this.gameTime < this.photoRemindAt && !out) return;
    f.photoRemind = true;
    this.photoRemindAt = null;
    if (vibrate()) audio.phoneBuzz(BUZZ_PATTERNS.message);
    this.hud.keyHint(`${t('hud.phone')} ${tr({ ko: '열기', en: 'open' })} [${keyLabel(settings.get().controls.keys.phone)}]`, 4000);
  }

  private updateGear(dt: number): void {
    const f = this.st.gear.flashlight;
    if (this.flashOn && !this.swapping && this.mode !== 'end') {
      const before = f.battery;
      f.battery = Math.max(0, f.battery - dt * GEAR.drainPerSec);
      if (before >= GEAR.low && f.battery < GEAR.low) {
        audio.batteryLow(false);
        this.hud.notice(t('gear.low'), 'log');
      } else if (before >= GEAR.critical && f.battery < GEAR.critical) {
        audio.batteryLow(true);
        this.hud.notice(t('gear.critical'), 'log');
      }
      if (f.battery <= 0) {
        f.on = false;
        audio.flashDie();
        this.hud.notice(t('gear.dead'), 'log');
        this.lightLeft();
        if (this.st.gear.spares > 0) this.hud.notice(t('gear.swapHint'), 'log');
      }
    }
    // his phone: used in the hand and in the pocket, charged by the power bank while its cable is in
    const g = this.st.gear;
    if (this.hasItem('my_phone') && this.mode !== 'end') {
      const said = phoneStep(g, this.st.aaronPhone, dt, !!this.myPhone);
      if (said) {
        if (said !== 'low') audio.chargeDone();
        this.hud.notice(t(said === 'full' ? 'gear.charged' : said === 'low' ? 'gear.phoneLow' : 'gear.bankDrained'), 'log');
      }
    }
    const show = this.hasItem('flashlight') && !this.phoneUp() && this.mode !== 'pause' && this.mode !== 'end';
    this.hud.setGear({
      spares: g.spares,
      charging: g.bank.connected,
      show,
      on: this.flashOn,
      pct: batteryPct(f.battery),
      stage: batteryStage(f.battery),
      swapping: this.swapping,
      key: settings.get().controls.keys.flashlight,
    });
  }

  /** Swaps in a spare cell (gearItems.ts). One swap at a time. */
  private async replaceBattery(): Promise<void> {
    const g = this.st.gear;
    if (this.swapping) return;
    if (g.spares <= 0) {
      audio.locked();
      this.hud.notice(t('gear.noSpare'), 'log');
      return;
    }
    this.swapping = true;
    const done = await swapCell(g, (ms) => this.wait(ms), () => this.disposed);
    this.swapping = false;
    if (!done) return;
    if (g.flashlight.on && !this.body) audio.flashOn();
    this.hud.notice(t('gear.swapped'), 'log');
  }

  /** Nearly out of light with nothing left to find up here: the one cell still in the bag (gear.ts, lastCell). */
  private lightLeft(): void {
    const g = this.st.gear;
    if (this.hasItem('flashlight') && lastCell(g, Object.keys(this.world.spares).some((id) => !g.picked.includes(id)))) this.hud.notice(t('gear.lastCell'), 'log');
  }

  /** Picks up a spare battery lying in the level. */
  private pickSpare(id: string): void {
    const g = this.st.gear;
    if (g.picked.includes(id)) return;
    g.picked.push(id);
    g.spares += 1;
    const cell = this.world.spares[id];
    if (cell) cell.visible = false;
    audio.batteryPick();
    this.hud.notice(t('gear.picked'), 'log');
  }

  // ================================================================ Aaron's phone

  private caller(id: string): Caller | undefined {
    return CALLERS[id];
  }

  private logCall(who: string, status: CallStatus, dur: number): void {
    this.st.calls.push({ who, status, at: this.clock(), dur });
  }

  /**
   * A call to Aaron's phone: it rings, the player answers or not. Answered, the lines play as the call
   * (the player may hang up early). Every outcome goes to the call history. Without the phone, nothing rings.
   */
  private async phoneCall(who: string, lines: Line[]): Promise<CallStatus> {
    const c = this.caller(who);
    if (!c || !this.hasItem('my_phone')) return 'missed';
    await this.phoneDown();
    if (this.disposed) return 'missed';
    this.stopRingBuzz = this.startRingBuzz();
    const ring = this.call.ring(c);
    this.showRingOnPhone();
    // the phone comes up at once on its incoming-call screen, answered or declined there with the mouse. There is
    // no card over the game (2026-12-14): whatever is open (the victim's phone, a close look, the case file) is put
    // away for it; under the pause menu it comes up when the game runs again.
    const autoOpened = !this.myPhone;
    if (autoOpened) void this.bringPhoneUp();
    const rang = await ring;
    this.stopRingBuzz?.();
    this.stopRingBuzz = null;
    // declined or missed: the phone that came up for the call goes back in the pocket
    if (rang !== 'answered' && autoOpened && this.myPhone) this.myPhone.close();
    if (rang !== 'answered') this.myPhone?.os?.clearCall();
    if (this.disposed) return 'missed';
    if (rang !== 'answered') {
      this.logCall(who, rang, 0);
      if (rang === 'missed') this.hud.notice(t('call.missed'), 'log');
      return rang;
    }
    return this.talk(who, lines, false, autoOpened);
  }

  /** The call itself (answered, or dialled out). */
  /** `rest`: what follows the lines on the call; the other side hangs up after it. */
  private async talk(who: string, lines: Line[], outgoing: boolean, phoneUp = false, rest?: () => Promise<void>): Promise<CallStatus> {
    const c = this.caller(who)!;
    this.call.connect(c);
    // no hanging up in the middle of the talk (2026-12-26, user request; a player had hung up on David's "check the
    // recorder" and the recorder stayed closed): the end button and Q work once the lines are over
    this.call.canEnd = false;
    // the call stays on the phone's screen (timer, controls, end button); the phone comes up if it is not out
    let ownPhone = phoneUp;
    if (!this.myPhone && (this.mode === 'play' || this.mode === 'event')) {
      void this.openMyPhone();
      ownPhone = true;
    }
    this.myPhone?.os?.showInCall(
      AARON_PHONE.contacts.find((k) => k.id === c.id) ?? c,
      c.number,
      () => this.call.seconds,
      () => this.call.end(),
      () => this.call.canEnd,
    );
    await this.say(lines);
    if (rest && !this.disposed) {
      await rest();
      if (!this.disposed) audio.phoneUi('close');
    } else this.call.canEnd = true;
    // the lines are over but the line stays open: the player hangs up (the end button, Q), as on a real phone.
    if (!rest && !this.disposed && this.call.state === 'line') {
      await new Promise<void>((done) => (this.call.onEnd = () => done()));
    }
    const dur = this.call.seconds;
    this.call.hangup();
    this.call.onEnd = () => {};
    this.myPhone?.os?.clearCall();
    if (ownPhone && this.myPhone) this.myPhone.close();
    if (this.disposed) return 'cut';
    const status: CallStatus = outgoing ? 'outgoing' : 'answered';
    this.logCall(who, status, dur);
    return status;
  }

  /** While it rings: puts away what is open and takes Aaron's phone out (its incoming-call screen comes up). */
  private async bringPhoneUp(): Promise<void> {
    for (let i = 0; i < 600 && !this.disposed && this.call.state === 'ringing' && !this.myPhone; i++) {
      if (this.mode === 'play' || this.mode === 'event') {
        await this.openMyPhone();
        return;
      }
      if (this.mode === 'end') return;
      if (this.mode !== 'pause') {
        if (this.phoneView) this.phoneView.close();
        else if (this.panel) this.panel.close();
        else if (this.mode === 'inspect') this.inspect.close(true);
      }
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  /** If Aaron's phone is out while it rings, the incoming-call screen comes up on it. */
  private showRingOnPhone(): void {
    const os = this.myPhone?.os;
    const c = this.call.caller;
    if (!os || !c || this.call.state !== 'ringing') return;
    this.call.extendRing();
    os.showIncoming(
      AARON_PHONE.contacts.find((k) => k.id === c.id),
      c.number,
      () => this.call.answer(), // the call carries on on this screen (talk() shows it)
      () => this.call.decline(),
    );
  }

  /**
   * Aaron's own phone, from his pocket (inventory, or E while it rings). The same OS as the victim's phone,
   * with his own data and layout; the game holds still behind it. Radio is not on it: radio plays by itself.
   */
  private async openMyPhone(): Promise<void> {
    if (this.myPhone || this.phoneOpen || this.disposed || !this.hasItem('my_phone')) return;
    if (this.mode !== 'play' && this.mode !== 'event') return;
    const prev = this.mode;
    this.mode = 'inspect';
    this.hud.setCrosshair(false);
    this.focused = null;
    this.release();
    this.player.releaseKeys();
    audio.inspectOpen();
    if (this.flashOn) audio.flashOff(); // into the coat
    const view = new PhoneView(this.stage, this.player, { data: AARON_PHONE, layout: AARON_LAYOUT, state: this.st.aaronPhone, variant: 'hand', hooks: this.aaronHooks() });
    this.myPhone = view;
    const glance = this.glance;
    this.glance = null;
    glance?.os.dispose();
    const done = view.run();
    if (glance) view.os?.open(glance.note.app, glance.note.app === 'messages' ? 'thread' : 'chat', glance.note.thread);
    this.showRingOnPhone();
    await done;
    this.myPhone = null;
    if (this.disposed) return;
    // a call still ringing when the phone is put away keeps ringing on the card
    this.mode = prev === 'event' || this.runningEvent ? 'event' : 'play';
    this.hud.setCrosshair(true);
    this.player.releaseKeys();
    void this.relock();
  }

  /** The ring: the phone's buzz sound while it rings. Returns a stop function. */
  private startRingBuzz(): () => void {
    return audio.phoneVibration();
  }

  /**
   * Incoming texts and messenger messages on Aaron's phone, each with its notification key. Only his phone:
   * the victim's phone is evidence and never notifies. Story flags open messages the same way the phone shows them.
   */
  private inboxKeys(): { key: string; kind: BuzzKind; from: string; text?: Tx }[] {
    const has = (n: string) => !!this.st.flags[n] || this.st.evidence.includes(n);
    const out: { key: string; kind: BuzzKind; from: string; text?: Tx }[] = [];
    const lists: [typeof AARON_PHONE.threads, BuzzKind][] = [
      [AARON_PHONE.threads, 'message'],
      [AARON_PHONE.chats, 'chat'],
    ];
    for (const [list, kind] of lists)
      for (const th of list)
        for (const m of th.msgs) if (m.from !== 'me' && !m.deleted && (!m.flag || has(m.flag))) out.push({ key: `${kind}:${th.id}:${m.day}${m.time}`, kind, from: m.from, text: m.text });
    return out;
  }

  /**
   * Notes when a message opened by a flag came in, so that a chat is in the order things happened: photos sent at 05:03
   * stood below an answer whose data says 04:58 (2027-01-02, user). One already there in a save from before this keeps
   * the time in the data, with David's answer to the photos after them.
   */
  private stampInbox(): void {
    const ph = this.st.aaronPhone;
    const at = (ph.at ??= {});
    const sent = ph.sent ?? [];
    for (const th of [...AARON_PHONE.threads, ...AARON_PHONE.chats])
      for (const m of th.msgs) {
        if (!m.flag || at[`${th.id}:${m.flag}`] || !(this.st.flags[m.flag] || this.st.evidence.includes(m.flag))) continue;
        const last = sent.filter((s) => s.thread === th.id).pop();
        const now = this.clock();
        const time = this.inboxSeeded || m.time > now ? now : m.flag === 'david' && last && last.time > m.time ? last.time : m.time;
        at[`${th.id}:${m.flag}`] = { time, n: this.inboxSeeded || m.flag === 'david' ? sent.length : 0 };
      }
  }

  /** David is writing in his chat. */
  private davidTyping = false;

  /** Every piece that had to be photographed has been (the tape is evidence, but no scene photo): nothing to wait for. */
  private allShot(): boolean {
    return EVIDENCE.every((e) => !e.required || e.id === 'recorder' || this.st.photos[e.id]);
  }

  private davidSaid: Promise<void> = Promise.resolve();

  /** David's answers still due, one after another: to what Aaron said of the photos, then to the photos. Also after a load. */
  private davidAnswers(): void {
    const f = this.st.flags;
    for (const [said, answer] of [['saidNotYet', 'davidNotYet'], ['saidWait', 'davidWait'], ['photosSent', 'photosSeen']] as const)
      if (f[said] && !f[answer] && !(answer === 'photosSeen' && f.david)) this.davidSaid = this.davidSaid.then(() => this.davidWrites(answer));
  }

  /** David writes for a moment, and his message (the flag that opens it) comes in. */
  private async davidWrites(flag: string): Promise<void> {
    if (this.st.flags[flag] || this.disposed) return;
    await this.wait(2600); // Aaron's own line is through by then
    this.davidTyping = true;
    this.myPhone?.os?.arrived('a-david');
    await this.wait(2600);
    this.davidTyping = false;
    if (this.disposed) return;
    this.st.flags[flag] = true;
    this.inboxCheckIn = 0;
    this.stampInbox();
    this.myPhone?.os?.arrived('a-david');
  }

  /** Until when (game time) the last text is on the screen. */
  private textUntil = 0;
  /** What was already on the phone when the chapter started: no buzz for those. */
  private inboxSeeded = false;

  /** A message that has just come in buzzes the phone once (Settings › Accessibility › Smartphone Vibration). */
  private checkInbox(): void {
    this.stampInbox();
    if (this.phoneView || this.phoneOpen) return; // it buzzes once he has put Nathan's phone down
    // the buzz and the words come together, and one after another: not over somebody talking or a window
    if (this.inboxSeeded && !this.myPhone && this.hasItem('my_phone') && (this.mode !== 'play' || this.dialogue.busy || this.gameTime < this.textUntil)) return;
    const keys = this.inboxKeys();
    if (!this.inboxSeeded) {
      this.inboxSeeded = true;
      markBuzzed(keys.map((k) => k.key));
      return;
    }
    if (!this.hasItem('my_phone')) return markBuzzed(keys.map((k) => k.key));
    // with the phone in his hand several at once buzz as one; in the pocket each comes with its own buzz
    const last = this.myPhone ? keys.filter((k) => claim(k.key)).pop() : keys.find((k) => claim(k.key));
    if (!last) return;
    // vibration on: the buzz sound (a sound only: the phone on screen does not shake)
    const buzzed = vibrate();
    if (buzzed) audio.phoneBuzz(BUZZ_PATTERNS[last.kind]);
    const who = AARON_PHONE.contacts.find((k) => k.id === last.from);
    const text = last.text ? tr(last.text) : '';
    const note = {
      app: last.kind === 'chat' ? ('messenger' as const) : ('messages' as const),
      thread: last.key.split(':')[1],
      from: who ? tr(who.name) : last.from,
      kind: t(last.kind === 'chat' ? 'phone.new.chat' : 'phone.new.message'),
      text,
    };
    const ms = Math.min(8000, 2600 + text.length * (/[가-힣]/.test(text) ? 65 : 35));
    if (this.myPhone) {
      this.myPhone.os?.arrived(note.thread);
      this.myPhone.os?.alert(note, ms);
      return;
    }
    // in the pocket: he holds the phone up for a moment, with the message at the top of its screen, and walks on
    // (2027-01-02, user; it was a notice at the top of the game's). The phone key meanwhile opens that chat.
    if (!this.glance) {
      if (this.flashOn) audio.flashOff(); // into the coat, as whenever the phone is up
      const os = new Smartphone(this.stage, { data: AARON_PHONE, layout: AARON_LAYOUT, state: this.st.aaronPhone, variant: 'hand', glance: true, hooks: { ...this.aaronHooks(), close: () => {} } });
      this.glance = { os, until: 0, note };
    }
    const g = this.glance;
    g.note = note;
    g.os.alert(note, ms + 4000); // it goes down with the phone
    g.until = this.gameTime + 0.9 + ms / 1000;
    this.textUntil = g.until - 0.4; // one right behind it is shown before the hand goes down
  }

  /** The phone held up for a text (checkInbox), until when, and which. */
  private glance: { os: Smartphone; until: number; note: { app: 'messages' | 'messenger'; thread: string } } | null = null;

  /** Down again when its time is over, or at once when something else needs him. */
  private updateGlance(): void {
    const g = this.glance;
    if (!g || (this.mode === 'play' && this.call.state === 'idle' && this.gameTime < g.until)) return;
    this.glance = null;
    if (this.mode !== 'play') return g.os.dispose();
    g.os.lower();
    window.setTimeout(() => g.os.dispose(), 380);
  }

  /** What the shared phone OS asks of the game, common to both phones. */
  private phoneHooks(): Omit<PhoneHooks, 'close'> {
    return {
      changed: () => {},
      clock: () => this.clock(),
      charging: () => this.st.gear.bank.connected,
      flag: (name) => !!this.st.flags[name] || this.st.evidence.includes(name),
      log: (id) => {
        if (LOG[id] && !this.st.log.includes(id)) {
          this.addLog(id);
        }
      },
      snapshot: () => this.grabFrame(480, 853),
    };
  }

  private aaronHooks(): Omit<PhoneHooks, 'close'> {
    return {
      ...this.phoneHooks(),
      dial: (contact, number) => {
        if (this.momDial && isMother(number)) {
          this.momDial();
          return true;
        }
        // calling David back is the story call (once he has the photos); anyone else does not pick up at this hour
        if (contact?.id === 'david' && this.st.flags.photosSent && !this.st.flags.david && this.call.state === 'idle' && !this.runningEvent) {
          this.myPhone?.close();
          this.queue(() => this.davidCall('out'));
          return true;
        }
        return false;
      },
      known: (number) => (isMother(number) && (this.st.flags.momText || this.momDial) ? CALLERS.mother.name : undefined),
      extraCalls: () =>
        this.st.calls.map(
          (c): CallRec => ({
            who: c.who === 'mother' ? CALLERS.mother.number : c.who, // not in his contacts
            dir: c.status === 'missed' ? 'missed' : c.status === 'declined' ? 'rejected' : c.status === 'outgoing' ? 'out' : 'in',
            day: AARON_PHONE.today,
            time: c.at,
            dur: c.dur,
          }),
        ),
      // the scene photos go to David from the messenger (his thread) or the gallery; only the send button sends them
      outbox: () => {
        const ids = Object.keys(this.st.photos).map((id) => `scene-${id}`);
        if (!ids.length) return undefined;
        const why = this.st.photos.body ? undefined : { ko: '피해자 사진이 아직 없습니다. 시신을 먼저 기록하세요.', en: 'No photo of the victim yet. Record the body first.' };
        const line = this.st.flags.photoNudge ? { ko: '늦었지. 확인해 줘.', en: 'Late, I know. Take a look.' } : { ko: '현장 사진이야. 확인해 줘.', en: 'Scene photos. Take a look.' };
        return { to: 'david', thread: 'a-david', photos: ids, done: !!this.st.flags.photosSent, why, line };
      },
      replies: (thread) =>
        thread === 'a-david' && this.st.flags.photoNudge && !this.st.flags.photosSent && !this.st.flags.saidNotYet && !this.st.flags.saidWait && !this.allShot()
          ? [
              { id: 'saidNotYet', text: { ko: '아직이야.', en: 'Not yet.' } },
              { id: 'saidWait', text: { ko: '조금만 기다려 줘.', en: 'Give me a little longer.' } },
            ]
          : [],
      replied: (_thread, id) => {
        this.st.flags[id] = true;
        this.davidAnswers();
      },
      typing: (thread) => this.davidTyping && thread === 'a-david',
      sentPhotos: (to) => {
        if (to !== 'david' || this.st.flags.photosSent) return; // once only: a second send never rings twice
        this.st.flags.photosSent = true;
        this.addLog('photosSent');
        this.setObjective();
        this.checkDavid();
      },
      extraPhotos: () =>
        Object.entries(this.st.photos).map(
          ([id, src]): Photo => ({
            id: `scene-${id}`,
            src,
            album: { ko: '307호 현장', en: 'Apt. 307 scene' },
            day: AARON_PHONE.today,
            time: this.st.evidenceAt[id] ?? LOG[id]?.time ?? '04:40',
            caption: EVIDENCE_BY_ID.get(id)?.name ?? { ko: '현장 사진', en: 'Scene photo' },
            detail: EVIDENCE_BY_ID.get(id)?.summary,
          }),
        ),
    };
  }

  /**
   * Radio: plays by itself over the investigation (the player keeps moving), through the radio filter,
   * and is kept for the case file's radio tab. A separate channel from the phone: never in its apps.
   */
  /** Plays a radio exchange; `after(n)` runs once its first `n` lines are through (the rest carries on). */
  private async radio(id: string, n = 0, after?: () => void): Promise<void> {
    const lines = RADIO[id];
    if (!lines) {
      after?.();
      return;
    }
    await this.phoneDown();
    if (!this.st.radio.some((r) => r.id === id)) {
      this.st.radio.push({ id, at: this.clock() });
    }
    if (n > 0 && after) {
      // cut off (another line took over), what waits on the first lines still happens and the rest is not
      // forced back over what replaced it
      const heard = await this.say(lines.slice(0, n));
      after();
      if (heard) await this.say(lines.slice(n));
    } else await this.say(lines);
  }

  /** The case file's radio & call log: radio heard, and calls had to the end, with what both sides said. */
  private radioLog(): RadioEntry[] {
    const scripts = LINES as Record<string, Line[]>;
    const entry = (at: string, lines: Line[]): RadioEntry => ({ at, lines: lines.filter((l) => l.who !== 'self').map((l) => ({ name: l.name, text: l.text })) });
    const radio = this.st.radio.filter((r) => RADIO[r.id]).map((r) => entry(r.at, RADIO[r.id]));
    const calls = this.st.calls.filter((c) => c.script && scripts[c.script]).map((c) => entry(c.at, scripts[c.script!]));
    // stable: radio and calls in the order they happened (same minute: as they came)
    return [...radio, ...calls].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  }

  /** Waits `ms` of game time: a pause holds it. */
  private wait(ms: number): Promise<void> {
    return new Promise((done) => this.waiters.push({ at: this.gameTime + ms / 1000, done }));
  }

  /** Something moved from 0 to 1 over `ms` of game time. */
  private over(ms: number, set: (k: number) => void): Promise<void> {
    return over(ms, () => this.gameTime, () => this.wait(1), set, () => this.disposed);
  }

  private openPause(): void {
    if (this.pause && !this.pause.isClosed) return;
    const prev = this.mode;
    this.mode = 'pause';
    this.hud.setCrosshair(false);
    this.release();
    this.player.releaseKeys();
    this.dialogue.pause(); // radio and spoken lines stop with the game
    this.call.pause(); // a ringing phone stops counting down, a call's timer stands still
    this.stopRingBuzz?.();
    this.ambience?.duck(0.25, 0.3);
    audio.select();
    this.pause = new PauseMenu(this.stage, {
      resume: () => {
        this.pause = null;
        this.ambience?.duck(1, 0.4);
        this.call.resume();
        if (this.call.state === 'ringing' && this.stopRingBuzz) this.stopRingBuzz = this.startRingBuzz();
        this.dialogue.resume();
        this.mode = prev === 'event' ? 'event' : 'play';
        this.hud.setCrosshair(true);
        void this.relock(); // waits for a click on the game, like every window
      },
      save: (slot) => this.writeSave(slot),
      openCase: () => new CaseFile(this.stage, this.caseSource(), 'evidence'),
      openSettings: () => new SettingsPanel(this.stage, (s) => this.cctv.renderSizeFor(s)),
      toTitle: () => {
        this.pause = null;
        this.dialogue.cancel();
        this.onQuit();
      },
    });
    this.pause.open();
  }

  // ================================================================ investigation

  private async examineEvidence(id: string): Promise<void> {
    const ev = EVIDENCE_BY_ID.get(id)!;
    // the recorder waits for David's call, which sends the player to it (2026-12-14, user request)
    if (id === 'recorder' && !this.st.flags.david) {
      if (!this.dialogue.busy) void this.say(LINES.recorderWait);
      return;
    }
    // evidence already in the case file opens no window again: a short notice and back to the room
    // (the recorder still opens while its tape has not been played: that is the only thing left to do with it)
    if (this.st.evidence.includes(id) && !(id === 'recorder' && !this.st.flags.tape)) {
      const now = performance.now();
      if (now - this.alreadyAt > 1200) {
        this.alreadyAt = now;
        audio.hover();
        this.hud.notice(t('evidence.already'), 'log');
      }
      return;
    }
    const first = !this.st.examined.includes(id);
    this.markExamined(id);
    if (id === 'body' && first) await this.bodyFlash();
    // inspection style comes from INSPECT_MODE: pickup items get the turnable close-up, the rest are viewed in place
    const how = INSPECT_MODE[id];
    const model = how?.mode === 'pickup' ? this.world.models[id] : undefined;
    const fresh = !this.st.evidence.includes(id);
    await this.openInspect({
      kind: 'evidence',
      no: ev.no,
      title: tr(ev.name),
      body: tr(ev.detail),
      model,
      tilt: TILT[id],
      flip: how?.sides === 'both',
      focus: model ? undefined : { target: this.world.focus[id] ?? this.world.anchors[id].position, fov: 0 },
      action: id === 'recorder' ? (this.st.flags.tape ? null : 'play') : 'collect',
      collected: !fresh,
      onAction: () => (id === 'recorder' ? void this.playTape() : this.collect(id)),
      onOpen: () => {
        const look = FIRST_LOOK[id];
        if (first && look) void this.say(look);
      },
    });
  }

  /**
   * The victim's phone. The camera stays where the player aimed it (no turn, no zoom) and the phone screen takes over;
   * whatever is found on it goes to the case file when the phone is put away.
   */
  private async openPhone(): Promise<void> {
    if (this.phoneOpen || this.disposed) return;
    if (this.flashOn) audio.flashOff(); // into the coat
    this.phoneOpen = true;
    this.hud.hold(true); // what it brings is told once it is back on the table
    this.mode = 'inspect';
    this.hud.setCrosshair(false);
    this.focused = null;
    this.release();
    this.player.releaseKeys();
    this.markExamined('phone');
    this.secureFromPhone('phone');
    const view = new PhoneView(
      this.stage,
      this.player,
      {
        data: VICTIM_PHONE,
        layout: VICTIM_LAYOUT,
        state: this.st.phone,
        passcode: PHONE_PASSCODE,
        variant: 'table',
        hooks: {
          ...this.phoneHooks(),
          extraCalls: () => (this.st.flags.momTold ? [{ who: 'mom', dir: 'missed', day: VICTIM_PHONE.today, time: '05:04' }] : []),
          evidence: (id) => this.secureFromPhone(id),
          hasEvidence: (id) => this.st.evidence.includes(id),
        },
      },
    );
    this.phoneView = view;
    await view.run();
    this.phoneView = null;
    this.phoneOpen = false;
    if (this.disposed) return;
    this.hud.hold(false);
    if (this.phoneFound) audio.pickup();
    this.phoneFound = false;
    this.flushEvidenceTag();
    this.mode = 'play';
    this.hud.setCrosshair(true);
    this.player.releaseKeys();
    void this.relock();
  }

  /** Something was found on his phone: the sound of it waits until the phone is down. */
  private phoneFound = false;

  /** Until Nathan's phone is back on the table, and a moment more: nothing rings or speaks behind it. */
  private async phoneDown(): Promise<void> {
    if (!this.phoneView && !this.phoneOpen) return;
    while ((this.phoneView || this.phoneOpen) && !this.disposed) await this.wait(200);
    await this.wait(1500);
  }

  /** Puts an item found on the phone into the case file, once. */
  private secureFromPhone(id: string): void {
    if (this.st.evidence.includes(id)) return;
    this.st.evidence.push(id);
    this.st.evidenceAt[id] = LOG[id]?.time ?? this.clock();
    this.phoneFound = true;
    if (LOG[id]) this.addLog(id);
    if (EVIDENCE_BY_ID.get(id)?.required) this.requiredSecured();
    this.checkDavid();
    this.evidenceTag = true;
  }

  private collect(id: string): void {
    if (this.st.evidence.includes(id)) return;
    this.st.evidence.push(id);
    this.st.evidenceAt[id] = LOG[id]?.time ?? this.clock();
    this.capturePhoto(id);
    this.checkPhotoLine();
    audio.pickup();
    this.inspect.markCollected();
    if (LOG[id]) this.addLog(id);
    if (EVIDENCE_BY_ID.get(id)?.required) this.requiredSecured();
    if (id === 'body') this.queue(async () => {
      await this.wait(9000);
      await this.radio('witness');
    });
    this.checkDavid();
    if (this.surveyDone() && !this.st.flags.photosSent && !this.st.flags.photoHint) {
      this.st.flags.photoHint = true;
      this.setObjective(); // now: send the photos to David
    }
    this.evidenceTag = true;
    // the record card replaces the inspect view; the recorder stays open for its tape
    if (id !== 'recorder') this.inspect.close(true);
  }

  /** Grabs what is on screen right now as the evidence photo (small JPEG). */
  private capturePhoto(id: string): void {
    if (this.st.photos[id]) return;
    const src = this.grabFrame(768, 432);
    if (src) this.st.photos[id] = src;
  }

  /** A JPEG of what Aaron sees right now, cropped to W×H (evidence photos, the phone camera). */
  private grabFrame(W: number, H: number): string | undefined {
    try {
      if (this.inspect.showsModel) this.inspect.renderModel(this.lastT, 0);
      else this.draw(this.lastT, 0);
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
      /* a missing photo only leaves the card without its picture */
      return undefined;
    }
  }

  /** Shows the top-right "증거기록" tag once for anything logged since the last call. */
  private flushEvidenceTag(): void {
    if (!this.evidenceTag) return;
    this.evidenceTag = false;
    this.hud.notice(t('game.evidenceAdded'), 'evidence');
  }

  /** An item in the fridge: a passing thought like the rest, no window (2027-01-02, user). Saved as examined. */
  private async inspectFridgeItem(it: FridgeItem): Promise<void> {
    this.markExamined(`fridge_${it.id}`);
    await this.say([thought(FRIDGE_ITEMS[it.id].body)]);
  }

  /** Opens or shuts the fridge doors. The first opening also gives the observation line. */
  private async useFridge(): Promise<void> {
    const open = this.world.fridge.toggle();
    audio.locked();
    if (open && !this.fridgeOpenedOnce) {
      this.fridgeOpenedOnce = true;
      this.markExamined('fridge');
      await this.say([{ who: 'self', text: OBSERVATIONS.fridge.body }]);
    }
  }

  private async observe(id: string): Promise<void> {
    const o = OBSERVATIONS[id];
    this.markExamined(id);
    // observations are just a passing thought: a subtitle, no inspect panel
    await this.say([thought(o.body)]);
  }

  /** A wall switch in the dark flat: the rocker flips over with a click (or a hum that dies); nothing lights. */
  private flipSwitch(id: string): void {
    const sw = SWITCHES[id];
    const rocker = this.world.switches[id];
    if (rocker) rocker.rotation.x = -rocker.rotation.x;
    audio.switchFlip(sw.sound);
    if (this.dialogue.busy) return;
    const first = !this.st.flags.switchTried;
    this.st.flags.switchTried = true;
    const lines: Line[] = [{ who: 'self', text: sw.line }];
    if (first) lines.unshift({ who: 'self', text: SWITCH_FIRST });
    void this.say(lines);
  }

  /** The breaker panel: the main is down. Looking is all Aaron does (no restoring power at a scene). */
  private async checkBreaker(): Promise<void> {
    audio.panelDoor();
    this.markExamined('breaker');
    if (!this.st.log.includes('power')) {
      this.addLog('power');
    }
    await this.say([thought(OBSERVATIONS.breaker.body)]);
  }

  private async lockedDoor(id: string): Promise<void> {
    this.markExamined(id);
    audio.locked();
    await this.say([{ who: 'self', text: OBSERVATIONS[id].body }]);
  }

  private async useStairs(): Promise<void> {
    // his mother first
    if (this.st.flags.noahDone && !this.st.flags.momTold) {
      audio.locked();
      this.hud.notice(tr(OBJECTIVES.mother.text));
      return;
    }
    if (!this.canLeave()) {
      audio.locked();
      const pr = this.progress();
      const lines = pr.requiredDone ? [t('prog.blocked')] : [t('prog.missing'), t('prog.blocked')];
      this.hud.showProgress(...this.steps(), lines, 'block', 6500);
      await this.say([{ who: 'self', text: OBSERVATIONS.stairs.body }]);
      return;
    }
    // Ellis's radio plays as he steps out of 307; if it has not yet (a save from
    // inside the corridor), it plays here first
    if (!this.st.flags.reported && !(await this.reportToEllis())) return;
    await this.endChapter();
  }

  /**
   * The report to Ellis, by radio only (2026-12-16, user request: no report screen). Once the scene is done and he
   * steps out of 307 into the corridor, he stops, the view turns to the stairwell door at the corridor's end, and
   * Ellis radios: how is it up there; he has seen it all and will send the rest; she is with David and passes it on.
   * True once it has played.
   */
  private async reportToEllis(): Promise<boolean> {
    if (this.st.flags.reported) return true;
    if (this.mode !== 'play' || this.reporting) return false;
    this.reporting = true;
    this.holdStill(true);
    await this.turnTo(STAIR_DOOR.x, STAIR_DOOR.y, STAIR_DOOR.z, 900);
    await this.radio('report');
    this.reporting = false;
    if (this.disposed) return false;
    this.holdStill(false);
    this.st.flags.reported = true;
    this.addLog('report');
    return true;
  }

  // ================================================================ progress lock

  private progress() {
    return chapterProgress(this.st, EVIDENCE, Object.keys(OBSERVATIONS));
  }

  /** The corner count: the required evidence, and the call to his mother as the last one (2026-12-27, user request). */
  private steps(): [number, number] {
    const { have, total } = this.progress().required;
    return [have + (this.st.flags.momTold ? 1 : 0), total + 1];
  }

  /** Leaving the scene needs every required piece of evidence, the story beat they unlock and the call to his mother. */
  private canLeave(): boolean {
    return this.progress().requiredDone && !!this.st.flags.noahDone && !!this.st.flags.momTold;
  }

  /** O key: the panel with the current count, and what it means. */
  private showProgress(): void {
    const pr = this.progress();
    const line = this.canLeave() ? t('prog.complete') : pr.requiredDone ? '' : t('prog.left').replace('{n}', String(pr.required.total - pr.required.have));
    this.hud.showProgress(...this.steps(), line ? [line] : [], this.canLeave() ? 'done' : 'info', 4500);
  }

  private requiredSecured(): void {
    const pr = this.progress();
    if (pr.requiredDone) {
      this.st.flags.requiredDone = true;
      this.hud.showProgress(...this.steps(), [t('prog.allFound')], 'done', 6000);
      this.checkNoah();
    } else this.hud.showProgress(...this.steps(), [], 'info', 3500);
  }

  /** The next story beat (the sound from the bathroom) opens once the key evidence and David's call are in. */
  private checkNoah(): void {
    const f = this.st.flags;
    if (f.noahDone || this.noahQueued || !f.david || !f.tape || !this.progress().requiredDone) return;
    this.noahQueued = true;
    this.queue(() => this.noahCue());
  }

  private markExamined(id: string): void {
    if (!this.st.examined.includes(id)) this.st.examined.push(id);
  }

  private async openInspect(req: Parameters<InspectView['open']>[0] & { onOpen?: () => void }): Promise<void> {
    this.mode = 'inspect';
    this.hud.setCrosshair(false);
    this.focused = null;
    // show the cursor so the panel's buttons can be clicked (click/drag on the view still work unlocked)
    this.release();
    const done = this.inspect.open(req);
    req.onOpen?.();
    await done;
    if (this.disposed) return;
    this.flushEvidenceTag();
    this.mode = 'play';
    this.hud.setCrosshair(true);
    this.player.releaseKeys();
    void this.relock();
  }

  private addLog(id: string, notify = true): void {
    if (this.st.log.includes(id)) return;
    this.st.log.push(id);
    if (notify) this.hud.notice(t('game.logAdded'), 'log');
  }

  // ================================================================ story beats

  private currentObjective(): Tx | null {
    const f = this.st.flags;
    if (!f.entered) return OBJECTIVES.enter.text;
    if (!f.david) return f.photosSent || !this.surveyDone() ? OBJECTIVES.survey.text : OBJECTIVES.photos.text;
    if (!f.tape) return OBJECTIVES.recorder.text;
    if (!f.noahDone) return this.progress().requiredDone ? OBJECTIVES.sound.text : OBJECTIVES.clues.text;
    if (!f.momTold && this.momRinging) return OBJECTIVES.mother.text;
    if (!f.momTold && this.momDial) return OBJECTIVES.motherDial.text;
    if (!f.left) return OBJECTIVES.leave.text;
    return null;
  }

  private completedObjectives(): Tx[] {
    const f = this.st.flags;
    const out: Tx[] = [];
    // the walk in, when it was played
    if (f.approached) out.push(OBJECTIVES.street.text, OBJECTIVES.signin.text, OBJECTIVES.climb.text);
    if (f.entered) out.push(OBJECTIVES.enter.text);
    if (f.photosSent) out.push(OBJECTIVES.photos.text);
    if (f.david) out.push(OBJECTIVES.survey.text);
    if (f.tape) out.push(OBJECTIVES.recorder.text);
    if (f.noahDone) out.push(OBJECTIVES.sound.text);
    if (f.momTold) out.push(OBJECTIVES.mother.text);
    if (f.left) out.push(OBJECTIVES.leave.text);
    return out;
  }

  private setObjective(): void {
    const o = this.currentObjective();
    if (o) this.hud.setObjective(tr(o));
  }

  /** Seconds he has been looking into the bathroom mirror, before the first time shows him somebody. */
  private mirrorLook = 0;
  private readonly toDoor = new THREE.Vector3();
  private bath: BathDoor | null = null;
  /** His steps in a row, when the last was, and on what. */
  private walked = 0;
  private lastStep = 0;
  private stepOn: Surface = 'concrete';
  /** Steps heard behind him so far, and when the next may be. */
  private followed = 0;
  private followAt = 0;

  /** The bathroom door: all but shut when he comes back from the bedroom, and it opens as he comes up to it (once). */
  private checkBath(dt: number): void {
    const b = this.bath;
    if (!b) return;
    const f = this.st.flags;
    const p = this.player.pos;
    b.update(dt, p);
    const free = this.mode === 'play' && !this.runningEvent && !this.dialogue.busy;
    if (!b.ajar) {
      if (f.bathDoor || !f.mirrorScare || !free || (this.noahQueued && !f.noahDone)) return;
      // in the bedroom, the wall between him and it
      if (p.x < -1.2 && p.y < 0.2 && this.player.forward().dot(this.toDoor.set(-8 - p.x, 0, 2.9 - p.y).normalize()) < 0.5) b.shut();
      return;
    }
    const near = Math.hypot(p.x + 8, p.y - 2.9);
    // Noah comes to this doorway: it is open for him
    if (this.noahQueued && !f.noahDone) b.swing(near > 3 && p.y < 1);
    else if (near < 2.3 && p.y > 1 && free) {
      audio.hinge(-8, 1.1, 2.6);
      b.swing();
    } else return;
    f.bathDoor = true;
  }

  /** In the corridor, now and then: he stops, and one more step comes from behind him. Nobody is there. */
  private checkFollow(): void {
    const p = this.player.pos;
    const still = this.gameTime - this.lastStep;
    if (still < 0.46 || !this.walked) return;
    const n = this.walked;
    this.walked = 0;
    if (n < 6 || this.followed >= 3 || this.gameTime < this.followAt || p.x < -0.9 || this.mode !== 'play' || this.runningEvent || this.dialogue.busy) return;
    this.followed++;
    this.followAt = this.gameTime + 40 + Math.random() * 40;
    const back = this.player.forward();
    audio.step(this.stepOn, 0.75, { x: p.x - back.x * 2, y: 0.1, z: p.y - back.z * 2 });
  }

  /**
   * The first look into the bathroom mirror (2026-12-26, user request): somebody stands behind him, in the glass only,
   * for less than a second. Once a playthrough (flag mirrorScare, saved). Not while Noah is about to come, and not in
   * the dark: with the torch off the glass shows nothing, so that is not a look yet.
   */
  private checkMirror(dt: number): void {
    const f = this.st.flags;
    if (f.mirrorScare) return;
    const p = this.player.pos;
    const at = this.world.mirror.mesh.getWorldPosition(new THREE.Vector3());
    const to = at.clone().sub(this.player.camera.position);
    const far = to.length();
    const looking =
      this.mode === 'play' && !this.runningEvent && !this.dialogue.busy && (!this.noahQueued || f.noahDone) && this.flashOn &&
      far < 1.7 && p.y < at.z - 0.3 && Math.abs(p.x - at.x) < 0.75 && to.divideScalar(far).dot(this.player.forward()) > 0.93;
    this.mirrorLook = looking ? this.mirrorLook + dt : 0;
    // long enough to see himself first
    if (this.mirrorLook < 0.55) return;
    f.mirrorScare = true;
    this.queue(() => this.mirrorScare(at));
  }

  private async mirrorScare(at: THREE.Vector3): Promise<void> {
    const other = this.world.mirror.onlyHere;
    if (!other) return;
    this.mode = 'event';
    this.holdStill(true);
    this.hud.setCrosshair(false);
    // right at his back: most of it hidden by him, its head bent in over his shoulder, on the side with more glass.
    // It comes past behind him with the sound of it, and is standing there (2027-01-02, user)
    const eye = this.player.camera.position;
    const side = eye.x >= at.x ? -1 : 1;
    const z = Math.max(1.2, eye.z - 0.62);
    const stand = eye.x + side * BEHIND;
    other.position.set(stand - side * 1.3, 1.03, z);
    other.scale.x = side; // the neck bends toward him
    this.ambience?.duck(0.1, 0.12); // the room holds its breath
    await this.wait(320);
    other.userData.on = true;
    audio.swish(-side);
    await this.over(230, (k) => (other.position.x = stand - side * 1.3 * (1 - k) ** 2));
    await this.wait(720);
    this.cctv.glitch(1.1, 200);
    await this.wait(70);
    other.userData.on = false;
    this.ambience?.duck(1, 2.5);
    await this.wait(250);
    if (this.disposed) return;
    this.holdStill(false);
    this.mode = 'play';
    this.hud.setCrosshair(true);
  }

  private checkTriggers(): void {
    const p = this.player.pos;
    if (!this.st.flags.entered && p.x < -1.45 && p.y > 0.9 && p.y < 7) {
      this.st.flags.entered = true;
      this.addLog('enter');
      this.setObjective();
      void this.say(LINES.enter);
    }
    // out of 307 into the corridor with the scene done, Ellis radios (once), 2 s of game time after stepping out
    // (2026-12-20). Back inside 307 before then cancels it; out again counts from 0. Game time stands still while
    // paused, so the pause menu holds the count. Not saved: a load before the radio counts again on the next exit.
    const outside = p.x > -0.9;
    if (!outside || this.st.flags.reported || !this.canLeave()) this.reportAt = null;
    else if (this.reportAt === null) this.reportAt = this.gameTime + 2;
    if (this.reportAt !== null && this.gameTime >= this.reportAt && !this.st.flags.reported && !this.reportQueued && this.mode === 'play' && !this.runningEvent && !this.dialogue.busy) {
      this.reportAt = null;
      this.reportQueued = true;
      this.queue(async () => {
        await this.reportToEllis();
        this.reportQueued = false;
      });
    }
    if (this.noahArmed && this.mode === 'play' && !this.runningEvent) {
      const eye = this.player.camera.position;
      const to = new THREE.Vector3(NOAH_SPOT.x, 1.45, NOAH_SPOT.z).sub(eye);
      const dist = to.length();
      // final (widened) coordinates: the living room runs west to the bathroom wall (x -8.07); before 2026-12-14
      // this said -5.95 (the pre-widening edge), so the 2 m strip in front of the bathroom door and the bathroom
      // itself never fired it: a player who walked to the sound found nothing
      const inLiving = p.x > -8.07 && p.x < -1.3 && p.y > 1.1 && p.y < 6.9;
      // or already in the bathroom doorway / inside (bathroom x -10.13 .. -8.07, z 1.07 .. 3.53)
      const inBath = p.x > -10.13 && p.x <= -8.07 && p.y > 1.07 && p.y < 3.53;
      if ((inLiving || inBath) && dist < 6.5 && to.normalize().dot(this.player.forward()) > 0.9) {
        this.noahArmed = false;
        this.queue(() => this.noahEvent());
      }
      // a drip now and then while it waits
      if (performance.now() > this.dripTimer) {
        this.dripTimer = performance.now() + 3500 + Math.random() * 4000;
        if (this.isNear(NOAH_SPOT, 8)) audio.drip();
      }
    }
  }

  /** Enough of the scene seen to send it to David (the victim and three more pieces). */
  private surveyDone(): boolean {
    const ev = this.st.evidence;
    return ev.includes('body') && ev.length >= 4;
  }

  private checkDavid(): void {
    const f = this.st.flags;
    // David calls only once the scene photos were sent (opening or having them is not enough); the flag is saved,
    // davidQueued is not, so after a reload an unfinished call is queued again, a finished one never
    if (f.david || f.davidQueued || !f.photosSent) return;
    f.davidQueued = true;
    this.davidAnswers();
    this.queue(async () => {
      while (!f.photosSeen && !this.disposed) await this.wait(200);
      await this.wait(6000); // he looks at them first
      await this.davidCall();
    });
  }

  private queue(fn: () => Promise<void>): void {
    this.pending.push(fn);
  }

  /** Story events wait until the player is free (not inspecting, not in a menu). */
  private runQueue(): void {
    if (this.runningEvent || !this.pending.length || this.mode !== 'play' || this.dialogue.busy) return;
    const fn = this.pending.shift()!;
    this.runningEvent = true;
    void fn().finally(() => {
      this.runningEvent = false;
      // the phone put away while the event was still running left 'event' behind (a missed call does this): with the
      // event over, the player is free again, or every later story event would wait forever
      if (this.mode === 'event' && !this.disposed) {
        this.mode = 'play';
        this.hud.setCrosshair(true);
      }
    });
  }

  /** True when every line was heard; false when something else took over the subtitles (or they were cancelled). */
  private say(lines: Line[]): Promise<boolean> {
    return this.dialogue.play(lines);
  }

  private async bodyFlash(): Promise<void> {
    this.mode = 'event';
    this.hud.setCrosshair(false);
    this.ambience?.setTension(0.8);
    audio.stinger(1);
    this.cctv.glitch(1.4, 520);
    this.cctv.setDimNow(0.35);
    await this.wait(160);
    this.cctv.setDim(1);
    audio.glitch(1);
    await this.wait(420);
    this.cctv.glitch(0.9, 260);
    this.mode = 'play';
    void this.say(LINES.bodyFlash).then(() => this.ambience?.setTension(0.35));
  }

  /**
   * David calls Aaron's phone. Answer and hear him out, and the story moves on (he cannot be hung up on
   * midway). Miss or decline it, and he calls again a little later; the player can also call him back from the phone's history.
   * mode 'in': he calls (after a short pause), 'retry': he calls again, 'out': Aaron calls him back.
   */
  private async davidCall(mode: 'in' | 'retry' | 'out' = 'in'): Promise<void> {
    if (this.st.flags.david || this.disposed) return;
    this.davidRetry++;
    const script = this.st.flags.tape ? 'davidCallAfterTape' : 'davidCall';
    const lines = LINES[script];
    let res: CallStatus;
    if (mode === 'out') {
      // the ringback tone on Aaron's end until David picks up
      void this.openMyPhone();
      this.myPhone?.os?.showCalling(AARON_PHONE.contacts.find((k) => k.id === 'david'), CALLERS.david.number);
      const stopTone = audio.ringback();
      await this.wait(3400);
      stopTone();
      res = await this.talk('david', lines, true, true);
    } else {
      await this.wait(mode === 'in' ? 2200 : 400);
      res = await this.phoneCall('david', lines);
    }
    if (this.disposed) return;
    if (res !== 'answered' && res !== 'outgoing') {
      // he will try again; meanwhile the history offers to call him back
      const token = ++this.davidRetry;
      void this.wait(45000).then(() => {
        if (token === this.davidRetry && !this.disposed && !this.st.flags.david) this.queue(() => this.davidCall('retry'));
      });
      return;
    }
    // what was said goes with the call into the radio & call log
    const last = this.st.calls[this.st.calls.length - 1];
    if (last && last.who === 'david') last.script = script;
    this.st.flags.david = true;
    this.addLog('david');
    this.setObjective();
    this.checkNoah();
  }

  private async playTape(): Promise<void> {
    if (this.st.flags.tape) return;
    this.inspect.setStatus(t('inspect.playing'), true);
    // the bed runs until the tape's lines are through (stop() below, with its clunk): the hiss line, then the recording
    const stop = audio.tape(12);
    await this.say(LINES.tape);
    stop();
    this.inspect.setStatus('', false);
    this.st.flags.tape = true;
    this.collect('recorder');
    this.addLog('recorder');
    this.ambience?.setTension(0.6);
    await this.say(LINES.afterTape);
    if (this.disposed) return;
    this.inspect.close();
    this.setObjective();
    this.checkNoah();
  }

  private async noahCue(): Promise<void> {
    if (this.st.flags.noahDone) return;
    await this.wait(2500);
    // the player stops dead and listens: no walking or turning from the first drip to the end of the line
    // (2026-12-14, user request)
    this.holdStill(true);
    audio.drip();
    await this.wait(900);
    audio.drip();
    await this.say(LINES.soundCue);
    this.holdStill(false);
    this.setObjective();
    this.noahArmed = true;
    this.ambience?.setTension(0.7);
  }

  /** No walking and no turning (story beats the player must see); false gives both back. */
  private holdStill(on: boolean): void {
    this.player.canMove = !on;
    this.player.canLook = !on;
    if (on) this.player.releaseKeys();
  }

  /** Eases the view round to look at a point (yaw and pitch), over `ms` of game time. */
  private async turnTo(x: number, y: number, z: number, ms: number): Promise<void> {
    const P = this.player;
    const eye = P.camera.position;
    const yaw1 = Math.atan2(-(x - eye.x), -(z - eye.z));
    const pitch1 = Math.atan2(y - eye.y, Math.hypot(x - eye.x, z - eye.z));
    const yaw0 = P.yaw;
    const pitch0 = P.pitch;
    // the short way round
    let dy = (yaw1 - yaw0) % (Math.PI * 2);
    if (dy > Math.PI) dy -= Math.PI * 2;
    if (dy < -Math.PI) dy += Math.PI * 2;
    await this.over(ms, (k) => {
      P.yaw = yaw0 + dy * smooth(k);
      P.pitch = pitch0 + (pitch1 - pitch0) * smooth(k);
    });
  }

  private async noahEvent(): Promise<void> {
    this.mode = 'event';
    // the view is held on him until he is gone (2026-12-14, user request: the player has to see Noah)
    this.holdStill(true);
    void this.turnTo(NOAH_SPOT.x, 1.55, NOAH_SPOT.z, 700);
    this.hud.setCrosshair(false);
    this.ambience?.duck(0.25, 1.2);
    this.ambience?.setTension(1);
    this.sceneLevelTarget = 0.22;
    this.cctv.glitch(0.8, 240);
    audio.zap(1);
    await this.wait(500);
    this.world.noah.visible = true;
    // face him toward the player
    audio.stinger(0.8);
    await this.wait(1200);
    await this.say(LINES.noah);
    // gone between one flicker and the next
    this.sceneLevelTarget = 0;
    this.sceneLevel = 0.02;
    this.cctv.glitch(1.3, 360);
    audio.glitch(1);
    await this.wait(380);
    this.world.noah.visible = false;
    await this.wait(500);
    this.sceneLevelTarget = 1;
    this.ambience?.duck(1, 3);
    this.ambience?.setTension(0.2);
    this.holdStill(false);
    this.mode = 'play';
    this.hud.setCrosshair(true);
    this.st.flags.noahDone = true;
    this.addLog('noah');
    await this.say(LINES.noahGone);
    this.setObjective();
  }

  // ================================================================ Nathan's mother (motherCall.ts)

  private momScreen: RingingScreen | null = null;
  /** His phone is ringing on the table. Not saved: a load before the call lets it ring again. */
  private momRinging = false;
  private momWait = 0;
  private nextBuzz = 0;
  private choice: Choice | null = null;

  /** With Noah gone, his phone rings as Aaron comes by it on the way out (or a little later, wherever he is), until he sees to it. */
  private checkMom(dt: number): void {
    const f = this.st.flags;
    if (!f.noahDone || f.momTold || f.left || this.runningEvent && !this.momRinging) return;
    const at = this.world.anchors.phone.position;
    const p = this.player.pos;
    const far = Math.hypot(p.x - at.x, p.y - at.z);
    if (this.momRinging) {
      if (this.gameTime >= this.nextBuzz) {
        this.nextBuzz = this.gameTime + 1.6;
        audio.tableBuzz(at.x, at.y, at.z);
      }
      if (this.runningEvent || this.mode !== 'play' || this.dialogue.busy || far > 1.9) return;
      const to = new THREE.Vector3(at.x, at.y, at.z).sub(this.player.camera.position).normalize();
      if (to.dot(this.player.forward()) > 0.8) this.lookAtMom();
      return;
    }
    if (this.mode !== 'play' || this.dialogue.busy) return;
    this.momWait += dt;
    if (this.momWait < 2.5 || (far > 3.2 && this.momWait < 12)) return;
    this.momRinging = true;
    this.nextBuzz = 0;
    this.momScreen?.show(true, this.clock());
    this.ambience?.duck(0.45, 1);
    this.setObjective();
  }

  private momQueued = false;

  private lookAtMom(): void {
    if (this.momQueued) return;
    this.momQueued = true;
    this.queue(() => this.motherCall());
  }

  private async motherCall(): Promise<void> {
    const at = this.world.anchors.phone.position;
    const cam = this.player.camera;
    const zoom = async (to: number, ms: number) => {
      const from = cam.zoom;
      await this.over(ms, (k) => {
        cam.zoom = from + (to - from) * smooth(k);
        cam.updateProjectionMatrix();
      });
    };
    this.mode = 'event';
    this.holdStill(true);
    this.hud.setCrosshair(false);
    await this.turnTo(at.x, at.y, at.z, 700);
    await zoom(2.2, 900);
    await this.wait(1000);
    // close enough to read who it is; he does not take the call on it, and it stops
    this.mode = 'inspect';
    this.release();
    if (this.flashOn) audio.flashOff();
    this.hud.hold(true);
    const view = new PhoneView(this.stage, this.player, { data: VICTIM_PHONE, layout: VICTIM_LAYOUT, state: this.st.phone, passcode: PHONE_PASSCODE, variant: 'table', hooks: this.phoneHooks() });
    this.phoneView = view;
    const away = view.run();
    const mom = VICTIM_PHONE.contacts.find((c) => c.id === 'mom')!;
    view.os?.showIncoming(mom, mom.number, () => {}, () => {});
    await this.wait(3600);
    if (this.disposed) return;
    this.momRinging = false;
    this.momScreen?.show(false);
    view.os?.clearCall();
    view.close();
    await away;
    this.phoneView = null;
    this.hud.hold(false);
    this.mode = 'event';
    await this.wait(900);
    await this.say(MOTHER_SEEN);
    await zoom(1, 700);
    if (this.disposed) return;
    this.st.flags.momText = true; // both texts are in his messenger from here on
    await this.say(MOTHER_TEXTS);
    await this.dialMother();
    if (this.disposed) return;
    this.myPhone?.os?.showCalling(CALLERS.mother, CALLERS.mother.number);
    const stopTone = audio.ringback();
    await this.wait(4200);
    stopTone();
    if (this.disposed) return;
    await this.talk('mother', MOTHER_CALL, true, true, () => this.motherBreaks());
    if (this.disposed) return;
    const last = this.st.calls[this.st.calls.length - 1];
    if (last?.who === 'mother') last.script = 'motherCall';
    this.st.flags.momTold = true;
    await this.wait(1200);
    this.ambience?.duck(1, 4);
    this.holdStill(false);
    this.mode = 'play';
    this.hud.setCrosshair(true);
    void this.relock();
    this.addLog('mother');
    this.setObjective();
    this.hud.showProgress(...this.steps(), [t('prog.complete')], 'done', 6500);
  }

  /** Set while Aaron's phone waits for the player to ring her. */
  private momDial: (() => void) | null = null;

  /**
   * The player rings her (2026-12-28, user request): Aaron's phone comes up on an empty keypad, and the number
   * (it is in the objective) and the green button are theirs to press. Put away without it, the phone comes up again a moment later.
   */
  private async dialMother(): Promise<void> {
    if (!this.hasItem('my_phone')) return;
    let dialled = false;
    const pressed = new Promise<void>((done) => {
      this.momDial = () => {
        dialled = true;
        this.momDial = null;
        done();
      };
    });
    this.setObjective();
    while (!dialled && !this.disposed) {
      const away = this.openMyPhone();
      this.myPhone?.os?.open('phone', 'keypad');
      requestAnimationFrame(() => this.stage.querySelector<HTMLElement>('.sp-dcall')?.focus({ preventScroll: true }));
      await Promise.race([pressed, away]);
      if (!dialled) await this.wait(1200);
    }
    this.momDial = null;
  }

  /** The silence, what she says, the one thing he says to it, and her crying until the officer is at her door. */
  private async motherBreaks(): Promise<void> {
    this.ambience?.duck(0.08, 1.5);
    const stopPot = audio.potOnStove();
    try {
      await this.wait(5200);
      // one at a time, with a breath between: her takes end on the last word
      for (const line of MOTHER_BREAKS) {
        await this.say([line]);
        await this.wait(900);
        if (this.disposed) return;
      }
      this.release();
      this.choice = new Choice(this.stage, MOTHER_CHOICE.filter((c) => c.id !== 'cake' || this.st.examined.includes('fridge_cake')));
      const pick = (await this.choice.run()) as MotherChoice | '';
      this.choice = null;
      if (this.disposed || !pick) return;
      this.st.choices[MOTHER_KEY] = pick;
      for (const line of MOTHER_REPLY[pick]) {
        await this.say([line]);
        await this.wait(700);
        if (this.disposed) return;
      }
      audio.farDoorbell();
      await this.wait(2600);
    } finally {
      stopPot();
    }
  }

  private async endChapter(): Promise<void> {
    // the one way out: nothing (stairs, a loaded save, a stale flag) skips the evidence lock
    if (!this.canLeave()) {
      this.st.flags.left = false;
      return;
    }
    this.st.flags.left = true;
    this.addLog('leave', false);
    this.mode = 'end';
    this.hud.setCrosshair(false);
    this.release();
    this.dialogue.cancel();
    this.cctv.setDim(0);
    this.ambience?.stop(2.5);
    this.ambience = null;
    audio.step('concrete', 0.7);
    await this.wait(1400);
    const pr = this.progress();
    const missed = pr.optional.total - pr.optional.have;
    this.endRoot = h('div', { class: 'ch-end' }, [
      h('div', { class: 'ch-end-label', i18n: 'end.label' }),
      h('div', { class: 'ch-end-title', i18n: 'chapter.ch01' }),
      h('div', { class: 'ch-end-rule' }),
      h('div', { class: 'ch-end-stats' }, [
        h('div', {}, [h('span', { i18n: 'end.required' }), h('b', { text: `${pr.required.have} / ${pr.required.total}` })]),
        h('div', {}, [h('span', { i18n: 'end.missed' }), h('b', { text: missed ? t('end.missedN').replace('{n}', String(missed)) : t('end.missedNone') })]),
        h('div', {}, [h('span', { i18n: 'end.time' }), h('b', { text: formatPlayTime(this.playTime) })]),
      ]),
      ...(__DEMO__ ? demoEndNodes() : [h('div', { class: 'ch-end-next', i18n: this.onNext ? 'end.nextPlay' : 'end.next' })]),
      ...(this.onNext ? [h('button', { class: 'ch-end-btn ch-end-btn--next', type: 'button', i18n: 'end.continue' })] : []),
      h('button', { class: 'ch-end-btn ch-end-btn--title', type: 'button', i18n: 'end.toTitle' }),
    ]);
    applyI18n(this.endRoot);
    this.endRoot.querySelector('.ch-end-btn--title')!.addEventListener('click', () => void this.finishChapter());
    this.endRoot.querySelector('.ch-end-btn--next')?.addEventListener('click', () => this.nextChapter());
    if (this.onNext) {
      // Enter continues (the card says so); Escape is left to the title button
      const onKey = (e: KeyboardEvent) => {
        if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
        e.preventDefault();
        window.removeEventListener('keydown', onKey);
        this.nextChapter();
      };
      window.addEventListener('keydown', onKey);
      this.endKeyOff = () => window.removeEventListener('keydown', onKey);
    }
    this.stage.append(this.endRoot);
    requestAnimationFrame(() => this.endRoot?.classList.add('is-on'));
    audio.boom();
  }

  private async finishChapter(): Promise<void> {
    if (this.disposed) return;
    this.endKeyOff();
    audio.select();
    this.onQuit();
  }

  private endKeyOff: () => void = () => {};
  /** The report to Ellis while it is up. */
  private reporting = false;
  private reportQueued = false;
  private nextStarted = false;

  /** CHAPTER 02 switched on: hand the finished state over (nothing is written to a slot here). */
  private nextChapter(): void {
    if (this.disposed || !this.onNext || this.nextStarted) return;
    this.nextStarted = true;
    this.endKeyOff();
    audio.select();
    const state = this.buildRecord(this.save.slot ?? SLOT_IDS[0], 'end').state;
    this.onNext(state, this.playTime);
  }

  // ================================================================ saving

  private buildRecord(slot: SlotId, scene?: string): SaveRecord {
    const now = Date.now();
    const p = this.player.pos;
    const state: GameState = {
      ...this.st,
      evidence: [...this.st.evidence],
      examined: [...this.st.examined],
      log: [...this.st.log],
      inventory: this.st.inventory.map((e) => ({ ...e })),
      evidenceAt: { ...this.st.evidenceAt },
      calls: this.st.calls.map((c) => ({ ...c })),
      flags: { ...this.st.flags, davidQueued: false },
      chapter: 'ch01',
      scene: scene ?? this.stageName(),
      player: { x: p.x, z: p.y, yaw: this.player.yaw, pitch: this.player.pitch },
    };
    const existing = slot === this.save.slot ? this.save : null;
    return {
      version: 3,
      slot,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      playTimeSec: this.playTime,
      state,
    };
  }

  private stageName(): string {
    const f = this.st.flags;
    if (f.left) return 'end';
    if (f.noahDone) return 'leave';
    if (f.david && f.tape) return 'noah';
    if (f.david) return 'recorder';
    if (f.entered) return 'investigate';
    return 'arrival';
  }

  /** Writes a slot. Returns whether it reached persistent storage. */
  private async writeSave(slot: SlotId, scene?: string): Promise<boolean> {
    // a pending David call that has not happened yet is re-derived on load
    const rec = this.buildRecord(slot, scene);
    if (this.st.flags.davidQueued && !this.st.flags.david) rec.state.flags.davidQueued = false;
    await putSave(rec);
    this.save = rec;
    return savesArePersistent();
  }
}
