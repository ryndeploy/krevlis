/**
 * WEST TENEMENTS — the building's floor plan data (design v2.5, STEP 4).
 *
 * src/world/tenement/ is the building every chapter shares (KREVLIS is one game, West Tenements one place); no
 * chapter folder holds a copy of it, and chapters/ch02 (an old version to be rebuilt) is not a reference for it.
 *
 * One world for every chapter: CHAPTER 01's 3F corridor and 307 keep their coordinates (+z north, -x east, y up,
 * metres). Walls, floors, doors and colliders are built from this data; nothing in it is drawn by itself.
 * Room, door and window ids follow the design page's JSON.
 *
 * Decisions in force (2026-12-17, kept in v2.5):
 *  - B1 D3 is the 환기·배관 설비실 and dD3 its 설비실 door (a staff door, v2.5); 2F–4F D3 stay ordinary units.
 *  - YARD (front yard depth) is 15.65 m: the main door's plane z 12.4 to the pavement z -3.25.
 *  - front = inside face of the main door (z 12.5), entrance = outside face (z 12.3); main door centre x -19.45.
 *  - the street zone moves by a 180° turn: see streetToNew.
 */

export type FloorId = 'B1' | '1F' | '2F' | '3F' | '4F';
export type RoomKind = 'unit' | 'corr' | 'common' | 'lobby' | 'booth' | 'stair' | 'elev' | 'svc' | 'locked' | 'wall';
export type DoorKind = 'unit' | 'main' | 'fire' | 'staff' | 'stair' | 'elev' | 'rear' | 'locked' | 'svc';
/** 'x' = the door sits on a line of constant x (a wall running along z); 'z' = the other way round. */
export type Axis = 'x' | 'z';

export interface PlanRoom {
  id: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  kind: RoomKind;
  label: string;
  sub: string;
  /** Where the label sits, when it is not the room's centre. */
  lx?: number;
  lz?: number;
}
export interface PlanDoor {
  id: string;
  /** Which axis the wall is on: 'x' = wall at x = at, opening spans z a..b. */
  o: Axis;
  at: number;
  a: number;
  b: number;
  kind: DoorKind;
  label: string;
}
export interface PlanWindow {
  o: Axis;
  at: number;
  a: number;
  b: number;
}
export interface PlanMark {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  label: string;
  /** Which face the label reads from (only 'east' is used). */
  side?: 'east';
  /** 'sign' = a wayfinding sign hung from the ceiling; otherwise furniture on the floor or wall. */
  kind?: 'sign';
}
export interface PlanFloor {
  id: FloorId;
  /** Floor height (m). Slabs are 0.2 thick, below this height. */
  y: number;
  rooms: PlanRoom[];
  doors: PlanDoor[];
  windows: PlanWindow[];
  marks: PlanMark[];
}

/** Floor heights. The roof is 12.0; the lift pits reach -4.2. */
export const LEVELS: Record<FloorId, number> = { B1: -3, '1F': 0, '2F': 3, '3F': 6, '4F': 9 };
export const ROOF_Y = 12;
export const PIT_Y = -4.2;
export const FLOOR_IDS: FloorId[] = ['B1', '1F', '2F', '3F', '4F'];

/** The outer wall, closed, in the order of the design (x, z). */
export const OUTLINE: ReadonlyArray<readonly [number, number]> = [
  [7.95, -3.25], [1.1, -3.25], [1.1, -1.0], [-1.1, -1.0], [-1.1, -3.25], [-10.45, -3.25], [-10.45, 12.4],
  [-50.9, 12.4], [-50.9, 27.6], [7.95, 27.6],
];

/** The front yard depth (main door plane z 12.4 to the pavement z -3.25). */
export const YARD = 15.65;
/** Main door centre x and its two anchors: front = inside face (lobby side), entrance = outside face (yard side). */
export const MAIN_X = -19.45;
export const FRONT = { x: MAIN_X, y: 0, z: 12.5 } as const;
export const ENTRANCE = { x: MAIN_X, y: 1.15, z: 12.3 } as const;
/** The guard's seat in the booth, facing the booth window (+x). */
export const GUARD_SEAT = { x: -21.5, y: 0, z: 13.9, yaw: -Math.PI / 2 } as const;

