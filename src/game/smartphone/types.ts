import type { Tx } from '../text';

/**
 * Data for one smartphone (the victim's, or Aaron's). The OS (os.ts) and the apps (apps.ts) are shared;
 * each phone brings its own PhoneData and HomeLayout, so the two phones never share contacts or messages.
 * Days are 'YYYY-MM-DD', times 'HH:MM' (24 h). The case night is 2026-02-14 (a Saturday).
 */

export type AppId =
  | 'phone'
  | 'messages'
  | 'messenger'
  | 'contacts'
  | 'mail'
  | 'internet'
  | 'chrome'
  | 'camera'
  | 'gallery'
  | 'notes'
  | 'calendar'
  | 'recorder'
  | 'settings'
  | 'youtube'
  | 'store';

/** Something on the phone that matters: `ev` can be registered as evidence, `log` goes to the case log when seen. */
export interface Clue {
  ev?: string;
  log?: string;
  /** Shown only once this story flag (or evidence id) is set. */
  flag?: string;
}

export interface Contact {
  id: string;
  name: Tx;
  number: string;
  /** Second line: team, relation. */
  sub?: Tx;
  fav?: boolean;
  email?: string;
  /** Their picture (an image URL); without it the first letter of the name. */
  photo?: string;
}

export interface CallRec extends Clue {
  /** Contact id, or a bare number. */
  who: string;
  dir: 'in' | 'out' | 'missed' | 'rejected';
  day: string;
  time: string;
  /** Seconds. */
  dur?: number;
}

export interface Msg extends Clue {
  /** Contact id, or 'me'. */
  from: string;
  text: Tx;
  day: string;
  time: string;
  /** Photo id from PhoneData.photos. */
  attach?: string;
  /** Deleted on the phone: only in the trash folder. */
  deleted?: boolean;
  /** How many members have not read it yet (group chats). */
  unread?: number;
}

export interface Thread {
  id: string;
  /** Group name; one-to-one threads use the other member's name. */
  title?: Tx;
  members: string[];
  msgs: Msg[];
  promo?: boolean;
}

export interface Note extends Clue {
  id: string;
  title: Tx;
  body: Tx;
  day: string;
  time: string;
  pinned?: boolean;
}

export interface WebPage extends Clue {
  id: string;
  title: Tx;
  url: string;
  body: Tx;
}

export interface Visit extends Clue {
  page: string;
  day: string;
  time: string;
}

export interface Search extends Clue {
  q: Tx;
  day: string;
  time: string;
}

export interface BrowserData {
  pages: WebPage[];
  history: Visit[];
  bookmarks: string[];
  searches: Search[];
}

export interface Photo extends Clue {
  id: string;
  /** Image URL (bundled asset or data URL). */
  src: string;
  album: Tx;
  day: string;
  time: string;
  caption: Tx;
  detail?: Tx;
  /** In the trash, with the day it was deleted. */
  deleted?: string;
}

export interface Recording extends Clue {
  id: string;
  title: Tx;
  day: string;
  time: string;
  /** Seconds. */
  length: number;
  transcript: Tx;
  /** The memo itself, the whole `length` of it (src/assets/voice). Without it the app plays a murmur. */
  voice?: string;
}

export interface CalEvent extends Clue {
  id: string;
  day: string;
  time?: string;
  title: Tx;
  note?: Tx;
  kind: 'personal' | 'work' | 'case';
}

export interface Mail extends Clue {
  id: string;
  folder: 'inbox' | 'sent' | 'spam';
  from: Tx;
  addr: string;
  subject: Tx;
  day: string;
  time: string;
  body: Tx;
}

export interface Video {
  id: string;
  title: Tx;
  channel: Tx;
  /** "m:ss" */
  length: string;
  views?: Tx;
  /** CSS background standing in for the thumbnail. */
  tone: string;
}

export interface YouTubeData {
  videos: Video[];
  history: (Clue & { video: string; day: string; time: string })[];
  searches: Search[];
  subs: { name: Tx; sub: Tx }[];
  saved: string[];
}

export interface StoreApp {
  id: string;
  name: Tx;
  dev: string;
  version: string;
  size: string;
  installed: string;
  about: Tx;
  perms?: Tx;
}

export interface StoreData {
  apps: StoreApp[];
  updates: { app: string; day: string; version: string; note: Tx }[];
  downloads: (Clue & { app: Tx; day: string; time: string; action: Tx })[];
}

export interface DeviceInfo {
  model: string;
  os: string;
  number: string;
  storage: Tx;
  carrier: string;
  battery: number;
  wifi: { name: string; secure: boolean; connected?: boolean }[];
}

export interface PhoneData {
  owner: Tx;
  /** The owner's profile picture (an image URL); without it the profile shows the name's first letter. */
  ownerPhoto?: string;
  device: DeviceInfo;
  /** The day it is on the phone. */
  today: string;
  contacts: Contact[];
  calls: CallRec[];
  threads: Thread[];
  /** Messenger chat rooms (Aaron). */
  chats: Thread[];
  mail: Mail[];
  notes: Note[];
  internet: BrowserData;
  chrome: BrowserData;
  photos: Photo[];
  recordings: Recording[];
  calendar: CalEvent[];
  youtube: YouTubeData;
  store: StoreData;
}

/** A home-screen folder: a tile with the apps' small icons, opening into a panel. */
export interface HomeFolder {
  folder: Tx;
  apps: AppId[];
}

/** Home screen arrangement: the two phones share icons but not their layout. */
export interface HomeLayout {
  /** CSS background of the home screen. */
  wallpaper: string;
  /** Top of the home screen. */
  top: 'clock' | 'agenda';
  grid: (AppId | HomeFolder)[];
  dock: AppId[];
  /** Shows a search bar above the dock. */
  search: boolean;
  /** Icon tint class. */
  theme: 'grey' | 'teal';
}
