import * as THREE from 'three';
import { PLAY_PROFILE, type CctvView } from '../../render/cctv';
import { Player } from '../../game/player';
import { mergeLevel } from '../../game/mergeLevel';
import { audio } from '../../systems/audio';
import { buildTenement, VIEW_SPOTS, type TenementBuild } from './build';
import { LEVELS, type FloorId } from './plan';

/**
 * DEV ONLY (`?tenement` in the address, dev server): walk the WEST TENEMENTS storeys built so far, with no chapter
 * around them. Not part of the game: main.ts only reaches this in a dev build.
 *
 *   PageUp / PageDown  go to the storey above / below (or walk the stairwell, STEP 6)
 *   E                  open or shut the nearest door that opens now
 */
export class TenementView {
  private scene = new THREE.Scene();
  private build!: TenementBuild;
  private player!: Player;
  private floor: FloorId = '1F';
  private time = 0;
  private info: HTMLElement;
  private readonly order: FloorId[] = ['B1', '1F'];

  private readonly onKey = (e: KeyboardEvent) => {
    if (e.code === 'PageUp' || e.code === 'PageDown') {
      const i = this.order.indexOf(this.floor) + (e.code === 'PageUp' ? 1 : -1);
      if (i >= 0 && i < this.order.length) this.goTo(this.order[i]);
      e.preventDefault();
    }
    if (e.code === 'KeyE') this.useDoor();
  };
  private readonly onDown = () => void this.player.lock();

  constructor(
    private stage: HTMLElement,
    private cctv: CctvView,
  ) {
    this.info = document.createElement('div');
    this.info.style.cssText =
      'position:absolute;left:24px;top:20px;z-index:50;font:600 22px/1.4 "IBM Plex Mono",monospace;color:#e8e4dc;text-shadow:0 1px 3px #000;pointer-events:none;white-space:pre';
  }

  async start(): Promise<void> {
    this.scene.background = new THREE.Color(0x050607);
    this.scene.add(new THREE.HemisphereLight(0x8a90a0, 0x1a1714, 0.35));
    this.build = buildTenement({ floors: this.order, shadows: true, stair: true });
    this.scene.add(this.build.L.root);
    const keep = [...this.build.doors.flatMap((d) => d.leaves.map((l) => l.g)), ...Object.values(this.build.anchors)];
    const rep = mergeLevel(this.build.L.root, keep, (g) => this.build.L.track(g));
    console.info('[tenement] merged', rep);
    const r = this.cctv.renderer;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.player = new Player(document.getElementById('app')!);
    this.player.onStep = (s, k) => audio.step(s, k);
    this.player.colliders = this.build.L.colliders;
    this.player.floorAt = this.build.floorAt;
    this.cctv.attachCamera(this.player.camera);
    this.scene.add(this.player.camera);
    this.goTo('1F');
    this.stage.append(this.info);
    document.getElementById('app')!.classList.add('is-playing');
    window.addEventListener('keydown', this.onKey);
    this.stage.addEventListener('mousedown', this.onDown);
    this.cctv.setProfile(PLAY_PROFILE);
    this.cctv.setDimNow(1);
    this.cctv.start((dt) => this.frame(dt));
    // for checks from the browser console
    (window as unknown as { __tenement: TenementView }).__tenement = this;
  }

  goTo(f: FloorId, x?: number, z?: number, yaw?: number): void {
    this.floor = f;
    // every storey stays shown: the stairwell joins them (STEP 6)
    const s = VIEW_SPOTS[f]!;
    this.player.place(x ?? s.x, z ?? s.z, yaw ?? s.yaw, 0, LEVELS[f]);
  }

  private useDoor(): void {
    const p = this.player.camera.position;
    let best = null;
    let bd = 2.2;
    for (const d of this.build.doors) {
      if (d.floor !== this.floor) continue;
      const dd = d.center.distanceTo(p);
      if (dd < bd) {
        bd = dd;
        best = d;
      }
    }
    if (best) this.build.toggleDoor(best);
  }

  private frame(dt: number): void {
    this.time += dt;
    this.player.update(dt);
    this.build.update(dt, this.time);
    const p = this.player.pos;
    this.info.textContent = `TENEMENT ${this.floor}   x ${p.x.toFixed(2)}  z ${p.y.toFixed(2)}  y ${this.player.floorY.toFixed(2)}\nPgUp/PgDn floor · E door`;
    this.cctv.render(this.scene, this.player.camera, this.time, dt);
  }
}
