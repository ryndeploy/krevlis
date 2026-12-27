/**
 * The recordings in src/assets/audio, all from Freesound and all cut, filtered and levelled for the game. The one list
 * behind the credits screen and the demo's THIRD-PARTY.txt (tools/demo_build.ts).
 */
export interface SoundCredit {
  /** Files made from it, under src/assets/audio. */
  files: string;
  title: string;
  by: string;
  id: number;
  licence: 'CC BY 3.0' | 'CC BY 4.0' | 'CC0 1.0';
}

export const SOUND_CREDITS: SoundCredit[] = [
  { files: 'amb/tv_muffled', title: 'baby_birth_tv_notcool.mp3', by: 'NoiseCollector', id: 96319, licence: 'CC BY 3.0' },
  { files: 'sfx/car_pass_wet', title: 'car pass me by.wav', by: 'Zbyhek', id: 167485, licence: 'CC BY 4.0' },
  { files: 'sfx/paper_1-4', title: 'flipping paper.WAV', by: 'stradie', id: 255571, licence: 'CC BY 4.0' },
  { files: 'steps/walk_1-6', title: 'Footsteps, Tile, Male Sneakers, Slow Pace.wav', by: 'SpliceSound', id: 170506, licence: 'CC0 1.0' },
  { files: 'steps/run_1-6', title: 'Footsteps, Tile, Male Tennis Shoes, Fast Pace.wav', by: 'SpliceSound', id: 170501, licence: 'CC0 1.0' },
  { files: 'amb/upstairs_1-3', title: "There's someone upstairs", by: 'lreeve', id: 874901, licence: 'CC0 1.0' },
  { files: 'sfx/pen_scribble', title: 'scribbles.mp3', by: 'electronic_betty', id: 585535, licence: 'CC0 1.0' },
  { files: 'sfx/pipe_knock', title: 'Metal pipe on concrete.wav', by: 'deleted_user_2104797', id: 164572, licence: 'CC0 1.0' },
  { files: 'amb/pipes_water', title: 'refilling-cistern', by: 'deleted_user_17997942', id: 829791, licence: 'CC0 1.0' },
];

/** The licence's address, without the https:// */
export const licenceUrl = (l: SoundCredit['licence']): string =>
  l === 'CC0 1.0' ? 'creativecommons.org/publicdomain/zero/1.0' : `creativecommons.org/licenses/by/${l.slice(-3)}`;
