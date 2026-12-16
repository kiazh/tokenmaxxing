/**
 * components/EngineBlock.ts
 *
 * SPEC §4.A: 엔진 블록 — 알루미늄 합금 재질, 양쪽 실린더 뱅크 45도 기울기,
 * 8개 실린더 보어, 실린더 헤드, 크랭크케이스, 오일팬, 밸브커버,
 * 흡기 매니폴드, 배기 매니폴드.
 *
 * 내부 부품을 가리지 않도록 투명도 조절 및 절개(Cutaway) 표현을 지원한다.
 */

import * as THREE from 'three';
import { ENGINE_GEOMETRY, getCylinderAxis } from '../core/EngineKinematics';

export interface EngineBlockOptions {
  /** 실린더 헤드 표시 여부 */
  showHead: boolean;
  /** 블록 투명도 (0~1) */
  opacity: number;
  /** X-ray 모드 (블록 반투명, 내부 불투명) */
  xray: boolean;
  /** 절개(Section) 모드 — 실제 기하 절개 사용 */
  section: boolean;
  /** 절개 평면 (Y-Z 평면, x=0 기준) */
  sectionPlaneX: number;
}

/**
 * 엔진 블록 그룹 생성.
 * 모든 내부 부품은 별도 Object3D로 분리되어 이 그룹에 포함된다.
 */
export class EngineBlock {
  readonly group: THREE.Group;

  private blockMeshes: THREE.Mesh[] = [];
  private headMeshes: THREE.Mesh[] = [];
  private crankcaseMeshes: THREE.Mesh[] = [];
  private oilPanMeshes: THREE.Mesh[] = [];
  private valveCoverMeshes: THREE.Mesh[] = [];
  private intakeManifoldMeshes: THREE.Mesh[] = [];
  private exhaustManifoldMeshes: THREE.Mesh[] = [];

  /** 절개 plane (Three.js clipping planes) */
  private clippingPlane: THREE.Plane;

  /** 재질 공유 — 성능 최적화 (SPEC §11) */
  private sharedMaterials: Map<string, THREE.Material> = new Map();

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'EngineBlockGroup';

