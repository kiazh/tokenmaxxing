import * as THREE from 'three';
import { EngineSimulation } from '../core/EngineSimulation';
import { cylinderAxisUnit } from '../core/EngineParams';
import { EngineBlock } from '../components/EngineBlock';
import { Piston } from '../components/Piston';
import { ConnectingRod } from '../components/ConnectingRod';
import { Crankshaft } from '../components/Crankshaft';
import { Camshaft } from '../components/Camshaft';
import { ValveAssembly } from '../components/ValveAssembly';
import { CombustionEffect } from '../effects/CombustionEffect';

/**
 * SceneManager — 렌더링 scene 관리.
 *
 * - Scene, camera, lighting setup.
 * - Engine parts assembly (EngineBlock, Piston, ConnectingRod, Crankshaft,
 *   Camshaft, ValveAssembly, CombustionEffect).
 * - Animation loop: 물리 스텝(EngineSimulation.stepPhysics) + 렌더링.
 * - ResizeObserver로 viewport resizing 처리.
 *
 * Spec §10 — "Objects share common engine state and use the engine's crank
 * rotation angle as the Single Source of Truth."
 * Spec §11 — "Handle viewport resizing with ResizeObserver."
 */
export class SceneManager {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;

  readonly simulation: EngineSimulation;
  readonly engineBlock: EngineBlock;
  readonly pistons: Piston[] = [];
  readonly rods: ConnectingRod[] = [];
  readonly crankshaft: Crankshaft;
  readonly camshafts: Camshaft[] = [];
  readonly valveAssembly: ValveAssembly;
  readonly combustionEffect: CombustionEffect;

  /** engine root group (모든 parts를 포함) */
  private engineRoot: THREE.Group;

  /** animation loop ID */
  private animationId = 0;
  /** 마지막 frame time (초) */
  private lastTime = 0;
  /** FPS 계산 */
  private fpsFrames = 0;
  private fpsLastTime = 0;
  /** 현재 FPS */
  private currentFps = 0;

