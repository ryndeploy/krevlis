/**
 * WEST TENEMENTS — which doors stand open in a chapter or an ACT, in one table (2026-12-20).
 *
 * Every door the building can lock is listed by one key:
 *  - a unit by its number, as on its plate: '307', '214', '120' (floor number + two digits, plan.ts NUM:
 *    01-24 on 2F-4F, 01-20 on 1F, in walking order from the stairwell);
 *  - any other door by '<floor>:<door id>' from plan.ts: '2F:stair', 'B1:stair', '3F:fire', '1F:dOF'.
 * CHAPTER 02 ACT 01 (design): 2F's corridor door locked (the lit corridor through its glass), B1's stair door locked
 * with its 'CAM 03' sticker, 1F's stair door wedged open; all of these by leaving them out or 'open' below.
 * A door not in the table is locked. 'open' wedges it open (build.ts propOpen): a unit opened here shows no room
 * behind it yet, so a unit is only opened once its inside is built for that ACT.
 * The lifts are out of order (contents.ts liftsOut), not in this table.
 */

export type DoorLock = 'locked' | 'open';
export type DoorTable = Readonly<Record<string, DoorLock>>;

/** Nothing open: every unit, stair door, fire door and staff door locked. */
export const ALL_LOCKED: DoorTable = {};

/**
 * CHAPTER 02 ACT 04 (by day, with the caretaker Walt Cooper): 3F's stair door and its fire door stand open as well as
 * 1F's stair door, and in B1 the workshop (C2) and the electrical room (D1). B1's own stair door opens during the ACT.
 */
export const ACT04_DOORS: DoorTable = { '1F:stair': 'open', '3F:stair': 'open', '3F:fire': 'open', 'B1:dC2': 'open', 'B1:dD1': 'open' };

/** The state of one door (a unit number or '<floor>:<door id>'). */
export function doorState(table: DoorTable | undefined, key: string): DoorLock {
  return table?.[key] ?? 'locked';
}

/** True for a unit's key (its number) rather than '<floor>:<door id>'. */
export function isUnitKey(key: string): boolean {
  return /^\d{3}$/.test(key);
}
