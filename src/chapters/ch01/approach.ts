import * as THREE from 'three';
import { h, input, type Layer } from '../../core/stage';
import { t } from '../../i18n';
import { PLAY_PROFILE, type CctvView } from '../../render/cctv';
import { audio, type PlaceAmbience } from '../../systems/audio';
import { normalizeState, putSave, savesArePersistent, type GameState, type SaveRecord, type SlotId } from '../../systems/save';
import { settings } from '../../systems/settings';
import { CaseFile, type CaseSource, type CaseTab } from '../../game/caseFile';
import { Inventory } from '../../game/inventory';
import { GEAR, batteryPct, batteryStage, beamLevel } from '../../game/gear';
import type { Panel } from '../../ui/panel';
import { Dialogue, type Line } from '../../game/dialogue';
import { Hud } from '../../game/hud';
import { over } from '../../game/over';
import { PauseMenu } from '../../game/pauseMenu';
import { Player } from '../../game/player';
import { PlayerBody } from '../../game/playerBody';
import { tr, type Tx } from '../../game/text';
import type { InteractKind, Interactable, InventoryItem } from '../../game/types';
import { SettingsPanel } from '../../scenes/title/settingsPanel';
import { hideProgress, showProgress } from '../../game/loadProgress';
import { quickRays } from '../../game/quickRay';
import { warmUp } from '../../game/warmUp';
import { EVIDENCE, ITEMS, ITEMS_BY_ID, LOG, OBJECTIVES, START_ITEMS } from './data';
import { APPROACH_BUILDING, APPROACH_CLOCK, APPROACH_LINES, APPROACH_LOG, APPROACH_NOTES, LEDGER_PAGE } from './approachData';
import { weather } from '../../game/weathering';
import type { PaperSpec } from '../../game/paperView';
import { STREET_ELLIS, buildWorld, shownChain, type World, type Zone } from '../../world/world';
import { buildTenementZone } from '../../world/tenement/zone';
import { LEVELS, ENTRANCE, MAIN_X } from '../../world/tenement/plan';

type Mode = 'play' | 'panel' | 'pause' | 'event' | 'done';
type Where = 'street' | 'building';

const RAY_FAR = 2.4;

/**
 * Where each part of the walk in starts. The street is CHAPTER 02's; the lobby is the WEST TENEMENTS building
 * (world/tenement/build.ts): just inside the main door, facing north into the lobby, the guard booth's window on the
 * right (east). The design puts the lobby's spawn at z 15.5; it starts at 13.0 here so the booth window
 * (z 13.2..14.6) is the first thing beside him, before the line the guard stops him at.
 */
const START = {
  // on the pavement in front of the yard, facing the main door across it (design v2.6, 9)
  street: { x: MAIN_X, z: -7, yaw: Math.PI },
  lobby: { x: MAIN_X, z: 13.0, yaw: Math.PI },
};

/**
 * While the scene log is not signed, the lobby stops here: a line across the whole lobby just north of the booth
 * (lobby x -5.6..-22.15; the booth ends at z 15.3), so the stair and the lifts beyond are out of reach.
 */
const LOBBY_BLOCK = { minX: -22.15, maxX: -5.6, minZ: 15.4, maxZ: 15.6 };

interface Placed extends Interactable {
  where: Where;
}

/**
 * CHAPTER 01's walk in (2026-12-16, user request): from the street in front of West Tenements,
 * past the officer at the door and the scene log, up the stairwell to the third-floor door. The door hands over to
 * the CHAPTER 01 corridor, where Ellis's arrival radio plays as before.
 *
 * The street is the shared world's (world/world.ts), set as it was at 04:35: Ellis is upstairs with a witness (not
 * on the street), her car is already at the kerb, the officer faces the front door. Inside is the WEST TENEMENTS
 * building as built so far (world/tenement/build.ts, design v2.5): the 1F lobby with the guard booth, B1, and the
 * stairwell from B1 to the roof; the 1F stair door is wedged open, every other door is shut. A save made
 * here loads back to the start of the street or the lobby; nothing in CHAPTER 01's evidence or state changes, only
 * three log entries and two flags are added.
 */
