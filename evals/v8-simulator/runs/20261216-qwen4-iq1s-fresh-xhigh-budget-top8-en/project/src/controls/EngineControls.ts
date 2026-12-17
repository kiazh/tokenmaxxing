import * as THREE from 'three';
import { EngineSimulation } from '../core/EngineSimulation.js';
import { CameraPreset } from '../scene/CameraController.js';

/**
 * 엔진 컨트롤 패널 (우측 UI).
 * - 엔진 시작/정지, RPM 슬라이더(0–8000), 배속(0.1x/0.25x/0.5x/1x)
 * - 크랭크각 직접 제어(0–720°), 프레임별/1도 스텝
 * - 모델 표시 옵션 (블록/헤드/피스톤/연결봉/크랭크축/캠축/밸브/연소효과)
 * - 고급 기능: 폭발도, 실린더 포커스, X-ray, 섹션 뷰
 */
export class EngineControls {
  private readonly sim: EngineSimulation;
  private readonly panel: HTMLElement;

  constructor(sim: EngineSimulation, container: HTMLElement) {
    this.sim = sim;
    this.panel = document.createElement('div');
    this.panel.className = 'control-panel';
    this.buildUI();
    container.appendChild(this.panel);
  }

  private buildUI(): void {
    const p = this.panel;

    // ── 엔진 기본 제어 ──
    p.appendChild(this.sectionTitle('엔진 제어'));

    const startStopRow = this.row();
    this.startStopBtn = this.button('엔진 시작', () => this.toggleEngine());
    startStopRow.appendChild(this.startStopBtn);
    p.appendChild(startStopRow);

    // RPM 슬라이더
    const rpmRow = this.row();
    rpmRow.appendChild(this.label('RPM'));
    this.rpmSlider = this.slider(0, 8000, 800, (v) => {
      this.sim.state.setRpm(v);
      this.rpmValue.textContent = String(Math.round(v));
    });
    this.rpmValue = this.valueLabel('800');
    rpmRow.appendChild(this.rpmSlider);
    rpmRow.appendChild(this.rpmValue);
    p.appendChild(rpmRow);

    // 배속 버튼
    const slowRow = this.row();
    slowRow.appendChild(this.label('배속'));
    for (const s of [0.1, 0.25, 0.5, 1]) {
      const btn = this.button(`${s}x`, () => {
        this.sim.state.setSlowMotion(s);
        this.updateSlowButtons(s);
      }, 'slow-btn');
      btn.dataset.speed = String(s);
      slowRow.appendChild(btn);
    }
    p.appendChild(slowRow);

    // 크랭크각 슬라이더 + 스텝
    const crankRow = this.row();
    crankRow.appendChild(this.label('크랭크각'));
    this.crankSlider = this.slider(0, 720, 0, (v) => {
      this.sim.state.setCrankAngle(v);
      this.crankValue.textContent = `${Math.round(v)}°`;
    }, 'crank-slider');
    this.crankValue = this.valueLabel('0°');
    crankRow.appendChild(this.crankSlider);
    crankRow.appendChild(this.crankValue);
    p.appendChild(crankRow);

    const stepRow = this.row();
    stepRow.appendChild(this.button('◀ 1°', () => this.stepCrank(-1)));
    stepRow.appendChild(this.button('▶ 1°', () => this.stepCrank(1)));
    stepRow.appendChild(this.button('⏸ 정지', () => this.sim.state.setRunning(false)));
    p.appendChild(stepRow);

    // 회전 방향 + 발화 실린더 표시
    const infoRow = this.row();
    infoRow.appendChild(this.label('회전 방향'));
    this.dirIndicator = this.valueLabel('시계 방향 (CW)');
    infoRow.appendChild(this.dirIndicator);
    p.appendChild(infoRow);

    const firingRow = this.row();
    firingRow.appendChild(this.label('발화 실린더'));
    this.firingIndicator = this.valueLabel('-');
    firingRow.appendChild(this.firingIndicator);
    p.appendChild(firingRow);

    // ── 모델 표시 옵션 ──
    p.appendChild(this.sectionTitle('모델 표시'));

    const blockToggle = this.checkbox('엔진 블록', (on) => this.sim.setPartVisible(this.blockGroup(), on));
    p.appendChild(blockToggle);

    const blockOpacityRow = this.row();
    blockOpacityRow.appendChild(this.label('블록 불투명도'));
    this.blockOpacitySlider = this.slider(0, 1, 1, (v) => {
      this.sim.engineBlockSetOpacity(v);
    }, 'block-opacity');
    blockOpacityRow.appendChild(this.blockOpacitySlider);
    p.appendChild(blockOpacityRow);

    const headToggle = this.checkbox('실린더 헤드', (on) => this.setHeadVisible(on));
    p.appendChild(headToggle);

    const pistonToggle = this.checkbox('피스톤', (on) => this.setPistonsVisible(on));
    p.appendChild(pistonToggle);

    const rodToggle = this.checkbox('연결봉', (on) => this.setRodsVisible(on));
    p.appendChild(rodToggle);

    const crankToggle = this.checkbox('크랭크축', (on) => this.sim.setPartVisible(this.crankGroup(), on));
    p.appendChild(crankToggle);

    const camToggle = this.checkbox('캠축', (on) => this.setCamshaftsVisible(on));
    p.appendChild(camToggle);

    const valveToggle = this.checkbox('밸브', (on) => this.setValvesVisible(on));
    p.appendChild(valveToggle);

    const combustionToggle = this.checkbox('연소 효과', (on) => this.sim.setCombustionVisible(on));
    p.appendChild(combustionToggle);

    // ── 고급 기능 ──
    p.appendChild(this.sectionTitle('고급 기능'));

    const explodeRow = this.row();
    this.explodeBtn = this.button('폭발도', () => this.toggleExplode());
    explodeRow.appendChild(this.explodeBtn);
    p.appendChild(explodeRow);

    // 실린더 포커스
    const focusRow = this.row();
    focusRow.appendChild(this.label('실린더 포커스'));
    this.focusSelect = document.createElement('select');
    this.focusSelect.className = 'focus-select';
    for (let i = 0; i <= 8; i++) {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = i === 0 ? '없음' : `#${i}`;
      this.focusSelect.appendChild(opt);
    }
    this.focusSelect.addEventListener('change', () => {
      const v = parseInt(this.focusSelect.value, 10);
      this.sim.setCylinderFocus(v === 0 ? null : v);
    });
    focusRow.appendChild(this.focusSelect);
    p.appendChild(focusRow);

    const xrayRow = this.row();
    this.xrayBtn = this.button('X-ray 모드', () => this.toggleXray());
    xrayRow.appendChild(this.xrayBtn);
    p.appendChild(xrayRow);

    const sectionRow = this.row();
    this.sectionBtn = this.button('섹션 뷰', () => this.toggleSection());
    sectionRow.appendChild(this.sectionBtn);
    p.appendChild(sectionRow);

    // ── 발표/기록 기능 (확장 기능) ──
    p.appendChild(this.sectionTitle('발표 및 기록'));

    const autoRotateRow = this.row();
    this.autoRotateBtn = this.button('360° 자동 회전', () => this.toggleAutoRotate());
    autoRotateRow.appendChild(this.autoRotateBtn);
    p.appendChild(autoRotateRow);

    const soundRow = this.row();
    this.soundBtn = this.button('엔진 사운드 켜기', () => this.toggleSound());
    soundRow.appendChild(this.soundBtn);
    p.appendChild(soundRow);

    const mediaRow = this.row();
    this.screenshotBtn = this.button('📷 PNG 스크린샷', () => this.takeScreenshot());
    mediaRow.appendChild(this.screenshotBtn);
    this.recordBtn = this.button('⏺ 녹화 시작', () => this.toggleRecording());
    mediaRow.appendChild(this.recordBtn);
    p.appendChild(mediaRow);

    // ── 카메라 프리셋 ──
    p.appendChild(this.sectionTitle('카메라'));
    const camRow = this.row();
    for (const [label, preset] of [
      ['전체', CameraPreset.FullView],
      ['정면', CameraPreset.Front],
      ['측면', CameraPreset.Side],
      ['상단', CameraPreset.Top],
      ['크랭크축', CameraPreset.CrankshaftCloseup],
    ] as const) {
      camRow.appendChild(this.button(label, () => this.sim.setCameraPreset(preset)));
    }
    p.appendChild(camRow);

    // 초기 상태 반영
    this.updateSlowButtons(1);
  }

