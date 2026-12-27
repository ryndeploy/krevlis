import * as THREE from 'three';
import { applyI18n, t } from '../../../i18n';
import { h as el } from '../../../core/stage';
import { audio } from '../../../systems/audio';
import type { GameState } from '../../../systems/save';
import { tr, type Tx } from '../../../game/text';
import { STAIR, LEVELS, MAIN_X, ENTRANCE } from '../../../world/tenement/plan';
import { STREET_ELLIS } from '../../../world/world';
import type { TenementZoneOpts } from '../../../world/tenement/zone';
import { APPROACH_LOG } from '../../ch01/approachData';
import { titleCard, type Act, type ChapterHost, type Spawn } from '../chapter';
import {
  ACT01_EVIDENCE, ACT01_STEPS, CAR_ARRIVE, CAR_OPEN, CAR_PHONE, CAR_REPLY, CAR_WRITEUP, CHOICE1, CHOICE2, CHOICE_KEY, CLOCK, OBJ,
  BOARD_HEAD, FIELD_FIT, MISFILE_HMM, MISFILE_ORDER, MISFILE_VOICE, PARCEL_LEDGER, SHORT_EVIDENCE, SHORT_FIELD, BUILDING_CHECK, BRIEF_CLOSE, BRIEF_MAYA, BRIEF_OPEN, BRIEF_TAPE_FIRST, STATION_CHECK, RECORD_CHECKS, RECORD_FIELDS, RECORD_KINDS, SIGNOUT_ROW, STREET_OPEN, STREET_REPLY, type Act01Step, type Choice1, type Choice2,
} from './data';
import { CaseRecord, recordSheet } from '../../../game/caseRecord';
import { photographPapers } from '../papers';
import { EvidencePopup } from '../../../game/evidencePopup';
import type { Line } from '../../../game/dialogue';
import type { EvidenceDef } from '../../../game/types';
import { EVIDENCE } from '../../ch01/data';

/** Ellis talks once he is this close on the pavement (design: 약 2.5 m). */
/** TEMP (임시값, 룡 결정 전): filing time, inside the document's 05:06~05:50. */
const FILED_AT = '05:40';
const TALK_RANGE = 2.5;
/** The drive (design: 약 2분), seconds. */
const RIDE_SEC = 120;
/** Past this line (z) in the station he is through the briefing-room door. */
/** Past the briefing-room door (station plan, 2026-12-20: the room is east of x -22). */
/** The briefing room on 2F (station x 10..4, z 0..9): stepping in past its door (z 9) starts the briefing. */
const inBriefing = (x: number, z: number, floorY: number) => floorY > 4 && z < 8.6 && x > 4 && x < 10;

/**
 * CHAPTER 02 ACT 01 "AFTER THE SCENE" (design: ACT 01 세부 설계, 2026-12-19 새 판).
 *
 * The steps and what opens each (design: 단계와 저장):
 *   stairs       3F stairwell → down to the lobby → sign out on the scene log (E-16)       → lobby_done
 *   lobby_done   the front door opens → the street → Ellis by her car, the talk (choice 1) → street_done
 *   street_done  the passenger door → the drive (choice 2)                                → arrived
 *   arrived      the station: Aaron's desk → the case record, filed (E-18) → the briefing → done
 *   done         ACT 01's closing card; play goes on in the station with saving open
 *
 * Work bundle 2 builds the steps and the way through them. The talk, the drive's lines, the case record screen and
 * the briefing are stand-ins marked STAND-IN below until bundles 3-5 fill them.
 */
export class Act01 implements Act {
  readonly building: TenementZoneOpts = { floors: ['B1', '1F', '2F', '3F', '4F'], doors: { '1F:stair': 'open' }, liftsOut: true };
  readonly evidence = ACT01_EVIDENCE;
  private host!: ChapterHost;
  /** A beat that holds saving closed (a talk, the ride, the form, the briefing, the closing card). */
  private busy = false;

  constructor(private st: GameState) {
    if (!ACT01_STEPS.includes(st.ch02.step as Act01Step)) st.ch02.step = 'stairs';
  }

  private get step(): Act01Step {
    return this.st.ch02.step as Act01Step;
  }

