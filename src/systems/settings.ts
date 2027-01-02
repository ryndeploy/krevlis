import type { Lang } from '../i18n';

export type Quality = 'low' | 'medium' | 'high';
export type DisplayMode = 'windowed' | 'fullscreen';
/** Browsers always present on vsync; 'on' = uncapped rAF, numbers = frame cap. */
export type VSync = 'on' | '60' | '30';
/**
 * Size of the small UI text (phone apps, case file details, inventory notes); subtitles and objectives keep theirs.
 * Only larger than normal: the 'small' step was removed (2026-12-15, user request); a saved 'small' loads as normal.
 * Panels and buttons never change size, only the text in them.
 */
export type TextSize = 'normal' | 'large' | 'xl';
export const TEXT_SIZES: TextSize[] = ['normal', 'large', 'xl'];
/** How much the small UI text grows at each size (CSS `--ui-text`). */
export const TEXT_SCALE: Record<TextSize, number> = { normal: 1, large: 1.15, xl: 1.3 };

export type GameAction =
  | 'moveForward'
  | 'moveBack'
  | 'moveLeft'
  | 'moveRight'
  | 'run'
  | 'crouch'
  | 'interact'
  | 'flashlight'
  | 'caseBoard'
  | 'notebook'
  | 'inventory'
  | 'phone';

export const GAME_ACTIONS: GameAction[] = [
  'moveForward',
  'moveBack',
  'moveLeft',
  'moveRight',
  'run',
  'crouch',
  'interact',
  'flashlight',
  'caseBoard',
  'notebook',
  'inventory',
  'phone',
];

/** Keys reserved for menus/system and therefore not bindable. */
export const RESERVED_KEYS = new Set(['Escape', 'F11', 'F12']);

export interface Settings {
  graphics: {
    renderScale: number;
    displayMode: DisplayMode;
    vsync: VSync;
    quality: Quality;
    brightness: number;
  };
  audio: {
    master: number;
    music: number;
    sfx: number;
    ambience: number;
    voice: number;
    /** Phone & radio voices, inside `voice` (0..100, default 80). */
    phone: number;
  };
  controls: {
    /** 1..20, default 3 (5 until 2026-12-12, then 10, 9, 8 from 2026-12-15, 4.5 from 2026-12-24, 3 from 2027-01-02; old saves at an old default move once). */
    sensitivity: number;
    /** Set once the old default sensitivity (5) was moved to 10. */
    sensDefault10?: boolean;
    /** Set once an old default sensitivity (9 or 10, or 5 before that) was moved to 8. */
    sensDefault8?: boolean;
    /** Set once an old default sensitivity (8, or one of those before it) was moved to 4.5. */
    sensDefault45?: boolean;
    /** Set once an old default sensitivity (4.5, or one of those before it) was moved to 3. */
    sensDefault3?: boolean;
    /** Set once the phone key moved from P to R (closer to the movement keys). */
    phoneKeyR?: boolean;
    /** Set once the inventory key moved from I to B. */
    invKeyB?: boolean;
    invertY: boolean;
    fov: number;
    keys: Record<GameAction, string>;
  };
  language: Lang;
  /** Separate from the language: switching language keeps these. */
  accessibility: {
    textSize: TextSize;
    /** The phone buzzes on calls, messages and alerts (a real vibration where the device has one). */
    vibration: boolean;
  };
}

export const RENDER_SCALES = [0.5, 0.67, 0.75, 0.85, 1];

export function defaultSettings(): Settings {
  const lang: Lang = navigator.language?.toLowerCase().startsWith('ko') ? 'ko' : 'en';
  return {
    graphics: { renderScale: 1, displayMode: 'windowed', vsync: 'on', quality: 'high', brightness: 1 },
    audio: { master: 80, music: 60, sfx: 70, ambience: 75, voice: 80, phone: 80 },
    controls: {
      sensitivity: 3,
      sensDefault10: true,
      sensDefault8: true,
      sensDefault45: true,
      phoneKeyR: true,
      invKeyB: true,
      invertY: false,
      fov: 75,
      keys: {
        moveForward: 'KeyW',
        moveBack: 'KeyS',
        moveLeft: 'KeyA',
        moveRight: 'KeyD',
        run: 'ShiftLeft',
        // L-Ctrl (C works too). Ctrl+W would close the tab mid-crouch-walk: the
        // game locks those keys in fullscreen and asks before the page unloads
        crouch: 'ControlLeft',
        interact: 'KeyE',
        flashlight: 'KeyF',
        caseBoard: 'Tab',
        notebook: 'KeyJ',
        inventory: 'KeyB', // was I
        phone: 'KeyR', // near WASD (was P)
      },
    },
    language: lang,
    accessibility: { textSize: 'normal', vibration: true },
  };
}

