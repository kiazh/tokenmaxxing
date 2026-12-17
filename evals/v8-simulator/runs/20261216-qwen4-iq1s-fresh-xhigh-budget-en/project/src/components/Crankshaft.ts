/**
 * Crankshaft.ts
 * ------------------------------------------------------------------
 * Procedural V8 cross-plane crankshaft: main journals, crank pins,
 * crank webs, counterweights, flywheel.
 *
 * The crankshaft rotates about the engine's longitudinal (Z) axis. The
 * whole group is rotated by the current crank angle theta, so the crank
 * pins — which are built at their fixed cross-plane phase angles (0°, 90°,
 * 180°, 270°) — end up at the correct positions as the engine turns.
 *
 * Each crank pin carries two rod big ends on opposite sides of the pin so
 * that the two rods sharing a pin do not interfere axially (the "no axial
 * interference" arrangement required by the spec).
 */

import * as THREE from 'three';
import { EngineGeometry } from '../core/EngineKinematics';

export interface CrankshaftParts {
  group: THREE.Group;
  /** Rotate the crankshaft by theta (radians). */
  setRotation(theta: number): void;
}

class GeometryCache {
  private cache = new Map<string, THREE.BufferGeometry>();
  get(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.cache.get(key);
    if (!g) {
      g = factory();
      this.cache.set(key, g);
    }
    return g;
  }
}

const geoCache = new GeometryCache();

export function createCrankshaft(geo: EngineGeometry): CrankshaftParts {
  const group = new THREE.Group();

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x8a8a8a,
    metalness: 1.0,
    roughness: 0.3,
  });
  const counterweightMat = new THREE.MeshStandardMaterial({
    color: 0x707070,
    metalness: 1.0,
    roughness: 0.45,
  });
  const flywheelMat = new THREE.MeshStandardMaterial({
    color: 0x505050,
    metalness: 0.9,
    roughness: 0.4,
  });

  // ---- Main shaft ----
  // The crankshaft runs along Z. We'll build a central shaft and place the
  // crank pins around it.
  const shaftGeo = geoCache.get('shaft', () => new THREE.CylinderGeometry(0.018, 0.018, 0.5, 24));
  const shaft = new THREE.Mesh(shaftGeo, steelMat);
  shaft.rotation.x = Math.PI / 2; // align along Z
  group.add(shaft);

  // ---- Crank pins (4, cross-plane phases) ----
  // Each pin is offset radially by the crank radius and sits at its phase.
  const R = geo.crankRadius;
  const pinGeo = geoCache.get('pin', () => new THREE.CylinderGeometry(0.022, 0.022, 0.05, 24));
  const webGeo = geoCache.get('web', () => new THREE.CylinderGeometry(0.05, 0.05, 0.012, 24));
  const cwGeo = geoCache.get('cw', () => {
    // Counterweight: a partial disc (arc) opposite the pin.
    const g = new THREE.CylinderGeometry(0.06, 0.06, 0.014, 24, 1, false, Math.PI * 0.7);
    return g;
  });

  // Pin axial positions: each pin serves two cylinders (one per bank).
  // We'll place the pins at z positions corresponding to the cylinder pairs.
  const pinZ = [-0.16, -0.08, 0, 0.08]; // 4 crank pins

  for (let j = 0; j < 4; j++) {
    const phase = j * (Math.PI / 2); // cross-plane: 0, 90, 180, 270
    const px = R * Math.cos(phase);
    const py = R * Math.sin(phase);

    // Crank pin (offset radially from the shaft axis).
    const pin = new THREE.Mesh(pinGeo, steelMat);
    pin.rotation.x = Math.PI / 2; // align along Z
    pin.position.set(px, py, pinZ[j]);
    group.add(pin);

    // Crank web connecting the pin to the shaft (a disc at the pin's phase).
    const web = new THREE.Mesh(webGeo, steelMat);
    web.rotation.x = Math.PI / 2;
    web.position.set(px * 0.5, py * 0.5, pinZ[j] + 0.03);
    group.add(web);

    // Counterweight opposite the pin.
    const cw = new THREE.Mesh(cwGeo, counterweightMat);
    cw.rotation.x = Math.PI / 2;
    cw.position.set(-px * 0.7, -py * 0.7, pinZ[j] + 0.03);
    group.add(cw);
  }

  // ---- Flywheel (rear, +Z) ----
  const flyGeo = geoCache.get('fly', () => new THREE.CylinderGeometry(0.12, 0.12, 0.03, 48));
  const flywheel = new THREE.Mesh(flyGeo, flywheelMat);
  flywheel.rotation.x = Math.PI / 2;
  flywheel.position.z = 0.28;
  group.add(flywheel);

  // Flywheel ring gear teeth (visual).
  const teethGeo = geoCache.get('teeth', () => new THREE.TorusGeometry(0.12, 0.004, 6, 96));
  const teeth = new THREE.Mesh(teethGeo, steelMat);
  teeth.rotation.x = Math.PI / 2;
  teeth.position.z = 0.28;
  group.add(teeth);

  return {
    group,
    setRotation(theta: number) {
      group.rotation.z = theta;
    },
  };
}