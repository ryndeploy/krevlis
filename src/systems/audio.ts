/**
 * Procedural audio for KREVLIS — every sound is synthesised with the Web Audio
 * API, so the title screen ships without audio assets.
 *
 * Buses: master <- music / sfx / ambience / voice, each tied to a settings slider.
 */
import { loadPacked } from '../demo/packed';
import { settings, type Settings } from './settings';
import { CLIPS, CAR_PASS_PEAK, type ClipSet } from './ambienceClips';

type Bus = 'music' | 'sfx' | 'ambience' | 'voice';
export type Surface = 'concrete' | 'wood' | 'tile';
/** Where a voice comes from. 'self' is Aaron himself (recordings only): his thoughts and what he says, dry. */
export type VoiceKind = 'radio' | 'phone' | 'tape' | 'near' | 'self';

/** Handle to the in-game ambience bed. */
export interface GameAmbience {
  /** 0..1 — how far forward the uneasy layer sits. */
  setTension(v: number): void;
  /** Bring the whole bed to `level` (1 = normal) over `sec` seconds. */
  duck(level: number, sec: number): void;
  stop(fade?: number): void;
}

/** The world's bed: one set of layers whose mix follows the place (see AudioEngine.startPlaceAmbience). */
/** A neighbour's TV, metres from its door (2026-12-24, user: only right at the door, fading out as he leaves it): whole this near, gone this far. */
const TV_NEAR = { full: 0.8, none: 2.4 };
export type AmbiencePlace = 'building' | 'street' | 'car' | 'station' | 'quiet';
export interface PlaceAmbience extends GameAmbience {
  setPlace(p: AmbiencePlace, sec?: number): void;
  /** The car: 0 idling .. 1 cruising (engine pitch and road noise). */
  setDrive(v: number): void;
  /** CHAPTER 02 ACT 02's weather (C-03): sleet is rain on the glass and the lot; snow and overcast are quiet. */
  setWeather(w: Weather): void;
}

export type Weather = 'snow' | 'sleet' | 'overcast';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** Minimum gap between two focus ticks; faster requests collapse into one. */
const MOVE_COOLDOWN_MS = 90;
/** Minimum gap between mouse-hover ticks; ticks inside it are dropped. */
const HOVER_COOLDOWN_MS = 200;
/** Resting level of the fluorescent hum in the ambience bed. */
const HUM_LEVEL = 0.008;
/**
 * Voice mixing groups, both under the voice bus (so the player's voice slider moves them together):
 * 'room' is people in the same space (Aaron out loud, Noah), 'line' is a voice coming down a phone or radio.
 * A line voice is band-limited and pushed at 1.8 kHz, so at the same file level it reads louder and sharper than a
 * room voice: it sits a little under it. Each group has a gentle leveller so one line or one speaker never jumps out.
 */
const ROOM_LEVEL = 1;
const LINE_LEVEL = 0.72;
/** The phone & radio slider's default; the line group is at LINE_LEVEL there. */
const LINE_DEFAULT = 80;
/** The radio group: a handset voice in the room's air, a little under a room voice, over the music. */
const RADIO_LEVEL = 0.85;
/**
 * The radio sound (2026-12-14: the old one, 450-2800 Hz with +3 dB at 1.8 kHz and a tanh drive, smeared the consonants
 * and no word could be made out). Now only the edges are cut: the band keeps 2-3.5 kHz where consonants live, a small
 * lift there keeps words apart, no distortion. Hiss, the key click and the squelch tail sit behind the voice on the sfx
 * bus (the effects slider), never on the voice itself. 'weak' and 'old' are kept to compare (audio.radioPreset).
 */
const RADIO_PRESETS = {
  // hiss 0.06 (was 0.0035, 2026-12-14): the static is heard all through the line, about 15 dB under the words
  final: { hp: 300, lp: 3600, lift: 2, liftAt: 2600, drive: 0, hiss: 0.06 },
  weak: { hp: 200, lp: 5000, lift: 0, liftAt: 2600, drive: 0, hiss: 0.002 },
  old: { hp: 450, lp: 2800, lift: 3, liftAt: 1800, drive: 1.6, hiss: 0.0025 },
} as const;
/** Per-speaker trim inside the room group (Noah's recordings run about 2 dB over Aaron's). */
const NEAR_TRIM = 0.8;
/** A phone or radio murmur (no recording) next to a recorded voice answering it: its syllables are this much louder. */
const LINE_MURMUR_BOOST = 11;