  private set step(s: Act01Step) {
    this.st.ch02.step = s;
  }

  private get f(): Record<string, boolean> {
    return this.st.ch02.flags;
  }

  // ================================================================ setup

  setup(host: ChapterHost): void {
    // the station at 05:15 (설계안 6: the sky outside its windows by the clock)
    host.world.setStationTime(5 * 60 + 15);
    this.host = host;
    const Z = host.world.zones;
    // the scene log goes back in through the slot once signed (CHAPTER 01's paper is there as it was)
    if (this.signed) Z.building.anchors.logPaper.visible = false;
    // the street: Ellis by her car (CHAPTER 01 hid her; here she is there); the patrol car and the rest as they are
    Z.street.people.ellis.visible = true;
    // the station: the briefing room opens once the record is filed
    if (this.st.ch02.record.status === 'submitted') host.world.openBriefDoor();
    // after the briefing (a game loaded at its end) the three are still in the room
    if (this.step === 'done') {
      for (const k of ['helena', 'maya', 'ellisIn']) Z.station.people[k].visible = true;
      void this.briefBoard();
    }

    // the lobby and the stairwell
    host.add('building', 'scene_log', { ko: '현장 출입 기록부', en: 'Scene log' }, 'examine', () => void this.signOut());
    host.add('building', 'front', { ko: '정문', en: 'Main door' }, 'use', () => void this.frontDoor());
    // the street
    host.add('street', 'entrance', { ko: '건물 현관', en: 'Building entrance' }, 'use', () => void this.backIn());
    host.add('street', 'carDoor', { ko: '조수석 문', en: 'Passenger door' }, 'use', () => void this.getIn(), () => this.step === 'street_done');
    // the stairwell and the lobby: locked doors and the dead lifts, their state only
    const check = (anchor: string, c: { name: Tx; state: Tx }) =>
      host.add('building', anchor, c.name, 'check', () => {
        audio.locked();
        host.hud.notice(tr(c.state));
      });
    check('door2f', BUILDING_CHECK.door2f);
    check('doorb1', BUILDING_CHECK.doorb1);
    // the lobby: 307's mailbox (E-17, optional) and the parcel log (no number), their state only
    host.add('building', 'mailbox', ACT01_EVIDENCE.find((e) => e.id === 'mailbox')!.name, 'examine', () => void this.mailbox());
    host.add('building', 'parcelLedger', PARCEL_LEDGER.name, 'check', () => {
      audio.paper();
      host.hud.notice(tr(PARCEL_LEDGER.state));
    });
    for (const id of ['EV', 'EV2']) check(`liftNote:1F:${id}`, BUILDING_CHECK.lift);
    // the station
    for (const k of ['board', 'ellisdesk'] as const) {
      const c = STATION_CHECK[k];
      host.add('station', k, c.name, 'check', () => {
        if (k === 'ellisdesk') audio.locked();
        host.hud.notice(tr(c.state));
      });
    }
    host.add('station', 'mydesk', { ko: '에런의 책상', en: "Aaron's desk" }, 'use', () => void this.record(), () => this.step === 'arrived');
  }

  private get signed(): boolean {
    return this.step !== 'stairs';
  }

  spawn(): Spawn {
    switch (this.step) {
      case 'stairs':
        // just inside the third-floor stair door, on the floor landing, facing into the stairwell (north, +z)
        return { zone: 'building', x: (STAIR.doorX0 + STAIR.doorX1) / 2, z: STAIR.doorZ + 0.9, yaw: Math.PI, y: LEVELS['3F'] };
      case 'lobby_done':
        // signed: inside the main door, facing it (south)
        return { zone: 'building', x: MAIN_X, z: 13.4, yaw: 0, y: 0 };
      case 'street_done':
        // in the passenger seat (the car faces -z, Aaron on the right), seated eye height
        return { zone: 'car', x: 0.38, z: 0.2, yaw: 0, y: -0.47 };
      case 'arrived':
        // the station car park, by Ellis's car, facing the front door
        return { zone: 'station', x: -5.0, z: -11.4, yaw: Math.PI, y: -0.45 };
      case 'done':
        // after the closing card: in the briefing room
        return { zone: 'station', x: 5.0, z: 4.4, yaw: -Math.PI / 2, y: 5 };
    }
  }