/** Stair geometry (shared by every floor): north of the east corridor, facing the lobby. */
export const STAIR = {
  x0: -8.3, x1: -12.7, z0: 21.35, z1: 27.35,
  /** The landing at the floor (z 21.35..22.95), the flights (22.95..25.75), the mid landing (25.75..27.35). */
  landZ: 22.95, midZ: 25.75,
  /** Flight A climbs (outer half, x -10.6..-12.7), flight B (inner half, x -8.3..-10.4); divider x -10.4..-10.6. */
  aX0: -10.6, aX1: -12.7, bX0: -8.3, bX1: -10.4,
  /** Rise of one half-flight (a floor of 3.0 m is two halves). */
  halfRise: 1.5,
  /** The stair door on every floor (south wall). */
  doorZ: 21.28, doorX0: -9.05, doorX1: -10.05,
} as const;

/** Two lifts side by side, the same size and behaviour; one call button between their doors. */
export const LIFTS = [
  { id: 'EV', door: 'elev', x0: -12.85, x1: -15.05, doorX0: -13.5, doorX1: -14.4 },
  { id: 'EV2', door: 'elev2', x0: -15.2, x1: -17.4, doorX0: -15.85, doorX1: -16.75 },
] as const;
export const LIFT = {
  z0: 21.35, z1: 23.55, doorZ: 21.28,
  /** Shaft interior 2.2 × 2.2, car interior 1.4 × 1.5 × 2.3, doors 0.9 × 2.1 opening from the middle. */
  car: { w: 1.4, d: 1.5, h: 2.3 },
  door: { w: 0.9, h: 2.1 },
  callX: -15.12,
  stops: ['B1', '1F', '2F', '3F', '4F'] as FloorId[],
  speed: 1.0, doorTime: 1.2, holdTime: 4,
  machineRoom: { y0: 12, y1: 14.8 },
} as const;

/**
 * The game's existing anchor ids and the plan doors they become (STEP 3, kept in v2.5).
 * door2f/3f/4f are the stair doors of 2F/3F/4F; CHAPTER 01's 'stairs' door is the 3F west wing fire door.
 */
export const ANCHOR_DOORS: Record<string, { floor: FloorId; door: string }> = {
  door2f: { floor: '2F', door: 'stair' },
  door3f: { floor: '3F', door: 'stair' },
  door4f: { floor: '4F', door: 'stair' },
  stairs: { floor: '3F', door: 'fire' },
  front: { floor: '1F', door: 'main' },
  entrance: { floor: '1F', door: 'main' },
  boothDoor: { floor: '1F', door: 'dBO' },
};

const TOL = 1e-6;
function room(id: string, xa: number, xb: number, za: number, zb: number, kind: RoomKind, label: string, sub = '', lx?: number, lz?: number): PlanRoom {
  return { id, x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: Math.min(za, zb), z1: Math.max(za, zb), kind, label, sub, lx, lz };
}
function door(id: string, o: Axis, at: number, a: number, b: number, kind: DoorKind, label = ''): PlanDoor {
  return { id, o, at, a: Math.min(a, b), b: Math.max(a, b), kind, label };
}
function win(o: Axis, at: number, a: number, b: number): PlanWindow {
  return { o, at, a: Math.min(a, b), b: Math.max(a, b) };
}
function mark(x0: number, x1: number, z0: number, z1: number, label: string, side?: 'east'): PlanMark {
  return { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), label, side };
}
function sign(x0: number, x1: number, z0: number, z1: number, label: string): PlanMark {
  return { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), label, kind: 'sign' };
}

