import { audio, type VoiceKind } from '../systems/audio';
import type { Hud, Speaker } from './hud';
import { lipsFromClip, lipsFromText, SHUT, type Lips, type LipTrack } from './lips';
import { tr, type Tx } from './text';

export interface Line {
  who: Speaker;
  /** Speaker label shown before the line (empty = Aaron's own thoughts). */
  name?: Tx;
  text: Tx;
  /** Seconds on screen; default scales with length (and never shorter than its recording). */
  dur?: number;
  /**
   * A recorded English line (asset URL) played instead of the murmur. Every character speaks English whatever the
   * language setting: the setting changes only subtitles and UI.
   */
  voice?: string;
}

/** Pause between two speakers' turns in a conversation (ms). */
const TURN_GAP_MS = 380;

const VOICE: Partial<Record<Speaker, VoiceKind>> = { radio: 'radio', phone: 'phone', tape: 'tape', noah: 'near' };

/**
 * Plays lines one after another as subtitles with a synthesized voice under
 * them. A newer sequence replaces the running one; `skip()` jumps to the next
 * line. Resolves when the sequence ends (or was replaced/cancelled).
 */
export class Dialogue {
  private token = 0;
  private stopVoice: () => void = () => {};
  private skipNow: () => void = () => {};
  /** True while a sequence is running. */
  busy = false;
  /**
   * True while the running sequence has someone speaking (a call, the radio, Noah, a recording), not only Aaron's
   * silent thoughts. Objects cannot be examined then (2026-12-15, user request: examining the cup cut Ellis off).
   */
  talking = false;
  /** Paused (the pause menu is open): the line stays, its timer and voice stop; new lines wait. */
  private paused = false;
  private resumeWaiters: (() => void)[] = [];
  /** The running line's timer, so pause can stop it and resume can restart it with what was left. */
  private timer = { id: 0, endsAt: 0, left: 0, resolve: () => {}, kind: undefined as VoiceKind | undefined };
  /**
   * The running line's recording: from where in the buffer it last started and when (performance.now; 0 = not heard
   * yet), so pause knows where it is and resume picks it up there.
   */
  private clip: { buf: AudioBuffer; kind: VoiceKind; startedAt: number; offset: number; restart: () => void } | null = null;

  /** Whose line is being said now, and the mouth that goes with it. */
  private mouth: { name: string; track: LipTrack; at: () => number } | null = null;

  constructor(private hud: Hud) {}

  /** The mouth of the one called `name` (the line's name): shut while someone else speaks, or nobody. */
  lips(name: Tx): Lips {
    const m = this.mouth;
    return m && !this.paused && m.name === name.en ? m.track(m.at()) : SHUT;
  }

