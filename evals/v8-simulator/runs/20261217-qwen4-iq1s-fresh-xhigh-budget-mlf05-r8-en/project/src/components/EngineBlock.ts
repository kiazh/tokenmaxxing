import * as THREE from 'three';
import { EngineGeometry, DEFAULT_ENGINE_GEOMETRY, cylinderAxisUnit } from '../core/EngineParams';

/**
 * 엔진 블록 (외부 구조) — aluminum alloy material.
 *
 * 90° V8 구조:
 *   - 두 뱅크가 ±45°로 기울어짐 (cylinder axis 방향).
 *   - 크랭크 케이스(하단), 오일 팬, 밸브 커버, 인테이크/익조 매니 fold.
 *
 * Spec §4.A — "외부 엔진 구조를 현실적으로 build하되, opacity control과
 * cutaway representation을 지원" → 내부 부품이 가려지지 않도록.
 *
 * Geometry approach: 각 뱅크/헤드/커버는 cylinder axis(u_i) 방향으로
 * align된 box로 build. 뱅크는 u_i 방향으로 offset → V shape 재현.
 */
export class EngineBlock {
  readonly group: THREE.Group;

  private blockMaterial: THREE.MeshStandardMaterial;
  private headMaterial: THREE.MeshStandardMaterial;
  private panMaterial: THREE.MeshStandardMaterial;
  private coverMaterial: THREE.MeshStandardMaterial;
  private manifoldMaterial: THREE.MeshStandardMaterial;

  /** 각 part mesh 참조 (visibility 제어) */
  private parts: Record<string, THREE.Object3D[]> = {};

  constructor(geometry: EngineGeometry = DEFAULT_ENGINE_GEOMETRY) {
    this.group = new THREE.Group();
    this.group.name = 'EngineBlock';

    // 재질 — metallic PBR (aluminum alloy)
    this.blockMaterial = new THREE.MeshStandardMaterial({
      color: 0xb8bcc6, metalness: 0.9, roughness: 0.32, envMapIntensity: 1.0,
    });
    this.headMaterial = new THREE.MeshStandardMaterial({
      color: 0x9aa0ac, metalness: 0.85, roughness: 0.4,
    });
    this.panMaterial = new THREE.MeshStandardMaterial({
      color: 0x8a8f99, metalness: 0.8, roughness: 0.45,
    });
    this.coverMaterial = new THREE.MeshStandardMaterial({
      color: 0xa8adb8, metalness: 0.85, roughness: 0.38,
    });
    this.manifoldMaterial = new THREE.MeshStandardMaterial({
      color: 0x6a717c, metalness: 0.7, roughness: 0.5,
    });

    this.buildAll(geometry);
  }

  /** 전체 build */
  private buildAll(g: EngineGeometry): void {
    this.buildBanks(g);
    this.buildHeads(g);
    this.buildCrankcase(g);
    this.buildOilPan(g);
    this.buildValveCovers(g);
    this.buildManifolds(g);
  }

  /** 두 뱅크 (±45° 기울기) — cylinder axis 방향 box */
  private buildBanks(g: EngineGeometry): void {
    const bankLength = g.cylinderSpacing * 3 + 0.12; // 실린더 그룹 span + margin
    const bankWidth = g.boreDiameter * 2 + 0.05; // 보어 지름 + wall
    const bankHeight = 0.18; // deck height (크랭크 중심 → 뱅크 상단)

    for (let bank = 0; bank < 2; bank++) {
      const bankGroup = new THREE.Group();
      bankGroup.name = `Bank_${bank}`;

      // 뱅크 box — cylinder axis(u_i) 방향으로 align
      const bankGeo = new THREE.BoxGeometry(bankWidth, bankHeight, bankLength);
      const bankMesh = new THREE.Mesh(bankGeo, this.blockMaterial);
      bankMesh.castShadow = true;
      bankMesh.receiveShadow = true;

      // box의 Y축(높이)을 cylinder axis에 align → 뱅크가 기울어짐
      const axis = cylinderAxisUnit(g, bank * 2); // 뱅크A(0)/뱅크B(1)
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
      bankMesh.quaternion.copy(quat);

      // 뱅크 위치 — u_i 방향으로 offset (V shape 재현)
      // box center를 axis 방향으로 bankHeight/2 + offset
      const bankCenter = new THREE.Vector3().copy(axis).multiplyScalar(bankHeight / 2 + 0.015);
      bankMesh.position.copy(bankCenter);

      bankGroup.add(bankMesh);
      this.parts[`bank_${bank}`] = [bankMesh];
      this.group.add(bankGroup);
    }
  }

  /** 실린더 헤드 — 각 뱅크 위 (deck height 상단) */
  private buildHeads(g: EngineGeometry): void {
    const headLength = g.cylinderSpacing * 3 + 0.1;
    const headWidth = g.boreDiameter * 2 + 0.06;
    const headHeight = 0.055;

    for (let bank = 0; bank < 2; bank++) {
      const headGroup = new THREE.Group();
      headGroup.name = `CylinderHead_${bank}`;

      const headGeo = new THREE.BoxGeometry(headWidth, headHeight, headLength);
      const headMesh = new THREE.Mesh(headGeo, this.headMaterial);
      headMesh.castShadow = true;
      headMesh.receiveShadow = true;

      // 헤드를 cylinder axis 방향으로 align (뱅크와 동일 각도)
      const axis = cylinderAxisUnit(g, bank * 2);
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
      headMesh.quaternion.copy(quat);

      // 헤드 위치 — 뱅크 상단 (deck height + headHeight/2)
      const headCenter = new THREE.Vector3().copy(axis).multiplyScalar(0.18 + headHeight / 2);
      headMesh.position.copy(headCenter);

      headGroup.add(headMesh);
      this.parts[`head_${bank}`] = [headMesh];
      this.group.add(headGroup);
    }
  }