class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses = {} as Record<Bus, GainNode>;
  /** Voice mixing groups (see ROOM_LEVEL). */
  private room!: GainNode;
  private line!: GainNode;
  private radioGroup!: GainNode;
  private spans = new WeakMap<AudioBuffer, { head: number; tail: number }>();
  /** Which radio sound plays (RADIO_PRESETS); changed only to compare them. */
  radioPreset: keyof typeof RADIO_PRESETS = 'final';
  private bedOut: GainNode | null = null;
  private moveVoice: { out: GainNode; endsAt: number } | null = null;
  private moveLastAt = 0;
  private movePending = 0;
  private reverb!: ConvolverNode;
  private noiseBuf!: AudioBuffer;
  private humGain!: GainNode;
  private timers: number[] = [];
  private ambienceRunning = false;
  private ambienceNodes: AudioNode[] = [];

  /** Must be called from a user gesture (autoplay policy). */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.ratio.value = 12;
    limiter.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.connect(limiter);
    (['music', 'sfx', 'ambience', 'voice'] as Bus[]).forEach((b) => {
      const g = ctx.createGain();
      g.connect(this.master);
      this.buses[b] = g;
    });

    const group = (level: number): GainNode => {
      const lev = ctx.createDynamicsCompressor();
      lev.threshold.value = -30;
      lev.knee.value = 12;
      lev.ratio.value = 2.5;
      lev.attack.value = 0.01;
      lev.release.value = 0.25;
      const g = ctx.createGain();
      g.gain.value = level;
      g.connect(lev).connect(this.buses.voice);
      return g;
    };
    this.room = group(ROOM_LEVEL);
    this.line = group(LINE_LEVEL);
    this.radioGroup = group(RADIO_LEVEL);

    this.noiseBuf = this.makeNoise(4);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.makeImpulse(3.2, 2.6);
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    this.reverb.connect(wet).connect(this.master);

    this.applyVolumes(settings.get());
    settings.subscribe((s) => this.applyVolumes(s));
  }

  private applyVolumes(s: Settings): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const curve = (v: number) => (v / 100) ** 2;
    this.master.gain.setTargetAtTime(curve(s.audio.master), now, 0.05);
    this.buses.music.gain.setTargetAtTime(curve(s.audio.music), now, 0.05);
    this.buses.sfx.gain.setTargetAtTime(curve(s.audio.sfx), now, 0.05);
    this.buses.ambience.gain.setTargetAtTime(curve(s.audio.ambience), now, 0.05);
    this.buses.voice.gain.setTargetAtTime(curve(s.audio.voice), now, 0.05);
    // phone & radio: its own slider, inside the voice slider (turning calls down leaves the room voices alone)
    const lineK = ((s.audio.phone ?? LINE_DEFAULT) / LINE_DEFAULT) ** 2;
    this.line.gain.setTargetAtTime(LINE_LEVEL * lineK, now, 0.05);
    this.radioGroup.gain.setTargetAtTime(RADIO_LEVEL * lineK, now, 0.05);
  }

  private makeNoise(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  private makeImpulse(seconds: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = ctx.sampleRate * seconds;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
    }
    return buf;
  }

  private noiseSource(loop = false): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = loop;
    if (!loop) src.loopStart = 0;
    return src;
  }

  private env(g: GainNode, t: number, attack: number, peak: number, release: number): void {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
  }

  private schedule(fn: () => void, minS: number, maxS: number): void {
    const id = window.setTimeout(() => {
      if (!this.ambienceRunning) return;
      fn();
      this.schedule(fn, minS, maxS);
    }, rand(minS, maxS) * 1000);
    this.timers.push(id);
  }

  /**
   * A car going past on a wet, snowy road (the street's passing traffic, world/world.ts): the tyres' hiss on slush
   * (band of noise round 1.4 kHz) and a low engine rumble. The caller moves it each frame with level 0..1 (distance)
   * and pan -1..1 (side), and stops it when the car has gone. Silent until the audio is unlocked.
   */
  passingCar(): { set(level: number, pan: number): void; stop(): void } {
    const ctx = this.ctx;
    if (!ctx) return { set() {}, stop() {} };
    const out = ctx.createGain();
    out.gain.value = 0.0001;
    const panner = ctx.createStereoPanner();
    out.connect(panner).connect(this.buses.ambience);
    const hiss = this.noiseSource(true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    bp.Q.value = 0.6;
    const hg = ctx.createGain();
    hg.gain.value = 0.5;
    hiss.connect(bp).connect(hg).connect(out);
    const rumble = this.noiseSource(true);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 140;
    const rg = ctx.createGain();
    rg.gain.value = 1.4;
    rumble.connect(lp).connect(rg).connect(out);
    hiss.start(ctx.currentTime, Math.random() * 3);
    rumble.start(ctx.currentTime, Math.random() * 3);
    return {
      set(level, pan) {
        const now = ctx.currentTime;
        out.gain.setTargetAtTime(Math.max(0.0001, level * 0.22), now, 0.08);
        panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), now, 0.08);
      },
      stop() {
        const now = ctx.currentTime;
        out.gain.setTargetAtTime(0.0001, now, 0.2);
        hiss.stop(now + 1.2);
        rumble.stop(now + 1.2);
      },
    };
  }

  // ------------------------------------------------------------------ ambience

  startAmbience(): void {
    const ctx = this.ctx;
    if (!ctx || this.ambienceRunning) return;
    this.ambienceRunning = true;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    // slow, quiet entrance; the bed sits under everything else
    out.gain.exponentialRampToValueAtTime(0.8, ctx.currentTime + 6);
    out.connect(this.buses.ambience);
    this.ambienceNodes.push(out);
    // the musical bed (drone + air) follows the Music volume, the rest Ambience
    const bed = ctx.createGain();
    bed.gain.setValueAtTime(0.0001, ctx.currentTime);
    bed.gain.exponentialRampToValueAtTime(0.8, ctx.currentTime + 6);
    bed.connect(this.buses.music);
    this.bedOut = bed;
    this.ambienceNodes.push(bed);

    // Deep drone: two sub sines a fraction of a hertz apart (slow beating) and a
    // faint fifth, through a soft, slowly wandering low-pass. No melody, no pulse.
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 130;
    droneFilter.Q.value = 1.2;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.17;
    droneFilter.connect(droneGain).connect(bed);
    [
      [40.5, 'sine', 0.5],
      [40.82, 'sine', 0.45],
      [60.9, 'sine', 0.07],
    ].forEach(([f, type, level]) => {
      const o = ctx.createOscillator();
      o.type = type as OscillatorType;
      o.frequency.value = f as number;
      const g = ctx.createGain();
      g.gain.value = level as number;
      o.connect(g).connect(droneFilter);
      o.start();
      this.ambienceNodes.push(o);
    });
    this.ambienceNodes.push(this.slowLfo(0.019, 45, droneFilter.frequency));

    // Room tone: the near-silence of an empty building.
    const room = this.noiseSource(true);
    const roomF = ctx.createBiquadFilter();
    roomF.type = 'lowpass';
    roomF.frequency.value = 320;
    const roomG = ctx.createGain();
    roomG.gain.value = 0.035;
    room.connect(roomF).connect(roomG).connect(out);
    room.start();
    this.ambienceNodes.push(room);

    // Air: unpitched breath of the corridor, a wide band of noise whose colour
    // and level drift over tens of seconds, mostly heard through the reverb.
    const air = this.noiseSource(true);
    const airF = ctx.createBiquadFilter();
    airF.type = 'bandpass';
    airF.frequency.value = 520;
    airF.Q.value = 0.6;
    const airG = ctx.createGain();
    airG.gain.value = 0.018;
    air.connect(airF).connect(airG);
    airG.connect(bed);
    airG.connect(this.reverb);
    air.start(0, 1.3);
    this.ambienceNodes.push(air);
    this.ambienceNodes.push(this.slowLfo(0.011, 220, airF.frequency));
    this.ambienceNodes.push(this.slowLfo(0.017, 0.01, airG.gain));

    // Fluorescent hum (mains harmonics), very low; a tube's wobble lifts it a little.
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.value = 120;
    const humF = ctx.createBiquadFilter();
    humF.type = 'bandpass';
    humF.frequency.value = 240;
    humF.Q.value = 3;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = HUM_LEVEL;
    hum.connect(humF).connect(this.humGain).connect(out);
    hum.start();
    this.ambienceNodes.push(hum);

    // Far-away, unidentifiable sounds, all with soft attacks.
    this.schedule(() => this.distantMurmur(), 26, 52);
    this.schedule(() => this.distantThud(), 34, 70);
    this.schedule(() => this.pipeGroan(), 45, 90);
  }

  /** A sine LFO of `depth` added onto `param`, returned so it can be stopped. */
  private slowLfo(freq: number, depth: number, param: AudioParam): OscillatorNode {
    const ctx = this.ctx!;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = depth;
    lfo.connect(g).connect(param);
    lfo.start();
    return lfo;
  }

  stopAmbience(fade = 1.5): void {
    const ctx = this.ctx;
    if (!ctx || !this.ambienceRunning) return;
    this.ambienceRunning = false;
    this.timers.forEach((id) => clearTimeout(id));
    this.timers = [];
    const nodes = this.ambienceNodes;
    this.ambienceNodes = [];
    const out = nodes[0] as GainNode;
    for (const g of [out, this.bedOut]) {
      if (!g) continue;
      g.gain.cancelScheduledValues(ctx.currentTime);
      g.gain.setValueAtTime(g.gain.value, ctx.currentTime);
      g.gain.setTargetAtTime(0.0001, ctx.currentTime, fade / 4);
    }
    this.bedOut = null;
    window.setTimeout(() => {
      nodes.forEach((n) => {
        if (n instanceof AudioScheduledSourceNode) n.stop();
        n.disconnect();
      });
    }, fade * 1000 + 200);
  }

  /** Fluorescent tube crackle — called by the renderer when a light flickers. */
  buzz(strength = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.ambienceRunning) return;
    const t = ctx.currentTime;
    this.humGain.gain.cancelScheduledValues(t);
    this.humGain.gain.setTargetAtTime(HUM_LEVEL + 0.02 * strength, t, 0.03);
    this.humGain.gain.setTargetAtTime(HUM_LEVEL, t + 0.12, 0.15);
    const n = this.noiseSource();
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 3000;
    const g = ctx.createGain();
    this.env(g, t, 0.004, 0.012 * strength, 0.05);
    n.connect(f).connect(g).connect(this.buses.ambience);
    n.start(t, rand(0, 3), 0.1);
  }

  private garbledVoice(t: number, dur: number, panValue: number, level: number, base = rand(95, 140)): void {
    this.garbledVoiceTo(this.room, t, dur, panValue, level, base);
  }

  private garbledVoiceTo(dest: AudioNode, t: number, dur: number, panValue: number, level: number, base = rand(95, 140)): void {
    const ctx = this.ctx!;
    const v = ctx.createOscillator();
    v.type = 'sawtooth';
    v.frequency.setValueAtTime(base, t + 0.12);
    for (let k = 0.2; k < dur; k += rand(0.12, 0.28)) v.frequency.linearRampToValueAtTime(base * rand(0.8, 1.35), t + k);
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 5;
    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 7;
    for (let k = 0.15; k < dur; k += rand(0.09, 0.2)) {
      f1.frequency.linearRampToValueAtTime(rand(450, 900), t + k);
      f2.frequency.linearRampToValueAtTime(rand(1100, 2200), t + k);
    }
    const vg = ctx.createGain();
    vg.gain.setValueAtTime(0.0001, t);
    for (let k = 0.15; k < dur - 0.1; k += rand(0.15, 0.35)) {
      vg.gain.linearRampToValueAtTime(rand(0.01, 0.05) * level, t + k);
      vg.gain.linearRampToValueAtTime(rand(0.0, 0.01) * level, t + k + 0.08);
    }
    vg.gain.linearRampToValueAtTime(0.0001, t + dur);
    const vpan = ctx.createStereoPanner();
    vpan.pan.value = panValue;
    const vlp = ctx.createBiquadFilter();
    vlp.type = 'lowpass';
    vlp.frequency.value = 2400;
    v.connect(f1).connect(vg);
    v.connect(f2).connect(vg);
    vg.connect(vlp).connect(vpan).connect(dest);
    v.start(t + 0.1);
    v.stop(t + dur + 0.1);
  }

  /** Muffled, unintelligible voice somewhere else in the building. */
  private distantMurmur(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.1;
    const dur = rand(2.5, 4.5);
    // through walls: heavy low-pass, slow swell in and out, mostly reverb
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 1.2);
    g.gain.setValueAtTime(0.5, t + dur - 1.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const send = ctx.createGain();
    send.gain.value = 0.35;
    lp.connect(g);
    g.connect(this.reverb);
    g.connect(send).connect(this.buses.ambience);
    const tap = ctx.createGain();
    tap.connect(lp);
    this.garbledVoiceTo(tap, t, dur, rand(-0.8, 0.8), 0.5, rand(85, 110));
  }

  /** A soft, heavy thud far away: a door, a body of water in a pipe, something. */
  private distantThud(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.05;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(rand(52, 64), t);
    o.frequency.exponentialRampToValueAtTime(38, t + 1.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 110;
    const pan = ctx.createStereoPanner();
    pan.pan.value = rand(-0.9, 0.9);
    o.connect(lp).connect(g).connect(pan);
    pan.connect(this.reverb);
    const dry = ctx.createGain();
    dry.gain.value = 0.3;
    pan.connect(dry).connect(this.buses.ambience);
    o.start(t);
    o.stop(t + 2.8);
  }

  /** Old pipes settling: a low, slowly sagging groan with no clear pitch. */
  private pipeGroan(): void {
    const ctx = this.ctx!;
    if (Math.random() < 0.5 && this.playClip('pipeKnock', this.buses.ambience, 0.22, rand(0.85, 1.05), rand(-0.7, 0.7), 1500)) return;
    const t = ctx.currentTime + 0.1;
    const dur = rand(4, 7);
    const n = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 9;
    const f0 = rand(150, 210);
    bp.frequency.setValueAtTime(f0, t);
    bp.frequency.linearRampToValueAtTime(f0 * rand(0.72, 0.85), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + dur * 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const pan = ctx.createStereoPanner();
    pan.pan.value = rand(-0.7, 0.7);
    n.connect(bp).connect(g).connect(pan);
    pan.connect(this.reverb);
    const dry = ctx.createGain();
    dry.gain.value = 0.2;
    pan.connect(dry).connect(this.buses.ambience);
    n.start(t, rand(0, 2), dur + 0.1);
  }

  // ------------------------------------------------------------------ ui sfx

  /**
   * Focus tick for menus and lists. Only one tick sounds at a time: a new one
   * cuts the previous off (8 ms fade, no click), and ticks requested inside the
   * cooldown collapse into a single trailing tick for the latest item, so a fast
   * mouse sweep never smears into a burst.
   */
  move(): void {
    if (!this.ctx) return;
    const wait = this.moveLastAt + MOVE_COOLDOWN_MS - performance.now();
    if (wait > 0) {
      if (!this.movePending) {
        this.movePending = window.setTimeout(() => {
          this.movePending = 0;
          this.playMove();
        }, wait);
      }
      return;
    }
    this.playMove();
  }

  /**
   * Mouse-hover tick. Call it only when the hovered item actually changes.
   * Unlike move(), ticks inside the cooldown are dropped (no trailing tick),
   * so sweeping the mouse quickly over a list never drums.
   */
  hover(): void {
    if (!this.ctx || this.movePending) return;
    if (performance.now() - this.moveLastAt < HOVER_COOLDOWN_MS) return;
    this.playMove();
  }

  private playMove(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.movePending) {
      clearTimeout(this.movePending);
      this.movePending = 0;
    }
    this.moveLastAt = performance.now();
    const t = ctx.currentTime;
    // steal the voice: fade out whatever tick is still ringing
    const prev = this.moveVoice;
    if (prev && t < prev.endsAt) {
      prev.out.gain.cancelScheduledValues(t);
      prev.out.gain.setValueAtTime(prev.out.gain.value, t);
      prev.out.gain.linearRampToValueAtTime(0, t + 0.008);
    }
    const out = ctx.createGain();
    out.connect(this.buses.sfx);
    // low, dry thump
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(72, t + 0.045);
    const g = ctx.createGain();
    this.env(g, t, 0.002, 0.18, 0.05);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.07);
    // short, crisp edge on top
    const n = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2800;
    bp.Q.value = 2.5;
    const ng = ctx.createGain();
    this.env(ng, t, 0.001, 0.07, 0.016);
    n.connect(bp).connect(ng).connect(out);
    n.start(t, rand(0, 3), 0.03);
    const voice = { out, endsAt: t + 0.07 };
    this.moveVoice = voice;
    o.onended = () => {
      out.disconnect();
      if (this.moveVoice === voice) this.moveVoice = null;
    };
  }

  select(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.25);
    const g = ctx.createGain();
    this.env(g, t, 0.003, 0.4, 0.3);
    o.connect(g).connect(this.buses.sfx);
    g.connect(this.reverb);
    o.start(t);
    o.stop(t + 0.4);
    this.glitch(0.5);
  }

  back(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
    const g = ctx.createGain();
    this.env(g, t, 0.002, 0.2, 0.1);
    o.connect(g).connect(this.buses.sfx);
    o.start(t);
    o.stop(t + 0.15);
  }

  denied(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 62;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 400;
    const g = ctx.createGain();
    this.env(g, t, 0.002, 0.08, 0.12);
    o.connect(lp).connect(g).connect(this.buses.sfx);
    o.start(t);
    o.stop(t + 0.16);
  }

  glitch(strength = 1): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const n = this.noiseSource();
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) curve[i] = Math.round(((i / 128 - 1) * 4)) / 4;
    shaper.curve = curve;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    for (let k = 0; k < 0.14; k += 0.02) g.gain.setValueAtTime(Math.random() < 0.6 ? 0.05 * strength : 0.0001, t + k);
    g.gain.setValueAtTime(0.0001, t + 0.16);
    n.connect(shaper).connect(hp).connect(g).connect(this.buses.sfx);
    n.start(t, rand(0, 3), 0.2);
  }

  // ------------------------------------------------------------------ opening

  /**
   * Tape recorder playback: click and hiss, and the tape's recording (`clip`, Aaron's voice with the recorder baked in)
   * from 0.6 s; without the file, the old slowed murmur. Returns stop (the opening skipped mid-tape).
   */
  recorder(dur: number, clip?: string): () => void {
    const ctx = this.ctx;
    if (!ctx) return () => {};
    const t = ctx.currentTime + 0.05;
    // play-button clunk
    const k = ctx.createOscillator();
    k.type = 'square';
    k.frequency.setValueAtTime(220, t);
    k.frequency.exponentialRampToValueAtTime(60, t + 0.05);
    const kg = ctx.createGain();
    this.env(kg, t, 0.001, 0.12, 0.06);
    k.connect(kg).connect(this.buses.sfx);
    k.start(t);
    k.stop(t + 0.1);
    // hiss
    const n = this.noiseSource();
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 4200;
    hp.Q.value = 0.6;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.linearRampToValueAtTime(0.035, t + 0.15);
    ng.gain.setValueAtTime(0.035, t + dur);
    ng.gain.linearRampToValueAtTime(0.0001, t + dur + 0.2);
    n.connect(hp).connect(ng).connect(this.buses.sfx);
    n.start(t, rand(0, 1), dur + 0.3);
    let stopped = false;
    let stopVoice = () => {};
    let timer = 0;
    const murmur = () => {
      // a low, slowed voice — twice, like a replay
      this.garbledVoice(t + 0.6, dur * 0.42, 0, 1.6, 72);
      this.garbledVoice(t + 0.6 + dur * 0.5, dur * 0.4, 0, 1.4, 66);
    };
    if (!clip) murmur();
    else
      void this.loadClip(clip).then((buf) => {
        if (stopped) return;
        if (!buf) return murmur();
        // voiceClip starts 0.02 s after it is called: the first word lands 0.6 s into the tape, as the transcript says
        const wait = Math.max(0, t + 0.58 - ctx.currentTime);
        timer = window.setTimeout(() => {
          if (!stopped) stopVoice = this.voiceClip(buf, 'tape');
        }, wait * 1000);
      });
    return () => {
      if (stopped) return;
      stopped = true;
      window.clearTimeout(timer);
      stopVoice();
      ng.gain.cancelScheduledValues(ctx.currentTime);
      ng.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03);
    };
  }

  /** A single heavy footstep in the corridor. */
  footstep(strength = 1): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const g = ctx.createGain();
    this.env(g, t, 0.003, 0.35 * strength, 0.16);
    o.connect(g).connect(this.buses.sfx);
    g.connect(this.reverb);
    o.start(t);
    o.stop(t + 0.25);
    const n = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 700;
    bp.Q.value = 1.5;
    const ng = ctx.createGain();
    this.env(ng, t, 0.002, 0.08 * strength, 0.05);
    n.connect(bp).connect(ng).connect(this.buses.sfx);
    ng.connect(this.reverb);
    n.start(t, rand(0, 3), 0.1);
  }

  /** Deep impact for hard cuts and the logo. */
  boom(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 1.6);
    const g = ctx.createGain();
    this.env(g, t, 0.005, 0.7, 2.2);
    o.connect(g).connect(this.buses.music);
    g.connect(this.reverb);
    o.start(t);
    o.stop(t + 2.4);
    this.glitch(0.8);
  }

  /** Rising pressure under the approach shot. Returns a stop function. */
  riser(dur: number): () => void {
    const ctx = this.ctx;
    if (!ctx) return () => {};
    const t = ctx.currentTime;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(55, t);
    o2.frequency.setValueAtTime(58.3, t);
    o1.frequency.linearRampToValueAtTime(82, t + dur);
    o2.frequency.linearRampToValueAtTime(87.3, t + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(120, t);
    lp.frequency.exponentialRampToValueAtTime(1400, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + dur);
    o1.connect(lp);
    o2.connect(lp);
    lp.connect(g).connect(this.buses.music);
    o1.start(t);
    o2.start(t);
    const stop = () => {
      const n = ctx.currentTime;
      g.gain.cancelScheduledValues(n);
      g.gain.setValueAtTime(0.0001, n);
      try {
        o1.stop(n + 0.02);
        o2.stop(n + 0.02);
      } catch {
        /* already stopped */
      }
    };
    o1.stop(t + dur + 0.05);
    o2.stop(t + dur + 0.05);
    return stop;
  }

  /**
   * Ringback heard while a call goes out ("calling…"): a clean 440 + 480 Hz pair, 2 s on and 4 s off, through a
   * phone-earpiece band. Built to sit apart from the game's low drone and sliding unease (it used to be the
   * 165 Hz vibration buzz, which blurred into them). Loops until the returned stop function is called.
   */
  ringback(): () => void {
    const ctx = this.ctx;
    if (!ctx) return () => {};
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 700;
    bp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    const oscs = [440, 480].map((f) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.connect(bp);
      return o;
    });
    bp.connect(g).connect(this.buses.sfx);
    const t0 = ctx.currentTime + 0.25;
    const cycles = 20; // two minutes at most; the caller stops it long before
    for (let i = 0; i < cycles; i++) {
      const s = t0 + i * 6;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.linearRampToValueAtTime(0.05, s + 0.03);
      g.gain.setValueAtTime(0.05, s + 1.97);
      g.gain.linearRampToValueAtTime(0.0001, s + 2);
    }
    oscs.forEach((o) => {
      o.start(t0);
      o.stop(t0 + cycles * 6);
    });
    let done = false;
    return () => {
      if (done) return;
      done = true;
      const n = ctx.currentTime;
      g.gain.cancelScheduledValues(n);
      g.gain.setValueAtTime(g.gain.value, n);
      g.gain.linearRampToValueAtTime(0.0001, n + 0.04);
      oscs.forEach((o) => {
        try {
          o.stop(n + 0.06);
        } catch {
          /* already stopped */
        }
      });
      setTimeout(() => (bp.disconnect(), g.disconnect()), 200);
    };
  }

  /** Phone vibrating on a table (prologue). Returns a stop function. */
  phoneVibration(): () => void {
    const ctx = this.ctx;
    if (!ctx) return () => {};
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 165;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 600;
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    o.connect(lp).connect(g).connect(this.buses.sfx);
    g.connect(this.reverb);
    const t0 = ctx.currentTime + 0.1;
    for (let i = 0; i < 4; i++) {
      const s = t0 + i * 1.6;
      for (let p = 0; p < 2; p++) {
        const ps = s + p * 0.45;
        g.gain.setValueAtTime(0.0001, ps);
        g.gain.linearRampToValueAtTime(0.09, ps + 0.02);
        g.gain.setValueAtTime(0.09, ps + 0.32);
        g.gain.linearRampToValueAtTime(0.0001, ps + 0.36);
      }
    }
    o.start(t0);
    o.stop(t0 + 6.6);
    return () => {
      try {
        o.stop();
      } catch {
        /* already stopped */
      }
    };
  }

  /** A phone buzzing twice on a table over there. */
  tableBuzz(x: number, y: number, z: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + 0.02;
    const to = this.spot({ x, y, z }, 1.6);
    const s = this.send(to, 0.4);
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 165;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    for (const at of [t, t + 0.45]) {
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(0.13, at + 0.02);
      g.gain.setValueAtTime(0.13, at + 0.32);
      g.gain.linearRampToValueAtTime(0.0001, at + 0.36);
    }
    o.connect(lp).connect(g).connect(to);
    o.start(t);
    o.stop(t + 0.9);
    this.cleanup(o, lp, g, s);
  }

  /** A pot simmering in somebody's kitchen, down a telephone line: the hiss of it and its bubbles. Returns a stop. */
  potOnStove(): () => void {
    const ctx = this.ctx;
    if (!ctx) return () => {};
    const t = ctx.currentTime;
    const line = ctx.createBiquadFilter();
    line.type = 'bandpass';
    line.frequency.value = 900;
    line.Q.value = 0.6;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(1, t + 1.2);
    line.connect(out).connect(this.buses.sfx);
    const n = this.noiseSource();
    n.loop = true;
    const hiss = ctx.createGain();
    hiss.gain.value = 0.018;
    n.connect(hiss).connect(line);
    n.start(t);
    const bubble = () => {
      const at = ctx.currentTime + 0.01;
      const o = ctx.createOscillator();
      const f = rand(240, 520);
      o.frequency.setValueAtTime(f, at);
      o.frequency.exponentialRampToValueAtTime(f * 1.9, at + 0.07);
      const g = ctx.createGain();
      this.env(g, at, 0.006, rand(0.015, 0.05), 0.07);
      o.connect(g).connect(line);
      o.start(at);
      o.stop(at + 0.12);
      o.onended = () => (o.disconnect(), g.disconnect());
    };
    const timer = window.setInterval(() => ctx.state === 'running' && Math.random() < 0.7 && bubble(), 110);
    return () => {
      clearInterval(timer);
      const now = ctx.currentTime;
      out.gain.cancelScheduledValues(now);
      out.gain.setValueAtTime(out.gain.value, now);
      out.gain.linearRampToValueAtTime(0.0001, now + 0.05);
      n.stop(now + 0.08);
      setTimeout(() => [n, hiss, line, out].forEach((x) => x.disconnect()), 300);
    };
  }

  /** Two notes of a doorbell in another house, down the line. */
  farDoorbell(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + 0.05;
    for (const [i, f] of [659, 523].entries()) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const g = ctx.createGain();
      this.env(g, t + i * 0.55, 0.005, 0.05, 0.9);
      o.connect(g).connect(this.buses.sfx);
      o.start(t + i * 0.55);
      o.stop(t + i * 0.55 + 1.1);
      this.cleanup(o, g);
    }
  }

  /** A short notification buzz in the pocket: one pulse per 'on' step of a vibration pattern (ms on, off, ...). */
  phoneBuzz(pattern: number[]): void {
    const ctx = this.ctx;
    if (!ctx || !this.cool('phoneBuzz', 400)) return;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 165;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 600;
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    o.connect(lp).connect(g).connect(this.buses.sfx);
    const t0 = ctx.currentTime + 0.03;
    let at = t0;
    pattern.forEach((ms, i) => {
      const d = ms / 1000;
      if (i % 2 === 0) {
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(0.07, at + 0.015);
        g.gain.setValueAtTime(0.07, at + Math.max(0.02, d - 0.03));
        g.gain.linearRampToValueAtTime(0.0001, at + d);
      }
      at += d;
    });
    o.start(t0);
    o.stop(at + 0.05);
    o.onended = () => (o.disconnect(), lp.disconnect(), g.disconnect());
  }

  // ------------------------------------------------------------------ in-game
  // Every in-game sound builds its own short-lived node chain that stops itself
  // and disconnects on end; repeatable sounds share a per-key cooldown so mashing
  // a key never stacks voices.

  private cooldowns = new Map<string, number>();

  private cool(key: string, ms: number): boolean {
    const now = performance.now();
    if ((this.cooldowns.get(key) ?? 0) > now) return false;
    this.cooldowns.set(key, now + ms);
    return true;
  }

  /** Disconnects `nodes` once `src` has finished playing. */
  private cleanup(src: AudioScheduledSourceNode, ...nodes: AudioNode[]): void {
    src.onended = () => {
      src.disconnect();
      nodes.forEach((n) => n.disconnect());
    };
  }

  /** A small reverb send so close sounds sit in the room without washing out. */
  private send(from: AudioNode, level: number): GainNode {
    const g = this.ctx!.createGain();
    g.gain.value = level;
    from.connect(g).connect(this.reverb);
    return g;
  }

  /** Long-running bed for playable scenes: drone, room tone, unease, far events. */
  startGameAmbience(): GameAmbience {
    return this.startGameAmbienceCore(true);
  }

  /** The bed itself; CHAPTER 02 leaves the room tone, the tube and the building's sounds to its place layers. */
  private startGameAmbienceCore(withRoom = true): GameAmbience {
    const ctx = this.ctx;
    if (!ctx) return { setTension() {}, duck() {}, stop() {} };
    const t0 = ctx.currentTime;
    const nodes: AudioNode[] = [];
    const timers: number[] = [];
    let alive = true;

    const out = ctx.createGain(); // ambience bus side
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.exponentialRampToValueAtTime(1, t0 + 4);
    out.connect(this.buses.ambience);
    const bed = ctx.createGain(); // music bus side
    bed.gain.setValueAtTime(0.0001, t0);
    bed.gain.exponentialRampToValueAtTime(1, t0 + 5);
    bed.connect(this.buses.music);
    nodes.push(out, bed);

    // drone: low beating pair through a wandering low-pass
    const dF = ctx.createBiquadFilter();
    dF.type = 'lowpass';
    dF.frequency.value = 120;
    const dG = ctx.createGain();
    dG.gain.value = 0.12;
    dF.connect(dG).connect(bed);
    for (const [f, lv] of [
      [43.6, 0.5],
      [43.92, 0.45],
      [65.3, 0.05],
    ]) {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = lv;
      o.connect(g).connect(dF);
      o.start();
      nodes.push(o, g);
    }
    nodes.push(dF, dG, this.slowLfo(0.023, 35, dF.frequency));

    // room tone
    const room = this.noiseSource(true);
    const rF = ctx.createBiquadFilter();
    rF.type = 'lowpass';
    rF.frequency.value = 280;
    const rG = ctx.createGain();
    rG.gain.value = withRoom ? 0.03 : 0;
    room.connect(rF).connect(rG).connect(out);
    room.start();
    nodes.push(room, rF, rG);

    // unease: two detuned partials in a narrow, slowly sliding band; the
    // tension parameter brings it forward
    const uF = ctx.createBiquadFilter();
    uF.type = 'bandpass';
    uF.frequency.value = 380;
    uF.Q.value = 6;
    const uG = ctx.createGain();
    uG.gain.value = 0.0001;
    uF.connect(uG).connect(bed);
    this.send(uG, 0.4);
    for (const f of [97.9, 103.6]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      o.connect(uF);
      o.start();
      nodes.push(o);
    }
    nodes.push(uF, uG, this.slowLfo(0.031, 120, uF.frequency));

    // a tube somewhere: mains hum, barely there
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.value = 120;
    const hF = ctx.createBiquadFilter();
    hF.type = 'bandpass';
    hF.frequency.value = 240;
    hF.Q.value = 3;
    const hG = ctx.createGain();
    hG.gain.value = withRoom ? 0.006 : 0;
    hum.connect(hF).connect(hG).connect(out);
    hum.start();
    nodes.push(hum, hF, hG);

    const every = (fn: () => void, a: number, b: number) => {
      const id = window.setTimeout(() => {
        if (!alive) return;
        fn();
        every(fn, a, b);
      }, rand(a, b) * 1000);
      timers.push(id);
    };
    every(() => this.distantThud(), 30, 65);
    if (withRoom) every(() => this.pipeGroan(), 40, 80);
    every(() => this.distantMurmur(), 55, 110);
    if (withRoom) every(() => this.creak(), 18, 40);
    if (withRoom) every(() => this.upstairsSteps(), 50, 100);

    return {
      setTension: (v: number) => {
        if (!alive) return;
        const c = Math.max(0, Math.min(1, v));
        uG.gain.setTargetAtTime(0.002 + c * 0.03, ctx.currentTime, 1.5);
      },
      duck: (level: number, sec: number) => {
        if (!alive) return;
        const now = ctx.currentTime;
        for (const g of [out, bed]) {
          g.gain.cancelScheduledValues(now);
          g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
          g.gain.setTargetAtTime(Math.max(0.0001, level), now, sec / 3);
        }
      },
      stop: (fade = 1.2) => {
        if (!alive) return;
        alive = false;
        timers.forEach((id) => clearTimeout(id));
        const now = ctx.currentTime;
        for (const g of [out, bed]) {
          g.gain.cancelScheduledValues(now);
          g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
          g.gain.setTargetAtTime(0.0001, now, fade / 4);
        }
        window.setTimeout(() => {
          nodes.forEach((n) => {
            if (n instanceof AudioScheduledSourceNode) n.stop();
            n.disconnect();
          });
        }, fade * 1000 + 300);
      },
    };
  }

  /**
   * CHAPTER 02 (code-built, no recordings): the same drone and unease as CHAPTER 01 under four place layers that
   * cross-fade as Aaron moves: a stairwell's tone and a fluorescent hum (building, station), wind and a far city
   * (street), an engine, tyres on a wet road and the heater (car).
   */
  startPlaceAmbience(): PlaceAmbience {
    const ctx = this.ctx;
    if (!ctx) return { setTension() {}, duck() {}, stop() {}, setPlace() {}, setDrive() {}, setWeather() {} };
    const base = this.startGameAmbienceCore(false);
    const t0 = ctx.currentTime;
    const nodes: AudioNode[] = [];
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.exponentialRampToValueAtTime(1, t0 + 3);
    out.connect(this.buses.ambience);
    nodes.push(out);
    const layer = () => {
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      g.connect(out);
      nodes.push(g);
      return g;
    };
    const room = layer();
    const street = layer();
    const car = layer();
    const office = layer();
    // building: low room tone and a tube
    {
      const n = this.noiseSource(true);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 240;
      const g = ctx.createGain();
      g.gain.value = 0.035;
      n.connect(f).connect(g).connect(room);
      n.start();
      const hum = ctx.createOscillator();
      hum.type = 'sawtooth';
      hum.frequency.value = 120;
      const hf = ctx.createBiquadFilter();
      hf.type = 'bandpass';
      hf.frequency.value = 240;
      hf.Q.value = 4;
      const hg = ctx.createGain();
      hg.gain.value = 0.006;
      hum.connect(hf).connect(hg).connect(room);
      hum.start();
      nodes.push(n, f, g, hum, hf, hg);
    }
    // street: wind (a slowly moving band) and the far city
    {
      const n = this.noiseSource(true);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 500;
      f.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.value = 0.05;
      n.connect(f).connect(g).connect(street);
      n.start();
      const city = this.noiseSource(true);
      const cf = ctx.createBiquadFilter();
      cf.type = 'lowpass';
      cf.frequency.value = 160;
      const cg = ctx.createGain();
      cg.gain.value = 0.05;
      city.connect(cf).connect(cg).connect(street);
      city.start();
      nodes.push(n, f, g, city, cf, cg, this.slowLfo(0.07, 260, f.frequency), this.slowLfo(0.05, 0.02, g.gain));
    }
    // car: engine (two partials through a low-pass), tyres, heater fan
    const eng: OscillatorNode[] = [];
    const roadG = ctx.createGain();
    roadG.gain.value = 0.02;
    {
      const ef = ctx.createBiquadFilter();
      ef.type = 'lowpass';
      ef.frequency.value = 180;
      const eg = ctx.createGain();
      eg.gain.value = 0.09;
      ef.connect(eg).connect(car);
      for (const [mult, type] of [
        [1, 'sawtooth'],
        [2, 'triangle'],
      ] as const) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = 32 * mult;
        o.connect(ef);
        o.start();
        eng.push(o);
        nodes.push(o);
      }
      const road = this.noiseSource(true);
      const rf = ctx.createBiquadFilter();
      rf.type = 'lowpass';
      rf.frequency.value = 420;
      road.connect(rf).connect(roadG).connect(car);
      road.start();
      const fan = this.noiseSource(true);
      const ff = ctx.createBiquadFilter();
      ff.type = 'bandpass';
      ff.frequency.value = 1400;
      ff.Q.value = 0.8;
      const fg = ctx.createGain();
      fg.gain.value = 0.008;
      fan.connect(ff).connect(fg).connect(car);
      fan.start();
      nodes.push(ef, eg, road, rf, roadG, fan, ff, fg);
    }
    // weather (ACT 02): sleet's patter, a hiss above a soft low-pass, with a slow swell; silent until set
    const rainG = ctx.createGain();
    rainG.gain.value = 0.0001;
    {
      const rn = this.noiseSource(true);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 900;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 5200;
      const sw = ctx.createGain();
      sw.gain.value = 1;
      rn.connect(hp).connect(lp).connect(sw).connect(rainG).connect(out);
      rn.start();
      nodes.push(rn, hp, lp, sw, rainG, this.slowLfo(0.09, 0.25, sw.gain));
    }
    // station: office tone, a brighter hum, the heating
    {
      const n = this.noiseSource(true);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 420;
      const g = ctx.createGain();
      g.gain.value = 0.03;
      n.connect(f).connect(g).connect(office);
      n.start();
      const hum = ctx.createOscillator();
      hum.type = 'square';
      hum.frequency.value = 120;
      const hf = ctx.createBiquadFilter();
      hf.type = 'bandpass';
      hf.frequency.value = 360;
      hf.Q.value = 5;
      const hg = ctx.createGain();
      hg.gain.value = 0.004;
      hum.connect(hf).connect(hg).connect(office);
      hum.start();
      nodes.push(n, f, g, hum, hf, hg);
    }
    // recordings (2026-12-22): a neighbour's TV and water in the pipes under the room tone, someone upstairs now and then
    this.preloadClips();
    let place: AmbiencePlace = 'quiet';
    for (const [set, gain, lp] of [
      // (the TV is not here: it is behind 306's door, heard near it — see listen())
      ['pipes', 0.035, 1800],
    ] as [ClipSet, number, number][]) {
      void this.loadClip(CLIPS[set][0] ?? '').then((buf) => {
        if (!buf || !alive) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = lp;
        const g = ctx.createGain();
        g.gain.value = gain;
        src.connect(f).connect(g).connect(room);
        src.start(ctx.currentTime, Math.random() * buf.duration);
        nodes.push(src, f, g);
      });
    }
    const upstairs = () => {
      const id = window.setTimeout(() => {
        if (!alive) return;
        if (place === 'building') this.upstairsSteps();
        upstairs();
      }, rand(45, 95) * 1000);
      void id;
    };
    upstairs();
    const levels: Record<AmbiencePlace, [number, number, number, number]> = {
      building: [1, 0.12, 0, 0],
      street: [0, 1, 0, 0],
      car: [0, 0.25, 1, 0],
      station: [0, 0, 0, 1],
      quiet: [0, 0, 0, 0],
    };
    let alive = true;
    const api: PlaceAmbience = {
      setTension: (v) => base.setTension(v),
      duck: (level, sec) => {
        base.duck(level, sec);
        if (!alive) return;
        const now = ctx.currentTime;
        out.gain.cancelScheduledValues(now);
        out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), now);
        out.gain.setTargetAtTime(Math.max(0.0001, level), now, sec / 3);
      },
      setPlace: (p, sec = 1.2) => {
        if (!alive) return;
        place = p;
        const now = ctx.currentTime;
        [room, street, car, office].forEach((g, i) => {
          g.gain.cancelScheduledValues(now);
          g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
          g.gain.setTargetAtTime(Math.max(0.0001, levels[p][i]), now, sec / 3);
        });
      },
      setDrive: (v) => {
        if (!alive) return;
        const k = Math.max(0, Math.min(1, v));
        const now = ctx.currentTime;
        eng.forEach((o, i) => o.frequency.setTargetAtTime((32 + 26 * k) * (i + 1), now, 0.8));
        roadG.gain.setTargetAtTime(0.02 + 0.16 * k, now, 0.8);
      },
      setWeather: (w) => {
        if (!alive) return;
        const now = ctx.currentTime;
        rainG.gain.cancelScheduledValues(now);
        rainG.gain.setValueAtTime(Math.max(0.0001, rainG.gain.value), now);
        rainG.gain.setTargetAtTime(w === 'sleet' ? 0.05 : 0.0001, now, 1);
      },
      stop: (fade = 1.2) => {
        base.stop(fade);
        if (!alive) return;
        alive = false;
        const now = ctx.currentTime;
        out.gain.cancelScheduledValues(now);
        out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), now);
        out.gain.setTargetAtTime(0.0001, now, fade / 4);
        window.setTimeout(() => {
          nodes.forEach((n) => {
            if (n instanceof AudioScheduledSourceNode) n.stop();
            n.disconnect();
          });
        }, fade * 1000 + 300);
      },
    };
    return api;
  }

  /** A door: the latch, the swing, and it settling in its frame. `heavy` for a steel or a front door. */
  door(heavy = false): void {
    if (!this.ctx || !this.cool('door', 300)) return;
    const t = this.ctx.currentTime;
    this.grain(t, 1800, 6, 0.04, 0.05);
    this.grain(t + 0.05, heavy ? 420 : 620, 2, heavy ? 0.5 : 0.35, heavy ? 0.04 : 0.025, 0.08);
    this.tone(t + (heavy ? 0.55 : 0.4), 'sine', heavy ? 70 : 110, heavy ? 50 : 80, 0.18, heavy ? 0.08 : 0.04, 400);
    this.grain(t + (heavy ? 0.56 : 0.41), 1300, 5, 0.05, 0.03);
  }

  /** Knuckles on a flat's steel door, three times. */
  knock(): void {
    if (!this.ctx || !this.cool('knock', 500)) return;
    for (const [i, dt] of [0, 0.19, 0.4].entries()) {
      const t = this.ctx.currentTime + dt;
      this.tone(t, 'sine', 190, 120, 0.09, i === 1 ? 0.1 : 0.13, 700);
      this.grain(t, 900, 2.5, 0.035, 0.09);
    }
  }

  /** A clock on a wall in the next room: its tick (0) or its tock (1). */
  wallClock(beat: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.grain(t, beat ? 1500 : 2100, 5, 0.018, 0.16);
    this.tone(t, 'sine', beat ? 520 : 680, beat ? 430 : 560, 0.04, 0.02, 1400);
  }

  /** A car door: the handle, a heavy shut. */
  carDoor(): void {
    if (!this.ctx || !this.cool('carDoor', 400)) return;
    const t = this.ctx.currentTime;
    this.grain(t, 2200, 8, 0.03, 0.04);
    this.tone(t + 0.35, 'sine', 90, 45, 0.22, 0.14, 300);
    this.grain(t + 0.35, 700, 2, 0.12, 0.05);
  }

  /** One wiper pass across a wet windscreen: the rubber drag, a soft knock where it turns (CHAPTER 02, the drive). */
  wiper(): void {
    if (!this.ctx || !this.cool('wiper', 300)) return;
    const t = this.ctx.currentTime;
    this.grain(t, 900, 1.4, 0.42, 0.018, 0.08);
    this.grain(t + 0.46, 320, 3, 0.05, 0.03);
  }

  /** The indicator relay: one tick and its tock. */
  indicator(): void {
    if (!this.ctx || !this.cool('indicator', 200)) return;
    const t = this.ctx.currentTime;
    this.grain(t, 3200, 9, 0.012, 0.05);
    this.grain(t + 0.38, 2500, 9, 0.012, 0.04);
  }

  /** A burst of radio hiss, under the breath (the car radio between calls). */
  radioStatic(sec = 1.2): void {
    if (!this.ctx || !this.cool('radioStatic', 300)) return;
    this.grain(this.ctx.currentTime, 1900, 0.7, sec, 0.012, 0.06);
  }

  /** The heater blowing, low and steady, until stopped. */
  heater(): { stop(): void } {
    if (!this.ctx) return { stop() {} };
    const ctx = this.ctx;
    const n = this.noiseSource(true);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.setTargetAtTime(0.012, ctx.currentTime, 0.6);
    n.connect(lp).connect(g).connect(this.buses.sfx);
    n.start();
    let on = true;
    return {
      stop: () => {
        if (!on) return;
        on = false;
        g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4);
        window.setTimeout(() => {
          n.stop();
          n.disconnect();
          lp.disconnect();
          g.disconnect();
        }, 1800);
      },
    };
  }

  /** The desk sergeant's door release: a low mains buzz, then the strike's clack (CHAPTER 02, the station staff door). */
  doorBuzzer(): void {
    if (!this.ctx || !this.cool('doorBuzzer', 600)) return;
    const t = this.ctx.currentTime;
    this.tone(t, 'sawtooth', 118, 118, 0.55, 0.03, 900);
    this.tone(t, 'square', 236, 236, 0.55, 0.008, 1400);
    this.tone(t + 0.5, 'square', 1800, 600, 0.03, 0.03, 4000);
  }

  /** A desk phone ringing once: the old two-tone bell burst (CHAPTER 02 ACT 02, David's call). */
  deskRing(): void {
    if (!this.ctx || !this.cool('deskRing', 1500)) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const at = t + i * 0.42;
      for (let k = 0; k < 8; k++) this.tone(at + k * 0.045, 'square', k % 2 ? 1180 : 940, k % 2 ? 1180 : 940, 0.04, 0.03, 3200);
    }
  }

  /** Paper: a page turned, a pen on a clipboard. */
  paper(): void {
    if (!this.ctx || !this.cool('paper', 200)) return;
    const t = this.ctx.currentTime;
    if (this.playClip('paper', this.buses.sfx, 0.6, rand(0.96, 1.04))) return;
    this.grain(t, 3800, 1.2, 0.16, 0.025, 0.03);
    this.grain(t + 0.12, 5200, 1.5, 0.1, 0.012, 0.02);
  }

  /**
   * A wallet out of the coat (2026-12-22): the coat's lining, the leather flap folding open, the card slid out of
   * its slot. `back`: the other way, the card slid in and the wallet put away.
   */
  wallet(back = false): void {
    if (!this.ctx || !this.cool('wallet', 300)) return;
    const t = this.ctx.currentTime;
    if (!back) {
      // the hand into the coat: a few soft cloth rubs
      for (let i = 0; i < 4; i++) this.grain(t + i * 0.09 + rand(0, 0.03), rand(900, 1500), 0.9, 0.12, 0.02, 0.03);
      this.grain(t + 0.45, 320, 1.4, 0.09, 0.05, 0.004); // the flap falls open
      this.grain(t + 0.62, 3200, 1.1, 0.22, 0.022, 0.06); // the card out of its slot
    } else {
      this.grain(t, 3000, 1.1, 0.2, 0.02, 0.05); // the card in
      this.grain(t + 0.22, 300, 1.4, 0.08, 0.05, 0.004); // the flap shut
      for (let i = 0; i < 3; i++) this.grain(t + 0.35 + i * 0.09, rand(900, 1500), 0.9, 0.12, 0.018, 0.03);
    }
  }

  /** Floorboards or the building settling somewhere out of sight. */
  private creak(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.05;
    const dur = rand(0.5, 1.1);
    const n = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 14;
    const f0 = rand(380, 620);
    bp.frequency.setValueAtTime(f0, t);
    for (let k = 0.05; k < dur; k += 0.05) bp.frequency.linearRampToValueAtTime(f0 * rand(0.85, 1.15), t + k);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const pan = ctx.createStereoPanner();
    pan.pan.value = rand(-0.9, 0.9);
    n.connect(bp).connect(g).connect(pan);
    pan.connect(this.reverb);
    const dry = ctx.createGain();
    dry.gain.value = 0.25;
    pan.connect(dry).connect(this.buses.ambience);
    n.start(t, rand(0, 3), dur + 0.05);
    this.cleanup(n, bp, g, pan, dry);
  }

  /** A place in the room: what is sent there is heard from it, near or far, from any side. */
  private spot(at: { x: number; y: number; z: number }, near = 1.5): PannerNode {
    const p = this.ctx!.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = near;
    p.positionX.value = at.x;
    p.positionY.value = at.y;
    p.positionZ.value = at.z;
    p.connect(this.buses.sfx);
    window.setTimeout(() => p.disconnect(), 4000);
    return p;
  }

  /** A room door easing open by itself: a dry hinge, drawn out. */
  hinge(x: number, y: number, z: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.cool('hinge', 2000)) return;
    const t = ctx.currentTime;
    const to = this.spot({ x, y, z }, 2);
    const s = this.send(to, 0.35);
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    // it sticks and slips: short pulls, each a little higher
    const pull = ctx.createGain();
    pull.gain.setValueAtTime(0.0001, t);
    let at = t;
    for (let i = 0; i < 9; i++) {
      const len = rand(0.1, 0.22);
      o.frequency.setValueAtTime(rand(150, 190) + i * 13, at);
      o.frequency.linearRampToValueAtTime(rand(185, 240) + i * 13, at + len);
      pull.gain.exponentialRampToValueAtTime(rand(0.25, 0.6), at + len * 0.4);
      pull.gain.exponentialRampToValueAtTime(0.02, at + len);
      at += len;
    }
    pull.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1250;
    f.Q.value = 5;
    o.connect(f).connect(pull).connect(to);
    o.start(t);
    o.stop(at + 0.15);
    this.cleanup(o, f, pull, s);
  }

  /** One footstep; the surface changes its colour. `at`: somebody else's, from there. */
  step(surface: Surface, strength = 1, at?: { x: number; y: number; z: number }): void {
    const ctx = this.ctx;
    if (!ctx || !this.cool('step', 150)) return;
    const to = at ? this.spot(at) : this.buses.sfx;
    const t = ctx.currentTime;
    // the recording when it is loaded: a little higher on tile, lower and duller on wood, never twice the same
    const rec = this.clipPick(strength > 1 ? 'run' : 'walk');
    if (rec) {
      const src = ctx.createBufferSource();
      src.buffer = rec;
      src.playbackRate.value = rand(0.95, 1.05) * (surface === 'tile' ? 1.06 : surface === 'wood' ? 0.92 : 1);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = surface === 'wood' ? 2600 : surface === 'tile' ? 9000 : 6000;
      const g = ctx.createGain();
      g.gain.value = 0.55 * Math.min(1.2, strength) * rand(0.92, 1.05);
      src.connect(f).connect(g).connect(to);
      const s0 = this.send(g, surface === 'tile' ? 0.2 : 0.12);
      src.start(t);
      this.cleanup(src, f, g, s0);
      if (surface === 'wood' && Math.random() < 0.08) window.setTimeout(() => this.boardCreak(), 120);
      return;
    }
    const tone = { concrete: [88, 900, 1.4], wood: [70, 420, 2.2], tile: [120, 1900, 1.1] }[surface];
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(tone[0] * rand(0.92, 1.08), t);
    o.frequency.exponentialRampToValueAtTime(tone[0] * 0.5, t + 0.09);
    const og = ctx.createGain();
    this.env(og, t, 0.003, 0.16 * strength, 0.1);
    o.connect(og).connect(to);
    const s1 = this.send(og, 0.12);
    o.start(t);
    o.stop(t + 0.16);
    this.cleanup(o, og, s1);
    const n = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = tone[1] * rand(0.85, 1.15);
    bp.Q.value = tone[2];
    const ng = ctx.createGain();
    this.env(ng, t, 0.002, 0.05 * strength, surface === 'tile' ? 0.035 : 0.06);
    n.connect(bp).connect(ng).connect(to);
    const s2 = this.send(ng, 0.15);
    n.start(t, rand(0, 3), 0.12);
    this.cleanup(n, bp, ng, s2);
    if (surface === 'wood' && Math.random() < 0.08) window.setTimeout(() => this.boardCreak(), 120);
  }

  private boardCreak(): void {
    const ctx = this.ctx;
    if (!ctx || !this.cool('board', 900)) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(rand(180, 240), t);
    o.frequency.linearRampToValueAtTime(rand(140, 170), t + 0.35);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 700;
    bp.Q.value = 8;
    const g = ctx.createGain();
    this.env(g, t, 0.06, 0.018, 0.3);
    o.connect(bp).connect(g).connect(this.buses.sfx);
    o.start(t);
    o.stop(t + 0.45);
    this.cleanup(o, bp, g);
  }

  /** Lifting something to look at it: a soft rustle and a low touch. */
  inspectOpen(): void {
    const ctx = this.ctx;
    if (!ctx || !this.cool('inspect', 220)) return;
    const t = ctx.currentTime;
    const n = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(900, t);
    bp.frequency.exponentialRampToValueAtTime(2600, t + 0.22);
    const g = ctx.createGain();
    this.env(g, t, 0.04, 0.05, 0.22);
    n.connect(bp).connect(g).connect(this.buses.sfx);
    n.start(t, rand(0, 3), 0.3);
    this.cleanup(n, bp, g);
    const o = ctx.createOscillator();
    o.frequency.value = 82;
    const og = ctx.createGain();
    this.env(og, t, 0.02, 0.05, 0.5);
    o.connect(og).connect(this.buses.sfx);
    const s = this.send(og, 0.3);
    o.start(t);
    o.stop(t + 0.6);
    this.cleanup(o, og, s);
  }

  inspectClose(): void {
    const ctx = this.ctx;
    if (!ctx || !this.cool('inspect', 220)) return;
    const t = ctx.currentTime;
    const n = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(2200, t);
    bp.frequency.exponentialRampToValueAtTime(800, t + 0.16);
    const g = ctx.createGain();
    this.env(g, t, 0.02, 0.035, 0.16);
    n.connect(bp).connect(g).connect(this.buses.sfx);
    n.start(t, rand(0, 3), 0.22);
    this.cleanup(n, bp, g);
  }

  /** Evidence bagged and written down: a dry double click and a low note. */
  /** Dry camera-shutter click for an evidence record card. */
  shutter(): void {
    const ctx = this.ctx;
    if (!ctx || !this.cool('shutter', 300)) return;
    const t = ctx.currentTime;
    for (const [dt, f, v] of [[0, 3200, 0.05], [0.055, 2200, 0.035]] as const) {
      const n = this.noiseSource();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      this.env(g, t + dt, 0.001, v, 0.025);
      n.connect(bp).connect(g).connect(this.buses.sfx);
      n.start(t + dt, rand(0, 3), 0.04);
      this.cleanup(n, bp, g);
    }
  }

  pickup(): void {
    const ctx = this.ctx;
    if (!ctx || !this.cool('pickup', 400)) return;
    const t = ctx.currentTime;
    for (const dt of [0, 0.07]) {
      const n = this.noiseSource();
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2400;
      const g = ctx.createGain();
      this.env(g, t + dt, 0.001, 0.06, 0.03);
      n.connect(hp).connect(g).connect(this.buses.sfx);
      n.start(t + dt, rand(0, 3), 0.05);
      this.cleanup(n, hp, g);
    }
    const o = ctx.createOscillator();
    o.frequency.value = 110;
    const og = ctx.createGain();
    this.env(og, t + 0.08, 0.04, 0.05, 0.9);
    o.connect(og).connect(this.buses.sfx);
    const s = this.send(og, 0.5);
    o.start(t);
    o.stop(t + 1.1);
    this.cleanup(o, og, s);
  }

  /** Unsettling swell for story beats; soft attack, never a jump scare. */
  stinger(strength = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.cool('stinger', 1500)) return;
    const t = ctx.currentTime;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, t);
    lp.frequency.exponentialRampToValueAtTime(1600, t + 1.2);
    lp.frequency.exponentialRampToValueAtTime(200, t + 3.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05 * strength, t + 1.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
    lp.connect(g).connect(this.buses.music);
    const s = this.send(g, 0.8);
    const oscs = [110, 116.5, 155.6, 233.1].map((f) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(lp);
      o.start(t);
      o.stop(t + 3.8);
      return o;
    });
    oscs[0].onended = () => {
      oscs.forEach((o) => o.disconnect());
      [lp, g, s].forEach((n) => n.disconnect());
    };
  }

  /**
   * The jump scare (CHAPTER 01's mirror, 2026-12-26; CHAPTER 02's stairs and basement): everything at once, then gone. A torn burst of noise, a
   * cluster that sinks a semitone while it dies and a blow underneath; the master limiter holds its peak.
   */
  scare(loud = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.cool('scare', 2000)) return;
    const t = ctx.currentTime;
    const out = ctx.createGain();
    this.env(out, t, 0.004, 0.5 * loud, 1.5);
    out.connect(this.buses.sfx);
    const s = this.send(out, 0.5);
    const n = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(3400, t);
    bp.frequency.exponentialRampToValueAtTime(500, t + 0.7);
    const ng = ctx.createGain();
    this.env(ng, t, 0.003, 0.9, 0.7);
    n.connect(bp).connect(ng).connect(out);
    n.start(t, rand(0, 2), 0.9);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(5200, t);
    lp.frequency.exponentialRampToValueAtTime(600, t + 1.4);
    const og = ctx.createGain();
    og.gain.value = 0.16;
    lp.connect(og).connect(out);
    const oscs = [622, 659, 933, 988, 1397].map((f) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.944, t + 1.4);
      o.connect(lp);
      o.start(t);
      o.stop(t + 1.6);
      return o;
    });
    const low = ctx.createOscillator();
    low.frequency.setValueAtTime(92, t);
    low.frequency.exponentialRampToValueAtTime(30, t + 0.9);
    const lg = ctx.createGain();
    this.env(lg, t, 0.004, 1, 1);
    low.connect(lg).connect(out);
    low.start(t);
    low.stop(t + 1.6);
    low.onended = () => {
      [...oscs, low, n, bp, ng, lp, og, lg, out, s].forEach((x) => x.disconnect());
    };
  }

  /** A lamp's relay letting go: a dull clunk overhead, nearer the louder. */
  relay(near = 1): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.grain(t, 1500, 3, 0.03, 0.14 * near);
    this.tone(t, 'sine', 120, 58, 0.2, 0.22 * near, 500);
  }

  /** A steel door thrown shut at a place in the room: the blow, the frame's ring, the room after it. */
  slam(x: number, y: number, z: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.cool('slam', 1000)) return;
    const t = ctx.currentTime;
    const p = ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = 3;
    p.positionX.value = x;
    p.positionY.value = y;
    p.positionZ.value = z;
    p.connect(this.buses.sfx);
    const s = this.send(p, 0.7);
    const nodes: AudioNode[] = [p, s];
    const part = (from: AudioNode, peak: number, len: number, attack = 0.002) => {
      const g = ctx.createGain();
      this.env(g, t, attack, peak, len);
      from.connect(g).connect(p);
      nodes.push(from, g);
    };
    const n = this.noiseSource();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3800, t);
    lp.frequency.exponentialRampToValueAtTime(240, t + 0.3);
    n.connect(lp);
    nodes.push(n);
    part(lp, 1, 0.4);
    n.start(t, rand(0, 2), 0.6);
    for (const [f0, f1, peak, len] of [[105, 42, 1, 0.5], [212, 205, 0.16, 0.7], [347, 340, 0.08, 0.9]]) {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + len);
      part(o, peak, len);
      o.start(t);
      o.stop(t + 1.1);
      if (len === 0.9) o.onended = () => nodes.forEach((x) => x.disconnect());
    }
  }

  /** Weight shifting on the car's back seat: old springs, close behind. */
  seatCreak(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(t, 'triangle', 210, 168, 0.35, 0.02, 900);
    this.grain(t + 0.05, 620, 5, 0.3, 0.035, 0.08);
    this.tone(t + 0.42, 'triangle', 176, 196, 0.22, 0.014, 900);
  }

  /** A low note that rises under everything and is gone: no blow, only the feeling of one coming. */
  under(): void {
    const ctx = this.ctx;
    if (!ctx || !this.cool('under', 2000)) return;
    const t = ctx.currentTime;
    const g = ctx.createGain();
    this.env(g, t, 1.1, 0.42, 1.5);
    g.connect(this.buses.sfx);
    const oscs = [46, 49.2, 92.5].map((f, i) => {
      const o = ctx.createOscillator();
      const v = ctx.createGain();
      v.gain.value = i === 2 ? 0.25 : 0.5;
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * 0.9, t + 2.6);
      o.connect(v).connect(g);
      o.start(t);
      o.stop(t + 2.7);
      return [o, v] as const;
    });
    oscs[0][0].onended = () => [g, ...oscs.flat()].forEach((x) => x.disconnect());
  }

  /** Something unseen in the next room: a single drip into standing water. */
  drip(): void {
    const ctx = this.ctx;
    if (!ctx || !this.cool('drip', 400)) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(rand(1300, 1600), t);
    o.frequency.exponentialRampToValueAtTime(rand(500, 650), t + 0.06);
    const g = ctx.createGain();
    this.env(g, t, 0.002, 0.03, 0.08);
    o.connect(g).connect(this.buses.sfx);
    const s = this.send(g, 1);
    o.start(t);
    o.stop(t + 0.12);
    this.cleanup(o, g, s);
  }

  /** A locked handle rattled twice. */
  locked(): void {
    const ctx = this.ctx;
    if (!ctx || !this.cool('locked', 700)) return;
    const t = ctx.currentTime;
    for (const dt of [0, 0.13, 0.22]) {
      const n = this.noiseSource();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = rand(1200, 1700);
      bp.Q.value = 4;
      const g = ctx.createGain();
      this.env(g, t + dt, 0.002, 0.07, 0.05);
      n.connect(bp).connect(g).connect(this.buses.sfx);
      const s = this.send(g, 0.1);
      n.start(t + dt, rand(0, 3), 0.08);
      this.cleanup(n, bp, g, s);
    }
  }

  /** Flashlight switch. */
  click(): void {
    const ctx = this.ctx;
    if (!ctx || !this.cool('click', 120)) return;
    const t = ctx.currentTime;
    const n = this.noiseSource();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3000;
    const g = ctx.createGain();
    this.env(g, t, 0.001, 0.05, 0.02);
    n.connect(hp).connect(g).connect(this.buses.sfx);
    n.start(t, rand(0, 3), 0.04);
    this.cleanup(n, hp, g);
  }

  /**
   * A wall light switch with no power behind it. 'click': the plastic rocker snapping over, nothing after.
   * 'dead': a loose, softer snap, as if the contacts meet nothing. 'buzz': the snap and a faint mains hum
   * that catches for a moment and dies.
   */
  switchFlip(kind: 'click' | 'dead' | 'buzz'): void {
    if (!this.ctx || !this.cool('switch', 140)) return;
    const t = this.ctx.currentTime;
    if (kind === 'dead') {
      this.grain(t, 1500, 2.5, 0.03, 0.08);
      this.grain(t + 0.012, 700, 1.5, 0.04, 0.04);
      return;
    }
    this.grain(t, 2900, 4, 0.02, 0.11);
    this.grain(t + 0.014, 1300, 2, 0.035, 0.07);
    if (kind === 'buzz') {
      this.tone(t + 0.03, 'sawtooth', 120, 116, 0.2, 0.012, 600);
      this.grain(t + 0.03, 6000, 10, 0.1, 0.004, 0.01);
    }
  }

  /** The breaker panel's steel door: a hinge creak and a dull tick of thin metal. */
  panelDoor(): void {
    if (!this.ctx || !this.cool('panel', 400)) return;
    const t = this.ctx.currentTime;
    this.tone(t, 'triangle', 340, 290, 0.18, 0.012, 1200);
    this.grain(t + 0.02, 900, 3, 0.12, 0.03, 0.03);
    this.grain(t + 0.19, 2200, 4, 0.03, 0.07);
  }

  /** A short tone through a filter, used by the flashlight sounds. */
  private tone(t: number, type: OscillatorType, f0: number, f1: number, dur: number, peak: number, cutoff = 4000): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cutoff;
    const g = ctx.createGain();
    this.env(g, t, 0.003, peak, dur);
    o.connect(lp).connect(g).connect(this.buses.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
    this.cleanup(o, lp, g);
  }

  /** A short band of noise (a click, a scrape, a rattle). */
  private grain(t: number, freq: number, q: number, dur: number, peak: number, attack = 0.002): void {
    const ctx = this.ctx!;
    const n = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    const g = ctx.createGain();
    this.env(g, t, attack, peak, dur);
    n.connect(bp).connect(g).connect(this.buses.sfx);
    n.start(t, rand(0, 3), attack + dur + 0.02);
    this.cleanup(n, bp, g);
  }

  /** Flashlight tail switch pressed ON: a firm two-stage click, the second one bright. */
  flashOn(): void {
    if (!this.ctx || !this.cool('flash', 110)) return;
    const t = this.ctx.currentTime;
    this.grain(t, 2400, 3, 0.025, 0.09);
    this.grain(t + 0.035, 4200, 5, 0.03, 0.12);
    this.tone(t + 0.035, 'square', 2600, 2400, 0.012, 0.012, 6000);
  }

  /** Switch released OFF: the same switch, lower and duller. */
  flashOff(): void {
    if (!this.ctx || !this.cool('flash', 110)) return;
    const t = this.ctx.currentTime;
    this.grain(t, 1700, 3, 0.03, 0.1);
    this.grain(t + 0.03, 900, 2, 0.04, 0.06);
  }

  /** Switch pressed with a flat battery: the click with nothing after it, soft and dead. */
  flashDead(): void {
    if (!this.ctx || !this.cool('flashDead', 250)) return;
    const t = this.ctx.currentTime;
    this.grain(t, 1100, 2, 0.035, 0.07);
  }

  /**
   * Low battery: the bulb's filament sagging (a soft low hum that drops), not a UI beep. Played once at
   * the low mark and once at the critical mark.
   */
  batteryLow(critical = false): void {
    if (!this.ctx || !this.cool('batLow', 2000)) return;
    const t = this.ctx.currentTime;
    this.tone(t, 'sawtooth', critical ? 150 : 190, critical ? 70 : 110, critical ? 0.9 : 0.6, critical ? 0.05 : 0.035, 420);
    this.grain(t + 0.05, 5200, 8, 0.35, critical ? 0.012 : 0.008, 0.08);
  }

  /** The beam dying when the cell runs out. */
  flashDie(): void {
    if (!this.ctx || !this.cool('flashDie', 500)) return;
    const t = this.ctx.currentTime;
    this.tone(t, 'sawtooth', 140, 45, 0.7, 0.05, 380);
    this.grain(t, 4800, 6, 0.25, 0.012, 0.05);
  }

  /** Battery swap, first half: the tail cap unscrewed (a few thread ticks) and the old cell sliding out. */
  batteryOut(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let k = 0; k < 4; k++) this.grain(t + k * 0.075 + rand(0, 0.02), rand(2800, 3600), 6, 0.02, 0.05);
    this.grain(t + 0.36, 700, 1.4, 0.22, 0.06, 0.03);
    this.grain(t + 0.58, 1400, 2, 0.05, 0.09);
  }

  /** Battery swap, second half: the new cell pushed in against the spring, the cap screwed on, a tight click. */
  batteryIn(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.grain(t, 650, 1.3, 0.2, 0.06, 0.03);
    this.tone(t + 0.18, 'triangle', 520, 380, 0.06, 0.02, 1800);
    for (let k = 0; k < 4; k++) this.grain(t + 0.26 + k * 0.07 + rand(0, 0.015), rand(3000, 3800), 6, 0.02, 0.05);
    this.grain(t + 0.58, 2000, 3, 0.03, 0.12);
  }

  /** Power bank: the cable's plug pushed into the flashlight's port (a small plastic click), then one soft rising blip. */
  cableIn(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.grain(t, 2400, 4, 0.025, 0.06);
    this.grain(t + 0.03, 900, 2, 0.04, 0.04);
    this.tone(t + 0.22, 'sine', 880, 1180, 0.12, 0.018, 3000);
  }

  /** Power bank: the plug pulled out, a dull slip and click, no beep. */
  cableOut(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.grain(t, 1200, 2, 0.06, 0.05, 0.02);
    this.grain(t + 0.05, 2800, 5, 0.02, 0.04);
  }

  /** Charging ended (full, or the bank ran dry): one soft falling blip. */
  chargeDone(): void {
    if (!this.ctx || !this.cool('chargeDone', 500)) return;
    const t = this.ctx.currentTime;
    this.tone(t, 'sine', 1180, 880, 0.16, 0.016, 3000);
  }

  /** A spare battery picked up off a surface. */
  batteryPick(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.grain(t, 1600, 2.5, 0.05, 0.07);
    this.tone(t + 0.02, 'triangle', 900, 760, 0.05, 0.015, 2500);
  }

  private keyVoice: GainNode | null = null;
  /** The phone interface sound still ringing, faded out when the next one starts. */
  private uiVoice: GainNode | null = null;

  /**
   * Phone keypad, synthesized clean (no noise, no radio): a dry fingertip tick for
   * a digit, a lighter one for delete, a low click to back out, a two-note chime
   * on unlock, two short low tones on a wrong code. One voice at a time: a new
   * press fades the last one out in 6 ms, so fast typing never stacks or clips.
   * Each digit varies pitch and level by a few percent so it is not mechanical.
   */
  phoneKey(kind: 'digit' | 'del' | 'back' | 'ok' | 'error'): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    if (this.keyVoice) {
      const g = this.keyVoice.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(0, t + 0.006);
    }
    const out = ctx.createGain();
    out.connect(this.buses.sfx);
    this.keyVoice = out;
    const tone = (type: OscillatorType, f0: number, f1: number, at: number, dur: number, peak: number) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, t + at);
      o.frequency.exponentialRampToValueAtTime(f1, t + at + dur);
      const g = ctx.createGain();
      this.env(g, t + at, 0.0015, peak, dur);
      o.connect(g).connect(out);
      o.start(t + at);
      o.stop(t + at + dur + 0.02);
      this.cleanup(o, g);
    };
    const v = 1 + (Math.random() - 0.5) * 0.06;
    const lv = 0.9 + Math.random() * 0.2;
    switch (kind) {
      case 'digit': // the tick of the glass, and a short body under it
        tone('sine', 2400 * v, 1500 * v, 0, 0.018, 0.09 * lv);
        tone('triangle', 1150 * v, 900 * v, 0, 0.032, 0.05 * lv);
        break;
      case 'del':
        tone('sine', 1650 * v, 1100 * v, 0, 0.02, 0.07 * lv);
        tone('triangle', 760 * v, 620 * v, 0, 0.03, 0.035 * lv);
        break;
      case 'back':
        tone('triangle', 520, 360, 0, 0.05, 0.08);
        break;
      case 'ok':
        tone('sine', 880, 880, 0, 0.08, 0.06);
        tone('sine', 1318.5, 1318.5, 0.08, 0.14, 0.06);
        break;
      case 'error':
        tone('triangle', 311, 294, 0, 0.07, 0.08);
        tone('triangle', 311, 294, 0.11, 0.09, 0.08);
        break;
    }
    window.setTimeout(() => {
      if (this.keyVoice === out) this.keyVoice = null;
      out.disconnect();
    }, 450);
  }

  /**
   * The phone's own interface sounds, in the keypad's clean style: a fingertip on glass, quiet, dry, no
   * static and no room (the game's menu select ends in a glitch crackle, which on the phone read as interference).
   * open: an app or page comes up · close: back / home · tab: a tab inside an app · focus: moving the
   * selection with the keys · toggle: a switch in the quick settings · send: a message goes · shutter: the camera.
   */
  phoneUi(kind: 'open' | 'close' | 'tab' | 'focus' | 'toggle' | 'send' | 'shutter'): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (kind === 'focus' && !this.cool('phoneFocus', 45)) return;
    const t = ctx.currentTime;
    if (this.uiVoice && kind !== 'send') {
      const g = this.uiVoice.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(0, t + 0.006);
    }
    const out = ctx.createGain();
    out.connect(this.buses.sfx);
    this.uiVoice = out;
    const tone = (type: OscillatorType, f0: number, f1: number, at: number, dur: number, peak: number) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, t + at);
      o.frequency.exponentialRampToValueAtTime(f1, t + at + dur);
      const g = ctx.createGain();
      this.env(g, t + at, 0.0015, peak, dur);
      o.connect(g).connect(out);
      o.start(t + at);
      o.stop(t + at + dur + 0.02);
      this.cleanup(o, g);
    };
    /** A short band of air: the swish of a sent message, the blades of a shutter. */
    const air = (type: BiquadFilterType, f0: number, f1: number, at: number, dur: number, peak: number, q = 1.2) => {
      const n = this.noiseSource();
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.Q.value = q;
      f.frequency.setValueAtTime(f0, t + at);
      f.frequency.exponentialRampToValueAtTime(f1, t + at + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t + at);
      g.gain.linearRampToValueAtTime(peak, t + at + dur * 0.35);
      g.gain.linearRampToValueAtTime(0, t + at + dur);
      n.connect(f).connect(g).connect(out);
      n.start(t + at, rand(0, 3), dur + 0.02);
    };
    const v = 1 + (Math.random() - 0.5) * 0.05;
    switch (kind) {
      case 'open':
        tone('sine', 1900 * v, 1300 * v, 0, 0.018, 0.065);
        tone('triangle', 880 * v, 760 * v, 0, 0.03, 0.035);
        break;
      case 'close':
        tone('sine', 1350 * v, 950 * v, 0, 0.016, 0.05);
        tone('triangle', 600 * v, 480 * v, 0, 0.03, 0.03);
        break;
      case 'tab':
        tone('sine', 1700 * v, 1250 * v, 0, 0.014, 0.045);
        break;
      case 'focus':
        tone('sine', 2600 * v, 2100 * v, 0, 0.01, 0.022);
        break;
      case 'toggle':
        tone('sine', 2100 * v, 1600 * v, 0, 0.012, 0.05);
        tone('sine', 1500 * v, 1150 * v, 0.032, 0.012, 0.04);
        break;
      case 'send':
        air('bandpass', 700, 3200, 0, 0.22, 0.05, 0.9);
        tone('sine', 1180, 1760, 0.03, 0.12, 0.03);
        break;
      case 'shutter':
        air('highpass', 3500, 2500, 0, 0.03, 0.09);
        air('highpass', 3000, 2200, 0.07, 0.035, 0.07);
        break;
    }
    window.setTimeout(() => {
      if (this.uiVoice === out) this.uiVoice = null;
      out.disconnect();
    }, 500);
  }

  /** Light tube crackle for in-game flickers (no title ambience needed). */
  zap(strength = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.cool('zap', 160)) return;
    const t = ctx.currentTime;
    const n = this.noiseSource();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    for (let k = 0; k < 0.12; k += 0.02) g.gain.setValueAtTime(Math.random() < 0.5 ? 0.02 * strength : 0.0001, t + k);
    g.gain.setValueAtTime(0.0001, t + 0.14);
    n.connect(hp).connect(g).connect(this.buses.sfx);
    n.start(t, rand(0, 3), 0.16);
    this.cleanup(n, hp, g);
  }

  private clips = new Map<string, Promise<AudioBuffer | null>>();

  /** Fetches and decodes a recorded line once (null when it cannot be had: the line then falls back to the murmur). */
  /**
   * Where the player hears from (2026-12-22): the Web Audio listener follows the head (called by Player.update each
   * frame; x/z and the floor, yaw 0 = facing -z). The neighbour's TV behind 306's door (and the same flat on 1F) sits
   * at its door, so it is heard only near it, from its side, and only on its own floor.
   */
  listen(x: number, z: number, floorY: number, yaw: number): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const L = ctx.listener;
    const t = ctx.currentTime;
    const y = floorY + 1.6;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    if (L.positionX) {
      L.positionX.setTargetAtTime(x, t, 0.03);
      L.positionY.setTargetAtTime(y, t, 0.03);
      L.positionZ.setTargetAtTime(z, t, 0.03);
      L.forwardX.setTargetAtTime(fx, t, 0.03);
      L.forwardY.setTargetAtTime(0, t, 0.03);
      L.forwardZ.setTargetAtTime(fz, t, 0.03);
      L.upX.value = 0;
      L.upY.value = 1;
      L.upZ.value = 0;
    } else {
      L.setPosition(x, y, z);
      L.setOrientation(fx, 0, fz, 0, 1, 0);
    }
    if (!this.tvStarted) this.startTvs();
    for (const tv of this.tvs) {
      const d = Math.hypot(x - tv.x, z - tv.z);
      const k = Math.abs(floorY - tv.y) < 1.5 ? Math.max(0, Math.min(1, 1 - (d - TV_NEAR.full) / (TV_NEAR.none - TV_NEAR.full))) : 0;
      tv.g.gain.setTargetAtTime(0.0001 + 0.28 * k * k, t, 0.6);
    }
  }

  private tvs: { g: GainNode; x: number; z: number; y: number }[] = [];
  private tvStarted = false;

  private startTvs(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.tvStarted = true;
    // the flats with a TV on (2026-12-22, user request: some flats have one, the rest are quiet), each just inside its
    // door (plan.ts, shared building; y is the floor). y 0 is also CHAPTER 01's own 3F scene, so 306 sits there too.
    for (const [x, z, y] of [
      [1.5, 3.0, 0], // 306 in CHAPTER 01 (and 106 in the shared building)
      [1.5, 15.95, 0], // 1F, west corridor east side
      [-1.5, 8.5, 3], // 2F, west corridor west side
      [-4.7, 21.7, 3], // 2F, east corridor north side
      [1.5, 3.0, 6], // 306
      [-12.3, 18.9, 6], // 3F, by the lobby
      [1.5, 22.05, 9], // 4F, west corridor east side
    ] as [number, number, number][]) {
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      const tv = { g, x, z, y };
      this.tvs.push(tv);
      void this.loadClip(CLIPS.tv[0] ?? '').then((buf) => {
        if (!buf) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 1300;
        const p = ctx.createPanner();
        p.panningModel = 'HRTF';
        p.distanceModel = 'inverse';
        p.refDistance = 1;
        p.rolloffFactor = 1;
        p.maxDistance = 10;
        p.positionX.value = tv.x;
        p.positionY.value = y + 1.2;
        p.positionZ.value = tv.z;
        src.connect(f).connect(g).connect(p).connect(this.buses.ambience);
        this.send(p, 0.2);
        src.start(ctx.currentTime, Math.random() * buf.duration);
      });
    }
  }

  /** Decoded recordings, by URL (filled as they load). */
  private ready = new Map<string, AudioBuffer>();

  /** One loaded variation of a recorded set, at random; starts loading the set and returns null until one is in. */
  private clipPick(set: ClipSet): AudioBuffer | null {
    if (!this.ctx) return null;
    const got: AudioBuffer[] = [];
    for (const u of CLIPS[set]) {
      const b = this.ready.get(u);
      if (b) got.push(b);
      else if (!this.clips.has(u))
        void this.loadClip(u).then((x) => {
          if (x) this.ready.set(u, x);
        });
    }
    return got.length ? got[Math.floor(Math.random() * got.length)] : null;
  }

  /** Start loading every recording (so the first footstep is already the recorded one). */
  preloadClips(): void {
    (Object.keys(CLIPS) as ClipSet[]).forEach((s) => this.clipPick(s));
  }

  /** Play one variation of a set once; false (and nothing plays) if none is loaded, so the caller synthesises. */
  private playClip(set: ClipSet, dest: AudioNode, gain: number, rate = 1, pan = 0, lowpass = 0, reverb = 0.15): boolean {
    const ctx = this.ctx;
    const buf = this.clipPick(set);
    if (!ctx || !buf) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lowpass || 20000;
    src.connect(f).connect(g).connect(p).connect(dest);
    const s0 = this.send(p, reverb);
    src.start();
    this.cleanup(src, f, g, p, s0);
    return true;
  }

  /** Someone walking about on the floor above (recorded; the synthesised far thud if it has not loaded). */
  private upstairsSteps(): void {
    if (!this.ctx || !this.ambienceRunningAny()) return;
    if (!this.playClip('upstairs', this.buses.ambience, 0.3, rand(0.94, 1.02), rand(-0.4, 0.4), 700, 0.3)) this.distantThud();
  }

  private ambienceRunningAny(): boolean {
    return this.ctx?.state === 'running';
  }

  /**
   * The recorded car going past (2026-12-22), started so that its loudest moment comes as the car is nearest.
   * `delay` is when that is (s from now), `gain` 0..1 how near it comes, `pan` its side. False if not loaded.
   */
  carPass(delay: number, gain: number, pan: number): boolean {
    const ctx = this.ctx;
    const buf = this.clipPick('carPass');
    if (!ctx || !buf) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rand(0.96, 1.04);
    const g = ctx.createGain();
    g.gain.value = 0.4 * gain; // (2026-12-22, user request: too loud) was 0.7
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
    src.connect(g).connect(p).connect(this.buses.ambience);
    const off = Math.max(0, CAR_PASS_PEAK - delay);
    src.start(ctx.currentTime + Math.max(0, delay - CAR_PASS_PEAK), off);
    this.cleanup(src, g, p);
    return true;
  }

  /** The pen writing on the sign log for `dur` seconds (recorded; silent if not loaded). Returns a stop. */
  pen(dur: number): () => void {
    const ctx = this.ctx;
    const buf = this.clipPick('pen');
    if (!ctx || !buf) return () => {};
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.08);
    g.gain.setValueAtTime(0.5, t + Math.max(0.1, dur - 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(g).connect(this.buses.sfx);
    src.start(t, Math.random() * Math.max(0, buf.duration - dur));
    src.stop(t + dur + 0.05);
    this.cleanup(src, g);
    return () => {
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setTargetAtTime(0.0001, now, 0.05);
      try {
        src.stop(now + 0.2);
      } catch {
        /* already stopped */
      }
    };
  }

  loadClip(url: string): Promise<AudioBuffer | null> {
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve(null);
    let p = this.clips.get(url);
    if (!p) {
      p = (__DEMO__ ? loadPacked(url) : fetch(url).then((r) => r.arrayBuffer()))
        .then((b) => ctx.decodeAudioData(b))
        .catch(() => null);
      this.clips.set(url, p);
    }
    return p;
  }

  /**
   * A recorded English line (2026-12-14), from `offset` seconds in. Phone lines go through a phone's band
   * (300 .. 3400 Hz, a little presence at 1.8 kHz, a soft clip of the earpiece) with a faint line hiss under them;
   * other kinds play clean. Returns a stop function.
   */
  /** Which voice group a kind of voice plays in: down a line (phone, radio) or in the room. */
  private groupFor(kind: VoiceKind): GainNode {
    return kind === 'radio' ? this.radioGroup : kind === 'phone' ? this.line : this.room;
  }

  /**
   * Where a recording is actually heard (seconds): the files carry 0.2-0.3 s of silence before the first word and up
   * to 0.9 s after the last, which kept a subtitle up after the voice had stopped. Found once per buffer, not cut from
   * the files: play and subtitle run from `head` to `tail`.
   */
  voiceSpan(buf: AudioBuffer): { head: number; tail: number } {
    let s = this.spans.get(buf);
    if (!s) {
      const d = buf.getChannelData(0);
      const th = 0.003; // about -50 dBFS
      let a = 0;
      while (a < d.length && Math.abs(d[a]) < th) a++;
      let b = d.length - 1;
      while (b > a && Math.abs(d[b]) < th) b--;
      const r = buf.sampleRate;
      s = a >= b ? { head: 0, tail: buf.duration } : { head: Math.max(0, a / r - 0.02), tail: Math.min(buf.duration, b / r + 0.06) };
      this.spans.set(buf, s);
    }
    return s;
  }

  /**
   * `cb.start(from)` when the voice is first heard (the buffer position it starts from), `cb.end()` when it has been
   * said to its end. Neither when it is stopped: the caller stopped it and knows.
   */
  voiceClip(buf: AudioBuffer, kind: VoiceKind, offset = 0, cb: { start?(from: number): void; end?(): void } = {}): () => void {
    const ctx = this.ctx;
    const { head, tail } = this.voiceSpan(buf);
    const from = Math.max(offset, head);
    if (!ctx || from >= tail - 0.01) {
      cb.end?.();
      return () => {};
    }
    const len = tail - from;
    const t = ctx.currentTime + 0.02;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const out = ctx.createGain();
    // the recordings themselves are made quiet (peaks near -10 dBFS, never at full scale: see the design doc), so
    // they play at unity here; turn the files down, not this
    out.gain.value = kind === 'near' ? NEAR_TRIM : 1;
    out.connect(this.groupFor(kind));
    const nodes: AudioNode[] = [src, out];
    let startAt = t;
    if (kind === 'radio') {
      const P = RADIO_PRESETS[this.radioPreset];
      const intro = offset > 0 ? 0 : 0.14; // key click and a breath of static before the first word
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = P.hp;
      hp.Q.value = 0.6;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = P.lp;
      lp.Q.value = 0.6;
      const pk = ctx.createBiquadFilter();
      pk.type = 'peaking';
      pk.frequency.value = P.liftAt;
      pk.gain.value = P.lift;
      pk.Q.value = 0.8;
      let last: AudioNode = src.connect(hp).connect(lp).connect(pk);
      nodes.push(hp, lp, pk);
      if (P.drive > 0) {
        const sh = ctx.createWaveShaper();
        const curve = new Float32Array(256);
        for (let i = 0; i < 256; i++) curve[i] = Math.tanh(P.drive * ((i / 255) * 2 - 1)) / Math.tanh(P.drive);
        sh.curve = curve;
        last = last.connect(sh);
        nodes.push(sh);
      }
      last.connect(out);
      // behind the voice, on the effects bus: open click, hiss while the key is down, squelch tail on release
      if (intro) this.radioClick(t);
      const n = this.noiseSource(true);
      const nf = ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = 2400;
      nf.Q.value = 0.5;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(P.hiss * 2.5, t + 0.03); // the burst as the key opens
      ng.gain.linearRampToValueAtTime(P.hiss, t + intro + 0.02);
      // while the voice runs the static drifts (0.6..1.4 x every 70-160 ms) and now and then crackles (a 15 ms spike),
      // like a handheld set moving about; it stays behind the words, never in place of them
      let at = t + intro + 0.02;
      const end = t + intro + len;
      while (at < end) {
        at += 0.07 + Math.random() * 0.09;
        if (at >= end) break;
        ng.gain.linearRampToValueAtTime(P.hiss * (0.6 + Math.random() * 0.8), at);
        if (Math.random() < 0.12 && at + 0.03 < end) {
          ng.gain.setValueAtTime(P.hiss * (2.5 + Math.random() * 1.5), at + 0.005);
          ng.gain.setValueAtTime(P.hiss, at + 0.02);
        }
      }
      ng.gain.setValueAtTime(P.hiss, end);
      ng.gain.linearRampToValueAtTime(0.0001, end + 0.05);
      n.connect(nf).connect(ng).connect(this.buses.sfx);
      n.start(t);
      n.stop(t + intro + len + 0.1);
      nodes.push(n, nf, ng);
      this.squelch(t + intro + len + 0.04);
      src.start(t + intro, from, len);
      startAt = t + intro;
    } else if (kind === 'phone') {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 300;
      hp.Q.value = 0.7;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3400;
      lp.Q.value = 0.7;
      const pk = ctx.createBiquadFilter();
      pk.type = 'peaking';
      pk.frequency.value = 1800;
      pk.gain.value = 3;
      pk.Q.value = 0.9;
      const sh = ctx.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = (i / 255) * 2 - 1;
        curve[i] = Math.tanh(1.6 * x) / Math.tanh(1.6);
      }
      sh.curve = curve;
      const g = ctx.createGain();
      g.gain.value = 1.1;
      src.connect(hp).connect(lp).connect(pk).connect(sh).connect(g).connect(out);
      nodes.push(hp, lp, pk, sh, g);
      // line hiss, very low: it says "phone" without getting in the way of the words
      const n = this.noiseSource(true);
      const nf = ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = 2000;
      const ng = ctx.createGain();
      ng.gain.value = 0.0025;
      n.connect(nf).connect(ng).connect(out);
      n.start(t);
      n.stop(t + len + 0.2);
      nodes.push(n, nf, ng);
    } else {
      // someone in the room: dry and close, with only a breath of the flat's reverb so it sits in the space;
      // Aaron himself is fully dry (his thoughts are in his head, not in the room)
      src.connect(out);
      if (kind !== 'self') nodes.push(this.send(src, 0.12));
    }
    if (kind !== 'radio') src.start(t, from, len);
    // the subtitle goes up when the first word is heard and down when the last one is
    let stopped = false;
    const startTimer = window.setTimeout(() => !stopped && cb.start?.(from), Math.max(0, (startAt - ctx.currentTime) * 1000));
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      nodes.forEach((x) => x.disconnect());
    };
    src.onended = () => {
      if (!stopped) cb.end?.();
      window.setTimeout(end, 300);
    };
    return () => {
      stopped = true;
      clearTimeout(startTimer);
      if (done) return;
      // gone with its subtitle: a short fade only so it does not click
      out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.012);
      window.setTimeout(() => {
        try {
          src.stop();
        } catch {
          /* already stopped */
        }
        end();
      }, 60);
    };
  }

  /**
   * An unintelligible voice under a subtitle. `kind` shapes where it comes
   * from: a radio, a phone, a tape, or someone standing in the room.
   * Returns a stop function (cuts the line short when skipped).
   */
  voiceLine(kind: VoiceKind, dur: number): () => void {
    const ctx = this.ctx;
    if (!ctx) return () => {};
    const t = ctx.currentTime + 0.03;
    const out = ctx.createGain();
    out.gain.value = 1;
    out.connect(this.groupFor(kind));
    const shape = ctx.createBiquadFilter();
    const extra: AudioNode[] = [];
    let base = 120;
    let level = 1.2;
    if (kind === 'radio' || kind === 'phone') {
      shape.type = 'bandpass';
      shape.frequency.value = kind === 'radio' ? 1500 : 1150;
      shape.Q.value = kind === 'radio' ? 1.6 : 2.4;
      base = kind === 'radio' ? 150 : 108;
      // the syllables only (not the line hiss): at 1.6 the radio sat some 20 dB under Aaron answering it, now a few dB
      // under him (2026-12-14)
      level = 1.6 * LINE_MURMUR_BOOST;
      // line noise under the voice
      const n = this.noiseSource(true);
      const nf = ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.value = kind === 'radio' ? 2600 : 1800;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(kind === 'radio' ? 0.012 : 0.005, t + 0.05);
      ng.gain.setValueAtTime(kind === 'radio' ? 0.012 : 0.005, t + dur);
      ng.gain.linearRampToValueAtTime(0.0001, t + dur + 0.1);
      n.connect(nf).connect(ng).connect(out);
      n.start(t, rand(0, 3));
      n.stop(t + dur + 0.2);
      extra.push(n, nf, ng);
      if (kind === 'radio') {
        this.squelch(t);
        this.squelch(t + dur + 0.05);
      }
    } else if (kind === 'tape') {
      shape.type = 'lowpass';
      shape.frequency.value = 1900;
      base = 92;
      level = 1.5;
    } else {
      // noah: close, low, dry, a little too clean
      shape.type = 'lowpass';
      shape.frequency.value = 1400;
      base = 96;
      level = 1.3;
      this.send(shape, 0.25);
    }
    shape.connect(out);
    this.garbledVoiceTo(shape, t, dur, 0, level, base);
    const end = window.setTimeout(() => {
      out.disconnect();
      shape.disconnect();
      extra.forEach((n) => n.disconnect());
    }, (dur + 0.6) * 1000);
    return () => {
      const now = ctx.currentTime;
      out.gain.setTargetAtTime(0.0001, now, 0.03);
      window.clearTimeout(end);
      window.setTimeout(() => {
        out.disconnect();
        shape.disconnect();
        extra.forEach((n) => {
          if (n instanceof AudioScheduledSourceNode) {
            try {
              n.stop();
            } catch {
              /* already stopped */
            }
          }
          n.disconnect();
        });
      }, 200);
    };
  }

  /** Radio key-up / release burst. */
  /** A handset's key going down: a short dry click. */
  private radioClick(t: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(1800, t);
    o.frequency.exponentialRampToValueAtTime(400, t + 0.02);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2000;
    const g = ctx.createGain();
    this.env(g, t, 0.001, 0.05, 0.03);
    o.connect(f).connect(g).connect(this.buses.sfx);
    o.start(t);
    o.stop(t + 0.05);
    this.cleanup(o, f, g);
  }

  private squelch(t: number): void {
    const ctx = this.ctx!;
    const n = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2200;
    bp.Q.value = 0.8;
    const g = ctx.createGain();
    this.env(g, t, 0.003, 0.05, 0.08);
    n.connect(bp).connect(g).connect(this.buses.sfx);
    n.start(t, rand(0, 3), 0.12);
    this.cleanup(n, bp, g);
  }

  /** Cassette playback bed: clunk, hiss, and a stop clunk. Returns stop. */
  tape(dur: number): () => void {
    const ctx = this.ctx;
    if (!ctx) return () => {};
    const t = ctx.currentTime + 0.02;
    const clunk = (at: number) => {
      const k = ctx.createOscillator();
      k.type = 'square';
      k.frequency.setValueAtTime(220, at);
      k.frequency.exponentialRampToValueAtTime(60, at + 0.05);
      const kg = ctx.createGain();
      this.env(kg, at, 0.001, 0.1, 0.06);
      k.connect(kg).connect(this.buses.sfx);
      k.start(at);
      k.stop(at + 0.1);
      this.cleanup(k, kg);
    };
    clunk(t);
    const n = this.noiseSource(true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 4200;
    bp.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.03, t + 0.15);
    g.gain.setValueAtTime(0.03, t + dur);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.2);
    n.connect(bp).connect(g).connect(this.buses.sfx);
    n.start(t, rand(0, 1));
    n.stop(t + dur + 0.3);
    this.cleanup(n, bp, g);
    let stopped = false;
    const endClunk = window.setTimeout(() => clunk(ctx.currentTime), (dur + 0.2) * 1000);
    return () => {
      if (stopped) return;
      stopped = true;
      window.clearTimeout(endClunk);
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setTargetAtTime(0.0001, now, 0.03);
      clunk(now);
    };
  }
}

export const audio = new AudioEngine();