  begin(): void {
    const h = this.host;
    // REVIEW (별도 검토 대상): this opening card is not in the design doc; kept, not yet approved as final
    if (this.step === 'stairs' && !this.f['a01.started']) {
      this.f['a01.started'] = true;
      h.queue(() =>
        titleCard(h, [
          { cls: 'c2-title-ch', text: t('chapter.ch02') },
          { cls: 'c2-title-act', text: t('end.act01.title') },
          { cls: 'c2-title-time', text: `${CLOCK.stairs} · WEST TENEMENTS` },
        ]),
      );
    }
    // a game loaded in the car starts the drive again (a ride cannot be saved in, so this is its start)
    if (this.step === 'street_done' && h.zoneId === 'car') h.queue(() => this.ride());
  }

  // ================================================================ per frame

  update(): void {
    const h = this.host;
    if (h.mode !== 'play' || this.busy || h.dialogue.busy) return;
    const p = h.player.pos;
    // on the way down, below the second floor: the light fails, and somebody is on the landing under him (once)
    if (this.step === 'stairs' && h.zoneId === 'building' && !this.f['a01.landing'] && p.x < STAIR.bX0 && p.x > STAIR.bX1 && h.player.floorY < LEVELS['2F'] - 0.1 && h.player.floorY > LEVELS['2F'] - 0.9 && Math.cos(h.player.yaw) < -0.75) {
      this.f['a01.landing'] = true;
      this.busy = true;
      void h.scares.stairs((STAIR.bX0 + STAIR.bX1) / 2, LEVELS['1F'] + STAIR.halfRise, STAIR.midZ + 0.4).finally(() => (this.busy = false));
      return;
    }
    // reached the ground floor on the stairs: the objective moves on to the log
    if (this.step === 'stairs' && h.zoneId === 'building' && !this.f['a01.down'] && h.player.camera.position.y < 2.5) {
      this.f['a01.down'] = true;
      h.setObjective();
    }
    // Ellis on the pavement by her car
    if (this.step === 'lobby_done' && h.zoneId === 'street' && Math.hypot(p.x - STREET_ELLIS.x, p.y - STREET_ELLIS.z) < TALK_RANGE) {
      void this.talkEllis();
    }
    // through the briefing-room door
    if (this.step === 'arrived' && h.zoneId === 'station' && this.st.ch02.record.status === 'submitted' && inBriefing(p.x, p.y, h.player.floorY)) {
      void this.briefing();
    }
  }

  // ================================================================ the steps

  /** The scene log at the booth: sign out (E-16). Signed: looking at it again shows the log, read only. */
  private async signOut(): Promise<void> {
    const h = this.host;
    if (h.mode !== 'play' || h.dialogue.busy) return;
    const mine = { ...APPROACH_LOG.mine, sign: this.st.signature?.ch01 ? { img: this.st.signature.ch01 } : undefined };
    const rows = [...APPROACH_LOG.rows, mine];
    const { SignLog } = await import('../../../game/signLog');
    if (this.signed) {
      const out = { ...SIGNOUT_ROW, sign: this.st.signature?.ch02 ? { img: this.st.signature.ch02 } : undefined };
      await h.overlay(() => new SignLog(h.stage, { rows, mine: out, readOnly: true }).run());
      return;
    }
    const sig = await h.overlay(() => new SignLog(h.stage, { rows, mine: SIGNOUT_ROW, readOnly: false }).run());
    if (!sig) return;
    this.st.signature = { ...this.st.signature, ch02: sig };
    audio.paper();
    h.world.zones.building.anchors.logPaper.visible = false;
    h.addEvidence('scene_log', CLOCK.signed);
    void photographPapers(this.st);
    this.step = 'lobby_done';
    h.setObjective();
  }

  /** The main door: shut until he has signed out. */
  private async frontDoor(): Promise<void> {
    const h = this.host;
    if (h.mode !== 'play') return;
    // never locked (2026-12-22, user request): the door out is open whenever, signed in or not
    await this.changeZone({ zone: 'street', x: ENTRANCE.x, z: ENTRANCE.z - 1.2, yaw: 0 }, () => audio.door(true));
  }