const STORAGE_KEY = 'krevlis.settings.v1';

type Listener = (s: Settings) => void;

class SettingsStore {
  private data: Settings;
  private listeners = new Set<Listener>();

  constructor() {
    this.data = this.load();
  }

  get(): Settings {
    return this.data;
  }

  update(mutator: (s: Settings) => void): void {
    mutator(this.data);
    this.persist();
    this.listeners.forEach((fn) => fn(this.data));
  }

  reset(): void {
    this.data = defaultSettings();
    this.persist();
    this.listeners.forEach((fn) => fn(this.data));
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private load(): Settings {
    const defaults = defaultSettings();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<Settings>;
      // Deep-merge so new settings added in later versions get defaults.
      return {
        graphics: { ...defaults.graphics, ...parsed.graphics },
        audio: { ...defaults.audio, ...parsed.audio },
        controls: {
          ...defaults.controls,
          ...parsed.controls,
          keys: moveInvKey(parsed.controls, movePhoneKey(parsed.controls, { ...defaults.controls.keys, ...parsed.controls?.keys })),
          phoneKeyR: true,
          invKeyB: true,
          // the default went 5 → 10 (2026-12-12) → 9 → 8 (2026-12-15, user: too fast) → 4.5 (2026-12-24, same) → 3 (2027-01-02, same): someone still on an old
          // default gets the new one, once; a value the player chose stays
          ...(!parsed.controls?.sensDefault3 ? { sensitivity: oldDefaultSens(parsed.controls) ? 3 : parsed.controls!.sensitivity, sensDefault10: true, sensDefault8: true, sensDefault45: true, sensDefault3: true } : {}),
        },
        language: parsed.language === 'en' || parsed.language === 'ko' ? parsed.language : defaults.language,
        accessibility: {
          textSize: TEXT_SIZES.includes(parsed.accessibility?.textSize as TextSize) ? (parsed.accessibility!.textSize as TextSize) : defaults.accessibility.textSize,
          vibration: typeof parsed.accessibility?.vibration === 'boolean' ? parsed.accessibility.vibration : defaults.accessibility.vibration,
        },
      };
    } catch {
      return defaults;
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      /* storage may be unavailable (private mode); settings stay in memory */
    }
  }
}

export const settings = new SettingsStore();

/** Human-readable label for a KeyboardEvent.code. */
/** Whether a saved sensitivity is just an earlier default (4.5; 8 before that; 9 or 10 before that; 5 from before the 10 change), not a choice. */
function oldDefaultSens(c: Partial<Settings['controls']> | undefined): boolean {
  const v = c?.sensitivity;
  if (v === undefined) return true;
  if (c?.sensDefault45) return v === 4.5;
  if (c?.sensDefault8) return v === 8;
  return v === 10 || v === 9 || (v === 5 && !c?.sensDefault10);
}

/** The phone key moved from P to R: someone still on P gets R, once, unless R already does something else. */
function movePhoneKey(old: Partial<Settings['controls']> | undefined, keys: Record<GameAction, string>): Record<GameAction, string> {
  if (old?.phoneKeyR || keys.phone !== 'KeyP') return keys;
  if (Object.entries(keys).some(([a, k]) => a !== 'phone' && k === 'KeyR')) return keys;
  return { ...keys, phone: 'KeyR' };
}

/** The inventory key moved from I to B: someone still on I gets B, once, unless B already does something else. */
function moveInvKey(old: Partial<Settings['controls']> | undefined, keys: Record<GameAction, string>): Record<GameAction, string> {
  if (old?.invKeyB || keys.inventory !== 'KeyI') return keys;
  if (Object.entries(keys).some(([a, k]) => a !== 'inventory' && k === 'KeyB')) return keys;
  return { ...keys, inventory: 'KeyB' };
}

export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map: Record<string, string> = {
    ShiftLeft: 'L-Shift',
    ShiftRight: 'R-Shift',
    ControlLeft: 'L-Ctrl',
    ControlRight: 'R-Ctrl',
    AltLeft: 'L-Alt',
    AltRight: 'R-Alt',
    Space: 'Space',
    Tab: 'Tab',
    Enter: 'Enter',
    Backspace: 'Backspace',
    CapsLock: 'Caps',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
  };
  return map[code] ?? code;
}
