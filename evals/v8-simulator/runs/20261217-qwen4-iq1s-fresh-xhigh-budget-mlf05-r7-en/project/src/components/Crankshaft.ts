/**
 * 크랭크 shaft — 실제 V8 교면 구조로 모델링.
 *
 * 메인 저널 / 크랭크핀 / 크랭크 웹 / 카운터웨이트 / 플라이휠.
 * 크랭크는 엔진 종축(Z) 주위로 회전한다.
 *
 * 교면 구조: 각 크랭크핀은 두 실린버(한 뱅크씩)를.shared.
 * 커넥팅 로드는 축간 간섭이 없도록 배치.
 */

import * as THREE from 'three';
import { EngineMaterials, GeometryCache } from './Materials';
import { EngineRuntimeState } from '../core/EngineSimulation';

export interface CrankshaftOptions {
  /** 크랭크 반경 (mm) */
  crankRadiusMm: number;
  /** 메인 저널 지름 (mm) */
  mainJournalDiameterMm: number;
  /** 크랭크핀 지름 (mm) */
  crankPinDiameterMm: number;
  /** 크랭크 웹 두께 (mm) */
  webThicknessMm: number;
  /** 카운터웨이트 부피 (mm³ — 대략) */
  counterweightVolumeMm3: number;
  /** 플라이휠 지름 (mm) */
  flywheelDiameterMm: number;
  /** 크랭크핀 위상각 (도, 4개: 0/90/180/270 — 교면) */
  crankPinPhases: number[];
  /** 실린버 ↔ 크랭크핀 매핑 (교면 구조) */
  cylinderCrankPinMapping: Record<number, number>;
}

/** 크랭크 shaft Object3D 그룹 */
export class Crankshaft {
  readonly group: THREE.Group;
  private options: CrankshaftOptions;
  private materials: EngineMaterials;
  private geometryCache: GeometryCache;

  /** 메인 저널 (Z 축 — 크랭크가 회전하는 축) */
  private mainJournals: THREE.Mesh[] = [];
  /** 크랭크핀 (4개, XY 평면에서 회전) */
  private crankPins: THREE.Mesh[] = [];
  /** 크랭크 웹 (크랭크핀 ↔ 메인 저널 연결) */
  private webs: THREE.Mesh[] = [];
  /** 카운터웨이트 (평발 — 균형) */
  private counterweights: THREE.Mesh[] = [];
  /** 플라이휠 (후단, Z 축) */
  private flywheel: THREE.Mesh;

  constructor(
    options: CrankshaftOptions,
    materials: EngineMaterials,
    geometryCache: GeometryCache,
  ) {
    this.options = options;
    this.materials = materials;
    this.geometryCache = geometryCache;

    this.group = new THREE.Group();
    this.group.name = 'Crankshaft';

    const crankRadius = options.crankRadiusMm;
    const mainJournalRadius = options.mainJournalDiameterMm / 2;
    const crankPinRadius = options.crankPinDiameterMm / 2;
    const webThickness = options.webThicknessMm;

    // 메인 저널 (Z 축 — 크랭크가 회전하는 축, 5개: 1~4 + 후단)
    // — 단순화: 메인 저널은 Z 축을 따라 정적 (회전하지 않음).
    for (let i = 0; i < 5; i++) {
      const journal = new THREE.Mesh(
        geometryCache.cylinder,
        materials.steel,
      );
      journal.scale.set(mainJournalRadius * 2, mainJournalRadius * 2, 1);
      journal.rotation.x = Math.PI / 2; // Z 축 (크랭크 축)
      journal.position.z = (i - 2) * crankRadius * 1.5; // Z 위치
      this.mainJournals.push(journal);
      this.group.add(journal);
    }

    // 크랭크핀 (4개, XY 평면에서 회전 — 교면: 0/90/180/270° 위상)
    for (let i = 0; i < 4; i++) {
      const pin = new THREE.Mesh(
        geometryCache.cylinder,
        materials.steel,
      );
      pin.scale.set(crankPinRadius * 2, crankPinRadius * 2, 1);
      pin.rotation.x = Math.PI / 2; // Z 축 (크랭크핀은 Z에 평행)
      this.crankPins.push(pin);
      this.group.add(pin);
    }

    // 크랭크 웹 (크랭크핀 ↔ 메인 저널 연결 — 박스, 교면 구조)
    for (let i = 0; i < 4; i++) {
      const web = new THREE.Mesh(
        geometryCache.box,
        materials.steel,
      );
      web.scale.set(crankRadius * 1.2, crankRadius * 1.2, webThickness);
      this.webs.push(web);
      this.group.add(web);
    }

    // 카운터웨이트 (평발 — 균형, 4개: 각 크랭크핀 반대편)
    for (let i = 0; i < 4; i++) {
      const cw = new THREE.Mesh(
        geometryCache.sphere,
        materials.steel,
      );
      cw.scale.set(crankRadius * 0.8, crankRadius * 0.8, crankRadius * 0.5);
      this.counterweights.push(cw);
      this.group.add(cw);
    }

    // 플라이휠 (후단, Z 축 — 크랭크와 함께 회전)
    this.flywheel = new THREE.Mesh(
      geometryCache.cylinder,
      materials.flywheelSteel,
    );
    const flywheelRadius = options.flywheelDiameterMm / 2;
    this.flywheel.scale.set(flywheelRadius * 2, flywheelRadius * 2, 1);
    this.flywheel.rotation.x = Math.PI / 2; // Z 축
    this.flywheel.position.z = crankRadius * 3; // 후단 (양수 Z)
    this.flywheel.castShadow = true;
    this.flywheel.receiveShadow = true;
    this.group.add(this.flywheel);
  }