  /**
   * Resolves true when every line was played, false when the sequence was replaced or cancelled.
   * `onLine(i)` runs as line `i` comes up.
   */
  async play(lines: Line[], onLine?: (i: number) => void): Promise<boolean> {
    const my = ++this.token;
    // the sequence this one replaces ends now (its caller's await returns): its running line is let go. Before
    // 2026-12-15 a recorded line's end only counted for the current sequence, so a replaced one never returned and
    // what waited on it never ran (the arrival radio's "you can walk now", the bathroom cue's "you can look again"):
    // reported as "sometimes I can't move"
    const replaced = this.skipNow;
    this.skipNow = () => {};
    this.stopVoice();
    this.stopVoice = () => {};
    replaced();
    this.busy = true;
    this.talking = lines.some((l) => l.who !== 'self');
    let prevWho: Speaker | undefined;
    for (const [i, line] of lines.entries()) {
      if (this.paused) await new Promise<void>((r) => this.resumeWaiters.push(r));
      if (my !== this.token) return false;
      const text = tr(line.text);
      const kind = VOICE[line.who];
      // Aaron is voiced only when he speaks out loud ('aaron', his own recordings, no murmur); his thoughts ('self')
      // stay silent text. Someone in the same room ('npc', 2026-12-16) plays a recording through the room voice
      // ('near': dry and close with a breath of reverb) and, without one, stays silent text too.
      const clipKind: VoiceKind | undefined = kind ?? (line.who === 'aaron' ? 'self' : line.who === 'npc' ? 'near' : undefined);
      const buf = line.voice && clipKind ? await audio.loadClip(line.voice) : null;
      // a beat when the other side starts talking, so a conversation goes back and forth instead of running on
      if (prevWho && prevWho !== line.who && prevWho !== 'self' && (buf || kind)) {
        this.hud.hideLine();
        await new Promise((r) => setTimeout(r, TURN_GAP_MS));
        if (this.paused) await new Promise<void>((r) => this.resumeWaiters.push(r));
        if (my !== this.token) return false;
      }
      prevWho = line.who;
      if (my !== this.token) return false;
      onLine?.(i);
      this.stopVoice();
      this.clip = null;
      this.mouth = null;
      const who = line.name ? tr(line.name) : '';
      if (buf && clipKind) {
        // a recorded line: its subtitle is up exactly while it is heard, from the first word to the last (the audio's
        // own start and end, not a reading time); skipped or replaced, it goes at once
        await new Promise<void>((resolve) => {
          const finish = () => {
            this.hud.hideLine();
            resolve();
          };
          const clip = {
            buf,
            kind: clipKind,
            startedAt: 0,
            offset: 0,
            restart: () => {
              clip.startedAt = 0;
              this.stopVoice = audio.voiceClip(buf, clipKind, clip.offset, {
                start: (from) => {
                  clip.offset = from;
                  clip.startedAt = performance.now();
                  this.hud.showLine(line.who, who, text);
                },
                end: () => {
                  if (my === this.token && !this.paused) finish();
                },
              });
            },
          };
          this.clip = clip;
          if (line.name) this.mouth = { name: line.name.en, track: lipsFromClip(buf), at: () => (clip.startedAt ? clip.offset + (performance.now() - clip.startedAt) / 1000 : -1) };
          this.skipNow = () => {
            this.stopVoice();
            this.stopVoice = () => {};
            finish();
          };
          clip.restart();
        });
        this.clip = null;
        this.mouth = null;
        this.skipNow = () => {};
        continue;
      }
      // on screen just long enough to read once (about 14 Korean characters a second), then gone
      const dur = line.dur ?? Math.min(4.5, Math.max(1.6, 0.8 + text.length * (text.match(/[가-힣]/) ? 0.07 : 0.035)));
      this.hud.showLine(line.who, who, text);
      this.stopVoice = kind ? audio.voiceLine(kind, Math.max(1, dur - 0.6)) : () => {};
      if (line.name) this.mouth = { name: line.name.en, track: lipsFromText(line.text, dur), at: () => dur - (this.timer.endsAt - performance.now()) / 1000 };
      await new Promise<void>((resolve) => {
        this.timer = { id: window.setTimeout(resolve, dur * 1000), endsAt: performance.now() + dur * 1000, left: 0, resolve, kind };
        this.skipNow = () => {
          clearTimeout(this.timer.id);
          resolve();
        };
      });
      this.skipNow = () => {};
      if (my === this.token) this.mouth = null;
    }
    if (my !== this.token) return false;
    this.stopVoice();
    this.stopVoice = () => {};
    this.hud.hideLine();
    this.busy = false;
    this.talking = false;
    return true;
  }

  /** Stops the running line where it is (timer and voice); lines due to start wait for resume(). */
  pause(): void {
    if (this.paused) return;
    this.paused = true;
    if (!this.busy) return;
    if (this.clip) {
      // heard so far: the line picks up from there (not heard yet: from where it was to start)
      if (this.clip.startedAt) this.clip.offset += (performance.now() - this.clip.startedAt) / 1000;
      this.clip.startedAt = 0;
    } else {
      clearTimeout(this.timer.id);
      this.timer.left = Math.max(0, this.timer.endsAt - performance.now());
    }
    this.stopVoice();
    this.stopVoice = () => {};
  }

  /** Carries on: the line gets the time it had left, its voice picks up again, waiting lines go. */
  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    if (this.busy && this.clip) this.clip.restart();
    else if (this.busy && this.timer.left > 0) {
      const left = this.timer.left;
      this.timer.left = 0;
      this.timer.endsAt = performance.now() + left;
      this.timer.id = window.setTimeout(this.timer.resolve, left);
      if (this.timer.kind && left > 400) this.stopVoice = audio.voiceLine(this.timer.kind, Math.max(0.4, left / 1000 - 0.3));
    }
    const w = this.resumeWaiters;
    this.resumeWaiters = [];
    for (const r of w) r();
  }

  /** Advance to the next line of the running sequence. */
  skip(): void {
    this.stopVoice();
    this.stopVoice = () => {};
    this.skipNow();
  }

  cancel(): void {
    this.token++;
    this.skip();
    this.mouth = null;
    this.hud.hideLine();
    this.busy = false;
    this.talking = false;
  }
}
