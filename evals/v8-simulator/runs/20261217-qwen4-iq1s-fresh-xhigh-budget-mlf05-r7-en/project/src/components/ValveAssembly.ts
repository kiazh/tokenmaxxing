/**
 * 밸브 어셈블리 — 인테이크· egzhaust 밸브 / 스프링 / 리프터.
 *
 * 각 실린버당 1개 인테이크· 1개 egzhaust 밸브 (총 16개).
 * 밸브는 4-스트로크 사이클에 따라 열려/닫힌다.
 * 캠 로베 ↔ 리프터 ↔ 밸브 스프링의 실제 운동학 기반.
 */

import * as THREE from 'three';
import { EngineMaterials, GeometryCache } from './Materials';
import { EngineRuntimeState } from '../core/EngineSimulation';

export interface ValveAssemblyOptions {
  /** 실린버 번호 (1~8) */
  cylinderNumber: number;
  /** 밸브 종류 (intake / exhaust) */
  valveType: 'intake' | 'exhaust';
  /** 뱅크 부호 (A=+1, B=−1) */
  bankSign: 1 | -1;
  /** 실린버 Z 위치 (mm) */
  zPositionMm: number;
  /** 밸브 stem 지름 (mm) */
  stemDiameterMm: number;
  /** 밸브 head 지름 (mm) */
  headDiameterMm: number;
  /** 밸브 리프트 최대 (mm) */
  maxLiftMm: number;
  /** 밸브 스프링 길이 (mm) */
  springLengthMm: number;
}

/** 밸브 어셈블리 Object3D 그룹 */
export class ValveAssembly {
  readonly group: THREE.Group;
  private options: ValveAssemblyOptions;
  private materials: EngineMaterials;
  private geometryCache: GeometryCache;

  /** 밸브 stem (길게 — head 아래로) */
  private stem: THREE.Mesh;
  /** 밸브 head (stem 하단, 원통) */
  private head: THREE.Mesh;
  /** 밸브 스프링 (coiled — torus stack 또는 cylinder) */
  private spring: THREE.Mesh;
  /** 밸브 리프터/포롤로 (캠 로베와 연결) */
  private lifter: THREE.Mesh;

  constructor(
    options: ValveAssemblyOptions,
    materials: EngineMaterials,
    geometryCache: GeometryCache,
  ) {
    this.options = options;
    this.materials = materials;
    this.geometryCache = geometryCache;

    this.group = new THREE.Group();
    this.group.name = `Valve_${options.cylinderNumber}_${options.valveType}`;

    const stemRadius = options.stemDiameterMm / 2;
    const headRadius = options.headDiameterMm / 2;
    const springLength = options.springLengthMm;

    // 밸브 stem (원통, head 위로 — 길게)
    this.stem = new THREE.Mesh(
      geometryCache.cylinder,
      materials.valveSteel,
    );
    this.stem.scale.set(stemRadius * 2, springLength * 1.5, stemRadius * 2);
    this.stem.position.y = springLength * 0.75; // stem 위 (양수 Y)
    this.stem.castShadow = true;
    this.group.add(this.stem);

    // 밸브 head (원통, stem 하단 — head 지름)
    this.head = new THREE.Mesh(
      geometryCache.cylinder,
      materials.valveSteel,
    );
    this.head.scale.set(headRadius * 2, headRadius * 0.6, headRadius * 2);
    this.head.position.y = 0; // head 위치 (0 — 밸브 시일 위치)
    this.head.castShadow = true;
    this.head.receiveShadow = true;
    this.group.add(this.head);

    // 밸브 스프링 (coiled — 단순화: torus stack 또는 cylinder)
    this.spring = new THREE.Mesh(
      geometryCache.cylinder,
      materials.springSteel,
    );
    this.spring.scale.set(headRadius * 0.8, springLength, headRadius * 0.8);
    this.spring.position.y = springLength * 0.5; // 스프링 위치 (stem 사이)
    this.spring.castShadow = true;
    this.group.add(this.spring);

    // 밸브 리프터/포롤로 (캠 로베와 연결 — 원통, 상단)
    this.lifter = new THREE.Mesh(
      geometryCache.cylinder,
      materials.steel,
    );
    this.lifter.scale.set(stemRadius * 1.5, stemRadius * 3, stemRadius * 1.5);
    this.lifter.position.y = springLength * 1.2; // 리프터 위치 (stem 상단)
    this.lifter.castShadow = true;
    this.group.add(this.lifter);
  }