  /** Back in from the street (the lobby, just inside the door). */
  private async backIn(): Promise<void> {
    if (this.host.mode !== 'play') return;
    await this.changeZone({ zone: 'building', x: MAIN_X, z: 13.4, yaw: Math.PI, y: 0 }, () => audio.door(true));
  }

  /** 거리 — 엘리스 (대본), then choice 1. Lines skip with ENTER, the choice does not. The passenger door opens after. */
  private async talkEllis(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const h = this.host;
    await h.run(async () => {
      await h.say(STREET_OPEN);
      const pick = (await h.ask(CHOICE1)) as Choice1;
      if (!pick) return; // taken away (the chapter closing)
      this.st.choices[CHOICE_KEY.street] = pick;
      if (pick === 'silent') await h.wait(1500); // 엘리스가 잠시 보다가
      await h.say(STREET_REPLY[pick]);
    });
    if (!this.st.choices[CHOICE_KEY.street]) {
      this.busy = false;
      return;
    }
    this.step = 'street_done';
    this.busy = false;
    h.setObjective();
  }

  /** The passenger door: opens only after the talk. */
  private async getIn(): Promise<void> {
    if (this.host.mode !== 'play' || this.step !== 'street_done') return;
    await this.changeZone(this.spawn(), () => audio.carDoor());
    this.host.queue(() => this.ride());
  }

  /**
   * The drive (design: 약 2분, no loading screen): the road runs on its own clock while the talk goes on, choice 2 among
   * it; the car pulls in when both are over. Lines skip, the choice does not. Bundle 5 adds the sounds.
   */
  private async ride(): Promise<void> {
    const h = this.host;
    if (this.busy) return;
    this.busy = true;
    const ride = h.world.ride;
    const road = async () => {
      for (let i = 0; i <= 20; i++) {
        ride.speed = i / 20;
        h.drive(i / 20);
        await h.wait(100);
      }
      await h.wait(RIDE_SEC * 330);
      ride.landmark('ruby');
      await h.wait(RIDE_SEC * 330);
      ride.landmark('quik');
      await h.wait(RIDE_SEC * 240);
      for (let i = 20; i >= 0; i--) {
        ride.speed = i / 20;
        h.drive(i / 20);
        if (i % 4 === 0) audio.indicator();
        await h.wait(100);
      }
    };
    const talk = async () => {
      await h.wait(6000);
      await h.say(CAR_OPEN);
      const pick = (await h.ask(CHOICE2)) as Choice2;
      if (!pick) return;
      this.st.choices[CHOICE_KEY.car] = pick;
      const r = CAR_REPLY[pick];
      await h.say([r.aaron]);
      if (pick === 'me') await h.wait(1500); // 1.5초 침묵
      await h.say([r.ellis]);
      if (this.st.evidence.includes('phone')) await h.say(CAR_PHONE);
      await h.say(CAR_WRITEUP);
    };
    // the car's sounds (design: 와이퍼, 히터, 무전 잡음, 방향지시등): the wipers on a slow beat, the heater all the way,
    // a hiss from the radio now and then; the indicator as she turns into the car park
    let driving = true;
    const heater = audio.heater();
    const wipers = async () => {
      while (driving) {
        audio.wiper();
        ride.wipe();
        await h.wait(1900);
      }
    };
    const radio = async () => {
      for (const at of [2500, 30000, 70000]) {
        await h.wait(at === 2500 ? at : at / 2);
        if (!driving) return;
        audio.radioStatic(1.4);
      }
    };
    // the talk over, somebody is in the back seat, in the mirror only (once)
    let rolling = true;
    const back = async () => {
      if (this.f['a01.backseat']) return;
      await h.wait(2500);
      if (rolling && (await h.scares.backSeat(() => rolling))) this.f['a01.backseat'] = true;
    };
    await h.run(async () => {
      // seated: the view turns (to look out of the windows), the feet do not
      h.player.canLook = true;
      h.seated = true;
      void wipers();
      void radio();
      await Promise.all([road().then(() => void (rolling = false)), talk().then(back)]);
      driving = false;
      h.seated = false;
      await h.say(CAR_ARRIVE);
    });
    heater.stop();
    this.step = 'arrived';
    this.busy = false;
    await this.changeZone(this.spawn(), () => audio.carDoor());
  }

