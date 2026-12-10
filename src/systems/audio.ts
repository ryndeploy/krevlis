/**
 * Procedural audio for KREVLIS — every sound is synthesised with the Web Audio
 * API, so the title screen ships without audio assets.
 *
 * Buses: master <- music / sfx / ambience / voice, each tied to a settings slider.
 */
import { settings, type Settings } from './settings';

type Bus = 'music' | 'sfx' | 'ambience' | 'voice';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** Minimum gap between two focus ticks; faster requests collapse into one. */
const MOVE_COOLDOWN_MS = 90;

class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses = {} as Record<Bus, GainNode>;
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

  // ------------------------------------------------------------------ ambience

  startAmbience(): void {
    const ctx = this.ctx;
    if (!ctx || this.ambienceRunning) return;
    this.ambienceRunning = true;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    out.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 4);
    out.connect(this.buses.ambience);
    this.ambienceNodes.push(out);

    // Low unstable drone: detuned sub oscillators through a wandering low-pass.
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 160;
    droneFilter.Q.value = 6;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.22;
    droneFilter.connect(droneGain).connect(out);
    [41, 41.6, 61.9, 82.7].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i < 2 ? 'sine' : 'triangle';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = i < 2 ? 0.5 : 0.12;
      o.connect(g).connect(droneFilter);
      o.start();
      this.ambienceNodes.push(o);
    });
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.043;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 70;
    lfo.connect(lfoGain).connect(droneFilter.frequency);
    lfo.start();
    this.ambienceNodes.push(lfo);

    // Room tone.
    const room = this.noiseSource(true);
    const roomF = ctx.createBiquadFilter();
    roomF.type = 'lowpass';
    roomF.frequency.value = 380;
    const roomG = ctx.createGain();
    roomG.gain.value = 0.05;
    room.connect(roomF).connect(roomG).connect(out);
    room.start();
    this.ambienceNodes.push(room);

    // Fluorescent hum (mains harmonics) — boosted by buzz() when a tube flickers.
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.value = 120;
    const humF = ctx.createBiquadFilter();
    humF.type = 'bandpass';
    humF.frequency.value = 240;
    humF.Q.value = 3;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0.012;
    hum.connect(humF).connect(this.humGain).connect(out);
    hum.start();
    this.ambienceNodes.push(hum);

    this.schedule(() => this.radio(), 9, 22);
    this.schedule(() => this.clank(), 14, 34);
    this.schedule(() => this.musicSwell(), 18, 30);
    window.setTimeout(() => this.musicSwell(), 3500);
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
    out.gain.cancelScheduledValues(ctx.currentTime);
    out.gain.setTargetAtTime(0.0001, ctx.currentTime, fade / 4);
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
    this.humGain.gain.setValueAtTime(0.012 + 0.05 * strength, t);
    this.humGain.gain.setTargetAtTime(0.012, t + 0.05, 0.08);
    const n = this.noiseSource();
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 3000;
    const g = ctx.createGain();
    this.env(g, t, 0.003, 0.05 * strength, 0.06);
    n.connect(f).connect(g).connect(this.buses.ambience);
    n.start(t, rand(0, 3), 0.1);
  }

  /** Distant police radio: static burst + garbled formant "voice". */
  private radio(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.05;
    const dur = rand(1.2, 2.6);
    const pan = ctx.createStereoPanner();
    pan.pan.value = rand(-0.7, 0.7);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    pan.connect(lp).connect(this.buses.ambience);
    lp.connect(this.reverb);

    // squelch blip
    const blip = ctx.createOscillator();
    blip.type = 'square';
    blip.frequency.value = 1150;
    const bg = ctx.createGain();
    this.env(bg, t, 0.005, 0.015, 0.06);
    blip.connect(bg).connect(pan);
    blip.start(t);
    blip.stop(t + 0.1);

    // static
    const n = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1600;
    bp.Q.value = 1.4;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(0.06, t + 0.04);
    ng.gain.setValueAtTime(0.045, t + dur);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15);
    n.connect(bp).connect(ng).connect(pan);
    n.start(t, rand(0, 1), dur + 0.3);

    this.garbledVoice(t, dur, pan.pan.value, 1);
  }

  /** Formant-filtered sawtooth that reads as unintelligible speech. */
  private garbledVoice(t: number, dur: number, panValue: number, level: number, base = rand(95, 140)): void {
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
    vg.connect(vlp).connect(vpan).connect(this.buses.voice);
    v.start(t + 0.1);
    v.stop(t + dur + 0.1);
  }

  /** Distant metallic machinery. */
  private clank(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.05;
    const n = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = rand(70, 140);
    bp.Q.value = 18;
    const g = ctx.createGain();
    this.env(g, t, 0.01, 0.6, 1.6);
    const pan = ctx.createStereoPanner();
    pan.pan.value = rand(-0.9, 0.9);
    n.connect(bp).connect(g).connect(pan);
    pan.connect(this.reverb);
    const dry = ctx.createGain();
    dry.gain.value = 0.25;
    pan.connect(dry).connect(this.buses.ambience);
    n.start(t, rand(0, 2), 2);
  }

  /** Sparse dissonant pad on the music bus. */
  private musicSwell(): void {
    const ctx = this.ctx!;
    if (!this.ambienceRunning) return;
    const t = ctx.currentTime + 0.1;
    const dur = rand(7, 11);
    const roots = [55, 58.27, 61.74, 49];
    const root = roots[Math.floor(Math.random() * roots.length)];
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    g.connect(lp);
    lp.connect(this.buses.music);
    lp.connect(this.reverb);
    [1, 1.059, 1.498, 2.0].forEach((mul, i) => {
      const o = ctx.createOscillator();
      o.type = i === 3 ? 'sine' : 'triangle';
      o.frequency.value = root * mul * 2;
      o.detune.value = rand(-8, 8);
      const og = ctx.createGain();
      og.gain.value = i === 3 ? 0.25 : 0.4;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + dur + 0.1);
    });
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

  /** Tape recorder playback: click, hiss with wow/flutter, a slowed voice. */
  recorder(dur: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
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
    // a low, slowed voice — twice, like a replay
    this.garbledVoice(t + 0.6, dur * 0.42, 0, 1.6, 72);
    this.garbledVoice(t + 0.6 + dur * 0.5, dur * 0.4, 0, 1.4, 66);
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
}

export const audio = new AudioEngine();
