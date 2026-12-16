/**
 * components/Camshaft.ts
 *
 * SPEC §4.E: 캠샤프트 및 밸브 — 캠 로브, 흡기/배기 밸브运动.
 * - 캠샤프트 회전속도는 크랭크샤프트의 정확히 1/2 (SPEC §4.E)
 * - 각 뱅크 1개씩, 총 2개 캠샤프트
 * - 밸브는 4행정 사이클에 따라 개폐
 */

import * as THREE from 'three';
import { ENGINE_GEOMETRY } from '../core/EngineKinematics';

export interface CamshaftOptions {
  visible: boolean;
  xray: boolean;
}

/**
 * 캠샤프트 그룹 (각 뱅크 1개 — 총 2개).
 *
 * 로컬 좌표계: x = 캠샤프트 길이축 (크랭크와 평행).
 * 캠 로브는 y-z 평면에서 회전, 밸브 개폐 위상과 연동.
 */
export class Camshaft {
  readonly group: THREE.Group;

  private camShaftMeshes: THREE.Mesh[] = [];
  private camLobeMeshes: THREE.Mesh[] = [];

  private sharedMaterials: Map<string, THREE.Material> = new Map();

  constructor(bankIndex: number) {
    this.group = new THREE.Group();
    this.group.name = `CamshaftBank${bankIndex}`;

    const getMat = (key: string, params: THREE.MeshStandardMaterialParameters) => {
      if (!this.sharedMaterials.has(key)) {
        const m = new THREE.MeshStandardMaterial(params);
        this.sharedMaterials.set(key, m);
      }
      return this.sharedMaterials.get(key)!;
    };

    // 캠샤프트 본체 (x축 — SPEC: 캠샤프트 각 뱅크 1개)
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(14, 14, 200, 24),
      getMat('camShaft', { color: 0x9aa0a8, metalness: 0.9, roughness: 0.3 })
    );
    shaft.rotation.z = Math.PI / 2;
    this.camShaftMeshes.push(shaft);
    this.group.add(shaft);

    // 캠 로브 (SPEC: 캠 로브 — 밸브 개폐 위상)
    // 각 뱅크 4개 실린더당 흡기/배기 로브 — 8개 로브
    for (let i = 0; i < 8; i++) {
      const lobe = new THREE.Mesh(
        new THREE.CylinderGeometry(20, 20, 10, 24),
        getMat('camLobe', { color: 0x8f949c, metalness: 0.9, roughness: 0.2 })
      );
      lobe.rotation.z = Math.PI / 2;
      lobe.position.x = -160 + i * 45; // -160 ~ 160 (mm) — 로브 배치
      this.camLobeMeshes.push(lobe);
      this.group.add(lobe);
    }
  }

  /**
   * 캠샤프트 회전 업데이트.
   * @param camAngleDeg 캠 각도 (크랭크의 1/2 — SPEC §4.E)
   * @param opts 표시 옵션
   */
  update(camAngleDeg: number, opts: CamshaftOptions): void {
    // 캠샤프트는 x축 중심으로 회전 (크랭크와 평행)
    this.group.rotation.x = (camAngleDeg * Math.PI) / 180;

    // 표시 여부
    this.group.visible = opts.visible;

    // X-ray: 내부 부품 불투명
    if (opts.xray) {
      for (const mat of this.sharedMaterials.values()) {
        const m = mat as THREE.MeshStandardMaterial;
        m.transparent = false;
        m.opacity = 1;
      }
    }
  }

  dispose(): void {
    for (const mat of this.sharedMaterials.values()) mat.dispose();
    this.sharedMaterials.clear();
  }
}