  // ── 헬퍼: DOM 생성 ──
  private sectionTitle(text: string): HTMLElement {
    const el = document.createElement('div');
    el.className = 'section-title';
    el.textContent = text;
    return el;
  }

  private row(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'control-row';
    return el;
  }

  private label(text: string): HTMLElement {
    const el = document.createElement('span');
    el.className = 'control-label';
    el.textContent = text;
    return el;
  }

  private valueLabel(text: string): HTMLElement {
    const el = document.createElement('span');
    el.className = 'control-value';
    el.textContent = text;
    return el;
  }

  private button(text: string, onClick: () => void, cls = ''): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.className = `ctrl-btn ${cls}`.trim();
    btn.textContent = text;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private slider(min: number, max: number, value: number, onInput: (v: number) => void, cls = ''): HTMLInputElement {
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.value = String(value);
    input.className = `ctrl-slider ${cls}`.trim();
    input.addEventListener('input', () => onInput(parseFloat(input.value)));
    return input;
  }

  private checkbox(text: string, onChange: (on: boolean) => void): HTMLElement {
    const wrap = document.createElement('label');
    wrap.className = 'ctrl-checkbox';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = true;
    cb.addEventListener('change', () => onChange(cb.checked));
    const span = document.createElement('span');
    span.textContent = text;
    wrap.appendChild(cb);
    wrap.appendChild(span);
    return wrap;
  }

