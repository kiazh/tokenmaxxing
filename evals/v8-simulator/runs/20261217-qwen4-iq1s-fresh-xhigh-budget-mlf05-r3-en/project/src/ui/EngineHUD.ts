import * as THREE from 'three';
import { EngineSimulation, EngineStateSnapshot } from '../core/EngineSimulation';
import { EngineControls } from '../controls/EngineControls';
import { SceneManager } from '../scene/SceneManager';
import { CameraController, CameraPreset } from '../scene/CameraController';
import { StrokePhase } from '../core/FourStrokeCycle';
import { ExtensionManager } from '../extensions/ExtensionManager';

/**
 * 엔진 HUD: 좌측 엔진 정보 패널 + 우측 컨트롤 패널 (한국어 UI).
 *
 * 정보: RPM, 크랭크 각도, 캠 shaft 각도, 발화 실린더, 발화 순서,
 *       각 실린더 스톤 상태, 피스톤 위치/속도, FPS, 8개 실린더 다이어그램.
 *
 * 컨트롤: start/stop, RPM slider, 배속, 크랭크 각도 slider, step, 방향 indicator,
 *          모델 표시 옵션 (show/hide/opacity), advanced (exploded/x-ray/section/cylinder focus).
 *
 * 매 프레임 update(snapshot, fps) -> 정보 갱신.
 */

const STROKE_COLORS: Record<StrokePhase, string> = {
  intake: '#4a90d9',
  compression: '#8fb8d6',
  power: '#ff6b35',
  exhaust: '#9aa0a6',
};

const STROKE_LABELS: Record<StrokePhase, string> = {
  intake: '인테이크',
  compression: '컴프레션',
  power: '파워',
  exhaust: '익조',
};

export class EngineHUD {
  private readonly container: HTMLDivElement;
  private readonly leftPanel: HTMLDivElement;
  private readonly rightPanel: HTMLDivElement;

  // 정보 요소 참조
  private readonly infoEls: Record<string, HTMLElement> = {};
  private readonly cylinderCells: HTMLElement[] = [];

  // 컨트롤 상태
  private explodedActive = false;
  private xrayActive = false;
  private sectionActive = false;
  private cylinderFocusActive = false;
  private focusedCylinder: number | null = null;
  private blockOpacityActive = false;

  constructor(
    private readonly simulation: EngineSimulation,
    private readonly controls: EngineControls,
    private readonly sceneManager: SceneManager,
    private readonly cameraController: CameraController,
    private readonly extensionManager: ExtensionManager,
    container: HTMLElement,
  ) {
    this.container = document.createElement('div');
    this.container.id = 'hud';
    this.container.style.cssText = `
      position: absolute; top: 0; left: 0; right: 0; bottom: 0;
      pointer-events: none; font-family: 'Segoe UI', system-ui, sans-serif;
      display: flex; justify-content: space-between; padding: 16px;
      box-sizing: border-box; color: #e8eaed; user-select: none;
    `;

    // --- 좌측 패널 (엔진 정보) ---
    this.leftPanel = document.createElement('div');
    this.leftPanel.style.cssText = `
      pointer-events: auto; background: rgba(12,15,20,0.85); border: 1px solid rgba(120,130,150,0.3);
      border-radius: 10px; padding: 16px; width: 280px; max-height: calc(100vh - 32px);
      overflow-y: auto; backdrop-filter: blur(8px);
    `;
    this.buildLeftPanel();

    // --- 우측 패널 (컨트롤) ---
    this.rightPanel = document.createElement('div');
    this.rightPanel.style.cssText = `
      pointer-events: auto; background: rgba(12,15,20,0.85); border: 1px solid rgba(120,130,150,0.3);
      border-radius: 10px; padding: 16px; width: 300px; max-height: calc(100vh - 32px);
      overflow-y: auto; backdrop-filter: blur(8px); display: flex; flex-direction: column; gap: 12px;
    `;
    this.buildRightPanel();

    this.container.appendChild(this.leftPanel);
    this.container.appendChild(this.rightPanel);
    container.appendChild(this.container);
  }

