/**
 * Build switches for work in progress (2026-12-15/16). All are off in the normal build, so the public game still
 * plays CHAPTER 01 as before and ends at its card ("CHAPTER 02 — currently in development"). Turn them on only for
 * a test build:
 *   VITE_CH02=1       the CHAPTER 01 end card offers "continue" into CHAPTER 02, and ch02 saves load
 *   VITE_CH02_TEST=1  (with VITE_CH02) "New game" starts CHAPTER 02 straight away, from a finished CHAPTER 01
 *   VITE_CH01_EXT=1   CHAPTER 01's longer version: the walk in (street, lobby and scene log, stairs up to the third
 *                     floor) before the corridor, and the report to Ellis before leaving (she passes it to David)
 */
export const CH02_ENABLED = import.meta.env.VITE_CH02 === '1';
export const CH02_TEST = CH02_ENABLED && import.meta.env.VITE_CH02_TEST === '1';
export const CH01_EXT = import.meta.env.VITE_CH01_EXT === '1';
