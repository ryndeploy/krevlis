import * as THREE from 'three';
import { FRAME_LEAVE } from '../core/stage';
import { settings, type GameAction } from '../systems/settings';
import { audio, type Surface } from '../systems/audio';
import type { Collider, SurfaceZone } from './types';

const CROUCH_ALT = ['ControlLeft', 'KeyC'];

const RADIUS = 0.26;
/** Body height from the floor, for colliders with a height band (types.ts). */
const BODY_H = 1.8;
const EYE = 1.62;
const EYE_CROUCH = 1.12;
const SPEED_WALK = 1.65;
const SPEED_RUN = 2.9;
const SPEED_CROUCH = 0.85;
/** One step of the run, m (the jog clip's). */
const RUN_STEP = 0.99;
const PITCH_LIMIT = 1.45;
/** Looking down stops at 70 degrees: further down his own chest fills the view. */
const PITCH_DOWN = THREE.MathUtils.degToRad(70);
/** Radians per mouse pixel at sensitivity 5. */
const LOOK_BASE = 0.0021;
/**
 * Mouse deltas above this (CSS px in one event) are browser glitches, not
 * hand movement: pointer lock in Chromium occasionally reports a huge jump
 * (often right after locking), which would snap the view sideways.
 */
const MAX_MOUSE_STEP = 300;
/** Ignore mouse input this long after the lock engages (its first event is the cursor jump). */
/**
 * After the lock is (re)granted the browser sends the cursor's jump to the centre as mouse movement,
 * sometimes well after the grant (e.g. back from the phone, where the cursor was on the answer button):
 * movement in this window, and the first few events, are dropped so the view does not snap.
 */
const LOCK_SETTLE_MS = 250;
const LOCK_SKIP_MOVES = 2;
/** Radians per second for arrow-key look. */
const KEY_LOOK = 1.9;

/**
 * First-person walker: pointer-locked mouse look (arrow keys as a fallback),
 * bound movement keys from settings, circle-vs-box collision on the floor
 * plan, and footstep timing by distance travelled.
 */
export class Player {
  readonly camera: THREE.PerspectiveCamera;
  yaw = 0;
  pitch = 0;
  readonly pos = new THREE.Vector2();
  /** False while a cutscene, panel or inspection owns the controls. */
  enabled = true;
  /** Movement only; looking stays free (used while someone is talking). */
  canMove = true;
  /** Looking only (mouse and arrow keys): false while a story beat holds the view on something. */
  canLook = true;
  colliders: Collider[] = [];
  surfaces: SurfaceZone[] = [];
  /**
   * Floor height under the player (CHAPTER 02: the stairwell). Given the spot and the height the player stands at
   * now, the floor there, or null where there is no floor within a step (a drop, the next storey's landing): the
   * move is refused. Left null, the floor is flat at 0 (CHAPTER 01, where nothing changes).
   */
  floorAt: ((x: number, z: number, y: number) => number | null) | null = null;
  /** Height of the floor the player stands on (smoothed); 0 on flat levels. */
  floorY = 0;
  onStep: (surface: Surface, strength: number) => void = () => {};

