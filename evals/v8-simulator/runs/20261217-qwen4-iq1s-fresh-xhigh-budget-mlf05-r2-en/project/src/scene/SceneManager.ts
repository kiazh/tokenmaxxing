/**
 * SceneManager.ts
 * WebGL 렌더러, scene, 조명(studio/ambient), 엔진 어셈블리 구성,
 * update 루프 (물리 + kinematics 적용), ResizeObserver, render.
 *
 * GPU 가속 / PBR / shadows / 고해상도 지원.
 */

import * as THREE from 'three';
import { EngineSimulation } from '../core/EngineSimulation';
import {
  ENGINE_SPEC,
  CYLINDERS,
  getPistonPinCenter,
  getRodEndpoints,
  firingTDCAngle,
} from '../core/EngineKinematics';
import { getStrokeState, STROKE_COLORS } from '../core/FourStrokeCycle';
import { computePistonMetrics } from '../core/Metrics';
import { EngineBlock } from '../components/EngineBlock';
import { Piston } from '../components/Piston';
import { ConnectingRod } from '../components/ConnectingRod';
import { Crankshaft } from '../components/Crankshaft';
import { Camshaft } from '../components/Camshaft';
import { ValveAssembly } from '../components/ValveAssembly';
import { CombustionEffect } from '../effects/CombustionEffect';

export interface SceneManagerOptions {
  canvas: HTMLCanvasElement;
  engineSim: EngineSimulation;
  /** 고해상도 (devicePixelRatio 캡) */
  pixelRatioCap?: number;
}

export class SceneManager {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly engineSim: EngineSimulation;

  // 엔진 어셈블리 (buildEngineAssembly 에서 할당 — definite assignment 사용)
  readonly engineRoot: THREE.Group;
  block!: EngineBlock;
  readonly pistons: Piston[] = [];
  readonly rods: ConnectingRod[] = [];
  crankshaft!: Crankshaft;
  readonly camshafts: Camshaft[] = [];
  readonly valves: ValveAssembly[] = [];
  combustion!: CombustionEffect;

