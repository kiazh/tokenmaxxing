/**
 * components/ValveAssembly.ts
 *
 * SPEC §4.E: 밸브 — 흡기 1개, 배기 1개 (실린더당), 총 16개.
 * - 밸브 스프링, 밸브 리프터/팔로워运动
 * - 4행정 사이클에 따라 개폐 (SPEC §5: 각 부품 간 동작 관계는 실제 기구학)
 * - 캠 로브 위상과 연동
 */

import * as THREE from 'three';
import { ENGINE_GEOMETRY, getCylinderAxis } from '../core/EngineKinematics';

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

  /** Base positions for coherent lift animation */
  private readonly baseIntakeValveY = 30;
  private readonly baseExhaustValveY = 30;
  private readonly baseSpringY = 15;
  private readonly baseLifterY = 5;

  /** Maximum valve lift in mm (reasonable for engine simulation) */
  private readonly maxIntakeLift = 9.5; // mm
  private readonly maxExhaustLift = 8.5; // mm

  constructor(cylinderId: number) {
    this.group = new THREE.Group();
    this.group.name = `ValveAssembly${cylinderId}`;

    const axis = getCylinderAxis(cylinderId);
    this.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize());

    const getMat = (key: string, params: THREE.MeshStandardMaterialParameters) => {
      if (!this.sharedMaterials.has(key)) {
        const m = new THREE.MeshStandardMaterial(params);
        this.sharedMaterials.set(key, m);
      }
      return this.sharedMaterials.get(key)!;
    };

    const boreR = ENGINE_GEOMETRY.bore / 2;

    // Intake valve (SPEC: one intake valve per cylinder)
    this.intakeValveMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(boreR * 0.35, boreR * 0.35, 60, 24),
      getMat('intakeValve', { color: 0xb4b8c0, metalness: 0.85, roughness: 0.3 })
    );
    this.intakeValveMesh.position.set(-boreR * 0.3, this.baseIntakeValveY, 0); // intake side
    this.group.add(this.intakeValveMesh);

    // Exhaust valve (SPEC: one exhaust valve per cylinder)
    this.exhaustValveMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(boreR * 0.3, boreR * 0.3, 55, 24),
      getMat('exhaustValve', { color: 0x9aa0a8, metalness: 0.8, roughness: 0.4 })
    );
    this.exhaustValveMesh.position.set(boreR * 0.3, this.baseExhaustValveY, 0); // exhaust side
    this.group.add(this.exhaustValveMesh);

    // Valve springs (SPEC: valve spring — 2 per cylinder, intake/exhaust)
    for (let i = 0; i < 2; i++) {
      const spring = new THREE.Mesh(
        new THREE.TorusGeometry(8, 1.5, 6, 24),
        getMat('valveSpring', { color: 0x8f949c, metalness: 0.9, roughness: 0.2 })
      );
      spring.rotation.x = Math.PI / 2;
      spring.position.set(i === 0 ? -boreR * 0.3 : boreR * 0.3, this.baseSpringY, 0);
      this.springMeshes.push(spring);
      this.group.add(spring);
    }

    // Valve lifters/followers (SPEC: valve lifter or follower — 2 per cylinder)
    for (let i = 0; i < 2; i++) {
      const lifter = new THREE.Mesh(
        new THREE.CylinderGeometry(10, 10, 15, 16),
        getMat('valveLifter', { color: 0x7f848c, metalness: 0.9, roughness: 0.2 })
      );
      lifter.position.set(i === 0 ? -boreR * 0.3 : boreR * 0.3, this.baseLifterY, 0);
      this.lifterMeshes.push(lifter);
      this.group.add(lifter);
    }
  }

  /**
   * Valve motion update — linked to 4-stroke cycle (SPEC §4.E).
   *
   * Phase mapping from main.ts:
   *   strokePhase 2 = power, relPhaseDeg 0..180
   *   strokePhase 3 = exhaust, relPhaseDeg 180..360
   *   strokePhase 0 = intake, relPhaseDeg 360..540
   *   strokePhase 1 = compression, relPhaseDeg 540..720
   *
   * Each stroke lasts 180 degrees. Local angle within the current stroke:
   *   local = ((relPhaseDeg % 180) + 180) % 180
   *
   * Intake valve opens during intake (strokePhase===0) with smooth sine lift.
   * Exhaust valve opens during exhaust (strokePhase===3) with smooth sine lift.
   * All other strokes: valves closed (spring return).
   *
   * @param strokePhase 0=intake, 1=compression, 2=power, 3=exhaust
   * @param relPhaseDeg Angle relative to firing TDC within the 720-degree cycle [0,720)
   * @param opts Display options
   */
  update(strokePhase: number, relPhaseDeg: number, opts: ValveOptions): void {
    // Compute local angle within the current 180-degree stroke
    const local = ((relPhaseDeg % 180) + 180) % 180;

    // Valve lift logic based on corrected phase mapping:
    //   Intake valve opens during intake (strokePhase===0)
    //   Exhaust valve opens during exhaust (strokePhase===3)
    //   Smooth sine profile for realistic cam lobe geometry

    const intakeLift = strokePhase === 0
      ? this.maxIntakeLift * Math.sin(Math.PI * local / 180)
      : 0;

    const exhaustLift = strokePhase === 3
      ? this.maxExhaustLift * Math.sin(Math.PI * local / 180)
      : 0;

    // Move intake valve mesh (lift amount in mm, converted to scene units)
    this.intakeValveMesh.position.y = this.baseIntakeValveY + intakeLift;

    // Move exhaust valve mesh
    this.exhaustValveMesh.position.y = this.baseExhaustValveY + exhaustLift;

    // Springs compress coherently with valve lift
    for (let i = 0; i < this.springMeshes.length; i++) {
      const spring = this.springMeshes[i];
      if (i === 0) {
        // Intake spring compresses with intake lift
        spring.position.y = this.baseSpringY - intakeLift * 0.5;
      } else {
        // Exhaust spring compresses with exhaust lift
        spring.position.y = this.baseSpringY - exhaustLift * 0.5;
      }
    }

    // Lifters move with valve lift (OHC cam-driven mechanism)
    for (let i = 0; i < this.lifterMeshes.length; i++) {
      const lifter = this.lifterMeshes[i];
      if (i === 0) {
        // Intake lifter follows intake valve motion
        lifter.position.y = this.baseLifterY + intakeLift * 0.8;
      } else {
        // Exhaust lifter follows exhaust valve motion
        lifter.position.y = this.baseLifterY + exhaustLift * 0.8;
      }
    }

    // Visibility
    this.group.visible = opts.visible;

    // Cylinder focus highlight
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

    // X-ray: internal parts remain opaque (no transparency change needed)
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