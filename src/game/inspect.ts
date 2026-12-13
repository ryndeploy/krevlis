import * as THREE from 'three';
import { h, input, type Layer } from '../core/stage';
import { applyI18n, t } from '../i18n';
import { audio } from '../systems/audio';
import { keyLabel, settings } from '../systems/settings';
import type { CctvView } from '../render/cctv';
import type { Player } from './player';

/** Mouse travel (px) under which a press counts as a click, not a rotate drag. */
const CLICK_SLOP = 6;

export interface InspectRequest {
  kind: 'evidence' | 'observation';
  /** e.g. "E-03" — shown in the tag line for evidence. */
  no?: string;
  title: string;
  body: string;
  /** Rotate-able object shown on its own (cloned, normalised). */
  model?: THREE.Object3D;
  /**
   * Or: look at it where it lies. The view stays where the player put it (they aimed at it to examine it);
   * only a very small thing (`small`) has the view turned to this world point and the lens narrowed.
   */
  focus?: { target: THREE.Vector3; fov: number; small?: boolean };
  /** Starting tilt toward the camera (radians), e.g. ~1.1 for flat things lying down. */
  tilt?: number;
  /**
   * true: the object has information on both sides and may be turned all the way over.
   * false/absent: only the readable face is shown; the mouse tilts it a little for a better look.
   */
  flip?: boolean;
  /** What the Interact key does here. */
  action?: 'collect' | 'play' | null;
  collected?: boolean;
  onAction?: () => void;
}

/**
 * Close-up examination. Either a turntable view of a small object (its own
 * scene, rendered through the same CCTV pass) or a slow push-in on something
 * in the room that cannot be picked up (a wall, the body, the door chain).
 */
export class InspectView implements Layer {
  private root: HTMLElement;
  private tagEl: HTMLElement;
  private titleEl: HTMLElement;
  private bodyEl: HTMLElement;
  private statusEl: HTMLElement;
  private actionBtn: HTMLButtonElement;
  private hintRotate: HTMLElement;
  private req: InspectRequest | null = null;
  private resolveClose: (() => void) | null = null;

  // turntable
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(32, 16 / 9, 0.01, 20);
  private holder = new THREE.Group();
  private spin = new THREE.Vector2(0.25, -0.35);
  private dist = 1;
  private distTarget = 1;
  private dragging = false;
  private lastMouse = new THREE.Vector2();

  // focus
  private focusFrom = { yaw: 0, pitch: 0, fov: 75 };
  private focusTo = { yaw: 0, pitch: 0, fov: 40 };
  private focusT = 0;
  private closing = false;
  private busyAction = false;
  private pressing = false;
  private pressMoved = 0;
  private pressAt = new THREE.Vector2();
  private openedAt = 0;

  private readonly onMouse = (e: MouseEvent) => {
    if (this.pressing) {
      // how far the mouse travelled while held: a drag rotates, a click acts
      // (single huge jumps are pointer-lock glitches, not hand movement)
      if (this.player.locked) {
        const m = Math.abs(e.movementX) + Math.abs(e.movementY);
        if (m < 200) this.pressMoved += m;
      }
      else this.pressMoved = Math.max(this.pressMoved, Math.hypot(e.clientX - this.pressAt.x, e.clientY - this.pressAt.y));
    }
    if (!this.req?.model) return;
    if (this.player.locked) {
      if (Math.abs(e.movementX) + Math.abs(e.movementY) >= 200) return;
      // the object follows the hand directly: no momentum, it stops when the mouse stops
      this.spin.x += e.movementX * 0.0045;
      this.spin.y += e.movementY * 0.0045;
    } else if (this.dragging) {
      this.spin.x += (e.clientX - this.lastMouse.x) * 0.006;
      this.spin.y += (e.clientY - this.lastMouse.y) * 0.006;
      this.lastMouse.set(e.clientX, e.clientY);
    }
  };
  private readonly onDown = (e: MouseEvent) => {
    if (!this.req || this.closing || e.button !== 0) return;
    // buttons in the panel handle their own clicks
    if (!this.player.locked && (e.target as HTMLElement).closest('.ins-panel')) return;
    // ignore the press that may have opened the view
    if (performance.now() - this.openedAt < 200) return;
    this.pressing = true;
    this.pressMoved = 0;
    this.pressAt.set(e.clientX, e.clientY);
    if (this.req.model && !this.player.locked) {
      this.dragging = true;
      this.lastMouse.set(e.clientX, e.clientY);
    }
  };
  private readonly onUp = (e: MouseEvent) => {
    this.dragging = false;
    if (!this.pressing || e.button !== 0) return;
    this.pressing = false;
    // a click on the object itself does nothing: recording happens only from the panel button or the E key,
    // so turning the object can never log evidence by accident
    if (this.pressMoved < CLICK_SLOP && !this.req?.model) this.act();
  };
  private readonly onWheel = (e: WheelEvent) => {
    if (!this.req?.model) return;
    this.distTarget = THREE.MathUtils.clamp(this.distTarget + Math.sign(e.deltaY) * 0.08, 0.55, 1.4);
  };