  /** The evidence the record takes: everything gathered but the record itself, required first (CHAPTER 01's and ACT 01's). */
  private recordEvidence(): EvidenceDef[] {
    const all = [...EVIDENCE, ...ACT01_EVIDENCE];
    const by = new Map(all.map((d) => [d.id, d]));
    const defs = [...new Set(this.st.evidence)].filter((id) => id !== 'case_record1').map((id) => by.get(id)).filter((d): d is EvidenceDef => !!d);
    return [...defs.filter((d) => d.required), ...defs.filter((d) => !d.required)];
  }

  /** Aaron's desk: the case record screen. Filing it opens the briefing-room door. */
  private async record(): Promise<void> {
    const h = this.host;
    if (h.mode !== 'play' || this.step !== 'arrived' || this.st.ch02.record.status === 'submitted') return;
    const r = this.st.ch02.record;
    await h.showPanel(
      new CaseRecord(h.stage, {
        state: r,
        evidence: this.recordEvidence(),
        fields: RECORD_FIELDS,
        kinds: RECORD_KINDS,
        checks: RECORD_CHECKS,
        onSubmit: () => {
          r.status = 'submitted';
          r.submittedAt = FILED_AT;
        },
      }),
    );
    if (r.status !== 'submitted') return;
    h.addEvidence('case_record1', r.submittedAt);
    h.world.openBriefDoor();
    h.setObjective();
  }

  recordSheet(): HTMLElement | null {
    const r = this.st.ch02.record;
    return r.status === 'submitted' ? recordSheet(r, this.recordEvidence(), RECORD_FIELDS, RECORD_KINDS, RECORD_CHECKS) : null;
  }

  /** 경찰서 — 브리핑 (대본 요지). Lines skip; then ACT 01's closing card. */
  private async briefing(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const h = this.host;
    const P = h.world.zones.station.people;
    await h.run(async () => {
      for (const k of ['helena', 'maya', 'ellisIn']) P[k].visible = true;
      // in the room, facing Helena at the screen
      h.player.place(5.0, 4.4, -Math.PI / 2, 0, 5);
      await h.wait(500);
      await h.say(BRIEF_OPEN.slice(0, 2));
      // as Helena says it, the filed record goes up on the whiteboard in two columns
      await this.briefBoard();
      // runs of lines back to back let the ENTER that ends one line skip the next run's first line: a run starts
      // only after a pause, and that pause is Helena weighing the misfiled piece before she names it
      const mis = this.misfiled();
      await h.say(BRIEF_OPEN.slice(2));
      // a beat before Maya takes her part, so she does not cut straight in on Helena
      await h.wait(900);
      const head = [
        ...(this.st.evidence.includes('phone') ? BRIEF_MAYA.phone : BRIEF_MAYA.noPhone),
        ...(this.st.choices[CHOICE_KEY.car] === 'me' ? BRIEF_TAPE_FIRST : []),
      ];
      if (mis) {
        await h.say(head);
        await h.wait(700);
        await h.say([mis]);
        // she lets it sit a moment before handing out the work, so the last line does not come straight on
        await h.wait(900);
        await h.say([MISFILE_HMM]);
        await h.wait(1000);
        await h.say(BRIEF_CLOSE);
      } else await h.say([...head, ...BRIEF_CLOSE]);
    });
    this.step = 'done';
    await this.closingCard();
    this.busy = false;
  }

  /** 307호 우편함 (E-17): logged once with its card; the envelopes stay shut. */
  private async mailbox(): Promise<void> {
    if (this.busy) return;
    const h = this.host;
    const def = ACT01_EVIDENCE.find((e) => e.id === 'mailbox')!;
    audio.paper();
    const photo = this.st.photos.mailbox ?? h.photograph('mailbox');
    if (!this.st.evidence.includes('mailbox')) h.addEvidence('mailbox', CLOCK.signed);
    this.busy = true;
    await h.overlay(() => new EvidencePopup(h.stage).show(def, photo));
    this.busy = false;
  }

