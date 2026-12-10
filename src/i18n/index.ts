import { STRINGS, type Lang, type StringKey } from './strings';

export type { Lang, StringKey };

let current: Lang = 'ko';
const listeners = new Set<() => void>();

export function t(key: StringKey): string {
  return STRINGS[current][key] ?? STRINGS.ko[key] ?? key;
}

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang): void {
  if (lang === current) return;
  current = lang;
  document.documentElement.lang = lang;
  applyI18n(document.body);
  listeners.forEach((fn) => fn());
}

export function onLangChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Re-renders every element carrying data-i18n under root. */
export function applyI18n(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n as StringKey);
  });
}

export const LANG_LABELS: Record<Lang, string> = { ko: '한국어', en: 'English' };