  /** exploded offset (mm) — when > 0, valve moves outward along cylinder axis */
  public explodedOffsetMm = 0;

  /** 엔진 상태 기반 밸브 리프트/스프링 압축 적용 (크랭크 각도 기준 — 임의 보간 아님) */
  applyState(state: EngineRuntimeState): void {
    const cs = state.cylinders[this.options.cylinderNumber - 1];
    if (!cs) return;

    // 밸브 리프트: intake/exhaust valve lift (0~1, 0 = 닫힘).
    // — 실제: 캠 로베 ↔ 리프터 ↔ 밸브 스프링의 운동학 기반.
    const lift = this.options.valveType === 'intake'
      ? cs.valveLift.intake
      : cs.valveLift.exhaust;

    // 밸브 리프트 최대 (mm) — lift * maxLiftMm.
    const liftMm = lift * this.options.maxLiftMm;

    // 밸브는 실린버 축(u) 방향으로 열려/닫힌다.
    // — 밸브 stem은 u 방향으로 이동 (open = lift).
    // — 단순화: 밸브 그룹은 u 방향으로 기울고 (±45° 뱅크 각도),
    //   밸브는 lift에 따라 u 방향으로 이동.
    const bankAngleRad = (45 * Math.PI) / 180;
    const sin = Math.sin(bankAngleRad);
    const cos = Math.cos(bankAngleRad);
    const sign = this.options.bankSign;
    const axisU: [number, number, number] = [sign * sin, cos, 0];

    // 밸브 그룹 위치: 실린버 Z + 밸브 시일 위치 (u 방향 오프셋)
    // — 단순화: 밸브는 u 방향으로 이동 (lift).
    // exploded offset: 밸브는 u 방향으로 outward 이동.
    const offsetX = this.explodedOffsetMm * axisU[0];
    const offsetY = this.explodedOffsetMm * axisU[1];

    this.group.position.set(
      axisU[0] * liftMm + offsetX,
      axisU[1] * liftMm + offsetY,
      this.options.zPositionMm,
    );

    // 밸브 그룹은 u 방향으로 기울고 (±45° 뱅크 각도).
    const tiltRad = sign === 1 ? -bankAngleRad : bankAngleRad;
    this.group.rotation.z = tiltRad;

    // 밸브 스프링 압축: lift에 따라 스프링 길이 감소 (스프링 compress).
    // — 단순화: 스프링 scale.y 감소 (lift에 비례).
    const springCompression = 1 - lift * 0.3; // lift에 따라 30% compress
    this.spring.scale.y = this.options.springLengthMm * springCompression / this.options.springLengthMm;
    // — 실제: 스프링은 lift에 따라 compress (스프링 rate).
    // — 단순화: 스프링 scale.y = 1 − lift * 0.3.

    // 밸브 리프터: lift에 따라 이동 (캠 로베와 연결).
    this.lifter.position.y = this.options.springLengthMm * 1.2 + liftMm;
  }

  /** visibility 설정 */
  setVisible(visible: boolean) {
    this.group.visible = visible;
  }

  /** opacity 설정 */
  setOpacity(opacity: number, transparent = true) {
    for (const mesh of [this.stem, this.head, this.spring, this.lifter]) {
      const mat = mesh.material as THREE.Material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.opacity = opacity;
        mat.transparent = transparent;
        mat.needsUpdate = true;
      }
    }
  }

  /** 하이라이트 (cylinder focus — 해당 실린버의 밸브 강조) */
  setHighlight(highlight: boolean) {
    for (const mesh of [this.stem, this.head]) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.emissive.set(highlight ? 0x3366ff : 0x000000);
        mat.emissiveIntensity = highlight ? 0.4 : 0;
        mat.needsUpdate = true;
      }
    }
  }
}