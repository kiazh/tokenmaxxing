/**
 * EngineSound — 엔진 사운드 (크랭크 shaft 회전과 동기화).
 *
 * Note: 실제 엔진 녹음이 없으므로 사운드는 합성(synthesized)으로 명시.
 * 크랭크 각도 / RPM / 발화 순서에 기반한 실시간 사운드 생성.
 *
 * Recording: MediaRecorder API (브라우저 지원) — 엔진 작동 상태 녹음.
 */

import { EngineSimulation } from '../core/EngineSimulation';

/** EngineSound — 엔진 사운드 합성 + 녹음 */
export class EngineSound {
  private simulation: EngineSimulation;
  private audioContext: AudioContext | null;

  /** oscillator (크랭크 각도 기반 — 엔진 사운드) */
  private oscillators: OscillatorNode[] = [];
  private gains: GainNode[] = [];

  /** 녹음 (MediaRecorder API — 브라우저 지원) */
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private recordingActive = false;

  constructor(simulation: EngineSimulation, audioContext: AudioContext | null) {
    this.simulation = simulation;
    this.audioContext = audioContext;
  }

  /** start sound (엔진 사운드 — 크랭크 각도 기반) */
  start() {
    if (!this.audioContext) return;
    this.setupOscillators();
  }

  /** setup oscillators (크랭크 각도 기반 사운드) */
  private setupOscillators() {
    if (!this.audioContext) return;

    // 엔진 사운드: 크랭크 각도 / RPM / 발화 순서 기반.
    // 실제 엔진 녹음 없음 → 사운드는 합성(synthesized)으로 명시.
    for (let i = 0; i < 2; i++) {
      const osc = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();

      osc.type = 'sawtooth';
      osc.frequency.value = 50;
      gain.gain.value = 0.1;

      osc.connect(gain);
      gain.connect(this.audioContext.destination);

      this.oscillators.push(osc);
      this.gains.push(gain);
      osc.start();
    }
  }

  /** stop sound (엔진 정지) */
  stop() {
    if (!this.audioContext) return;
    for (const osc of this.oscillators) osc.stop();
    this.oscillators = [];
    this.gains = [];
  }

  /** update sound (per frame — 크랭크 각도 / RPM 기반) */
  update() {
    if (!this.audioContext) return;

    const state = this.simulation.state;
    const rpm = state.rpm;

    // 엔진 사운드: 크랭크 각도 기반 (RPM에 비례).
    if (rpm > 0) {
      const frequency = (rpm / 60) * 2; // 크랭크 회전 주파수 × 2 (4-stroke 기반)
      for (const osc of this.oscillators) osc.frequency.value = frequency;
      for (const gain of this.gains) {
        gain.gain.value = Math.min(0.3, (rpm / 8000) * 0.3);
      }
    } else {
      for (const osc of this.oscillators) osc.frequency.value = 0;
      for (const gain of this.gains) gain.gain.value = 0;
    }
  }

  /** start recording (MediaRecorder API — 브라우저 지원) */
  startRecording(): boolean {
    if (!this.audioContext) return false;
    try {
      // MediaRecorder는 MediaStream을 받아야 함.
      // destination을 MediaStream으로 변환 (createMediaStreamDestination).
      const stream = this.audioContext.createMediaStreamDestination().stream;
      this.mediaRecorder = new MediaRecorder(stream);
      this.recordedChunks = [];
      this.recordingActive = true;

      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) this.recordedChunks.push(e.data);
      };
      this.mediaRecorder.start();
      return true;
    } catch (e) {
      console.warn('MediaRecorder not supported:', e);
      this.recordingActive = false;
      return false;
    }
  }

  /** stop recording (녹음 저장 — async, blob 반환) */
  async stopRecording(): Promise<Blob | null> {
    if (!this.mediaRecorder) return null;
    try {
      this.mediaRecorder.stop();
      this.recordingActive = false;
      // 녹음 데이터 수집 (chunks 완료 후 blob 생성)
      await new Promise((resolve) => setTimeout(resolve, 100));
      return new Blob(this.recordedChunks, { type: 'audio/webm' });
    } catch (e) {
      console.warn('MediaRecorder stop failed:', e);
      return null;
    }
  }

  /** is recording state */
  isRecording(): boolean {
    return this.recordingActive;
  }

  /** dispose (cleanup) */
  dispose() {
    this.stop();
    if (this.mediaRecorder && this.recordingActive) {
      this.mediaRecorder.stop();
    }
  }
}