export class Approach implements Layer {
  private liftLineT = 0;
  private world!: World;
  private zone!: Zone;
  private where: Where = 'street';
  private player!: Player;
  private body: PlayerBody | null = null;
  private hud!: Hud;
  private dialogue!: Dialogue;
  private ambience: PlaceAmbience | null = null;
  private st: GameState;
  private mode: Mode = 'play';
  private interactables: Placed[] = [];
  private byHit = new Map<THREE.Object3D, Placed>();
  private rayTargets: Record<Where, THREE.Object3D[]> = { street: [], building: [] };
  private raycaster = new THREE.Raycaster();
  private focused: Placed | null = null;
  private gameTime = 0;
  private waiters: { at: number; done: () => void }[] = [];
  private pending: (() => Promise<void>)[] = [];
  private runningEvent = false;
  private playTime: number;
  private pause: PauseMenu | null = null;
  private panel: { close(sound?: boolean): void } | null = null;
  private afterPanel: (() => void) | null = null;
  private note: HTMLElement | null = null;
  private noteLayer: Layer | null = null;
  private expectUnlock = false;
  private disposed = false;
  /** The guard has asked for the log once (an ESC and a second try go straight to the paper). */
  private guardAsked = false;
  private dockState = -1;
  /** Game time of the officer's last "log first", so walking into the line does not stack it. */
  private stoppedAt = -1e9;
  private unsubSettings: () => void = () => {};
  private readonly onLockChange = () => this.lockChanged();
  private readonly onStageDown = (e: MouseEvent) => {
    if ((this.mode === 'play' || this.mode === 'event') && !this.player.locked && !(e.target as HTMLElement).closest('button, .panel, .pause, .c2-note'))
      // a failed lock keeps the hint up: its own text says to drag if the click does not take (2026-12-16, user request)
      void this.player.lock();
  };

  constructor(
    private stage: HTMLElement,
    private cctv: CctvView,
    private save: SaveRecord,
    private onQuit: () => void,
    /** The third-floor door: the corridor takes over with this state. */
    private onDone: (state: GameState, playTimeSec: number) => void,
  ) {
    this.st = normalizeState(save.state);
    this.playTime = save.playTimeSec;
    for (const id of START_ITEMS) if (!this.st.inventory.some((e) => e.id === id)) this.st.inventory.push({ id, at: APPROACH_CLOCK.street, used: 0 });
  }

  private get f() {
    return this.st.flags;
  }

  // ================================================================ lifecycle

