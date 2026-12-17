import * as THREE from 'three';
import { ENGINE } from '../core/EngineSpec.js';
import type { MaterialLibrary } from '../core/Materials.js';
import type { EngineKinematics } from '../core/EngineKinematics.js';

/**
 * A single connecting rod: big end, small end, rod body and bearing section.
 * The rod is positioned at the crank pin and oriented so that its local +Y
 * points exactly at the piston pin, keeping the center-to-center length
 * constant throughout rotation.
 */
export class ConnectingRod {
  readonly group = new THREE.Group();

  private _up = new THREE.Vector3(0, 1, 0);
  private _quat = new THREE.Quaternion();
  private _dir = new THREE.Vector3();

  constructor(
    private materials: MaterialLibrary,
    private kinematics: EngineKinematics,
    readonly cylinderId: number,
  ) {
    this.build();
  }

  private build(): void {
    const L = ENGINE.rodLengthM;
    const bigEndR = 0.035; // big end bearing radius
    const smallEndR = 0.012; // small end (wrist pin) radius

    // Big end bearing shell + cap around the crank pin (at local origin).
    const bigBearing = new THREE.Mesh(
      new THREE.TorusGeometry(bigEndR, 0.008, 10, 24),
      this.materials.rodSteel,
    );
    bigBearing.position.y = 0;
    bigBearing.rotation.x = Math.PI / 2;
    this.group.add(bigBearing);

    const bigCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.02, 0.03),
      this.materials.darkSteel,
    );
    bigCap.position.set(0, -0.015, 0);
    this.group.add(bigCap);

    // Rod body: an I-beam running along local +Y from big end to small end.
    const web = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, L - 0.04, 0.02),
      this.materials.rodSteel,
    );
    web.position.set(0, L / 2, 0);
    this.group.add(web);

    const flangeGeo = new THREE.BoxGeometry(0.008, L - 0.04, 0.018);
    for (const x of [-0.014, 0.014]) {
      const flange = new THREE.Mesh(flangeGeo, this.materials.rodSteel);
      flange.position.set(x, L / 2, 0);
      this.group.add(flange);
    }

    // Small end bearing around the wrist pin (at local y = L).
    const smallBearing = new THREE.Mesh(
      new THREE.TorusGeometry(smallEndR, 0.005, 8, 16),
      this.materials.rodSteel,
    );
    smallBearing.position.y = L;
    smallBearing.rotation.x = Math.PI / 2;
    this.group.add(smallBearing);
  }

  /** Position and orient the rod from the crank angle. */
  update(crankAngleRad: number): void {
    const bigEnd = this.kinematics.getRodBigEndWorld(crankAngleRad, this.cylinderId);
    const smallEnd = this.kinematics.getRodSmallEndWorld(crankAngleRad, this.cylinderId);
    // Place the group at the big end (crank pin).
    this.group.position.copy(bigEnd);
    // Orient local +Y toward the small end (piston pin).
    this._dir.copy(smallEnd).sub(bigEnd).normalize();
    this._quat.setFromUnitVectors(this._up, this._dir);
    this.group.quaternion.copy(this._quat);
  }

  /** Set transparency for the rod parts. */
  setOpacity(value: number): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) {
        const m = o.material as THREE.Material;
        m.transparent = value < 1;
        m.opacity = value;
      }
    });
  }

  /** Highlight the rod (used in cylinder focus mode). */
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