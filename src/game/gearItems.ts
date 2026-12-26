import { audio } from '../systems/audio';
import type { PhoneState } from '../systems/save';
import { cannotCharge, batteryPct, GEAR, phoneLevel, type GearState } from './gear';
import type { InventoryItem } from './types';

/**
 * Spare cells and the power bank as the inventory shows them, and the swap itself: the same in every chapter
 * (2026-12-26). Cells are for the flashlight only, the bank for Aaron's phone only. Equipment data (gear.ts), not
 * inventory entries of the save.
 */

/** Listed once a cell has been picked up; with none left the slot stays and the swap is refused. */
export function cellItem(g: GearState, swapping: boolean): InventoryItem | null {
  if (!g.picked.length && !g.spares) return null;
  const n = g.spares;
  const it: InventoryItem = {
    id: 'spare_battery',
    name: { ko: '예비 건전지', en: 'Spare battery' },
    summary: { ko: `손전등용 D형 건전지. ${n}개 남음.`, en: `D cells for the flashlight. ${n} left.` },
    detail: {
      ko: '손전등 뒤 뚜껑을 돌려 열고 다 쓴 건전지를 빼낸 뒤 새 건전지를 넣는다. 갈아 끼우는 동안은 불이 꺼진다.',
      en: 'Unscrew the tail cap, drop the spent cell, slide a new one in. The light is out while you swap.',
    },
    place: { ko: '에런의 장비', en: "Aaron's kit" },
    at: '',
    used: 0,
    usable: n > 0 && !swapping,
    useLabel: { ko: '건전지 교체', en: 'Swap battery' },
    state: { ko: `${n}개`, en: `×${n}` },
    count: n,
  };
  if (n <= 0) it.noUseText = { ko: '예비 건전지가 없다.', en: 'No spare battery.' };
  return it;
}

/** The bank: its charge, the phone's, and the one button that plugs it in or unplugs it. */
export function bankItem(g: GearState, phone: PhoneState): InventoryItem {
  const pct = batteryPct(g.bank.charge);
  const ph = Math.round(phoneLevel(phone));
  const on = g.bank.connected;
  const why = on ? null : cannotCharge(g, phone);
  const it: InventoryItem = {
    id: 'power_bank',
    name: { ko: '보조배터리', en: 'Power bank' },
    summary: { ko: `휴대폰 충전용. 잔량 ${pct}%. 휴대폰 ${ph}%.`, en: `Charges the phone. ${pct}% left. Phone at ${ph}%.` },
    detail: {
      ko: '케이블을 휴대폰에 꽂으면 충전된다. 꽂은 채로 휴대폰을 쓸 수 있다. 다 차거나 보조배터리가 비면 저절로 멈춘다. 보조배터리는 차를 타고 가는 동안 채워진다.',
      en: 'Plug the cable into the phone to charge it. The phone still works while plugged in. It stops by itself when the phone is full or the bank runs dry. The bank itself fills up during a drive.',
    },
    place: { ko: '에런의 장비', en: "Aaron's kit" },
    at: '',
    used: 0,
    usable: on || !why,
    useLabel: on ? { ko: '분리하기', en: 'Unplug' } : { ko: '휴대폰에 연결', en: 'Plug into phone' },
    state: on ? { ko: `휴대폰 충전 중 · ${pct}%`, en: `Charging phone · ${pct}%` } : { ko: `${pct}%`, en: `${pct}%` },
    meter: pct,
  };
  if (why === 'bankEmpty') it.noUseText = { ko: '보조배터리가 비었다. 차를 타면 채워진다.', en: 'The power bank is empty. It fills up in the car.' };
  else if (why === 'full') it.noUseText = { ko: '휴대폰 배터리가 이미 가득 차 있다.', en: 'The phone is already full.' };
  return it;
}

/** Plugs the bank into the phone or unplugs it. Returns the notice to show. */
export function toggleBank(g: GearState, phone: PhoneState): 'gear.unplugged' | 'gear.full' | 'gear.bankEmpty' | 'gear.charging' {
  if (g.bank.connected) {
    g.bank.connected = false;
    audio.cableOut();
    return 'gear.unplugged';
  }
  const why = cannotCharge(g, phone);
  if (why) {
    audio.locked();
    return why === 'full' ? 'gear.full' : 'gear.bankEmpty';
  }
  g.bank.connected = true;
  audio.cableIn();
  return 'gear.charging';
}

/**
 * Swaps in a spare cell: the beam goes out, the cap comes off and the old cell out, the new one in and the cap on
 * (two sounds, about 1.4 s of game time), then a full battery. False when it was cut short (the chapter closed).
 */
export async function swapCell(g: GearState, wait: (ms: number) => Promise<void>, gone: () => boolean): Promise<boolean> {
  const relight = g.flashlight.on || g.flashlight.battery <= 0;
  g.flashlight.on = false;
  audio.batteryOut();
  await wait(GEAR.swapOutMs);
  audio.batteryIn();
  await wait(GEAR.swapInMs);
  if (gone()) return false;
  g.spares -= 1;
  g.flashlight.battery = 100;
  g.flashlight.on = relight;
  return true;
}
