/**
 * 캠 shaft — 뱅크당 1개, 총 2개.
 *
 * 캠 shaft 회전 / 캠 로베 / 인테이크· egzhaust 밸브 구동.
 * 캠 shaft 속도는 크랭크의 정확히 1/2 (4-stroke: 720° = 2 crank rotations).
 */

import * as THREE from 'three';
import { EngineMaterials, GeometryCache } from './Materials';
import { EngineRuntimeState } from '../core/EngineSimulation';

export interface CamshaftOptions {
  /** 캠 shaft 지름 (mm) */
  camShaftDiameterMm: number;
  /** 캠 로베 지름 (mm) */
  camLobeDiameterMm: number;
  /** 캠 로베 높이 (mm) */
  camLobeHeightMm: number;
  /** 뱅크 (A = +X, B = −X) */
  bank: 'A' | 'B';
  /** 캠 shaft Z 위치 (mm) */
  zPositionMm: number;
  /** 캠 로베 위상각 (도, 4개 실린버별 — 밸브 이벤트 타이밍) */
  camLobePhases: number[];
}

/** 캠 shaft Object3D 그룹 */
export class Camshaft {
  readonly group: THREE.Group;
  private options: CamshaftOptions;
  private materials: EngineMaterials;
  private geometryCache: GeometryCache;

  /** 캠 shaft 본체 (Z 축 — 크랭크와 평행) */
  private shaft: THREE.Mesh;
  /** 캠 로베 (4개, 각 실린버별 — 밸브 이벤트 타이밍) */
  private lobes: THREE.Mesh[] = [];

  constructor(
    options: CamshaftOptions,
    materials: EngineMaterials,
    geometryCache: GeometryCache,
  ) {
    this.options = options;
    this.materials = materials;
    this.geometryCache = geometryCache;

    this.group = new THREE.Group();
    this.group.name = `Camshaft_${options.bank}`;

    const camShaftRadius = options.camShaftDiameterMm / 2;
    const camLobeRadius = options.camLobeDiameterMm / 2;
    const camLobeHeight = options.camLobeHeightMm;

    // 캠 shaft 본체 (Z 축 — 크랭크와 평행, 회전)
    this.shaft = new THREE.Mesh(
      geometryCache.cylinder,
      materials.camSteel,
    );
    this.shaft.scale.set(camShaftRadius * 2, camShaftRadius * 2, 1);
    this.shaft.rotation.x = Math.PI / 2; // Z 축
    this.shaft.position.z = options.zPositionMm;
    this.shaft.castShadow = true;
    this.shaft.receiveShadow = true;
    this.group.add(this.shaft);

    // 캠 로베 (4개, 각 실린버별 — 밸브 이벤트 타이밍)
    for (let i = 0; i < 4; i++) {
      const lobe = new THREE.Mesh(
        geometryCache.sphere,
        materials.camLobeSteel,
      );
      lobe.scale.set(camLobeRadius * 2, camLobeHeight, camLobeRadius * 2);
      this.lobes.push(lobe);
      this.group.add(lobe);
    }
  }

  /** 엔진 상태 기반 회전 적용 (크랭크 각도 기준 — 임의 보간 아님) */
  applyState(state: EngineRuntimeState): void {
    // 캠 shaft 속도는 크랭크의 정확히 1/2 (4-stroke: 720° = 2 crank rotations).
    // — 단순화: 캠 shaft는 Z 축 주위로 회전 (캠 각도 = 크랭크 각도 / 2).
    //   state.camAngleDeg = mod360(totalRotation / 2).
    this.group.rotation.z = (state.camAngleDeg * Math.PI) / 180;

    // 각 캠 로베는 실린버 위상에 따라 배치 (밸브 이벤트 타이밍).
    // — 단순화: 로베 위치는 캠 각도 + 위상에 따라 계산.
    for (let i = 0; i < 4; i++) {
      const phase = this.options.camLobePhases[i];
      const phaseRad = (phase * Math.PI) / 180;
      const camLobeRadius = this.options.camLobeDiameterMm / 2;

      // 로베 위치 (XY 평면, 캠 중심 기준)
      const lobeX = camLobeRadius * Math.cos(phaseRad + state.camAngleDeg * Math.PI / 180);
      const lobeY = camLobeRadius * Math.sin(phaseRad + state.camAngleDeg * Math.PI / 180);

      this.lobes[i].position.set(lobeX, lobeY, this.options.zPositionMm);
    }
  }

  /** visibility 설정 */
  setVisible(visible: boolean) {
    this.group.visible = visible;
  }

  /** opacity 설정 */
  setOpacity(opacity: number, transparent = true) {
    for (const mesh of [this.shaft, ...this.lobes]) {
      const mat = mesh.material as THREE.Material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.opacity = opacity;
        mat.transparent = transparent;
        mat.needsUpdate = true;
      }
    }
  }

  /** 하이라이트 (cylinder focus — 해당 실린버의 캠 로베 강조) */
  setHighlight(highlight: boolean, cylinderNumber?: number) {
    // — 단순화: 전체 캠 shaft에 하이라이트.
    for (const mesh of [this.shaft, ...this.lobes]) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.emissive.set(highlight ? 0x3366ff : 0x000000);
        mat.emissiveIntensity = highlight ? 0.3 : 0;
        mat.needsUpdate = true;
      }
    }
  }
}