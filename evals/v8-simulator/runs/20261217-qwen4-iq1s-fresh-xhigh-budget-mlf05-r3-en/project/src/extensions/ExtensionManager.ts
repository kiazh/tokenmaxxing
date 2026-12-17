import * as THREE from 'three';
import { EngineStateSnapshot } from '../core/EngineSimulation';
import { CameraController } from '../scene/CameraController';

/**
 * 확장 기능 매니저 (SPEC §12):
 *  1. 엔진 사운드 (합성 — 크랭크 회전과 동기화)
 *  5. 엔진 작동 상태 녹음 (MediaRecorder, 캔버스 스트림)
 *  6. 고해상도 PNG 스크린샷
 *  7. 360° 자동 회전 프레제네이션 모드
 *
 * 각 기능은 토글/버튼으로 제어. 브라우저 미지원 시 녹음은 graceful fallback.
 */
export class ExtensionManager {
  private readonly cameraController: CameraController;
  private readonly renderer: THREE.WebGLRenderer;

  // 사운드 (합성)
  private audioCtx: AudioContext | null = null;
  private soundEnabled = false;
  private soundNodes: {
    osc: OscillatorNode;
    noise: AudioBufferSourceNode;
    gain: GainNode;
    filter: BiquadFilterNode;
  } | null = null;

  // 녹음
  private recorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private recordingActive = false;

  constructor(cameraController: CameraController, renderer: THREE.WebGLRenderer) {
    this.cameraController = cameraController;
    this.renderer = renderer;
  }

  // ---------- 7. 자동 회전 (360° 프레제네이션) ----------
  toggleAutoRotate(): boolean {
    const controls = this.cameraController.controls;
    controls.autoRotate = !controls.autoRotate;
    controls.autoRotateSpeed = 1.2; // ~24초/회전
    return controls.autoRotate;
  }

  isAutoRotating(): boolean {
    return this.cameraController.controls.autoRotate;
  }

  // ---------- 6. 고해상도 PNG 스크린샷 ----------
  captureScreenshot(): string | null {
    // preserveDrawingBuffer:true -> 캔버스에서 직접 읽기 가능
    const canvas = this.renderer.domElement;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      return dataUrl;
    } catch {
      return null;
    }
  }

  downloadScreenshot(): void {
    const dataUrl = this.captureScreenshot();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `v8-engine-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // ---------- 1. 엔진 사운드 (합성) ----------
  enableSound(): void {
    if (this.soundEnabled) return;
    this.soundEnabled = true;
    this.ensureAudioContext();
    this.buildSoundNodes();
  }

  disableSound(): void {
    if (!this.soundEnabled) return;
    this.soundEnabled = false;
    this.stopSoundNodes();
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  isSoundEnabled(): boolean {
    return this.soundEnabled;
  }

  /** 매 프레임: 사운드 파라미터 갱신 (RPM/발화 주파수 동기화) */
  updateSound(snapshot: EngineStateSnapshot): void {
    if (!this.soundEnabled || !this.soundNodes || !this.audioCtx) return;

    const rpm = snapshot.effectiveRpm;
    // V8 4스토크: 실린더당 720°(2회전)마다 1회 발화.
    // 전체 발화 주기: 8실린더 * 90° = 720° -> 크랭크 2회전당 8발화.
    // 발화 주파수(Hz) = (RPM/60) * (360/90) = (RPM/60) * 4
    const firingRateHz = (rpm / 60) * 4;

    const nodes = this.soundNodes;
    // 오실레이터 주파수: 발화 주파수 (저음 rumble + 고음 배기 합성)
    nodes.osc.frequency.setTargetAtTime(Math.max(20, firingRateHz), this.audioCtx.currentTime, 0.05);

    // 게인: RPM 기반 (저회전 -> 낮음, 고회전 -> 높음)
    const targetGain = Math.min(0.5, 0.05 + (rpm / 8000) * 0.4);
    nodes.gain.gain.setTargetAtTime(targetGain, this.audioCtx.currentTime, 0.05);

    // 필터: RPM 기반 cutoff (배기 사운드 합성)
    const cutoff = Math.min(8000, 200 + (rpm / 8000) * 6000);
    nodes.filter.frequency.setTargetAtTime(cutoff, this.audioCtx.currentTime, 0.05);
  }

  private ensureAudioContext(): void {
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      this.audioCtx = new Ctx();
    }
    // suspended 상태면 resume (사용자 interaction 후)
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
  }

  private buildSoundNodes(): void {
    if (!this.audioCtx) return;
    const ctx = this.audioCtx;

    // 저음 rumble: sawtooth (발화 주파수 동기화)
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 60;

    // 노이즈 texture (배기/공기 유입)
    const noiseBuffer = this.createNoiseBuffer(ctx);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    // 필터: lowpass (합성 사운드 shaping)
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 800;

    // 게인
    const gain = ctx.createGain();
    gain.gain.value = 0.1;

    osc.connect(filter);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    noise.start();

    this.soundNodes = { osc, noise, gain, filter };
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2; // 2초
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // white noise (필터링 전)
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private stopSoundNodes(): void {
    if (!this.soundNodes) return;
    const { osc, noise } = this.soundNodes;
    try {
      osc.stop();
      noise.stop();
    } catch {
      // 이미 stopped
    }
    this.soundNodes = null;
  }

  // ---------- 5. 녹음 (MediaRecorder, 캔버스 스트림) ----------
  startRecording(): boolean {
    if (this.recordingActive) return true;
    const canvas = this.renderer.domElement;
    let stream: MediaStream;
    try {
      stream = canvas.captureStream(30); // 30fps
    } catch {
      return false; // 미지원 브라우저
    }

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9' });
    } catch {
      try {
        recorder = new MediaRecorder(stream);
      } catch {
        return false; // 미지원
      }
    }

    this.recordedChunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.recordedChunks.push(e.data);
    };

    recorder.start(1000); // 1초 단위 data available
    this.recorder = recorder;
    this.recordingActive = true;
    return true;
  }

  stopRecording(): string | null {
    if (!this.recorder || !this.recordingActive) return null;
    this.recordingActive = false;
    const recorder = this.recorder;
    recorder.onstop = () => {
      // 녹음 완료 -> Blob 생성
      const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `v8-engine-recording-${Date.now()}.webm`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    };
    recorder.stop();
    this.recorder = null;
    return 'started-stop';
  }

  isRecording(): boolean {
    return this.recordingActive;
  }

  dispose(): void {
    this.stopSoundNodes();
    if (this.audioCtx) this.audioCtx.close().catch(() => {});
    this.audioCtx = null;
    if (this.recorder && this.recordingActive) {
      try { this.recorder.stop(); } catch {}
    }
  }
}