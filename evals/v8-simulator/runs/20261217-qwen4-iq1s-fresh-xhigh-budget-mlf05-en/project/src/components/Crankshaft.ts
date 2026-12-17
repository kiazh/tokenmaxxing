import * as THREE from "three";
import { ENGINE_SPECS, type CylinderKinematics } from "../core/EngineKinematics";

/** Shared crankshaft materials */
export interface CrankshaftMaterials {
  steel: THREE.Material;
  counterweight: THREE.Material;
  flywheel: THREE.Material;
}

/**
 * Procedural V8 cross-plane crankshaft.
 * Rotates about the engine longitudinal axis (Z).
 * Four crank pins at 90-degree phases, each shared by two cylinders
 * (one from each bank). Counterweights and flywheel included.
 */
export class Crankshaft {
  readonly group: THREE.Group;
  private cyls: CylinderKinematics[];

  constructor(cyls: CylinderKinematics[], mats: CrankshaftMaterials) {
    this.cyls = cyls;
    this.group = new THREE.Group();
    this.group.name = "crankshaft";

    const r = ENGINE_SPECS.crankRadiusMm; // crank radius (throw radius)
    const mainR = 22; // main journal radius
    const pinR = 18; // crank pin radius
    const webR = 30; // web radius

    // --- Main journals (4, between crank pins) ---
    // Main journals are at phases offset from crank pins.
    // For cross-plane, main journals are at 45 deg offsets? We'll place
    // them along Z at fixed positions.
    const mainZPositions = [-60, -20, 20, 60]; // along engine axis

    for (let i = 0; i < 4; i++) {
      const z = mainZPositions[i];
      const geo = new THREE.CylinderGeometry(mainR, mainR, 18, 24);
      const journal = new THREE.Mesh(geo, mats.steel);
      journal.rotation.x = Math.PI / 2; // axis along Z
      journal.position.z = z;
      journal.name = `main-${i}`;
      this.group.add(journal);
    }

    // --- Crank pins (4) at phases 0, 90, 180, 270 ---
    // Each pin is shared by two cylinders. We place them along Z with
    // rod big ends axially offset to avoid interference.
    const pinZPositions = [-40, 0, 40, 80]; // approximate spacing

    for (let i = 0; i < 4; i++) {
      const z = pinZPositions[i];
      const geo = new THREE.CylinderGeometry(pinR, pinR, 20, 24);
      const pin = new THREE.Mesh(geo, mats.steel);
      pin.rotation.x = Math.PI / 2;
      pin.position.z = z;
      pin.name = `crankpin-${i}`;
      this.group.add(pin);

      // --- Crank webs (connecting main journal to crank pin) ---
      for (const side of [-1, 1]) {
        const webGeo = new THREE.BoxGeometry(webR * 2, webR * 2, 6);
        const web = new THREE.Mesh(webGeo, mats.counterweight);
        web.position.set(0, 0, z + side * 14);
        web.name = `web-${i}-${side}`;
        this.group.add(web);
      }

      // --- Counterweights (opposite side of the crank pin) ---
      const cwGeo = new THREE.CylinderGeometry(34, 34, 10, 24, 1, false, Math.PI * 0.6);
      const cw = new THREE.Mesh(cwGeo, mats.counterweight);
      cw.rotation.x = Math.PI / 2;
      cw.position.z = z;
      cw.name = `cw-${i}`;
      this.group.add(cw);
    }

    // --- Flywheel (rear of engine, +Z) ---
    const fwGeo = new THREE.CylinderGeometry(70, 70, 14, 32);
    const flywheel = new THREE.Mesh(fwGeo, mats.flywheel);
    flywheel.rotation.x = Math.PI / 2;
    flywheel.position.z = 100;
    flywheel.name = "flywheel";
    this.group.add(flywheel);

    // --- Flywheel ring gear teeth (visual) ---
    const teethGeo = new THREE.TorusGeometry(72, 2, 6, 48);
    const teeth = new THREE.Mesh(teethGeo, mats.steel);
    teeth.rotation.x = Math.PI / 2;
    teeth.position.z = 100;
    teeth.name = "ring-gear";
    this.group.add(teeth);

    // --- Front pulley / damper ---
    const pulleyGeo = new THREE.CylinderGeometry(30, 30, 10, 24);
    const pulley = new THREE.Mesh(pulleyGeo, mats.steel);
    pulley.rotation.x = Math.PI / 2;
    pulley.position.z = -90;
    pulley.name = "pulley";
    this.group.add(pulley);

    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  /** Rotate the crankshaft by the given angle */
  update(crankAngleRad: number): void {
    this.group.rotation.z = crankAngleRad;
  }

  getCylinders(): CylinderKinematics[] {
    return this.cyls;
  }
}