  // ── 액션 핸들러 ──
  private startStopBtn!: HTMLButtonElement;
  private rpmSlider!: HTMLInputElement;
  private rpmValue!: HTMLElement;
  private crankSlider!: HTMLInputElement;
  private crankValue!: HTMLElement;
  private dirIndicator!: HTMLElement;
  private firingIndicator!: HTMLElement;
  private blockOpacitySlider!: HTMLInputElement;
  private explodeBtn!: HTMLButtonElement;
  private focusSelect!: HTMLSelectElement;
  private xrayBtn!: HTMLButtonElement;
  private sectionBtn!: HTMLButtonElement;
  private autoRotateBtn!: HTMLButtonElement;
  private soundBtn!: HTMLButtonElement;
  private screenshotBtn!: HTMLButtonElement;
  private recordBtn!: HTMLButtonElement;

  private toggleEngine(): void {
    const running = !this.sim.state.running;
    this.sim.state.setRunning(running);
    this.startStopBtn.textContent = running ? '엔진 정지' : '엔진 시작';
    this.startStopBtn.classList.toggle('running', running);
  }

  private stepCrank(dir: number): void {
    this.sim.state.setRunning(false);
    this.startStopBtn.textContent = '엔진 시작';
    this.startStopBtn.classList.remove('running');
    this.sim.state.advanceCrankAngle(dir);
  }

  private toggleExplode(): void {
    const on = !this.sim.isExploded();
    this.sim.setExploded(on);
    this.explodeBtn.textContent = on ? '조립复原' : '폭발도';
    this.explodeBtn.classList.toggle('active', on);
  }