  /** 크랭크 케이스 (하단 central area) */
  private buildCrankcase(g: EngineGeometry): void {
    const crankcaseGeo = new THREE.BoxGeometry(0.16, 0.14, g.cylinderSpacing * 3 + 0.12);
    const crankcaseMesh = new THREE.Mesh(crankcaseGeo, this.blockMaterial);
    crankcaseMesh.position.set(0, -0.07, 0);
    crankcaseMesh.castShadow = true;
    crankcaseMesh.receiveShadow = true;
    this.parts['crankcase'] = [crankcaseMesh];
    this.group.add(crankcaseMesh);
  }

  /** 오일 팬 — 크랭크 케이스 하단 */
  private buildOilPan(g: EngineGeometry): void {
    const panGeo = new THREE.BoxGeometry(0.18, 0.07, g.cylinderSpacing * 3 + 0.1);
    const panMesh = new THREE.Mesh(panGeo, this.panMaterial);
    panMesh.position.set(0, -0.145, 0);
    panMesh.castShadow = true;
    panMesh.receiveShadow = true;
    this.parts['oilpan'] = [panMesh];
    this.group.add(panMesh);
  }

  /** 밸브 커버 — 헤드 위 */
  private buildValveCovers(g: EngineGeometry): void {
    const coverLength = g.cylinderSpacing * 3 + 0.08;
    const coverWidth = g.boreDiameter * 2 + 0.05;
    const coverHeight = 0.035;

    for (let bank = 0; bank < 2; bank++) {
      const coverGroup = new THREE.Group();
      coverGroup.name = `ValveCover_${bank}`;

      const coverGeo = new THREE.BoxGeometry(coverWidth, coverHeight, coverLength);
      const coverMesh = new THREE.Mesh(coverGeo, this.coverMaterial);
      coverMesh.castShadow = true;
      coverMesh.receiveShadow = true;

      // 밸브 커버를 cylinder axis 방향으로 align
      const axis = cylinderAxisUnit(g, bank * 2);
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
      coverMesh.quaternion.copy(quat);

      // 밸브 커버 위치 — 헤드 상단 (deck + headHeight + coverHeight/2)
      const coverCenter = new THREE.Vector3().copy(axis).multiplyScalar(0.18 + 0.055 + coverHeight / 2);
      coverMesh.position.copy(coverCenter);

      coverGroup.add(coverMesh);
      this.parts[`cover_${bank}`] = [coverMesh];
      this.group.add(coverGroup);
    }
  }

  /** 인테이크/익조 매니 fold — 양쪽 (뱅크 위 lateral) */
  private buildManifolds(g: EngineGeometry): void {
    // 인테이크 매니 fold (뱅크 A 위, +X side — intake는 typically 위쪽)
    const intakeGeo = new THREE.BoxGeometry(0.07, 0.1, g.cylinderSpacing * 3 + 0.12);
    const intakeMesh = new THREE.Mesh(intakeGeo, this.manifoldMaterial);
    // 인테이크 매니 fold는 뱅크 A (+X) lateral에 위치
    intakeMesh.position.set(0.12, 0.22, 0);
    intakeMesh.castShadow = true;
    this.parts['intake'] = [intakeMesh];
    this.group.add(intakeMesh);

    // 익조 매니 fold (뱅크 B 위, -X side) — 익조는 typically 아래쪽/뒤
    const exhaustGeo = new THREE.BoxGeometry(0.07, 0.1, g.cylinderSpacing * 3 + 0.12);
    const exhaustMesh = new THREE.Mesh(exhaustGeo, this.manifoldMaterial);
    exhaustMesh.position.set(-0.12, 0.22, 0);
    exhaustMesh.castShadow = true;
    this.parts['exhaust'] = [exhaustMesh];
    this.group.add(exhaustMesh);
  }

  /**
   * opacity control — 전체 블록 재질 transparency 설정.
   * @param opacity 0-1 (1 = opaque, 0 = fully transparent)
   */
  setOpacity(opacity: number): void {
    for (const mat of [this.blockMaterial, this.headMaterial, this.panMaterial, this.coverMaterial, this.manifoldMaterial]) {
      mat.transparent = opacity < 1;
      mat.opacity = Math.min(1, Math.max(0, opacity));
      mat.depthWrite = opacity >= 0.99;
    }
  }

  /**
   * 특정 part visibility toggle.
   * @param partName 'bank_0' | 'bank_1' | 'head_0' | 'head_1' | 'crankcase' | 'oilpan' | 'cover_0' | 'cover_1' | 'intake' | 'exhaust'
   * @param visible
   */
  setPartVisibility(partName: string, visible: boolean): void {
    const meshes = this.parts[partName];
    if (meshes) {
      for (const mesh of meshes) {
        mesh.visible = visible;
      }
    }
  }

  /**
   * 전체 part visibility (모든 part show/hide).
   */
  setAllPartVisibility(visible: boolean): void {
    for (const meshes of Object.values(this.parts)) {
      for (const mesh of meshes) {
        mesh.visible = visible;
      }
    }
  }

  /**
   * dispose — geometry/material 정리.
   */
  dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
    this.blockMaterial.dispose();
    this.headMaterial.dispose();
    this.panMaterial.dispose();
    this.coverMaterial.dispose();
    this.manifoldMaterial.dispose();
  }
}