  /** Helena's one line on a misfiled piece (정답 대응표): one only, required first, the chain first. */
  private misfiled(): Line | null {
    const fields = this.st.ch02.record.fields;
    const where = (id: string) => Object.keys(fields).filter((f) => fields[f]?.includes(id));
    const order = [...MISFILE_ORDER, ...Object.keys(FIELD_FIT).filter((k) => !MISFILE_ORDER.includes(k))];
    for (const id of order) {
      const at = where(id);
      if (!at.length || at.some((f) => FIELD_FIT[id]?.includes(f))) continue;
      const ev = SHORT_EVIDENCE[id];
      const fd = SHORT_FIELD[at[0]];
      if (!ev || !fd) continue;
      const last = ev.ko.charCodeAt(ev.ko.length - 1);
      const josa = last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 !== 0 ? '이' : '가';
      return {
        who: 'npc',
        name: { ko: '헬레나', en: 'Helena' },
        text: { ko: `${ev.ko}${josa} ${fd.ko} 칸에 들어가 있네. 다음 검토 때 정리하지.`, en: `Your ${ev.en}'s filed under ${fd.en}. We'll sort it at review.` },
        // recorded only for the chain under belongings; any other pair is subtitles only
        voice: MISFILE_VOICE[`${id}:${at[0]}`],
      };
    }
    return null;
  }

