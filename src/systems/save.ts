/**
 * KREVLIS save system.
 *
 * Saves live in IndexedDB (one record per slot). The schema below is the
 * contract the in-game systems (case board, memory reconstruction, ending
 * judgement) will read and write.
 */
import { newGear, normalizeGear, type GearState } from '../game/gear';

export const SAVE_VERSION = 3;
// five manual slots; there is no autosave (2026-12-14). An old 'auto' record is no longer listed.
export const SLOT_IDS = ['slot1', 'slot2', 'slot3', 'slot4', 'slot5'] as const;
export type SlotId = (typeof SLOT_IDS)[number];

export type ChapterId = 'prologue' | 'ch01' | 'ch02' | 'ch03' | 'ch04' | 'ch05' | 'ch06';
export type PsycheState = 'stable' | 'anxious' | 'fear' | 'guilt';

export interface GameState {
  chapter: ChapterId;
  /** Scene/checkpoint id within the chapter. */
  scene: string;
  psyche: PsycheState;
  /** Evidence ids the player has secured. */
  evidence: string[];
  /** Evidence ids the player chose to destroy (feeds the ending judgement). */
  destroyedEvidence: string[];
  /** Memory-reconstruction and dialogue choices: choiceId -> optionId. */
  choices: Record<string, string>;
  /** 0..100 — how often Aaron deferred judgement to Noah. */
  noahReliance: number;
  flags: Record<string, boolean>;
  /** Interactables already looked at (v2). */
  examined: string[];
  /** Case-log entry ids in the order they were written (v2). */
  log: string[];
  /** Small JPEG data URLs of evidence photos taken when logged (v2). */
  photos: Record<string, string>;
  /** Where the player stood at the last save (v2); null = chapter spawn. */
  player: PlayerPose | null;
  /** The victim's phone (ch01): passcode solved, and which items were looked at. */
  phone: PhoneState;
  /** Aaron's own things (v3). Kept apart from evidence. */
  inventory: InventoryEntry[];
  /** When and where each evidence item was secured (v3): id -> game clock "HH:MM". */
  evidenceAt: Record<string, string>;
  /** Aaron's phone (v3): every call in and out, newest last. */
  calls: CallEntry[];
  /** Aaron's own smartphone: what was read, sent, photographed, set (v3). Apart from the victim's phone. */
  aaronPhone: PhoneState;
  /** Radio traffic heard, for the case file: line-set id and game clock. */
  radio: { id: string; at: string }[];
  /** Equipment that works in real time (flashlight on/off, battery, spare cells). Added to v3 saves; older ones get the defaults. */
  gear: GearState;
  /**
   * CHAPTER 02 (added 2026-12-15 within v3: an older save gets the empty value, the version stays 3). Choices made in
   * the chapter go in `choices` (keys 'ch02.a01.street', 'ch02.a01.car'); CHAPTER 01's flags are left as they were.
   */
  ch02: Ch02State;
  /**
   * The signatures Aaron drew on the scene log at the guard booth (2026-12-16, within v3; optional, so older saves
   * load as they are): small PNG data URLs, ink on transparent. ch01 the way in, ch02 the way out.
   */
  signature?: { ch01?: string; ch02?: string };
}

/** The case record Aaron files at the station (CHAPTER 02, ACT 01). */
export interface CaseRecordState {
  status: 'none' | 'draft' | 'submitted';
  /** The classification picked for the case name ('homicide' | 'unattended' | 'unknown'), '' while unset. */
  kind: string;
  /** Field id -> evidence ids placed in it. */
  fields: Record<string, string[]>;
  /** Follow-up questions ticked. */
  checks: string[];
  /** Game clock "HH:MM" when it was submitted. */
  submittedAt: string;
}

export interface Ch02State {
  act: number;
  /** Checkpoint within the act; a loaded game restarts at its start position. */
  step: string;
  flags: Record<string, boolean>;
  record: CaseRecordState;
}

export function newCh02State(): Ch02State {
  return { act: 1, step: 'stairs', flags: {}, record: { status: 'none', kind: '', fields: {}, checks: [], submittedAt: '' } };
}