    this.clippingPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);

    this.build();
  }

  /**
   * 재질 캐싱 — 동일 재질은 1개만 생성 (SPEC §11: 재질 및 Geometry 공유)
   */
  private getMaterial(key: string, params: THREE.MeshStandardMaterialParameters): THREE.Material {
    if (!this.sharedMaterials.has(key)) {
      const mat = new THREE.MeshStandardMaterial(params);
      this.sharedMaterials.set(key, mat);
    }
    return this.sharedMaterials.get(key)!;
  }

  /**
   * 실린더 보어(원통) 생성 — 프로시저럴 모델링 (SPEC §2: 외부 3D 모델 없이)
   */
  private createCylinderBore(radius: number, height: number, segments = 32): THREE.CylinderGeometry {
    return new THREE.CylinderGeometry(radius, radius, height, segments);
  }

  /**
   * 블록 본체 — V형 실린더 뱅크 45도 기울기 구조
   */
  private buildBlockBody(): void {
    const bankAngle = ENGINE_GEOMETRY.bankAngleDeg; // 45°
    const halfBank = bankAngle / 2;

    // 엔진 길이축(x) 기준: 각 뱅크는 ±(90-bankAngle/2) = ±45°...
    // SPEC: "양쪽 실린더 뱅크 45도 기울기" — V형 각도 90°, 뱅크당 45°
    const bankAxisL = new THREE.Vector3(Math.cos((halfBank * Math.PI) / 180), Math.sin((halfBank * Math.PI) / 180), 0);
    const bankAxisR = new THREE.Vector3(Math.cos((halfBank * Math.PI) / 180), -Math.sin((halfBank * Math.PI) / 180), 0);

    // 각 뱅크: 4개 실린더 보어 (bore = ENGINE_GEOMETRY.bore)
    const boreRadius = ENGINE_GEOMETRY.bore / 2; // 43mm 반경
    const blockHeight = 120; // mm

    for (let bank = 0; bank < 2; bank++) {
      const axis = bank === 0 ? bankAxisL : bankAxisR;
      const bankGroup = new THREE.Group();
      bankGroup.name = `Bank${bank === 0 ? 'Left' : 'Right'}`;

      // 뱅크 블록 본체 (BoxGeometry — 프로시저럴)
      const bankBody = new THREE.Mesh(
        new THREE.BoxGeometry(240, blockHeight, 100),
        this.getMaterial('blockAluminum', { color: 0xb8bcc4, metalness: 0.9, roughness: 0.35 })
      );
      bankBody.position.set(0, 0, 0);
      bankGroup.add(bankBody);
      this.blockMeshes.push(bankBody);

      // 실린더 보어 (각 뱅크 4개 — x 오프셋)
      for (let i = 0; i < 4; i++) {
        const cylX = -120 + i * 80; // -120, -40, 40, 120 (mm)
        const bore = new THREE.Mesh(
          this.createCylinderBore(boreRadius, blockHeight + 20),
          this.getMaterial('bore', { color: 0x8a8f98, metalness: 0.85, roughness: 0.3 })
        );
        bore.position.set(cylX, 0, 0);
        bankGroup.add(bore);
        this.blockMeshes.push(bore);
      }

      // 뱅크 기울기: V형 — 각 뱅크는 엔진 길이축에 대해 ±45°
      bankGroup.rotation.z = bank === 0 ? (halfBank * Math.PI) / 180 : -(halfBank * Math.PI) / 180;
      bankGroup.position.set(0, 60, 0); // 크랭크케이스 위

      this.group.add(bankGroup);
    }
  }

  /**
   * 실린더 헤드 — 각 뱅크 위, 밸브 커버 구조
   */
  private buildHeads(): void {
    for (let bank = 0; bank < 2; bank++) {
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(240, 30, 100),
        this.getMaterial('head', { color: 0xa8acb4, metalness: 0.9, roughness: 0.4 })
      );
      head.position.set(0, 130, 0);
      head.name = `Head${bank}`;
      this.headMeshes.push(head);
    }
  }

  /**
   * 크랭크케이스 — V8 크랭크샤프트 지지부
   */
  private buildCrankcase(): void {
    const crankcase = new THREE.Mesh(
      new THREE.BoxGeometry(260, 60, 110),
      this.getMaterial('crankcase', { color: 0x9aa0a8, metalness: 0.9, roughness: 0.4 })
    );
    crankcase.position.set(0, -30, 0);
    crankcase.name = 'Crankcase';
    this.crankcaseMeshes.push(crankcase);
    this.group.add(crankcase);
  }

  /**
   * 오일팬 — 하단 oil pan
   */
  private buildOilPan(): void {
    const oilPan = new THREE.Mesh(
      new THREE.BoxGeometry(260, 30, 110),
      this.getMaterial('oilpan', { color: 0x8f949c, metalness: 0.85, roughness: 0.45 })
    );
    oilPan.position.set(0, -75, 0);
    oilPan.name = 'OilPan';
    this.oilPanMeshes.push(oilPan);
    this.group.add(oilPan);
  }

  /**
   * 밸브커버 — 각 뱅크 위 (캠샤프트 지지부)
   */
  private buildValveCovers(): void {
    for (let bank = 0; bank < 2; bank++) {
      const cover = new THREE.Mesh(
        new THREE.BoxGeometry(240, 25, 90),
        this.getMaterial('valveCover', { color: 0xb0b4bc, metalness: 0.85, roughness: 0.4 })
      );
      cover.position.set(0, 160, 0);
      cover.name = `ValveCover${bank}`;
      this.valveCoverMeshes.push(cover);
    }
  }

  /**
   * 흡기 매니폴드 — V형 사이 중앙 (SPEC: 흡기 매니폴드)
   */
  private buildIntakeManifold(): void {
    const plenum = new THREE.Mesh(
      new THREE.BoxGeometry(200, 40, 60),
      this.getMaterial('intake', { color: 0x9ca2aa, metalness: 0.8, roughness: 0.5 })
    );
    plenum.position.set(0, 100, -70);
    plenum.name = 'IntakePlenum';
    this.intakeManifoldMeshes.push(plenum);

    // 러너 (각 뱅크 4개 — 프로시저럴 튜브)
    for (let bank = 0; bank < 2; bank++) {
      for (let i = 0; i < 4; i++) {
        const runner = new THREE.Mesh(
          new THREE.CylinderGeometry(12, 12, 60, 16),
          this.getMaterial('runner', { color: 0x8f949c, metalness: 0.8, roughness: 0.5 })
        );
        runner.position.set(-120 + i * 80, 100, -40);
        runner.rotation.x = Math.PI / 2;
        runner.name = `Runner${bank}-${i}`;
        this.intakeManifoldMeshes.push(runner);
      }
    }

    this.group.add(...this.intakeManifoldMeshes);
  }

  /**
   * 배기 매니폴드 — V형 사이 (SPEC: 배기 매니폴드)
   */
  private buildExhaustManifold(): void {
    const collector = new THREE.Mesh(
      new THREE.CylinderGeometry(30, 30, 120, 24),
      this.getMaterial('exhaust', { color: 0x7f848c, metalness: 0.7, roughness: 0.6 })
    );
    collector.position.set(0, 100, 70);
    collector.rotation.x = Math.PI / 2;
    collector.name = 'ExhaustCollector';
    this.exhaustManifoldMeshes.push(collector);

    // 헤더 (각 뱅크 4개)
    for (let bank = 0; bank < 2; bank++) {
      for (let i = 0; i < 4; i++) {
        const header = new THREE.Mesh(
          new THREE.CylinderGeometry(10, 10, 50, 16),
          this.getMaterial('header', { color: 0x7f848c, metalness: 0.7, roughness: 0.6 })
        );
        header.position.set(-120 + i * 80, 100, 45);
        header.rotation.x = Math.PI / 2;
        header.name = `Header${bank}-${i}`;
        this.exhaustManifoldMeshes.push(header);
      }
    }

    this.group.add(...this.exhaustManifoldMeshes);
  }

  /** 전체 블록 구성 */
  private build(): void {
    this.buildBlockBody();
    this.buildHeads();
    this.buildCrankcase();
    this.buildOilPan();
    this.buildValveCovers();
    this.buildIntakeManifold();
    this.buildExhaustManifold();

    // 절개 plane 초기화 (Section View — SPEC §8 고급 기능)
    this.applyClipping(false);
  }

  /**
   * 절개(Section) 적용 — 실제 기하 절개 (SPEC §8: "단순히 부품을 숨기는 기능과 구분")
   */
  applyClipping(enabled: boolean, planeX = 0): void {
    this.clippingPlane.constant = planeX;
    const planes = enabled ? [this.clippingPlane] : [];
    for (const mesh of [...this.blockMeshes, ...this.headMeshes, ...this.crankcaseMeshes, ...this.oilPanMeshes, ...this.valveCoverMeshes]) {
      (mesh.material as THREE.Material).clippingPlanes = planes;
      (mesh.material as THREE.Material).clipShadows = enabled;
    }
  }

  /**
   * 표시 옵션 업데이트 (SPEC §8: 모델 표시 옵션)
   */
  updateOptions(opts: EngineBlockOptions): void {
    // 헤드 표시/숨김
    for (const head of this.headMeshes) head.visible = opts.showHead;

    // 투명도 — X-ray 모드 시 블록 반투명
    const opacity = opts.xray ? Math.min(0.25, opts.opacity) : opts.opacity;
    for (const mesh of [...this.blockMeshes, ...this.headMeshes, ...this.crankcaseMeshes, ...this.oilPanMeshes, ...this.valveCoverMeshes]) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.transparent = opacity < 1;
      mat.opacity = opacity;
      mat.depthWrite = opacity >= 0.99;
    }

    // 절개
    this.applyClipping(opts.section, opts.sectionPlaneX);
  }

  /** 재질 정리 (Geometry 재생성 금지 — SPEC §11) */
  dispose(): void {
    for (const mat of this.sharedMaterials.values()) mat.dispose();
    this.sharedMaterials.clear();
  }
}
