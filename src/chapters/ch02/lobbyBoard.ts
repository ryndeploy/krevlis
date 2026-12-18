import * as THREE from 'three';
import type { LevelBuilder } from '../../game/level';
import { canvasTex, sign } from '../../world/kit';

/**
 * The lobby's residents' notice board, on the south wall where the basement door used to be (2026-12-16, user request).
 *
 * One group, 'lobby_board', with its origin on the wall face at the board's centre and its front facing the lobby (-Z).
 * The frame, the cork and the backing are plain boxes for now. A Blender frame can replace them later as the group's
 * child, with the same origin and facing; the papers and the small signs stay as they are, since they are textures.
 *
 * Everything is a stand-in made in code: the papers are canvas textures with the notice text drawn on them.
 */

/** The south wall's lobby-side face (wall centre z 5, thickness 0.14). */
const WALL_Z = 4.93;
/** Board centre on the wall: x -4.9 (clear of the guard booth's east face at x -6.1), 1.45 m up. */
const BOARD_X = -4.9;
const BOARD_Y = 1.45;

/** Half sizes of the board, metres. */
const HW = 0.7;
const HH = 0.475;
const FRAME = 0.05;

/** Pixels per metre on the paper textures. */
const S = 1200;

interface PaperOpts {
  title: string;
  lines: string[];
  tone: string;
  seed: number;
  /** Tape pieces as [x, y, angle] in fractions of the paper (0..1), drawn over the corners. */
  tape?: [number, number, number][];
  dogEar?: boolean;
  /** Stains as [x, y, radius] in fractions of the paper's width. */
  stains?: [number, number, number][];
  ink?: string;
}

function drawPaper(c: CanvasRenderingContext2D, W: number, H: number, o: PaperOpts): void {
  c.fillStyle = o.tone;
  c.fillRect(0, 0, W, H);

  // aged edges: darker toward the border, the way a pinned sheet yellows
  const edge = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.72);
  edge.addColorStop(0, 'rgba(90,70,40,0)');
  edge.addColorStop(1, 'rgba(90,70,40,0.34)');
  c.fillStyle = edge;
  c.fillRect(0, 0, W, H);

  for (const [x, y, r] of o.stains ?? []) {
    const g = c.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * W);
    g.addColorStop(0, 'rgba(110,80,40,0.2)');
    g.addColorStop(1, 'rgba(110,80,40,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }

  // fibre specks, from a fixed seed so every paper ages the same way on every load
  let seed = o.seed;
  const rnd = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 220; i++) {
    c.fillStyle = `rgba(60,45,25,${0.03 + rnd() * 0.07})`;
    c.beginPath();
    c.arc(rnd() * W, rnd() * H, rnd() * 1.6 + 0.4, 0, Math.PI * 2);
    c.fill();
  }

  // a fold across the sheet
  c.strokeStyle = 'rgba(80,60,35,0.16)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(W * 0.04, H * 0.53);
  c.lineTo(W * 0.96, H * 0.5);
  c.stroke();

  const inner = W * 0.84;
  const fit = (text: string, px: number, weight: string): void => {
    c.font = `${weight} ${px}px "Courier New", monospace`;
    const tw = c.measureText(text).width;
    if (tw > inner) c.font = `${weight} ${Math.floor((px * inner) / tw)}px "Courier New", monospace`;
  };

  c.fillStyle = o.ink ?? '#2a2722';
  c.textAlign = 'left';
  c.textBaseline = 'top';
  fit(o.title, Math.round(0.032 * S), '700');
  c.fillText(o.title, W * 0.08, H * 0.07);
  c.fillRect(W * 0.08, H * 0.07 + 0.046 * S, inner, 3);

  // body text: about 30 mm high (was 22 mm), readable when the player stands in front of the board
  const body = Math.round(0.03 * S);
  c.globalAlpha = 0.9;
  o.lines.forEach((ln, i) => {
    fit(ln, body, '400');
    c.fillText(ln, W * 0.08, H * 0.07 + 0.075 * S + i * 0.038 * S);
  });
  c.globalAlpha = 1;

  // pin hole at the top middle
  c.fillStyle = 'rgba(30,25,20,0.55)';
  c.beginPath();
  c.arc(W / 2, H * 0.035, 3, 0, Math.PI * 2);
  c.fill();

  // tape: semi-transparent strips that have yellowed and lifted at one end
  for (const [x, y, a] of o.tape ?? []) {
    c.save();
    c.translate(x * W, y * H);
    c.rotate(a);
    c.fillStyle = 'rgba(232,226,200,0.55)';
    c.fillRect(-0.06 * S, -0.014 * S, 0.12 * S, 0.028 * S);
    c.fillStyle = 'rgba(120,100,60,0.12)';
    c.fillRect(-0.06 * S, 0.01 * S, 0.12 * S, 0.004 * S);
    c.restore();
  }

  // a dog-eared lower corner: the folded triangle with its shadow
  if (o.dogEar) {
    const k = 0.07 * S;
    c.fillStyle = 'rgba(40,30,18,0.35)';
    c.beginPath();
    c.moveTo(W - k, H);
    c.lineTo(W, H - k);
    c.lineTo(W, H);
    c.closePath();
    c.fill();
    c.fillStyle = o.tone;
    c.beginPath();
    c.moveTo(W - k, H);
    c.lineTo(W - k, H - k);
    c.lineTo(W, H - k);
    c.closePath();
    c.fill();
  }
}