  private buildLeftPanel(): void {
    const title = document.createElement('h2');
    title.textContent = '엔진 정보';
    title.style.cssText = 'margin: 0 0 12px; font-size: 16px; color: #7fb3d5;';
    this.leftPanel.appendChild(title);

    const infoRows: Array<[string, string]> = [
      ['RPM', 'rpm'],
      ['크랭크 각도', 'crankAngle'],
      ['캠 shaft 각도', 'camAngle'],
      ['발화 실린더', 'firingCyl'],
      ['발화 순서', 'firingOrder'],
      ['FPS', 'fps'],
    ];

    infoRows.forEach(([label, key]) => {
      const row = document.createElement('div');
      row.style.cssText = 'display: flex; justify-content: space-between; margin: 6px 0; font-size: 13px;';
      const labelEl = document.createElement('span');
      labelEl.textContent = label + ':';
      labelEl.style.color = '#9aa0a6';
      const valueEl = document.createElement('span');
      valueEl.textContent = '—';
      valueEl.style.cssText = 'color: #e8eaed; font-variant-numeric: tabular-nums;';
      row.appendChild(labelEl);
      row.appendChild(valueEl);
      this.leftPanel.appendChild(row);
      this.infoEls[key] = valueEl;
    });

    // 실린더 스톤 상태 목록
    const strokeTitle = document.createElement('h3');
    strokeTitle.textContent = '실린더 스톤';
    strokeTitle.style.cssText = 'margin: 12px 0 8px; font-size: 13px; color: #7fb3d5;';
    this.leftPanel.appendChild(strokeTitle);

    for (let n = 1; n <= 8; n++) {
      const row = document.createElement('div');
      row.style.cssText = 'display: flex; align-items: center; gap: 8px; margin: 4px 0; font-size: 12px;';
      const numEl = document.createElement('span');
      numEl.textContent = `#${n}`;
      numEl.style.width = '30px';
      numEl.style.color = '#9aa0a6';
      const dot = document.createElement('span');
      dot.style.cssText = `width: 12px; height: 12px; border-radius: 50%; background: #555; flex-shrink: 0;`;
      const strokeEl = document.createElement('span');
      strokeEl.textContent = '—';
      strokeEl.style.color = '#9aa0a6';
      row.appendChild(numEl);
      row.appendChild(dot);
      row.appendChild(strokeEl);
      this.leftPanel.appendChild(row);
      this.cylinderCells.push(dot);
      // 스톤 텍스트 참조를 위해 dataset에 저장 (update에서 사용)
      (dot as HTMLElement).dataset.strokeEl = strokeEl.textContent ?? '';
    }

    // 8개 실린더 다이어그램 (V 레이아웃)
    const diagramTitle = document.createElement('h3');
    diagramTitle.textContent = '실린더 다이어그램 (V8)';
    diagramTitle.style.cssText = 'margin: 12px 0 8px; font-size: 13px; color: #7fb3d5;';
    this.leftPanel.appendChild(diagramTitle);

    const diagram = document.createElement('div');
    diagram.style.cssText = `
      position: relative; height: 120px; background: rgba(30,35,45,0.6); border-radius: 8px;
      display: flex; align-items: center; justify-content: center;
    `;
    // V8 다이어그램: 좌뱅크(1,3,5,7) / 우뱅크(2,4,6,8) — 45° 기울기
    const leftBank = document.createElement('div');
    leftBank.style.cssText = 'position: absolute; left: 20px; top: 20px; transform: rotate(-45deg);';
    const rightBank = document.createElement('div');
    rightBank.style.cssText = 'position: absolute; right: 20px; top: 20px; transform: rotate(45deg);';

    [1, 3, 5, 7].forEach((n) => {
      const cell = document.createElement('div');
      cell.style.cssText = `width: 18px; height: 18px; border-radius: 4px; margin: 2px; background: #555; display: inline-block;`;
      cell.textContent = String(n);
      cell.style.color = '#fff';
      cell.style.fontSize = '10px';
      cell.style.textAlign = 'center';
      cell.style.lineHeight = '18px';
      leftBank.appendChild(cell);
    });
    [2, 4, 6, 8].forEach((n) => {
      const cell = document.createElement('div');
      cell.style.cssText = `width: 18px; height: 18px; border-radius: 4px; margin: 2px; background: #555; display: inline-block;`;
      cell.textContent = String(n);
      cell.style.color = '#fff';
      cell.style.fontSize = '10px';
      cell.style.textAlign = 'center';
      cell.style.lineHeight = '18px';
      rightBank.appendChild(cell);
    });

    diagram.appendChild(leftBank);
    diagram.appendChild(rightBank);
    this.leftPanel.appendChild(diagram);

    // 다이어그램 셀 참조 (update에서 색 변경)
    this.diagramCells = [];
    leftBank.querySelectorAll('div').forEach((c) => this.diagramCells.push(c as HTMLElement));
    rightBank.querySelectorAll('div').forEach((c) => this.diagramCells.push(c as HTMLElement));
  }

