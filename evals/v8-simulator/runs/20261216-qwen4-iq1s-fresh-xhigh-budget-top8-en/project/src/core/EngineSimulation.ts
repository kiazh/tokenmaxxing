import * as THREE from 'three';
import { SceneManager } from '../scene/SceneManager.js';
import { CameraController, CameraPreset } from '../scene/CameraController.js';
import { EngineState } from './EngineState.js';
import { MaterialLibrary, GeometryLibrary } from '../components/Materials.js';
import { EngineBlock } from '../components/EngineBlock.js';
import { Crankshaft } from '../components/Crankshaft.js';
import { Piston } from '../components/Piston.js';
import { ConnectingRod } from '../components/ConnectingRod.js';
import { Camshaft } from '../components/Camshaft.js';
import { ValveAssembly } from '../components/ValveAssembly.js';
import { CombustionEffect } from '../effects/CombustionEffect.js';
import { EngineSound } from '../effects/EngineSound.js';

/**
 * 엔진 시뮬레이션 오케스트레이터.
 * - 모든 엔진 부품 생성 및 씬에 추가
 * - 물리 시간(고정 타임스텝)과 렌더링 FPS 분리: 크랭크 회전 상태가 프레임 레이트와 무관하게 일관되도록 유지
 * - 단일 진실의 원천: EngineState.crankAngle → 모든 부품 운동학 계산 적용
 * - 부품 가시성/투명도/폭발도/포커스/X-ray/섹션 뷰 제어 API 제공
 */
export class EngineSimulation {
  private readonly sceneManager: SceneManager;
  private readonly cameraController: CameraController;
  readonly state: EngineState;

  // 부품 레지스트리 (EngineControls에서 접근 가능)
  private readonly engineBlock: EngineBlock;
  private readonly crankshaft: Crankshaft;
  readonly pistons: Piston[] = [];
  readonly rods: ConnectingRod[] = [];
  readonly camshafts: Camshaft[] = [];
  readonly valveAssemblies: ValveAssembly[] = [];
  private readonly combustionEffect: CombustionEffect;
  private readonly engineSound: EngineSound;

  private readonly mats: MaterialLibrary;
  private readonly geos: GeometryLibrary;

  // 애니메이션 루프
  private animationFrameId = 0;
  private lastTime = 0;
  private physicsAccumulator = 0;
  private readonly physicsStep = 1 / 240; // 물리 고정 타임스텝 (240Hz)
  private fps = 0;
  private fpsCounter = 0;
  private fpsLastTime = 0;

  /** 매 프레임 콜백 (HUD 갱신 등) — 렌더링과 분리 */
  private readonly frameListeners: Array<() => void> = [];

