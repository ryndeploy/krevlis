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
import { showExitScreen } from './scenes/exitScreen';
import { TitleScene } from './scenes/title/titleScene';
import { audio } from './systems/audio';
import type { SaveRecord } from './systems/save';
import { settings, TEXT_SCALE } from './systems/settings';

const stage = document.getElementById('stage')!;
const fadeEl = document.getElementById('fade')!;
const canvas = document.getElementById('bg-canvas') as HTMLCanvasElement;

initStage(document.getElementById('app')!);
watchFullscreen();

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
  }
  // CHAPTER 01 is the playable game; the text prologue was folded into it
  const chapter = new Chapter01(stage, cctv, rec, () => {
    void (async () => {
      await fade(fadeEl, 1, 900);
      chapter.dispose();
      await sleep(200);
      await showTitle();
    })();
  });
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
void showTitle();
