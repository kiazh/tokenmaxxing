/**
 * Recorder.ts
 * 엔진 operating state 녹음 (spec §12-5).
 *
 * ⚠️ 실제 엔진 녹음 없음 → **합성(synthesized)**sound.
 * MediaRecorder 지원 브라우저: canvas.captureStream() → webm video 녹음.
 * 미지원 브라우저: 상태 데이터 (크랭크 각도/RPM/스트로프 timeline) blob 저장.
 *
 * "Implement recording so it works properly in browsers that support it."
 */

import * as THREE from 'three';
import { EngineSimulation } from '../core/EngineSimulation';
import { CYLINDERS } from '../core/EngineKinematics';
import { getStrokeState } from '../core/FourStrokeCycle';

export interface RecorderOptions {
  engineSim: EngineSimulation;
  renderer: THREE.WebGLRenderer;
}

export class Recorder {
  private engineSim: EngineSimulation;
  private renderer: THREE.WebGLRenderer;
  private mediaRecorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private recording = false;
  private stream: MediaStream | null = null;

  // 상태 데이터 녹음 (MediaRecorder 미지원 fallback)
  private stateTimeline: Array<{ t: number; crankAngle: number; rpm: number; strokes: number[] }> = [];

  constructor(options: RecorderOptions) {
    this.engineSim = options.engineSim;
    this.renderer = options.renderer;
  }

  isRecording(): boolean {
    return this.recording;
  }

  /** 녹음 시작/정지 토글 */
  toggle(): void {
    if (this.recording) {
      this.stop();
    } else {
      this.start();
    }
  }

  private start(): void {
    this.recording = true;
    this.chunks = [];

    // MediaRecorder 지원 여부 확인
    const canvas = this.renderer.domElement;
    let stream: MediaStream | null = null;

    try {
      stream = (canvas as any).captureStream ? (canvas as any).captureStream(30) : null;
    } catch {
      stream = null;
    }

    if (stream && typeof MediaRecorder !== 'undefined') {
      this.stream = stream;
      // webm/vp9 또는 fallback
      let mimeType = 'video/webm;codecs=vp9';
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'video/webm;codecs=vp8';
      }
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'video/webm';
      }

      try {
        this.mediaRecorder = new MediaRecorder(stream, { mimeType });
        this.mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) this.chunks.push(e.data);
        };
        this.mediaRecorder.onstop = () => {
          this.saveRecording();
        };
        this.mediaRecorder.start(1000); // 1초 단위 chunk
      } catch {
        // MediaRecorder 실패 → state data fallback
        this.mediaRecorder = null;
        this.startStateRecording();
      }
    } else {
      // MediaRecorder 미지원 → state data 녹음
      this.startStateRecording();
    }
  }

  private startStateRecording(): void {
    this.stateTimeline = [];
    const startTime = performance.now();
    const recordState = () => {
      if (!this.recording) return;
      const sim = this.engineSim;
      const strokes: number[] = [];
      for (const cyl of CYLINDERS) {
        const stroke = getStrokeState(cyl.id, sim.crankAngle);
        strokes.push(strokeIndex(stroke));
      }
      this.stateTimeline.push({
        t: performance.now() - startTime,
        crankAngle: sim.crankAngle,
        rpm: sim.currentRpm,
        strokes,
      });
      // 다음 프레임 예약 (requestAnimationFrame 사용)
      requestAnimationFrame(recordState);
    };
    requestAnimationFrame(recordState);
  }

  private stop(): void {
    this.recording = false;
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
  }

  private saveRecording(): void {
    if (this.chunks.length === 0) return;
    const blob = new Blob(this.chunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `engine-state-${Date.now()}.webm`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /** state data 녹음 저장 (MediaRecorder 미지원 시) */
  saveStateData(): void {
    if (this.stateTimeline.length === 0) return;
    const json = JSON.stringify(this.stateTimeline, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `engine-state-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  dispose(): void {
    this.stop();
  }
}

function strokeIndex(stroke: string): number {
  switch (stroke) {
    case 'intake': return 0;
    case 'compression': return 1;
    case 'power': return 2;
    case 'exhaust': return 3;
    default: return 0;
  }
}