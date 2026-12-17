/**
 * main.ts — 프로젝트 진입점.
 *
 * V8 엔진 시뮬레이터 초기화: scene, camera, lighting, engine components,
 * controls, HUD, sound, animation loop (requestAnimationFrame).
 *
 * 렌더링 FPS와 물리(엔진) 계산 시간을 분리:
 * - 물리 계산: EngineSimulation.update() (크랭크 각도 갱신)
 * - 렌더링: SceneManager.render() (FPS handling)
 */

import * as THREE from 'three';
import { SceneManager } from './scene/SceneManager';
import { CameraController } from './scene/CameraController';
import { EngineSimulation } from './core/EngineSimulation';
import { EngineBlock } from './components/EngineBlock';
import { Piston } from './components/Piston';
import { ConnectingRod } from './components/ConnectingRod';
import { Crankshaft } from './components/Crankshaft';
import { Camshaft } from './components/Camshaft';
import { ValveAssembly } from './components/ValveAssembly';
import { CombustionEffect } from './effects/CombustionEffect';
import { EngineControls } from './controls/EngineControls';
import { EngineHUD } from './ui/EngineHUD';
import { EngineSound } from './audio/EngineSound';
import { createEngineMaterials, createGeometryCache } from './components/Materials';

/** 엔진 지오메트리 상수 (mm — 실제 V8 기준) */
const ENGINE_GEOMETRY = {
  /** 실린버 보어 지름 (mm) */
  boreDiameterMm: 88,
  /** 뱅크 각도 (±45°) */
  bankAngleDeg: 45,
  /** 실린버 Z 간격 (mm) */
  cylinderSpacingMm: 60,
  /** 엔진 블록 길이 (mm) */
  blockLengthMm: 480,
  /** 엔진 블록 두께 (mm) */
  blockThicknessMm: 90,
  /** 크랭크 반경 (mm) */
  crankRadiusMm: 43.5,
  /** 커넥팅 로드 길이 (중간-중간, mm) */
  rodLengthMm: 120,
  /** 피스톤 헤드 두께 (mm) */
  pistonHeadThicknessMm: 25,
  /** 피스톤 스커트 길이 (mm) */
  pistonSkirtLengthMm: 45,
  /** 커넥팅 로드 빅엔드 지름 (mm) */
  bigEndDiameterMm: 60,
  /** 커넥팅 로드 스몰엔드 지름 (mm) */
  smallEndDiameterMm: 30,
  /** 캠 shaft 지름 (mm) */
  camShaftDiameterMm: 25,
  /** 캠 로베 지름 (mm) */
  camLobeDiameterMm: 30,
  /** 캠 로베 높이 (mm) */
  camLobeHeightMm: 15,
  /** 밸브 stem 지름 (mm) */
  valveStemDiameterMm: 6,
  /** 밸브 head 지름 (mm) */
  valveHeadDiameterMm: 30,
  /** 밸브 리프트 최대 (mm) */
  valveMaxLiftMm: 10,
  /** 밸브 스프링 길이 (mm) */
  valveSpringLengthMm: 40,
  /** 플라이휠 지름 (mm) */
  flywheelDiameterMm: 300,
  /** 메인 저널 지름 (mm) */
  mainJournalDiameterMm: 50,
  /** 크랭크 웹 두께 (mm) */
  webThicknessMm: 20,
} as const;

/** 실린버 Z 위치 계산 (0~7 — 크랭크핀 ↔ 실린버 매핑) */
function getCylinderZPosition(cylinderNumber: number): number {
  // 실린버 Z 순서: 1~8 (크랭크핀 매핑에 기반)
  // — 단순화: cylinderSpacing * (n-1) — 각 실린버는 Z 간격만큼 떨어져 배치.
  return (cylinderNumber - 1) * ENGINE_GEOMETRY.cylinderSpacingMm;
}

/** 크랭크핀 위상각 (교면 구조: 0/90/180/270° — 4개) */
const CRANK_PIN_PHASES = [0, 90, 180, 270];

/** 캠 로베 위상각 (밸브 이벤트 타이밍 — 각 실린버별) */
const CAM_LOBE_PHASES = [0, 90, 180, 270];

/** 메인 엔진 시뮬레이터 클래스 */
class V8EngineSimulator {
  private sceneManager: SceneManager;
  private cameraController: CameraController;
  private simulation: EngineSimulation;
  private engineBlock: EngineBlock;
  private pistons: Piston[] = [];
  private connectingRods: ConnectingRod[] = [];
  private crankshaft: Crankshaft;
  private camshafts: Camshaft[] = [];
  private valveAssemblies: ValveAssembly[] = [];
  private combustionEffects: CombustionEffect[] = [];
  private engineControls: EngineControls;
  private engineHUD: EngineHUD;
  private engineSound: EngineSound;

  /** animation loop (requestAnimationFrame) */
  private animationFrameId: number | null = null;
  private lastFrameTime = 0;