  constructor(
    private parent: HTMLElement,
    private cctv: CctvView,
    private player: Player,
  ) {
    this.tagEl = h('div', { class: 'ins-tag' });
    this.titleEl = h('h2', { class: 'ins-title' });
    this.bodyEl = h('div', { class: 'ins-body' });
    this.statusEl = h('div', { class: 'ins-status' });
    this.actionBtn = h('button', { class: 'ins-action', type: 'button' });
    this.actionBtn.addEventListener('click', () => this.act());
    const closeBtn = h('button', { class: 'ins-close', type: 'button', i18n: 'inspect.close' });
    closeBtn.addEventListener('click', () => this.close());
    this.hintRotate = h('span', { class: 'ins-hint', i18n: 'inspect.rotate' });
    this.root = h('div', { class: 'ins' }, [
      h('div', { class: 'ins-panel' }, [
        this.tagEl,
        this.titleEl,
        h('div', { class: 'ins-rule' }),
        this.bodyEl,
        this.statusEl,
        h('div', { class: 'ins-actions' }, [this.actionBtn, closeBtn]),
        this.hintRotate,
      ]),
    ]);

    // the turntable: a dim key light from the upper left, a cold rim behind
    this.scene.background = new THREE.Color(0x060808);
    this.scene.add(new THREE.HemisphereLight(0x9aaaa8, 0x0a0c0c, 1.1));
    const key = new THREE.SpotLight(0xe8e2d4, 60, 6, 0.6, 0.6, 1.4);
    key.position.set(-1.1, 1.4, 1.3);
    key.target.position.set(0, 0, 0);
    this.scene.add(key, key.target);
    const rim = new THREE.PointLight(0x7fa3a0, 3, 4, 1.6);
    rim.position.set(0.9, 0.4, -1.2);
    this.scene.add(rim, this.holder);
    // a faint surface to sit the object in space
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.4, 40), new THREE.MeshStandardMaterial({ color: 0x070909, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.45;
    this.scene.add(floor);
    cctv.attachCamera(this.cam);
  }

  get isOpen(): boolean {
    return this.req !== null;
  }

  /** True while the turntable (not the room) should be drawn. */
  get showsModel(): boolean {
    return !!this.req?.model;
  }

  open(req: InspectRequest): Promise<void> {
    this.req = req;
    this.closing = false;
    this.tagEl.textContent = req.kind === 'evidence' ? `${req.no ?? ''}  ·  ${t('inspect.evidence')}` : t('inspect.observation');
    this.titleEl.textContent = req.title;
    this.bodyEl.replaceChildren(...req.body.split('\n').map((p) => h('p', { text: p })));
    this.statusEl.textContent = '';
    this.hintRotate.hidden = !req.model;
    this.refreshAction();
    this.root.classList.toggle('is-model', !!req.model);
    applyI18n(this.root);
    this.parent.append(this.root);
    requestAnimationFrame(() => this.root.classList.add('is-open'));
    input.push(this);
    audio.inspectOpen();

    if (req.model) {
      this.holder.clear();
      const m = req.model;
      // models are reused between visits: always centre from the original pose
      if (!m.userData.basePos) m.userData.basePos = m.position.clone();
      m.position.copy(m.userData.basePos as THREE.Vector3);
      m.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(m);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const s = 0.42 / Math.max(size.x, size.y, size.z, 0.001);
      m.position.sub(center);
      const wrap = new THREE.Group();
      wrap.add(m);
      wrap.scale.setScalar(s);
      this.holder.add(wrap);
      this.spin.set(0.35, req.tilt ?? 0.3);
      this.dist = 1.6;
      this.distTarget = 0.95;
      window.addEventListener('wheel', this.onWheel, { passive: true });
    } else if (req.focus) {
      const eye = this.player.camera.position;
      const d = req.focus.target.clone().sub(eye);
      const yaw = Math.atan2(-d.x, -d.z);
      const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      // turn the shorter way round
      let from = this.player.yaw;
      while (yaw - from > Math.PI) from += Math.PI * 2;
      while (yaw - from < -Math.PI) from -= Math.PI * 2;
      this.focusFrom = { yaw: from, pitch: this.player.pitch, fov: this.player.camera.fov };
      // anything but a very small thing: the camera does not move at all
      this.focusTo = req.focus.small ? { yaw, pitch, fov: req.focus.fov || this.player.camera.fov } : { ...this.focusFrom };
      this.focusT = req.focus.small ? 0 : 1;
    }
    // left click acts (log / play) in every inspect view; a drag only rotates
    this.openedAt = performance.now();
    this.pressing = false;
    window.addEventListener('mousemove', this.onMouse);
    window.addEventListener('mousedown', this.onDown);
    window.addEventListener('mouseup', this.onUp);
    return new Promise((r) => (this.resolveClose = r));
  }

  private refreshAction(): void {
    const req = this.req;
    if (!req) return;
    const key = keyLabel(settings.get().controls.keys.interact);
    const label = (k: 'inspect.collect' | 'inspect.play') => t(k).replace(/^E\b/, `${key} / ${t('inspect.click')}`);
    if (req.action === 'collect' && !req.collected) {
      this.actionBtn.hidden = false;
      this.actionBtn.textContent = label('inspect.collect');
    } else if (req.action === 'play') {
      this.actionBtn.hidden = false;
      this.actionBtn.textContent = label('inspect.play');
    } else {
      this.actionBtn.hidden = true;
    }
    if (req.collected) this.statusEl.textContent = t('inspect.collected');
  }

  /** Update the panel after the action ran (collected / now playing). */
  markCollected(): void {
    if (!this.req) return;
    this.req.collected = true;
    this.refreshAction();
    this.statusEl.classList.remove('is-flash');
    void this.statusEl.offsetWidth;
    this.statusEl.classList.add('is-flash');
  }

  setStatus(text: string, busy = false): void {
    this.statusEl.textContent = text;
    this.busyAction = busy;
    this.actionBtn.disabled = busy;
  }

  appendBody(text: string): void {
    this.bodyEl.append(h('p', { class: 'is-added', text }));
  }

  private act(): void {
    if (!this.req || this.busyAction) return;
    if (this.req.action === 'collect' && this.req.collected) return;
    if (!this.req.action) return;
    this.req.onAction?.();
  }

  /** `instant`: no fade and no zoom ease, so control returns at once (used after taking an item). */
  close(instant = false): void {
    if (!this.req || this.closing || this.busyAction) return;
    this.closing = true;
    audio.inspectClose();
    input.remove(this);
    window.removeEventListener('mousemove', this.onMouse);
    window.removeEventListener('mousedown', this.onDown);
    window.removeEventListener('mouseup', this.onUp);
    window.removeEventListener('wheel', this.onWheel);
    this.root.classList.remove('is-open');
    window.setTimeout(() => this.root.remove(), instant ? 0 : 240);
    if (this.req.focus && !instant) {
      // keep looking where the camera points now; only the zoom eases back
      this.focusFrom = { yaw: this.player.yaw, pitch: this.player.pitch, fov: this.player.camera.fov };
      this.focusTo = { yaw: this.player.yaw, pitch: this.player.pitch, fov: settings.get().controls.fov };
      this.focusT = 0;
      window.setTimeout(() => this.finish(), 380);
    } else {
      this.finish();
    }
  }

  private finish(): void {
    if (this.req?.model) {
      // detach (not dispose): the caller owns the model
      this.holder.clear();
    }
    this.req = null;
    this.player.refreshFov();
    const r = this.resolveClose;
    this.resolveClose = null;
    r?.();
  }

  /** Per-frame: animates the turntable or the push-in. */
  update(dt: number): void {
    const req = this.req;
    if (!req) return;
    if (req.model) {
      // no automatic turning: spin changes only in the mouse handler
      if (!req.flip) {
        // one readable side: keep the face toward the camera, allow only a small tilt
        const t = req.tilt ?? 0.3;
        this.spin.x = THREE.MathUtils.clamp(this.spin.x, -0.45, 0.45);
        this.spin.y = THREE.MathUtils.clamp(this.spin.y, t - 0.4, t + 0.4);
      }
      this.holder.rotation.set(this.spin.y, this.spin.x, 0, 'XYZ');
      this.dist += (this.distTarget - this.dist) * Math.min(1, dt * 6);
      this.cam.position.set(0.2, 0.06, this.dist);
      this.cam.lookAt(0.2, 0, 0);
    }
    if (req.focus || this.closing) this.stepFocus(dt);
  }

  private stepFocus(dt: number): void {
    if (this.focusT >= 1) return;
    this.focusT = Math.min(1, this.focusT + dt / 0.55);
    const k = 1 - Math.pow(1 - this.focusT, 3);
    const a = this.focusFrom;
    const b = this.focusTo;
    this.player.yaw = a.yaw + (b.yaw - a.yaw) * k;
    this.player.pitch = a.pitch + (b.pitch - a.pitch) * k;
    this.player.camera.fov = a.fov + (b.fov - a.fov) * k;
    this.player.camera.updateProjectionMatrix();
    this.player.camera.rotation.set(this.player.pitch, this.player.yaw, 0);
  }

  /**
   * Draws every model once (behind a black screen) so their shaders and
   * textures are ready before the player first picks one up.
   */
  prewarm(models: THREE.Object3D[]): void {
    const wraps = models.map((m) => {
      const w = new THREE.Group();
      w.add(m);
      this.holder.add(w);
      return w;
    });
    this.cam.position.set(0, 0.06, 1);
    this.cam.lookAt(0, 0, 0);
    this.cctv.render(this.scene, this.cam, 0, 0);
    wraps.forEach((w) => w.remove(...w.children));
    this.holder.clear();
  }

  renderModel(t: number, dt: number): void {
    this.cctv.render(this.scene, this.cam, t, dt);
  }

  onKey(e: KeyboardEvent): boolean {
    const interact = settings.get().controls.keys.interact;
    if (e.code === 'Escape' || e.code === 'Backspace' || e.code === 'KeyQ' || e.code === 'Tab') {
      this.close();
      return true;
    }
    if (e.code === interact || e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      if (e.repeat) return true;
      this.act();
      return true;
    }
    return true; // modal
  }

  dispose(): void {
    if (this.req) {
      input.remove(this);
      this.req = null;
    }
    window.removeEventListener('mousemove', this.onMouse);
    window.removeEventListener('mousedown', this.onDown);
    window.removeEventListener('mouseup', this.onUp);
    window.removeEventListener('wheel', this.onWheel);
    this.cctv.detachCamera(this.cam);
    this.root.remove();
    this.holder.clear();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | undefined;
      if (mat) mat.dispose();
    });
  }
}
