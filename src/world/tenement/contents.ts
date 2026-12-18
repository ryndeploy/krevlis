import type { Tx } from '../../game/text';

/**
 * What a chapter puts on and in the building's shared things (design v2.6, 4 and 7).
 *
 * The building (build.ts) makes the things themselves, the same in every chapter: the two lifts with their notices, the
 * parcel ledger on its stand, the L of mailboxes. Whether the lifts work and what is written in the ledger change from
 * chapter to chapter, so a chapter's data says so here; the building only reads it.
 */

/** Whose hand a row is in (the same pens as the scene log, game/signLog.ts). */
export type Pen = 'pen' | 'brush' | 'gaegu' | 'gamja';

/** One line of the parcel ledger: date, unit, who it is for, what it is, and the signature of whoever took it. */
export interface LedgerRow {
  date: string;
  unit: string;
  to: Tx;
  item: Tx;
  /** Signed for when taken (a scribble, no name); not signed while the parcel is still in the pile. */
  signed: boolean;
  pen?: Pen;
}

/** A letter lying in a mailbox, seen from the front through its door: who it is for, and its postmark. */
export interface Envelope {
  /** The address, handwritten, a line each. */
  address: string[];
  /** The postmark's date, as stamped. */
  postmark: string;
  /** No sender written on it. */
  noSender: boolean;
}

export interface TenementContents {
  /** Both lifts out of order: doors shut, a handwritten notice taped on each, indicators dark, the call button dead. */
  liftsOut: boolean;
  /** The ledger's open page, top to bottom. Empty: a ruled page with nothing written yet. */
  ledger: LedgerRow[];
  /** What is in 307's mailbox, looked at through its door (the box stays shut). None: nothing to look at there. */
  mail307?: Envelope;
}
