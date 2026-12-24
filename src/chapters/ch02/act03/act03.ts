import type { GameState } from '../../../systems/save';
import type { Tx } from '../../../game/text';
import { ACT01_EVIDENCE } from '../act01/data';
import { ACT02_EVIDENCE } from '../act02/data';
import type { TenementZoneOpts } from '../../../world/tenement/zone';
import type { Act, ChapterHost, Spawn } from '../chapter';

/**
 * CHAPTER 02 · ACT 03, the sawmill. BEING BUILT (step ④ of 7: the place's shell, the guard booth, the break building): nothing in the game leads here yet;
 * ACT 02 still ends on its own card. No line, event or evidence is in it.
 */
export class Act03 implements Act {
  readonly building: TenementZoneOpts = { floors: ['1F'], liftsOut: true };
  readonly evidence = [...ACT01_EVIDENCE, ...ACT02_EVIDENCE];

  constructor(st: GameState) {
    st.ch02.step = 'start';
  }

  setup(_host: ChapterHost): void {}

  /** Beside the pool car's driver's door, facing the booth. */
  spawn(): Spawn {
    return { zone: 'sawmill', x: 11.4, z: 5, yaw: Math.PI / 2 };
  }

  begin(): void {}

  objective(): Tx | null {
    return null;
  }

  completed(): Tx[] {
    return [];
  }

  /** Not until the ACT is in the game: a save here could not be told from a finished one. */
  canSave(): boolean {
    return false;
  }

  scene(): string {
    return 'a03.start';
  }
}
