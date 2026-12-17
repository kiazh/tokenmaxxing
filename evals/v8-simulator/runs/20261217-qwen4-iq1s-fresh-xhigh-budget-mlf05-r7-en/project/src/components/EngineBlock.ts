/**
 * 엔진 블록 — aluminum alloy, V형 90° 구조.
 *
 * 양 뱅크 45° 기울기 / 8개 실린버 bore / cylinder heads /
 * crankcase / oil pan / valve covers / intake·egzhaust manifold.
 *
 * 외부 구조는 현실적으로 구성하되, opacity control / cutaway support.
 */

import * as THREE from 'three';
import { EngineMaterials, GeometryCache } from './Materials';

export interface EngineBlockOptions {
  /** 실린버 보어 지름 (mm) */
  boreDiameterMm: number;
  /** 뱅크 각도 (±45°) */
  bankAngleDeg: number;
  /** 실린버 Z 간격 (mm) */
  cylinderSpacingMm: number;
  /** 엔진 블록 길이 (mm) */
  blockLengthMm: number;
  /** 엔진 블록 두께 (mm) */
  blockThicknessMm: number;
}

/** 엔진 블록 Object3D 그룹 */
export class EngineBlock {
  readonly group: THREE.Group;
  private options: EngineBlockOptions;
  private materials: EngineMaterials;
  private geometryCache: GeometryCache;

  /** 크랭크 케이스 (하단, V형) */
  private crankcase: THREE.Mesh;
  /** 오일 팬 (크랭크 케이스 아래) */
  private oilPan: THREE.Mesh;
  /** 실린버 블록 (V형 — 두 뱅크) */
  private cylinderBanks: THREE.Mesh[] = [];
  /** cylinder heads (각 뱅크당 4개 — 단순화: 각 뱅크당 1개 head) */
  private cylinderHeads: THREE.Mesh[] = [];
  /** valve covers (각 뱅크 위) */
  private valveCovers: THREE.Mesh[] = [];
  /** intake manifold (상단 중앙) */
  private intakeManifold: THREE.Mesh;
  /** egzhaust manifold (양변, 하단에서 위로) */
  private exhaustManifolds: THREE.Mesh[] = [];

