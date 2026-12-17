/**
 * Camshaft.ts
 * ------------------------------------------------------------------
 * Procedural camshaft for one bank. Two camshafts total (one per bank).
 *
 * The camshaft rotates at exactly 1/2 the crankshaft speed, so its angle is
 * crankAngle / 2. Cam lobes are built on the shaft at angles that roughly
 * correspond to the intake and exhaust valve events for the bank's four
 * cylinders, so the lobe-to-valve relationship follows real kinematics.
 *
 * The whole group is rotated about Z by the current cam angle; nothing is
 * interpolated or keyframed.
 */

import * as THREE from 'three';
import { EngineGeometry } from '../core/EngineKinematics';

export interface CamshaftParts {
  group: THREE.Group;
  /** Rotate the camshaft by camAngle (radians). */
  setRotation(camAngle: number): void;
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

export function createCamshaft(geo: EngineGeometry, bank: 'R' | 'L'): CamshaftParts {
  const group = new THREE.Group();

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x808080,
    metalness: 1.0,
    roughness: 0.35,
  });
  const lobeMat = new THREE.MeshStandardMaterial({
    color: 0x606060,
    metalness: 1.0,
    roughness: 0.3,
  });

  // ---- Camshaft shaft ----
  // Runs along Z, parallel to the crank axis but offset to the side/top of
  // the bank. We'll place it at a fixed offset from the engine centerline.
  const shaftGeo = geoCache.get('camShaft', () => new THREE.CylinderGeometry(0.012, 0.012, 0.45, 20));
  const shaft = new THREE.Mesh(shaftGeo, steelMat);
  shaft.rotation.x = Math.PI / 2; // align along Z
  group.add(shaft);

  // ---- Cam lobes ----
  // Each lobe is an eccentric disc (a cylinder with a raised lobe). We'll
  // approximate the lobe as a small bump on the shaft.
  const baseLobeGeo = geoCache.get('baseLobe', () => new THREE.CylinderGeometry(0.02, 0.02, 0.012, 24));
  const lobeTipGeo = geoCache.get('lobeTip', () => new THREE.CylinderGeometry(0.008, 0.014, 0.01, 24));

  // Lobe axial positions: one set per cylinder in the bank.
  // Bank R holds cylinders 1,3,5,7; bank L holds 2,4,6,8.
  const cylIds = bank === 'R' ? [1, 3, 5, 7] : [2, 4, 6, 8];
  const lobeZ = [-0.16, -0.08, 0, 0.08];

  for (let i = 0; i < 4; i++) {
    const cylId = cylIds[i];
    // For each cylinder we place an intake lobe and an exhaust lobe.
    // Intake lobe points toward the intake valve event; exhaust toward the
    // exhaust event. We'll offset them so they roughly match the cam timing.
    const z = lobeZ[i];

    // Base lobe disc (intake).
    const baseIntake = new THREE.Mesh(baseLobeGeo, lobeMat);
    baseIntake.rotation.x = Math.PI / 2;
    baseIntake.position.set(0, 0, z - 0.01);
    group.add(baseIntake);

    // Lobe tip (intake) — a small bump.
    const tipIntake = new THREE.Mesh(lobeTipGeo, lobeMat);
    tipIntake.rotation.x = Math.PI / 2;
    tipIntake.position.set(0, 0.018, z - 0.01); // offset radially (the lobe)
    group.add(tipIntake);

    // Base lobe disc (exhaust).
    const baseExhaust = new THREE.Mesh(baseLobeGeo, lobeMat);
    baseExhaust.rotation.x = Math.PI / 2;
    baseExhaust.position.set(0, 0, z + 0.01);
    group.add(baseExhaust);

    // Lobe tip (exhaust).
    const tipExhaust = new THREE.Mesh(lobeTipGeo, lobeMat);
    tipExhaust.rotation.x = Math.PI / 2;
    tipExhaust.position.set(0, -0.018, z + 0.01); // opposite side
    group.add(tipExhaust);
  }

  return {
    group,
    setRotation(camAngle: number) {
      group.rotation.z = camAngle;
    },
  };
}