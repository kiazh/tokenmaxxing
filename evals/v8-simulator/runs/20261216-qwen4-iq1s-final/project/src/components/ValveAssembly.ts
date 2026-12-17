/**
 * components/ValveAssembly.ts
 *
 * SPEC §4.E: 밸브 — 흡기 1개, 배기 1개 (실린더당), 총 16개.
 * - Detailed valvetrain assembly with realistic valve geometry
 * - Helical valve springs, retainer collars, lifters/followers
 * - 4-stroke cycle opening/closing per SPEC §5
 * - Linked to cam lobe phase via update() API
 */

import * as THREE from 'three';
import { ENGINE_GEOMETRY, getCylinderAxis } from '../core/EngineKinematics';

export interface ValveOptions {
  visible: boolean;
  focused: boolean;
  xray: boolean;
}

/** Valve type (0=intake, 1=exhaust) */
export type ValveType = 'intake' | 'exhaust';

/**
 * Valve assembly group per cylinder (one intake + one exhaust valve).
 *
 * Local coordinate system: Y = valve spring axis (head direction).
 * Lifter/follower motion follows cam lobe phase with lift/return.
 */
export class ValveAssembly {
  readonly group: THREE.Group;

  private intakeValveStem: THREE.Mesh;
  private exhaustValveStem: THREE.Mesh;
  private springGroups: THREE.Group[] = [];
  private lifterMeshes: THREE.Mesh[] = [];
  private retainerMeshes: THREE.Mesh[] = [];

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

    // Intake valve stem (thin shaft, radius 2.5, length 55)
    this.intakeValveStem = new THREE.Mesh(
      new THREE.CylinderGeometry(2.5, 2.5, 55, 16),
      getMat('intakeValve', { color: 0xd8dde4, metalness: 0.96, roughness: 0.18 })
    );
    this.intakeValveStem.position.set(-boreR * 0.3, this.baseIntakeValveY, 0); // intake side (left)
    this.group.add(this.intakeValveStem);

    // Exhaust valve stem (thin shaft, radius 2.5, length 55)
    this.exhaustValveStem = new THREE.Mesh(
      new THREE.CylinderGeometry(2.5, 2.5, 55, 16),
      getMat('exhaustValve', { color: 0xc7c9cc, metalness: 0.96, roughness: 0.18 })
    );
    this.exhaustValveStem.position.set(boreR * 0.3, this.baseExhaustValveY, 0); // exhaust side (right)
    this.group.add(this.exhaustValveStem);

    // Valve springs: helical appearance via stacked torus rings (6-7 per valve)
    for (let i = 0; i < 2; i++) {
      const springGroup = new THREE.Group();
      const ringCount = 7;
      for (let r = 0; r < ringCount; r++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(8, 1.1, 6, 24),
          getMat('valveSpring', { color: 0x8c96a2, metalness: 0.9, roughness: 0.25 })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = r * 2.2; // stack along Y axis
        springGroup.add(ring);
      }
      springGroup.position.set(i === 0 ? -boreR * 0.3 : boreR * 0.3, this.baseSpringY, 0);
      this.springGroups.push(springGroup);
      this.group.add(springGroup);
    }

    // Lifters/followers (cylinders radius 8, height 14) at top of each valve
    for (let i = 0; i < 2; i++) {
      const lifter = new THREE.Mesh(
        new THREE.CylinderGeometry(8, 8, 14, 16),
        getMat('valveLifter', { color: 0x7f848c, metalness: 0.9, roughness: 0.2 })
      );
      lifter.position.set(i === 0 ? -boreR * 0.3 : boreR * 0.3, this.baseLifterY, 0);
      this.lifterMeshes.push(lifter);
      this.group.add(lifter);
    }

    // Retainer collars (small discs at top of springs)
    for (let i = 0; i < 2; i++) {
      const retainer = new THREE.Mesh(
        new THREE.CylinderGeometry(6, 6, 3, 16),
        getMat('retainer', { color: 0x9aa0a8, metalness: 0.85, roughness: 0.3 })
      );
      retainer.position.set(i === 0 ? -boreR * 0.3 : boreR * 0.3, this.baseSpringY + 14, 0);
      this.retainerMeshes.push(retainer);
      this.group.add(retainer);
    }

    // Valve head discs (flared disc radius 12, height 4) at bottom of stems
    for (let i = 0; i < 2; i++) {
      const headDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(12, 12, 4, 24),
        getMat(i === 0 ? 'intakeValve' : 'exhaustValve', { 
          color: i === 0 ? 0xd8dde4 : 0xc7c9cc, 
          metalness: 0.96, 
          roughness: 0.18 
        })
      );
      headDisc.position.set(i === 0 ? -boreR * 0.3 : boreR * 0.3, this.baseIntakeValveY - 27.5, 0);
      this.group.add(headDisc);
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

    // Move intake valve stem (lift amount in mm, converted to scene units)
    this.intakeValveStem.position.y = this.baseIntakeValveY + intakeLift;

    // Move exhaust valve stem
    this.exhaustValveStem.position.y = this.baseExhaustValveY + exhaustLift;

    // Springs compress coherently with valve lift (scale Y slightly)
    for (let i = 0; i < this.springGroups.length; i++) {
      const springGroup = this.springGroups[i];
      if (i === 0) {
        // Intake spring compresses with intake lift
        springGroup.position.y = this.baseSpringY - intakeLift * 0.5;
        springGroup.scale.y = 1 - (intakeLift / this.maxIntakeLift) * 0.15;
      } else {
        // Exhaust spring compresses with exhaust lift
        springGroup.position.y = this.baseSpringY - exhaustLift * 0.5;
        springGroup.scale.y = 1 - (exhaustLift / this.maxExhaustLift) * 0.15;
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

    // Retainers move with lifters (spring compression point)
    for (let i = 0; i < this.retainerMeshes.length; i++) {
      const retainer = this.retainerMeshes[i];
      if (i === 0) {
        retainer.position.y = this.baseSpringY + 14 + intakeLift * 0.8;
      } else {
        retainer.position.y = this.baseSpringY + 14 + exhaustLift * 0.8;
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