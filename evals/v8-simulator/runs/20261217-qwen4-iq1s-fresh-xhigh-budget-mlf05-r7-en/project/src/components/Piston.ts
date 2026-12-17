/**
 * 피스톤 — 실제 기계 부품으로 모델링.
 *
 * 피스톤 헤드 / 스커트 / 링 그루브 / 피스톤 링 / 피스톤 핀.
 * 각 피스톤은 실린버 중심축을 따라 정확히 왕복运动한다.
 */

import * as THREE from 'three';
import { EngineMaterials, GeometryCache } from './Materials';
import { EngineRuntimeState } from '../core/EngineSimulation';

export interface PistonOptions {
  /** 실린버 번호 (1~8) */
  cylinderNumber: number;
  /** 뱅크 부호 (A=+1, B=−1) */
  bankSign: 1 | -1;
  /** 실린버 Z 위치 (mm) */
  zPositionMm: number;
  /** 피스톤 보어 지름 (mm) */
  boreDiameterMm: number;
  /** 피스톤 헤드 두께 (mm) */
  headThicknessMm: number;
  /** 피스톤 스커트 길이 (mm) */
  skirtLengthMm: number;
}

/** 피스톤 Object3D 그룹 */
export class Piston {
  readonly group: THREE.Group;
  private options: PistonOptions;
  private materials: EngineMaterials;
  private geometryCache: GeometryCache;

  /** 피스톤 헤드 (상단, TDC 방향) */
  private head: THREE.Mesh;
  /** 피스톤 스커트 (하단) */
  private skirt: THREE.Mesh;
  /** 피스톤 링 그루브 (3개: top ring, second ring, oil ring) */
  private ringGrooves: THREE.Mesh[] = [];
  /** 피스톤 링 (3개) */
  private rings: THREE.Mesh[] = [];
  /** 피스톤 핀 */
  private pin: THREE.Mesh;

  constructor(
    options: PistonOptions,
    materials: EngineMaterials,
    geometryCache: GeometryCache,
  ) {
    this.options = options;
    this.materials = materials;
    this.geometryCache = geometryCache;

    this.group = new THREE.Group();
    this.group.name = `Piston_${options.cylinderNumber}`;

    const boreRadiusMm = options.boreDiameterMm / 2;
    const headThickness = options.headThicknessMm;
    const skirtLength = options.skirtLengthMm;

    // 피스톤 헤드 (원통, 약간 두께)
    this.head = new THREE.Mesh(
      geometryCache.cylinder,
      materials.pistonAluminum,
    );
    this.head.scale.set(boreRadiusMm, headThickness, boreRadiusMm);
    this.head.position.y = headThickness / 2; // TDC 방향 (양수 Y)
    this.head.castShadow = true;
    this.head.receiveShadow = true;
    this.group.add(this.head);

    // 피스톤 스커트 (원통, 헤드 아래)
    this.skirt = new THREE.Mesh(
      geometryCache.cylinder,
      materials.pistonAluminum,
    );
    this.skirt.scale.set(boreRadiusMm * 0.98, skirtLength, boreRadiusMm * 0.98);
    this.skirt.position.y = -skirtLength / 2; // BDC 방향 (음수 Y)
    this.skirt.castShadow = true;
    this.skirt.receiveShadow = true;
    this.group.add(this.skirt);

    // 피스톤 링 그루브 + 링 (3개: top, second, oil)
    const ringPositions = [headThickness * 0.7, headThickness * 0.5, -skirtLength * 0.3];
    for (let i = 0; i < 3; i++) {
      // 그루브 (링 groove — 약간 들어간 원통)
      const groove = new THREE.Mesh(
        geometryCache.torus,
        materials.pistonAluminum,
      );
      groove.scale.set(boreRadiusMm * 0.95, boreRadiusMm * 0.95, 0.15);
      groove.rotation.x = Math.PI / 2; // XY 평면 (수평)
      groove.position.y = ringPositions[i];
      this.ringGrooves.push(groove);
      this.group.add(groove);

      // 링 (두꺼운 원통 — 실제 피스톤 링)
      const ring = new THREE.Mesh(
        geometryCache.torus,
        materials.steel,
      );
      ring.scale.set(boreRadiusMm * 0.96, boreRadiusMm * 0.96, 0.2);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = ringPositions[i];
      this.rings.push(ring);
      this.group.add(ring);
    }

    // 피스톤 핀 (작은 원통, 스커트 중앙 — X 축)
    this.pin = new THREE.Mesh(
      geometryCache.cylinder,
      materials.steel,
    );
    this.pin.scale.set(3, boreRadiusMm * 0.6, 3); // 지름 6mm, 길이 ~50mm
    this.pin.rotation.z = Math.PI / 2; // X 축 (핀 방향)
    this.pin.position.y = -skirtLength * 0.4; // 스커트 하단附近
    this.pin.castShadow = true;
    this.group.add(this.pin);
  }

