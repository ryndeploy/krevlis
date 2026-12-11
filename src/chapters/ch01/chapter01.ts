import * as THREE from 'three';
import { h, input, sleep, type Layer } from '../../core/stage';
import { applyI18n, t } from '../../i18n';
import { PLAY_PROFILE, type CctvView } from '../../render/cctv';
import { audio, type GameAmbience } from '../../systems/audio';
import { formatPlayTime, normalizeState, putSave, savesArePersistent, type GameState, type SaveRecord, type SlotId } from '../../systems/save';
import { settings } from '../../systems/settings';
import { CaseFile, type CaseSource, type CaseTab } from '../../game/caseFile';
import { Dialogue, type Line } from '../../game/dialogue';
import { EvidencePopup } from '../../game/evidencePopup';
import { Hud } from '../../game/hud';
import { InspectView } from '../../game/inspect';
import { PauseMenu } from '../../game/pauseMenu';
import { Player } from '../../game/player';
import { tr, type Tx } from '../../game/text';
import type { Interactable } from '../../game/types';
import { SettingsPanel } from '../../scenes/title/settingsPanel';
import { EVIDENCE, EVIDENCE_BY_ID, FIRST_LOOK, LINES, LOG, OBJECTIVES, OBSERVATIONS } from './data';
import { buildCh01, NOAH_SPOT, SPAWN, type Ch01Scene } from './scene';

type Mode = 'play' | 'inspect' | 'panel' | 'pause' | 'event' | 'end';

const RAY_FAR = 2.3;
/** How far small props are turned toward the camera when picked up. */
const TILT: Record<string, number> = { idcard: 1.15, phone: 1.15, recorder: 0.8, cups: 0.35, photo: 0.05 };

/**
 * CHAPTER 01 — THE FIRST FACE. Owns the level, the player and every
 * investigation system for the chapter, and the story beats that tie them
 * together. Leaving (title / chapter end) disposes all of it.
 */
export class Chapter01 implements Layer {
  private world!: Ch01Scene;
  private player!: Player;
  private hud!: Hud;
  private dialogue!: Dialogue;
  private inspect!: InspectView;
  private popup!: EvidencePopup;
  /** Evidence logged during the current inspect, shown as record cards once it closes. */
  private popupQueue: string[] = [];
  private lastT = 0;
  private ambience: GameAmbience | null = null;
  private sheetPull = 0;
  private sheetPullTarget = 0;
  private st: GameState;
  private mode: Mode = 'play';
  private interactables: Interactable[] = [];
  private byHit = new Map<THREE.Object3D, Interactable>();
  private rayTargets: THREE.Object3D[] = [];
  private raycaster = new THREE.Raycaster();
  private focused: Interactable | null = null;
  private flashOn = true;
  private sceneLevel = 1;
  private sceneLevelTarget = 1;
  private playTime: number;
  private pending: (() => Promise<void>)[] = [];
  private runningEvent = false;
  private noahArmed = false;
  private pause: PauseMenu | null = null;
  private panel: { close(sound?: boolean): void } | null = null;
  private expectUnlock = false;
  private disposed = false;
  private dripTimer = 0;
  private endRoot: HTMLElement | null = null;
  private unsubSettings: () => void = () => {};
  private readonly onLockChange = () => this.lockChanged();
  private readonly onStageDown = (e: MouseEvent) => {
    if (this.mode === 'play' && !this.player.locked && !(e.target as HTMLElement).closest('button, .panel, .pause, .ins-panel')) void this.player.lock();
  };

  constructor(
    private stage: HTMLElement,
    private cctv: CctvView,
    private save: SaveRecord,
    private onQuit: () => void,
  ) {
    this.st = normalizeState(save.state);
    this.playTime = save.playTimeSec;
  }

  // ================================================================ lifecycle

