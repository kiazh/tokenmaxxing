import * as THREE from "three";
import { EngineKinematics, DEG2RAD } from "../core/EngineKinematics";

/**
 * Crankshaft — a real V8 cross-plane crankshaft built procedurally.
 *
 * Structure:
 *   - 4 main journals (between throws), coaxial with Z.
 *   - 4 crank pins at 90° phases (cross-plane). Each pin is shared by two
 *     cylinders (one per bank); the rods sit side-by-side on the pin so there
 *     is no axial interference.
 *   - Crank webs connecting each pin to its main journal.
 *   - Counterweights opposite each pin for balance.
 *   - Flywheel at one end.
 *
 * The whole group rotates about Z by the crank angle; the pins are fixed in
 * the group's local frame, so they orbit correctly as it spins.
 */

export class Crankshaft {
  readonly group: THREE.Group;
  private kin: EngineKinematics;

  constructor(kin: EngineKinematics) {
    this.kin = kin;
    this.group = new THREE.Group();
    this.group.name = "Crankshaft";

    this.buildShaft();
    this.buildThrows();
    this.buildFlywheel();
  }

  /** Update the group's rotation from the crank angle. */
  update(crankAngleRad: number): void {
    this.group.rotation.z = crankAngleRad;
  }

  private buildShaft(): void {
    // Main shaft body (a long cylinder along Z) — represents the main journals
    // region between throws. We'll add individual journal collars later.
    const shaftMat = new THREE.MeshStandardMaterial({
      color: 0x8a8f99,
      metalness: 0.9,
      roughness: 0.35,
    });

    // The shaft spans the length of the engine (from flywheel to front).
    const shaftLen = 0.5;
    const shaftGeo = new THREE.CylinderGeometry(0.028, 0.028, shaftLen, 32);
    shaftGeo.rotateX(Math.PI / 2); // align along Z
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.name = "MainShaft";
    this.group.add(shaft);

    // Main journal collars (4) — slightly larger diameter rings at the throw
    // boundaries.
    const journalMat = new THREE.MeshStandardMaterial({
      color: 0x9aa0ab,
      metalness: 0.85,
      roughness: 0.3,
    });
    const throwZs = this.throwAxialPositions();
    for (const z of throwZs) {
      const collarGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.02, 32);
      collarGeo.rotateX(Math.PI / 2);
      const collar = new THREE.Mesh(collarGeo, journalMat);
      collar.position.set(0, 0, z);
      collar.name = "MainJournal";
      this.group.add(collar);
    }
  }

  /** Axial Z positions of the 4 throws (crank pins). */
  private throwAxialPositions(): number[] {
    // Throws are spaced along Z. We place them symmetrically around the origin.
    const spacing = 0.12;
    return [-1.5, -0.5, 0.5, 1.5].map((k) => k * spacing);
  }

  private buildThrows(): void {
    const pinMat = new THREE.MeshStandardMaterial({
      color: 0xb0b6c2,
      metalness: 0.9,
      roughness: 0.25,
    });
    const webMat = new THREE.MeshStandardMaterial({
      color: 0x70747f,
      metalness: 0.8,
      roughness: 0.45,
    });
    const cwMat = new THREE.MeshStandardMaterial({
      color: 0x5a5e68,
      metalness: 0.7,
      roughness: 0.5,
    });

    const throwZs = this.throwAxialPositions();
    const pinRadius = 0.024; // crank pin diameter ~48mm
    const webThickness = 0.018;

    for (let j = 0; j < 4; j++) {
      const z = throwZs[j];
      // Cross-plane phase: each throw's pin is offset by 90° from the next.
      const phaseDeg = j * 90;
      const phaseRad = phaseDeg * DEG2RAD;

      // Crank pin (fixed in local frame, orbits with group rotation).
      const pinGeo = new THREE.CylinderGeometry(pinRadius, pinRadius, 0.05, 32);
      pinGeo.rotateX(Math.PI / 2);
      const pin = new THREE.Mesh(pinGeo, pinMat);
      // Position the pin at its phase angle in the XY plane.
      pin.position.set(
        Math.cos(phaseRad) * 0.045,
        Math.sin(phaseRad) * 0.045,
        z,
      );
      pin.name = `CrankPin_${j}`;
      this.group.add(pin);

      // Crank web: a plate connecting the pin to the main journal. We model it
      // as a box from the shaft center out to the pin.
      const webGeo = new THREE.BoxGeometry(0.09, 0.05, webThickness);
      const web = new THREE.Mesh(webGeo, webMat);
      web.position.set(
        Math.cos(phaseRad) * 0.045,
        Math.sin(phaseRad) * 0.045,
        z + webThickness / 2,
      );
      web.rotation.z = phaseRad;
      web.name = `CrankWeb_${j}`;
      this.group.add(web);

      // Counterweight: a heavier plate opposite the pin (for balance).
      const cwGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.03, 32, 1, false);
      cwGeo.rotateX(Math.PI / 2);
      const cw = new THREE.Mesh(cwGeo, cwMat);
      cw.position.set(
        -Math.cos(phaseRad) * 0.05,
        -Math.sin(phaseRad) * 0.05,
        z - webThickness / 2 - 0.015,
      );
      cw.name = `Counterweight_${j}`;
      this.group.add(cw);
    }
  }

  private buildFlywheel(): void {
    const flyMat = new THREE.MeshStandardMaterial({
      color: 0x3a3d46,
      metalness: 0.6,
      roughness: 0.55,
    });
    // Flywheel at the rear end (positive Z), a large disc.
    const flyGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.03, 48);
    flyGeo.rotateX(Math.PI / 2);
    const fly = new THREE.Mesh(flyGeo, flyMat);
    fly.position.set(0, 0, 0.3);
    fly.name = "Flywheel";
    this.group.add(fly);

    // Flywheel ring gear (a thin ring with teeth) — decorative.
    const ringGeo = new THREE.TorusGeometry(0.115, 0.008, 8, 48);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x6b6e78,
      metalness: 0.9,
      roughness: 0.3,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(0, 0, 0.3);
    ring.name = "FlywheelRing";
    this.group.add(ring);
  }

  /** Dispose all resources. */
  dispose(): void {
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        (o as THREE.Mesh).geometry?.dispose();
      }
    });
  }
}