function drawFirePlan(c: CanvasRenderingContext2D, W: number, H: number): void {
  c.fillStyle = '#d6d0ba';
  c.fillRect(0, 0, W, H);
  c.strokeStyle = '#3a342a';
  c.lineWidth = 3;
  // the floor outline and room blocks
  c.strokeRect(W * 0.08, H * 0.2, W * 0.84, H * 0.68);
  c.strokeRect(W * 0.08, H * 0.2, W * 0.3, H * 0.3);
  c.strokeRect(W * 0.55, H * 0.55, W * 0.37, H * 0.33);
  // exit routes, drawn green
  c.strokeStyle = '#3f7a4a';
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(W * 0.5, H * 0.6);
  c.lineTo(W * 0.5, H * 0.85);
  c.moveTo(W * 0.5, H * 0.85);
  c.lineTo(W * 0.42, H * 0.8);
  c.moveTo(W * 0.5, H * 0.85);
  c.lineTo(W * 0.58, H * 0.8);
  c.stroke();
  c.fillStyle = '#2a2722';
  c.font = `700 ${Math.round(H * 0.075)}px "Courier New", monospace`;
  c.textAlign = 'left';
  c.textBaseline = 'top';
  c.fillText('FIRE EXIT PLAN', W * 0.08, H * 0.04);
  c.font = `400 ${Math.round(H * 0.055)}px "Courier New", monospace`;
  c.fillText('YOU ARE HERE', W * 0.1, H * 0.08 + H * 0.06);
  c.fillText('EXIT', W * 0.45, H * 0.9);
}

/** A paper: a textured plane facing the lobby, tilted a little so it is not flush with the cork. */
function paper(L: LevelBuilder, board: THREE.Group, tex: THREE.Texture, w: number, h: number, x: number, y: number, z: number, tilt: number): void {
  const m = new THREE.Mesh(
    L.track(new THREE.PlaneGeometry(w, h)),
    L.mat({ map: tex, roughness: 0.94, side: THREE.DoubleSide }),
  );
  m.position.set(x, y, z);
  m.rotation.set(0, Math.PI, tilt);
  m.userData.noRay = true;
  board.add(m);
}

