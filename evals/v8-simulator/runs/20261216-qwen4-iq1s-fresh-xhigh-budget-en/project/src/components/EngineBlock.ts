/**
 * EngineBlock.ts
 * ------------------------------------------------------------------
 * Procedural V8 engine block assembly: crankcase, two 45° cylinder
 * banks with 8 bores, cylinder heads, oil pan, valve covers, intake and
 * exhaust manifolds.
 *
 * Built in code (no external 3D models) using shared geometry and
 * materials so draw calls stay low. The block supports:
 *   - opacity control (X-ray / transparency)
 *   - cutaway representation via real geometric clipping planes
 * so internal moving parts are never hidden.
 */

import * as THREE from 'three';
import { EngineGeometry } from '../core/EngineKinematics';

export interface EngineBlockParts {
  group: THREE.Group;
  /** Set the block material opacity (0..1). */
  setOpacity(opacity: number): void;
  /** Apply a clipping plane for section/cutaway view. */
  setClippingPlane(plane: THREE.Plane | null): void;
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

/** Aluminum alloy material for the block (shared). */
function makeAluminumMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xb0b0b0,
    metalness: 0.85,
    roughness: 0.4,
  });
}

export function createEngineBlock(geo: EngineGeometry): EngineBlockParts {
  const group = new THREE.Group();

  const blockMat = makeAluminumMat();
  const headMat = makeAluminumMat().clone();
  headMat.color.set(0xa8a8a8);
  const panMat = makeAluminumMat().clone();
  panMat.color.set(0x909090);
  const coverMat = makeAluminumMat().clone();
  coverMat.color.set(0x989898);
  const manifoldMat = makeAluminumMat().clone();
  manifoldMat.color.set(0x9a9a9a);
  const boreMat = new THREE.MeshStandardMaterial({
    color: 0x202020,
    metalness: 0.6,
    roughness: 0.5,
  });

  // ---- Crankcase (lower block structure) ----
  // A box-shaped lower structure that houses the crankshaft.
  const crankcaseGeo = geoCache.get('crankcase', () => new THREE.BoxGeometry(0.28, 0.16, 0.5));
  const crankcase = new THREE.Mesh(crankcaseGeo, blockMat);
  crankcase.position.y = -0.06;
  group.add(crankcase);

  // ---- Cylinder banks (two, tilted at 45°) ----
  // Each bank is a tilted box containing 4 cylinder bores.
  const bankGeo = geoCache.get('bank', () => new THREE.BoxGeometry(0.12, 0.18, 0.46));
  const boreGeo = geoCache.get('bore', () => new THREE.CylinderGeometry(geo.boreRadius, geo.boreRadius, 0.16, 24));

  for (const bank of ['R', 'L'] as const) {
    const bankGroup = new THREE.Group();
    // Tilt the bank at 45° about Z so its axis points outward/up.
    bankGroup.rotation.z = bank === 'R' ? -Math.PI / 4 : Math.PI / 4;

    const bankBox = new THREE.Mesh(bankGeo, blockMat);
    bankBox.position.y = 0.09; // above the crankcase
    bankGroup.add(bankBox);

    // 4 cylinder bores (dark cylinders) arranged along Z.
    for (let i = 0; i < 4; i++) {
      const bore = new THREE.Mesh(boreGeo, boreMat);
      bore.position.z = (i - 1.5) * geo.cylinderSpacing;
      bore.position.y = 0.09;
      bankGroup.add(bore);
    }

    group.add(bankGroup);
  }

  // ---- Cylinder heads (one per bank) ----
  const headGeo = geoCache.get('head', () => new THREE.BoxGeometry(0.14, 0.06, 0.46));
  for (const bank of ['R', 'L'] as const) {
    const headGroup = new THREE.Group();
    headGroup.rotation.z = bank === 'R' ? -Math.PI / 4 : Math.PI / 4;
    const headBox = new THREE.Mesh(headGeo, headMat);
    headBox.position.y = 0.19; // above the bank
    headGroup.add(headBox);
    group.add(headGroup);
  }

  // ---- Oil pan (below the crankcase) ----
  const panGeo = geoCache.get('pan', () => new THREE.BoxGeometry(0.26, 0.08, 0.48));
  const oilPan = new THREE.Mesh(panGeo, panMat);
  oilPan.position.y = -0.18;
  group.add(oilPan);

  // ---- Valve covers (on top of the heads) ----
  const coverGeo = geoCache.get('cover', () => new THREE.BoxGeometry(0.12, 0.04, 0.44));
  for (const bank of ['R', 'L'] as const) {
    const coverGroup = new THREE.Group();
    coverGroup.rotation.z = bank === 'R' ? -Math.PI / 4 : Math.PI / 4;
    const coverBox = new THREE.Mesh(coverGeo, coverMat);
    coverBox.position.y = 0.23; // above the head
    coverGroup.add(coverBox);
    group.add(coverGroup);
  }

  // ---- Intake manifold (plenum + runners) ----
  // A plenum box on top with runners connecting to the intake ports.
  const plenumGeo = geoCache.get('plenum', () => new THREE.BoxGeometry(0.1, 0.06, 0.4));
  const plenum = new THREE.Mesh(plenumGeo, manifoldMat);
  plenum.position.set(0, 0.28, 0);
  group.add(plenum);

  // Runners: short tubes from the plenum to each bank's intake side.
  const runnerGeo = geoCache.get('runner', () => new THREE.CylinderGeometry(0.012, 0.012, 0.1, 12));
  for (let i = 0; i < 8; i++) {
    const runner = new THREE.Mesh(runnerGeo, manifoldMat);
    runner.position.set(i % 2 === 0 ? 0.06 : -0.06, 0.24, (i - 3.5) * geo.cylinderSpacing);
    runner.rotation.z = Math.PI / 2; // horizontal
    group.add(runner);
  }

  // ---- Exhaust manifold (headers + collector) ----
  // Headers: tubes from each bank's exhaust side merging into a collector.
  const headerGeo = geoCache.get('header', () => new THREE.CylinderGeometry(0.014, 0.014, 0.12, 12));
  for (let i = 0; i < 8; i++) {
    const header = new THREE.Mesh(headerGeo, manifoldMat);
    header.position.set(i % 2 === 0 ? 0.07 : -0.07, 0.16, (i - 3.5) * geo.cylinderSpacing);
    header.rotation.z = Math.PI / 2;
    group.add(header);
  }

  // Collector: a box merging the headers.
  const collectorGeo = geoCache.get('collector', () => new THREE.BoxGeometry(0.06, 0.06, 0.4));
  const collector = new THREE.Mesh(collectorGeo, manifoldMat);
  collector.position.set(0, 0.13, 0);
  group.add(collector);

  return {
    group,
    setOpacity(opacity: number) {
      // Apply opacity to all block-related materials.
      for (const mat of [blockMat, headMat, panMat, coverMat, manifoldMat]) {
        mat.transparent = opacity < 1;
        mat.opacity = opacity;
        mat.depthWrite = opacity >= 0.999;
      }
    },
    setClippingPlane(plane: THREE.Plane | null) {
      // Apply the clipping plane to the block materials (not the moving
      // parts), so a section view reveals the internals without clipping
      // the pistons/rods/crankshaft.
      for (const mat of [blockMat, headMat, panMat, coverMat, manifoldMat]) {
        mat.clippingPlanes = plane ? [plane] : [];
        mat.clipShadows = true;
      }
    },
  };
}