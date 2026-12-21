/**
 * Recorded sounds (2026-12-22, user's files, cut and shrunk in src/assets/audio). Each set is a list of variations;
 * AudioEngine picks one at random. A set that is missing or not loaded yet falls back to the synthesised sound.
 */
const urls = (g: Record<string, string>): string[] => Object.keys(g).sort().map((k) => g[k]);

export const CLIPS = {
  /** footsteps, walking (one step each) */
  walk: urls(import.meta.glob<string>('../assets/audio/steps/walk_*.mp3', { eager: true, import: 'default', query: '?url' })),
  /** footsteps, running */
  run: urls(import.meta.glob<string>('../assets/audio/steps/run_*.mp3', { eager: true, import: 'default', query: '?url' })),
  /** someone walking about upstairs, through the ceiling */
  upstairs: urls(import.meta.glob<string>('../assets/audio/amb/upstairs_*.mp3', { eager: true, import: 'default', query: '?url' })),
  /** a neighbour's TV through the wall (loop) */
  tv: urls(import.meta.glob<string>('../assets/audio/amb/tv_muffled.mp3', { eager: true, import: 'default', query: '?url' })),
  /** water in the pipes (loop) */
  pipes: urls(import.meta.glob<string>('../assets/audio/amb/pipes_water.mp3', { eager: true, import: 'default', query: '?url' })),
  /** a knock in a metal pipe */
  pipeKnock: urls(import.meta.glob<string>('../assets/audio/sfx/pipe_knock.mp3', { eager: true, import: 'default', query: '?url' })),
  /** a car going past on wet snow (its loudest moment about 4 s in) */
  carPass: urls(import.meta.glob<string>('../assets/audio/sfx/car_pass_wet.mp3', { eager: true, import: 'default', query: '?url' })),
  /** a pen writing (the sign log) */
  pen: urls(import.meta.glob<string>('../assets/audio/sfx/pen_scribble.mp3', { eager: true, import: 'default', query: '?url' })),
  /** a page turned */
  paper: urls(import.meta.glob<string>('../assets/audio/sfx/paper_*.mp3', { eager: true, import: 'default', query: '?url' })),
};
export type ClipSet = keyof typeof CLIPS;
/** Where the car-pass recording is loudest (s). */
export const CAR_PASS_PEAK = 4;