  /** The briefing room's whiteboard: 확인됨 (the pieces under their fields) / 확인 필요 (the questions checked). Marker, black. */
  private board: THREE.Mesh | null = null;
  private async briefBoard(): Promise<void> {
    if (this.board) return;
    const rec = this.st.ch02.record;
    try {
      await document.fonts.load('700 40px "Gaegu"', [...Object.values(SHORT_EVIDENCE), ...RECORD_FIELDS.map((x) => x.label), ...RECORD_CHECKS.map((x) => x.text), BOARD_HEAD.known, BOARD_HEAD.open].map(tr).join(''));
    } catch {
      /* the fallback hand below */
    }
    // (2026-12-26, user request) read from across the table: the writing is as large as lets everything on the board fit
    const W = 2048, H = 1024;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#eeeee8';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = '#1b1b1b';
    c.fillStyle = '#1b1b1b';
    c.lineWidth = 5;
    const mid = W * 0.6;
    c.beginPath();
    c.moveTo(mid, 40);
    c.lineTo(mid, H - 40);
    c.stroke();
    const hand = (px: number) => `700 ${px}px "Gaegu", "Nanum Pen Script", cursive`;
    c.font = hand(100);
    c.fillText(tr(BOARD_HEAD.known), 50, 104);
    c.fillText(tr(BOARD_HEAD.open), mid + 40, 104);
    const name = (id: string) => tr(SHORT_EVIDENCE[id] ?? { ko: id, en: id });
    /** One column: each entry its (smaller) label and its words, wrapped; tried from large to small until it fits. */
    const column = (x: number, wide: number, entries: { label?: string; words: string[] }[]) => {
      for (let px = 118; px >= 44; px -= 4) {
        const out: { x: number; y: number; px: number; s: string }[] = [];
        let y = 124;
        for (const e of entries) {
          y += px * 0.92;
          // the label in front of its words, smaller; the words begin beside it and go on beneath themselves
          let x0 = x;
          if (e.label) {
            c.font = hand(px * 0.6);
            out.push({ x, y, px: px * 0.6, s: e.label });
            x0 = x + c.measureText(e.label).width + px * 0.3;
            // a long one keeps its own line
            if (x0 - x > wide * 0.4) {
              x0 = x + 24;
              y += px * 0.86;
            }
          }
          c.font = hand(px);
          let line = '';
          for (const w of e.words) {
            if (line && c.measureText(line + w.trimEnd()).width > wide - (x0 - x)) {
              out.push({ x: x0, y, px, s: line });
              y += px * 0.92;
              line = '';
            }
            line += w;
          }
          out.push({ x: x0, y, px, s: line });
          y += px * 0.12;
        }
        if (y > H - 34 && px > 44) continue;
        for (const o of out) {
          c.font = hand(o.px);
          c.fillText(o.s, o.x, o.y, wide);
        }
        return;
      }
    };
    column(50, mid - 90, RECORD_FIELDS.filter((f) => rec.fields[f.id]?.length).map((f) => {
      const ids = rec.fields[f.id]!;
      return { label: tr(f.label), words: ids.map((id, i) => name(id) + (i < ids.length - 1 ? ', ' : '')) };
    }));
    column(mid + 40, W - mid - 80, RECORD_CHECKS.filter((q) => rec.checks.includes(q.id)).map((q) => ({ words: ('• ' + tr(q.text)).split(/(?<= )/) })));
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 1.5),
      // lit by the room only it sank into the dark; a flat material a little under white reads like the screen beside it
      new THREE.MeshBasicMaterial({ map: tex, color: 0xb4b4ae, toneMapped: false }),
    );
    m.position.set(9.86, 6.6, 6.7);
    m.rotation.y = -Math.PI / 2;
    m.userData.noRay = true;
    this.host.world.zones.station.L.root.add(m);
    this.board = m;
  }

  private async closingCard(): Promise<void> {
    const h = this.host;
    h.setDone(true);
    audio.boom();
    const kind = this.st.ch02.record.kind;
    const root = el('div', { class: 'ch-end' }, [
      el('div', { class: 'ch-end-label', i18n: 'end.act01.label' }),
      el('div', { class: 'ch-end-title', i18n: 'end.act01.title' }),
      el('div', { class: 'ch-end-rule' }),
      el('div', { class: 'ch-end-stats' }, [el('div', {}, [el('span', { i18n: 'end.act01.record' }), el('b', { text: kind || '—' })])]),
      el('div', { class: 'ch-end-next', i18n: 'end.act01.next' }),
      el('div', { class: 'ch-end-next', i18n: 'end.act01.save' }),
      el('button', { class: 'ch-end-btn ch-end-btn--next', type: 'button', i18n: 'end.continue' }),
    ]);
    applyI18n(root);
    this.host.stage.append(root);
    requestAnimationFrame(() => root.classList.add('is-on'));
    await new Promise<void>((done) => {
      const finish = () => {
        window.removeEventListener('keydown', onKey);
        done();
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
        e.preventDefault();
        finish();
      };
      window.addEventListener('keydown', onKey);
      root.querySelector('.ch-end-btn--next')!.addEventListener('click', finish);
    });
    audio.select();
    root.classList.remove('is-on');
    setTimeout(() => root.remove(), 600);
    h.setDone(false);
    // ACT 02 goes on from here, in the same station (design: ACT 02 시작 — 브리핑실 문 앞)
    await h.nextAct(2);
  }

  // ================================================================ helpers

  /** A cut to another place (a door, getting in or out of the car): dark, the sound, the new place. */
  private async changeZone(at: Spawn, sound: () => void): Promise<void> {
    const h = this.host;
    await h.run(async () => {
      sound();
      await h.wait(700);
      h.enter(at);
      h.setPlace(at.zone === 'sawmill' ? 'street' : at.zone);
      await h.wait(200);
    });
  }

  // ================================================================ act contract

  objective(): Tx | null {
    switch (this.step) {
      case 'stairs':
        return this.f['a01.down'] ? OBJ.signout : OBJ.stairs;
      case 'arrived':
        return this.st.ch02.record.status === 'submitted' ? null : OBJ.record;
      default:
        return null;
    }
  }

  completed(): Tx[] {
    const out: Tx[] = [];
    if (this.f['a01.down'] || this.signed) out.push(OBJ.stairs);
    if (this.signed) out.push(OBJ.signout);
    if (this.st.ch02.record.status === 'submitted') out.push(OBJ.record);
    return out;
  }

  canSave(): boolean {
    // the ride is a step of its own, but it is all in the car: no saving there (C-09)
    return !this.busy && !(this.step === 'street_done' && this.host.zoneId === 'car');
  }

  scene(): string {
    return `a01.${this.step}`;
  }
}
