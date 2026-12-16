/**
 * main.ts
 *
 * SPEC §10: 코드 구조 — 기능별 분리 설계.
 * SPEC §11: 성능 — requestAnimationFrame 활용, ResizeObserver 기반 대응.
 * SPEC §12: 추가 확장 기능 — 사운드, 녹화, 스크린샷, 360° 자동 회전.
 *
 * Single Source of Truth: 크랭크 회전각(crankAngle)
 * 렌더링 FPS와 물리 계산의 시간 처리 분리 (SPEC §11).
 */

import * as THREE from 'three';
import { SceneManager } from './scene/SceneManager';
import { CameraController } from './scene/CameraController';
import { EngineSimulation } from './core/EngineSimulation';
import { EngineControls, ControlElements } from './controls/EngineControls';
import { EngineHUD, HUDElements } from './ui/EngineHUD';
import { EngineBlock } from './components/EngineBlock';
import { Piston } from './components/Piston';
import { ConnectingRod } from './components/ConnectingRod';
import { Crankshaft } from './components/Crankshaft';
import { Camshaft } from './components/Camshaft';
import { ValveAssembly } from './components/ValveAssembly';
import { CombustionEffect } from './effects/CombustionEffect';
import { computeEngineState, getCylinderAxis } from './core/EngineKinematics';

/**
 * EngineAssembly — 전체 엔진 부품 그룹 관리.
 * SPEC §4: 각 부품을 독립적인 Object3D 그룹으로 생성.
 */
class EngineAssembly {
  readonly group: THREE.Group;

  private engineBlock: EngineBlock;
  private pistons: Piston[] = [];
  private connectingRods: ConnectingRod[] = [];
  private crankshaft: Crankshaft;
  private camshafts: Camshaft[] = [];
  private valveAssemblies: ValveAssembly[] = [];
  private combustionEffect: CombustionEffect;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'EngineAssembly';

    // SPEC §4.A: 엔진 블록
    this.engineBlock = new EngineBlock();
    this.group.add(this.engineBlock.group);

    // SPEC §4.B: 피스톤 (8개 — 실린더별)
    for (let cyl = 1; cyl <= 8; cyl++) {
      const piston = new Piston(cyl);
      this.pistons.push(piston);
      this.group.add(piston.group);
    }

    // SPEC §4.C: 커넥팅로드 (8개)
    for (let cyl = 1; cyl <= 8; cyl++) {
      const rod = new ConnectingRod(cyl);
      this.connectingRods.push(rod);
      this.group.add(rod.group);
    }

    // SPEC §4.D: 크랭크샤프트
    this.crankshaft = new Crankshaft();
    this.group.add(this.crankshaft.group);

    // SPEC §4.E: 캠샤프트 (각 뱅크 1개 — 총 2개)
    for (let bank = 0; bank < 2; bank++) {
      const cam = new Camshaft(bank);
      this.camshafts.push(cam);
      this.group.add(cam.group);
    }

    // SPEC §4.E: 밸브 어셈블리 (실린더당 흡기 1 + 배기 1 — 총 16개)
    for (let cyl = 1; cyl <= 8; cyl++) {
      const valve = new ValveAssembly(cyl);
      this.valveAssemblies.push(valve);
      this.group.add(valve.group);
    }

