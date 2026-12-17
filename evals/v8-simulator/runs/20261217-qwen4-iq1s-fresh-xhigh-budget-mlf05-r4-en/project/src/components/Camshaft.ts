import * as THREE from 'three';
import { ENGINE, degToRad } from '../core/EngineSpec.js';
import type { MaterialLibrary } from '../core/Materials.js';

/**
 * One camshaft per bank. Rotates at exactly half the crankshaft speed.
 * Cam lobes are phased per cylinder-valve so that they visually track the
 * valve events of the four-stroke cycle.
 */
export class Camshaft {
  readonly group = new THREE.Group();

  private _shaft: THREE.Mesh | null = null;

  constructor(
    private materials: MaterialLibrary,
    readonly bank: 'A' | 'B',
  ) {
    this.build();
  }

  private build(): void {
    const halfBank = degToRad(ENGINE.halfBankAngleDeg);
    // Position the camshaft in the head region of this bank. The camshaft
    // axis is parallel to the crank axis (Z), so no bank tilt is needed for
    // the rotation itself; the position is placed in world coordinates.
    const pos = new THREE.Vector3(
      (this.bank === 'A' ? -1 : 1) * Math.sin(halfBank) * 0.16,
      Math.cos(halfBank) * 0.16 + 0.34,
      0,
    );
    this.group.position.copy(pos);

    // Camshaft shaft along Z.
    const shaftGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.6, 16);
    this._shaft = new THREE.Mesh(shaftGeo, this.materials.steel);
    this._shaft.rotation.x = Math.PI / 2; // axis along Z
    this.group.add(this._shaft);

    // Cam lobes: one per cylinder-valve on this bank (8 lobes total).
    // Each lobe is a radial bump phased from the cylinder's firing phase so
    // that it visually tracks the valve event.
    const lobeGeo = new THREE.CylinderGeometry(0.018, 0.012, 0.014, 16);
    const lobeMat = this.materials.darkSteel;
    const cylIds = this.bank === 'A' ? [1, 3, 5, 7] : [2, 4, 6, 8];
    for (let i = 0; i < 4; i++) {
      const id = cylIds[i];
      const z = (i - 1.5) * ENGINE.cylinderPitchM;
      for (const valveType of ['intake', 'exhaust'] as const) {
        const openStart = valveType === 'intake' ? 360 : 180;
        // Phase the lobe from the crank angle at which the valve opens.
        const lobeAngle = degToRad((id * 90 + openStart) / 2);
        const lobe = new THREE.Mesh(lobeGeo, lobeMat);
        // Place the lobe radially outward from the shaft at the phase angle.
        lobe.position.set(
          Math.cos(lobeAngle) * 0.02,
          Math.sin(lobeAngle) * 0.02,
          z,
        );
        lobe.rotation.x = Math.PI / 2; // align the lobe axis with Z
        this.group.add(lobe);
      }
    }
  }

  /** Rotate the camshaft at half the crank speed. */
  update(crankAngleRad: number, direction: number): void {
    // Camshafts rotate at exactly 1/2 the crankshaft speed.
    this.group.rotation.z = (crankAngleRad * 0.5) * direction;
  }

  /** Set transparency for camshaft parts. */
  setOpacity(value: number): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) {
        const m = o.material as THREE.Material;
        m.transparent = value < 1;
        m.opacity = value;
      }
    });
  }

  /** Highlight the camshaft. */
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