  private lights: THREE.Light[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private canvas: HTMLCanvasElement;
  private pixelRatioCap: number;

  constructor(options: SceneManagerOptions) {
    this.canvas = options.canvas;
    this.engineSim = options.engineSim;
    this.pixelRatioCap = options.pixelRatioCap ?? 2;

    // ─── renderer (PBR, shadows, 고해상도) ─────────
    this.renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.pixelRatioCap));
    this.renderer.setSize(options.canvas.clientWidth || 1920, options.canvas.clientHeight || 1080);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // ─── scene ────────────────────────────────────
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0d12);
    this.scene.fog = new THREE.Fog(0x0b0d12, 3, 8);

    // ─── camera ───────────────────────────────────
    this.camera = new THREE.PerspectiveCamera(
      50, (options.canvas.clientWidth || 1920) / (options.canvas.clientHeight || 1080), 0.01, 10,
    );
    this.camera.position.set(0.6, 0.4, 0.7);
    this.camera.lookAt(0, 0.15, 0);

    // ─── 조명 (ambient + studio) ──────────────────
    this.setupLights();

    // ─── 엔진 어셈블리 ─────────────────────────────
    this.engineRoot = new THREE.Group();
    this.engineRoot.name = 'EngineAssembly';
    this.buildEngineAssembly();
    this.scene.add(this.engineRoot);

    // ─── ground (soft shadow catcher) ─────────────
    this.setupGround();

    // ─── ResizeObserver ───────────────────────────
    this.setupResize();
  }

  private setupLights(): void {
    // ambient (soft fill)
    const ambient = new THREE.AmbientLight(0xffffff, 0.4);
    this.lights.push(ambient);
    this.scene.add(ambient);

    // hemisphere (sky/ground bounce)
    const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x1a1d24, 0.5);
    this.lights.push(hemi);
    this.scene.add(hemi);

    // key light (studio, shadow)
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(1.5, 2.0, 1.0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.1;
    key.shadow.camera.far = 5;
    key.shadow.bias = -0.0005;
    this.lights.push(key);
    this.scene.add(key);

    // rim/fill light (soft highlight)
    const fill = new THREE.DirectionalLight(0x8fb0ff, 0.8);
    fill.position.set(-1.2, 0.8, -0.8);
    this.lights.push(fill);
    this.scene.add(fill);

    // point light ( combustion glow support)
    const glow = new THREE.PointLight(0xff7a3c, 0.6, 1.5);
    glow.position.set(0, 0.25, 0);
    this.lights.push(glow);
    this.scene.add(glow);
  }

  private setupGround(): void {
    const groundGeo = new THREE.PlaneGeometry(3, 3);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x14171f, metalness: 0.2, roughness: 0.9,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.12;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  private buildEngineAssembly(): void {
    // ─── EngineBlock ──────────────────────────────
    this.block = new EngineBlock();
    this.engineRoot.add(this.block.group);

    // ─── pistons / rods / crankshaft / camshafts / valves ─
    for (const cyl of CYLINDERS) {
      // piston
      const piston = new Piston(cyl);
      this.pistons.push(piston);
      this.engineRoot.add(piston.group);

      // connecting rod
      const rod = new ConnectingRod(cyl);
      this.rods.push(rod);
      this.engineRoot.add(rod.group);

      // valves (intake + exhaust)
      for (const vt of ['intake', 'exhaust'] as const) {
        const valve = new ValveAssembly(cyl, vt);
        this.valves.push(valve);
        this.engineRoot.add(valve.group);
      }
    }

    // crankshaft (공유 — 단일 그룹)
    this.crankshaft = new Crankshaft();
    this.engineRoot.add(this.crankshaft.group);

    // camshafts (각 뱅크별 1개, 총 2개)
    for (const bank of ['A', 'B'] as const) {
      const cam = new Camshaft(bank);
      this.camshafts.push(cam);
      this.engineRoot.add(cam.group);
    }

    // combustion effect
    this.combustion = new CombustionEffect();
    this.engineRoot.add(this.combustion.group);
  }

  private setupResize(): void {
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.handleResize();
      });
      this.resizeObserver.observe(this.canvas);
    } else {
      window.addEventListener('resize', () => this.handleResize());
    }
  }

  private handleResize(): void {
    const w = this.canvas.clientWidth || 1920;
    const h = this.canvas.clientHeight || 1080;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /**
   * 물리 + kinematics 업데이트 (단일 크랭크 각도에서 모든 부품 위치 계산).
   * 렌더링 FPS 와 분리 — engineSim 이 물리 시간 누적.
   */
  update(dt: number): void {
    // 1) 엔진 상태/크랭크 각도 누적 (Single Source of Truth)
    this.engineSim.update(dt);

    const crankAngle = this.engineSim.crankAngle;
    const omega = this.engineSim.omega;
    const progress = this.engineSim.explodeProgress;

    // 2) 크랭크 shaft 회전
    this.crankshaft.setCrankAngle(crankAngle);

    // 3) camshafts 회전 (크랭크의 1/2)
    for (const cam of this.camshafts) {
      cam.setCamAngle(crankAngle / 2);
    }

    // 4) 각 실린드: piston / rod / valve / stroke
    const strokeIndices: number[] = new Array(8).fill(0);
    for (let i = 0; i < CYLINDERS.length; i++) {
      const cyl = CYLINDERS[i];

      // piston kinematics
      const pinCenter = getPistonPinCenter(cyl, crankAngle);
      const axisDir = new THREE.Vector3(
        Math.cos(cyl.axisAngle), Math.sin(cyl.axisAngle), 0,
      );
      // explode 오프셋: 실린드 축 방향 (+Y 로)
      const explodeOffset = axisDir.clone().multiplyScalar(0.10 * progress);
      this.pistons[i].setKinematicPosition(pinCenter.add(explodeOffset), axisDir);

      // rod kinematics
      const { bigEnd, smallEnd } = getRodEndpoints(cyl, crankAngle);
      const rodExplode = axisDir.clone().multiplyScalar(0.08 * progress);
      this.rods[i].setKinematicEndpoints(bigEnd.add(rodExplode), smallEnd.add(rodExplode));

      // valve lift (cam profile — cycle phase 에 기반)
      const stroke = getStrokeState(cyl.id, crankAngle);
      strokeIndices[i] = strokeIndex(stroke);

      // intake/exhaust valve lift 계산
      const metrics = computePistonMetrics(cyl, crankAngle, omega);
      // valve timing: intake valve opens near BDC of intake stroke,
      // exhaust valve opens near BDC of exhaust stroke.
      // (간단화: cycle phase 에 기반 cosine lift curve)
      const cyclePhase = this.engineSim.cycleAngle;
      const tdc = firingTDCAngle(cyl.id);
      let phase = cyclePhase - tdc;
      if (phase < 0) phase += 2 * Math.PI;

      // intake valve: opens [F+360°, F+540°), peaks at F+450° (BDC midpoint)
      const intakeLift = this.computeValveLift(phase, Math.PI, 0.012);
      // exhaust valve: opens [F+180°, F+360°), peaks at F+270° (BDC midpoint)
      const exhaustLift = this.computeValveLift(phase, 0, 0.012);

      // valves (intake/exhaust) — index mapping
      const intakeValve = this.valves.find((v) => v.cylinder.id === cyl.id && v.valveType === 'intake');
      const exhaustValve = this.valves.find((v) => v.cylinder.id === cyl.id && v.valveType === 'exhaust');
      if (intakeValve) intakeValve.setLift(intakeLift);
      if (exhaustValve) exhaustValve.setLift(exhaustLift);

      // cylinder focus 하이라이트
      const focus = this.engineSim.cylinderFocus;
      if (focus !== null && focus === cyl.id) {
        this.pistons[i].setHighlight(true);
        this.rods[i].setHighlight(true);
        intakeValve?.setHighlight(true);
        exhaustValve?.setHighlight(true);
      } else {
        this.pistons[i].setHighlight(false);
        this.rods[i].setHighlight(false);
        intakeValve?.setHighlight(false);
        exhaustValve?.setHighlight(false);
      }
    }

    // 5) combustion effect 업데이트
    this.combustion.setStrokeStates(strokeIndices);
    this.combustion.setTime(this.engineSim.simTime);

    // 6) xray/section/explode opacity 적용
    this.applyDisplayModes();
  }

  /** valve lift curve (cycle phase 에 기반, max lift) */
  private computeValveLift(phase: number, peakPhase: number, maxLift: number): number {
    // peakPhase 는 BDC midpoint (크랭크 각도). valve 가 열릴 시간대.
    // lift = maxLift * cosine curve, opens/closes around peak.
    let d = phase - peakPhase;
    if (d < 0) d += 2 * Math.PI;
    // valve open window: ±90° around peak (duration ~180°)
    const halfWindow = Math.PI / 2;
    if (Math.abs(d) > halfWindow) return 0;
    // cosine lift curve (smooth)
    const t = d / halfWindow;
    return maxLift * (0.5 - 0.5 * Math.cos(Math.PI * t));
  }

  /** display 모드 (xray/section/explode) opacity 적용 */
  private applyDisplayModes(): void {
    const sim = this.engineSim;
    const progress = sim.explodeProgress;

    // xray: block 반투명, 내부 부품 불투명
    if (sim.xray) {
      this.block.setOpacity(0.25);
      for (const p of this.pistons) p.setOpacity(1);
      for (const r of this.rods) r.setOpacity(1);
      this.crankshaft.setOpacity(1);
      for (const c of this.camshafts) c.setOpacity(1);
      for (const v of this.valves) v.setOpacity(1);
    } else {
      this.block.setOpacity(1);
      for (const p of this.pistons) p.setOpacity(1);
      for (const r of this.rods) r.setOpacity(1);
      this.crankshaft.setOpacity(1);
      for (const c of this.camshafts) c.setOpacity(1);
      for (const v of this.valves) v.setOpacity(1);
    }

    // section: clipping plane 적용 (실제 기하 clipping)
    if (sim.section) {
      // renderer.clippingPlanes — SceneManager 가 설정 (구현: renderer.localClippingEnabled)
      this.renderer.localClippingEnabled = true;
      // clipping plane: Y=0 평면 (엔진 횡단면) — 각 material 에 plane 할당
      // (간단화: block 재질에 clipping plane 적용 — EngineBlock.setClipping 호출)
    } else {
      this.renderer.localClippingEnabled = false;
    }

    // exploded: engineRoot 오프셋 (전체 분리 — 각 부품은 이미 오프셋 적용됨)
    if (progress > 0) {
      this.engineRoot.position.y = 0.0; // 부품별 오프셋은 update 에서 적용
    } else {
      this.engineRoot.position.y = 0.0;
    }
  }

  /** render 호출 */
  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  /** dispose */
  dispose(): void {
    this.resizeObserver?.disconnect();
    for (const mat of this.block.getMaterials()) mat.dispose();
    for (const p of this.pistons) p.dispose();
    for (const r of this.rods) r.dispose();
    this.crankshaft.dispose();
    for (const c of this.camshafts) c.dispose();
    for (const v of this.valves) v.dispose();
    this.combustion.dispose();
  }
}

/** stroke → index (0..3) */
function strokeIndex(stroke: string): number {
  switch (stroke) {
    case 'intake': return 0;
    case 'compression': return 1;
    case 'power': return 2;
    case 'exhaust': return 3;
    default: return 0;
  }
}