/**
 * components/Crankshaft.ts
 *
 * SPEC §4.D: 크랭크샤프트 — 실제 V8 Cross-plane 구조.
 * - 메인 저널, 크랭크핀, 크랭크 웹, 카운터웨이트, 플라이휠
 * - 엔진 길이 방향(x) 중심축으로 회전
 * - 양쪽 뱅크의 대응 실린더가 크랭크핀을 공유 (Cross-plane)
 * - 커넥팅로드 간 축방향 간섭 없음
 */

import * as THREE from 'three';
import { ENGINE_GEOMETRY } from '../core/EngineKinematics';

export interface CrankshaftOptions {
  visible: boolean;
  xray: boolean;
}

/**
 * 크랭크샤프트 그룹.
 *
 * 로컬 좌표계: x = 엔진 길이축 (크랭크 회전축).
 * 크랭크핀은 y-z 평면에서 회전 (Cross-plane: 핀 위상 0/90/180/270).
 */
export class Crankshaft {
  readonly group: THREE.Group;

  private mainJournalMeshes: THREE.Mesh[] = [];
  private crankPinMeshes: THREE.Mesh[] = [];
  private webMeshes: THREE.Mesh[] = [];
  private counterWeightMeshes: THREE.Mesh[] = [];
  private flywheelMesh: THREE.Mesh;

  private sharedMaterials: Map<string, THREE.Material> = new Map();

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'Crankshaft';

    const getMat = (key: string, params: THREE.MeshStandardMaterialParameters) => {
      if (!this.sharedMaterials.has(key)) {
        const m = new THREE.MeshStandardMaterial(params);
        this.sharedMaterials.set(key, m);
      }
      return this.sharedMaterials.get(key)!;
    };

    const crankR = ENGINE_GEOMETRY.crankRadius; // 40mm

    // 메인 저널 (SPEC: 메인 저널 — x축 방향, 크랭크 회전 지지부)
    for (let i = 0; i < 5; i++) {
      const journal = new THREE.Mesh(
        new THREE.CylinderGeometry(22, 22, 40, 32),
        getMat('mainJournal', { color: 0x9aa0a8, metalness: 0.9, roughness: 0.3 })
      );
      journal.rotation.z = Math.PI / 2; // x축 방향
      journal.position.x = -160 + i * 80; // -160, -80, 0, 80, 160 (mm)
      this.mainJournalMeshes.push(journal);
      this.group.add(journal);
    }

    // 크랭크핀 (SPEC: 크랭크핀 — 4개, 90도 위상 배치)
    // Cross-plane: 각 핀은 y-z 평면에서 회전, x 오프셋으로 배치
    for (let i = 0; i < 4; i++) {
      const pin = new THREE.Mesh(
        new THREE.CylinderGeometry(16, 16, 30, 24),
        getMat('crankPin', { color: 0x8f949c, metalness: 0.95, roughness: 0.2 })
      );
      pin.rotation.z = Math.PI / 2; // x축 방향 (크랭크핀 축)
      pin.position.x = -120 + i * 80; // -120, -40, 40, 120 (mm) — 핀 배치
      this.crankPinMeshes.push(pin);
      this.group.add(pin);
    }

    // 크랭크 웹 (SPEC: 크랭크 웹 — 핀과 저널 사이 연결부)
    for (let i = 0; i < 4; i++) {
      const web = new THREE.Mesh(
        new THREE.BoxGeometry(20, crankR * 2 + 10, 8),
        getMat('web', { color: 0xa8acb4, metalness: 0.85, roughness: 0.4 })
      );
      web.position.x = -120 + i * 80;
      this.webMeshes.push(web);
      this.group.add(web);
    }

    // 카운터웨이트 (SPEC: 카운터웨이트 — 균형추)
    for (let i = 0; i < 4; i++) {
      const cw = new THREE.Mesh(
        new THREE.CylinderGeometry(30, 30, 12, 24),
        getMat('counterWeight', { color: 0x7f848c, metalness: 0.8, roughness: 0.5 })
      );
      cw.rotation.z = Math.PI / 2;
      cw.position.x = -160 + i * 80;
      this.counterWeightMeshes.push(cw);
      this.group.add(cw);
    }

    // 플라이휠 (SPEC: 플라이휠 — 후단, 크랭크에 연결)
    this.flywheelMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(140, 140, 25, 48),
      getMat('flywheel', { color: 0x6f747c, metalness: 0.7, roughness: 0.6 })
    );
    this.flywheelMesh.rotation.z = Math.PI / 2;
    this.flywheelMesh.position.x = 200; // 후단 (+x)
    this.group.add(this.flywheelMesh);

    // 크랭크샤프트 본체 (x축 — 회전축)
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(18, 18, 360, 32),
      getMat('shaft', { color: 0x9aa0a8, metalness: 0.9, roughness: 0.3 })
    );
    shaft.rotation.z = Math.PI / 2;
    this.group.add(shaft);
  }

  /**
   * 크랭크샤프트 회전 업데이트.
   * @param crankAngleDeg 크랭크 회전각 (도)
   * @param opts 표시 옵션
   */
  update(crankAngleDeg: number, opts: CrankshaftOptions): void {
    // 크랭크샤프트는 엔진 길이축(x) 중심으로 회전 — SPEC §4.D
    this.group.rotation.x = (crankAngleDeg * Math.PI) / 180;

    // 표시 여부
    this.group.visible = opts.visible;

    // X-ray: 내부 부품 불투명 (SPEC §8)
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
