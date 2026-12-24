import { applyI18n } from '../../../i18n';
import { h as el } from '../../../core/stage';
import { audio } from '../../../systems/audio';
import { playWeather, type GameState } from '../../../systems/save';
import type { Tx } from '../../../game/text';
import type { EvidenceDef } from '../../../game/types';
import { EvidencePopup } from '../../../game/evidencePopup';
import { ACT01_EVIDENCE } from '../act01/data';
import { ACT02_EVIDENCE } from '../act02/data';
import type { TenementZoneOpts } from '../../../world/tenement/zone';
import type { Act, ChapterHost, Spawn } from '../chapter';
import { ACT03_EVIDENCE, ACT03_STEPS, CLOCK, NAMES, OBJ, type Act03Step } from './data';

/**
 * CHAPTER 02 · ACT 03 "THE VICTIM'S LIFE": the sawmill. Aaron gets out of the pool car, the shift roster (E-21) and the
 * gate log (E-22) are in the guard booth, back to the car. BEING BUILT: Tommy, Nathan's locker (E-23) and Noah wait for
 * their script; until then using the car shows the check-only card.
 *
 * Steps: start → roster_done. A loaded game restarts at its step.
 */
export class Act03 implements Act {
  readonly building: TenementZoneOpts = { floors: ['1F'], liftsOut: true };
  readonly evidence = [...ACT01_EVIDENCE, ...ACT02_EVIDENCE, ...ACT03_EVIDENCE];
  private host!: ChapterHost;
  private busy = false;

  constructor(private st: GameState) {
    if (!ACT03_STEPS.includes(st.ch02.step as Act03Step)) st.ch02.step = 'start';
  }

  private get step(): Act03Step {
    return this.st.ch02.step as Act03Step;
  }

  setup(host: ChapterHost): void {
    this.host = host;
    host.setWeather(playWeather(this.st));
    const free = (id: string) => () => !this.busy && !this.st.evidence.includes(id);
    host.add('sawmill', 'roster', NAMES.roster, 'use', () => void this.take(ACT03_EVIDENCE[0]), free('mill_roster'));
    host.add('sawmill', 'gatelog', NAMES.gatelog, 'use', () => void this.take(ACT03_EVIDENCE[1]), free('mill_gatelog'));
    host.add('sawmill', 'poolcar', NAMES.car, 'use', () => void this.leave(), () => !this.busy && this.step === 'roster_done');
  }

  /** Beside the pool car's driver's door, facing the booth; once the roster is in, in the booth before it. */
  spawn(): Spawn {
    return this.step === 'roster_done' ? { zone: 'sawmill', x: 4.6, z: 3.3, yaw: -Math.PI / 2 } : { zone: 'sawmill', x: 11.4, z: 5, yaw: Math.PI / 2 };
  }

  begin(): void {
    if (this.st.ch02.flags['a03.arrived']) return;
    this.busy = true;
    this.host.queue(() => this.arrive());
  }

  /** Out of the driver's seat (design STEP 05: 차에서 내리는 짧은 장면): from the dark, up from the seat beside the open door. */
  private async arrive(): Promise<void> {
    const h = this.host;
    const p = h.player;
    const SEAT = { x: 11.82, down: 0.5 };
    const at = this.spawn();
    await h.run(async () => {
      await h.fade(0, true);
      h.drive(0);
      p.pos.x = SEAT.x;
      p.floorY = -SEAT.down;
      await h.wait(900);
      audio.carDoor();
      await h.wait(350);
      const lit = h.fade(1);
      const N = 90;
      for (let i = 1; i <= N; i++) {
        await h.wait(16);
        const k = i / N;
        const up = k * k * (3 - 2 * k);
        p.pos.x = SEAT.x + (at.x - SEAT.x) * up;
        p.floorY = -SEAT.down * (1 - up);
      }
      p.floorY = 0;
      audio.carDoor();
      await lit;
    });
    this.st.ch02.flags['a03.arrived'] = true;
    this.busy = false;
  }

  /** A paper in the booth, looked at and filed. The roster is the required one. */
  private async take(ev: EvidenceDef): Promise<void> {
    this.busy = true;
    const h = this.host;
    audio.paper();
    const photo = h.photograph(ev.id);
    h.addEvidence(ev.id, CLOCK.booth);
    await h.overlay(() => new EvidencePopup(h.stage).show(ev, photo));
    if (ev.required) this.st.ch02.step = 'roster_done';
    h.setObjective();
    this.busy = false;
  }

  /** The car again: nothing is built past here yet. */
  private async leave(): Promise<void> {
    this.busy = true;
    audio.carDoor();
    await this.closingCard();
    this.busy = false;
  }

  /** CHECK-ONLY (확인용): marks where the built story ends for now (Tommy's interview is not written). Goes when CHAPTER 02 is bundled. */
  private async closingCard(): Promise<void> {
    const h = this.host;
    h.setDone(true);
    audio.boom();
    const root = el('div', { class: 'ch-end' }, [
      el('div', { class: 'ch-end-label', i18n: 'end.act03.label' }),
      el('div', { class: 'ch-end-title', i18n: 'end.act03.title' }),
      el('div', { class: 'ch-end-rule' }),
      el('div', { class: 'ch-end-next', i18n: 'end.act03.next' }),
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
    // back in the yard, to look round and to save
    h.setDone(false);
  }

  objective(): Tx | null {
    return this.step === 'start' ? OBJ.roster : OBJ.car;
  }

  completed(): Tx[] {
    return this.step === 'start' ? [] : [OBJ.roster];
  }

  canSave(): boolean {
    return !this.busy;
  }

  scene(): string {
    return `a03.${this.step}`;
  }
}
