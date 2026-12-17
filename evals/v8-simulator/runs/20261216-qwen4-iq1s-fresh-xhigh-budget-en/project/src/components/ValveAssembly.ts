/**
 * ValveAssembly.ts
 * ------------------------------------------------------------------
 * Procedural valve system: intake valve, exhaust valve, valve springs,
 * and lifters/followers for each cylinder.
 *
 * Valve motion is driven by the cam profile computed from the cycle angle
 * (the actual four-stroke kinematic relationship), not by arbitrary
 * animation. Each valve moves along its guide axis by the computed lift;
 * the spring compresses as the valve opens and the lifter follows.
 *
 * 16 valves total: 1 intake + 1 exhaust per cylinder.
 */

import * as THREE from 'three';
import { EngineGeometry } from '../core/EngineKinematics';

export interface ValveAssemblyParts {
  group: THREE.Group;
  /** Update one cylinder's valve lifts (0..1). */
  updateCylinder(cylId: number, intakeLift: number, exhaustLift: number): void;
}

/** Maximum valve lift (m). */
const MAX_LIFT = 0.012;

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

interface CylinderValves {
  intake: THREE.Group;
  exhaust: THREE.Group;
  intakeSprings: THREE.Mesh[];
  exhaustSprings: THREE.Mesh[];
  intakeLifter: THREE.Mesh;
  exhaustLifter: THREE.Mesh;
}

export function createValveAssembly(geo: EngineGeometry): ValveAssemblyParts {
  const group = new THREE.Group();

  const valveMat = new THREE.MeshStandardMaterial({
    color: 0xa0a0a0,
    metalness: 1.0,
    roughness: 0.3,
  });
  const springMat = new THREE.MeshStandardMaterial({
    color: 0x808080,
    metalness: 0.9,
    roughness: 0.4,
  });

  const stemGeo = geoCache.get('stem', () => new THREE.CylinderGeometry(0.004, 0.004, 0.08, 12));
  const headGeo = geoCache.get('head', () => new THREE.ConeGeometry(0.012, 0.01, 16));
  const springGeo = geoCache.get('spring', () => new THREE.TorusGeometry(0.008, 0.002, 6, 24));

  const valvesByCylinder = new Map<number, CylinderValves>();

  for (let id = 1; id <= 8; id++) {
    const bank: 'R' | 'L' = id % 2 === 1 ? 'R' : 'L';
    const z = (id - 4.5) * geo.cylinderSpacing;

    const intake = buildValve(valveMat, springMat, stemGeo, headGeo, springGeo);
    const exhaust = buildValve(valveMat, springMat, stemGeo, headGeo, springGeo);

    // Position within the cylinder head area: intake on one side, exhaust on
    // the other. Each moves along its local +Y by the lift amount.
    intake.position.set(bank === 'R' ? 0.03 : -0.03, 0, z);
    exhaust.position.set(bank === 'R' ? -0.03 : 0.03, 0, z);

    group.add(intake);
    group.add(exhaust);

    valvesByCylinder.set(id, {
      intake,
      exhaust,
      intakeSprings: collectSprings(intake),
      exhaustSprings: collectSprings(exhaust),
      intakeLifter: findLifter(intake),
      exhaustLifter: findLifter(exhaust),
    });
  }

  return {
    group,
    updateCylinder(cylId: number, intakeLift: number, exhaustLift: number) {
      const valves = valvesByCylinder.get(cylId);
      if (!valves) return;

      // Move the valves along their local +Y by the lift amount.
      valves.intake.position.y = intakeLift * MAX_LIFT;
      valves.exhaust.position.y = exhaustLift * MAX_LIFT;

      // Compress the springs as the valves open.
      const compressIntake = 1 - intakeLift * 0.3;
      const compressExhaust = 1 - exhaustLift * 0.3;
      for (const s of valves.intakeSprings) s.scale.y = compressIntake;
      for (const s of valves.exhaustSprings) s.scale.y = compressExhaust;

      // Lifters follow the valves.
      if (valves.intakeLifter)
        valves.intakeLifter.position.y = -0.03 + intakeLift * MAX_LIFT;
      if (valves.exhaustLifter)
        valves.exhaustLifter.position.y = -0.03 + exhaustLift * MAX_LIFT;
    },
  };
}

function buildValve(
  valveMat: THREE.MeshStandardMaterial,
  springMat: THREE.MeshStandardMaterial,
  stemGeo: THREE.BufferGeometry,
  headGeo: THREE.BufferGeometry,
  springGeo: THREE.BufferGeometry,
): THREE.Group {
  const g = new THREE.Group();

  const stem = new THREE.Mesh(stemGeo, valveMat);
  stem.position.y = 0.04;
  g.add(stem);

  const head = new THREE.Mesh(headGeo, valveMat);
  head.rotation.x = Math.PI; // point the cone downward into the cylinder
  head.position.y = -0.01;
  g.add(head);

  const springs: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const spring = new THREE.Mesh(springGeo, springMat);
    spring.rotation.x = Math.PI / 2;
    spring.position.y = 0.02 + i * 0.012;
    g.add(spring);
    springs.push(spring);
  }

  const lifter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.01, 0.015, 16),
    new THREE.MeshStandardMaterial({ color: 0x707070, metalness: 1.0, roughness: 0.35 }),
  );
  lifter.position.y = -0.03;
  g.add(lifter);

  return g;
}

function collectSprings(valveGroup: THREE.Group): THREE.Mesh[] {
  const springs: THREE.Mesh[] = [];
  valveGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry && (obj.geometry as any).type === 'TorusGeometry') {
      springs.push(obj);
    }
  });
  return springs;
}

function findLifter(valveGroup: THREE.Group): THREE.Mesh {
  let lifter: THREE.Mesh | null = null;
  valveGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry && (obj.geometry as any).type === 'CylinderGeometry') {
      if (Math.abs(obj.position.y + 0.03) < 0.01) lifter = obj;
    }
  });
  return lifter!;
}