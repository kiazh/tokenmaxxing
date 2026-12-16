/**
 * components/ConnectingRod.ts
 *
 * SPEC §4.C: 커넥팅로드 — 빅엔드, 스몰엔드, 로드 몸체, 베어링 부분.
 * - 피스톤 핀과 크랭크핀을 정확히 연결
 * - 크랭크샤프트 회전 시 로드가 자연스럽게 기울어지고, 길이는 일정
 * - 부품 이탈/연결 끊김 금지 (SPEC §5 필수 검증 조건 2·3)
 */

import * as THREE from 'three';
import { ENGINE_GEOMETRY } from '../core/EngineKinematics';

export interface ConnectingRodOptions {
  visible: boolean;
  focused: boolean;
  xray: boolean;
}

/**
 * 커넥팅로드 그룹.
 *
 * 로컬 좌표계: y = 로드 중심 축 (bigEnd→smallEnd 방향).
 * EngineKinematics가 계산한 bigEnd/smallEnd/rodDirection을 적용한다.
 */
export class ConnectingRod {
  readonly group: THREE.Group;

  private bigEndMesh: THREE.Mesh;
  private smallEndMesh: THREE.Mesh;
  private rodBodyMesh: THREE.Mesh;
  private bearingMeshes: THREE.Mesh[] = [];

  private sharedMaterials: Map<string, THREE.Material> = new Map();

  constructor(cylinderId: number) {
    this.group = new THREE.Group();
    this.group.name = `ConnectingRod${cylinderId}`;

    const getMat = (key: string, params: THREE.MeshStandardMaterialParameters) => {
      if (!this.sharedMaterials.has(key)) {
        const m = new THREE.MeshStandardMaterial(params);
        this.sharedMaterials.set(key, m);
      }
      return this.sharedMaterials.get(key)!;
    };

    const rodLen = ENGINE_GEOMETRY.rodLength; // 150mm

    // 빅엔드 (크랭크핀 연결 — SPEC: 빅엔드)
    this.bigEndMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(28, 28, 20, 32),
      getMat('bigEnd', { color: 0x9aa0a8, metalness: 0.9, roughness: 0.3 })
    );
    this.bigEndMesh.position.y = -rodLen / 2 + 10; // 하단 (bigEnd)
    this.group.add(this.bigEndMesh);

    // 스몰엔드 (피스톤 핀 연결 — SPEC: 스몰엔드)
    this.smallEndMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(14, 14, 16, 24),
      getMat('smallEnd', { color: 0xb4b8c0, metalness: 0.85, roughness: 0.35 })
    );
    this.smallEndMesh.position.y = rodLen / 2 - 8; // 상단 (smallEnd)
    this.group.add(this.smallEndMesh);

    // 로드 몸체 (SPEC: 로드 몸체 — 프로시저럴 I형 단면)
    this.rodBodyMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(9, 9, rodLen - 30, 24),
      getMat('rodBody', { color: 0xa8acb4, metalness: 0.85, roughness: 0.4 })
    );
    this.rodBodyMesh.position.y = 0;
    this.group.add(this.rodBodyMesh);

    // 베어링 부분 (SPEC: 베어링 부분 — 빅엔드/스몰엔드 내부)
    for (let i = 0; i < 2; i++) {
      const bearing = new THREE.Mesh(
        new THREE.TorusGeometry(i === 0 ? 18 : 9, 2, 8, 24),
        getMat('bearing', { color: 0x8f949c, metalness: 0.9, roughness: 0.2 })
      );
      bearing.rotation.x = Math.PI / 2;
      bearing.position.y = i === 0 ? -rodLen / 2 + 10 : rodLen / 2 - 8;
      this.bearingMeshes.push(bearing);
      this.group.add(bearing);
    }
  }

  /**
   * 커넥팅로드 위치/방위 업데이트.
   * @param bigEnd 크랭크핀 중심 (Vector3)
   * @param smallEnd 피스톤 핀 중심 (Vector3)
   * @param rodDir 로드 방향 단위 벡터
   * @param opts 표시 옵션
   */
  update(bigEnd: THREE.Vector3, smallEnd: THREE.Vector3, rodDir: THREE.Vector3, opts: ConnectingRodOptions): void {
    // 그룹 위치: bigEnd→smallEnd 중점
    const center = bigEnd.clone().add(smallEnd).multiplyScalar(0.5);
    this.group.position.copy(center);

    // 방위: rodDir로 align — 로드가 bigEnd→smallEnd 방향으로 회전
    const up = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion().setFromUnitVectors(up, rodDir);
    this.group.quaternion.copy(quat);

    // 표시 여부
    this.group.visible = opts.visible;

    // Cylinder Focus 강조
    if (opts.focused) {
      for (const mat of this.sharedMaterials.values()) {
        const m = mat as THREE.MeshStandardMaterial;
        m.emissive.setHex(0x332200);
        m.emissiveIntensity = 0.4;
      }
    } else {
      for (const mat of this.sharedMaterials.values()) {
        const m = mat as THREE.MeshStandardMaterial;
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    }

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