    // SPEC §6: 연소 시각 효과
    this.combustionEffect = new CombustionEffect();
    this.group.add(this.combustionEffect.group);
  }

  /**
   * 엔진 상태 업데이트 — SPEC §5: "하나의 크랭크 회전각을 기준으로 엔진 전체 부품 위치를 계산"
   * @param engineState 엔진 상태 (crankAngle 기준)
   * @param options 표시 옵션
   */
  update(engineState: { crankAngleDeg: number; camAngleDeg: number; cylinders: Array<{ id: number; strokePhase: number }> }, options: {
    exploded: boolean;
    xray: boolean;
    section: boolean;
    focusedCylinder: number;
    modelOptions: Record<string, boolean>;
  }): void {
    const crankAngle = engineState.crankAngleDeg;
    const camAngle = engineState.camAngleDeg;

    // Exploded View — SPEC §8: "각자의 축을 따라 부드럽게 분해"
    // (부품별 오프셋 적용 — 원상복귀 시 정확한 조립 위치)
    if (options.exploded) {
      // Exploded offset: 각 부품은 엔진 길이축(x) 방향으로 분해
      for (let i = 0; i < this.pistons.length; i++) {
        const cyl = i + 1;
        const axis = getCylinderAxis(cyl);
        // Exploded: 피스톤은 축 방향 +80mm 오프셋
        this.pistons[i].group.position.add(axis.clone().multiplyScalar(0.001 * 80));
      }
    }

    // 부품 위치 업데이트 — SPEC §5: 기구학 계산 결과 적용 (임의 보간 금지)
    for (let cyl = 1; cyl <= 8; cyl++) {
      const idx = cyl - 1;
      const state = engineState.cylinders.find(s => s.id === cyl);
      if (!state) continue;

      // SPEC §5: 슬라이더-크랭크 기구학 — computePistonPinPosition
      const pinPos = this.computePistonPinPosition(cyl, crankAngle);
      const axis = getCylinderAxis(cyl);

      // 피스톤 (SPEC §4.B: 실린더 중심축 따라 왕복)
      this.pistons[idx].update(pinPos, axis, {
        visible: options.modelOptions.piston ?? true,
        focused: options.focusedCylinder === cyl,
        xray: options.xray,
      });

      // 커넥팅로드 (SPEC §4.C: 피스톤 핀과 크랭크핀 연결)
      const bigEnd = this.getCrankPinPosition(cyl, crankAngle);
      this.connectingRods[idx].update(bigEnd, pinPos, new THREE.Vector3().subVectors(pinPos, bigEnd).normalize(), {
        visible: options.modelOptions.connectingRod ?? true,
        focused: options.focusedCylinder === cyl,
        xray: options.xray,
      });

      // 밸브 (SPEC §4.E: 4행정 사이클 연동)
      this.valveAssemblies[idx].update(state.strokePhase, 0, {
        visible: options.modelOptions.valve ?? true,
        focused: options.focusedCylinder === cyl,
        xray: options.xray,
      });
    }

    // 크랭크샤프트 회전 (SPEC §4.D: 엔진 길이축 중심 회전)
    this.crankshaft.update(crankAngle, {
      visible: options.modelOptions.crankshaft ?? true,
      xray: options.xray,
    });

    // 캠샤프트 회전 (SPEC §4.E: 크랭크의 1/2 — 정확히)
    for (const cam of this.camshafts) {
      cam.update(camAngle, {
        visible: options.modelOptions.camshaft ?? true,
        xray: options.xray,
      });
    }

    // 엔진 블록 (SPEC §4.A: 투명도/절개/X-ray)
    this.engineBlock.updateOptions({
      showHead: options.modelOptions.head ?? true,
      opacity: options.xray ? 0.25 : 1,
      xray: options.xray,
      section: options.section,
      sectionPlaneX: 0,
    });

    // 연소 효과 (SPEC §6)
    this.combustionEffect.update(engineState.cylinders, crankAngle, {
      visible: options.modelOptions.combustion ?? true,
      intensity: 1,
    });
  }

  /** 크랭크핀 위치 (SPEC §5: q — 크랭크 중심 기준) */
  private getCrankPinPosition(cylinderId: number, crankAngle: number): THREE.Vector3 {
    const pinPhase = this.getCylinderPinPhase(cylinderId);
    const totalPhase = ((pinPhase + crankAngle) % 360 + 360) % 360;
    const phaseRad = (totalPhase * Math.PI) / 180;
    const r = 40.0; // ENGINE_GEOMETRY.crankRadius

    return new THREE.Vector3(0, r * Math.sin(phaseRad), r * Math.cos(phaseRad));
  }

  /** 피스톤 핀 위치 (SPEC §5 공식: s = dot(q,u) + sqrt(L² - dot(q,v)²)) */
  private computePistonPinPosition(cylinderId: number, crankAngle: number): THREE.Vector3 {
    const axis = getCylinderAxis(cylinderId);
    const pinPhase = this.getCylinderPinPhase(cylinderId);

    const totalPhase = ((pinPhase + crankAngle) % 360 + 360) % 360;
    const phaseRad = (totalPhase * Math.PI) / 180;
    const r = 40.0;

    const q = new THREE.Vector3(0, r * Math.sin(phaseRad), r * Math.cos(phaseRad));

    // SPEC §5: u = 실린더 축, v = 수직 벡터 (크랭크 평면 내)
    const lengthAxis = new THREE.Vector3(1, 0, 0);
    const v = new THREE.Vector3().crossVectors(axis, lengthAxis).normalize();

    const L = 150.0; // ENGINE_GEOMETRY.rodLength
    const dotU = q.dot(axis);
    const dotV = q.dot(v);
    const discriminant = L * L - dotV * dotV;
    const s = dotU + Math.sqrt(Math.max(0, discriminant));

    return new THREE.Vector3().copy(axis).multiplyScalar(s);
  }

  /** 실린더 크랭크핀 위상 (SPEC §3: Cross-plane — 핀 A/B/C/D 매핑) */
  private getCylinderPinPhase(cylinderId: number): number {
    const pinMap: Record<number, number> = {
      1: 0, 2: 90, 3: 180, 4: 270, 5: 0, 6: 90, 7: 180, 8: 270,
    };
    return pinMap[cylinderId] ?? 0;
  }

  /** 정리 */
  dispose(): void {
    this.engineBlock.dispose();
    for (const p of this.pistons) p.dispose();
    for (const r of this.connectingRods) r.dispose();
    this.crankshaft.dispose();
    for (const c of this.camshafts) c.dispose();
    for (const v of this.valveAssemblies) v.dispose();
    this.combustionEffect.dispose();
  }
}

