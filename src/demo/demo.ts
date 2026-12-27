import { h, input, sleep } from '../core/stage';
import { applyI18n, getLang, onLangChange } from '../i18n';
import css from './demo.css?inline';

/**
 * The CHAPTER 01 demo's own pieces (`vite build --mode demo`): the closing card's words and link, and what the player
 * is told when the page around the game keeps something from it (it plays inside another site's frame). Every use of
 * this file stands behind `__DEMO__`, so the normal build holds none of it.
 */
const SITE = 'https://ryngame.com';

const TEXT = {
  ko: {
    end: '데모 끝',
    thanks: 'CHAPTER 01 데모는 여기까지입니다. 플레이해 주셔서 감사합니다.',
    more: 'RYN GAME에서 다른 게임도 만나 보세요.',
    site: 'RYN GAME 열기',
    tab: '새 탭에서 열기',
    close: '닫기',
    lock: '이 창에서는 마우스를 고정할 수 없습니다. 마우스를 누른 채 끌면 시점이 움직입니다.',
    full: '이 창에서는 전체 화면으로 바꿀 수 없습니다.',
    save: '이 창에서는 저장이 남지 않습니다. 창을 닫거나 새로고침하면 저장한 기록이 사라집니다.',
    hint: '새 탭에서 열면 될 수도 있습니다.',
    blocked: '새 탭이 막혔습니다. 아래 주소를 복사해 주소창에 붙여 넣으십시오.',
  },
  en: {
    end: 'End of demo',
    thanks: 'This is where the CHAPTER 01 demo ends. Thank you for playing.',
    more: 'Find more games at RYN GAME.',
    site: 'Open RYN GAME',
    tab: 'Open in a new tab',
    close: 'Close',
    lock: 'The mouse cannot be locked in this window. Hold a mouse button and drag to look around.',
    full: 'This window cannot switch to fullscreen.',
    save: 'Saves are not kept in this window. They are lost when it is closed or reloaded.',
    hint: 'Opening the game in a new tab may fix it.',
    blocked: 'The new tab was blocked. Copy the address below into the address bar.',
  },
} as const;
type Key = keyof (typeof TEXT)['ko'];
const say = (k: Key): string => TEXT[getLang()][k];

/** Playing inside another page, at an address a tab could open. */
const framed = (): boolean => window.self !== window.top && /^https?:$/.test(location.protocol);

// ------------------------------------------------------------ the closing card

/** The closing card's demo part: the end, the way to the site, and its address in letters (a frame may block the link). */
export function demoEndNodes(): HTMLElement[] {
  return [
    h('div', { class: 'ch-end-next demo-end', text: say('end') }),
    h('div', { class: 'demo-end-text' }, [h('div', { text: say('thanks') }), h('div', { text: say('more') })]),
    h('a', { class: 'ch-end-btn demo-end-link', href: SITE, target: '_blank', rel: 'noopener', text: say('site') }),
    h('div', { class: 'demo-address', text: SITE }),
  ];
}

/** The closing card by itself, for a save from beyond the demo. Resolves when the player leaves it (the card stays up). */
export async function showDemoEnd(stage: HTMLElement): Promise<void> {
  const title = h('button', { class: 'ch-end-btn', type: 'button', i18n: 'end.toTitle' });
  const root = h('div', { class: 'ch-end' }, [...demoEndNodes(), title]);
  applyI18n(root);
  stage.append(root);
  requestAnimationFrame(() => root.classList.add('is-on'));
  await sleep(400);
  await new Promise<void>((resolve) => {
    const layer = {
      onKey: (e: KeyboardEvent) => {
        if (['Enter', 'NumpadEnter', 'Space', 'Escape'].includes(e.code)) done();
        return true;
      },
    };
    const done = () => {
      input.remove(layer);
      resolve();
    };
    title.addEventListener('click', done);
    input.push(layer);
  });
}

// ------------------------------------------------------------ inside another page

export type Trouble = 'lock' | 'full' | 'save';
const told = new Set<Trouble>();
let notice: HTMLElement | null = null;

/** Opens the game's own address in a tab of its own; where that is blocked, shows the address to copy. */
function openTab(): void {
  const w = window.open(location.href, '_blank');
  if (w) {
    try {
      w.opener = null;
    } catch {
      /* a frame without its own origin may not touch the new tab: it is open, which is all that counts */
    }
    return;
  }
  show(say('blocked'), h('div', { class: 'demo-address', text: location.href }));
}

const tabButton = (): HTMLElement => {
  const b = h('button', { class: 'demo-tab', type: 'button', tabindex: '-1', text: say('tab') });
  b.addEventListener('click', () => {
    b.blur();
    openTab();
  });
  return b;
};

/** The title's "open in a new tab" (only inside another page). */
export function openTabButton(): HTMLElement | null {
  if (!framed()) return null;
  const b = tabButton();
  b.classList.add('demo-tab--title');
  onLangChange(() => (b.textContent = say('tab')));
  return b;
}

function show(text: string, extra: HTMLElement | null): void {
  notice?.remove();
  const x = h('button', { class: 'demo-tab', type: 'button', tabindex: '-1', text: say('close') });
  const el = h('div', { class: 'demo-notice', role: 'status' }, [h('p', { text }), extra, h('div', { class: 'demo-notice-row' }, [framed() && !extra ? tabButton() : null, x])]);
  x.addEventListener('click', () => el.remove());
  document.getElementById('app')!.append(el);
  notice = el;
  if (!extra) window.setTimeout(() => el.remove(), 15000); // it lies over the game's own papers; the address stays
}

/** Tells the player, once for each, what does not work here and what to do instead. */
export function tell(what: Trouble): void {
  if (told.has(what)) return;
  told.add(what);
  show(framed() ? `${say(what)} ${say('hint')}` : say(what), null);
}

/** Watches for a refused mouse lock, and keeps presses on the demo's own buttons from the game's "press any key". */
export function initDemo(): void {
  document.head.append(h('style', { text: css }));
  document.title = 'KREVLIS — CHAPTER 01 DEMO'; // the tab too: never taken for the full game
  let held = false;
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement) return;
    held = true;
    notice?.remove(); // the cursor is gone: nothing on it could be pressed
  });
  // the game asks twice (raw mouse first), so wait for the second answer; once a lock has held here, a refusal is only
  // the browser's short wait after ESC
  document.addEventListener('pointerlockerror', () => window.setTimeout(() => !held && tell('lock'), 500));
  for (const t of ['pointerdown', 'mousedown'])
    window.addEventListener(t, (e) => (e.target as Element | null)?.closest?.('.demo-tab, .demo-notice') && e.stopImmediatePropagation(), true);
}
