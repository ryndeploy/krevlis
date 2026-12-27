import * as THREE from 'three';
import type { LevelBuilder } from '../../game/level';
import type { Line } from '../../game/dialogue';
import { tr, type Tx } from '../../game/text';

/**
 * Nathan's mother (2026-12-27, the script 룡 approved): his phone rings on the table in the dark flat, "Mom" on it, and
 * Aaron calls her back and tells her. Everybody plays it: the stairs stay shut until it is done (flag `momTold`).
 * Her lines are 'npc', subtitles only, until 룡 has picked a voice for her.
 */

const AARON: Tx = { ko: '에런', en: 'Aaron' };
const MOTHER: Tx = { ko: '어머니', en: 'Mother' };
const aaron = (ko: string, en: string): Line => ({ who: 'aaron', name: AARON, text: { ko, en } });
const mother = (ko: string, en: string, dur?: number): Line => ({ who: 'npc', name: MOTHER, text: { ko, en }, dur });
const text = (name: Tx, ko: string, en: string): Line => ({ who: 'npc', name, text: { ko, en } });

export const MOTHER_KEY = 'ch01.mother';

export const MOTHER_SEEN: Line[] = [{ who: 'self', text: { ko: '…아직 모르신다.', en: "…She doesn't know yet." } }];

export const MOTHER_TEXTS: Line[] = [
  text({ ko: '에런 (문자)', en: 'Aaron (text)' }, '네이선 콜 어머니 댁으로 순찰 한 대 보내 줘. 전화는 내가 할게.', "Send a patrol car to Nathan Cole's mother's. I'll make the call."),
  text({ ko: '엘리스 (문자)', en: 'Ellis (text)' }, '바로 보낼게.', 'Sending one now.'),
];

/** The call. After the news comes a long silence, only her pot on the stove (chapter01 motherCall). */
export const MOTHER_CALL: Line[] = [
  mother('여보세요? …네이선이니?', 'Hello? …Nathan, is that you?'),
  aaron('그레이브힐 경찰서 에런 밀러 형사입니다. 네이선 씨 어머님이시죠.', "This is Detective Aaron Miller, Gravehill Police. You're Nathan's mother."),
  mother('경찰이요. …우리 애한테 무슨 일 있어요?', 'The police. …Has something happened to my boy?'),
  aaron('지금 저희 경찰관이 댁으로 가고 있습니다. 혼자 듣지 않으셨으면 해서요.', "An officer is on the way to you. I didn't want you to hear this alone."),
  mother('그냥 말해요.', 'Just tell me.'),
  aaron('오늘 새벽, 네이선 씨가 숨진 채 발견됐습니다. 죄송합니다.', "Nathan was found dead early this morning. I'm sorry."),
];
export const MOTHER_BREAKS: Line[] = [
  mother('…오늘 저녁에 온다고 했는데.', '…He said he was coming tonight.', 3.4),
  mother('스튜도… 벌써 올려놨는데…', "I've already… put the stew on…", 3.4),
  mother('(울음을 삼킨다)', '(holding back a sob)', 3),
];

export type MotherChoice = 'cake' | 'find' | 'silent';
export const MOTHER_CHOICE: { id: MotherChoice; text: Tx }[] = [
  // only for who has seen it in the fridge
  { id: 'cake', text: { ko: '케이크를 사 두셨더군요. 상자째 그대로 있었습니다.', en: "He'd bought a cake. It's still in its box." } },
  { id: 'find', text: { ko: '누가 그랬는지 찾겠습니다.', en: "I'll find out who did this." } },
  { id: 'silent', text: { ko: '(아무 말도 하지 않는다)', en: '(Say nothing)' } },
];
export const MOTHER_REPLY: Record<MotherChoice, Line[]> = {
  cake: [
    aaron('케이크를 사 두셨더군요. 상자째 그대로 있었습니다.', "He'd bought a cake. It's still in its box."),
    mother('…내 생일이라고.', '…For my birthday.', 3.4),
    mother('(소리 내어 운다)', '(she cries out loud)', 5),
  ],
  find: [aaron('누가 그랬는지 찾겠습니다.', "I'll find out who did this."), mother('(대답 없이 운다)', '(she cries, and does not answer)', 5)],
  silent: [mother('(한참을 운다)', '(she cries for a long time)', 6)],
};

/** The lit screen of his phone where it lies, over the phone's own (nothing is drawn while it is dark). */
export class RingingScreen {
  readonly group = new THREE.Group();
  private readonly canvas = document.createElement('canvas');
  private readonly map: THREE.CanvasTexture;

  constructor(L: LevelBuilder, at: THREE.Object3D | { x: number; y: number; z: number; ry: number }) {
    const p = at instanceof THREE.Object3D ? { ...at.position, ry: at.rotation.y } : at;
    this.canvas.width = 360;
    this.canvas.height = 740;
    this.map = L.track(new THREE.CanvasTexture(this.canvas));
    this.map.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(L.track(new THREE.PlaneGeometry(0.068, 0.142)), L.track(new THREE.MeshBasicMaterial({ map: this.map, fog: false, toneMapped: false })));
    screen.rotation.x = -Math.PI / 2;
    screen.position.y = 0.0062;
    // what it throws on the table and the air over it: a soft patch, not a lamp (the number of lamps stays as it is)
    const soft = document.createElement('canvas');
    soft.width = soft.height = 128;
    const c = soft.getContext('2d')!;
    const g = c.createRadialGradient(64, 64, 6, 64, 64, 64);
    g.addColorStop(0, 'rgba(120,165,170,0.5)');
    g.addColorStop(1, 'rgba(120,165,170,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    const glow = new THREE.Mesh(
      L.track(new THREE.PlaneGeometry(0.62, 0.62)),
      L.track(new THREE.MeshBasicMaterial({ map: L.track(new THREE.CanvasTexture(soft)), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.0015;
    for (const m of [screen, glow]) m.userData.noRay = true;
    this.group.add(glow, screen);
    this.group.position.set(p.x, p.y, p.z);
    this.group.rotation.y = p.ry;
    this.group.visible = false;
    L.root.add(this.group);
  }

  show(on: boolean, clock = ''): void {
    if (on) this.draw(clock);
    this.group.visible = on;
  }

  private draw(clock: string): void {
    const c = this.canvas.getContext('2d')!;
    const bg = c.createLinearGradient(0, 0, 0, 740);
    bg.addColorStop(0, '#2b4245');
    bg.addColorStop(1, '#0d1617');
    c.fillStyle = bg;
    c.fillRect(0, 0, 360, 740);
    c.textAlign = 'center';
    c.fillStyle = '#b9cccb';
    c.font = '500 26px sans-serif';
    c.fillText(clock, 180, 52);
    c.fillText(tr({ ko: '수신 전화', en: 'Incoming call' }), 180, 170);
    c.fillStyle = '#ffffff';
    c.font = '600 84px sans-serif';
    c.fillText(tr({ ko: '엄마', en: 'Mom' }), 180, 280);
    for (const [x, col] of [[95, '#b23a3a'], [265, '#3f9a5c']] as const) {
      c.fillStyle = col;
      c.beginPath();
      c.arc(x, 610, 44, 0, Math.PI * 2);
      c.fill();
    }
    this.map.needsUpdate = true;
  }
}
