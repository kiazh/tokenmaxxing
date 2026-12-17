import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EngineSimulation, EngineStateSnapshot } from '../core/EngineSimulation';
import { EngineMaterials } from '../components/Materials';
import { EngineBlock } from '../components/EngineBlock';
import { Piston } from '../components/Piston';
import { ConnectingRod } from '../components/ConnectingRod';
import { Crankshaft } from '../components/Crankshaft';
import { Camshaft } from '../components/Camshaft';
import { ValveAssembly } from '../components/ValveAssembly';
import { CombustionEffect } from '../effects/CombustionEffect';

/**
 * 씬 관리: 렌더러, 조명, 카메라, 모든 엔진 부품 생성/관리.
 * ResizeObserver로 viewport handling.
 *
 * 엔진 부품은 engineRoot 그룹 아래에 배치 (공유 engine state 사용).
 * 매 프레임: EngineStateSnapshot -> 각 부품에 kinematics 결과 적용.
 */
export class SceneManager {
  readonly scene: THREE.Scene;
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly engineRoot: THREE.Group;

  readonly materials: EngineMaterials;
  readonly block: EngineBlock;
  readonly pistons: Map<number, Piston> = new Map();
  readonly rods: Map<number, ConnectingRod> = new Map();
  readonly crankshaft: Crankshaft;
  readonly camshafts: Map<'L' | 'R', Camshaft> = new Map();
  readonly valveAssemblies: Map<number, ValveAssembly> = new Map();
  readonly combustionEffect: CombustionEffect;

  private readonly resizeObserver: ResizeObserver;
  private readonly canvas: HTMLCanvasElement;
  private envTexture: THREE.Texture | null = null;

  constructor(
    private readonly simulation: EngineSimulation,
    container: HTMLElement,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    container.appendChild(this.canvas);

    // 렌더러 (GPU 가속, 그림자, 안티에일리어싱)
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      // preserveDrawingBuffer: 스크린샷/픽셀 읽기 reliable (확성 기능 지원)
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    // 씬
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0d12);
    this.scene.fog = new THREE.Fog(0x0b0d12, 3, 12);

    // 환경 맵 (PBR 메탈릭 재질 IBL reflections — RoomEnvironment)
    // metalness 0.8~0.95인 머티리얼은 환경 맵이 없으면 어둡게 렌더링됨 -> 해결.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmrem.dispose();