  async start(): Promise<void> {
    showProgress('merge');
    const quality = this.cctv.getQuality();
    // the shared world, with the WEST TENEMENTS building as its 'building' zone (B1, 1F and the stairwell; the 1F stair
    // door wedged open, the way up)
    this.world = buildWorld(quality, (scene, q) => buildTenementZone(scene, q, { floors: ['B1', '1F'], open: ['1F:stair'], liftsOut: APPROACH_BUILDING.liftsOut, guard: true }).zone, []);
    const Z = this.world.zones;
    // 04:35, before CHAPTER 02's 05:10: Ellis is upstairs with a witness, so she is not on the street
    Z.street.people.ellis.visible = false;
    const sc = Z.street.L.colliders;
    const ei = sc.findIndex((c) => c.minX === STREET_ELLIS.x - 0.25 && c.minZ === STREET_ELLIS.z - 0.25);
    if (ei >= 0) sc.splice(ei, 1);
    if (!this.f.signedIn) Z.building.L.colliders.push(LOBBY_BLOCK);
    // signed already (a save from after the log): the paper went back in through the slot
    else Z.building.anchors.logPaper.visible = false;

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

    // the two places in use, shown once for the GPU warm-up (the car and the station stay hidden)
    Z.street.L.root.visible = true;
    Z.building.L.root.visible = true;
    this.body = await PlayerBody.create(this.player, this.world.scene, this.world.flashlight);
    if (this.body) this.body.onBeam = () => audio.flashOn();
    await warmUp(this.world.scene, r, this.player.camera, this.world);
    hideProgress();

    this.hud = new Hud(this.stage);
    this.hud.onInventory = () => this.mode === 'play' && this.openInventory();
    this.hud.onCaseFile = () => this.mode === 'play' && this.openCase('objectives');
    this.hud.onPhone = () => this.hud.notice(tr({ ko: '이 장면에서는 휴대폰을 쓸 수 없다.', en: "The phone isn't used in this scene." }), 'log');
    this.dialogue = new Dialogue(this.hud);
    const guard = Z.building.guard;
    if (guard) guard.lips = () => this.dialogue.lips(APPROACH_LINES.officerStop[0].name);
    this.buildInteractables();
    this.enter(this.f.approachLobby ? 'building' : 'street');

    document.getElementById('app')!.classList.add('is-playing');
    this.unsubSettings = settings.subscribe(() => (this.cctv.renderer.shadowMap.enabled = true));
    document.addEventListener('pointerlockchange', this.onLockChange);
    this.stage.addEventListener('mousedown', this.onStageDown);
    input.push(this);
    this.cctv.setProfile(PLAY_PROFILE);
    this.cctv.setDimNow(0);
    this.cctv.setDim(1);
    this.cctv.start((dt) => this.frame(dt));
    audio.tvsOut = [LEVELS['3F']]; // no power up there
    this.ambience = audio.startPlaceAmbience();
    this.ambience.setTension(0.3);
    this.ambience.setPlace(this.where, 0.1);
    // dev server only: for measuring and jumping to a spot from the console (stripped from builds)
    if (import.meta.env.DEV) (window as unknown as { __krev: unknown }).__krev = { player: this.player, ch: this };
  }