function normalizeCh02(raw: unknown): Ch02State {
  const c = newCh02State();
  if (!raw || typeof raw !== 'object') return c;
  const r = raw as Partial<Ch02State>;
  if (Number.isFinite(Number(r.act))) c.act = Math.max(1, Math.floor(Number(r.act)));
  if (typeof r.step === 'string' && r.step) c.step = r.step;
  if (r.flags && typeof r.flags === 'object') for (const [k, v] of Object.entries(r.flags)) c.flags[k] = !!v;
  const rec = r.record as Partial<CaseRecordState> | undefined;
  if (rec && typeof rec === 'object') {
    if (rec.status === 'draft' || rec.status === 'submitted') c.record.status = rec.status;
    if (typeof rec.kind === 'string') c.record.kind = rec.kind;
    if (rec.fields && typeof rec.fields === 'object')
      for (const [k, v] of Object.entries(rec.fields)) if (Array.isArray(v)) c.record.fields[k] = v.filter((x): x is string => typeof x === 'string');
    if (Array.isArray(rec.checks)) c.record.checks = rec.checks.filter((x): x is string => typeof x === 'string');
    if (typeof rec.submittedAt === 'string') c.record.submittedAt = rec.submittedAt;
  }
  return c;
}

export interface InventoryEntry {
  id: string;
  /** Game clock when it was acquired, "HH:MM". */
  at: string;
  /** How often it was used. */
  used: number;
}

export type CallStatus = 'answered' | 'missed' | 'declined' | 'cut' | 'outgoing';

export interface CallEntry {
  /** Caller id (data.ts CALLERS). */
  who: string;
  status: CallStatus;
  /** Game clock "HH:MM". */
  at: string;
  /** Seconds on the line (0 when not answered). */
  dur: number;
  /** What was said, for a call that was had to the end (data.ts LINES key): kept in the case file's radio & call log. */
  script?: string;
}

export interface PhoneState {
  unlocked: boolean;
  /** Keys of everything the player has opened, played or read on this phone. */
  seen: string[];
  /** Incoming messages read per thread (count), and '__calls': missed calls looked at. */
  read?: Record<string, number>;
  /** What the player typed and sent from this phone. */
  sent?: { thread: string; text: string; time: string; attach?: string }[];
  /**
   * When each message a story flag opened came in, by `thread:flag`: the game's clock, and how many had been sent from
   * here by then. A chat is in this order; the time written in the data is only a guess at when the player gets there.
   */
  at?: Record<string, { time: string; n: number }>;
  /** Photos taken with the phone camera (small JPEG data URLs). */
  shots?: { id: string; src: string; time: string }[];
  /** Numbers dialled from this phone (unanswered). */
  dialed?: { who: string; time: string }[];
  /** Where each recording was paused, seconds. */
  recPos?: Record<string, number>;
  brightness?: number;
  wifi?: boolean;
  silent?: boolean;
  airplane?: boolean;
  /** Battery used since the phone was first opened, percent. */
  drain?: number;
  /** One-off phone events that already happened (a call that came in). */
  events?: string[];
}

export interface PlayerPose {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
}

export interface SaveRecord {
  version: number;
  /** null: a game not saved to any slot yet (a new game until the player saves). */
  slot: SlotId | null;
  createdAt: number;
  updatedAt: number;
  playTimeSec: number;
  state: GameState;
}

export interface ExportFile {
  format: 'krevlis-save';
  version: number;
  exportedAt: string;
  saves: SaveRecord[];
}

/** The weathers of CHAPTER 02 ACT 02 (C-03). */
export const WEATHERS = ['snow', 'sleet', 'overcast'] as const;

/** This play's weather: the one picked when the game was started; a save from before the pick gets one now, and keeps it. */
export function playWeather(st: GameState): (typeof WEATHERS)[number] {
  const f = st.ch02.flags;
  const w = WEATHERS.find((k) => f[`weather.${k}`]) ?? WEATHERS[Math.floor(Math.random() * WEATHERS.length)];
  f[`weather.${w}`] = true;
  return w;
}