  async start(): Promise<void> {
    const quality = this.cctv.getQuality();
    this.world = buildCh01(quality);
    const r = this.cctv.renderer;
    r.shadowMap.enabled = quality !== 'low';
    r.shadowMap.type = THREE.PCFShadowMap;

    this.player = new Player(document.getElementById('app')!);
    this.player.colliders = this.world.L.colliders;
    this.player.surfaces = this.world.L.surfaces;
    this.player.onStep = (s, k) => audio.step(s, k);
    this.cctv.attachCamera(this.player.camera);
    this.world.scene.add(this.player.camera);
    const fl = this.world.flashlight;
    fl.position.set(0.12, -0.12, 0.05);
    fl.target.position.set(0.05, -0.05, -1);
    this.player.camera.add(fl, fl.target);

    const pose = this.st.player;
    if (pose) this.player.place(pose.x, pose.z, pose.yaw, pose.pitch);
    else this.player.place(SPAWN.x, SPAWN.z, SPAWN.yaw);

    this.hud = new Hud(this.stage);
    this.dialogue = new Dialogue(this.hud);
    this.inspect = new InspectView(this.stage, this.cctv, this.player);
    this.popup = new EvidencePopup(this.stage);
    this.buildInteractables();

    document.getElementById('app')!.classList.add('is-playing');
    this.unsubSettings = settings.subscribe(() => this.applyQuality());
    document.addEventListener('pointerlockchange', this.onLockChange);
    this.stage.addEventListener('mousedown', this.onStageDown);
    input.push(this);

    this.cctv.setProfile(PLAY_PROFILE);
    this.cctv.setDimNow(0);
    this.prewarm();
    this.cctv.setDim(1);
    this.cctv.start((dt, tt) => this.frame(dt, tt));
    this.ambience = audio.startGameAmbience();
    this.ambience.setTension(this.st.flags.noahDone ? 0.15 : 0.3);
  }