  /** DOM elements */
  private canvas: HTMLCanvasElement;
  private controlsContainer: HTMLElement;
  private hudContainer: HTMLElement;

  constructor() {
    // canvas (renderer target)
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'engine-canvas';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';

    // layout: canvas + controls (right) + HUD (left)
    const app = document.getElementById('app')!;
    app.innerHTML = '';

    const layout = document.createElement('div');
    layout.className = 'simulator-layout';

    // canvas (3D scene)
    layout.appendChild(this.canvas);

    // controls container (right panel)
    this.controlsContainer = document.createElement('div');
    this.controlsContainer.className = 'controls-panel';
    layout.appendChild(this.controlsContainer);

    // HUD container (left panel)
    this.hudContainer = document.createElement('div');
    this.hudContainer.className = 'hud-panel';
    layout.appendChild(this.hudContainer);

    app.appendChild(layout);

    // SceneManager (scene, camera, lighting, rendering)
    this.sceneManager = new SceneManager({
      canvas: this.canvas,
      width: window.innerWidth,
      height: window.innerHeight,
      pixelRatio: window.devicePixelRatio || 1,
      shadowMapSize: 2048,
    });

    // CameraController (OrbitControls + transitions)
    this.cameraController = new CameraController({
      camera: this.sceneManager.camera,
      renderer: this.sceneManager.renderer,
      getCylinderZPosition,
    });

    // EngineSimulation (크랭크 각도 기준 — Single Source of Truth)
    this.simulation = new EngineSimulation();

    // materials/geometry (공유 — 성능 최적화)
    const materials = createEngineMaterials();
    const geometryCache = createGeometryCache();

    // EngineBlock (V형 90° 구조 — aluminum alloy)
    this.engineBlock = new EngineBlock(
      {
        boreDiameterMm: ENGINE_GEOMETRY.boreDiameterMm,
        bankAngleDeg: ENGINE_GEOMETRY.bankAngleDeg,
        cylinderSpacingMm: ENGINE_GEOMETRY.cylinderSpacingMm,
        blockLengthMm: ENGINE_GEOMETRY.blockLengthMm,
        blockThicknessMm: ENGINE_GEOMETRY.blockThicknessMm,
      },
      materials,
      geometryCache,
    );
    this.sceneManager.scene.add(this.engineBlock.group);

    // pistons (8개 — 각 실린버별)
    for (let n = 1; n <= 8; n++) {
      const bankSign: 1 | -1 = [1, 3, 5, 7].includes(n) ? 1 : -1;
      const piston = new Piston(
        {
          cylinderNumber: n,
          bankSign,
          zPositionMm: getCylinderZPosition(n),
          boreDiameterMm: ENGINE_GEOMETRY.boreDiameterMm,
          headThicknessMm: ENGINE_GEOMETRY.pistonHeadThicknessMm,
          skirtLengthMm: ENGINE_GEOMETRY.pistonSkirtLengthMm,
        },
        materials,
        geometryCache,
      );
      this.pistons.push(piston);
      this.sceneManager.scene.add(piston.group);
    }

    // connecting rods (8개 — 각 실린버별)
    for (let n = 1; n <= 8; n++) {
      const bankSign: 1 | -1 = [1, 3, 5, 7].includes(n) ? 1 : -1;
      const rod = new ConnectingRod(
        {
          cylinderNumber: n,
          bankSign,
          zPositionMm: getCylinderZPosition(n),
          rodLengthMm: ENGINE_GEOMETRY.rodLengthMm,
          bigEndDiameterMm: ENGINE_GEOMETRY.bigEndDiameterMm,
          smallEndDiameterMm: ENGINE_GEOMETRY.smallEndDiameterMm,
        },
        materials,
        geometryCache,
      );
      this.connectingRods.push(rod);
      this.sceneManager.scene.add(rod.group);
    }

    // crankshaft (교면 구조 — 4개 크랭크핀)
    this.crankshaft = new Crankshaft(
      {
        crankRadiusMm: ENGINE_GEOMETRY.crankRadiusMm,
        mainJournalDiameterMm: ENGINE_GEOMETRY.mainJournalDiameterMm,
        crankPinDiameterMm: 40,
        webThicknessMm: ENGINE_GEOMETRY.webThicknessMm,
        counterweightVolumeMm3: 1000,
        flywheelDiameterMm: ENGINE_GEOMETRY.flywheelDiameterMm,
        crankPinPhases: CRANK_PIN_PHASES,
        cylinderCrankPinMapping: {},
      },
      materials,
      geometryCache,
    );
    this.sceneManager.scene.add(this.crankshaft.group);

    // camshafts (뱅크당 1개 — 총 2개)
    for (let bank = 0; bank < 2; bank++) {
      const bankLabel: 'A' | 'B' = bank === 0 ? 'A' : 'B';
      const camshaft = new Camshaft(
        {
          camShaftDiameterMm: ENGINE_GEOMETRY.camShaftDiameterMm,
          camLobeDiameterMm: ENGINE_GEOMETRY.camLobeDiameterMm,
          camLobeHeightMm: ENGINE_GEOMETRY.camLobeHeightMm,
          bank: bankLabel,
          zPositionMm: getCylinderZPosition(bank === 0 ? 1 : 2), // 뱅크별 Z 위치
          camLobePhases: CAM_LOBE_PHASES,
        },
        materials,
        geometryCache,
      );
      this.camshafts.push(camshaft);
      this.sceneManager.scene.add(camshaft.group);
    }

    // valve assemblies (각 실린버당 1개 intake· 1개 exhaust — 총 16개)
    for (let n = 1; n <= 8; n++) {
      const bankSign: 1 | -1 = [1, 3, 5, 7].includes(n) ? 1 : -1;
      for (const valveType of ['intake', 'exhaust'] as const) {
        const valve = new ValveAssembly(
          {
            cylinderNumber: n,
            valveType,
            bankSign,
            zPositionMm: getCylinderZPosition(n),
            stemDiameterMm: ENGINE_GEOMETRY.valveStemDiameterMm,
            headDiameterMm: ENGINE_GEOMETRY.valveHeadDiameterMm,
            maxLiftMm: ENGINE_GEOMETRY.valveMaxLiftMm,
            springLengthMm: ENGINE_GEOMETRY.valveSpringLengthMm,
          },
          materials,
          geometryCache,
        );
        this.valveAssemblies.push(valve);
        this.sceneManager.scene.add(valve.group);
      }
    }

    // combustion effects (각 실린버별 — 4-stroke 시각화)
    for (let n = 1; n <= 8; n++) {
      const bankSign: 1 | -1 = [1, 3, 5, 7].includes(n) ? 1 : -1;
      const effect = new CombustionEffect(
        {
          cylinderNumber: n,
          bankSign,
          zPositionMm: getCylinderZPosition(n),
          boreDiameterMm: ENGINE_GEOMETRY.boreDiameterMm,
        },
        materials,
        geometryCache,
      );
      this.combustionEffects.push(effect);
      this.sceneManager.scene.add(effect.group);
    }

    // EngineControls (UI controls — right panel)
    this.engineControls = new EngineControls({
      simulation: this.simulation,
      engineBlock: this.engineBlock,
      pistons: this.pistons,
      connectingRods: this.connectingRods,
      crankshaft: this.crankshaft,
      camshafts: this.camshafts,
      valveAssemblies: this.valveAssemblies,
      combustionEffects: this.combustionEffects,
      cameraController: this.cameraController,
      renderer: this.sceneManager.renderer,
      container: this.controlsContainer,
    });

    // EngineHUD (real-time information — left panel)
    this.engineHUD = new EngineHUD({
      simulation: this.simulation,
      container: this.hudContainer,
    });

    // EngineSound (엔진 사운드 — 크랭크 각도 기반)
    this.engineSound = new EngineSound(this.simulation, null); // lazy init (사용자 interaction 후)

    // start animation loop
    this.lastFrameTime = performance.now();
    this.startAnimationLoop();
  }

