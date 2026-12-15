import { newCh02State, newGameState, type SaveRecord, SAVE_VERSION } from '../../systems/save';

/**
 * Test builds only (config.ts CH02_TEST): a record as if CHAPTER 01 had just been finished, so CHAPTER 02 can be
 * played without replaying CHAPTER 01. It holds the five required pieces plus the victim's phone, the calendar,
 * the photo and the cups (the phone opens the car-call and Maya branches). Nothing is written to a slot.
 */
const HAVE = ['scrawl', 'body', 'idcard', 'calendar', 'phone', 'photo', 'cups', 'chain', 'recorder'] as const;
const AT: Record<string, string> = {
  scrawl: '04:43', body: '04:45', idcard: '04:46', calendar: '04:47', phone: '04:48',
  photo: '04:50', cups: '04:51', chain: '04:52', recorder: '04:55',
};

export function ch02TestRecord(): SaveRecord {
  const st = newGameState();
  st.chapter = 'ch02';
  st.scene = 'a01.stairs';
  st.evidence = [...HAVE];
  st.examined = [...HAVE];
  for (const id of HAVE) st.evidenceAt[id] = AT[id];
  st.log = ['arrive', 'enter', 'power', 'scrawl', 'blood_door', 'body', 'idcard', 'calendar', 'phone', 'photo', 'cups', 'chain', 'leave'];
  st.flags = { arrived: true, entered: true, requiredDone: true, tape: true, david: true, noahDone: true, left: true };
  st.ch02 = newCh02State();
  const now = Date.now();
  return { version: SAVE_VERSION, slot: null, createdAt: now, updatedAt: now, playTimeSec: 600, state: st };
}