  /** 엔진 상태 기반 위치/회전 적용 (크랭크 각도 기준 — 임의 보간 아님) */
  applyState(state: EngineRuntimeState): void {
    const cs = state.cylinders[this.options.cylinderNumber - 1];
    if (!cs) return;

    // 피스톤은 실린버 중심축(u)을 따라 왕복运动.
    // 뱅크 A (+X): u = (sin45, cos45, 0); B (−X): u = (−sin45, cos45, 0).
    const bankAngleRad = (45 * Math.PI) / 180;
    const sin = Math.sin(bankAngleRad);
    const cos = Math.cos(bankAngleRad);
    const sign = this.options.bankSign;
    const axisU: [number, number, number] = [sign * sin, cos, 0];

    // 피스톤 핀 위치 = s * u (크랭크 중심 기준)
    const pinX = cs.pistonOffsetMm * axisU[0];
    const pinY = cs.pistonOffsetMm * axisU[1];

    // exploded offset: 피스톤은 실린버 축(u) 방향으로 outward 이동
    const offsetX = this.explodedOffsetMm * axisU[0];
    const offsetY = this.explodedOffsetMm * axisU[1];

    // 피스톤 그룹 위치: 실린버 Z + 피스톤 핀 XY 오프셋 (+ exploded offset)
    this.group.position.set(
      pinX + offsetX,
      pinY + offsetY,
      this.options.zPositionMm,
    );

    // 피스톤은 실린버 축(u) 방향으로 정렬 — 뱅크 각도 ±45°.
    // u = (sign*sin45, cos45, 0) → u와 Y축 사이 각도 = 45°.
    // 피스톤 그룹은 u 방향으로 회전: Y축 기준 −45° (A) 또는 +45° (B).
    const tiltRad = sign === 1 ? -bankAngleRad : bankAngleRad;
    this.group.rotation.z = tiltRad;

    // (링/헤드/스커트/핀은 그룹 내부 — 그룹이 u 방향으로 회전하므로
    //  피스톤은 실린버 축을 따라 정확히 이동한다.)
  }

  /** exploded offset (mm) — when > 0, piston moves outward along cylinder axis */
  public explodedOffsetMm = 0;

  /** visibility 설정 */
  setVisible(visible: boolean) {
    this.group.visible = visible;
  }

  /** opacity 설정 (cylinder focus / x-ray) */
  setOpacity(opacity: number, transparent = true) {
    for (const mesh of [this.head, this.skirt, ...this.rings, ...this.ringGrooves, this.pin]) {
      const mat = mesh.material as THREE.Material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.opacity = opacity;
        mat.transparent = transparent;
        mat.needsUpdate = true;
      }
    }
  }

  /** 하이라이트 (cylinder focus — emissive 추가) */
  setHighlight(highlight: boolean) {
    for (const mesh of [this.head, this.skirt]) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.emissive.set(highlight ? 0x3366ff : 0x000000);
        mat.emissiveIntensity = highlight ? 0.4 : 0;
        mat.needsUpdate = true;
      }
    }
  }
}