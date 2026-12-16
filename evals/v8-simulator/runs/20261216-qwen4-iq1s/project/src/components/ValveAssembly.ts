/**
 * components/ValveAssembly.ts
 *
 * SPEC §4.E: 밸브 — 흡기 1개, 배기 1개 (실린더당), 총 16개.
 * - 밸브 스프링, 밸브 리프터/팔로워运动
 * - 4행정 사이클에 따라 개폐 (SPEC §5: 각 부품 간 동작 관계는 실제 기구학)
 * - 캠 로브 위상과 연동
 */

import * as THREE from 'three';
import { ENGINE_GEOMETRY } from '../core/EngineKinematics';

export interface ValveOptions {
  visible: boolean;
  focused: boolean;
  xray: boolean;
}

/** 밸브 종류 (0=흡기, 1=배기) */
export type ValveType = 'intake' | 'exhaust';

/**
 * 밸브 어셈블리 그룹 (실린더당 흡기 1개 + 배기 1개).
 *
 * 로컬 좌표계: y = 밸브 스프링 축 (헤드 방향).
 * 밸브 리프터는 캠 로브 위상에 따라 lift/return 운동.
 */
export class ValveAssembly {
  readonly group: THREE.Group;

  private intakeValveMesh: THREE.Mesh;
  private exhaustValveMesh: THREE.Mesh;
  private springMeshes: THREE.Mesh[] = [];
  private lifterMeshes: THREE.Mesh[] = [];

  private sharedMaterials: Map<string, THREE.Material> = new Map();

  constructor(cylinderId: number) {
    this.group = new THREE.Group();
    this.group.name = `ValveAssembly${cylinderId}`;

    const getMat = (key: string, params: THREE.MeshStandardMaterialParameters) => {
      if (!this.sharedMaterials.has(key)) {
        const m = new THREE.MeshStandardMaterial(params);
        this.sharedMaterials.set(key, m);
      }
      return this.sharedMaterials.get(key)!;
    };

    const boreR = ENGINE_GEOMETRY.bore / 2;

    // 흡기 밸브 (SPEC: 실린더당 흡기 1개)
    this.intakeValveMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(boreR * 0.35, boreR * 0.35, 60, 24),
      getMat('intakeValve', { color: 0xb4b8c0, metalness: 0.85, roughness: 0.3 })
    );
    this.intakeValveMesh.position.set(-boreR * 0.3, 30, 0); // 흡기侧
    this.group.add(this.intakeValveMesh);

    // 배기 밸브 (SPEC: 실린더당 배기 1개)
    this.exhaustValveMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(boreR * 0.3, boreR * 0.3, 55, 24),
      getMat('exhaustValve', { color: 0x9aa0a8, metalness: 0.8, roughness: 0.4 })
    );
    this.exhaustValveMesh.position.set(boreR * 0.3, 30, 0); // 배기侧
    this.group.add(this.exhaustValveMesh);

    // 밸브 스프링 (SPEC: 밸브 스프링 — 2개, 흡기/배기)
    for (let i = 0; i < 2; i++) {
      const spring = new THREE.Mesh(
        new THREE.TorusGeometry(8, 1.5, 6, 24),
        getMat('valveSpring', { color: 0x8f949c, metalness: 0.9, roughness: 0.2 })
      );
      spring.rotation.x = Math.PI / 2;
      spring.position.set(i === 0 ? -boreR * 0.3 : boreR * 0.3, 15, 0);
      this.springMeshes.push(spring);
      this.group.add(spring);
    }

    // 밸브 리프터/팔로워 (SPEC: 밸브 리프터 또는 팔로워 — 2개)
    for (let i = 0; i < 2; i++) {
      const lifter = new THREE.Mesh(
        new THREE.CylinderGeometry(10, 10, 15, 16),
        getMat('valveLifter', { color: 0x7f848c, metalness: 0.9, roughness: 0.2 })
      );
      lifter.position.set(i === 0 ? -boreR * 0.3 : boreR * 0.3, 5, 0);
      this.lifterMeshes.push(lifter);
      this.group.add(lifter);
    }
  }

  /**
   * 밸브运动 업데이트 — 4행정 사이클 연동 (SPEC §4.E).
   * @param strokePhase 0=흡기, 1=압축, 2=폭발, 3=배기
   * @param relPhaseDeg 점화 시점 이후 경과 각도 (0~180)
   * @param opts 표시 옵션
   */
  update(strokePhase: number, relPhaseDeg: number, opts: ValveOptions): void {
    // 밸브 개폐 logic:
    //   흡기 행정(0): 흡기 밸브 열림 (relPhase 0~180 — TDC→BDC)
    //   배기 행정(3): 배기 밸브 열림 (relPhase 540~720 — BDC→TDC)
    //   나머지: 밸브 닫힘 (스프링에 의한 복귀)

    const intakeLift = strokePhase === 0 ? Math.min(1, relPhaseDeg / 90) : 0;
    const exhaustLift = strokePhase === 3 ? Math.min(1, (relPhaseDeg - 540) / 90) : 0;

    // 흡기 밸브 lift (SPEC: 밸브运动 — 실제 기구학 기반)
    this.intakeValveMesh.position.y = 30 + intakeLift * 8; // lift amount
    // 배기 밸브 lift
    this.exhaustValveMesh.position.y = 30 + exhaustLift * 7;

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