export function lobbyBoard(L: LevelBuilder): void {
  const board = new THREE.Group();
  board.name = 'lobby_board';
  board.position.set(BOARD_X, BOARD_Y, WALL_Z);
  L.root.add(board);

  const wood = L.mat({ color: 0x4a3626, roughness: 0.7 });
  const cork = L.mat({
    map: canvasTex(L, 512, 384, (c) => {
      c.fillStyle = '#a67c52';
      c.fillRect(0, 0, 512, 384);
      let seed = 7;
      const rnd = (): number => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      for (let i = 0; i < 2600; i++) {
        c.fillStyle = rnd() < 0.5 ? 'rgba(70,46,24,0.35)' : 'rgba(215,170,120,0.28)';
        c.beginPath();
        c.arc(rnd() * 512, rnd() * 384, rnd() * 1.8 + 0.6, 0, Math.PI * 2);
        c.fill();
      }
    }),
    roughness: 0.95,
  });

  // backing and frame: one back board, then four strips on its face (local origin on the wall face)
  L.box([-HW - FRAME, -HH - FRAME, -0.03], [HW + FRAME, HH + FRAME, 0], wood, { parent: board, shadow: false });
  L.box([-HW - FRAME, HH, -0.05], [HW + FRAME, HH + FRAME, -0.03], wood, { parent: board, shadow: false });
  L.box([-HW - FRAME, -HH - FRAME, -0.05], [HW + FRAME, -HH, -0.03], wood, { parent: board, shadow: false });
  L.box([-HW - FRAME, -HH, -0.05], [-HW, HH, -0.03], wood, { parent: board, shadow: false });
  L.box([HW, -HH, -0.05], [HW + FRAME, HH, -0.03], wood, { parent: board, shadow: false });

  // cork face, inside the frame
  const corkFace = new THREE.Mesh(L.track(new THREE.PlaneGeometry(HW * 2, HH * 2)), cork);
  corkFace.position.set(0, 0, -0.053);
  corkFace.rotation.set(0, Math.PI, 0);
  corkFace.userData.noRay = true;
  board.add(corkFace);

  // six notices, three across and two down, each a different size, tilt, age and state
  const notices: { o: PaperOpts; w: number; h: number; x: number; y: number; tilt: number }[] = [
    {
      o: { title: 'BUILDING MAINTENANCE', lines: ['Water shut-off', 'Feb 16, 9AM-1PM.', '', 'Please store water', 'for the day.', '', '- Management'], tone: '#ece3c8', seed: 11, tape: [[0.2, 0.02, 0.2], [0.8, 0.98, -0.5]], stains: [[0.85, 0.3, 0.18]] },
      w: 0.34, h: 0.38, x: -0.42, y: 0.2, tilt: 0.03,
    },
    {
      o: { title: 'ELEVATOR NOTICE', lines: ['Annual safety check', 'Feb 19, 8 AM-5 PM', 'Car 2 out of service.', 'Please use stairs.', '', '- Management'], tone: '#e2d7b6', seed: 23, tape: [[0.5, 0.0, 0.0]], dogEar: true },
      w: 0.34, h: 0.38, x: 0.0, y: 0.2, tilt: -0.04,
    },
    {
      o: { title: 'PARKING REMINDER', lines: ['Visitors: 2 hours.', 'Residents: assigned', 'spaces only.', 'Unauthorized cars', 'will be towed.'], tone: '#d9cdab', seed: 37, tape: [[0.1, 0.96, -0.3]], stains: [[0.2, 0.7, 0.12]], ink: '#3a3328' },
      w: 0.34, h: 0.38, x: 0.42, y: 0.2, tilt: 0.02,
    },
    {
      o: { title: 'COMMUNITY MEETING', lines: ['Residents meeting', 'Thu, Feb 22, 7 PM', 'Community Room B', 'Topics: boiler,', 'lobby, budget.'], tone: '#efe9d4', seed: 41, tape: [[0.9, 0.05, 0.45], [0.1, 0.05, -0.35]] },
      w: 0.34, h: 0.38, x: -0.42, y: -0.2, tilt: -0.02,
    },
    {
      o: { title: 'LOST & FOUND', lines: ['Found: keys on a', 'blue lanyard.', 'Lobby, Feb 3.', 'Ask at the office,', '1F.'], tone: '#cfc298', seed: 53, tape: [[0.5, 0.96, 0.1]], stains: [[0.7, 0.85, 0.14]], ink: '#3a3328', dogEar: true },
      w: 0.34, h: 0.38, x: 0.0, y: -0.2, tilt: 0.05,
    },
    {
      o: { title: 'TRASH COLLECTION', lines: ['Recycling: Tuesday', 'Trash: Thursday', 'Bins out by 7 AM.', 'Bulk pickup: call', 'management office.'], tone: '#e9e0c4', seed: 67, tape: [[0.15, 0.04, -0.2], [0.85, 0.06, 0.3]] },
      w: 0.34, h: 0.38, x: 0.42, y: -0.2, tilt: -0.05,
    },
  ];
  notices.forEach((n, i) => {
    const tex = canvasTex(L, Math.round(n.w * S), Math.round(n.h * S), (c) => drawPaper(c, n.w * S, n.h * S, n.o));
    paper(L, board, tex, n.w, n.h, n.x, n.y, -0.058 - i * 0.0015, n.tilt);
  });

  // a fire exit plan, to the right of the board on its own little frame
  L.box([HW + 0.04, -0.12, -0.03], [HW + 0.4, 0.2, 0], wood, { parent: board, shadow: false });
  const plan = canvasTex(L, 360, 300, (c) => drawFirePlan(c, 360, 300));
  paper(L, board, plan, 0.3, 0.25, HW + 0.22, 0.04, -0.035, 0);

  // emergency contacts plate, left of the board, and a small management sign under it
  const emergency = sign(L, '', 0.26, 0.14, { bg: '#d8d2bc', fg: '#2a2722', lines: ['EMERGENCY', '911', 'MGMT 555-0142'] });
  emergency.position.set(-HW - 0.2, 0.22, -0.02);
  emergency.rotation.y = Math.PI;
  board.add(emergency);
  // wide enough for the words at the sign's text size: the old 0.36 m width cut the word off
  const office = sign(L, 'MANAGEMENT OFFICE', 0.56, 0.07, { bg: '#2d2f2c', fg: '#c9c4ae' });
  office.position.set(0, -HH - 0.12, -0.02);
  office.rotation.y = Math.PI;
  board.add(office);
}