  private held = new Set<string>();
  private eye = EYE;
  /** Running: how many steps the body has taken, 0 .. 2 (whole number: a foot lands, 0 the right one). Null: not running, or no body. */
  gait: number | null = null;
  private gait0 = 0;
  private bob = 0;
  private stride = 0;
  private fovKick = 0;
  private readonly unsub: () => void;
  private readonly onKeyDown = (e: KeyboardEvent) => {
    this.held.add(e.code);
    // crouching on Ctrl turns W/S/D/F... into browser shortcuts: swallow the ones
    // the page is allowed to (Ctrl+S save page, Ctrl+D bookmark, Ctrl+F find...).
    // Ctrl+W can't be blocked here: see the fullscreen keyboard lock and the
    // leave-page guard below.
    if (e.ctrlKey && this.enabled && this.locked) e.preventDefault();
  };
  /** Asks before the tab closes mid-game (Ctrl+W while crouch-walking). */
  private readonly onBeforeUnload = (e: BeforeUnloadEvent) => {
    if (!this.enabled) return;
    e.preventDefault();
    e.returnValue = '';
  };
  private readonly onKeyUp = (e: KeyboardEvent) => this.held.delete(e.code);
  private readonly onBlur = () => {
    this.held.clear();
    this.dragging = false;
  };
  /** A screenshot tool or another tab can hide the page without a blur reaching it: the keys held then are let go. */
  private readonly onVisibility = () => {
    if (document.hidden) this.onBlur();
  };
  private readonly onMouse = (e: MouseEvent) => this.look(e);
  /**
   * Drag-to-look: where the browser refuses pointer lock (a sandboxed iframe, an
   * embedded browser, a refused permission) the view still turns while the left
   * button is held over the game.
   */
  private dragging = false;
  private readonly onDown = (e: MouseEvent) => {
    // inside an embedding page (the artifact view) keys only reach the game once
    // its own window has focus: take it on any click on the game
    if (e.target instanceof Node && this.lockTarget.contains(e.target)) window.focus();
    // a press on a button or panel (the pause menu's "Resume") is not the start of a drag-look
    const onUi = e.target instanceof Element && !!e.target.closest('button, .panel, .pause, .ins-panel');
    if (e.button === 0 && !this.locked && !onUi && e.target instanceof Node && this.lockTarget.contains(e.target)) this.dragging = true;
  };
  /** Ends a drag-look in progress; the next press on the game starts one again. */
  stopDrag(): void {
    this.dragging = false;
  }

  /**
   * The one place input state is put down (2026-12-16, user report: after a pause, a screenshot or a drag the
   * player could not move or look). Every way out of play (the pause menu, a panel, the window losing focus, the tab
   * going hidden) and every way back in goes through here: no key is left held, no drag left half done.
   */
  suspend(): void {
    this.enabled = false;
    this.held.clear();
    this.dragging = false;
  }

  /** Back to play: a clean slate, and the game's own window takes the keys again (inside an embed the page around
   *  it can be left holding focus after a screenshot tool or a click outside). */
  regain(): void {
    this.held.clear();
    this.dragging = false;
    if (!document.hasFocus()) window.focus();
  }
  private readonly onUp = (e: MouseEvent) => {
    if (e.button === 0) this.dragging = false;
  };
  /** The mouse left the game picture: a drag-look ends there (it starts again only with a press inside). */
  private readonly onFrameLeave = () => {
    this.dragging = false;
  };
  private settleUntil = 0;
  /** Mouse moves still to drop after the lock was granted. */
  private skipMoves = 0;
  private lockedAt = 0;
  /**
   * Set once the page has shown that pointer lock does not hold here (granted and
   * taken straight back, as some embedding pages do). From then on the game
   * stops asking and looks by dragging instead.
   */
  lockUnreliable = false;
  private readonly onLockChange = () => {
    if (this.locked) {
      this.lockedAt = performance.now();
      this.settleUntil = this.lockedAt + LOCK_SETTLE_MS;
      this.skipMoves = LOCK_SKIP_MOVES;
    }
  };

  /** True when the lock just ended within a moment of being granted: the page took it, not the player. */
  lockDroppedAtOnce(): boolean {
    return !this.locked && this.lockedAt > 0 && performance.now() - this.lockedAt < 600;
  }

  constructor(private lockTarget: HTMLElement) {
    this.camera = new THREE.PerspectiveCamera(settings.get().controls.fov, 16 / 9, 0.05, 60);
    this.camera.rotation.order = 'YXZ';
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('beforeunload', this.onBeforeUnload);
    document.addEventListener('mousemove', this.onMouse);
    document.addEventListener('mousedown', this.onDown);
    window.addEventListener('mouseup', this.onUp);
    window.addEventListener(FRAME_LEAVE, this.onFrameLeave);
    document.addEventListener('pointerlockchange', this.onLockChange);
    this.unsub = settings.subscribe(() => this.refreshFov());
    this.refreshFov();
  }

  refreshFov(): void {
    this.camera.fov = settings.get().controls.fov + this.fovKick;
    this.camera.updateProjectionMatrix();
  }

  /** How far down the player is: 0 standing, 1 crouched (follows the eye). */
  get crouch(): number {
    return THREE.MathUtils.clamp((EYE - this.eye) / (EYE - EYE_CROUCH), 0, 1);
  }

  get locked(): boolean {
    return document.pointerLockElement === this.lockTarget;
  }

