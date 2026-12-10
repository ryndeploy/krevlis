import { getLang } from '../i18n';

/** A line of chapter text in both languages. */
export interface Tx {
  ko: string;
  en: string;
}

export const tr = (x: Tx): string => x[getLang()] ?? x.ko;