/** The east wing's six bays each side of its corridor: x0 = -22.3 - 4.75k, 4.6 wide. */
const EAST: { k: number; x0: number; x1: number; cx: number }[] = [];
for (let k = 0; k < 6; k++) {
  const x0 = -22.3 - k * 4.75;
  const x1 = x0 - 4.6;
  EAST.push({ k, x0, x1, cx: (x0 + x1) / 2 });
}

/** Rooms that stand on every floor (B1 gives them other uses). */
const SHELL: [string, number, number, number, number][] = [
  ['A1', -10.2, -1.25, -3, 7], ['A2', -10.2, -1.25, 7.15, 12.25],
  ['B1', 1.25, 7.7, -3, 4.9], ['B2', 1.25, 7.7, 5.05, 12.25], ['B3', 1.25, 7.7, 12.55, 20.0], ['B4', 1.25, 7.7, 20.15, 27.35],
  ['C2', -16.45, -22.15, 12.55, 19.25],
  ['D1', -1.25, -8.15, 21.35, 27.35], ['D2', -17.55, -22.15, 21.35, 27.35],
];
for (const e of EAST) SHELL.push(['C' + (e.k + 3), e.x0, e.x1, 12.55, 19.25], ['D' + (e.k + 3), e.x0, e.x1, 21.35, 27.35]);

/**
 * Unit numbers (2026-12-20, 룡 확정): no gaps, in the order met walking out of the stairwell — east along the east
 * corridor, south down the west corridor, back to its north end, then west to the end of the east corridor.
 * 05-08 stay where CHAPTER 01's 3F has 305, 306, 307, 308 (A2, B1, A1, B2). 2F-4F: 01-24. 1F (no S1, S2, C1, C2:
 * the lobby and the office) runs 01-20 in the same order.
 */
const NUM: Record<string, string> = {
  S2: '01', D1: '02', S1: '03', B3: '04', A2: '05', B1: '06', A1: '07', B2: '08', B4: '09', C1: '10', C2: '11', D2: '12',
  C3: '13', D3: '14', C4: '15', D4: '16', C5: '17', D5: '18', C6: '19', D6: '20', C7: '21', D7: '22', C8: '23', D8: '24',
};
const NUM_1F: Record<string, string> = {
  D1: '01', B4: '02', B3: '03', A2: '04', B1: '05', A1: '06', B2: '07', D2: '08', C3: '09', D3: '10', C4: '11', D4: '12',
  C5: '13', D5: '14', C6: '15', D6: '16', C7: '17', D7: '18', C8: '19', D8: '20',
};
const B1_USE: Record<string, string> = {
  A1: '창고 칸 1', A2: '창고 칸 2', B1: '창고 칸 3', B2: '창고 칸 4', B3: '보일러실', B4: '펌프·물탱크실', C1: '쓰레기 집하장',
  C2: '관리 창고', C3: '빈 방', D1: '전기실', D2: '창고 칸 5', D3: '환기·배관 설비실', C4: '창고 칸 6', D4: '창고 칸 7',
  C5: '창고 칸 8', D5: '창고 칸 9', C6: '창고 칸 10', D6: '창고 칸 11', C7: '창고 칸 12', D7: '창고 칸 13', C8: '창고 칸 14',
  D8: '창고 칸 15',
};