  constructor(
    options: EngineBlockOptions,
    materials: EngineMaterials,
    geometryCache: GeometryCache,
  ) {
    this.options = options;
    this.materials = materials;
    this.geometryCache = geometryCache;

    this.group = new THREE.Group();
    this.group.name = 'EngineBlock';

    const boreRadius = options.boreDiameterMm / 2;
    const bankAngleRad = (options.bankAngleDeg * Math.PI) / 180;
    const cylinderSpacing = options.cylinderSpacingMm;
    const blockLength = options.blockLengthMm;
    const blockThickness = options.blockThicknessMm;

    // 크랭크 케이스 (V형 — 하단, Z 축을 따라)
    this.crankcase = new THREE.Mesh(
      geometryCache.box,
      materials.aluminum,
    );
    this.crankcase.scale.set(blockThickness * 2.5, blockThickness * 1.5, blockLength);
    this.crankcase.position.y = -blockThickness; // 하단 (음수 Y)
    this.crankcase.castShadow = true;
    this.crankcase.receiveShadow = true;
    this.group.add(this.crankcase);

    // 오일 팬 (크랭크 케이스 아래 — 박스, 약간 narrower)
    this.oilPan = new THREE.Mesh(
      geometryCache.box,
      materials.aluminum,
    );
    this.oilPan.scale.set(blockThickness * 2, blockThickness * 0.8, blockLength * 0.9);
    this.oilPan.position.y = -blockThickness * 1.8; // 더 아래
    this.oilPan.castShadow = true;
    this.oilPan.receiveShadow = true;
    this.group.add(this.oilPan);

    // 실린버 블록 (V형 — 두 뱅크, 45° 기울기)
    for (let bank = 0; bank < 2; bank++) {
      const sign = bank === 0 ? 1 : -1; // A = +X, B = −X
      const bankMesh = new THREE.Mesh(
        geometryCache.box,
        materials.aluminum,
      );
      bankMesh.scale.set(blockThickness * 1.2, blockThickness * 3, blockLength);
      bankMesh.position.set(sign * blockThickness * 0.9, blockThickness * 0.5, 0);
      bankMesh.rotation.z = sign === 1 ? -bankAngleRad : bankAngleRad; // 45° 기울기
      bankMesh.castShadow = true;
      bankMesh.receiveShadow = true;
      this.cylinderBanks.push(bankMesh);
      this.group.add(bankMesh);
    }

    // cylinder heads (각 뱅크 위 — 박스, 45° 기울기)
    for (let bank = 0; bank < 2; bank++) {
      const sign = bank === 0 ? 1 : -1;
      const head = new THREE.Mesh(
        geometryCache.box,
        materials.aluminum,
      );
      head.scale.set(blockThickness * 1.3, blockThickness * 0.8, blockLength);
      head.position.set(sign * blockThickness * 1.6, blockThickness * 2.2, 0);
      head.rotation.z = sign === 1 ? -bankAngleRad : bankAngleRad;
      head.castShadow = true;
      head.receiveShadow = true;
      this.cylinderHeads.push(head);
      this.group.add(head);
    }

    // valve covers (각 뱅크 위 — 박스, cylinder heads 위)
    for (let bank = 0; bank < 2; bank++) {
      const sign = bank === 0 ? 1 : -1;
      const cover = new THREE.Mesh(
        geometryCache.box,
        materials.valveCoverAluminum,
      );
      cover.scale.set(blockThickness * 1.4, blockThickness * 0.5, blockLength * 0.9);
      cover.position.set(sign * blockThickness * 2.0, blockThickness * 2.8, 0);
      cover.rotation.z = sign === 1 ? -bankAngleRad : bankAngleRad;
      cover.castShadow = true;
      cover.receiveShadow = true;
      this.valveCovers.push(cover);
      this.group.add(cover);
    }

    // intake manifold (상단 중앙 — 박스, V형 사이)
    this.intakeManifold = new THREE.Mesh(
      geometryCache.box,
      materials.intakeAluminum,
    );
    this.intakeManifold.scale.set(blockThickness * 1.5, blockThickness * 0.6, blockLength * 0.8);
    this.intakeManifold.position.y = blockThickness * 2.5; // 상단 중앙
    this.intakeManifold.castShadow = true;
    this.intakeManifold.receiveShadow = true;
    this.group.add(this.intakeManifold);

    // egzhaust manifold (양변 — 박스, 하단에서 위로)
    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? 1 : -1;
      const manifold = new THREE.Mesh(
        geometryCache.box,
        materials.exhaustSteel,
      );
      manifold.scale.set(blockThickness * 0.8, blockThickness * 1.2, blockLength * 0.7);
      manifold.position.set(sign * blockThickness * 2.3, blockThickness * 0.3, 0);
      manifold.castShadow = true;
      manifold.receiveShadow = true;
      this.exhaustManifolds.push(manifold);
      this.group.add(manifold);
    }
  }

  /** visibility 설정 */
  setVisible(visible: boolean) {
    this.group.visible = visible;
  }

  /** opacity 설정 (X-ray / cutaway — 외부 구조 투명) */
  setOpacity(opacity: number, transparent = true) {
    for (const mesh of [
      this.crankcase,
      this.oilPan,
      ...this.cylinderBanks,
      ...this.cylinderHeads,
      ...this.valveCovers,
      this.intakeManifold,
      ...this.exhaustManifolds,
    ]) {
      const mat = mesh.material as THREE.Material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.opacity = opacity;
        mat.transparent = transparent;
        mat.needsUpdate = true;
      }
    }
  }

  /** cylinder heads visibility */
  setCylinderHeadsVisible(visible: boolean) {
    for (const head of this.cylinderHeads) head.visible = visible;
  }

  /** valve covers visibility */
  setValveCoversVisible(visible: boolean) {
    for (const cover of this.valveCovers) cover.visible = visible;
  }

  /** intake manifold visibility */
  setIntakeManifoldVisible(visible: boolean) {
    this.intakeManifold.visible = visible;
  }

  /** egzhaust manifold visibility */
  setExhaustManifoldsVisible(visible: boolean) {
    for (const manifold of this.exhaustManifolds) manifold.visible = visible;
  }

  /** oil pan visibility */
  setOilPanVisible(visible: boolean) {
    this.oilPan.visible = visible;
  }

  /** crankcase visibility */
  setCrankcaseVisible(visible: boolean) {
    this.crankcase.visible = visible;
  }

  /** cylinder banks visibility */
  setCylinderBanksVisible(visible: boolean) {
    for (const bank of this.cylinderBanks) bank.visible = visible;
  }
}