/**
 * Platform bridge. In the browser some actions are restricted (a page cannot
 * close its own tab). A desktop wrapper (Electron / Tauri) can expose
 * `window.krevlisNative` to provide the real behaviour without touching the UI.
 */
import { tell } from './demo/demo';
import { settings, type DisplayMode } from './systems/settings';

interface NativeBridge {
  quit(): void;
  setFullscreen?(on: boolean): void;
}

declare global {
  interface Window {
    krevlisNative?: NativeBridge;
  }
}

export const isNative = () => !!window.krevlisNative;

export async function setDisplayMode(mode: DisplayMode): Promise<void> {
  const native = window.krevlisNative;
  try {
    if (native?.setFullscreen) native.setFullscreen(mode === 'fullscreen');
    else if (mode === 'fullscreen' && !document.fullscreenElement) await document.documentElement.requestFullscreen();
    else if (mode === 'windowed' && document.fullscreenElement) await document.exitFullscreen();
  } catch {
    /* request denied (no user gesture / iframe policy) — fall through to sync */
    if (__DEMO__ && mode === 'fullscreen') tell('full');
  }
  syncDisplayMode(native?.setFullscreen ? mode : undefined);
  lockGameKeys();
}

/**
 * In fullscreen, Chromium lets the page take keys the browser would otherwise
 * keep (Ctrl+W, Ctrl+T, Ctrl+N...), so crouch-walking on Ctrl can't close the tab.
 * Elsewhere this does nothing; the leave-page guard still asks first.
 */
function lockGameKeys(): void {
  const kb = (navigator as Navigator & { keyboard?: { lock?: (codes?: string[]) => Promise<void>; unlock?: () => void } }).keyboard;
  if (!kb?.lock) return;
  // Escape is locked too: in fullscreen a plain Esc then no longer leaves fullscreen (the browser asks to hold Esc
  // for about two seconds instead), and the game gets Esc for its own menus
  if (document.fullscreenElement) void kb.lock(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyT', 'KeyN', 'KeyQ', 'KeyR', 'Tab', 'Escape']).catch(() => {});
  else kb.unlock?.();
}

function syncDisplayMode(forced?: DisplayMode): void {
  const actual: DisplayMode = forced ?? (document.fullscreenElement ? 'fullscreen' : 'windowed');
  if (settings.get().graphics.displayMode !== actual) settings.update((s) => (s.graphics.displayMode = actual));
}

/** Keep the stored setting in step with F11 / Esc leaving fullscreen. */
export function watchFullscreen(): void {
  document.addEventListener('fullscreenchange', () => {
    syncDisplayMode();
    lockGameKeys();
  });
}

/** Returns true if the process actually quit (native), false for the web fallback. */
export function quitGame(): boolean {
  if (window.krevlisNative) {
    window.krevlisNative.quit();
    return true;
  }
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  // Only succeeds for windows opened by script; harmless otherwise.
  window.close();
  return false;
}
