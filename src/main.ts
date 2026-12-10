import '@fontsource/cormorant-garamond/300.css';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/noto-serif-kr/300.css';
import '@fontsource/noto-serif-kr/500.css';
import '@fontsource/ibm-plex-mono/400.css';
import './styles/main.css';

import { fade, initStage, sleep } from './core/stage';
import { setLang } from './i18n';
import { quitGame, setDisplayMode, watchFullscreen } from './platform';
import { Background } from './render/background';
import { PrologueScene } from './scenes/prologue/prologueScene';
import { showExitScreen } from './scenes/exitScreen';
import { TitleScene } from './scenes/title/titleScene';
import { audio } from './systems/audio';
import type { SaveRecord } from './systems/save';
import { settings } from './systems/settings';

const stage = document.getElementById('stage')!;
const fadeEl = document.getElementById('fade')!;
const canvas = document.getElementById('bg-canvas') as HTMLCanvasElement;

initStage(stage);
watchFullscreen();

const bg = new Background(canvas);
bg.onFlicker = (s) => audio.buzz(s);

const applySettings = () => {
  const s = settings.get();
  setLang(s.language);
  bg.applySettings(s);
};
document.documentElement.lang = settings.get().language;
applySettings();
settings.subscribe(applySettings);

let title: TitleScene | null = null;
let firstRun = true;

async function showTitle(): Promise<void> {
  bg.start();
  title = new TitleScene(stage, bg, {
    firstInteraction: () => {
      audio.unlock();
      audio.startAmbience();
      if (settings.get().graphics.displayMode === 'fullscreen') void setDisplayMode('fullscreen');
    },
    start: (rec) => void startGame(rec),
    exit: () => void exitGame(),
  });
  const skipPress = !firstRun;
  firstRun = false;
  if (skipPress) audio.startAmbience();
  await title.show(skipPress);
  await fade(fadeEl, 0, 1400);
}

async function startGame(rec: SaveRecord): Promise<void> {
  await fade(fadeEl, 1, 900);
  audio.stopAmbience(1);
  title?.dispose();
  title = null;
  bg.stop();
  await sleep(400);
  const prologue = new PrologueScene(stage, rec, async () => {
    await fade(fadeEl, 1, 700);
    prologue.dispose();
    await showTitle();
  });
  await fade(fadeEl, 0, 400);
  void prologue.play();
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
