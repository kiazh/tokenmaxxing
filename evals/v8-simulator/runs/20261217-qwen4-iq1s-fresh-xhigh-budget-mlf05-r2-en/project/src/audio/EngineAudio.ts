/**
 * EngineAudio.ts
 * 엔진 사운드 — 크랭크 shaft 회전과 동기화.
 *
 * ⚠️ 실제 엔진 녹음이 없으므로 **합성(synthesized)**sound.
 * (spec §12-1: "If there is no real engine recording, state explicitly
 *  that the sound is synthesized.")
 *
 * Web Audio API: sawtooth + lowpass filter + noise, RPM 에 기반 frequency,
 * 피어싱 order 에 기반 amplitude modulation.
 */

import * as THREE from 'three';
import { EngineSimulation } from '../core/EngineSimulation';
import { CYLINDERS, firingTDCAngle } from '../core/EngineKinematics';

export class EngineAudio {
  private engineSim: EngineSimulation;
  private audioCtx: AudioContext | null = null;
  private enabled = false;
  private masterGain: GainNode | null = null;
  private oscillators: OscillatorNode[] = [];
  private noiseSource: AudioBufferSourceNode | null = null;
  private filter: BiquadFilterNode | null = null;

  constructor(engineSim: EngineSimulation) {
    this.engineSim = engineSim;
  }

  /** 사운드 on/off (AudioContext lazy 생성) */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      this.ensureContext();
    } else {
      this.stopAll();
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): void {
    if (!this.audioCtx) {
      this.audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }

    // master gain
    this.masterGain = this.audioCtx.createGain();
    this.masterGain.gain.value = 0.0;
    this.masterGain.connect(this.audioCtx.destination);

    // lowpass filter (엔진 sound shaping)
    this.filter = this.audioCtx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 800;
    this.filter.Q.value = 1.2;
    this.filter.connect(this.masterGain);

    // sawtooth oscillators (크랭크 RPM 기반 — fundamental + harmonics)
    for (let i = 0; i < 3; i++) {
      const osc = this.audioCtx.createOscillator();
      osc.type = 'sawtooth';
      const gain = this.audioCtx.createGain();
      gain.gain.value = 0.15 / (i + 1);
      osc.connect(gain);
      gain.connect(this.filter);
      osc.start();
      this.oscillators.push(osc);
    }

    // noise source (배기/유입 sound)
    const noiseBuffer = this.audioCtx.createBuffer(1, this.audioCtx.sampleRate * 2, this.audioCtx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseSource = this.audioCtx.createBufferSource();
    this.noiseSource.buffer = noiseBuffer;
    this.noiseSource.loop = true;
    const noiseGain = this.audioCtx.createGain();
    noiseGain.gain.value = 0.05;
    this.noiseSource.connect(noiseGain);
    noiseGain.connect(this.filter);
    this.noiseSource.start();
  }

  private stopAll(): void {
    for (const osc of this.oscillators) {
      try { osc.stop(); } catch { /* already stopped */ }
    }
    this.oscillators = [];
    if (this.noiseSource) {
      try { this.noiseSource.stop(); } catch { /* already stopped */ }
      this.noiseSource = null;
    }
    if (this.masterGain) {
      this.masterGain.disconnect();
      this.masterGain = null;
    }
    if (this.filter) {
      this.filter.disconnect();
      this.filter = null;
    }
  }

  /**
   * 매 프레임: 사운드 갱신.
   * - frequency: 크랭크 RPM 에 기반 (V8 fundamental = RPM/60 * 4 시리얼...
   *   실제로는 크랭크 회전 주파수 = RPM/60 Hz, V8 sound 의 fundamental
   *   은 크랭크 각도 변화에 기반).
   * - amplitude: 피어싱 order 에 기반 (각 cylinder 의 power stroke 가
   *   boost → V8 의 distinctive "rumble").
   */
  update(): void {
    if (!this.enabled || !this.audioCtx || !this.masterGain) return;

    const sim = this.engineSim;
    const rpm = sim.currentRpm;

    // 크랭크 회전 주파수 (Hz) = RPM / 60
    const crankFreq = rpm / 60;

    // V8 sound fundamental: 크랭크 각도 변화 frequency.
    // 각 cylinder 의 power stroke 는 720° 마다 1회 → 주파수 = RPM/60 * (8/2)...
    // 실제로: V8 의 firing frequency = RPM/60 * 4 (각 90° 에 1회, 720°=8회).
    // sound fundamental 은 크랭크 회전 rate 에 기반.
    const fundamental = Math.max(20, crankFreq * 2); // 크랭크 2회전당 1 sound

    // oscillator frequency 갱신 (smooth)
    for (const osc of this.oscillators) {
      osc.frequency.setTargetAtTime(fundamental, this.audioCtx.currentTime, 0.05);
    }

    // filter frequency (RPM 에 기반 — higher RPM = brighter)
    if (this.filter) {
      const filterFreq = Math.min(3000, 400 + rpm * 0.6);
      this.filter.frequency.setTargetAtTime(filterFreq, this.audioCtx.currentTime, 0.05);
    }

    // master gain: RPM 에 기반 (running 이면 louder)
    const targetGain = sim.running && rpm > 1 ? Math.min(0.3, 0.05 + rpm / 20000) : 0.0;
    this.masterGain.gain.setTargetAtTime(targetGain, this.audioCtx.currentTime, 0.05);

    // 피어싱 order 에 기반 amplitude modulation (V8 rumble).
    // 각 cylinder 의 power TDC 에서 boost → firing order 에 따라
    // 90° 간격으로 8회 (720° 마다).
    const firingBoost = this.computeFiringBoost(sim.crankAngle);
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        targetGain * (1 + firingBoost), this.audioCtx.currentTime, 0.02,
      );
    }
  }

  /** 피어싱 order 에 기반 boost 계산 (V8 distinctive rumble). */
  private computeFiringBoost(crankAngle: number): number {
    // 각 cylinder 의 power TDC = firingTDCAngle(cylId).
    // 크랭크 각도가 각 TDC 에 근접할 때 boost.
    let boost = 0;
    for (const cyl of CYLINDERS) {
      const tdc = firingTDCAngle(cyl.id);
      let d = crankAngle - tdc;
      if (d < 0) d += 2 * Math.PI;
      // TDC 근접 (±30°) 에서 boost
      const halfWindow = Math.PI / 6; // 30°
      if (Math.abs(d) <= halfWindow) {
        boost += 0.1 * (1 - Math.abs(d) / halfWindow);
      }
    }
    // 정규화 (8 cylinder → 최대 ~0.8)
    return Math.min(1, boost / 8);
  }

  dispose(): void {
    this.stopAll();
    if (this.audioCtx) {
      this.audioCtx.close();
      this.audioCtx = null;
    }
  }
}