  /** start animation loop (requestAnimationFrame) */
  private startAnimationLoop() {
    const animate = (frameTimeMs: number) => {
      const deltaTimeSec = (frameTimeMs - this.lastFrameTime) / 1000;
      this.lastFrameTime = frameTimeMs;

      // 물리 계산 (엔진 회전 — FPS와 분리): EngineSimulation.update()
      this.simulation.update(frameTimeMs);

      // 부품 상태 적용 (크랭크 각도 기준 — 임의 보간 아님)
      for (const piston of this.pistons) piston.applyState(this.simulation.state);
      for (const rod of this.connectingRods) rod.applyState(this.simulation.state);
      this.crankshaft.applyState(this.simulation.state);
      for (const camshaft of this.camshafts) camshaft.applyState(this.simulation.state);
      for (const valve of this.valveAssemblies) valve.applyState(this.simulation.state);
      for (const effect of this.combustionEffects) effect.applyState(this.simulation.state);

      // UI updates
      this.engineControls.update();
      this.engineHUD.update(frameTimeMs);

      // camera update (OrbitControls + transitions)
      this.cameraController.update(deltaTimeSec);

      // render (SceneManager — FPS handling)
      this.sceneManager.render();

      // next frame
      this.animationFrameId = requestAnimationFrame(animate);
    };

    this.animationFrameId = requestAnimationFrame(animate);
  }

  /** stop animation loop */
  private stopAnimationLoop() {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  /** dispose (cleanup) */
  dispose() {
    this.stopAnimationLoop();
    this.sceneManager.dispose();
    this.cameraController.dispose();
    this.engineSound.dispose();
  }
}

/** 프로젝트 진입점 — DOMContentLoaded 후 초기화 */
function init() {
  const simulator = new V8EngineSimulator();
  // (window에 참조 저장 — 디버깅/확장 가능)
  (window as any).__v8simulator = simulator;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}