    // 카메라 (원근, OrbitControls는 CameraController에서)
    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.01, 100);
    this.camera.position.set(1.2, 0.8, 1.2);
    this.camera.lookAt(0, 0.1, 0);

    // 조명 (ambient + studio lighting)
    const ambient = new THREE.AmbientLight(0xffffff, 0.35);
    this.scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xddeeff, 0x202020, 0.4);
    this.scene.add(hemi);

    // 주 조명 (directional, 그림자)
    const dir = new THREE.DirectionalLight(0xffffff, 1.2);
    dir.position.set(2, 3, 2);
    dir.castShadow = true;
    dir.shadow.mapSize.set(2048, 2048);
    dir.shadow.camera.near = 0.5;
    dir.shadow.camera.far = 10;
    dir.shadow.camera.left = -1.5;
    dir.shadow.camera.right = 1.5;
    dir.shadow.camera.top = 1.5;
    dir.shadow.camera.bottom = -1.5;
    this.scene.add(dir);

    // 보조 조명 (rim/fill, soft highlights)
    const fill = new THREE.DirectionalLight(0x8899bb, 0.4);
    fill.position.set(-2, 1, -1);
    this.scene.add(fill);

    // 바닥 (시각적 — 그림자 받음)
    const groundGeo = new THREE.PlaneGeometry(3, 3);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.9 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.15;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // 엔진 부품 생성
    this.materials = new EngineMaterials();
    this.engineRoot = new THREE.Group();
    this.engineRoot.name = 'EngineRoot';
    this.scene.add(this.engineRoot);

    // 엔진 블록
    this.block = new EngineBlock(this.materials);
    this.engineRoot.add(this.block.group);

    // 크랭크 shaft
    this.crankshaft = new Crankshaft(this.materials);
    this.engineRoot.add(this.crankshaft.group);

    // 캠 shaft (뱅크당 1개)
    this.camshafts.set('L', new Camshaft('L', this.materials));
    this.camshafts.set('R', new Camshaft('R', this.materials));
    this.camshafts.forEach((c) => this.engineRoot.add(c.group));

    // 피스톤/커맨드 로브/밸브 (8개 실린더)
    this.simulation.getCylinders().forEach((cyl) => {
      const piston = new Piston(cyl, this.materials);
      this.pistons.set(cyl.number, piston);
      this.engineRoot.add(piston.group);

      const rod = new ConnectingRod(cyl, this.materials);
      this.rods.set(cyl.number, rod);
      this.engineRoot.add(rod.group);

      const valve = new ValveAssembly(cyl, this.materials);
      this.valveAssemblies.set(cyl.number, valve);
      this.engineRoot.add(valve.group);
    });

    // 연소 효과
    this.combustionEffect = new CombustionEffect(this.simulation.getCylinders());
    this.engineRoot.add(this.combustionEffect.group);

    // ResizeObserver (viewport handling)
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    window.addEventListener('resize', this.onWindowResize);
  }

  private onWindowResize = (): void => {
    this.handleResize();
  };

  private handleResize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  /**
   * 엔진 상태 적용: 모든 부품에 kinematics 결과 적용.
   * @param snapshot EngineStateSnapshot (크랭크 각도 Single Source of Truth)
   */
  applyEngineState(snapshot: EngineStateSnapshot): void {
    // 크랭크 shaft 회전
    this.crankshaft.update(snapshot.crankAngleRad);

    // 캠 shaft 회전 (크랭크/2)
    const camAngleRad = (snapshot.camAngleDeg * Math.PI) / 180;
    this.camshafts.forEach((c) => c.update(camAngleRad));

    // 피스톤/커맨드 로브/밸브 (각 실린더)
    snapshot.pistonStates.forEach((ps, idx) => {
      const cylNumber = idx + 1; // 실린더 번호 (0-index -> 1-index)
      const piston = this.pistons.get(cylNumber);
      if (piston) piston.update(ps.axialPosition);

      const rod = this.rods.get(cylNumber);
      if (rod) {
        // 크랭크핀 중심: kinematics에서 계산 (snapshot.pistonStates에는 없음 -> 재계산 필요)
        // Hmm — let me reconsider: rod needs crankPinCenter. Let me compute it here.
        const cyl = this.simulation.getCylinders()[idx];
        const q = this.simulation.kinematics.getCrankPinCenter(cyl.crankPinIndex, snapshot.crankAngleRad);
        rod.update(q, ps.pinCenter);
      }

      const valve = this.valveAssemblies.get(cylNumber);
      if (valve) {
        const cycleState = snapshot.cycleStates[idx];
        valve.update(cycleState.intakeValve.lift, cycleState.exhaustValve.lift);
      }
    });

    // 연소 효과 (스톤별)
    this.combustionEffect.applyAllStates(
      snapshot.cycleStates.map((cs) => ({ cylinder: cs.cylinder, stroke: cs.stroke })),
    );
  }

  /** Exploded View 조립 기준 Y 위치 저장 (group -> assembledY). */
  private readonly explodedAssembledYs: Map<THREE.Group, number> = new Map();

  /**
   * Exploded View: 부품별 자기 축 방향으로 분리 (smooth animation).
   * 조립 시에는 정확히 원래 위치(조립 기준)로 복귀. idempotent.
   * @param active true = 분해, false = 조립
   */
  applyExplodedView(active: boolean): void {
    const b = this.block;
    const parts: Array<{ group: THREE.Group; offset: number }> = [
      { group: b.block, offset: 0.12 },
      { group: b.cylinderHeadsL, offset: 0.22 },
      { group: b.cylinderHeadsR, offset: 0.22 },
      { group: b.valveCoversL, offset: 0.32 },
      { group: b.valveCoversR, offset: 0.32 },
      { group: b.oilPan, offset: -0.12 },
      { group: b.crankcase, offset: -0.06 },
    ];
    parts.forEach(({ group, offset }) => {
      // 조립 기준 Y 저장 (최초 1회) — 이후 매 호출 idempotent.
      if (!this.explodedAssembledYs.has(group)) {
        this.explodedAssembledYs.set(group, group.position.y);
      }
      const assembledY = this.explodedAssembledYs.get(group)!;
      group.position.y = active ? assembledY + offset : assembledY;
    });
  }

  /**
   * Section View: 엔진 단면 (clipping plane).
   * @param active true = clipping 적용, false = 제거
   */
  applySectionView(active: boolean): void {
    // clipping plane: X=0 평면 (엔진 좌/우 단면) — 실제 기하학 clipping.
    const clipPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
    if (active) {
      this.renderer.clippingPlanes = [clipPlane];
      this.renderer.localClippingEnabled = true;
    } else {
      this.renderer.clippingPlanes = [];
      this.renderer.localClippingEnabled = false;
    }
  }

  /**
   * Cylinder Focus: 해당 실린더 피스톤/로브 하이라이트, 나머지 반투명.
   * @param cylNumber 실린더 번호 (1..8) 또는 null (해제)
   */
  applyCylinderFocus(cylNumber: number | null): void {
    if (cylNumber === null) {
      // 해제: 모든 부품 기본 상태
      this.pistons.forEach((p) => p.group.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          (o.material as THREE.Material).opacity = 1;
          (o.material as THREE.Material).transparent = false;
        }
      }));
      return;
    }
    // 포커스: 해당 실린더 불투명, 나머지 반투명
    this.pistons.forEach((p, n) => {
      const focused = n === cylNumber;
      p.group.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const mat = o.material as THREE.Material;
          mat.transparent = !focused;
          mat.opacity = focused ? 1 : 0.35;
        }
      });
    });
  }

  /**
   * 블록 opacity 설정 (X-ray/투명 제어).
   * @param opacity 0..1
   */
  setBlockOpacity(opacity: number): void {
    this.block.setOpacity(opacity);
  }

  /** 렌더링 */
  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.onWindowResize);
    this.envTexture?.dispose();
    this.materials.dispose();
    this.combustionEffect.dispose();
    this.renderer.dispose();
  }
}