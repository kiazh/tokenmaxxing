import * as THREE from 'three';
import { ENGINE, degToRad } from '../core/EngineSpec.js';
import type { MaterialLibrary } from '../core/Materials.js';

/**
 * The V8 cross-plane crankshaft: main journals, crank pins, crank webs,
 * counterweights and flywheel. Rotates about the engine longitudinal axis
 * (Z). All parts are generated procedurally in code.
 */
export class Crankshaft {
  readonly group = new THREE.Group();

  constructor(private materials: MaterialLibrary) {
    this.build();
  }

  private build(): void {
    const r = ENGINE.crankRadiusM;
    const mainR = 0.028; // main journal radius
    const pinR = 0.022; // crank pin radius

    // Central main journal shaft along Z.
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(mainR, mainR, 0.7, 24),
      this.materials.crankSteel,
    );
    shaft.rotation.x = Math.PI / 2; // axis along Z
    this.group.add(shaft);

    // Crank throws: for each of the 4 pins build a pin + webs + counterweight.
    const pinGeo = new THREE.CylinderGeometry(pinR, pinR, 0.05, 16);
    const webGeo = new THREE.BoxGeometry(0.02, r + mainR, 0.012);
    const cwGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.014, 24);

    for (let k = 0; k < 4; k++) {
      const offset = degToRad(45 + k * 90);
      const z = (k - 1.5) * ENGINE.crankPinAxialOffsetM;
      const px = r * Math.cos(offset);
      const py = r * Math.sin(offset);

      // Crank pin at the radial offset position, axis along Z.
      const pin = new THREE.Mesh(pinGeo, this.materials.crankSteel);
      pin.position.set(px, py, z);
      pin.rotation.x = Math.PI / 2;
      this.group.add(pin);

      // Crank webs connecting the shaft to the pin (two per throw).
      for (const dz of [-0.03, 0.03]) {
        const web = new THREE.Mesh(webGeo, this.materials.crankSteel);
        // Position the web midway between the shaft center and the pin.
        web.position.set(px / 2, py / 2, z + dz);
        web.rotation.z = offset;
        this.group.add(web);
      }

      // Counterweight opposite the pin on one web.
      const cw = new THREE.Mesh(cwGeo, this.materials.darkSteel);
      cw.position.set(-r * 0.7 * Math.cos(offset), -r * 0.7 * Math.sin(offset), z + 0.03);
      cw.rotation.x = Math.PI / 2;
      this.group.add(cw);
    }

    // Flywheel at the rear end (+Z).
    const flywheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.03, 32),
      this.materials.darkSteel,
    );
    flywheel.position.set(0, 0, 0.36);
    flywheel.rotation.x = Math.PI / 2;
    this.group.add(flywheel);

    // Flywheel ring gear detail (a thin ring).
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.004, 8, 32),
      this.materials.steel,
    );
    ring.position.set(0, 0, 0.35);
    ring.rotation.x = Math.PI / 2;
    this.group.add(ring);
  }

  /** Rotate the crankshaft by the given angle (with direction sign). */
  update(crankAngleRad: number, direction: number): void {
    this.group.rotation.z = crankAngleRad * direction;
  }

  /** Set transparency for crankshaft parts. */
  setOpacity(value: number): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) {
        const m = o.material as THREE.Material;
        m.transparent = value < 1;
        m.opacity = value;
      }
    });
  }

  /** Highlight the crankshaft. */
  setHighlight(highlight: boolean): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
        const m = o.material as THREE.MeshStandardMaterial;
        m.emissive.setHex(highlight ? 0x334455 : 0x000000);
        m.emissiveIntensity = highlight ? 0.6 : 0;
      }
    });
  }
}