  /** Starts the story beats; call once the screen starts fading in. */
  begin(): void {
    if (this.disposed) return;
    // a finished chapter loads straight to its closing card
    if (this.st.flags.left) {
      void this.endChapter();
      return;
    }
    // where the story stands
    const obj = this.currentObjective();
    if (obj) window.setTimeout(() => !this.disposed && this.hud.setObjective(tr(obj)), 1600);
    if (!this.st.flags.arrived) {
      this.st.flags.arrived = true;
      this.addLog('arrive', false);
      this.queue(async () => {
        await sleep(1800);
        await this.say(LINES.arrivalRadio);
      });
    } else if (this.st.flags.david && this.st.flags.tape && !this.st.flags.noahDone) {
      this.queue(() => this.noahCue());
    }
    this.checkDavid();
    this.hud.setLookHint(true);
    void this.player.lock().then((ok) => !this.disposed && this.hud.setLookHint(!ok));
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
    this.inspect.dispose();
    this.popup.dispose();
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

  private applyQuality(): void {
    const q = settings.get().graphics.quality;
    this.cctv.renderer.shadowMap.enabled = q !== 'low';
    this.world.flashlight.castShadow = q !== 'low';
  }

  // ================================================================ frame

  private frame(dt: number, t: number): void {
    this.lastT = t;
    if (this.mode !== 'pause' && this.mode !== 'end') this.playTime += dt;
    this.player.enabled = this.mode === 'play' || this.mode === 'event';
    this.player.update(dt);
    this.inspect.update(dt);
    this.updateLights(dt, t);
    this.updateSheet(dt);
    this.updateFocus();
    this.checkTriggers();
    this.runQueue();
    // slight handheld sway in the post pass, stronger when the scene dims
    const sway = 0.0006 + (1 - this.sceneLevel) * 0.0012;
    this.cctv.setShake(Math.sin(t * 0.7) * sway, Math.cos(t * 0.53) * sway);
    if (this.inspect.showsModel) this.inspect.renderModel(t, dt);
    else this.cctv.render(this.world.scene, this.player.camera, t, dt);
  }

  private updateSheet(dt: number): void {
    if (this.sheetPull === this.sheetPullTarget) return;
    const step = dt / 0.7;
    this.sheetPull = this.sheetPullTarget > this.sheetPull ? Math.min(this.sheetPullTarget, this.sheetPull + step) : Math.max(this.sheetPullTarget, this.sheetPull - step);
    const k = this.sheetPull * this.sheetPull * (3 - 2 * this.sheetPull);
    this.world.victim.setPull(k);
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
    fl.intensity = this.flashOn ? 22 * (0.35 + 0.65 * this.sceneLevel) : 0;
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
    for (const ev of EVIDENCE) {
      const hit = A[ev.id];
      if (!hit) continue;
      add({ id: ev.id, name: ev.name, hit, onUse: () => void this.examineEvidence(ev.id) });
    }
    for (const id of ['door305', 'door306', 'door308']) {
      add({ id, name: OBSERVATIONS[id].name, hit: A[id], verb: 'check', onUse: () => void this.lockedDoor(id) });
    }
    add({ id: 'stairs', name: OBSERVATIONS.stairs.name, hit: A.stairs, verb: 'check', onUse: () => void this.useStairs() });
    for (const id of ['window', 'mirror', 'tv', 'fridge', 'bed', 'tub']) {
      add({ id, name: OBSERVATIONS[id].name, hit: A[id], onUse: () => void this.observe(id) });
    }
    // everything solid blocks the ray; decals and tape do not
    this.world.L.root.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const m = o as THREE.Mesh;
      const mat = m.material as THREE.Material;
      if (this.byHit.has(m) || (!mat.transparent && m.visible && !m.userData.noRay)) this.rayTargets.push(m);
    });
  }

  private updateFocus(): void {
    let found: Interactable | null = null;
    if (this.mode === 'play') {
      this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.player.camera);
      this.raycaster.far = RAY_FAR;
      const hits = this.raycaster.intersectObjects(this.rayTargets, false);
      for (const hit of hits) {
        const it = this.byHit.get(hit.object);
        if (it && it.enabled && !it.enabled()) continue;
        if (it) found = it;
        break;
      }
    }
    if (found !== this.focused) {
      this.focused = found;
      this.hud.setPrompt(found ? (found.verb ?? 'examine') : null, found ? tr(found.name) : '');
    }
  }

  // ================================================================ input

  onKey(e: KeyboardEvent): boolean {
    const k = settings.get().controls.keys;
    if (this.mode === 'end') {
      if (['Enter', 'NumpadEnter', 'Space', 'Escape'].includes(e.code)) void this.finishChapter();
      return true;
    }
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
      this.flashOn = !this.flashOn;
      audio.click();
      return true;
    }
    if (this.mode === 'event') return e.code === k.interact || e.code === k.caseBoard || e.code === k.notebook;
    if (e.code === k.interact) {
      if (this.focused) this.focused.onUse();
      return true;
    }
    if (e.code === k.caseBoard) {
      this.openCase('evidence');
      return true;
    }
    if (e.code === k.notebook) {
      this.openCase('log');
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

  private async relock(): Promise<void> {
    this.player.releaseKeys();
    const ok = await this.player.lock();
    if (!this.disposed) this.hud.setLookHint(!ok && this.mode === 'play');
  }

  // ================================================================ menus

  private caseSource(): CaseSource {
    return {
      evidence: () => this.st.evidence.map((id) => EVIDENCE_BY_ID.get(id)!).filter(Boolean),
      evidenceTotal: EVIDENCE.length,
      photo: (id) => this.st.photos[id],
      log: () => this.st.log.map((id) => LOG[id]).filter(Boolean),
      objective: () => this.currentObjective(),
      completed: () => this.completedObjectives(),
    };
  }

  private openCase(tab: CaseTab): void {
    const prev = this.mode;
    this.mode = 'panel';
    this.hud.setCrosshair(false);
    this.release();
    const p = new CaseFile(this.stage, this.caseSource(), tab);
    audio.inspectOpen();
    this.panel = p;
    p.onClose = () => {
      this.panel = null;
      this.mode = prev === 'event' ? 'event' : 'play';
      this.hud.setCrosshair(true);
      void this.relock();
    };
    p.open();
  }

  private openPause(): void {
    if (this.pause && !this.pause.isClosed) return;
    const prev = this.mode;
    this.mode = 'pause';
    this.hud.setCrosshair(false);
    this.release();
    audio.select();
    this.pause = new PauseMenu(this.stage, {
      resume: () => {
        this.pause = null;
        this.mode = prev === 'event' ? 'event' : 'play';
        this.hud.setCrosshair(true);
        void this.relock();
      },
      save: (slot) => this.writeSave(slot, false),
      openCase: () => new CaseFile(this.stage, this.caseSource(), 'evidence'),
      openSettings: () => new SettingsPanel(this.stage, (s) => this.cctv.renderSizeFor(s)),
      toTitle: () => {
        this.pause = null;
        this.onQuit();
      },
    });
    this.pause.open();
  }

  // ================================================================ investigation

  private async examineEvidence(id: string): Promise<void> {
    const ev = EVIDENCE_BY_ID.get(id)!;
    const first = !this.st.examined.includes(id);
    this.markExamined(id);
    // the head end of the sheet is folded back while he is examined
    if (id === 'body') this.sheetPullTarget = 1;
    if (id === 'body' && first) await this.bodyFlash();
    const model = this.world.models[id];
    const fresh = !this.st.evidence.includes(id);
    await this.openInspect({
      kind: 'evidence',
      no: ev.no,
      title: tr(ev.name),
      body: tr(ev.detail),
      model,
      tilt: TILT[id],
      focus: model ? undefined : { target: this.world.focus[id] ?? this.world.anchors[id].position, fov: id === 'body' ? 40 : 38, dist: id === 'body' ? 0.5 : undefined },
      action: id === 'recorder' ? (this.st.flags.tape ? null : 'play') : 'collect',
      collected: !fresh,
      onAction: () => (id === 'recorder' ? void this.playTape() : this.collect(id)),
      onOpen: () => {
        const look = FIRST_LOOK[id];
        if (first && look) void this.say(look);
      },
    });
    if (id === 'body') this.sheetPullTarget = 0;
  }

  private collect(id: string): void {
    if (this.st.evidence.includes(id)) return;
    this.st.evidence.push(id);
    this.capturePhoto(id);
    audio.pickup();
    this.inspect.markCollected();
    if (LOG[id]) this.addLog(id);
    this.checkDavid();
    this.popupQueue.push(id);
    void this.autosave();
    // the record card replaces the inspect view; the recorder stays open for its tape
    if (id !== 'recorder') this.inspect.close();
  }

  /** Grabs what is on screen right now as the evidence photo (small JPEG). */
  private capturePhoto(id: string): void {
    if (this.st.photos[id]) return;
    try {
      if (this.inspect.showsModel) this.inspect.renderModel(this.lastT, 0);
      else this.cctv.render(this.world.scene, this.player.camera, this.lastT, 0);
      const src = this.cctv.renderer.domElement;
      const W = 384;
      const H = 216;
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
      this.st.photos[id] = c.toDataURL('image/jpeg', 0.72);
    } catch {
      /* a missing photo only leaves the card without its picture */
    }
  }

  /** Shows the record card for everything logged during the last inspect. */
  private async showPopups(): Promise<boolean> {
    if (!this.popupQueue.length) return false;
    this.mode = 'panel';
    this.hud.setCrosshair(false);
    this.release();
    this.player.releaseKeys();
    while (this.popupQueue.length && !this.disposed) {
      const ev = EVIDENCE_BY_ID.get(this.popupQueue.shift()!);
      if (!ev) continue;
      audio.shutter();
      await this.popup.show(ev, this.st.photos[ev.id]);
    }
    return true;
  }

  private async observe(id: string): Promise<void> {
    const o = OBSERVATIONS[id];
    this.markExamined(id);
    await this.openInspect({
      kind: 'observation',
      title: tr(o.name),
      body: tr(o.body),
      focus: { target: this.world.focus[id] ?? this.world.anchors[id].position, fov: 44 },
    });
  }

  private async lockedDoor(id: string): Promise<void> {
    this.markExamined(id);
    audio.locked();
    await this.say([{ who: 'self', text: OBSERVATIONS[id].body }]);
  }

  private async useStairs(): Promise<void> {
    if (!this.st.flags.noahDone) {
      audio.locked();
      await this.say([{ who: 'self', text: OBSERVATIONS.stairs.body }]);
      return;
    }
    await this.endChapter();
  }

  private markExamined(id: string): void {
    if (!this.st.examined.includes(id)) this.st.examined.push(id);
  }

  private async openInspect(req: Parameters<InspectView['open']>[0] & { onOpen?: () => void }): Promise<void> {
    this.mode = 'inspect';
    this.hud.setCrosshair(false);
    this.focused = null;
    const done = this.inspect.open(req);
    req.onOpen?.();
    await done;
    if (this.disposed) return;
    const shown = await this.showPopups();
    if (this.disposed) return;
    this.mode = 'play';
    this.hud.setCrosshair(true);
    this.player.releaseKeys();
    if (shown) void this.relock();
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
    if (!f.david) return OBJECTIVES.survey.text;
    if (!f.tape) return OBJECTIVES.recorder.text;
    if (!f.noahDone) return OBJECTIVES.sound.text;
    if (!f.left) return OBJECTIVES.leave.text;
    return null;
  }

  private completedObjectives(): Tx[] {
    const f = this.st.flags;
    const out: Tx[] = [];
    if (f.entered) out.push(OBJECTIVES.enter.text);
    if (f.david) out.push(OBJECTIVES.survey.text);
    if (f.tape) out.push(OBJECTIVES.recorder.text);
    if (f.noahDone) out.push(OBJECTIVES.sound.text);
    if (f.left) out.push(OBJECTIVES.leave.text);
    return out;
  }

  private setObjective(): void {
    const o = this.currentObjective();
    if (o) this.hud.setObjective(tr(o));
  }

  private checkTriggers(): void {
    const p = this.player.pos;
    if (!this.st.flags.entered && p.x < -1.45 && p.y > 0.9 && p.y < 7) {
      this.st.flags.entered = true;
      this.addLog('enter');
      this.setObjective();
      void this.say(LINES.enter);
      void this.autosave();
    }
    if (this.noahArmed && this.mode === 'play' && !this.runningEvent) {
      const eye = this.player.camera.position;
      const to = new THREE.Vector3(NOAH_SPOT.x, 1.45, NOAH_SPOT.z).sub(eye);
      const dist = to.length();
      const inLiving = p.x > -5.95 && p.x < -1.3 && p.y > 1.1 && p.y < 6.9;
      if (inLiving && dist < 6.5 && to.normalize().dot(this.player.forward()) > 0.9) {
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

  private checkDavid(): void {
    const f = this.st.flags;
    if (f.david || f.davidQueued) return;
    const ev = this.st.evidence;
    if (ev.includes('body') && ev.length >= 4) {
      f.davidQueued = true;
      this.queue(() => this.davidCall());
    }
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
    });
  }

  private async say(lines: Line[]): Promise<void> {
    await this.dialogue.play(lines);
  }

  private async bodyFlash(): Promise<void> {
    this.mode = 'event';
    this.hud.setCrosshair(false);
    this.ambience?.setTension(0.8);
    audio.stinger(1);
    this.cctv.glitch(1.4, 520);
    this.cctv.setDimNow(0.35);
    await sleep(160);
    this.cctv.setDim(1);
    audio.glitch(1);
    await sleep(420);
    this.cctv.glitch(0.9, 260);
    this.mode = 'play';
    void this.say(LINES.bodyFlash).then(() => this.ambience?.setTension(0.35));
  }

  private async davidCall(): Promise<void> {
    await sleep(2200);
    const stopBuzz = audio.phoneVibration();
    await sleep(2600);
    stopBuzz();
    await this.say(this.st.flags.tape ? LINES.davidCallAfterTape : LINES.davidCall);
    this.st.flags.david = true;
    this.addLog('david');
    this.setObjective();
    await this.autosave();
    if (this.st.flags.tape) await this.noahCue();
  }

  private async playTape(): Promise<void> {
    if (this.st.flags.tape) return;
    this.inspect.setStatus(t('inspect.playing'), true);
    const stop = audio.tape(6.2);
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
    void this.autosave();
    if (this.st.flags.david) this.queue(() => this.noahCue());
  }

  private async noahCue(): Promise<void> {
    if (this.st.flags.noahDone) return;
    await sleep(2500);
    audio.drip();
    await sleep(900);
    audio.drip();
    await this.say(LINES.soundCue);
    this.setObjective();
    this.noahArmed = true;
    this.ambience?.setTension(0.7);
  }

  private async noahEvent(): Promise<void> {
    this.mode = 'event';
    this.player.canMove = false;
    this.hud.setCrosshair(false);
    this.ambience?.duck(0.25, 1.2);
    this.ambience?.setTension(1);
    this.sceneLevelTarget = 0.22;
    this.cctv.glitch(0.8, 240);
    audio.zap(1);
    await sleep(500);
    this.world.noah.visible = true;
    // face him toward the player
    audio.stinger(0.8);
    await sleep(1200);
    await this.say(LINES.noah);
    // gone between one flicker and the next
    this.sceneLevelTarget = 0;
    this.sceneLevel = 0.02;
    this.cctv.glitch(1.3, 360);
    audio.glitch(1);
    await sleep(380);
    this.world.noah.visible = false;
    await sleep(500);
    this.sceneLevelTarget = 1;
    this.ambience?.duck(1, 3);
    this.ambience?.setTension(0.2);
    this.player.canMove = true;
    this.mode = 'play';
    this.hud.setCrosshair(true);
    this.st.flags.noahDone = true;
    this.addLog('noah');
    await this.say(LINES.noahGone);
    this.setObjective();
    await this.autosave();
  }

  private async endChapter(): Promise<void> {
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
    await sleep(1400);
    await this.writeSave('auto', true, 'end');
    const ev = this.st.evidence.length;
    this.endRoot = h('div', { class: 'ch-end' }, [
      h('div', { class: 'ch-end-label', i18n: 'end.label' }),
      h('div', { class: 'ch-end-title', i18n: 'chapter.ch01' }),
      h('div', { class: 'ch-end-rule' }),
      h('div', { class: 'ch-end-stats' }, [
        h('div', {}, [h('span', { i18n: 'end.evidence' }), h('b', { text: `${ev} / ${EVIDENCE.length}` })]),
        h('div', {}, [h('span', { i18n: 'end.time' }), h('b', { text: formatPlayTime(this.playTime) })]),
      ]),
      h('div', { class: 'ch-end-next', i18n: 'end.next' }),
      h('button', { class: 'ch-end-btn', type: 'button', i18n: 'end.toTitle' }),
    ]);
    applyI18n(this.endRoot);
    this.endRoot.querySelector('button')!.addEventListener('click', () => void this.finishChapter());
    this.stage.append(this.endRoot);
    requestAnimationFrame(() => this.endRoot?.classList.add('is-on'));
    audio.boom();
  }

  private async finishChapter(): Promise<void> {
    if (this.disposed) return;
    audio.select();
    this.onQuit();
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
      flags: { ...this.st.flags, davidQueued: false },
      chapter: 'ch01',
      scene: scene ?? this.stageName(),
      player: { x: p.x, z: p.y, yaw: this.player.yaw, pitch: this.player.pitch },
    };
    const existing = slot === this.save.slot ? this.save : null;
    return {
      version: 2,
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
  private async writeSave(slot: SlotId, auto: boolean, scene?: string): Promise<boolean> {
    // a pending David call that has not happened yet is re-derived on load
    const rec = this.buildRecord(slot, scene);
    if (this.st.flags.davidQueued && !this.st.flags.david) rec.state.flags.davidQueued = false;
    await putSave(rec);
    if (slot === 'auto') this.save = rec;
    if (auto && !this.disposed) this.hud.notice(t('game.saved'), 'save');
    return savesArePersistent();
  }

  private async autosave(): Promise<void> {
    await this.writeSave('auto', true);
  }
}