  begin(): void {
    if (this.disposed) return;
    // 'click to look around' is up on the street, from the first step to the door (2026-12-16, user request: it used
    // to come on the third floor); the lobby and the third floor no longer show it
    if (this.where !== 'street') this.hud.retireLookHint();
    this.setObjective();
    if (!this.f.approachStarted) {
      this.f.approachStarted = true;
      this.addLog('approach', false);
      this.queue(() => this.timeCard());
    }
    void this.relock();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cctv.stop();
    this.cctv.setShake(0, 0);
    this.dialogue.cancel();
    this.ambience?.stop(0.8);
    this.pause?.close(false, false);
    this.panel?.close(false);
    this.closeNote(false);
    this.hud.dispose();
    this.body?.dispose();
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

  // ================================================================ places

  private enter(where: Where, at?: { x: number; z: number; yaw: number }): void {
    this.where = where;
    this.zone = this.world.show(where);
    this.player.colliders = this.zone.L.colliders;
    this.player.surfaces = this.zone.L.surfaces;
    this.player.floorAt = this.zone.floorAt;
    const s = at ?? (where === 'street' ? START.street : START.lobby);
    this.player.place(s.x, s.z, s.yaw, 0, 0);
    this.player.canMove = true;
    this.player.canLook = true;
    this.focused = null;
    this.hud?.setPrompt(null);
    this.setObjective();
  }

  private async goIn(): Promise<void> {
    if (this.mode !== 'play') return;
    this.mode = 'event';
    this.hud.setCrosshair(false);
    this.hud.retireLookHint();
    this.player.releaseKeys();
    this.cctv.setDim(0);
    audio.door(true);
    await this.wait(900);
    this.f.approachLobby = true;
    this.enter('building');
    this.ambience?.setPlace('building');
    this.cctv.renderer.compile(this.world.scene, this.player.camera);
    await this.wait(250);
    this.cctv.setDim(1);
    this.mode = 'play';
    this.hud.setCrosshair(true);
  }

  /** Back out of the main door to the street, standing on the stoop facing the road. */
  private async goOut(): Promise<void> {
    if (this.mode !== 'play') return;
    this.mode = 'event';
    this.hud.setCrosshair(false);
    this.player.releaseKeys();
    this.cctv.setDim(0);
    audio.door(true);
    await this.wait(900);
    this.f.approachLobby = false;
    this.enter('street', { x: ENTRANCE.x, z: ENTRANCE.z - 1.2, yaw: 0 });
    this.ambience?.setPlace('street');
    this.cctv.renderer.compile(this.world.scene, this.player.camera);
    await this.wait(250);
    this.cctv.setDim(1);
    this.mode = 'play';
    this.hud.setCrosshair(true);
  }

  /** The place and the time, once, as the walk in starts. */
  private async timeCard(): Promise<void> {
    const el = h('div', { class: 'c2-title' }, [h('div', { class: 'c2-title-time', text: `${APPROACH_CLOCK.street} · WEST TENEMENTS` })]);
    this.stage.append(el);
    // no walking and no turning until the card has faded out (2026-12-16, user request)
    this.player.canMove = false;
    this.player.canLook = false;
    this.player.releaseKeys();
    requestAnimationFrame(() => el.classList.add('is-on'));
    await this.wait(3200);
    el.classList.remove('is-on');
    await this.wait(1200);
    el.remove();
    if (!this.disposed) {
      this.player.canMove = true;
      this.player.canLook = true;
    }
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
    if (this.waiters.length) {
      const due = this.waiters.filter((w) => w.at <= tt);
      this.waiters = this.waiters.filter((w) => w.at > tt);
      due.forEach((w) => w.done());
    }
    if (this.mode !== 'done') this.playTime += dt;
    this.player.enabled = (this.mode === 'play' || this.mode === 'event') && !this.note;
    const dock = this.mode !== 'done' ? 1 : 0;
    if (dock !== this.dockState) {
      this.dockState = dock;
      this.hud.setDock(dock > 0, false);
    }
    this.player.update(dt);
    this.body?.setTorch(this.hasItem('flashlight'), this.st.gear.flashlight.on);
    this.body?.update(dt);
    weather(dt, this.zone.sky?.(this.player.camera.position) ?? null);
    this.updateGear(dt);
    this.zone.update(dt, tt, this.player.camera.position);
    this.updateFocus();
    this.checkTriggers();
    this.runQueue();
    this.cctv.setShake(Math.sin(tt * 0.7) * 0.0006, Math.cos(tt * 0.53) * 0.0006);
    this.cctv.render(this.world.scene, this.player.camera, tt, dt);
  }

  private updateGear(dt: number): void {
    const f = this.st.gear.flashlight;
    const has = this.hasItem('flashlight');
    if (has && f.on && this.mode !== 'done') {
      const before = f.battery;
      f.battery = Math.max(0, f.battery - dt * GEAR.drainPerSec);
      if (before >= GEAR.low && f.battery < GEAR.low) this.hud.notice(t('gear.low'), 'log');
      if (f.battery <= 0) {
        f.on = false;
        audio.flashDie();
      }
    }
    const fl = this.world.flashlight;
    fl.intensity = has && f.on && (this.body?.beam ?? true) ? 22 * beamLevel(f.battery) : 0;
    fl.shadow.autoUpdate = fl.intensity > 0; // switched off, it throws no shadow to draw
    fl.color.setHex(f.battery < GEAR.low ? 0xeedcbc : 0xf1ead8);
    const k = settings.get().controls.keys;
    this.hud.setGear({ show: has && this.mode !== 'done', on: f.on, pct: batteryPct(f.battery), stage: batteryStage(f.battery), swapping: false, key: k.flashlight.replace(/^Key/, ''), spares: this.st.gear.spares, charging: false });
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
      if (!this.body) audio.flashOn(); // else it clicks once the torch is up
    }
  }

  private checkTriggers(): void {
    if (this.mode !== 'play' || this.runningEvent || this.dialogue.busy) return;
    const p = this.player.pos;
    // walking past the officer without signing: he says so (the lobby is closed off just beyond)
    // (pos is on the ground plane: pos.y is the world z)
    if (this.where === 'building' && !this.f.signedIn && p.y > LOBBY_BLOCK.minZ - 0.35 && this.gameTime - this.stoppedAt > 6) {
      this.stoppedAt = this.gameTime;
      this.queue(() => this.say(APPROACH_LINES.officerStop).then(() => {}));
    }
  }

