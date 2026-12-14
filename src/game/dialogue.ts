import { audio, type VoiceKind } from '../systems/audio';
import type { Hud, Speaker } from './hud';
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
  /** Paused (the pause menu is open): the line stays, its timer and voice stop; new lines wait. */
  private paused = false;
  private resumeWaiters: (() => void)[] = [];
  /** The running line's timer, so pause can stop it and resume can restart it with what was left. */
  private timer = { id: 0, endsAt: 0, left: 0, resolve: () => {}, kind: undefined as VoiceKind | undefined };
  /** The running line's recording: where it started (performance.now) and from how far in, so resume picks it up. */
  private clip: { buf: AudioBuffer; kind: VoiceKind; startedAt: number; offset: number } | null = null;

  constructor(private hud: Hud) {}

  async play(lines: Line[]): Promise<void> {
    const my = ++this.token;
    this.busy = true;
    let prevWho: Speaker | undefined;
    for (const line of lines) {
      if (this.paused) await new Promise<void>((r) => this.resumeWaiters.push(r));
      if (my !== this.token) return;
      const text = tr(line.text);
      const kind = VOICE[line.who];
      // Aaron is voiced only when he speaks out loud ('aaron', his own recordings, no murmur); his thoughts ('self')
      // stay silent text
      const clipKind: VoiceKind | undefined = kind ?? (line.who === 'aaron' ? 'self' : undefined);
      const buf = line.voice && clipKind ? await audio.loadClip(line.voice) : null;
      // a beat when the other side starts talking, so a conversation goes back and forth instead of running on
      if (prevWho && prevWho !== line.who && prevWho !== 'self' && (buf || kind)) {
        this.hud.hideLine();
        await new Promise((r) => setTimeout(r, TURN_GAP_MS));
        if (this.paused) await new Promise<void>((r) => this.resumeWaiters.push(r));
        if (my !== this.token) return;
      }
      prevWho = line.who;
      if (my !== this.token) return;
      // on screen just long enough to read once (about 14 Korean characters a second), then gone; a recorded line
      // stays up until it has been said
      let dur = line.dur ?? Math.min(4.5, Math.max(1.6, 0.8 + text.length * (text.match(/[가-힣]/) ? 0.07 : 0.035)));
      if (buf) dur = Math.max(dur, buf.duration + 0.45);
      this.hud.showLine(line.who, line.name ? tr(line.name) : '', text);
      this.stopVoice();
      this.clip = null;
      if (buf && clipKind) {
        this.clip = { buf, kind: clipKind, startedAt: performance.now(), offset: 0 };
        this.stopVoice = audio.voiceClip(buf, clipKind);
      } else this.stopVoice = kind ? audio.voiceLine(kind, Math.max(1, dur - 0.6)) : () => {};
      await new Promise<void>((resolve) => {
        this.timer = { id: window.setTimeout(resolve, dur * 1000), endsAt: performance.now() + dur * 1000, left: 0, resolve, kind };
        this.skipNow = () => {
          clearTimeout(this.timer.id);
          resolve();
        };
      });
      this.skipNow = () => {};
    }
    if (my !== this.token) return;
    this.stopVoice();
    this.stopVoice = () => {};
    this.hud.hideLine();
    this.busy = false;
  }

  /** Stops the running line where it is (timer and voice); lines due to start wait for resume(). */
  pause(): void {
    if (this.paused) return;
    this.paused = true;
    if (!this.busy) return;
    clearTimeout(this.timer.id);
    this.timer.left = Math.max(0, this.timer.endsAt - performance.now());
    if (this.clip) this.clip.offset += (performance.now() - this.clip.startedAt) / 1000;
    this.stopVoice();
    this.stopVoice = () => {};
  }

  /** Carries on: the line gets the time it had left, its voice picks up again, waiting lines go. */
  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    if (this.busy && this.timer.left > 0) {
      const left = this.timer.left;
      this.timer.left = 0;
      this.timer.endsAt = performance.now() + left;
      this.timer.id = window.setTimeout(this.timer.resolve, left);
      if (this.clip) {
        this.clip.startedAt = performance.now();
        this.stopVoice = audio.voiceClip(this.clip.buf, this.clip.kind, this.clip.offset);
      } else if (this.timer.kind && left > 400) this.stopVoice = audio.voiceLine(this.timer.kind, Math.max(0.4, left / 1000 - 0.3));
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
    this.hud.hideLine();
    this.busy = false;
  }
}
