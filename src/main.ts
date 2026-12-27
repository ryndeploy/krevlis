import './fonts';
import './styles/main.css';

import { fade, initStage, sleep } from './core/stage';
import { setLang } from './i18n';
import { quitGame, setDisplayMode, watchFullscreen } from './platform';
import { Background } from './render/background';
import { CctvView } from './render/cctv';
import { BriefingScene } from './scenes/briefing/briefingScene';
import { OpeningScene } from './scenes/opening/openingScene';
import { Chapter01 } from './chapters/ch01/chapter01';
import { CH02_ENABLED } from './config';
import { initDemo, showDemoEnd } from './demo/demo';
import { showExitScreen } from './scenes/exitScreen';
import { TitleScene } from './scenes/title/titleScene';
import { audio } from './systems/audio';
import { newCh02State, type GameState, type SaveRecord } from './systems/save';
import { settings, TEXT_SCALE } from './systems/settings';

const stage = document.getElementById('stage')!;
const fadeEl = document.getElementById('fade')!;
const canvas = document.getElementById('bg-canvas') as HTMLCanvasElement;

initStage(document.getElementById('app')!);
watchFullscreen();
if (__DEMO__) initDemo();

const cctv = new CctvView(canvas);
const bg = new Background(cctv);
bg.onFlicker = (s) => audio.buzz(s);

const applySettings = () => {
  const s = settings.get();
  setLang(s.language);
  cctv.applySettings(s);
  // the small UI text only (styles read --ui-text); subtitles, objectives and evidence counts do not
  document.documentElement.style.setProperty('--ui-text', String(TEXT_SCALE[s.accessibility.textSize]));
  document.documentElement.dataset.textSize = s.accessibility.textSize;
};
document.documentElement.lang = settings.get().language;
applySettings();
settings.subscribe(applySettings);

let title: TitleScene | null = null;
let firstRun = true;

async function showTitle(): Promise<void> {
  bg.setCameraMode('title');
  bg.start();
  title = new TitleScene(stage, bg, {
    firstInteraction: () => {
      audio.unlock();
      audio.startAmbience();
      if (settings.get().graphics.displayMode === 'fullscreen') void setDisplayMode('fullscreen');
    },
    start: (rec, isNew) => void startGame(rec, isNew),
    exit: () => void exitGame(),
  });
  const skipPress = !firstRun;
  firstRun = false;
  if (skipPress) audio.startAmbience();
  await title.show(skipPress);
  await fade(fadeEl, 0, 1400);
}

/** Instant fade-layer change (no transition), keeping its mouse blocking in step. */
function setFade(v: 0 | 1): void {
  fadeEl.style.transition = 'none';
  fadeEl.style.opacity = String(v);
  fadeEl.style.pointerEvents = v ? 'all' : 'none';
}

/** Black hold after the chapter has loaded, and the fade-in that follows. */
const START_HOLD_MS = 1000;
const START_FADE_MS = 1000;

async function startGame(rec: SaveRecord, isNew: boolean): Promise<void> {
  await fade(fadeEl, 1, 900);
  audio.stopAmbience(1);
  title?.dispose();
  title = null;
  bg.stop();
  await sleep(400);
  if (isNew) {
    // new game: opening cinematic, then the investigation briefing
    // hard cut: the opening draws its own black; the fade layer must also stop
    // catching the mouse, or clicks never reach the opening / briefing
    setFade(0);
    await new OpeningScene(stage, bg).play();
    await new BriefingScene(stage).play();
    // the briefing has faded into solid black; keep it black from here
    setFade(1);
    stage.querySelectorAll('.op-cover').forEach((e) => e.remove());
  }
  await runChapter(rec);
}

/** Back to the title from inside a chapter. */
async function quitToTitle(chapter: { dispose(): void }): Promise<void> {
  await fade(fadeEl, 1, 900);
  chapter.dispose();
  await sleep(200);
  await showTitle();
}

/**
 * Starts the chapter a save belongs to. A ch02 save opens CHAPTER 02 (chapters/ch02/chapter.ts, which starts the ACT
 * the save is at); a VITE_CH02=1 test build keeps opening the older CHAPTER 02 (chapters/ch02/chapter02.ts) instead.
 */
