/**
 * Platform bridge. In the browser some actions are restricted (a page cannot
 * close its own tab). A desktop wrapper (Electron / Tauri) can expose
 * `window.krevlisNative` to provide the real behaviour without touching the UI.
 */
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
  }
  syncDisplayMode(native?.setFullscreen ? mode : undefined);
}

function syncDisplayMode(forced?: DisplayMode): void {
  const actual: DisplayMode = forced ?? (document.fullscreenElement ? 'fullscreen' : 'windowed');
  if (settings.get().graphics.displayMode !== actual) settings.update((s) => (s.graphics.displayMode = actual));
}

/** Keep the stored setting in step with F11 / Esc leaving fullscreen. */
export function watchFullscreen(): void {
  document.addEventListener('fullscreenchange', () => syncDisplayMode());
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
