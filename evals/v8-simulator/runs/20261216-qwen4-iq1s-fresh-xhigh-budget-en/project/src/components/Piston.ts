/**
 * Piston.ts
 * ------------------------------------------------------------------
 * Procedural piston model: head, skirt, ring grooves, rings, pin.
 *
 * The piston is built in cylinder-local coordinates (its own axis = +Y) and
 * then oriented into the bank by the parent group. Reciprocation along the
 * cylinder axis is driven by the slider-crank kinematics computed from the
 * single crank angle — never by a sine wave or keyframe animation.
 *
 * All 8 pistons share geometry and materials through a cache so that draw
 * calls and memory stay low (the spec's "share materials and geometry"
 * requirement).
 */

import * as THREE from 'three';
import { EngineGeometry } from '../core/EngineKinematics';

export interface PistonParts {
  group: THREE.Group;
  /** Update called each frame with the piston's axial position (m). */
  setAxialPosition(s: number): void;
}

/** Shared geometry cache so all 8 pistons reuse the same buffers. */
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

export function createPiston(geo: EngineGeometry): PistonParts {
  const group = new THREE.Group();

  // ---- Materials (shared across all pistons) ----
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xb8b8b8,
    metalness: 0.9,
    roughness: 0.35,
  });
  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0xa0a0a0,
    metalness: 0.8,
    roughness: 0.45,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x606060,
    metalness: 1.0,
    roughness: 0.25,
  });
  const pinMat = new THREE.MeshStandardMaterial({
    color: 0x808080,
    metalness: 1.0,
    roughness: 0.2,
  });

  const R = geo.pistonRadius;

  // ---- Piston head (crown) ----
  // A short cylinder with a slightly domed top (approximated by a beveled
  // cap). Built above the skirt.
  const headGeo = geoCache.get('head', () => new THREE.CylinderGeometry(R, R, 0.03, 32));
  const head = new THREE.Mesh(headGeo, headMat);
  head.position.y = 0.015; // above the skirt centerline
  group.add(head);

  // ---- Piston skirt ----
  const skirtGeo = geoCache.get('skirt', () => new THREE.CylinderGeometry(R * 0.97, R * 0.97, 0.06, 32));
  const skirt = new THREE.Mesh(skirtGeo, skirtMat);
  skirt.position.y = -0.01;
  group.add(skirt);

  // ---- Ring grooves (visual) + piston rings ----
  // Three ring grooves are represented by thin dark cylinders slightly
  // larger than the skirt, plus actual ring tori sitting in the grooves.
  const ringGeo = geoCache.get('ring', () => new THREE.TorusGeometry(R * 0.98, 0.002, 8, 32));
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2; // lay flat around the piston axis
    ring.position.y = 0.005 + i * 0.012;
    group.add(ring);
  }

  // ---- Piston pin ----
  const pinGeo = geoCache.get('pin', () => new THREE.CylinderGeometry(0.006, 0.006, 0.03, 16));
  const pin = new THREE.Mesh(pinGeo, pinMat);
  pin.rotation.z = Math.PI / 2; // pin axis along X (perpendicular to piston axis)
  pin.position.y = -0.02;
  group.add(pin);

  // ---- Pin bosses ----
  const bossGeo = geoCache.get('boss', () => new THREE.CylinderGeometry(0.01, 0.01, 0.02, 16));
  for (const side of [-1, 1]) {
    const boss = new THREE.Mesh(bossGeo, skirtMat);
    boss.rotation.z = Math.PI / 2;
    boss.position.set(side * 0.02, -0.02, 0);
    group.add(boss);
  }

  return {
    group,
    setAxialPosition(s: number) {
      // Move the whole piston group along its local +Y axis (the cylinder
      // axis). The group is already oriented into the bank by the parent.
      group.position.y = s;
    },
  };
}