function buildFloor(f: FloorId): PlanFloor {
  const y = LEVELS[f];
  const n = f[0];
  const rooms: PlanRoom[] = [];
  const doors: PlanDoor[] = [];
  const windows: PlanWindow[] = [];
  const marks: PlanMark[] = [];

  // wayfinding signs on every floor: the west corridor (for people coming from the south) and the east corridor
  marks.push(sign(-1.0, 1.0, 18.4, 18.55, 'EV·계단 →'));
  marks.push(sign(-36.4, -36.55, 19.45, 21.15, '← EV·계단'));

  rooms.push(room('W', -1.1, 1.1, -1, 27.35, 'corr', f === 'B1' ? '지하 복도' : '서관 복도', '2.2 m'));
  rooms.push(room('E', -1.1, -50.65, 19.4, 21.2, 'corr', f === 'B1' ? '지하 복도' : '동관 복도', '1.8 m'));
  rooms.push(room('ST', STAIR.x0, STAIR.x1, STAIR.z0, STAIR.z1, 'stair', '계단실', f === 'B1' ? '오름만' : f === '4F' ? '옥상까지' : ''));
  for (const L of LIFTS) rooms.push(room(L.id, L.x0, L.x1, LIFT.z0, LIFT.z1, 'elev', ''));
  rooms.push(room('PS', -12.85, -17.4, 23.7, 27.35, 'svc', 'PS', '배관·전선'));

  for (const [id, xa, xb, za, zb] of SHELL) {
    if (f === '1F' && id === 'C2') continue; // on 1F the C2 bay is the lobby
    if (f === 'B1') {
      const kind: RoomKind = id === 'C3' ? 'locked' : id === 'D1' || id === 'D3' || id === 'B3' || id === 'B4' ? 'svc' : 'common';
      rooms.push(room(id, xa, xb, za, zb, kind, B1_USE[id], id === 'C3' ? '잠김' : ''));
    } else {
      rooms.push(room(id, xa, xb, za, zb, 'unit', n + (f === '1F' ? NUM_1F : NUM)[id], f === '3F' && id === 'A1' ? '1장' : ''));
    }
  }

  if (f === 'B1') {
    rooms.push(room('SC', -1.25, -10.3, 12.55, 19.25, 'common', '공용 세탁실'));
    rooms.push(room('C1', -10.45, -16.3, 12.55, 19.25, 'common', B1_USE.C1));
    doors.push(door('dSC', 'z', 19.32, -2.8, -3.7, 'unit'));
  } else if (f === '1F') {
    rooms.push(room('OF', -1.25, -5.45, 12.55, 19.25, 'locked', '관리사무소', '잠김'));
    rooms.push(room('ST1', -1.25, -3.4, 12.55, 14.9, 'locked', '관리 창고'));
    rooms.push(room('LB', -5.6, -22.15, 12.55, 19.4, 'lobby', '로비', '천장 2.8', -12.0, 16.2));
    // the lobby's north wall: open only where the stair and lifts are seen (x -8.3..-17.4)
    rooms.push(room('LW1', -5.6, -8.15, 19.25, 19.4, 'wall', ''));
    rooms.push(room('LW2', -17.55, -22.15, 19.25, 19.4, 'wall', ''));
    marks.push(mark(-5.75, -7.9, 16.2, 19.15, '택배 (바닥)'));
    marks.push(mark(-5.75, -6.3, 14.9, 15.7, '수령 대장', 'east'));
    marks.push(mark(-21.75, -22.1, 17.05, 18.79, '우편함', 'east'));
    marks.push(mark(-19.5, -21.7, 18.8, 19.15, '우편함'));
    doors.push(door('dST1', 'z', 14.97, -1.9, -2.7, 'locked'));
    // both staff doors 1.0 m wide, as the units' are (2026-12-24, user: 0.75 and 0.8 looked too narrow to walk through)
    doors.push(door('dOP', 'x', -5.52, 13.05, 14.05, 'staff'));
    rooms.push(room('BO', -20.5, -22.15, 12.55, 15.3, 'booth', '경비실'));
    doors.push(door('dOF', 'z', 19.32, -2.8, -3.7, 'locked'));
    doors.push(door('main', 'z', 12.4, -18.55, -20.35, 'main', '정문'));
    doors.push(door('dBO', 'z', 15.3, -20.8, -21.8, 'staff', '직원 전용'));
    doors.push(door('rear', 'z', 27.6, -0.5, 0.5, 'rear', '뒷문'));
    windows.push(win('x', -20.5, 13.2, 14.6), win('z', 12.4, -20.95, -21.75), win('z', 12.4, -12.3, -13.3));
    marks.push(mark(-21.99, -22.15, 15.45, 16.9, '게시판'));
    marks.push(sign(-11.75, -13.95, 19.25, 19.4, '↑ EV·계단'));
    marks.push(mark(-10.7, -14.6, 9.6, 12.2, '분리수거장 (바깥)'));
  } else {
    // 2F–4F: the south band is two inner units (no windows: their south side meets A2)
    rooms.push(room('S1', -1.25, -5.6, 12.55, 19.25, 'unit', n + NUM.S1));
    rooms.push(room('S2', -5.75, -10.3, 12.55, 19.25, 'unit', n + NUM.S2));
    rooms.push(room('C1', -10.45, -16.3, 12.55, 19.25, 'unit', n + NUM.C1));
    doors.push(door('dS1', 'z', 19.32, -2.95, -3.85, 'unit'));
    doors.push(door('dS2', 'z', 19.32, -7.55, -8.45, 'unit'));
    doors.push(door('dC1', 'z', 19.32, -12.9, -13.8, 'unit'));
    windows.push(win('z', 12.4, -12.7, -14.1));
  }

  // doors on every floor (each opens to a room on both sides; the plan checks test this)
  doors.push(door('dA1', 'x', -1.1, 2.5, 3.5, 'unit'));
  doors.push(door('dA2', 'x', -1.1, 8.0, 9.0, 'unit'));
  doors.push(door('dB1', 'x', 1.1, 2.5, 3.5, 'unit'));
  doors.push(door('dB2', 'x', 1.1, 6.5, 7.5, 'unit'));
  doors.push(door('dB3', 'x', 1.1, 15.5, 16.4, 'unit'));
  doors.push(door('dB4', 'x', 1.1, 21.6, 22.5, 'unit'));
  if (f !== '1F') doors.push(door('dC2', 'z', 19.32, -18.8, -19.7, 'unit'));
  doors.push(door('dD1', 'z', 21.28, -4.25, -5.15, 'unit'));
  doors.push(door('dD2', 'z', 21.28, -19.4, -20.3, 'unit'));
  for (const e of EAST) {
    doors.push(door('dC' + (e.k + 3), 'z', 19.32, e.cx + 0.45, e.cx - 0.45, f === 'B1' && e.k === 0 ? 'locked' : 'unit'));
    const plant = f === 'B1' && e.k === 0; // B1 D3: the plant room's door
    doors.push(door('dD' + (e.k + 3), 'z', 21.28, e.cx + 0.45, e.cx - 0.45, plant ? 'staff' : 'unit', plant ? '설비실' : ''));
  }
  // 2F~4F: a 1.1 m single door, as CHAPTER 01's 3F showed it (B1/1F keep the corridor-wide pair)
  const one = f === '2F' || f === '3F' || f === '4F';
  doors.push(door('fire', 'z', 12.4, one ? -0.55 : -1.1, one ? 0.55 : 1.1, 'fire', '방화문'));
  doors.push(door('stair', 'z', STAIR.doorZ, STAIR.doorX0, STAIR.doorX1, 'stair'));
  for (const L of LIFTS) doors.push(door(L.door, 'z', LIFT.doorZ, L.doorX0, L.doorX1, 'elev'));

  if (f !== 'B1') {
    windows.push(win('z', -3.25, -7.2, -8.6), win('z', -3.25, 3.6, 5.2), win('z', -1.0, -0.6, 0.6));
    windows.push(win('x', 7.95, 0.4, 1.8), win('x', 7.95, 8.0, 9.4), win('x', 7.95, 15.6, 17.0), win('x', 7.95, 23.6, 25.0));
    windows.push(win('z', 27.6, 3.8, 5.2), win('x', -10.45, 9.0, 10.4));
    if (f !== '1F') windows.push(win('z', 12.4, -18.6, -20.0));
    windows.push(win('z', 27.6, -4.0, -5.4), win('z', 27.6, -19.2, -20.5));
    for (const e of EAST) windows.push(win('z', 12.4, e.cx + 0.65, e.cx - 0.65), win('z', 27.6, e.cx + 0.65, e.cx - 0.65));
    windows.push(win('z', 27.6, -9.35, -11.65), win('x', -50.9, 19.9, 20.7));
    if (f !== '1F') windows.push(win('z', 27.6, -0.5, 0.5));
  }

  return { id: f, y, rooms, doors, windows, marks };
}

