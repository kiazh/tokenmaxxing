/**
 * ConnectingRod.ts
 * ------------------------------------------------------------------
 * Procedural connecting rod: big end, small end, rod body, bearing caps.
 *
 * The rod is built along its local +Y axis (big end at the origin, small
 * end at +L). Each frame it is positioned and oriented so that the big end
 * sits exactly on the crank pin center and the small end exactly on the
 * piston pin center — derived from the single crank angle, never animated.
 * The center-to-center length stays constant because both ends are computed
 * from the same kinematic equations.
 */

import * as THREE from 'three';
import { EngineGeometry } from '../core/EngineKinematics';

export interface ConnectingRodParts {
  group: THREE.Group;
  /** Update called each frame with the rod's two end centers. */
  setEnds(bigEnd: THREE.Vector3, smallEnd: THREE.Vector3): void;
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

export function createConnectingRod(geo: EngineGeometry): ConnectingRodParts {
  const group = new THREE.Group();

  const rodMat = new THREE.MeshStandardMaterial({
    color: 0x909090,
    metalness: 0.9,
    roughness: 0.35,
  });
  const bearingMat = new THREE.MeshStandardMaterial({
    color: 0xb0a080, // bronze bearing
    metalness: 0.7,
    roughness: 0.4,
  });

  // ---- Big end (crank end) ----
  // A ring-shaped big end: torus + cap.
  const bigEndGeo = geoCache.get('bigEnd', () => new THREE.TorusGeometry(0.028, 0.012, 12, 24));
  const bigEnd = new THREE.Mesh(bigEndGeo, rodMat);
  bigEnd.rotation.x = Math.PI / 2; // lay flat (big end in the XY plane)
  bigEnd.position.y = 0;
  group.add(bigEnd);

  // Bearing shell (bronze) inside the big end.
  const bearingGeo = geoCache.get('bearing', () => new THREE.CylinderGeometry(0.024, 0.024, 0.012, 24));
  const bearing = new THREE.Mesh(bearingGeo, bearingMat);
  bearing.rotation.x = Math.PI / 2;
  bearing.position.y = 0;
  group.add(bearing);

  // ---- Rod body (I-beam approximation) ----
  // Use a tapered box or extruded shape. We'll use a simple tapered cylinder
  // with flat sides to suggest an I-beam.
  const bodyGeo = geoCache.get('body', () => {
    // Tapered rectangular prism from big end to small end.
    const g = new THREE.CylinderGeometry(0.012, 0.008, geo.rodLength - 0.05, 4);
    return g;
  });
  const body = new THREE.Mesh(bodyGeo, rodMat);
  body.rotation.x = Math.PI / 2; // align along Y (local)
  body.position.y = geo.rodLength / 2;
  group.add(body);

  // ---- Small end (piston pin end) ----
  const smallEndGeo = geoCache.get('smallEnd', () => new THREE.TorusGeometry(0.014, 0.008, 10, 20));
  const smallEnd = new THREE.Mesh(smallEndGeo, rodMat);
  smallEnd.rotation.x = Math.PI / 2;
  smallEnd.position.y = geo.rodLength;
  group.add(smallEnd);

  // Small end bearing.
  const smallBearingGeo = geoCache.get('smallBearing', () => new THREE.CylinderGeometry(0.011, 0.011, 0.01, 20));
  const smallBearing = new THREE.Mesh(smallBearingGeo, bearingMat);
  smallBearing.rotation.x = Math.PI / 2;
  smallBearing.position.y = geo.rodLength;
  group.add(smallBearing);

  return {
    group,
    setEnds(bigEnd: THREE.Vector3, smallEnd: THREE.Vector3) {
      // Position the rod group so that its local origin (big end) is at
      // bigEnd and its local +Y points toward smallEnd.
      const dir = new THREE.Vector3().subVectors(smallEnd, bigEnd).normalize();
      group.position.copy(bigEnd);
      // Orient: local +Y -> dir. Use a quaternion from (0,1,0) to dir.
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      group.quaternion.copy(q);
    },
  };
}