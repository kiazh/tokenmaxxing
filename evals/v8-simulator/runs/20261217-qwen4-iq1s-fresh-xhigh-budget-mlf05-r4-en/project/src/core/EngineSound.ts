/**
 * Synthesized engine sound for the V8 simulator. There is no real engine
 * audio recording available, so the sound is generated with the Web Audio
 * API and synchronized to the crankshaft rotation and firing order.
 */
export class EngineSound {
  private ctx: AudioContext | null = null;
  private oscillator: OscillatorNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private started = false;

  /** Lazily create and resume the audio context. */
  resume(): void {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  /** Get the underlying audio context (used for recording). */
  getAudioContext(): AudioContext | null {
    return this.ctx;
  }

  /** Start a continuous synthesized engine tone. */
  start(rpm: number): void {
    this.resume();
    if (!this.ctx || this.started) return;
    this.started = true;

    const ctx = this.ctx;

    // Carrier oscillator: frequency derived from the firing frequency.
    // For a four-stroke V8 each cylinder fires once per 720 degrees, so the
    // firing frequency is RPM / 15 Hz (8 cylinders x 1 fire per 2 revs).
    const firingFreq = rpm / 15;
    this.oscillator = ctx.createOscillator();
    this.oscillator.type = 'sawtooth';
    this.oscillator.frequency.value = Math.max(20, firingFreq);

    // Noise component for engine texture.
    const noiseBuffer = this.createNoiseBuffer(ctx, 1);
    this.noiseSource = ctx.createBufferSource();
    this.noiseSource.buffer = noiseBuffer;
    this.noiseSource.loop = true;

    // Band-pass filter to shape the sound.
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'bandpass';
    this.filter.frequency.value = 800;
    this.filter.Q.value = 1.2;

    // Gain node driven by firing pulses.
    this.gain = ctx.createGain();
    this.gain.gain.value = 0.15;

    this.oscillator.connect(this.filter);
    this.noiseSource.connect(this.filter);
    this.filter.connect(this.gain);
    this.gain.connect(ctx.destination);

    this.oscillator.start();
    this.noiseSource.start();
  }

  /** Stop the synthesized tone. */
  stop(): void {
    if (!this.started) return;
    this.started = false;
    this.oscillator?.stop();
    this.noiseSource?.stop();
    this.oscillator = null;
    this.noiseSource = null;
    this.filter = null;
    this.gain = null;
  }

  /** Update the sound each frame: set frequency and trigger firing pulses. */
  update(crankAngleRad: number, rpm: number, firingCylinder: number): void {
    if (!this.ctx || !this.started) return;

    // Update the carrier frequency based on RPM.
    const firingFreq = Math.max(20, rpm / 15);
    this.oscillator!.frequency.setTargetAtTime(firingFreq, this.ctx.currentTime, 0.05);

    // Trigger a short firing pulse when the crank crosses a firing TDC.
    // Each cylinder fires once per 720 degrees; we detect the crossing by
    // comparing the current angle to the firing phase of the active cylinder.
    const phase = this.firingPhase(firingCylinder);
    const delta = Math.abs(crankAngleRad - phase);
    if (delta < 0.05 || delta > 6.2) {
      this.pulse();
    }
  }

  /** Compute the crank phase at which a given cylinder fires. */
  private firingPhase(id: number): number {
    const phases: Record<number, number> = {
      1: 0, 8: Math.PI / 2, 4: Math.PI, 3: (3 * Math.PI) / 2,
      6: 2 * Math.PI, 5: (5 * Math.PI) / 2, 7: 3 * Math.PI, 2: (7 * Math.PI) / 2,
    };
    return phases[id] ?? 0;
  }

  /** Briefly boost the gain to simulate a firing pulse. */
  private pulse(): void {
    if (!this.ctx || !this.gain) return;
    const g = this.gain.gain;
    g.setValueAtTime(0.35, this.ctx.currentTime);
    g.exponentialRampToValueAtTime(0.12, this.ctx.currentTime + 0.08);
  }

  /** Create a white-noise buffer. */
  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }
}