  private diagramCells: HTMLElement[] = [];

  private buildRightPanel(): void {
    const title = document.createElement('h2');
    title.textContent = '엔진 컨트롤';
    title.style.cssText = 'margin: 0 0 12px; font-size: 16px; color: #7fb3d5;';
    this.rightPanel.appendChild(title);

    // --- 기본 컨트롤: start/stop ---
    const startStopBtn = document.createElement('button');
    startStopBtn.textContent = '엔진 시작';
    startStopBtn.style.cssText = `
      width: 100%; padding: 10px; border-radius: 8px; border: none; cursor: pointer;
      background: #2d8cf0; color: #fff; font-size: 14px; font-weight: 600;
    `;
    startStopBtn.addEventListener('click', () => {
      this.controls.toggleRunning();
      startStopBtn.textContent = this.controls.isRunning() ? '엔진 정지' : '엔진 시작';
      startStopBtn.style.background = this.controls.isRunning() ? '#e5533d' : '#2d8cf0';
    });
    this.rightPanel.appendChild(startStopBtn);
    this.startStopBtn = startStopBtn;

    // --- RPM slider ---
    const rpmLabel = document.createElement('label');
    rpmLabel.textContent = 'RPM (0–8,000)';
    rpmLabel.style.cssText = 'font-size: 12px; color: #9aa0a6; display: block; margin-bottom: 4px;';
    this.rightPanel.appendChild(rpmLabel);

    const rpmSlider = document.createElement('input');
    rpmSlider.type = 'range';
    rpmSlider.min = '0';
    rpmSlider.max = '8000';
    rpmSlider.step = '100';
    rpmSlider.value = '3000';
    rpmSlider.style.cssText = 'width: 100%; accent-color: #2d8cf0;';
    rpmSlider.addEventListener('input', () => {
      this.controls.setRpm(Number(rpmSlider.value));
    });
    this.rightPanel.appendChild(rpmSlider);
    this.rpmSlider = rpmSlider;

    const rpmValue = document.createElement('div');
    rpmValue.textContent = '3,000 RPM';
    rpmValue.style.cssText = 'font-size: 12px; color: #e8eaed; text-align: center; margin-top: 4px;';
    this.rightPanel.appendChild(rpmValue);
    this.rpmValueEl = rpmValue;

    // --- 배속 (slow motion) buttons ---
    const tsLabel = document.createElement('label');
    tsLabel.textContent = '배속 (Slow Motion)';
    tsLabel.style.cssText = 'font-size: 12px; color: #9aa0a6; display: block; margin-bottom: 4px;';
    this.rightPanel.appendChild(tsLabel);

    const tsRow = document.createElement('div');
    tsRow.style.cssText = 'display: flex; gap: 6px;';
    [0.1, 0.25, 0.5, 1].forEach((ts) => {
      const btn = document.createElement('button');
      btn.textContent = `${ts}x`;
      btn.style.cssText = `
        flex: 1; padding: 6px; border-radius: 6px; border: 1px solid rgba(120,130,150,0.3);
        background: rgba(40,45,55,0.8); color: #e8eaed; cursor: pointer; font-size: 12px;
      `;
      btn.addEventListener('click', () => {
        this.controls.setTimeScale(ts);
        tsRow.querySelectorAll('button').forEach((b) => (b.style.background = 'rgba(40,45,55,0.8)'));
        btn.style.background = '#2d8cf0';
      });
      tsRow.appendChild(btn);
    });
    this.rightPanel.appendChild(tsRow);

    // --- 크랭크 각도 slider (직접 제어 0..720°) ---
    const crankLabel = document.createElement('label');
    crankLabel.textContent = '크랭크 각도 (0–720°)';
    crankLabel.style.cssText = 'font-size: 12px; color: #9aa0a6; display: block; margin-bottom: 4px;';
    this.rightPanel.appendChild(crankLabel);

    const crankSlider = document.createElement('input');
    crankSlider.type = 'range';
    crankSlider.min = '0';
    crankSlider.max = '720';
    crankSlider.step = '1';
    crankSlider.value = '0';
    crankSlider.style.cssText = 'width: 100%; accent-color: #e5533d;';
    crankSlider.addEventListener('input', () => {
      this.controls.setCrankAngle(Number(crankSlider.value));
    });
    this.rightPanel.appendChild(crankSlider);
    this.crankSlider = crankSlider;

    // --- step buttons (1도 / 프레임) ---
    const stepRow = document.createElement('div');
    stepRow.style.cssText = 'display: flex; gap: 6px; margin-top: 6px;';
    const stepBtn = document.createElement('button');
    stepBtn.textContent = '1° Step';
    stepBtn.style.cssText = `flex: 1; padding: 6px; border-radius: 6px; border: 1px solid rgba(120,130,150,0.3); background: rgba(40,45,55,0.8); color: #e8eaed; cursor: pointer; font-size: 12px;`;
    stepBtn.addEventListener('click', () => this.controls.step());
    stepRow.appendChild(stepBtn);

    const frameBtn = document.createElement('button');
    frameBtn.textContent = '프레임 Step';
    frameBtn.style.cssText = `flex: 1; padding: 6px; border-radius: 6px; border: 1px solid rgba(120,130,150,0.3); background: rgba(40,45,55,0.8); color: #e8eaed; cursor: pointer; font-size: 12px;`;
    frameBtn.addEventListener('click', () => this.controls.stepFrame());
    stepRow.appendChild(frameBtn);
    this.rightPanel.appendChild(stepRow);

    // --- 방향 indicator ---
    const dirRow = document.createElement('div');
    dirRow.style.cssText = 'display: flex; align-items: center; gap: 8px; margin-top: 6px;';
    const dirLabel = document.createElement('span');
    dirLabel.textContent = '회전 방향:';
    dirLabel.style.cssText = 'font-size: 12px; color: #9aa0a6;';
    dirRow.appendChild(dirLabel);
    const dirIndicator = document.createElement('span');
    dirIndicator.textContent = '정방향 (CW)';
    dirIndicator.style.cssText = 'font-size: 12px; color: #e8eaed;';
    dirRow.appendChild(dirIndicator);
    this.rightPanel.appendChild(dirRow);
    this.dirIndicator = dirIndicator;

    const dirToggleBtn = document.createElement('button');
    dirToggleBtn.textContent = '방향 반전';
    dirToggleBtn.style.cssText = `width: 100%; padding: 6px; border-radius: 6px; border: 1px solid rgba(120,130,150,0.3); background: rgba(40,45,55,0.8); color: #e8eaed; cursor: pointer; font-size: 12px; margin-top: 4px;`;
    dirToggleBtn.addEventListener('click', () => {
      this.controls.setDirection(-this.controls.getDirection());
      dirIndicator.textContent = this.controls.getDirection() > 0 ? '정방향 (CW)' : '역방향 (CCW)';
    });
    this.rightPanel.appendChild(dirToggleBtn);

    // --- 모델 표시 옵션 ---
    const modelTitle = document.createElement('h3');
    modelTitle.textContent = '모델 표시 옵션';
    modelTitle.style.cssText = 'margin: 12px 0 8px; font-size: 13px; color: #7fb3d5;';
    this.rightPanel.appendChild(modelTitle);

    const modelOptions: Array<[string, () => void]> = [
      ['엔진 블록', () => this.toggleBlockVisibility()],
      ['블록 opacity', () => this.toggleBlockOpacity()],
      ['실린더 헤드', () => this.toggleHeadsVisibility()],
      ['피스톤', () => this.togglePistonsVisibility()],
      ['커맨드 로브', () => this.toggleRodsVisibility()],
      ['크랭크 shaft', () => this.toggleCrankshaftVisibility()],
      ['캠 shaft', () => this.toggleCamshaftsVisibility()],
      ['밸브', () => this.toggleValvesVisibility()],
      ['연소 효과', () => this.toggleCombustionVisibility()],
    ];

    modelOptions.forEach(([label, handler]) => {
      const row = document.createElement('div');
      row.style.cssText = 'display: flex; align-items: center; justify-content: space-between; margin: 4px 0;';
      const labelEl = document.createElement('span');
      labelEl.textContent = label;
      labelEl.style.cssText = 'font-size: 12px; color: #9aa0a6;';
      row.appendChild(labelEl);
      const toggle = document.createElement('button');
      toggle.textContent = 'ON';
      toggle.style.cssText = `padding: 4px 10px; border-radius: 4px; border: 1px solid rgba(120,130,150,0.3); background: #2d8cf0; color: #fff; cursor: pointer; font-size: 11px;`;
      toggle.addEventListener('click', () => {
        handler();
        toggle.textContent = toggle.textContent === 'ON' ? 'OFF' : 'ON';
        toggle.style.background = toggle.textContent === 'ON' ? '#2d8cf0' : '#555';
      });
      row.appendChild(toggle);
      this.rightPanel.appendChild(row);
    });

    // --- Advanced Features ---
    const advTitle = document.createElement('h3');
    advTitle.textContent = '고급 기능';
    advTitle.style.cssText = 'margin: 12px 0 8px; font-size: 13px; color: #7fb3d5;';
    this.rightPanel.appendChild(advTitle);

    // Exploded View
    const explodedBtn = document.createElement('button');
    explodedBtn.textContent = 'Exploded View (분해 뷰)';
    explodedBtn.style.cssText = `width: 100%; padding: 8px; border-radius: 6px; border: 1px solid rgba(120,130,150,0.3); background: rgba(40,45,55,0.8); color: #e8eaed; cursor: pointer; font-size: 12px; margin-bottom: 6px;`;
    explodedBtn.addEventListener('click', () => {
      this.explodedActive = !this.explodedActive;
      this.applyExplodedView();
      explodedBtn.textContent = this.explodedActive ? '조립 뷰 (조립)' : 'Exploded View (분해 뷰)';
    });
    this.rightPanel.appendChild(explodedBtn);

    // Cylinder Focus
    const focusRow = document.createElement('div');
    focusRow.style.cssText = 'display: flex; gap: 6px; margin-bottom: 6px;';
    const focusLabel = document.createElement('span');
    focusLabel.textContent = '실린더 포커스:';
    focusLabel.style.cssText = 'font-size: 12px; color: #9aa0a6; line-height: 30px;';
    focusRow.appendChild(focusLabel);
    const focusSelect = document.createElement('select');
    focusSelect.style.cssText = 'flex: 1; padding: 4px; border-radius: 4px; background: rgba(40,45,55,0.9); color: #e8eaed; border: 1px solid rgba(120,130,150,0.3);';
    for (let n = 1; n <= 8; n++) {
      const opt = document.createElement('option');
      opt.value = String(n);
      opt.textContent = `#${n}`;
      focusSelect.appendChild(opt);
    }
    focusSelect.addEventListener('change', () => {
      this.focusedCylinder = Number(focusSelect.value);
      this.applyCylinderFocus();
    });
    focusRow.appendChild(focusSelect);
    this.rightPanel.appendChild(focusRow);

    // X-ray Mode
    const xrayBtn = document.createElement('button');
    xrayBtn.textContent = 'X-ray 모드';
    xrayBtn.style.cssText = `width: 100%; padding: 8px; border-radius: 6px; border: 1px solid rgba(120,130,150,0.3); background: rgba(40,45,55,0.8); color: #e8eaed; cursor: pointer; font-size: 12px; margin-bottom: 6px;`;
    xrayBtn.addEventListener('click', () => {
      this.xrayActive = !this.xrayActive;
      this.applyXrayMode();
      xrayBtn.textContent = this.xrayActive ? 'X-ray OFF' : 'X-ray 모드';
    });
    this.rightPanel.appendChild(xrayBtn);

    // Section View
    const sectionBtn = document.createElement('button');
    sectionBtn.textContent = 'Section View (단면 뷰)';
    sectionBtn.style.cssText = `width: 100%; padding: 8px; border-radius: 6px; border: 1px solid rgba(120,130,150,0.3); background: rgba(40,45,55,0.8); color: #e8eaed; cursor: pointer; font-size: 12px; margin-bottom: 6px;`;
    sectionBtn.addEventListener('click', () => {
      this.sectionActive = !this.sectionActive;
      this.applySectionView();
      sectionBtn.textContent = this.sectionActive ? 'Section OFF' : 'Section View (단면 뷰)';
    });
    this.rightPanel.appendChild(sectionBtn);

    // --- Camera presets ---
    const camTitle = document.createElement('h3');
    camTitle.textContent = '카메라 뷰';
    camTitle.style.cssText = 'margin: 12px 0 8px; font-size: 13px; color: #7fb3d5;';
    this.rightPanel.appendChild(camTitle);

    const camRow = document.createElement('div');
    camRow.style.cssText = 'display: flex; flex-wrap: wrap; gap: 6px;';
    (['full', 'front', 'side', 'top', 'crankshaft'] as CameraPreset[]).forEach((p) => {
      const btn = document.createElement('button');
      btn.textContent = p === 'full' ? '전체 뷰' : p === 'front' ? '정면' : p === 'side' ? '측면' : p === 'top' ? '상단' : '크랭크';
      btn.style.cssText = `flex: 1; min-width: 45%; padding: 6px; border-radius: 6px; border: 1px solid rgba(120,130,150,0.3); background: rgba(40,45,55,0.8); color: #e8eaed; cursor: pointer; font-size: 11px;`;
      btn.addEventListener('click', () => this.cameraController.transitionTo(p));
      camRow.appendChild(btn);
    });
    this.rightPanel.appendChild(camRow);

    // --- 확장 기능 (SPEC §12) ---
    const extTitle = document.createElement('h3');
    extTitle.textContent = '확장 기능';
    extTitle.style.cssText = 'margin: 12px 0 8px; font-size: 13px; color: #7fb3d5;';
    this.rightPanel.appendChild(extTitle);

    const makeExtBtn = (label: string, handler: () => void): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.textContent = label;
      btn.style.cssText = `width: 100%; padding: 8px; border-radius: 6px; border: 1px solid rgba(120,130,150,0.3); background: rgba(40,45,55,0.8); color: #e8eaed; cursor: pointer; font-size: 12px; margin-bottom: 6px;`;
      btn.addEventListener('click', handler);
      this.rightPanel.appendChild(btn);
      return btn;
    };