  /** Asks for pointer lock; resolves false where the browser refuses. */
  async lock(): Promise<boolean> {
    if (this.locked) return true;
    if (this.lockUnreliable) return false;
    type LockFn = (opts?: { unadjustedMovement?: boolean }) => Promise<void> | undefined;
    const request = this.lockTarget.requestPointerLock.bind(this.lockTarget) as unknown as LockFn;
    try {
      // raw mouse input (no OS acceleration) where the browser supports it
      await request({ unadjustedMovement: true });
    } catch {
      try {
        await request();
      } catch {
        return false;
      }
    }
    return this.locked;
  }

  unlock(): void {
    if (this.locked) document.exitPointerLock();
  }

  /** Forget held keys (after a panel closed, so nothing keeps walking). */
  releaseKeys(): void {
    this.held.clear();
  }

  place(x: number, z: number, yaw: number, pitch = 0, floorY = this.floorY): void {
    this.pos.set(x, z);
    this.floorY = floorY;
    this.yaw = yaw;
    this.pitch = pitch;
    this.sync(0);
  }

  private look(e: MouseEvent): void {
    if (!this.enabled || !this.canLook) return;
    if (this.locked) {
      if (performance.now() < this.settleUntil) return;
      if (this.skipMoves > 0) {
        this.skipMoves--;
        return;
      }
    } else if (!this.dragging || !(e.buttons & 1)) return;
    if (Math.abs(e.movementX) > MAX_MOUSE_STEP || Math.abs(e.movementY) > MAX_MOUSE_STEP) return;
    const c = settings.get().controls;
    const k = LOOK_BASE * (c.sensitivity / 5);
    this.yaw -= e.movementX * k;
    this.pitch -= e.movementY * k * (c.invertY ? -1 : 1);
    this.pitch = THREE.MathUtils.clamp(this.pitch, -PITCH_DOWN, PITCH_LIMIT);
  }

  private down(action: GameAction): boolean {
    const keys = settings.get().controls.keys;
    if (this.held.has(keys[action])) return true;
    // crouch also answers to both of its usual keys (L-Ctrl and C), unless the
    // player has put the other one on a different action
    if (action === 'crouch') {
      const taken = new Set(Object.values(keys));
      return CROUCH_ALT.some((k) => !taken.has(k) && this.held.has(k));
    }
    return false;
  }

  update(dt: number): void {
    if (this.enabled && this.canLook) {
      // arrow-key look (accessibility, and for players without a mouse)
      const lx = (this.held.has('ArrowLeft') ? 1 : 0) - (this.held.has('ArrowRight') ? 1 : 0);
      const ly = (this.held.has('ArrowUp') ? 1 : 0) - (this.held.has('ArrowDown') ? 1 : 0);
      this.yaw += lx * KEY_LOOK * dt;
      this.pitch = THREE.MathUtils.clamp(this.pitch + ly * KEY_LOOK * 0.6 * dt, -PITCH_DOWN, PITCH_LIMIT);
    }

    let mx = 0;
    let mz = 0;
    const crouch = this.enabled && this.down('crouch');
    let speed = 0;
    if (this.enabled && this.canMove) {
      const f = (this.down('moveForward') ? 1 : 0) - (this.down('moveBack') ? 1 : 0);
      const s = (this.down('moveRight') ? 1 : 0) - (this.down('moveLeft') ? 1 : 0);
      if (f || s) {
        const len = Math.hypot(f, s);
        const run = this.down('run') && !crouch && f > 0;
        speed = crouch ? SPEED_CROUCH : run ? SPEED_RUN : SPEED_WALK;
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        // forward is -Z at yaw 0
        mx = ((-sin * f + cos * s) / len) * speed * dt;
        mz = ((-cos * f - sin * s) / len) * speed * dt;
      }
    }
    const before = this.pos.clone();
    this.moveAxis(mx, 0);
    this.moveAxis(0, mz);
    const moved = this.pos.distanceTo(before);
    if (this.floorAt) {
      const fy = this.floorAt(this.pos.x, this.pos.y, this.floorY);
      if (fy !== null) this.floorY += (fy - this.floorY) * Math.min(1, dt * 14);
    }
    // where the sounds are heard from (positional sounds such as the neighbour's TV)
    audio.listen(this.pos.x, this.pos.y, this.floorY, this.yaw);

    // footsteps every ~0.68 m (longer strides when running)
    if (moved > 0 && speed >= SPEED_RUN && this.gait !== null) {
      // a run has one beat, that of the feet: the step is heard and the view is lowest as a foot lands (2026-12-24, user)
      const TAU = Math.PI * 2;
      const was = Math.floor(this.gait0);
      const off = this.gait * Math.PI - this.bob;
      this.bob += moved * (Math.PI / RUN_STEP);
      this.bob += (off - TAU * Math.round(off / TAU)) * Math.min(1, dt * 10);
      if (Math.floor(this.gait) !== was) this.onStep(this.surfaceAt(this.pos.x, this.pos.y), 1.25);
      this.gait0 = this.gait;
      this.stride = 0;
    } else if (moved > 0) {
      const strideLen = speed >= SPEED_RUN ? 0.86 : speed <= SPEED_CROUCH ? 0.55 : 0.68;
      this.stride += moved;
      this.bob += moved * (Math.PI / strideLen);
      if (this.stride >= strideLen) {
        this.stride -= strideLen;
        this.onStep(this.surfaceAt(this.pos.x, this.pos.y), crouch ? 0.45 : speed >= SPEED_RUN ? 1.25 : 0.85);
      }
    } else {
      this.stride = Math.min(this.stride, 0.3);
    }

    this.eye += ((crouch ? EYE_CROUCH : EYE) - this.eye) * Math.min(1, dt * 9);
    const kick = speed >= SPEED_RUN && moved > 0 ? 4 : 0;
    if (Math.abs(kick - this.fovKick) > 0.01) {
      this.fovKick += (kick - this.fovKick) * Math.min(1, dt * 4);
      this.refreshFov();
    }
    this.sync(moved > 0 ? (speed >= SPEED_RUN ? 1.4 : 1) : 0);
  }