/**
 * main — 애플리케이션 진입점.
 * SPEC §13: 개발 순서 — 1단계 프로젝트 구성 → 7단계 실행/검증.
 */
async function main(): Promise<void> {
  const canvas = document.getElementById('gl-canvas') as HTMLCanvasElement;
  if (!canvas) throw new Error('canvas not found');

  // SceneManager (SPEC §2: Three.js, WebGL GPU 가속)
  const sceneManager = new SceneManager(canvas);

  // CameraController (SPEC §7: 부드러운 전환, 실린더 추적)
  const cameraController = new CameraController(sceneManager.camera, sceneManager.controls);

  // EngineSimulation (SPEC §10: Single Source of Truth — crankAngle)
  const simulation = new EngineSimulation();

  // EngineAssembly (SPEC §4: 각 부품 독립 Object3D 그룹)
  const engineAssembly = new EngineAssembly();
  sceneManager.scene.add(engineAssembly.group);

  // EngineControls (SPEC §8: UI 컨트롤)
  const controls = new EngineControls(simulation, cameraController, {
    btnStart: document.getElementById('btn-start')!,
    btnStop: document.getElementById('btn-stop')!,
    rpmSlider: document.getElementById('rpm-slider') as HTMLInputElement,
    rpmValue: document.getElementById('rpm-value')!,
    slowMotionSelect: document.getElementById('slow-motion-select') as HTMLSelectElement,
    crankSlider: document.getElementById('crank-slider') as HTMLInputElement,
    crankValue: document.getElementById('crank-value')!,
    btnStepFrame: document.getElementById('btn-step-frame')!,
    btnStepDegree: document.getElementById('btn-step-degree')!,
    rotationDir: document.getElementById('rotation-dir')!,
    currentCyl: document.getElementById('current-cyl')!,
    modelOptionsContainer: document.getElementById('model-options')!,
    btnExploded: document.getElementById('btn-exploded')!,
    btnXray: document.getElementById('btn-xray')!,
    btnSection: document.getElementById('btn-section')!,
    cylFocusSelect: document.getElementById('cyl-focus-select') as HTMLSelectElement,
    cameraViewsContainer: document.getElementById('camera-views')!,
    btnSound: document.getElementById('btn-sound')!,
    btnRecord: document.getElementById('btn-record')!,
    btnScreenshot: document.getElementById('btn-screenshot')!,
    btnPresentation: document.getElementById('btn-presentation')!,
    recordStatus: document.getElementById('record-status')!,
  });

  // EngineHUD (SPEC §9: 실시간 정보)
  const hud = new EngineHUD(simulation, {
    engineSpecs: document.getElementById('engine-specs')!,
    firingOrder: document.getElementById('firing-order')!,
    cylinderDiagram: document.getElementById('cylinder-diagram')!,
    liveInfo: document.getElementById('live-info')!,
    fpsDisplay: document.getElementById('fps-display')!,
  });

  // 로딩 오버레이 숨김 (SPEC §13: 7단계 — 실제 실행)
  const loadingOverlay = document.getElementById('loading-overlay');
  if (loadingOverlay) loadingOverlay.classList.add('hidden');

  // SPEC §12.7: 360° 자동 회전 — Presentation 모드
  let presentationAngle = 0;

  // SPEC §11: requestAnimationFrame 활용 — 렌더 루프
  function animate(nowMs: number): void {
    requestAnimationFrame(animate);

    // 물리 계산 (SPEC §11: 렌더링 FPS와 물리 시간 처리 분리)
    const engineState = simulation.update(nowMs);

    // CameraController 업데이트 (SPEC §7: 부드러운 전환)
    cameraController.update(nowMs);

    // Presentation 모드 — 360° 자동 회전 (SPEC §12.7)
    if (controls.getPresentation()) {
      presentationAngle += 0.5; // 360°/초 — smooth rotation
      sceneManager.camera.position.set(
        Math.cos((presentationAngle * Math.PI) / 180) * 300,
        200,
        Math.sin((presentationAngle * Math.PI) / 180) * 300
      );
    }

    // EngineAssembly 업데이트 (SPEC §5: 기구학 계산 결과 적용)
    engineAssembly.update(engineState, {
      exploded: controls.getExploded(),
      xray: controls.getXray(),
      section: controls.getSection(),
      focusedCylinder: controls.getFocusedCylinder(),
      modelOptions: controls.getModelOptions(),
    });

    // Controls/HUD 업데이트 (SPEC §8/§9)
    controls.update(nowMs);
    hud.update(nowMs);

    // 렌더링 (SPEC §11: requestAnimationFrame)
    sceneManager.render();
  }

  requestAnimationFrame(animate);
}

main().catch(err => {
  console.error('엔진 시뮬레이터 초기화 오류:', err);
});