  // ================================================================ interaction

  private buildInteractables(): void {
    const Z = this.world.zones;
    const add = (where: Where, anchor: string, name: Tx, kind: InteractKind, onUse: () => void, enabled?: () => boolean) => {
      const hit = Z[where].anchors[anchor];
      if (!hit) {
        console.error(`[approach] no anchor "${anchor}" in ${where}`);
        return;
      }
      const it: Placed = { where, id: anchor, name, kind, hit, onUse, enabled };
      this.interactables.push(it);
      this.byHit.set(hit, it);
    };
    const noteOf = (where: Where, anchor: string, key: string, kind: InteractKind = 'check') => add(where, anchor, APPROACH_NOTES[key].name, kind, () => this.showNote(key));
    // the street
    noteOf('street', 'patrol', 'patrol', 'investigate');
    noteOf('street', 'carDoor', 'ellisCar');
    add('street', 'entrance', { ko: '건물 현관', en: 'Building entrance' }, 'use', () => void this.goIn());
    // (2026-12-22, user request) the main door opens both ways: back out to the street, on the stoop
    add('building', 'front', { ko: '정문', en: 'Main door' }, 'use', () => void this.goOut());
    // the lobby and the stairwell
    add('building', 'scene_log', APPROACH_NOTES.sceneLog.name, 'examine', () => void this.signIn());
    noteOf('building', 'boothDoor', 'boothDoor');
    noteOf('building', 'door2f', 'door2f');
    add('building', 'door3f', { ko: '3층 복도 문', en: '3rd floor door' }, 'use', () => void this.finish());
    // the building's shared things (design v2.6 7): the lifts out of order, the parcel ledger
    for (const id of Object.keys(Z.building.anchors)) {
      if (id.startsWith('liftNote:')) add('building', id, { ko: '고장 안내문', en: 'Out of order notice' }, 'examine', () => {
          // a subtitle, not the paper (2026-12-20, user request): the lift is simply broken
          this.hud.showLine('self', '', tr({ ko: '고장 났다.', en: "It's out of order." }));
          window.clearTimeout(this.liftLineT);
          this.liftLineT = window.setTimeout(() => this.hud.hideLine(), 2500);
        });
      else if (id.startsWith('liftCall:')) add('building', id, { ko: '엘리베이터 호출 버튼', en: 'Elevator call button' }, 'use', () => audio.switchFlip('dead'));
    }
    const mail = APPROACH_BUILDING.mail307;
    if (mail) add('building', 'mailbox', { ko: '307호 우편함', en: 'Mailbox 307' }, 'examine', () => void this.openPaper({ kind: 'envelope', ...mail }));
    add('building', 'parcelLedger', LEDGER_PAGE.title, 'examine', () =>
      void this.openPaper({
        kind: 'table',
        title: LEDGER_PAGE.title,
        cols: LEDGER_PAGE.cols,
        rows: APPROACH_BUILDING.ledger.map((r) => ({
          cells: [r.date, r.unit, tr(r.to), tr(r.item), ...(r.signed ? [] : [''])],
          pen: r.pen,
          scribble: r.signed ? Number(r.unit) * 31 + Number(r.date.replace('/', '')) : undefined,
        })),
      }),
    );

    for (const where of ['street', 'building'] as Where[]) {
      Z[where].L.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const mat = m.material as THREE.Material;
        if (this.byHit.has(m) || (!mat.transparent && !m.userData.noRay)) this.rayTargets[where].push(m);
      });
      quickRays(this.rayTargets[where]);
    }
  }

  private updateFocus(): void {
    let found: Placed | null = null;
    if (this.mode === 'play' && !this.dialogue.talking && !this.note) {
      this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.player.camera);
      this.raycaster.far = RAY_FAR;
      const hits = this.raycaster.intersectObjects(this.rayTargets[this.where], false);
      for (const hit of hits) {
        const it = this.byHit.get(hit.object);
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
    const n = APPROACH_NOTES[key];
    if (!this.st.examined.includes(`approach.${key}`)) this.st.examined.push(`approach.${key}`);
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

  // ================================================================ story

  /**
   * The scene log at the guard booth (2026-12-16, user request): the guard asks from behind the glass, the log comes
   * up on screen and Aaron signs it by drawing. ESC puts it back unsigned and the lobby stays closed. Signed: the
   * paper goes back in through the slot, the guard tells him the rest, the lobby opens. Looked at again, the log
   * shows his row with his signature, read only.
   */
  private async signIn(): Promise<void> {
    if (this.mode !== 'play' || this.dialogue.busy) return;
    if (this.f.signedIn) {
      await this.openLog(true);
      return;
    }
    const Z = this.world.zones.building;
    // the camera stays where it was when E was pressed: no turn up toward the guard (2026-12-16, user request)
    await this.run(async () => {
      if (!this.guardAsked) {
        await this.say(APPROACH_LINES.idAsk);
        audio.paper();
        const { showIdCard } = await import('../../game/idCard');
        await showIdCard(this.stage);
        await this.say(APPROACH_LINES.officerIn);
      }
    });
    if (this.disposed) return;
    this.guardAsked = true;
    const sig = await this.openLog(false);
    if (!sig || this.disposed) return;
    this.st.signature = { ...this.st.signature, ch01: sig };
    this.f.signedIn = true;
    const bc = Z.L.colliders;
    const bi = bc.indexOf(LOBBY_BLOCK);
    if (bi >= 0) bc.splice(bi, 1);
    this.addLog('signin');
    this.setObjective();
    await this.run(async () => {
      audio.paper();
      void this.slidePaper(Z.anchors.logPaper, 0.3);
      await this.say(APPROACH_LINES.guardAfter);
    });
  }

  /** The log on screen: to sign (resolves with the signature) or, signed, to look at (resolves null). */
  private async openLog(readOnly: boolean): Promise<string | null> {
    const prev = this.mode;
    this.mode = 'panel';
    this.hud.setCrosshair(false);
    this.hud.setPrompt(null);
    this.player.releaseKeys();
    this.release();
    audio.inspectOpen();
    const { SignLog } = await import('../../game/signLog');
    const mine = { ...APPROACH_LOG.mine, sign: readOnly && this.st.signature?.ch01 ? { img: this.st.signature.ch01 } : undefined };
    const sig = await new SignLog(this.stage, { rows: APPROACH_LOG.rows, mine, readOnly }).run();
    if (this.disposed) return null;
    this.mode = prev === 'event' ? 'event' : 'play';
    this.hud.setCrosshair(true);
    void this.relock();
    return sig;
  }

  /** A paper of the building's, up on screen to read (the lifts' notices, the parcel ledger). */
  private async openPaper(spec: PaperSpec): Promise<void> {
    if (this.mode !== 'play' || this.dialogue.busy) return;
    this.mode = 'panel';
    this.hud.setCrosshair(false);
    this.hud.setPrompt(null);
    this.player.releaseKeys();
    this.release();
    audio.inspectOpen();
    const { PaperView } = await import('../../game/paperView');
    await new PaperView(this.stage, spec).run();
    if (this.disposed) return;
    this.mode = 'play';
    this.hud.setCrosshair(true);
    void this.relock();
  }

  /** The log paper going back in through the slot (along -x: the booth is east of its window), over a moment. */
  private async slidePaper(paper: THREE.Object3D, dist: number): Promise<void> {
    const x0 = paper.position.x;
    await this.over(400, (k) => (paper.position.x = x0 - dist * k));
    paper.visible = false;
  }

  /** The third-floor door: the corridor takes over. */
  private async finish(): Promise<void> {
    if (this.mode !== 'play' || this.dialogue.busy) return;
    this.mode = 'done';
    this.hud.setCrosshair(false);
    this.hud.setPrompt(null);
    this.player.releaseKeys();
    this.release();
    audio.door();
    this.f.approached = true;
    this.f.approachLobby = false;
    this.st.player = null;
    this.st.scene = 'arrival';
    this.ambience?.stop(1.2);
    this.ambience = null;
    this.onDone(this.st, this.playTime);
  }

  // ================================================================ helpers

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
        this.player.canMove = true;
      }
    }
  }

  /** Lines with the guard in them: he looks up at Aaron while they last. */
  private async say(lines: Line[]): Promise<boolean> {
    const g = this.world.zones.building.guard;
    if (!g || !lines.some((l) => l.who === 'npc')) return this.dialogue.play(lines);
    g.look = this.player.camera.position;
    g.talk = true;
    try {
      return await this.dialogue.play(lines);
    } finally {
      g.talk = false;
    }
  }

  private wait(ms: number): Promise<void> {
    return new Promise((done) => this.waiters.push({ at: this.gameTime + ms / 1000, done }));
  }

  /** Something moved from 0 to 1 over `ms` of game time. */
  private over(ms: number, set: (k: number) => void): Promise<void> {
    return over(ms, () => this.gameTime, () => this.wait(1), set, () => this.disposed);
  }

  private queue(fn: () => Promise<void>): void {
    this.pending.push(fn);
  }

  private runQueue(): void {
    if (this.runningEvent || !this.pending.length || this.mode !== 'play' || this.dialogue.busy) return;
    const fn = this.pending.shift()!;
    this.runningEvent = true;
    void fn().finally(() => {
      this.runningEvent = false;
    });
  }

  private addLog(id: string, notify = true): void {
    if (this.st.log.includes(id)) return;
    this.st.log.push(id);
    if (notify) this.hud.notice(t('game.logAdded'), 'log');
  }

  private hasItem(id: string): boolean {
    return this.st.inventory.some((e) => e.id === id);
  }

  // ================================================================ objectives

  private currentObjective(): Tx | null {
    if (this.where === 'street') return OBJECTIVES.street.text;
    return this.f.signedIn ? OBJECTIVES.climb.text : OBJECTIVES.signin.text;
  }

  private completedObjectives(): Tx[] {
    const out: Tx[] = [];
    if (this.where === 'building') out.push(OBJECTIVES.street.text);
    if (this.f.signedIn) out.push(OBJECTIVES.signin.text);
    return out;
  }

  private setObjective(): void {
    const o = this.currentObjective();
    if (o && this.hud) this.hud.setObjective(tr(o));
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
    // the hint stays up while walking to the door, locked or not (2026-12-16, user request: it vanished once the
    // mouse was locked); it is retired at the door (goIn) and never shows in the lobby
    this.hud.setLookHint(this.mode === 'play', true);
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
    if (!this.disposed) this.hud.setLookHint(true, true);
  }

  private caseSource(): CaseSource {
    return {
      evidence: () => [],
      allEvidence: () => EVIDENCE,
      evidenceTotal: EVIDENCE.length,
      photo: () => undefined,
      evidenceAt: () => undefined,
      related: () => [],
      log: () => this.st.log.map((id) => LOG[id]).filter(Boolean),
      radio: () => [],
      objective: () => this.currentObjective(),
      completed: () => this.completedObjectives(),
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

  /** A save made on the walk in loads back to the start of the street or the lobby (whichever he was in). */
  private async writeSave(slot: SlotId): Promise<boolean> {
    const now = Date.now();
    const state: GameState = {
      ...this.st,
      examined: [...this.st.examined],
      log: [...this.st.log],
      inventory: this.st.inventory.map((e) => ({ ...e })),
      flags: { ...this.st.flags, approachLobby: this.where === 'building' },
      chapter: 'ch01',
      scene: 'approach',
      player: null,
    };
    const existing = slot === this.save.slot ? this.save : null;
    const rec: SaveRecord = { version: 3, slot, createdAt: existing?.createdAt ?? now, updatedAt: now, playTimeSec: this.playTime, state };
    await putSave(rec);
    this.save = rec;
    return savesArePersistent();
  }
}
