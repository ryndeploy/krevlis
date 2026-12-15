import type { AppId } from './types';

/**
 * Line icons for the phone, drawn here (static markup, currentColor). App glyphs sit on a rounded tile
 * whose colour comes from CSS, like a phone with a monochrome icon theme. Both phones share these.
 */
const S = (body: string, vb = 24) => `<svg viewBox="0 0 ${vb} ${vb}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const APP: Record<AppId, string> = {
  phone: S('<path d="M7 3.5c-.9 0-2.5 1.4-2.5 3 0 6.6 6.4 13 13 13 1.6 0 3-1.6 3-2.5l-.2-.6-3.6-1.6-1.8 1.8c-2.4-1-4.4-3-5.4-5.4l1.8-1.8L9.7 3.7z"/>'),
  messages: S('<path d="M4 6.5C4 5 5.2 4 6.6 4h10.8C18.8 4 20 5 20 6.5v7c0 1.5-1.2 2.5-2.6 2.5H10l-4.2 3.6V16H6.6C5.2 16 4 15 4 13.5z"/><circle cx="8.6" cy="10" r=".6" fill="currentColor"/><circle cx="12" cy="10" r=".6" fill="currentColor"/><circle cx="15.4" cy="10" r=".6" fill="currentColor"/>'),
  // Relay (the messenger): two passed-along speech bubbles, a made-up brand (no real chat app's mark)
  messenger: S('<path d="M9 4.5h9.5A1.5 1.5 0 0 1 20 6v6a1.5 1.5 0 0 1-1.5 1.5H18v2.8l-2.8-2.8"/><path d="M4 9.5A1.5 1.5 0 0 1 5.5 8h8A1.5 1.5 0 0 1 15 9.5v5a1.5 1.5 0 0 1-1.5 1.5H9.2L6 19v-3h-.5A1.5 1.5 0 0 1 4 14.5z"/>'),
  contacts: S('<circle cx="12" cy="9" r="3.4"/><path d="M5.5 19.5c.9-3.4 3.4-5 6.5-5s5.6 1.6 6.5 5"/>'),
  mail: S('<rect x="3.5" y="6" width="17" height="12.5" rx="1.6"/><path d="M4 7l8 6 8-6"/>'),
  internet: S('<circle cx="12" cy="12" r="7.5"/><path d="M4.8 9.5c3.5 1.8 10.9 1.8 14.4 0M4.8 14.5c3.5-1.8 10.9-1.8 14.4 0"/><ellipse cx="12" cy="12" rx="3.4" ry="7.5"/>'),
  // WEB (app id 'chrome'): a compass rose, not a real browser's mark
  chrome: S('<circle cx="12" cy="12" r="7.8"/><path d="M12 6.2l2 5.8-2 5.8-2-5.8z"/><path d="M12 6.2l2 5.8h-4z" fill="currentColor"/>'),
  camera: S('<rect x="3.5" y="7" width="17" height="12" rx="2.2"/><path d="M8.5 7l1.4-2.4h4.2L15.5 7"/><circle cx="12" cy="13" r="3.4"/>'),
  gallery: S('<rect x="4" y="4.5" width="16" height="15" rx="2.4"/><circle cx="9" cy="9.5" r="1.6"/><path d="M4.5 17l5-5 3.5 3.5 2.5-2.5 4 4"/>'),
  notes: S('<path d="M6 3.8h9l3.5 3.5v12.9H6z"/><path d="M14.8 3.8v3.7h3.7M8.8 11h6.6M8.8 14h6.6M8.8 17h4"/>'),
  calendar: S('<rect x="4" y="5.5" width="16" height="14" rx="1.8"/><path d="M4 9.8h16M8.5 3.6v3.6M15.5 3.6v3.6"/><rect x="8" y="12.6" width="3" height="3" fill="currentColor" stroke="none"/>'),
  recorder: S('<rect x="9" y="3.5" width="6" height="10.5" rx="3"/><path d="M6 11.2c0 3.4 2.7 5.8 6 5.8s6-2.4 6-5.8M12 17v3.5M9 20.5h6"/>'),
  settings: S('<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.3M12 18.2v2.3M3.5 12h2.3M18.2 12h2.3M6 6l1.6 1.6M16.4 16.4L18 18M6 18l1.6-1.6M16.4 7.6L18 6"/><circle cx="12" cy="12" r="6.2"/>'),
  youtube: S('<rect x="3" y="6" width="18" height="12.5" rx="3.6"/><path d="M10.2 9.4v5.6l4.8-2.8z" fill="currentColor"/>'),
  store: S('<path d="M6.2 4.3L18.5 12 6.2 19.7z"/><path d="M6.2 4.3l8.3 9.7M6.2 19.7l8.3-9.7"/>'),
};

export const ICONS = {
  mute: S('<path d="M4 9.5h3.2L11.5 6v12l-4.3-3.5H4z"/><path d="M15 9.5l5 5M20 9.5l-5 5"/>'),
  plane: S('<path d="M12 3.5c.8 0 1.2.8 1.2 1.6V10l7 4v1.8l-7-2v4.6l2 1.6v1.4L12 20.5 8.8 21.4V20l2-1.6v-4.6l-7 2V14l7-4V5.1c0-.8.4-1.6 1.2-1.6z"/>'),
  wifi: S('<path d="M3.5 9.3c4.8-4.2 12.2-4.2 17 0M6.5 12.6c3.1-2.7 7.9-2.7 11 0M9.5 15.8c1.4-1.2 3.6-1.2 5 0"/><circle cx="12" cy="18.6" r=".9" fill="currentColor"/>'),
  signal: S('<path d="M5 19v-2M9 19v-5M13 19v-8M17 19V6" stroke-width="2.4"/>'),
  search: S('<circle cx="10.5" cy="10.5" r="5.5"/><path d="M15 15l4.5 4.5"/>'),
  drawer: S('<g fill="currentColor" stroke="none"><circle cx="7" cy="7" r="1.6"/><circle cx="12" cy="7" r="1.6"/><circle cx="17" cy="7" r="1.6"/><circle cx="7" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="17" cy="12" r="1.6"/><circle cx="7" cy="17" r="1.6"/><circle cx="12" cy="17" r="1.6"/><circle cx="17" cy="17" r="1.6"/></g>'),
  nav_recents: S('<path d="M8 7v10M12 7v10M16 7v10"/>'),
  nav_home: S('<rect x="7" y="7" width="10" height="10" rx="4"/>'),
  nav_back: S('<path d="M14.5 6l-6 6 6 6"/>'),
  in: S('<path d="M18 6L8 16M8 9v7h7"/>'),
  out: S('<path d="M8 16L18 6M11 6h7v7"/>'),
  missed: S('<path d="M4 8l6 6 4-4 6 6"/>'),
  rejected: S('<circle cx="12" cy="12" r="7"/><path d="M7 17L17 7"/>'),
  play: S('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>'),
  pause: S('<path d="M8 5.5v13M16 5.5v13" stroke-width="3"/>'),
  shutter: S('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="6.5" fill="currentColor" stroke="none"/>'),
  back: S('<path d="M14.5 6l-6 6 6 6"/>'),
  call: S('<path d="M7 3.5c-.9 0-2.5 1.4-2.5 3 0 6.6 6.4 13 13 13 1.6 0 3-1.6 3-2.5l-.2-.6-3.6-1.6-1.8 1.8c-2.4-1-4.4-3-5.4-5.4l1.8-1.8L9.7 3.7z" fill="currentColor"/>'),
  send: S('<path d="M4 12l16-7-6 16-3-6z"/>'),
  mic: S('<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M6 11.5c0 3.4 2.7 6 6 6s6-2.6 6-6M12 17.5v3"/>'),
  lens: S('<path d="M4 8.5V6.2C4 5 5 4 6.2 4h2.3M15.5 4h2.3C19 4 20 5 20 6.2v2.3M20 15.5v2.3c0 1.2-1 2.2-2.2 2.2h-2.3M8.5 20H6.2C5 20 4 19 4 17.8v-2.3"/><circle cx="12" cy="12" r="3"/>'),
  person: S('<circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c.8-4 3.6-6 7-6s6.2 2 7 6"/>'),
  person_add: S('<circle cx="10" cy="8.5" r="3.4"/><path d="M3.8 19.5c.8-3.7 3.2-5.5 6.2-5.5 1.6 0 3 .5 4.1 1.4M18 13v6M15 16h6"/>'),
  chat: S('<path d="M12 4.5c4.6 0 8 2.8 8 6.4s-3.4 6.4-8 6.4c-.8 0-1.6-.1-2.4-.3L5.4 19.4l1-3.3C5 14.9 4 13 4 10.9c0-3.6 3.4-6.4 8-6.4z"/>'),
  chat_add: S('<path d="M11 5c-4.2.2-7 2.8-7 6 0 2 1 3.8 2.4 5l-1 3.4 4.2-2.3c.8.2 1.6.3 2.4.3 4.3 0 7.6-2.5 8-5.8M18 3v6M15 6h6"/>'),
  more: S('<g fill="currentColor" stroke="none"><circle cx="6" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18" cy="12" r="1.7"/></g>'),
  gear: S('<circle cx="12" cy="12" r="3"/><path d="M12 3.5l1.6 2.2 2.7-.5.6 2.7 2.5 1.2-1 2.5 1 2.5-2.5 1.2-.6 2.7-2.7-.5L12 20.5l-1.6-2.2-2.7.5-.6-2.7-2.5-1.2 1-2.5-1-2.5 2.5-1.2.6-2.7 2.7.5z"/>'),
  menu: S('<path d="M5 7h14M5 12h14M5 17h14"/>'),
  plus: S('<path d="M12 5v14M5 12h14"/>'),
  emoji: S('<circle cx="12" cy="12" r="8"/><circle cx="9.3" cy="10.3" r=".9" fill="currentColor"/><circle cx="14.7" cy="10.3" r=".9" fill="currentColor"/><path d="M8.8 14.2c1.8 1.8 4.6 1.8 6.4 0"/>'),
  hash: S('<path d="M9.5 4.5L8 19.5M16 4.5l-1.5 15M5 9h14M4.5 15h14"/>'),
  /** Sticker: a small smiling face in a shopping-bag outline, as on the text-message bar. */
  sticker: S('<path d="M5.5 8.5h13l-1 10.5c-.1.9-.8 1.5-1.7 1.5H8.2c-.9 0-1.6-.6-1.7-1.5z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/><circle cx="10" cy="12.6" r=".8" fill="currentColor"/><circle cx="14" cy="12.6" r=".8" fill="currentColor"/><path d="M9.6 15.4c1.3 1.2 3.5 1.2 4.8 0"/>'),
  /** Message-bar picture button: a framed picture (the gallery). */
  picture: S('<rect x="4" y="4.5" width="16" height="15" rx="2.4"/><circle cx="9" cy="9.5" r="1.6"/><path d="M4.5 17l5-5 3.5 3.5 2.5-2.5 4 4"/>'),
  /** Message-bar camera button. */
  cam: S('<rect x="3.5" y="6.5" width="17" height="12.5" rx="2.6"/><circle cx="12" cy="12.8" r="3.3"/><path d="M9 6.5l1-1.8h4l1 1.8"/>'),
  /** Browser start page: the home button. */
  house: S('<path d="M4.5 11L12 4.5l7.5 6.5V19a1 1 0 0 1-1 1H14v-5h-4v5H5.5a1 1 0 0 1-1-1z"/>'),
  /** Browser: a feed card's share button. */
  share: S('<circle cx="17.5" cy="6" r="2.2"/><circle cx="6.5" cy="12" r="2.2"/><circle cx="17.5" cy="18" r="2.2"/><path d="M8.5 11l7-4M8.5 13l7 4"/>'),
  /** Browser: bookmarks. */
  star: S('<path d="M12 4.2l2.3 4.8 5.2.7-3.8 3.6.9 5.2L12 16l-4.6 2.5.9-5.2-3.8-3.6 5.2-.7z"/>'),
  /** Browser: the clock of the history button. */
  clock: S('<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>'),
  /** Voice message: a short waveform. */
  wave: S('<path d="M4 11v2M7 9v6M10 6v12M13 8.5v7M16 10v4M19 11.2v1.6"/>'),
  chevron: S('<path d="M9.5 6l6 6-6 6"/>'),
  trash: S('<path d="M5 7h14M9.5 7V4.8h5V7M7 7l1 12.5h8L17 7"/>'),
  // in-call screen
  // record: a ring with a dot (the cassette it was read as an empty box at this size)
  c_record: S('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.6" fill="currentColor" stroke="none"/>'),
  c_video: S('<rect x="3.5" y="7" width="11.5" height="10" rx="1.6"/><path d="M15 10.6l5.5-3v8.8l-5.5-3z"/>'),
  c_bt: S('<path d="M7.5 8l9 8-4.5 4V4l4.5 4-9 8"/>'),
  c_speaker: S('<path d="M4 9.5h3.2L11.5 6v12l-4.3-3.5H4z"/><path d="M14.5 9.5c1.3 1.4 1.3 3.6 0 5M17 7.5c2.4 2.5 2.4 6.5 0 9"/>'),
  c_mute: S('<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M6 11.5a6 6 0 0 0 12 0M12 17.5v3M4.5 4.5l15 15"/>'),
  c_keypad: S('<g fill="currentColor" stroke="none"><circle cx="7" cy="5" r="1.3"/><circle cx="12" cy="5" r="1.3"/><circle cx="17" cy="5" r="1.3"/><circle cx="7" cy="10" r="1.3"/><circle cx="12" cy="10" r="1.3"/><circle cx="17" cy="10" r="1.3"/><circle cx="7" cy="15" r="1.3"/><circle cx="12" cy="15" r="1.3"/><circle cx="17" cy="15" r="1.3"/><circle cx="12" cy="20" r="1.3"/></g>'),
  c_hangup: S('<path d="M3.2 13.6c4.9-4.4 12.7-4.4 17.6 0l-1.9 2.6-3.6-1.2v-2.4a9.8 9.8 0 0 0-6.6 0V15l-3.6 1.2z" fill="currentColor"/>'),
  c_answer: S('<path d="M7 3.5c-.9 0-2.5 1.4-2.5 3 0 6.6 6.4 13 13 13 1.6 0 3-1.6 3-2.5l-.2-.6-3.6-1.6-1.8 1.8c-2.4-1-4.4-3-5.4-5.4l1.8-1.8L9.7 3.7z" fill="currentColor"/>'),
};

export function icon(app: AppId): string {
  return APP[app];
}
