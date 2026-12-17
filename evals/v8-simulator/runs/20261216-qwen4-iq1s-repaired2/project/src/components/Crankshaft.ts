/**
 * components/Crankshaft.ts
 *
 * SPEC §4.D: Crankshaft — V8 cross-plane structure.
 * - Main journals, crank pins, webs, counterweights, flywheel
 * - Engine length axis (x) as the crank rotation axis
 * - Both banks' paired cylinders share a crank pin (cross-plane)
 * - No axial interference between connecting rods
 *
 * Corrected pin geometry:
 * - Crank axis X. Crank radius r = 40 mm.
 * - Pin stations along X for cylinder pairs:
 *     x = -120 (cyl 1/2, phase  45°)
 *     x =  -40 (cyl 3/4, phase 135°)
 *     x =  +40 (cyl 5/6, phase 315°)
 *     x = +120 (cyl 7/8, phase 225°)
 * - q = (0, r*sin(phaseRad + crankRotRad), r*cos(phaseRad + crankRotRad))
 *   The whole group rotates about X by crankAngleRad; each throw's pin is
 *   placed at the local radial offset (y = r*sin(phaseRad), z = r*cos(phaseRad)).
 * - Crank pins are cylinders along X (rotation.z = Math.PI/2) positioned at
 *   their radial offset and x station, NOT on the axis center.
 * - Webs connect the main axis to the pin at each station; counterweights sit
 *   opposite the pin (~180° offset) with the correct phase per station.
 * - Main journals at x = -160, -80, 0, 80, 160 along the axis.
 * - Flywheel on +X at x = 200, radius 90–110 mm, visually centered at the axis.
 */

import * as THREE from 'three';
import { ENGINE_GEOMETRY } from '../core/EngineKinematics';

export interface CrankshaftOptions {
  visible: boolean;
  xray: boolean;
}

/**
 * Crankshaft group.
 *
 * Local coordinate system: x = engine length axis (crank rotation axis).
 * Crank pins rotate in the y-z plane (cross-plane: pin phases 45/135/315/225).
 */
export class Crankshaft {
  readonly group: THREE.Group;

  private mainJournalMeshes: THREE.Mesh[] = [];
  private crankPinMeshes: THREE.Mesh[] = [];
  private webMeshes: THREE.Mesh[] = [];
  private counterWeightMeshes: THREE.Mesh[] = [];
  private flywheelMesh: THREE.Mesh;

  private sharedMaterials: Map<string, THREE.Material> = new Map();

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'Crankshaft';

    const getMat = (key: string, params: THREE.MeshStandardMaterialParameters) => {
      if (!this.sharedMaterials.has(key)) {
        const m = new THREE.MeshStandardMaterial(params);
        this.sharedMaterials.set(key, m);
      }
      return this.sharedMaterials.get(key)!;
    };

    const crankR = ENGINE_GEOMETRY.crankRadius; // 40 mm

    // Main journals (SPEC: main journals — x-axis direction, crank rotation supports)
    for (let i = 0; i < 5; i++) {
      const journal = new THREE.Mesh(
        new THREE.CylinderGeometry(22, 22, 40, 32),
        getMat('mainJournal', { color: 0x9aa0a8, metalness: 0.9, roughness: 0.3 })
      );
      journal.rotation.z = Math.PI / 2; // x-axis direction
      journal.position.x = -160 + i * 80; // -160, -80, 0, 80, 160 (mm)
      this.mainJournalMeshes.push(journal);
      this.group.add(journal);
    }

    // Crank pins (SPEC: crank pins — 4 throws, phases per corrected geometry)
    // Cross-plane: each pin rotates in the y-z plane, placed at its radial offset.
    const throwStations = [
      { x: -120, phaseDeg: 45 },   // cyl 1/2
      { x: -40,  phaseDeg: 135 },  // cyl 3/4
      { x: 40,   phaseDeg: 315 },  // cyl 5/6
      { x: 120,  phaseDeg: 225 },  // cyl 7/8
    ];

    for (const t of throwStations) {
      const phaseRad = (t.phaseDeg * Math.PI) / 180;
      const pin = new THREE.Mesh(
        new THREE.CylinderGeometry(16, 16, 30, 24),
        getMat('crankPin', { color: 0x8f949c, metalness: 0.95, roughness: 0.2 })
      );
      pin.rotation.z = Math.PI / 2; // x-axis direction (crank pin axis)
      pin.position.x = t.x;
      pin.position.y = crankR * Math.sin(phaseRad);
      pin.position.z = crankR * Math.cos(phaseRad);
      this.crankPinMeshes.push(pin);
      this.group.add(pin);
    }

    // Crank webs (SPEC: crank webs — connection between journal and pin)
    // Each web spans from the main axis to its throw's pin at the correct phase.
    for (const t of throwStations) {
      const phaseRad = (t.phaseDeg * Math.PI) / 180;
      const pinY = crankR * Math.sin(phaseRad);
      const pinZ = crankR * Math.cos(phaseRad);

      const web = new THREE.Mesh(
        new THREE.BoxGeometry(20, crankR * 2 + 10, 8),
        getMat('web', { color: 0xa8acb4, metalness: 0.85, roughness: 0.4 })
      );
      web.position.x = t.x;
      web.position.y = pinY / 2;
      web.position.z = pinZ / 2;

      // Orient the web so its long axis points from the main journal to the pin.
      const dir = new THREE.Vector3(0, pinY, pinZ).normalize();
      const angle = Math.atan2(pinY, pinZ);
      web.rotation.x = -angle; // rotate about x so +y aligns with the pin direction

      this.webMeshes.push(web);
      this.group.add(web);
    }

    // Counterweights (SPEC: counterweights — balancing masses)
    // Placed opposite each throw's pin (~180° offset) at the correct phase.
    for (const t of throwStations) {
      const phaseRad = (t.phaseDeg * Math.PI) / 180;
      const cw = new THREE.Mesh(
        new THREE.CylinderGeometry(30, 30, 12, 24),
        getMat('counterWeight', { color: 0x7f848c, metalness: 0.8, roughness: 0.5 })
      );
      cw.rotation.z = Math.PI / 2;
      cw.position.x = t.x;
      // Opposite the pin: radial direction offset ~180° from the pin phase.
      cw.position.y = -crankR * Math.sin(phaseRad);
      cw.position.z = -crankR * Math.cos(phaseRad);
      this.counterWeightMeshes.push(cw);
      this.group.add(cw);
    }

    // Flywheel (SPEC: flywheel — rear end, connected to the crank)
    this.flywheelMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(100, 100, 25, 48),
      getMat('flywheel', { color: 0x6f747c, metalness: 0.7, roughness: 0.6 })
    );
    this.flywheelMesh.rotation.z = Math.PI / 2;
    this.flywheelMesh.position.x = 200; // rear end (+X)
    this.group.add(this.flywheelMesh);

    // Crankshaft body (x-axis — rotation axis)
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(18, 18, 360, 32),
      getMat('shaft', { color: 0x9aa0a8, metalness: 0.9, roughness: 0.3 })
    );
    shaft.rotation.z = Math.PI / 2;
    this.group.add(shaft);
  }

  /**
   * Crankshaft rotation update.
   * @param crankAngleDeg Crank rotation angle (degrees)
   * @param opts Display options
   */
  update(crankAngleDeg: number, opts: CrankshaftOptions): void {
    // Crankshaft rotates about the engine length axis (x) — SPEC §4.D
    this.group.rotation.x = (crankAngleDeg * Math.PI) / 180;

    // Visibility
    this.group.visible = opts.visible;

    // X-ray: internals remain opaque (SPEC §8)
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