    // 자동 회전 (360° 프레제네이션 모드)
    const autoRotateBtn = makeExtBtn('자동 회전 OFF', () => {
      const on = this.extensionManager.toggleAutoRotate();
      autoRotateBtn.textContent = on ? '자동 회전 ON' : '자동 회전 OFF';
      autoRotateBtn.style.background = on ? '#2d8cf0' : 'rgba(40,45,55,0.8)';
    });

    // 엔진 사운드 (합성 — 크랭크 회전 동기화)
    const soundBtn = makeExtBtn('엔진 사운드 OFF', () => {
      if (this.extensionManager.isSoundEnabled()) {
        this.extensionManager.disableSound();
      } else {
        this.extensionManager.enableSound();
      }
      const on = this.extensionManager.isSoundEnabled();
      soundBtn.textContent = on ? '엔진 사운드 ON' : '엔진 사운드 OFF';
      soundBtn.style.background = on ? '#2d8cf0' : 'rgba(40,45,55,0.8)';
    });

    // 고해상도 PNG 스크린샷
    makeExtBtn('스크린샷', () => this.extensionManager.downloadScreenshot());

    // 엔진 작동 상태 녹음 (MediaRecorder)
    const recordBtn = makeExtBtn('녹음 시작', () => {
      if (this.extensionManager.isRecording()) {
        this.extensionManager.stopRecording();
        recordBtn.textContent = '녹음 시작';
        recordBtn.style.background = 'rgba(40,45,55,0.8)';
      } else {
        const ok = this.extensionManager.startRecording();
        if (ok) {
          recordBtn.textContent = '녹음 정지';
          recordBtn.style.background = '#e5533d';
        }
      }
    });
  }

  // 참조 저장 (update에서 사용)
  private startStopBtn!: HTMLButtonElement;
  private rpmSlider!: HTMLInputElement;
  private rpmValueEl!: HTMLElement;
  private crankSlider!: HTMLInputElement;
  private dirIndicator!: HTMLElement;

  /**
   * 매 프레임 update: 정보 갱신.
   * @param snapshot EngineStateSnapshot
   * @param fps 현재 FPS
   */
  update(snapshot: EngineStateSnapshot, fps: number): void {
    // RPM
    this.infoEls['rpm'].textContent = `${Math.round(snapshot.effectiveRpm).toLocaleString('ko-KR')} RPM`;

    // 크랭크 각도
    const crankDeg = Math.round(snapshot.crankAngleDeg % 720);
    this.infoEls['crankAngle'].textContent = `${crankDeg}°`;

    // 캠 shaft 각도
    this.infoEls['camAngle'].textContent = `${Math.round(snapshot.camAngleDeg)}°`;

    // 발화 실린더
    this.infoEls['firingCyl'].textContent = `#${snapshot.firingCylinder}`;

    // 발화 순서
    this.infoEls['firingOrder'].textContent = snapshot.cycleStates
      ? '1→8→4→3→6→5→7→2'
      : '—';

    // FPS
    this.infoEls['fps'].textContent = `${Math.round(fps)} FPS`;

    // RPM slider 값 동기화 (배속/직접 제어 변경 시)
    if (!this.controls.isRunning()) {
      this.rpmSlider.value = String(snapshot.rpm);
      this.rpmValueEl.textContent = `${Number(this.rpmSlider.value).toLocaleString('ko-KR')} RPM`;
    }

    // 크랭크 각도 slider 동기화
    this.crankSlider.value = String(Math.round(snapshot.cycleAngleDeg));

    // 실린더 스톤 상태 (색상 + 텍스트)
    snapshot.cycleStates.forEach((cs, idx) => {
      const dot = this.cylinderCells[idx];
      if (dot) {
        dot.style.background = STROKE_COLORS[cs.stroke];
      }
      // 다이어그램 셀 색 변경
      const diagramCell = this.diagramCells.find((c) => c.textContent === String(cs.cylinder));
      if (diagramCell) {
        diagramCell.style.background = STROKE_COLORS[cs.stroke];
      }
    });
  }

  /** Exploded View 적용 (부품별 axis 방향으로 분리) */
  private applyExplodedView(): void {
    // (구현: 각 부품 그룹을 자기 축 방향으로 오프셋 — SceneManager에서 재사용 가능)
    // 여기서는 간단히: block/heads/valveCovers/oilPan/crankcase를 Y 오프셋으로 분리.
    const sm = this.sceneManager;
    const offsets: Record<string, number> = {
      block: 0.15,
      heads: 0.25,
      valveCovers: 0.35,
      oilPan: -0.15,
      crankcase: -0.1,
    };
    // (실제 구현은 SceneManager.applyExplodedView()에서 — 아래에서 호출)
    sm.applyExplodedView(this.explodedActive);
  }

  /** X-ray Mode 적용 (블록 반투명, 내부 불투명) */
  private applyXrayMode(): void {
    this.sceneManager.block.setOpacity(this.xrayActive ? 0.25 : 1.0);
  }

  /** Section View 적용 (clipping plane) */
  private applySectionView(): void {
    this.sceneManager.applySectionView(this.sectionActive);
  }

  /** Cylinder Focus 적용 (해당 실린더 하이라이트, 나머지 반투명) */
  private applyCylinderFocus(): void {
    this.sceneManager.applyCylinderFocus(this.focusedCylinder);
  }

  /** 블록 가시성 토글 */
  private toggleBlockVisibility(): void {
    this.sceneManager.block.setPartVisible('block', !this.sceneManager.block.group.visible);
  }

  private toggleBlockOpacity(): void {
    // 블록 opacity 토글: 불투명(1.0) <-> 반투명(0.4)
    this.blockOpacityActive = !this.blockOpacityActive;
    this.sceneManager.setBlockOpacity(this.blockOpacityActive ? 0.4 : 1.0);
  }

  private toggleHeadsVisibility(): void {
    const headsVisible = this.sceneManager.block.cylinderHeadsL.visible;
    this.sceneManager.block.setPartVisible('heads', !headsVisible);
  }

  private togglePistonsVisibility(): void {
    this.sceneManager.pistons.forEach((p) => (p.group.visible = !p.group.visible));
  }

  private toggleRodsVisibility(): void {
    this.sceneManager.rods.forEach((r) => (r.group.visible = !r.group.visible));
  }

  private toggleCrankshaftVisibility(): void {
    this.sceneManager.crankshaft.group.visible = !this.sceneManager.crankshaft.group.visible;
  }

  private toggleCamshaftsVisibility(): void {
    this.sceneManager.camshafts.forEach((c) => (c.group.visible = !c.group.visible));
  }

  private toggleValvesVisibility(): void {
    this.sceneManager.valveAssemblies.forEach((v) => (v.group.visible = !v.group.visible));
  }

  private toggleCombustionVisibility(): void {
    this.sceneManager.combustionEffect.group.visible = !this.sceneManager.combustionEffect.group.visible;
  }
}