async function runChapter(rec: SaveRecord): Promise<void> {
  if (__DEMO__ && rec.state.chapter === 'ch02') {
    // the demo ends with CHAPTER 01: a save from further on (brought in from the full game) opens its last card
    const card = showDemoEnd(stage);
    await fade(fadeEl, 0, START_FADE_MS);
    await card;
    await fade(fadeEl, 1, 900);
    stage.querySelectorAll('.ch-end').forEach((e) => e.remove());
    await showTitle();
    return;
  }
  if (!__DEMO__ && rec.state.chapter === 'ch02' && !CH02_ENABLED) {
    const { Chapter02Shell } = await import('./chapters/ch02/chapter');
    const ch2: InstanceType<typeof Chapter02Shell> = new Chapter02Shell(stage, cctv, rec, () => void quitToTitle(ch2));
    await ch2.start();
    await sleep(START_HOLD_MS);
    ch2.begin();
    await fade(fadeEl, 0, START_FADE_MS);
    return;
  }
  if (!__DEMO__ && CH02_ENABLED && rec.state.chapter === 'ch02') {
    // loaded on demand: a build with CHAPTER 02 off drops this branch and the chapter's code with it
    const { Chapter02 } = await import('./chapters/ch02/chapter02');
    const ch2 = new Chapter02(stage, cctv, rec, () => void quitToTitle(ch2));
    await ch2.start();
    await sleep(START_HOLD_MS);
    ch2.begin();
    await fade(fadeEl, 0, START_FADE_MS);
    return;
  }
  // CHAPTER 01's longer version (config.ts): a game that has not reached the third floor starts with the walk in
  // (street, lobby, stairs); its third-floor door hands over to the corridor below, where the arrival radio plays
  if (rec.state.chapter === 'ch01' && !rec.state.flags?.arrived && !rec.state.flags?.approached) {
    const { Approach } = await import('./chapters/ch01/approach');
    const walk: InstanceType<typeof Approach> = new Approach(
      stage,
      cctv,
      rec,
      () => void quitToTitle(walk),
      (state, playTimeSec) => {
        void (async () => {
          await fade(fadeEl, 1, 900);
          walk.dispose();
          await sleep(300);
          await runChapter({ ...rec, updatedAt: Date.now(), playTimeSec, state });
        })();
      },
    );
    await walk.start();
    await sleep(START_HOLD_MS);
    walk.begin();
    await fade(fadeEl, 0, START_FADE_MS);
    return;
  }
  // CHAPTER 01 is the playable game; the text prologue was folded into it
  // the end card's ENTER continue goes on into CHAPTER 02 (ACT 01 starts in the stairwell inside the third-floor door)
  const onNext = (state: GameState, playTimeSec: number) => {
        void (async () => {
          await fade(fadeEl, 1, 900);
          chapter.dispose();
          await sleep(300);
          // the slot is not written here: the player saves CHAPTER 02 when they choose to
          const next: SaveRecord = {
            ...rec,
            updatedAt: Date.now(),
            playTimeSec,
            state: { ...state, chapter: 'ch02', scene: 'a01.stairs', player: null, ch02: newCh02State() },
          };
          await runChapter(next);
        })();
      };
  const chapter: Chapter01 = new Chapter01(stage, cctv, rec, () => void quitToTitle(chapter), __DEMO__ ? undefined : onNext);
  await chapter.start();
  // hold the black a moment after loading, then fade in slowly
  await sleep(START_HOLD_MS);
  chapter.begin();
  await fade(fadeEl, 0, START_FADE_MS);
}

async function exitGame(): Promise<void> {
  await fade(fadeEl, 1, 1100);
  audio.stopAmbience(0.8);
  title?.dispose();
  title = null;
  bg.stop();
  if (quitGame()) return; // native wrapper closed the app
  await fade(fadeEl, 0, 300);
  await showExitScreen(stage);
  fadeEl.style.opacity = '1';
  await showTitle();
}

fadeEl.style.opacity = '1';
// DEV ONLY: `?tenement` walks the WEST TENEMENTS storeys built so far (src/world/tenement/view.ts); a production
// build drops this branch and the viewer with it
if (import.meta.env.DEV && new URLSearchParams(location.search).has('tenement')) {
  void (async () => {
    const { TenementView } = await import('./world/tenement/view');
    await new TenementView(stage, cctv).start();
    setFade(0);
  })();
} else void showTitle();
