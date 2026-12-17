import { EngineState } from '../core/EngineState.js';
import { DEG } from '../core/EngineKinematics.js';

/**
 * 엔진 사운드 (합성 — 실제 엔진 녹음이 아님).
 *
 * Web Audio API로 합성:
 *  - 저주파 러블(런블): 크랭크각에 동기화된 기본 엔진 음 (RPM 비례 주파수)
 *  - 발화 펄스: 각 실린더의 압축 TDC 통과 시 짧은 연소 "펑" 소리
 *    (발화 순서 1-8-4-3-6-5-7-2, 크랭크 90° 간격)
 *  - 볼륨: RPM 및 배속 비례
 *
 * 주의: 사용자 인터랙션(버튼 클릭) 후에야 AudioContext가 시작된다
 * (브라우저 자동재생 정책).
 */
export class EngineSound {
  private readonly state: EngineState;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // 러블 오실레이터
  private rumbleOsc: OscillatorNode | null = null;
  private rumbleGain: GainNode | null = null;

  // 발화 펄스 스케줄링
  private lastCrankAngle = 0;
  private firingOrder = [1, 8, 4, 3, 6, 5, 7, 2];
  private tdcByCylinder: Map<number, number> = new Map();

  private enabled = false;
  private started = false;

  constructor(state: EngineState) {
    this.state = state;
    // 발화 순서 → TDC 각도 매핑 (실린더 1 = 0° 기준)
    this.firingOrder.forEach((cyl, i) => this.tdcByCylinder.set(cyl, i * 90));
  }

  /** AudioContext 시작 (사용자 인터랙션 후 호출 필요) */
  start(): void {
    if (this.started) return;
    try {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.5;
      this.masterGain.connect(this.ctx.destination);

      // 러블: 크랭크 주파수에 비례하는 저주파 사인+소거
      this.rumbleOsc = this.ctx.createOscillator();
      this.rumbleOsc.type = 'sawtooth';
      this.rumbleGain = this.ctx.createGain();
      this.rumbleGain.gain.value = 0;

      // 로우패스 필터로 러블을 "엔진 음"처럼 만든다
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 400;
      filter.Q.value = 2;

      this.rumbleOsc.connect(filter);
      filter.connect(this.rumbleGain);
      this.rumbleGain.connect(this.masterGain);
      this.rumbleOsc.start();

      this.started = true;
      this.enabled = true;
    } catch (e) {
      console.warn('오디오 시작 실패:', e);
    }
  }

  /** 사운드 켜기/끄기 */
  setEnabled(on: boolean): void {
    this.enabled = on;
    if (on && !this.started) this.start();
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx?.currentTime ?? 0, 0.1);
    }
  }

  isEnabled(): boolean { return this.enabled; }

  /** 매 프레임: 크랭크각 변화에 따른 사운드 갱신 */
  update(): void {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;

    const crankAngle = this.state.crankAngle;
    const rpm = this.state.rpm * this.state.slowMotion;

    // 러블 주파수: 크랭크 회전 주파수 (Hz) = RPM/60. 8기통은 4발화/회전 → 기본 음은 RPM/30 정도.
    const rumbleFreq = Math.max(20, rpm / 30);
    if (this.rumbleOsc) this.rumbleOsc.frequency.setTargetAtTime(rumbleFreq, now, 0.05);

    // 러블 볼륨: RPM 비례 (정지 시 0)
    const rumbleVol = Math.min(1, rpm / 4000) * 0.3;
    if (this.rumbleGain) this.rumbleGain.gain.setTargetAtTime(rumbleVol, now, 0.05);

    // 발화 펄스 감지: 크랭크각이 실린더 TDC를 통과했는지
    this.detectFiringPulses(crankAngle);
    this.lastCrankAngle = crankAngle;
  }

  /** 발화 펄스 생성 (크랭크각이 TDC 통과 시) */
  private detectFiringPulses(crankAngle: number): void {
    if (!this.ctx || !this.masterGain) return;

    // 크랭크각 변화량 (720°.wrap 처리)
    let delta = crankAngle - this.lastCrankAngle;
    if (delta < -360) delta += 720; // 역방향/래핑 보정
    if (Math.abs(delta) > 360) return; // 큰 점프(스크럽 등)는 무시

    for (const cyl of this.firingOrder) {
      const tdc = this.tdcByCylinder.get(cyl)!;
      // TDC 통과 감지: lastCrankAngle < tdc <= crankAngle (전진 방향, mod 720)
      let dPrev = ((tdc - this.lastCrankAngle) % 720 + 720) % 720;
      let dNow = ((tdc - crankAngle) % 720 + 720) % 720;
      if (dPrev > dNow && dPrev < 360) {
        this.triggerFiringPulse();
      }
    }
  }

  /** 단일 발화 펄스: 짧은 노이즈 버스트 (연소음) */
  private triggerFiringPulse(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // 노이즈 버스트 생성
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.02); // 20ms
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      // 지수 감쇠 노이즈 (연소 "펑")
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
    }

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    // 밴드패스 필터로 "엔진 타격음" 느낌
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 800 + this.state.rpm * 0.1;
    filter.Q.value = 3;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.6, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    source.start(now);
    source.stop(now + 0.05);
  }

  dispose(): void {
    if (this.ctx) {
      this.rumbleOsc?.stop();
      this.ctx.close();
    }
  }
}

export { DEG };