export const PLAN: Record<FloorId, PlanFloor> = {
  B1: buildFloor('B1'),
  '1F': buildFloor('1F'),
  '2F': buildFloor('2F'),
  '3F': buildFloor('3F'),
  '4F': buildFloor('4F'),
};

/** True when (x, z) is inside the building's outer wall (ray casting on OUTLINE). */
export function insideOutline(x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
    const [xi, zi] = OUTLINE[i];
    const [xj, zj] = OUTLINE[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** The stair's floor-side landings, B1 up to the roof landing (12.0, by the locked roof door). */
export const STAIR_LANDINGS = [...FLOOR_IDS.map((f) => LEVELS[f]), ROOF_Y];
/** Lower landing of each flight pair: B1 → 1F, … 4F → the roof landing. */
export const STAIR_PAIRS = [-3, 0, 3, 6, 9];

/**
 * Stair height at a point in the stairwell (x, z) for a player at height `y`: the nearest height the stair offers
 * there, or null outside the stairwell. One floor (3.0 m) is two half-flights: flight A (outer half) climbs from a
 * floor's landing to the mid landing, flight B (inner half) climbs from the mid landing to the next floor's landing.
 * The stair goes on above 4F to the roof landing (design: 옥상까지 이어짐, the roof door locked).
 */
export function stairFloorY(x: number, z: number, y: number): number | null {
  if (x > STAIR.x0 + TOL || x < STAIR.x1 - TOL || z < STAIR.z0 - TOL || z > STAIR.z1 + TOL) return null;
  const candidates: number[] = [];
  const pairs = STAIR_PAIRS;
  if (z <= STAIR.landZ + TOL) {
    for (const l of STAIR_LANDINGS) candidates.push(l);
  } else if (z < STAIR.midZ - TOL) {
    const t = (z - STAIR.landZ) / (STAIR.midZ - STAIR.landZ);
    const inner = x >= STAIR.bX1 - TOL; // x -8.3..-10.4 (the divider counts as flight A)
    for (const L of pairs) candidates.push(inner ? L + STAIR.halfRise * (2 - t) : L + STAIR.halfRise * t);
  } else {
    for (const L of pairs) candidates.push(L + STAIR.halfRise);
  }
  let best = candidates[0];
  for (const c of candidates) if (Math.abs(c - y) < Math.abs(best - y)) best = c;
  return best;
}

/**
 * Floor height at (x, z) for a player at height `y`: the stair inside the stairwell, a lift car's floor inside a
 * shaft (null while no car is at hand: the step is not taken), the nearest storey elsewhere in the building, and the
 * ground (0) outside it. `carFloor(id)` gives a car's floor height, or null when it is not there.
 */
export function planFloorAt(x: number, z: number, y: number, carFloor?: (id: 'EV' | 'EV2') => number | null): number | null {
  const s = stairFloorY(x, z, y);
  if (s !== null) return s;
  for (const L of LIFTS) {
    if (x <= L.x0 && x >= L.x1 && z >= LIFT.z0 && z <= LIFT.z1) return carFloor ? carFloor(L.id) : null;
  }
  if (!insideOutline(x, z)) return 0;
  let best = LEVELS.B1;
  for (const f of FLOOR_IDS) if (Math.abs(LEVELS[f] - y) < Math.abs(best - y)) best = LEVELS[f];
  return best;
}

/** Street-side coordinates after the 180° turn (design v2.5). yard = the front yard and the things in it. */
export function streetToNew(x: number, z: number, part: 'yard' | 'road'): { x: number; z: number; yaw: number } {
  return { x: MAIN_X - x, z: part === 'yard' ? 4.4 - z : -3.25 - z, yaw: Math.PI };
}