export function newGameState(): GameState {
  return {
    chapter: 'ch01',
    scene: 'arrival',
    psyche: 'stable',
    evidence: [],
    destroyedEvidence: [],
    choices: {},
    noahReliance: 0,
    flags: {},
    examined: [],
    log: [],
    photos: {},
    player: null,
    phone: { unlocked: false, seen: [] },
    inventory: [],
    evidenceAt: {},
    calls: [],
    aaronPhone: { unlocked: true, seen: [] },
    radio: [],
    gear: newGear(),
    ch02: newCh02State(),
  };
}

/**
 * Brings any stored state up to the current schema. v1 saves (text prologue)
 * have no playable position, so they restart CHAPTER 01 from its beginning.
 */
export function normalizeState(raw: GameState): GameState {
  const base = newGameState();
  const st: GameState = { ...base, ...raw };
  if (!Array.isArray(st.examined)) st.examined = [];
  if (!Array.isArray(st.log)) st.log = [];
  if (!st.player || typeof st.player.x !== 'number') st.player = null;
  if (!st.flags || typeof st.flags !== 'object') st.flags = {};
  if (!st.photos || typeof st.photos !== 'object') st.photos = {};
  if (!st.phone || typeof st.phone !== 'object') st.phone = { unlocked: false, seen: [] };
  if (typeof st.phone.unlocked !== 'boolean') st.phone.unlocked = false;
  if (!Array.isArray(st.phone.seen)) st.phone.seen = [];
  if (!Array.isArray(st.inventory)) st.inventory = [];
  st.inventory = st.inventory.filter((e) => e && typeof e.id === 'string').map((e) => ({ id: e.id, at: String(e.at ?? ''), used: Number(e.used) || 0 }));
  if (!st.evidenceAt || typeof st.evidenceAt !== 'object') st.evidenceAt = {};
  if (!Array.isArray(st.calls)) st.calls = [];
  if (!st.aaronPhone || typeof st.aaronPhone !== 'object') st.aaronPhone = { unlocked: true, seen: [] };
  if (!Array.isArray(st.aaronPhone.seen)) st.aaronPhone.seen = [];
  if (!Array.isArray(st.radio)) st.radio = [];
  st.gear = normalizeGear((raw as Partial<GameState>).gear);
  st.ch02 = normalizeCh02((raw as Partial<GameState>).ch02);
  if (!st.choices || typeof st.choices !== 'object') st.choices = {};
  // a signature is a PNG data URL or nothing: anything else is dropped
  const sig = (raw as Partial<GameState>).signature;
  const okSig = (v: unknown) => (typeof v === 'string' && v.startsWith('data:image/png;base64,') && v.length < 120_000 ? v : undefined);
  const s1 = sig && typeof sig === 'object' ? okSig(sig.ch01) : undefined;
  const s2 = sig && typeof sig === 'object' ? okSig(sig.ch02) : undefined;
  if (s1 || s2) st.signature = { ...(s1 ? { ch01: s1 } : {}), ...(s2 ? { ch02: s2 } : {}) };
  else delete st.signature;
  if (st.chapter === 'prologue') {
    st.chapter = 'ch01';
    st.scene = 'arrival';
    st.player = null;
  }
  return st;
}

const DB_NAME = 'krevlis';
const STORE = 'saves';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'slot' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(STORE, mode);
        const req = run(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve(req.result);
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      }),
  );
}

/** Used when IndexedDB is unavailable (sandboxed frame, private mode). */
const memory = new Map<SlotId, SaveRecord>();
let useMemory = false;

async function withDb<T>(run: () => Promise<T>, fallback: () => T): Promise<T> {
  if (useMemory || typeof indexedDB === 'undefined') {
    useMemory = true;
    return fallback();
  }
  try {
    return await run();
  } catch {
    useMemory = true;
    return fallback();
  }
}

/** True when saves only live for this session. */
export const savesArePersistent = () => !useMemory;

export async function listSaves(): Promise<SaveRecord[]> {
  const all = await withDb(
    () => tx<SaveRecord[]>('readonly', (s) => s.getAll() as IDBRequest<SaveRecord[]>),
    () => [...memory.values()],
  );
  return moveOldAutosave(all);
}

