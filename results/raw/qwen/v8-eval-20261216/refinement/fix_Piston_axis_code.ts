/**
 * components/Piston.ts
 *
 * SPEC §4.B: 피스톤 — 실린더별 피스톤을 실제 기계 부품처럼 제작.
 * - 피스톤 헤드, 피스톤 스커트, 피스톤 링 홈, 피스톤 링, 피스톤 핀
 * - 각 피스톤은 실린더 중심축을 따라 정확히 왕복운동
 * - 운동은 슬라이더-크랭크 기구학 (EngineKinematics) 기준
 */

import * as THREE from 'three';
import { ENGINE_GEOMETRY } from '../core/EngineKinematics';

export interface PistonOptions {
  /** 표시 여부 */
  visible: boolean;
  /** Cylinder Focus — 해당 실린더 강조 */
  focused: boolean;
  /** X-ray — 내부 부품 불투명 */
  xray: boolean;
}

/**
 * 피스톤 그룹 — 실린더 중심축 기준 프로시저럴 모델링.
 *
 * 로컬 좌표계: y = 실린더 축 방향 (TDC→BDC), x/z = bore 직경 방향.
 * 피스톤은 EngineKinematics가 계산한 pinPosition을 따라 이동한다.
 */
export class Piston {
  readonly group: THREE.Group;

  private headMesh: THREE.Mesh;
  private skirtMesh: THREE.Mesh;
  private ringGrooveMeshes: THREE.Mesh[] = [];
  private ringMeshes: THREE.Mesh[] = [];
  private pinMesh: THREE.Mesh;

  /** 재질 공유 */
  private sharedMaterials: Map<string, THREE.Material> = new Map();

  constructor(cylinderId: number) {
    this.group = new THREE.Group();
    this.group.name = `Piston${cylinderId}`;

    const boreR = ENGINE_GEOMETRY.bore / 2; // 43mm
    const pistonH = ENGINE_GEOMETRY.pistonHeight; // 55mm

    // 재질 캐싱
    const getMat = (key: string, params: THREE.MeshStandardMaterialParameters) => {
      if (!this.sharedMaterials.has(key)) {
        const m = new THREE.MeshStandardMaterial(params);
        this.sharedMaterials.set(key, m);
      }
      return this.sharedMaterials.get(key)!;
    };

    // 피스톤 헤드 (상부 — TDC 방향)
    this.headMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(boreR * 0.98, boreR * 0.98, 12, 32),
      getMat('pistonHead', { color: 0xc8ccd4, metalness: 0.9, roughness: 0.3 })
    );
    this.headMesh.position.y = pistonH / 2 - 6; // 상단
    this.group.add(this.headMesh);

    // 피스톤 스커트 (본체)
    this.skirtMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(boreR * 0.97, boreR * 0.97, pistonH - 12, 32),
      getMat('pistonSkirt', { color: 0xb4b8c0, metalness: 0.85, roughness: 0.35 })
    );
    this.skirtMesh.position.y = 0;
    this.group.add(this.skirtMesh);

    // 피스톤 링 홈 (3개 — SPEC: 피스톤 링 홈)
    for (let i = 0; i < 3; i++) {
      const groove = new THREE.Mesh(
        new THREE.TorusGeometry(boreR * 0.97, 1.5, 8, 32),
        getMat('ringGroove', { color: 0x9aa0a8, metalness: 0.8, roughness: 0.4 })
      );
      groove.rotation.x = Math.PI / 2;
      groove.position.y = 10 + i * 12; // 링 위치
      this.ringGrooveMeshes.push(groove);
      this.group.add(groove);
    }

    // 피스톤 링 (3개 — SPEC: 피스톤 링)
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(boreR * 0.97, 1.2, 8, 32),
        getMat('pistonRing', { color: 0x8f949c, metalness: 0.9, roughness: 0.25 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 10 + i * 12;
      this.ringMeshes.push(ring);
      this.group.add(ring);
    }

    // 피스톤 핀 (SPEC: 피스톤 핀 — 커넥팅로드와 연결)
    this.pinMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(6, 6, boreR * 1.2, 16),
      getMat('pistonPin', { color: 0x7f848c, metalness: 0.95, roughness: 0.2 })
    );
    this.pinMesh.rotation.z = Math.PI / 2; // x축 방향 (크랭크핀과 평행)
    this.pinMesh.position.y = -10; // 하단 (bigEnd와 연결)
    this.group.add(this.pinMesh);
  }

  /**
   * 피스톤 위치 업데이트 — EngineKinematics 계산 결과 적용.
   * @param pinPos 피스톤 핀 위치 (크랭크 중심 기준, Vector3)
   * @param axis 실린더 축 단위 벡터
   * @param opts 표시 옵션
   */
  update(pinPos: THREE.Vector3, axis: THREE.Vector3, opts: PistonOptions): void {
    // 피스톤은 실린더 축을 따라 pinPosition에서 offset된 위치로 이동
    // (피스톤 헤드는 pin보다 위, 스커트는 pin 기준)
    const pistonCenter = pinPos.clone().add(axis.clone().multiplyScalar(ENGINE_GEOMETRY.pistonHeight / 2));

    // 로컬 좌표계: y = 축 방향 — group.position으로 이동
    this.group.position.copy(pistonCenter);

    // 실린더 축(tilted bank)에 맞춰 로컬 +Y를 정렬 — 피스톤 실린더/스커트/링/핀이
    // 기울어진 bank 실린더 축을 따라 정렬되도록 회전 설정
    this.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize());

    // 표시 여부
    this.group.visible = opts.visible;

    // Cylinder Focus 강조 (SPEC §8: 해당 실린더 강조, 나머지 반투명)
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