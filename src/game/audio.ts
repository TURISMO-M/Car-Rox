import type { SurfaceType } from './types';

export class CarAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private hornGain: GainNode | null = null;
  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private muted = false;
  private initialized = false;

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.42;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine harmonic pair through warm low-pass filter
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 280;
      engFilter.Q.value = 2.2;

      const engGain = ctx.createGain();
      engGain.gain.value = 0.0;
      engFilter.connect(engGain);
      engGain.connect(master);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 60;
      osc1.connect(engFilter);
      osc1.start();

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 30;
      osc2.connect(engFilter);
      osc2.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineFilter = engFilter;
      this.engineGain = engGain;

      // Tire screech / gravel skid noise buffer
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.96 * b0 + white * 0.25;
        data[i] = b0 * 1.4;
      }

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuffer;
      noiseSrc.loop = true;

      const tireFilter = ctx.createBiquadFilter();
      tireFilter.type = 'bandpass';
      tireFilter.frequency.value = 1350;
      tireFilter.Q.value = 3.2;

      const tireGain = ctx.createGain();
      tireGain.gain.value = 0.0;

      noiseSrc.connect(tireFilter);
      tireFilter.connect(tireGain);
      tireGain.connect(master);
      noiseSrc.start();

      this.tireFilter = tireFilter;
      this.tireGain = tireGain;

      // Dual-tone car horn
      const hornGain = ctx.createGain();
      hornGain.gain.value = 0;
      hornGain.connect(master);

      const h1 = ctx.createOscillator();
      h1.type = 'triangle';
      h1.frequency.value = 415;
      h1.connect(hornGain);
      h1.start();

      const h2 = ctx.createOscillator();
      h2.type = 'sawtooth';
      h2.frequency.value = 518;
      const hFilter = ctx.createBiquadFilter();
      hFilter.type = 'lowpass';
      hFilter.frequency.value = 1600;
      h2.connect(hFilter);
      hFilter.connect(hornGain);
      h2.start();

      this.hornOsc1 = h1;
      this.hornOsc2 = h2;
      this.hornGain = hornGain;

      this.initialized = true;
    } catch {
      // Ignore audio failures in restricted environments
    }
  }

  setMuted(mute: boolean) {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  isMuted() {
    return this.muted;
  }

  update(
    rpm: number,
    maxRpm: number,
    throttle: number,
    slipRatio: number,
    surface: SurfaceType,
    airborne: boolean,
    horn: boolean,
    active: boolean,
  ) {
    if (!this.initialized || !this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter || !this.engineGain || !this.tireGain || !this.tireFilter || !this.hornGain) {
      return;
    }

    const t = this.ctx.currentTime;
    const normRpm = Math.max(0.08, Math.min(1.05, rpm / maxRpm));

    if (!active) {
      this.engineGain.gain.setTargetAtTime(0.03, t, 0.12);
      this.engineOsc1.frequency.setTargetAtTime(52, t, 0.08);
      this.engineOsc2.frequency.setTargetAtTime(26, t, 0.08);
      this.tireGain.gain.setTargetAtTime(0, t, 0.06);
      this.hornGain.gain.setTargetAtTime(0, t, 0.03);
      return;
    }

    const baseFreq = 42 + normRpm * 155;
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, t, 0.035);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.035);
    this.engineFilter.frequency.setTargetAtTime(145 + normRpm * 460 + throttle * 250, t, 0.045);
    this.engineGain.gain.setTargetAtTime(0.11 + throttle * 0.1 + normRpm * 0.04, t, 0.045);

    // Tire slip sound depends on surface
    const slipLevel = airborne ? 0 : Math.max(0, Math.min(1, (slipRatio - 0.48) * 1.6));
    if (surface === 'dirt' || surface === 'grass' || surface === 'sand') {
      this.tireFilter.frequency.setTargetAtTime(480, t, 0.05);
      this.tireFilter.Q.setTargetAtTime(0.8, t, 0.05);
      this.tireGain.gain.setTargetAtTime(slipLevel * 0.16, t, 0.04);
    } else {
      this.tireFilter.frequency.setTargetAtTime(1320 + slipLevel * 320, t, 0.05);
      this.tireFilter.Q.setTargetAtTime(3.6, t, 0.05);
      this.tireGain.gain.setTargetAtTime(slipLevel * 0.12, t, 0.04);
    }

    this.hornGain.gain.setTargetAtTime(horn ? 0.16 : 0, t, 0.02);
  }

  playImpact(strength: number) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const vol = Math.min(0.45, Math.max(0.06, strength * 0.04));
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.16);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  playShift() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.045);
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  playCheckpoint() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, t);
    osc.frequency.setValueAtTime(659.25, t + 0.07);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  playCrateSmash() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, t);
    osc.frequency.exponentialRampToValueAtTime(68, t + 0.14);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.17);

    const chime = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(587.33, t);
    chime.frequency.setValueAtTime(880, t + 0.05);
    cg.gain.setValueAtTime(0.12, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    chime.connect(cg);
    cg.connect(this.masterGain);
    chime.start(t);
    chime.stop(t + 0.21);
  }

  playMissionComplete() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const start = t + i * 0.085;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.15, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  }

  playMissionFail() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [293.66, 220.0];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const start = t + i * 0.16;
      osc.type = 'sawtooth';
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 600;
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.1, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(f);
      f.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }

  dispose() {
    if (this.hornOsc1) { try { this.hornOsc1.stop(); } catch { /* ignore */ } }
    if (this.hornOsc2) { try { this.hornOsc2.stop(); } catch { /* ignore */ } }
    if (this.engineOsc1) { try { this.engineOsc1.stop(); } catch { /* ignore */ } }
    if (this.engineOsc2) { try { this.engineOsc2.stop(); } catch { /* ignore */ } }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.initialized = false;
  }
}