  private sync(bobAmount: number): void {
    const by = bobAmount ? Math.abs(Math.sin(this.bob)) * 0.028 * bobAmount : 0;
    const bx = bobAmount ? Math.cos(this.bob) * 0.012 * bobAmount : 0;
    this.camera.position.set(this.pos.x + Math.cos(this.yaw) * bx, this.floorY + this.eye + by, this.pos.y - Math.sin(this.yaw) * bx);
    this.camera.rotation.set(this.pitch, this.yaw, bobAmount ? Math.cos(this.bob) * 0.003 : 0);
  }

  private moveAxis(dx: number, dz: number): void {
    if (!dx && !dz) return;
    let x = this.pos.x + dx;
    let z = this.pos.y + dz;
    // the body is a small square on the floor plan; resolving one axis at a
    // time lets the player slide along walls and furniture
    for (const c of this.colliders) {
      // a box with a height band only blocks a body that overlaps that band (the body is BODY_H tall from its floor)
      if (c.yMin !== undefined && this.floorY + BODY_H <= c.yMin) continue;
      if (c.yMax !== undefined && this.floorY >= c.yMax) continue;
      if (x + RADIUS <= c.minX || x - RADIUS >= c.maxX || z + RADIUS <= c.minZ || z - RADIUS >= c.maxZ) continue;
      if (dx) x = dx > 0 ? c.minX - RADIUS - 1e-4 : c.maxX + RADIUS + 1e-4;
      if (dz) z = dz > 0 ? c.minZ - RADIUS - 1e-4 : c.maxZ + RADIUS + 1e-4;
    }
    // no floor there at this height (a drop, another storey): the step is not taken
    if (this.floorAt && this.floorAt(x, z, this.floorY) === null) return;
    this.pos.set(x, z);
  }

  surfaceAt(x: number, z: number): Surface {
    for (const s of this.surfaces) if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) return s.surface;
    return 'concrete';
  }

  /** Direction the camera faces (unit vector). */
  forward(out = new THREE.Vector3()): THREE.Vector3 {
    return this.camera.getWorldDirection(out);
  }

  dispose(): void {
    this.unlock();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('beforeunload', this.onBeforeUnload);
    document.removeEventListener('mousemove', this.onMouse);
    document.removeEventListener('mousedown', this.onDown);
    window.removeEventListener('mouseup', this.onUp);
    window.removeEventListener(FRAME_LEAVE, this.onFrameLeave);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    this.unsub();
  }
}