  /** ResizeObserver 참조 */
  private resizeObserver: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement, simulation: EngineSimulation) {
    this.simulation = simulation;

    // ---------- Scene setup ----------
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0d12);
    this.scene.fog = new THREE.Fog(0x0b0d12, 2, 8);

    // ---------- Camera setup ----------
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.01, 10);
    this.camera.position.set(0.6, 0.4, 0.6);
    this.camera.lookAt(0, 0, 0);

    // ---------- Renderer setup ----------
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(canvas.clientWidth, canvas.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // ---------- Lighting setup (studio lighting) ----------
    this.setupLighting();

    // ---------- Engine parts assembly ----------
    this.engineRoot = new THREE.Group();
    this.engineRoot.name = 'EngineRoot';

    this.engineBlock = new EngineBlock(simulation.geometry);
    this.engineRoot.add(this.engineBlock.group);

    for (let i = 0; i < 8; i++) {
      const piston = new Piston(simulation.geometry);
      this.pistons.push(piston);
      this.engineRoot.add(piston.group);

      const rod = new ConnectingRod(simulation.geometry);
      this.rods.push(rod);
      this.engineRoot.add(rod.group);
    }

    this.crankshaft = new Crankshaft(simulation.geometry);
    this.engineRoot.add(this.crankshaft.group);

    for (let bank = 0; bank < 2; bank++) {
      const camshaft = new Camshaft(simulation.geometry, bank);
      this.camshafts.push(camshaft);
      this.engineRoot.add(camshaft.group);
    }

    this.valveAssembly = new ValveAssembly(simulation.geometry);
    this.engineRoot.add(this.valveAssembly.group);

    this.combustionEffect = new CombustionEffect(simulation.geometry);
    this.engineRoot.add(this.combustionEffect.group);

    this.scene.add(this.engineRoot);

    // ---------- ResizeObserver ----------
    this.setupResizeObserver(canvas);
  }

  /** Lighting setup — ambient + studio lighting + shadows */
  private setupLighting(): void {
    const ambient = new THREE.AmbientLight(0xffffff, 0.4);
    this.scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xb0c4de, 0x202020, 0.5);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
    keyLight.position.set(2, 3, 2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 0.1;
    keyLight.shadow.camera.far = 10;
    keyLight.shadow.camera.left = -1;
    keyLight.shadow.camera.right = 1;
    keyLight.shadow.camera.top = 1;
    keyLight.shadow.camera.bottom = -1;
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xb0c4de, 0.5);
    fillLight.position.set(-2, 1, -1);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x4fc3f7, 0.6);
    rimLight.position.set(0, 2, -2);
    this.scene.add(rimLight);
  }

  /** ResizeObserver setup */
  private setupResizeObserver(canvas: HTMLCanvasElement): void {
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const width = entry.contentRect.width;
          const height = entry.contentRect.height;
          if (width > 0 && height > 0) {
            this.camera.aspect = width / height;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(width, height);
          }
        }
      });
      this.resizeObserver.observe(canvas);
    }
  }

  /**
   * Animation loop — 물리 스텝 + 렌더링.
   */
  start(): void {
    this.lastTime = performance.now();
    this.fpsLastTime = this.lastTime;
    this.animate();
  }

  /**
   * Animation loop — 물리 스텝(EngineSimulation.stepPhysics) + 렌더링.
   */
  private animate(): void {
    const now = performance.now();
    const dt = (now - this.lastTime) / 1000;
    this.lastTime = now;

    // 물리 스텝 (고정 타임스텝 어큐뮬레이터)
    this.simulation.stepPhysics(dt);

    // 부품 업데이트 (운동학 결과 직접 적용)
    this.updateEngineParts();

    // 렌더링
    this.renderer.render(this.scene, this.camera);

    // FPS 계산 (렌더링 FPS와 분리)
    this.fpsFrames++;
    if (now - this.fpsLastTime >= 1000) {
      this.currentFps = this.fpsFrames / ((now - this.fpsLastTime) / 1000);
      this.fpsFrames = 0;
      this.fpsLastTime = now;
    }

    this.animationId = requestAnimationFrame(() => this.animate());
  }

  /**
   * 엔진 부품 업데이트 — 운동학 결과에 기반.
   */
  private updateEngineParts(): void {
    const theta = this.simulation.crankAngle;
    const crankAngleDeg = this.simulation.crankAngleDeg;

    // 크랭크 shaft 회전
    this.crankshaft.updateRotation(theta);

    // 캠 shaft 회전 (크랭크의 1/2)
    for (const camshaft of this.camshafts) {
      camshaft.updateRotation(theta);
    }

    // 피스턴/로브 업데이트 (운동학 결과 직접 적용)
    for (let cyl = 1; cyl <= 8; cyl++) {
      const idx = cyl - 1;
      const piston = this.pistons[idx];
      const rod = this.rods[idx];

      const kinematics = this.simulation.kinematics.computeCylinder(theta, idx);
      const pistonPinWorld = kinematics.pistonPin;
      const crankPinWorld = kinematics.crankPin;
      const rodDirection = kinematics.rodDirection;

      piston.updatePosition(pistonPinWorld, idx, this.simulation.geometry);
      rod.updatePosition(pistonPinWorld, crankPinWorld, rodDirection);
    }

    // 밸브 리프트 업데이트
    this.valveAssembly.updateLift((cyl, valveType) => this.simulation.valveLift(cyl, valveType));

    // 연소 이펙트 업데이트
    this.combustionEffect.update(
      (cyl) => this.simulation.strokeStates[cyl],
      crankAngleDeg,
    );
  }

  /**
   * 정지 (animation loop).
   */
  stop(): void {
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = 0;
    }
  }

  /**
   * 현재 FPS getter.
   */
  get fps(): number {
    return this.currentFps;
  }

  /**
   * 엔진 root visibility (전체 show/hide).
   */
  setEngineRootVisibility(visible: boolean): void {
    this.engineRoot.visible = visible;
  }

  /**
   * exploded view — 각 part를 smooth하게 분리.
   */
  setExplodedView(enabled: boolean): void {
    for (let i = 0; i < 8; i++) {
      const piston = this.pistons[i];
      const rod = this.rods[i];
      const offset = new THREE.Vector3().copy(cylinderAxisUnit(this.simulation.geometry, i)).multiplyScalar(enabled ? 0.15 : 0);
      piston.group.position.add(offset);
      rod.group.position.add(offset);
    }

    if (enabled) {
      this.crankshaft.group.position.z += 0.1;
    } else {
      this.crankshaft.group.position.z -= 0.1;
    }

    for (const camshaft of this.camshafts) {
      const offset = new THREE.Vector3().copy(cylinderAxisUnit(this.simulation.geometry, 0)).multiplyScalar(enabled ? 0.1 : 0);
      camshaft.group.position.add(offset);
    }

    const valveOffset = new THREE.Vector3().copy(cylinderAxisUnit(this.simulation.geometry, 0)).multiplyScalar(enabled ? 0.12 : 0);
    this.valveAssembly.group.position.add(valveOffset);

    const blockOffset = new THREE.Vector3(0, 0, enabled ? 0.1 : 0);
    this.engineBlock.group.position.add(blockOffset);
  }

  /**
   * cylinder focus — 특정 실린더 하이라이트, 나머지 parts 반투명.
   */
  setCylinderFocus(cylinderNumber: number | null): void {
    if (cylinderNumber === null) {
      for (const piston of this.pistons) piston.setHighlight(false);
      for (const rod of this.rods) rod.setHighlight(false);
      this.crankshaft.setHighlight(false);
      for (const camshaft of this.camshafts) camshaft.setHighlight(false);
      this.valveAssembly.setHighlight(false);
      this.engineBlock.setOpacity(1);
      return;
    }

    const idx = cylinderNumber - 1;

    this.pistons[idx].setHighlight(true);
    this.rods[idx].setHighlight(true);

    for (let i = 0; i < 8; i++) {
      if (i !== idx) {
        this.pistons[i].setOpacity(0.5);
        this.rods[i].setOpacity(0.5);
      }
    }

    this.crankshaft.setOpacity(0.6);
    for (const camshaft of this.camshafts) camshaft.setOpacity(0.6);
    this.valveAssembly.setOpacity(0.6);
    this.engineBlock.setOpacity(0.4);
  }

  /**
   * X-ray mode — 엔진 블록 반투명, 내부 moving parts 불투명.
   */
  setXrayMode(enabled: boolean): void {
    this.engineBlock.setOpacity(enabled ? 0.3 : 1);
    for (const piston of this.pistons) piston.setOpacity(1);
    for (const rod of this.rods) rod.setOpacity(1);
    this.crankshaft.setOpacity(1);
    for (const camshaft of this.camshafts) camshaft.setOpacity(1);
    this.valveAssembly.setOpacity(1);
  }

  /**
   * section view (cutaway) — engine cross-section.
   */
  setSectionView(enabled: boolean): void {
    if (enabled) {
      const clipPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
      this.renderer.clippingPlanes = [clipPlane];
      this.renderer.localClippingEnabled = true;
    } else {
      this.renderer.clippingPlanes = [];
      this.renderer.localClippingEnabled = false;
    }
  }

  /**
   * dispose — 모든 geometry/material 정리.
   */
  dispose(): void {
    this.stop();
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.engineBlock.dispose();
    for (const piston of this.pistons) piston.dispose();
    for (const rod of this.rods) rod.dispose();
    this.crankshaft.dispose();
    for (const camshaft of this.camshafts) camshaft.dispose();
    this.valveAssembly.dispose();
    this.combustionEffect.dispose();
  }
}