  /** 엔진 상태 기반 회전 적용 (크랭크 각도 기준 — 임의 보간 아님) */
  applyState(state: EngineRuntimeState): void {
    // 크랭크는 Z 축 주위로 회전. 크랭크 각도 = state.crankAngleDeg.
    // — 단순화: 크랭크 shaft 그룹은 Z 축 주위로 회전 (크랭크 각도).
    this.group.rotation.z = (state.crankAngleDeg * Math.PI) / 180;

    // 각 크랭크핀은 실린버 위상에 따라 배치 (교면 구조: 0/90/180/270°).
    // — 실제: 각 크랭크핀은 메인 저널과 웹을 통해 연결.
    // — 단순화: 크랭크핀 위치는 크랭크 각도 + 위상에 따라 계산.
    for (let i = 0; i < 4; i++) {
      const phase = this.options.crankPinPhases[i];
      const phaseRad = (phase * Math.PI) / 180;
      const crankRadius = this.options.crankRadiusMm;

      // 크랭크핀 위치 (XY 평면, 크랭크 중심 기준)
      const pinX = crankRadius * Math.cos(phaseRad + state.crankAngleDeg * Math.PI / 180);
      const pinY = crankRadius * Math.sin(phaseRad + state.crankAngleDeg * Math.PI / 180);

      // 크랭크핀 그룹 위치 (Z 축에 평행, XY 오프셋)
      this.crankPins[i].position.set(pinX, pinY, 0);

      // 웹: 크랭크핀 ↔ 메인 저널 연결 (박스, XY 오프셋)
      this.webs[i].position.set(pinX * 0.5, pinY * 0.5, 0);
      this.webs[i].rotation.z = phaseRad + state.crankAngleDeg * Math.PI / 180;

      // 카운터웨이트: 각 크랭크핀 반대편 (평발 — 균형)
      this.counterweights[i].position.set(
        -pinX * 0.7,
        -pinY * 0.7,
        0,
      );
    }

    // 플라이휠: Z 축에 평행, 크랭크와 함께 회전 (단순화: 그룹이 이미 회전).
    this.flywheel.position.z = this.options.crankRadiusMm * 3;
  }

  /** visibility 설정 */
  setVisible(visible: boolean) {
    this.group.visible = visible;
  }

  /** opacity 설정 */
  setOpacity(opacity: number, transparent = true) {
    for (const mesh of [...this.mainJournals, ...this.crankPins, ...this.webs, ...this.counterweights, this.flywheel]) {
      const mat = mesh.material as THREE.Material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.opacity = opacity;
        mat.transparent = transparent;
        mat.needsUpdate = true;
      }
    }
  }

  /** 하이라이트 (cylinder focus — 해당 실린버의 크랭크핀 강조) */
  setHighlight(highlight: boolean, cylinderNumber?: number) {
    // — 단순화: 전체 크랭크에 하이라이트 (실린버별 크랭크핀는 별도).
    for (const mesh of [...this.crankPins, ...this.webs]) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.emissive.set(highlight ? 0x3366ff : 0x000000);
        mat.emissiveIntensity = highlight ? 0.3 : 0;
        mat.needsUpdate = true;
      }
    }
  }
}