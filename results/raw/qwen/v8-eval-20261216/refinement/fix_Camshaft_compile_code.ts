/**
 * components/Camshaft.ts
 *
 * SPEC §4.E: Camshaft and Valves — cam lobes, intake/exhaust valve motion.
 * - Camshaft rotation speed is exactly 1/2 of the crankshaft (SPEC §4.E)
 * - One camshaft per bank, total 2 camshafts
 * - Valves open/close according to the 4-stroke cycle
 */

import * as THREE from 'three';
import { ENGINE_GEOMETRY } from '../core/EngineKinematics';

export interface CamshaftOptions {
  visible: boolean;
  xray: boolean;
}

/**
 * Camshaft group (one per bank — total 2).
 *
 * Local coordinate system: x = camshaft length axis (parallel to crankshaft).
 * Cam lobes rotate in the y-z plane, linked to valve opening phase.
 */
export class Camshaft {
  readonly group: THREE.Group;

  private camShaftMeshes: THREE.Object3D[] = [];
  private camLobeMeshes: THREE.Object3D[] = [];

  private sharedMaterials: Map<string, THREE.Material> = new Map();

  constructor(bankIndex: number) {
    this.group = new THREE.Group();
    this.group.name = `CamshaftBank${bankIndex}`;

    const getMat = (key: string, params: THREE.MeshStandardMaterialParameters) => {
      if (!this.sharedMaterials.has(key)) {
        const m = new THREE.MeshStandardMaterial(params);
        this.sharedMaterials.set(key, m);
      }
      return this.sharedMaterials.get(key)!;
    };

    // Camshaft body (x-axis — SPEC: one camshaft per bank)
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(8, 8, 270, 32),
      getMat('camShaft', { color: 0xd0d6de, metalness: 0.95, roughness: 0.18 })
    );
    shaft.rotation.z = Math.PI / 2;
    shaft.position.x = -10; // center from -145 to 125
    this.camShaftMeshes.push(shaft);
    this.group.add(shaft);

    // Main journals (5 collars radius 12 at x -135,-70,0,70,120)
    const journalPositions = [-135, -70, 0, 70, 120];
    for (const jp of journalPositions) {
      const journal = new THREE.Mesh(
        new THREE.CylinderGeometry(12, 12, 8, 32),
        getMat('journal', { color: 0xb4bcc6, metalness: 0.9, roughness: 0.25 })
      );
      journal.rotation.z = Math.PI / 2;
      journal.position.x = jp;
      this.camShaftMeshes.push(journal);
      this.group.add(journal);
    }

    // Timing gear at x=-145 radius 30 length 9 with 24 teeth
    const gearBase = new THREE.Mesh(
      new THREE.CylinderGeometry(30, 30, 9, 32),
      getMat('gear', { color: 0x8e97a2, metalness: 0.9, roughness: 0.3 })
    );
    gearBase.rotation.z = Math.PI / 2;
    gearBase.position.x = -145;
    this.camShaftMeshes.push(gearBase);
    this.group.add(gearBase);

    // Gear teeth (24 small boxes around rim)
    const toothMat = getMat('gearTooth', { color: 0x8e97a2, metalness: 0.9, roughness: 0.3 });
    for (let t = 0; t < 24; t++) {
      const angle = (t / 24) * Math.PI * 2;
      const tooth = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 1.5, 9),
        toothMat
      );
      tooth.position.set(-145, Math.cos(angle) * 30, Math.sin(angle) * 30);
      tooth.rotation.x = angle;
      this.camShaftMeshes.push(tooth);
      this.group.add(tooth);
    }

    // Cam lobes (SPEC: cam lobes — valve opening phase)
    // Each bank has 4 cylinders × intake/exhaust = 8 lobes
    // Cylinder x stations: [-120, -40, 40, 120]
    const cylinderStations = [-120, -40, 40, 120];
    const lobePhaseOffset = bankIndex === 0 ? 0 : 90; // degrees

    for (let c = 0; c < 4; c++) {
      const stationX = cylinderStations[c];

      // Intake lobe (offset -7mm from station)
      const intakeLobeGroup = new THREE.Group();
      intakeLobeGroup.position.x = stationX - 7;
      this.buildLobe(intakeLobeGroup, getMat('camLobe', { color: 0xd0d6de, metalness: 0.95, roughness: 0.18 }), lobePhaseOffset + c * 30);
      this.camLobeMeshes.push(intakeLobeGroup);
      this.group.add(intakeLobeGroup);

      // Exhaust lobe (offset +7mm from station)
      const exhaustLobeGroup = new THREE.Group();
      exhaustLobeGroup.position.x = stationX + 7;
      this.buildLobe(exhaustLobeGroup, getMat('camLobe', { color: 0xd0d6de, metalness: 0.95, roughness: 0.18 }), lobePhaseOffset + c * 30 + 15);
      this.camLobeMeshes.push(exhaustLobeGroup);
      this.group.add(exhaustLobeGroup);
    }
  }

  /**
   * Build a single cam lobe subgroup with asymmetric pear/egg-shaped profile.
   * @param group The lobe group to populate
   * @param material The shared material for the lobe
   * @param phaseDeg Phase angle in degrees for eccentric rotation
   */
  private buildLobe(
    group: THREE.Group,
    material: THREE.Material,
    phaseDeg: number
  ): void {
    // Base cylinder radius 11 length 9 along X
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(11, 11, 9, 32),
      material
    );
    base.rotation.z = Math.PI / 2;
    group.add(base);

    // Rounded lobe tip: sphere radius 6 offset radially ~7mm in Y
    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(6, 16, 16),
      material
    );
    tip.position.y = 7; // radial offset
    group.add(tip);

    // Rotate lobe subgroup around X to create eccentric profile
    const phaseRad = (phaseDeg * Math.PI) / 180;
    group.rotation.x = phaseRad;
  }

  /**
   * Camshaft rotation update.
   * @param camAngleDeg Cam angle (1/2 of crank — SPEC §4.E)
   * @param opts Display options
   */
  update(camAngleDeg: number, opts: CamshaftOptions): void {
    // Camshaft rotates around x-axis center (parallel to crankshaft)
    this.group.rotation.x = (camAngleDeg * Math.PI) / 180;

    // Visibility
    this.group.visible = opts.visible;

    // X-ray: internal parts opaque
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