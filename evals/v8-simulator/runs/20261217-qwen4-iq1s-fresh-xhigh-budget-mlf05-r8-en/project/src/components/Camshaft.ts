import * as THREE from 'three';
import { EngineGeometry, DEFAULT_ENGINE_GEOMETRY } from '../core/EngineParams';

/**
 * 캠 shaft — 각 뱅크별 1개 (총 2개).
 *
 * Spec §4.E — "캠 shaft rotation, cam lobes":
 *   - 캠 shaft는 크랭크의 1/2 속도로 회전.
 *   - 캠 로브 (cam lobes)는 밸브를 drive.
 *
 * Geometry approach: 캠 shaft group은 Z축(크랭크 축과 평행) 주위로 회전.
 * 각 뱅크별 캠 shaft는 cylinder axis(u_i) 방향으로 위치.
 *
 * Note: 실제 V8에서 캠 shaft는 typically 크랭크 축과 평행 (Z축).
 *       밸브 타이밍은 캠 로브 각도(사이클 위상 오프셋)에 기반.
 */
export class Camshaft {
  readonly group: THREE.Group;

  private shaftMaterial: THREE.MeshStandardMaterial;
  private lobeMaterial: THREE.MeshStandardMaterial;

  /** 캠 로브 위치 (Z축 direction) */
  private lobePositions: number[] = [];

  constructor(geometry: EngineGeometry = DEFAULT_ENGINE_GEOMETRY, bank: number = 0) {
    this.group = new THREE.Group();
    this.group.name = `Camshaft_${bank}`;

    // 재질 — steel ( metallic PBR )
    this.shaftMaterial = new THREE.MeshStandardMaterial({
      color: 0x8a8f99, metalness: 0.9, roughness: 0.3,
    });
    this.lobeMaterial = new THREE.MeshStandardMaterial({
      color: 0x70747c, metalness: 0.9, roughness: 0.35,
    });

    this.buildCamshaft(geometry, bank);
  }

  /** 캠 shaft geometry build — shaft, lobes */
  private buildCamshaft(g: EngineGeometry, bank: number): void {
    // 캠 shaft — Z축 direction cylinder (크랭크 축과 평행)
    const shaftGeo = new THREE.CylinderGeometry(0.012, 0.012, g.cylinderSpacing * 3 + 0.1, 24);
    const shaftMesh = new THREE.Mesh(shaftGeo, this.shaftMaterial);
    // 캠 shaft 위치 — 뱅크 side (cylinder axis u_i direction)
    const axis = bank === 0 ? new THREE.Vector3(0.7071, 0.7071, 0) : new THREE.Vector3(-0.7071, 0.7071, 0);
    // 캠 shaft를 cylinder axis 방향으로 offset
    shaftMesh.position.copy(axis).multiplyScalar(0.12);
    shaftMesh.rotation.x = Math.PI / 2; // cylinder를 Z축 direction으로
    shaftMesh.castShadow = true;
    shaftMesh.receiveShadow = true;
    this.group.add(shaftMesh);

    // 캠 로브 build — 각 실린더 그룹의 캠 로브 (Z축 direction)
    const lobeGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.015, 24);
    for (let i = 0; i < 4; i++) {
      const lobeMesh = new THREE.Mesh(lobeGeo, this.lobeMaterial);
      // 캠 로브 위치 — Z축 direction (각 그룹의 실린더 Z position)
      const z = [-1.5, -0.5, 0.5, 1.5][i] * g.cylinderSpacing;
      lobeMesh.position.set(0, 0, z);
      lobeMesh.rotation.x = Math.PI / 2;
      lobeMesh.castShadow = true;
      this.group.add(lobeMesh);
      this.lobePositions.push(z);
    }
  }

  /**
   * 캠 shaft 회전 업데이트 — 크랭크 각도 θ에 기반 (θ/2).
   * @param theta 크랭크 각도 (라디안)
   */
  updateRotation(theta: number): void {
    // 캠 shaft는 크랭크의 1/2 속도로 회전
    this.group.rotation.z = theta / 2;
  }

  /**
   * visibility toggle.
   */
  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  /**
   * 하이라이트 (cylinder focus 시).
   */
  setHighlight(highlight: boolean): void {
    for (const mat of [this.shaftMaterial, this.lobeMaterial]) {
      mat.emissive.set(highlight ? 0x4fc3f7 : 0x000000);
      mat.emissiveIntensity = highlight ? 0.5 : 0;
    }
  }

  /**
   * 반투명 (cylinder focus 시).
   */
  setOpacity(opacity: number): void {
    for (const mat of [this.shaftMaterial, this.lobeMaterial]) {
      mat.transparent = opacity < 1;
      mat.opacity = Math.min(1, Math.max(0, opacity));
      mat.depthWrite = opacity >= 0.99;
    }
  }

  /**
   * dispose.
   */
  dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
    this.shaftMaterial.dispose();
    this.lobeMaterial.dispose();
  }
}