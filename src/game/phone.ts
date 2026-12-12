import type * as THREE from 'three';
import { settings } from '../systems/settings';
import type { Player } from './player';
import { Smartphone, type PhoneHooks, type PhoneSpec } from './smartphone/os';

/**
 * A smartphone taken out in the world. With a target (the victim's handset on the table) the camera first
 * turns and zooms to it, then the phone screen takes over; without one (Aaron's own phone, pulled from his
 * pocket) the screen comes up in his hand straight away. The OS itself, its apps and its data live in
 * smartphone/; this only frames it and waits until it is put away.
 */

interface Pose {
  yaw: number;
  pitch: number;
  fov: number;
}

const SHOW_MS = 550;
const PHONE_FOV = 30;

export type PhoneViewSpec = Omit<PhoneSpec, 'hooks'> & { hooks: Omit<PhoneHooks, 'close'> };

export class PhoneView {
  private phone: Smartphone | null = null;
  private raf = 0;
  private finish: (() => void) | null = null;

  constructor(
    private parent: HTMLElement,
    private player: Player,
    private spec: PhoneViewSpec,
    private target: THREE.Vector3 | null = null,
  ) {}

  /** The running OS (for incoming calls), while the phone is out. */
  get os(): Smartphone | null {
    return this.phone;
  }

  /** Shows the phone until it is put away. */
  async run(): Promise<void> {
    const cam = this.player.camera;
    if (this.target) {
      const d = this.target.clone().sub(cam.position);
      const yaw = Math.atan2(-d.x, -d.z);
      const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      // turn the shorter way round
      let from = this.player.yaw;
      while (yaw - from > Math.PI) from += Math.PI * 2;
      while (yaw - from < -Math.PI) from -= Math.PI * 2;
      await this.tween({ yaw: from, pitch: this.player.pitch, fov: cam.fov }, { yaw, pitch, fov: PHONE_FOV });
    }
    if (this.raf === -1) return; // disposed while turning
    const done = new Promise<void>((resolve) => (this.finish = resolve));
    this.phone = new Smartphone(this.parent, { ...this.spec, hooks: { ...this.spec.hooks, close: () => this.close() } });
    await done;
    this.phone?.dispose();
    this.phone = null;
    if (this.target) {
      // keep the direction the player ends up looking, only zoom back out
      await this.tween(
        { yaw: this.player.yaw, pitch: this.player.pitch, fov: cam.fov },
        { yaw: this.player.yaw, pitch: this.player.pitch, fov: settings.get().controls.fov },
      );
    }
  }

  /** Puts the phone away. */
  close(): void {
    const done = this.finish;
    this.finish = null;
    done?.();
  }

  /** Stops everything at once (the chapter is being left). */
  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.raf = -1;
    this.phone?.dispose();
    this.phone = null;
    this.close();
  }

  // ------------------------------------------------------------ camera

  private tween(a: Pose, b: Pose): Promise<void> {
    return new Promise((resolve) => {
      const t0 = performance.now();
      const step = (now: number) => {
        if (this.raf === -1) return resolve();
        const k0 = Math.min(1, (now - t0) / SHOW_MS);
        const k = 1 - Math.pow(1 - k0, 3);
        this.pose(a.yaw + (b.yaw - a.yaw) * k, a.pitch + (b.pitch - a.pitch) * k, a.fov + (b.fov - a.fov) * k);
        if (k0 < 1) this.raf = requestAnimationFrame(step);
        else resolve();
      };
      this.raf = requestAnimationFrame(step);
    });
  }

  private pose(yaw: number, pitch: number, fov: number): void {
    this.player.yaw = yaw;
    this.player.pitch = pitch;
    const cam = this.player.camera;
    cam.fov = fov;
    cam.updateProjectionMatrix();
    cam.rotation.set(pitch, yaw, 0);
  }
}