/**
 * Saves made before 2026-12-14 may hold an 'auto' record (the old autosave slot). It moves once into the first
 * empty manual slot so that progress is not lost; with every slot taken it stays where it was, unlisted.
 */
async function moveOldAutosave(all: SaveRecord[]): Promise<SaveRecord[]> {
  const list = all.filter(isSaveRecord);
  const old = all.find((r) => (r?.slot as string) === 'auto');
  const free = SLOT_IDS.find((id) => !list.some((r) => r.slot === id));
  if (!old || !free || useMemory) return list;
  const moved: SaveRecord = { ...old, slot: free, state: normalizeState(old.state) };
  if (!isSaveRecord(moved)) return list;
  await putSave(moved);
  await withDb(
    () => tx('readwrite', (s) => s.delete('auto')),
    () => undefined,
  );
  return [...list, moved];
}

export async function getSave(slot: SlotId): Promise<SaveRecord | undefined> {
  const rec = await withDb(
    () => tx<SaveRecord | undefined>('readonly', (s) => s.get(slot) as IDBRequest<SaveRecord | undefined>),
    () => memory.get(slot),
  );
  return rec && isSaveRecord(rec) ? rec : undefined;
}

export async function putSave(record: SaveRecord): Promise<void> {
  if (!record.slot) return; // a game not saved to a slot has nowhere to go
  memory.set(record.slot, record);
  await withDb(
    () => tx('readwrite', (s) => s.put(record)),
    () => undefined,
  );
}

export async function deleteSave(slot: SlotId): Promise<void> {
  memory.delete(slot);
  await withDb(
    () => tx('readwrite', (s) => s.delete(slot)),
    () => undefined,
  );
}

export async function latestSave(): Promise<SaveRecord | undefined> {
  const all = await listSaves();
  return all.sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

/** A new game held in memory only: nothing is written until the player saves to a slot. */
export async function createNewGame(): Promise<SaveRecord> {
  const now = Date.now();
  const record: SaveRecord = {
    version: SAVE_VERSION,
    slot: null,
    createdAt: now,
    updatedAt: now,
    playTimeSec: 0,
    state: newGameState(),
  };
  // CHAPTER 02 ACT 02's weather (C-03): picked once, here, when a new game starts; kept in the save's ch02 flags
  // (v3 as it is), never picked again in this play. Not in newGameState: that is also the base an old save is read
  // onto, and a pick there would change on every load.
  const w = WEATHERS[Math.floor(Math.random() * WEATHERS.length)];
  record.state.ch02.flags[`weather.${w}`] = true;
  return record;
}

// ---------- export / import ----------

export async function buildExportFile(): Promise<ExportFile> {
  return {
    format: 'krevlis-save',
    version: SAVE_VERSION,
    exportedAt: new Date().toISOString(),
    saves: await listSaves(),
  };
}

export function exportFileName(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `KREVLIS_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}.krevlis.json`;
}

export function parseExportFile(text: string): ExportFile | null {
  try {
    const data = JSON.parse(text) as Partial<ExportFile>;
    if (data.format !== 'krevlis-save' || !Array.isArray(data.saves)) return null;
    if (typeof data.version !== 'number' || data.version > SAVE_VERSION) return null;
    const saves = data.saves.filter(isSaveRecord);
    if (saves.length === 0) return null;
    return { format: 'krevlis-save', version: data.version, exportedAt: String(data.exportedAt ?? ''), saves };
  } catch {
    return null;
  }
}

export async function importSaves(file: ExportFile): Promise<number> {
  for (const rec of file.saves) await putSave({ ...rec, version: SAVE_VERSION, state: normalizeState(rec.state) });
  return file.saves.length;
}

function isSaveRecord(v: unknown): v is SaveRecord {
  if (!v || typeof v !== 'object') return false;
  const r = v as SaveRecord;
  return (
    (SLOT_IDS as readonly (string | null)[]).includes(r.slot) &&
    typeof r.createdAt === 'number' &&
    typeof r.updatedAt === 'number' &&
    typeof r.playTimeSec === 'number' &&
    !!r.state &&
    typeof r.state.chapter === 'string' &&
    typeof r.state.scene === 'string' &&
    Array.isArray(r.state.evidence)
  );
}

export function formatPlayTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