  // 뷰 상태
  private exploded = false;
  private explodeProgress = 0; // 0..1 (부드러운 전환)
  private readonly sectionPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);

  // 폭발도 오프셋 (부품별 자기 축 방향) 및 정적 부품 기준 위치
  private readonly explodeOffsets: Map<THREE.Object3D, THREE.Vector3> = new Map();
  private readonly basePositions: Map<THREE.Object3D, THREE.Vector3> = new Map();

  constructor(container: HTMLElement) {
    this.sceneManager = new SceneManager(container);
    this.state = new EngineState();
    this.cameraController = new CameraController(this.state, container);

    this.mats = new MaterialLibrary();
    this.geos = new GeometryLibrary();

    // 부품 생성
    this.engineBlock = new EngineBlock(this.state, this.mats, this.geos);
    this.crankshaft = new Crankshaft(this.state, this.mats, this.geos);

    for (const cyl of this.state.cylinders) {
      const piston = new Piston(this.state, this.mats, this.geos, cyl.id);
      this.pistons.push(piston);
      const rod = new ConnectingRod(this.state, this.mats, this.geos, cyl.id);
      this.rods.push(rod);
      const valves = new ValveAssembly(this.state, this.mats, this.geos, cyl.id);
      this.valveAssemblies.push(valves);
    }

    for (const bank of [0, 1] as const) {
      const cam = new Camshaft(this.state, this.mats, this.geos, bank);
      this.camshafts.push(cam);
    }

    this.combustionEffect = new CombustionEffect(this.state);
    this.engineSound = new EngineSound(this.state);

    // 씬에 추가
    this.sceneManager.scene.add(this.engineBlock.group);
    this.sceneManager.scene.add(this.crankshaft.group);
    for (const p of this.pistons) this.sceneManager.scene.add(p.group);
    for (const r of this.rods) this.sceneManager.scene.add(r.group);
    for (const v of this.valveAssemblies) this.sceneManager.scene.add(v.group);
    for (const c of this.camshafts) this.sceneManager.scene.add(c.group);
    this.sceneManager.scene.add(this.combustionEffect.group);

    // 초기 위치 설정
    this.positionComponents();

    // 폭발도 오프셋 정의
    this.defineExplodeOffsets();
  }

  /** 부품들을 엔진 내 올바른 위치로 배치 */
  private positionComponents(): void {
    for (const cam of this.camshafts) cam.positionInEngine();
    for (const v of this.valveAssemblies) v.positionInEngine();
  }

  /** 폭발도 오프셋 정의 (부품별 자기 축 방향) + 정적 기준 위치 저장 */
  private defineExplodeOffsets(): void {
    // 정적 부품(블록, 크랭크축, 캠축, 밸브어셈블리): 기준 위치 저장 후 position = base + offset*progress
    this.explodeOffsets.set(this.engineBlock.group, new THREE.Vector3(0, -0.25, 0));
    this.basePositions.set(this.engineBlock.group, new THREE.Vector3(0, 0, 0));

    this.explodeOffsets.set(this.crankshaft.group, new THREE.Vector3(0, 0.2, 0));
    this.basePositions.set(this.crankshaft.group, new THREE.Vector3(0, 0, 0));

    for (const cam of this.camshafts) {
      const sign = cam.bank === 0 ? -1 : 1;
      this.explodeOffsets.set(cam.group, new THREE.Vector3(sign * 0.15, 0.15, 0));
      this.basePositions.set(cam.group, cam.group.position.clone());
    }

    for (let i = 0; i < this.valveAssemblies.length; i++) {
      const cyl = this.state.cylinders[i];
      const axis = this.state.getCylinderAxis(cyl.bank, new THREE.Vector3());
      this.explodeOffsets.set(this.valveAssemblies[i].group, axis.clone().multiplyScalar(0.25));
      this.basePositions.set(this.valveAssemblies[i].group, this.valveAssemblies[i].group.position.clone());
    }

    // 동적 부품(피스톤, 연결봉): update()가 위치를 설정한 뒤 오프셋을 더한다.
    for (let i = 0; i < this.pistons.length; i++) {
      const cyl = this.state.cylinders[i];
      const axis = this.state.getCylinderAxis(cyl.bank, new THREE.Vector3());
      this.explodeOffsets.set(this.pistons[i].group, axis.clone().multiplyScalar(0.18));
    }

    for (let i = 0; i < this.rods.length; i++) {
      const cyl = this.state.cylinders[i];
      const axis = this.state.getCylinderAxis(cyl.bank, new THREE.Vector3());
      this.explodeOffsets.set(this.rods[i].group, axis.clone().multiplyScalar(0.1));
    }
  }

  /** 시뮬레이션 시작 */
  start(): void {
    if (this.animationFrameId !== 0) return;
    this.lastTime = performance.now();
    this.fpsLastTime = this.lastTime;
    this.animate();
  }

  /** 시뮬레이션 정지 */
  stop(): void {
    cancelAnimationFrame(this.animationFrameId);
    this.animationFrameId = 0;
  }

  /** 애니메이션 루프: 물리 스텝(고정 타임스텝) + 렌더링 분리 */
  private animate = (): void => {
    this.animationFrameId = requestAnimationFrame(this.animate);

    const now = performance.now();
    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    // 큰 프레임 스파이크 방지 (최대 0.1초 클램프)
    dt = Math.min(dt, 0.1);

    // 물리 시간 누적 → 고정 타임스텝으로 크랭크각 갱신 (FPS와 무관하게 일관성 유지)
    this.physicsAccumulator += dt;
    while (this.physicsAccumulator >= this.physicsStep) {
      this.state.step(this.physicsStep);
      this.physicsAccumulator -= this.physicsStep;
    }

    // 부품 운동학 갱신 (단일 진실의 원천 = 크랭크각)
    this.updateComponents(dt);

    // 카메라 업데이트
    this.cameraController.update(dt);

    // 렌더링
    this.sceneManager.render(this.cameraController.camera);

    // 매 프레임 콜백 (HUD 등 UI 갱신) — 렌더링과 물리 계산 분리
    for (const cb of this.frameListeners) cb();

    // FPS 카운트 (렌더링 FPS와 물리 시간 분리)
    this.fpsCounter++;
    if (now - this.fpsLastTime >= 1000) {
      this.fps = Math.round(this.fpsCounter * 1000 / (now - this.fpsLastTime));
      this.fpsCounter = 0;
      this.fpsLastTime = now;
    }
  };

  /** 모든 부품 운동학 적용 */
  private updateComponents(dtSeconds: number): void {
    // 폭발도 진행 (부드러운 전환) — 실제 프레임 시간 사용 (FPS와 무관하게 동일한 속도)
    const target = this.exploded ? 1 : 0;
    const rate = 4.0; // 초당 전환 비율 (시간상수 ~0.25초, 부드러운 전환)
    if (this.explodeProgress !== target) {
      this.explodeProgress += (target - this.explodeProgress) * Math.min(1, rate * dtSeconds);
      // 수렴 임계값에서 정확히 타겟으로 스냅 → 조립复原이 정확한 조립 위치로 복원
      // (저 FPS에서도 ~1초 내 정확히 복원 보장)
      if (Math.abs(this.explodeProgress - target) < 0.01) this.explodeProgress = target;
    }

    // 크랭크축 회전
    this.crankshaft.update();

    // 피스톤/연결봉/밸브/캠축 갱신
    for (const p of this.pistons) p.update();
    for (const r of this.rods) r.update();
    for (const v of this.valveAssemblies) v.update();
    for (const c of this.camshafts) c.update();

    // 연소 효과
    this.combustionEffect.update();

    // 엔진 사운드 (크랭크각 동기화)
    this.engineSound.update();

    // 폭발도 오프셋 적용
    for (const [obj, offset] of this.explodeOffsets) {
      const base = this.basePositions.get(obj);
      if (base) {
        // 정적 부품: position = base + offset * progress (매 프레임 재설정, 누적 방지)
        obj.position.copy(base).addScaledVector(offset, this.explodeProgress);
      } else {
        // 동적 부품(피스톤/연결봉): update()가 위치를 설정한 뒤 오프셋을 더한다.
        obj.position.addScaledVector(offset, this.explodeProgress);
      }
    }
  }

  /** 현재 FPS */
  getFps(): number { return this.fps; }

  /** 매 프레임 콜백 등록 (HUD 갱신 등) */
  addFrameListener(cb: () => void): void { this.frameListeners.push(cb); }

  blockGroupRef(): THREE.Group { return this.engineBlock.group; }
  headGroupRef(): THREE.Group { return this.engineBlock.headGroup; }
  crankGroupRef(): THREE.Group { return this.crankshaft.group; }

  /** 블록 불투명도 직접 설정 */
  engineBlockSetOpacity(v: number): void { this.engineBlock.setOpacity(v); }

  cameraControllerRef(): CameraController { return this.cameraController; }
  engineSoundRef(): EngineSound { return this.engineSound; }

  /** 렌더 캔버스 참조 (스크린샷/녹화용) */
  canvasRef(): HTMLCanvasElement | null {
    return this.sceneManager.renderer.domElement;
  }

  // ─────────────── 뷰 제어 API (EngineControls에서 호출) ───────────────

  setExploded(on: boolean): void { this.exploded = on; }
  isExploded(): boolean { return this.exploded; }

  setXray(on: boolean): void {
    this.engineBlock.setXray(on);
  }

  setSectionView(on: boolean): void {
    // 실제 기하학적 클리핑 (섹션 뷰): z > 0 영역 절단
    this.engineBlock.applyClipping(on ? this.sectionPlane : null);
  }

  setCylinderFocus(id: number | null): void {
    for (let i = 0; i < this.pistons.length; i++) {
      const cyl = this.state.cylinders[i];
      if (id === null) {
        this.pistons[i].setHighlight(false);
        this.rods[i].setHighlight(false);
        this.pistons[i].setOpacity(1);
        this.rods[i].setOpacity(1);
      } else if (cyl.id === id) {
        this.pistons[i].setHighlight(true);
        this.rods[i].setHighlight(true);
        this.pistons[i].setOpacity(1);
        this.rods[i].setOpacity(1);
      } else {
        this.pistons[i].setHighlight(false);
        this.rods[i].setHighlight(false);
        this.pistons[i].setOpacity(0.3);
        this.rods[i].setOpacity(0.3);
      }
    }
  }

  setCombustionVisible(on: boolean): void { this.combustionEffect.setVisible(on); }

  setPartVisible(group: THREE.Group, visible: boolean): void { group.visible = visible; }

  /** 카메라 프리셋 전환 */
  setCameraPreset(preset: CameraPreset): void { this.cameraController.applyPreset(preset, true); }

  /** 실린더 추적 모드 */
  setTrackingCylinder(id: number | null): void { this.cameraController.setTrackingCylinder(id); }

  dispose(): void {
    this.stop();
    for (const p of this.pistons) p.dispose();
    for (const r of this.rods) r.dispose();
    this.combustionEffect.dispose();
    this.engineSound.dispose();
    this.mats.dispose();
    this.geos.dispose();
    this.cameraController.dispose();
    this.sceneManager.dispose();
  }
}