import { audio, type VoiceKind } from '../systems/audio';
import type { Hud, Speaker } from './hud';
import { tr, type Tx } from './text';

export interface Line {
  who: Speaker;
  /** Speaker label shown before the line (empty = Aaron's own thoughts). */
  name?: Tx;
  text: Tx;
  /** Seconds on screen; default scales with length. */
  dur?: number;
}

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

  constructor(private hud: Hud) {}

  async play(lines: Line[]): Promise<void> {
    const my = ++this.token;
    this.busy = true;
    for (const line of lines) {
      if (my !== this.token) return;
      const text = tr(line.text);
      const dur = line.dur ?? Math.min(6.5, Math.max(2.2, text.length * (text.match(/[가-힣]/) ? 0.11 : 0.055)));
      this.hud.showLine(line.who, line.name ? tr(line.name) : '', text);
      this.stopVoice();
      const kind = VOICE[line.who];
      this.stopVoice = kind ? audio.voiceLine(kind, Math.max(1, dur - 0.6)) : () => {};
      await new Promise<void>((resolve) => {
        const id = window.setTimeout(resolve, dur * 1000);
        this.skipNow = () => {
          clearTimeout(id);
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
