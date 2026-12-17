import * as THREE from 'three';
import { ENGINE } from '../core/EngineSpec.js';
import type { MaterialLibrary } from '../core/Materials.js';
import type { EngineKinematics } from '../core/EngineKinematics.js';

/**
 * A single piston: head, skirt, ring grooves, rings and wrist pin.
 * Reciprocates exactly along its cylinder center axis using slider-crank
 * kinematics computed by the shared EngineKinematics instance.
 */
export class Piston {
  readonly group = new THREE.Group();

  private _up = new THREE.Vector3(0, 1, 0);
  private _quat = new THREE.Quaternion();
  private _pos = new THREE.Vector3();

  constructor(
    private materials: MaterialLibrary,
    private kinematics: EngineKinematics,
    readonly cylinderId: number,
  ) {
    this.build();
  }

  private build(): void {
    const r = ENGINE.boreDiameterM / 2 - 0.001; // slight clearance from the bore
    const h = 0.06; // piston body height

    // Piston body (skirt + head) centered on the wrist pin at the local origin.
    const bodyGeo = new THREE.CylinderGeometry(r, r, h, 24);
    const body = new THREE.Mesh(bodyGeo, this.materials.pistonAluminum);
    body.position.y = 0;
    this.group.add(body);

    // Domed crown using a sphere cap at the top of the stroke.
    const crownGeo = new THREE.SphereGeometry(r * 0.9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    const crown = new THREE.Mesh(crownGeo, this.materials.pistonAluminum);
    crown.position.y = h / 2;
    crown.scale.y = 0.35;
    this.group.add(crown);

    // Ring grooves: two compression rings near the top, one oil ring near the bottom.
    const ringGeo = new THREE.TorusGeometry(r, 0.0025, 8, 24);
    const ringMat = this.materials.darkSteel;
    for (const y of [h / 2 - 0.012, h / 2 - 0.024]) {
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = y;
      ring.rotation.x = Math.PI / 2;
      this.group.add(ring);
    }
    const oilRing = new THREE.Mesh(ringGeo, ringMat);
    oilRing.position.y = -h / 2 + 0.012;
    oilRing.rotation.x = Math.PI / 2;
    this.group.add(oilRing);

    // Wrist pin (piston pin) as a small cylinder through the piston center.
    const pinGeo = new THREE.CylinderGeometry(0.006, 0.006, r * 1.6, 12);
    const pin = new THREE.Mesh(pinGeo, this.materials.steel);
    pin.rotation.z = Math.PI / 2; // axis along local X (perpendicular to cylinder axis)
    this.group.add(pin);
  }

  /** Position and orient the piston from the crank angle. */
  update(crankAngleRad: number): void {
    const state = this.kinematics.getPistonState(crankAngleRad, this.cylinderId);
    // Place the group at the piston pin world position.
    this._pos.copy(state.pinWorld);
    this.group.position.copy(this._pos);
    // Orient local +Y toward the cylinder axis (toward the head).
    this._quat.setFromUnitVectors(this._up, this.kinematics.getCylinder(this.cylinderId).axis);
    this.group.quaternion.copy(this._quat);
  }

  /** Set transparency for the piston parts. */
  setOpacity(value: number): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) {
        const m = o.material as THREE.Material;
        m.transparent = value < 1;
        m.opacity = value;
      }
    });
  }

  /** Highlight the piston (used in cylinder focus mode). */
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