  private xrayOn = false;
  private sectionOn = false;
  private autoRotateOn = false;
  private soundOn = false;
  private recording = false;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];

  private toggleXray(): void {
    this.xrayOn = !this.xrayOn;
    this.sim.setXray(this.xrayOn);
    this.xrayBtn.textContent = this.xrayOn ? 'X-ray 해제' : 'X-ray 모드';
    this.xrayBtn.classList.toggle('active', this.xrayOn);
  }

  private toggleSection(): void {
    this.sectionOn = !this.sectionOn;
    this.sim.setSectionView(this.sectionOn);
    this.sectionBtn.textContent = this.sectionOn ? '섹션 해제' : '섹션 뷰';
    this.sectionBtn.classList.toggle('active', this.sectionOn);
  }

  private updateSlowButtons(active: number): void {
    this.panel.querySelectorAll('.slow-btn').forEach((el) => {
      const btn = el as HTMLElement;
      btn.classList.toggle('active', parseFloat(btn.dataset.speed!) === active);
    });
  }

  private toggleAutoRotate(): void {
    this.autoRotateOn = !this.autoRotateOn;
    this.sim.cameraControllerRef().setAutoRotate(this.autoRotateOn);
    this.autoRotateBtn.textContent = this.autoRotateOn ? '자동 회전 중지' : '360° 자동 회전';
    this.autoRotateBtn.classList.toggle('active', this.autoRotateOn);
  }

  private toggleSound(): void {
    this.soundOn = !this.soundOn;
    this.sim.engineSoundRef().setEnabled(this.soundOn);
    this.soundBtn.textContent = this.soundOn ? '엔진 사운드 끄기' : '엔진 사운드 켜기';
    this.soundBtn.classList.toggle('active', this.soundOn);
  }

  /** 고해상도 PNG 스크린샷 저장 (다운로드) */
  private takeScreenshot(): void {
    const canvas = this.sim.canvasRef();
    if (!canvas) return;
    // 고해상도 캡처: preserveDrawingBuffer=true 이므로 toDataURL 가능
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `v8-engine-${Date.now()}.png`;
    a.click();
  }

  /** 엔진 작동 상태 녹화 (MediaRecorder, 브라우저 지원 시) */
  private toggleRecording(): void {
    const canvas = this.sim.canvasRef();
    if (!canvas) return;

    if (this.recording) {
      // 녹화 중지
      this.mediaRecorder?.stop();
      this.recording = false;
      this.recordBtn.textContent = '⏺ 녹화 시작';
      this.recordBtn.classList.remove('active');
    } else {
      // 녹화 시작
      try {
        const stream = canvas.captureStream(30); // 30fps 캡처
        let mimeType = 'video/webm;codecs=vp9';
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
            ? 'video/webm;codecs=vp8' : 'video/webm';
        }
        this.recordedChunks = [];
        this.mediaRecorder = new MediaRecorder(stream, { mimeType });
        this.mediaRecorder.ondataavailable = (e) => {
          if (e.data.size > 0) this.recordedChunks.push(e.data);
        };
        this.mediaRecorder.onstop = () => {
          // 녹화 완료 → .webm 다운로드
          const blob = new Blob(this.recordedChunks, { type: mimeType });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `v8-engine-${Date.now()}.webm`;
          a.click();
          URL.revokeObjectURL(a.href);
        };
        this.mediaRecorder.start(250); // 250ms 청크
        this.recording = true;
        this.recordBtn.textContent = '⏹ 녹화 중지';
        this.recordBtn.classList.add('active');
      } catch (e) {
        console.warn('녹화 시작 실패 (MediaRecorder 미지원):', e);
        this.recordBtn.textContent = '⏺ 녹화 불가';
      }
    }
  }

  private setHeadVisible(on: boolean): void {
    // 실린더 헤드 + 밸브 커버는 별도 서브그룹으로 개별 제어 가능
    this.sim.setPartVisible(this.sim.headGroupRef(), on);
  }

  private setPistonsVisible(on: boolean): void {
    for (const p of this.sim.pistons) this.sim.setPartVisible(p.group, on);
  }

  private setRodsVisible(on: boolean): void {
    for (const r of this.sim.rods) this.sim.setPartVisible(r.group, on);
  }

  private setCamshaftsVisible(on: boolean): void {
    for (const c of this.sim.camshafts) this.sim.setPartVisible(c.group, on);
  }

  private setValvesVisible(on: boolean): void {
    for (const v of this.sim.valveAssemblies) this.sim.setPartVisible(v.group, on);
  }

  /** 블록 그룹 접근 (EngineControls에서 참조) */
  private blockGroup(): THREE.Group {
    return this.sim.blockGroupRef();
  }

  private crankGroup(): THREE.Group {
    return this.sim.crankGroupRef();
  }

  /** 패널 외부에서 HUD 갱신 시 호출 (매 프레임) */
  refreshIndicators(): void {
    const firing = this.sim.state.getFiringCylinder();
    this.firingIndicator.textContent = firing >= 0 ? `#${firing}` : '-';
    this.dirIndicator.textContent = this.sim.state.running ? '시계 방향 (CW)' : '정지';
    this.crankValue.textContent = `${Math.round(this.sim.state.crankAngle)}°`;
    if (document.activeElement !== this.crankSlider) {
      this.crankSlider.value = String(this.sim.state.crankAngle);
    }
  }

  dispose(): void {
    this.panel.remove();
  }
}