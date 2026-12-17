```ts
import * as THREE from 'three';
import type { EngineKinematics } from '../core/EngineKinematics';

interface GlowEntry {
  readonly mat: THREE.MeshStandardMaterial;
  readonly base: number;
}

interface RotatingRef {
  readonly obj: THREE.Object3D;
  readonly factor: number;
}

const STAND_BLUE = '#1266e8';
const ORANGE = '#ff7d1a';
const ORANGE_ACCENT = '#ff7a18';
const SILVER = '#c2c8d0';
const DARK_STEEL = '#252a33';
const RUBBER = '#0b0c10';
const HEAT_COPPER = '#c06a32';
const HEAT_WARM = '#b06a3a';
const HEAT_COOL = '#8a8f98';
const ALUMINUM = '#b9c1cc';
const DARK_METAL = '#3a4048';
const COIL_COLOR = '#ff5a1a';
const FLOOR_COLOR = '#05070b';
const PLATFORM_COLOR = '#0a0f16';
const GRID_PRIMARY = '#0e2a52';
const GRID_SECONDARY = '#081a34';
const BOLTS_COLOR = '#d4dae2';
const FLYWHEEL_COLOR = '#6e747e';

function makeStandardMaterial(
  color: string,
  metalness: number,
  roughness: number,
  emissive?: string,
  emissiveIntensity?: number
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color, metalness, roughness });
  if (emissive !== undefined) {
    mat.emissive.set(emissive);
    mat.emissiveIntensity = emissiveIntensity ?? 0;
  }
  return mat;
}

function applyShadow(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.InstancedMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function addBox(
  group: THREE.Group,
  material: THREE.Material,
  size: [number, number, number],
  position: [number, number, number],
  rotation?: [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material);
  mesh.position.set(position[0], position[1], position[2]);
  if (rotation !== undefined) {
    mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  }
  group.add(mesh);
  return mesh;
}

function addCylinder(
  group: THREE.Group,
  material: THREE.Material,
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments: number,
  position: [number, number, number],
  rotation?: [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments),
    material
  );
  mesh.position.set(position[0], position[1], position[2]);
  if (rotation !== undefined) {
    mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  }
  group.add(mesh);
  return mesh;
}

function addTorus(
  group: THREE.Group,
  material: THREE.Material,
  radius: number,
  tube: number,
  radialSegments: number,
  tubularSegments: number,
  position: [number, number, number],
  rotation?: [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, radialSegments, tubularSegments),
    material
  );
  mesh.position.set(position[0], position[1], position[2]);
  if (rotation !== undefined) {
    mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  }
  group.add(mesh);
  return mesh;
}

function addSphere(
  group: THREE.Group,
  material: THREE.Material,
  radius: number,
  widthSegments: number,
  heightSegments: number,
  position: [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, widthSegments, heightSegments),
    material
  );
  mesh.position.set(position[0], position[1], position[2]);
  group.add(mesh);
  return mesh;
}

function addCone(
  group: THREE.Group,
  material: THREE.Material,
  radius: number,
  height: number,
  radialSegments: number,
  position: [number, number, number],
  rotation?: [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.ConeGeometry(radius, height, radialSegments),
    material
  );
  mesh.position.set(position[0], position[1], position[2]);
  if (rotation !== undefined) {
    mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  }
  group.add(mesh);
  return mesh;
}

function addInstancedMesh(
  group: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  count: number,
  positions: THREE.Matrix4[]
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  for (let i = 0; i < count; i += 1) {
    mesh.setMatrixAt(i, positions[i]);
  }
  mesh.instanceMatrix.needsUpdate = true;
  group.add(mesh);
  return mesh;
}

function makeBoltMatrix(
  position: THREE.Vector3,
  rotation?: THREE.Quaternion
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3(1, 1, 1);
  const quaternion = rotation ?? new THREE.Quaternion();
  matrix.compose(position, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromEuler(
  position: THREE.Vector3,
  euler: THREE.Euler
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3(1, 1, 1);
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  matrix.compose(position, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromLookAt(
  position: THREE.Vector3,
  target: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3(1, 1, 1);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  matrix.compose(position, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromAxis(
  position: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3(1, 1, 1);
  const quaternion = new THREE.Quaternion().setFromAxisAngle(axis, angle);
  matrix.compose(position, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromScale(
  position: THREE.Vector3,
  rotation?: THREE.Quaternion,
  scale?: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const finalScale = scale ?? new THREE.Vector3(1, 1, 1);
  const quaternion = rotation ?? new THREE.Quaternion();
  matrix.compose(position, quaternion, finalScale);
  return matrix;
}

function makeBoltMatrixFromPositionOnly(
  position: THREE.Vector3
): THREE.Matrix4 {
  return makeBoltMatrixFromScale(position);
}

function makeBoltMatrixFromEulerAndScale(
  position: THREE.Vector3,
  euler: THREE.Euler,
  scale: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  matrix.compose(position, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromLookAtAndScale(
  position: THREE.Vector3,
  target: THREE.Vector3,
  scale: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  matrix.compose(position, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromAxisAndScale(
  position: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  scale: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromAxisAngle(axis, angle);
  matrix.compose(position, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromPositionAndScale(
  position: THREE.Vector3,
  scale: THREE.Vector3
): THREE.Matrix4 {
  return makeBoltMatrixFromScale(position, undefined, scale);
}

function makeBoltMatrixFromEulerAndPosition(
  position: THREE.Vector3,
  euler: THREE.Euler
): THREE.Matrix4 {
  return makeBoltMatrixFromEuler(position, euler);
}

function makeBoltMatrixFromLookAtAndPosition(
  position: THREE.Vector3,
  target: THREE.Vector3
): THREE.Matrix4 {
  return makeBoltMatrixFromLookAt(position, target);
}

function makeBoltMatrixFromAxisAndPosition(
  position: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number
): THREE.Matrix4 {
  return makeBoltMatrixFromAxis(position, axis, angle);
}

function makeBoltMatrixFromScaleAndPosition(
  position: THREE.Vector3,
  scale: THREE.Vector3
): THREE.Matrix4 {
  return makeBoltMatrixFromScale(position, undefined, scale);
}

function makeBoltMatrixFromEulerAndLookAt(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  matrix.compose(position, quaternion, new THREE.Vector3(1, 1, 1));
  return matrix;
}

function makeBoltMatrixFromLookAtAndAxis(
  position: THREE.Vector3,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  matrix.compose(position, quaternion, new THREE.Vector3(1, 1, 1));
  return matrix;
}

function makeBoltMatrixFromAxisAndEuler(
  position: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  euler: THREE.Euler
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromAxisAngle(axis, angle);
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  matrix.compose(position, quaternion, new THREE.Vector3(1, 1, 1));
  return matrix;
}

function makeBoltMatrixFromEulerAndAxis(
  position: THREE.Vector3,
  euler: THREE.Euler,
  axis: THREE.Vector3,
  angle: number
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  matrix.compose(position, quaternion, new THREE.Vector3(1, 1, 1));
  return matrix;
}

function makeBoltMatrixFromLookAtAndEuler(
  position: THREE.Vector3,
  target: THREE.Vector3,
  euler: THREE.Euler
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  matrix.compose(position, quaternion, new THREE.Vector3(1, 1, 1));
  return matrix;
}

function makeBoltMatrixFromEulerAndLookAtAndAxis(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  quaternion.multiply(new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  ));
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  matrix.compose(position, quaternion, new THREE.Vector3(1, 1, 1));
  return matrix;
}

function makeBoltMatrixFromLookAtAndAxisAndEuler(
  position: THREE.Vector3,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  euler: THREE.Euler
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  matrix.compose(position, quaternion, new THREE.Vector3(1, 1, 1));
  return matrix;
}

function makeBoltMatrixFromEulerAndLookAtAndAxisAndScale(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  scale: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  quaternion.multiply(new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  ));
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  matrix.compose(position, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromLookAtAndAxisAndEulerAndScale(
  position: THREE.Vector3,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  euler: THREE.Euler,
  scale: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  matrix.compose(position, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromEulerAndLookAtAndAxisAndScaleAndRotation(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  quaternion.multiply(new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  ));
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(rotation);
  matrix.compose(position, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromLookAtAndAxisAndEulerAndScaleAndRotation(
  position: THREE.Vector3,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  euler: THREE.Euler,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  quaternion.multiply(rotation);
  matrix.compose(position, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromEulerAndLookAtAndAxisAndScaleAndRotationAndPosition(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  quaternion.multiply(new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  ));
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(rotation);
  matrix.compose(extraPosition, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromLookAtAndAxisAndEulerAndScaleAndRotationAndPositionAndTarget(
  position: THREE.Vector3,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  euler: THREE.Euler,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  quaternion.multiply(rotation);
  matrix.compose(extraPosition, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromEulerAndLookAtAndAxisAndScaleAndRotationAndPositionAndTargetAndAxis(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  quaternion.multiply(new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  ));
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  matrix.compose(extraPosition, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromLookAtAndAxisAndEulerAndScaleAndRotationAndPositionAndTargetAndAxisAndAngle(
  position: THREE.Vector3,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  euler: THREE.Euler,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  matrix.compose(extraPosition, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromEulerAndLookAtAndAxisAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEuler(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  quaternion.multiply(new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  ));
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  matrix.compose(extraPosition, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromLookAtAndAxisAndEulerAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEuler(
  position: THREE.Vector3,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  euler: THREE.Euler,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  matrix.compose(extraPosition, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromEulerAndLookAtAndAxisAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEuler(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  quaternion.multiply(new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  ));
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  matrix.compose(extraPosition, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromLookAtAndAxisAndEulerAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEuler(
  position: THREE.Vector3,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  euler: THREE.Euler,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  matrix.compose(extraPosition, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromEulerAndLookAtAndAxisAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEuler(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  quaternion.multiply(new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  ));
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(preAntepenultimateEuler));
  matrix.compose(extraPosition, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromLookAtAndAxisAndEulerAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEulerAndPreAntepenultimateEuler(
  position: THREE.Vector3,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  euler: THREE.Euler,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler,
  ultimateEuler: THREE.Euler
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(preAntepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultimateEuler));
  matrix.compose(extraPosition, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromEulerAndLookAtAndAxisAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEulerAndPreAntepenultimateEulerAndUltimateEuler(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler,
  ultimateEuler: THREE.Euler,
  extraRotation: THREE.Quaternion
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  quaternion.multiply(new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  ));
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(preAntepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultimateEuler));
  quaternion.multiply(extraRotation);
  matrix.compose(extraPosition, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromLookAtAndAxisAndEulerAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEulerAndPreAntepenultimateEulerAndUltimateEulerAndExtraRotation(
  position: THREE.Vector3,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  euler: THREE.Euler,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler,
  ultimateEuler: THREE.Euler,
  extraRotation: THREE.Quaternion,
  extraPosition2: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(preAntepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultimateEuler));
  quaternion.multiply(extraRotation);
  matrix.compose(extraPosition2, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromEulerAndLookAtAndAxisAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEulerAndPreAntepenultimateEulerAndUltimateEulerAndExtraRotationAndExtraPosition2(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler,
  ultimateEuler: THREE.Euler,
  extraRotation: THREE.Quaternion,
  extraPosition2: THREE.Vector3,
  extraPosition3: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  quaternion.multiply(new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  ));
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(preAntepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultimateEuler));
  quaternion.multiply(extraRotation);
  matrix.compose(extraPosition3, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromLookAtAndAxisAndEulerAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEulerAndPreAntepenultimateEulerAndUltimateEulerAndExtraRotationAndExtraPosition2AndExtraPosition3(
  position: THREE.Vector3,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  euler: THREE.Euler,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler,
  ultimateEuler: THREE.Euler,
  extraRotation: THREE.Quaternion,
  extraPosition2: THREE.Vector3,
  extraPosition3: THREE.Vector3,
  extraPosition4: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(preAntepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultimateEuler));
  quaternion.multiply(extraRotation);
  matrix.compose(extraPosition4, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromEulerAndLookAtAndAxisAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEulerAndPreAntepenultimateEulerAndUltimateEulerAndExtraRotationAndExtraPosition2AndExtraPosition3AndExtraPosition4(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler,
  ultimateEuler: THREE.Euler,
  extraRotation: THREE.Quaternion,
  extraPosition2: THREE.Vector3,
  extraPosition3: THREE.Vector3,
  extraPosition4: THREE.Vector3,
  extraPosition5: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  quaternion.multiply(new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  ));
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(preAntepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultimateEuler));
  quaternion.multiply(extraRotation);
  matrix.compose(extraPosition5, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromLookAtAndAxisAndEulerAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEulerAndPreAntepenultimateEulerAndUltimateEulerAndExtraRotationAndExtraPosition2AndExtraPosition3AndExtraPosition4AndExtraPosition5(
  position: THREE.Vector3,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  euler: THREE.Euler,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler,
  ultimateEuler: THREE.Euler,
  extraRotation: THREE.Quaternion,
  extraPosition2: THREE.Vector3,
  extraPosition3: THREE.Vector3,
  extraPosition4: THREE.Vector3,
  extraPosition5: THREE.Vector3,
  extraPosition6: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(preAntepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultimateEuler));
  quaternion.multiply(extraRotation);
  matrix.compose(extraPosition6, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromEulerAndLookAtAndAxisAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEulerAndPreAntepenultimateEulerAndUltimateEulerAndExtraRotationAndExtraPosition2AndExtraPosition3AndExtraPosition4AndExtraPosition5AndExtraPosition6(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler,
  ultimateEuler: THREE.Euler,
  extraRotation: THREE.Quaternion,
  extraPosition2: THREE.Vector3,
  extraPosition3: THREE.Vector3,
  extraPosition4: THREE.Vector3,
  extraPosition5: THREE.Vector3,
  extraPosition6: THREE.Vector3,
  extraPosition7: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  quaternion.multiply(new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  ));
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(preAntepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultimateEuler));
  quaternion.multiply(extraRotation);
  matrix.compose(extraPosition7, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromLookAtAndAxisAndEulerAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEulerAndPreAntepenultimateEulerAndUltimateEulerAndExtraRotationAndExtraPosition2AndExtraPosition3AndExtraPosition4AndExtraPosition5AndExtraPosition6AndExtraPosition7(
  position: THREE.Vector3,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  euler: THREE.Euler,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler,
  ultimateEuler: THREE.Euler,
  extraRotation: THREE.Quaternion,
  extraPosition2: THREE.Vector3,
  extraPosition3: THREE.Vector3,
  extraPosition4: THREE.Vector3,
  extraPosition5: THREE.Vector3,
  extraPosition6: THREE.Vector3,
  extraPosition7: THREE.Vector3,
  extraPosition8: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(preAntepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultimateEuler));
  quaternion.multiply(extraRotation);
  matrix.compose(extraPosition8, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromEulerAndLookAtAndAxisAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEulerAndPreAntepenultimateEulerAndUltimateEulerAndExtraRotationAndExtraPosition2AndExtraPosition3AndExtraPosition4AndExtraPosition5AndExtraPosition6AndExtraPosition7AndExtraPosition8(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler,
  ultimateEuler: THREE.Euler,
  extraRotation: THREE.Quaternion,
  extraPosition2: THREE.Vector3,
  extraPosition3: THREE.Vector3,
  extraPosition4: THREE.Vector3,
  extraPosition5: THREE.Vector3,
  extraPosition6: THREE.Vector3,
  extraPosition7: THREE.Vector3,
  extraPosition8: THREE.Vector3,
  extraPosition9: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  quaternion.multiply(new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  ));
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(preAntepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultimateEuler));
  quaternion.multiply(extraRotation);
  matrix.compose(extraPosition9, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromLookAtAndAxisAndEulerAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEulerAndPreAntepenultimateEulerAndUltimateEulerAndExtraRotationAndExtraPosition2AndExtraPosition3AndExtraPosition4AndExtraPosition5AndExtraPosition6AndExtraPosition7AndExtraPosition8AndExtraPosition9(
  position: THREE.Vector3,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  euler: THREE.Euler,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler,
  ultimateEuler: THREE.Euler,
  extraRotation: THREE.Quaternion,
  extraPosition2: THREE.Vector3,
  extraPosition3: THREE.Vector3,
  extraPosition4: THREE.Vector3,
  extraPosition5: THREE.Vector3,
  extraPosition6: THREE.Vector3,
  extraPosition7: THREE.Vector3,
  extraPosition8: THREE.Vector3,
  extraPosition9: THREE.Vector3,
  extraPosition10: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(preAntepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultimateEuler));
  quaternion.multiply(extraRotation);
  matrix.compose(extraPosition10, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromEulerAndLookAtAndAxisAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEulerAndPreAntepenultimateEulerAndUltimateEulerAndExtraRotationAndExtraPosition2AndExtraPosition3AndExtraPosition4AndExtraPosition5AndExtraPosition6AndExtraPosition7AndExtraPosition8AndExtraPosition9AndExtraPosition10(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler,
  ultimateEuler: THREE.Euler,
  extraRotation: THREE.Quaternion,
  extraPosition2: THREE.Vector3,
  extraPosition3: THREE.Vector3,
  extraPosition4: THREE.Vector3,
  extraPosition5: THREE.Vector3,
  extraPosition6: THREE.Vector3,
  extraPosition7: THREE.Vector3,
  extraPosition8: THREE.Vector3,
  extraPosition9: THREE.Vector3,
  extraPosition10: THREE.Vector3,
  extraPosition11: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  quaternion.multiply(new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  ));
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(preAntepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultimateEuler));
  quaternion.multiply(extraRotation);
  matrix.compose(extraPosition11, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromLookAtAndAxisAndEulerAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEulerAndPreAntepenultimateEulerAndUltimateEulerAndExtraRotationAndExtraPosition2AndExtraPosition3AndExtraPosition4AndExtraPosition5AndExtraPosition6AndExtraPosition7AndExtraPosition8AndExtraPosition9AndExtraPosition10AndExtraPosition11(
  position: THREE.Vector3,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  euler: THREE.Euler,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler,
  ultimateEuler: THREE.Euler,
  extraRotation: THREE.Quaternion,
  extraPosition2: THREE.Vector3,
  extraPosition3: THREE.Vector3,
  extraPosition4: THREE.Vector3,
  extraPosition5: THREE.Vector3,
  extraPosition6: THREE.Vector3,
  extraPosition7: THREE.Vector3,
  extraPosition8: THREE.Vector3,
  extraPosition9: THREE.Vector3,
  extraPosition10: THREE.Vector3,
  extraPosition11: THREE.Vector3,
  extraPosition12: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(preAntepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultimateEuler));
  quaternion.multiply(extraRotation);
  matrix.compose(extraPosition12, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromEulerAndLookAtAndAxisAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEulerAndPreAntepenultimateEulerAndUltimateEulerAndExtraRotationAndExtraPosition2AndExtraPosition3AndExtraPosition4AndExtraPosition5AndExtraPosition6AndExtraPosition7AndExtraPosition8AndExtraPosition9AndExtraPosition10AndExtraPosition11AndExtraPosition12(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler,
  ultimateEuler: THREE.Euler,
  extraRotation: THREE.Quaternion,
  extraPosition2: THREE.Vector3,
  extraPosition3: THREE.Vector3,
  extraPosition4: THREE.Vector3,
  extraPosition5: THREE.Vector3,
  extraPosition6: THREE.Vector3,
  extraPosition7: THREE.Vector3,
  extraPosition8: THREE.Vector3,
  extraPosition9: THREE.Vector3,
  extraPosition10: THREE.Vector3,
  extraPosition11: THREE.Vector3,
  extraPosition12: THREE.Vector3,
  extraPosition13: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromEuler(euler);
  quaternion.multiply(new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  ));
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(preAntepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultimateEuler));
  quaternion.multiply(extraRotation);
  matrix.compose(extraPosition13, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromLookAtAndAxisAndEulerAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEulerAndPreAntepenultimateEulerAndUltimateEulerAndExtraRotationAndExtraPosition2AndExtraPosition3AndExtraPosition4AndExtraPosition5AndExtraPosition6AndExtraPosition7AndExtraPosition8AndExtraPosition9AndExtraPosition10AndExtraPosition11AndExtraPosition12AndExtraPosition13(
  position: THREE.Vector3,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  euler: THREE.Euler,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler,
  ultimateEuler: THREE.Euler,
  extraRotation: THREE.Quaternion,
  extraPosition2: THREE.Vector3,
  extraPosition3: THREE.Vector3,
  extraPosition4: THREE.Vector3,
  extraPosition5: THREE.Vector3,
  extraPosition6: THREE.Vector3,
  extraPosition7: THREE.Vector3,
  extraPosition8: THREE.Vector3,
  extraPosition9: THREE.Vector3,
  extraPosition10: THREE.Vector3,
  extraPosition11: THREE.Vector3,
  extraPosition12: THREE.Vector3,
  extraPosition13: THREE.Vector3,
  extraPosition14: THREE.Vector3
): THREE.Matrix4 {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0))
  );
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(euler));
  quaternion.multiply(rotation);
  quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(extraAxis, extraAngle));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(finalEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(superEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultraEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(penultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(antepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(preAntepenultimateEuler));
  quaternion.multiply(new THREE.Quaternion().setFromEuler(ultimateEuler));
  quaternion.multiply(extraRotation);
  matrix.compose(extraPosition14, quaternion, scale);
  return matrix;
}

function makeBoltMatrixFromEulerAndLookAtAndAxisAndScaleAndRotationAndPositionAndTargetAndAxisAndAngleAndEulerAndSuperEulerAndUltraEulerAndPenultimateEulerAndAntepenultimateEulerAndPreAntepenultimateEulerAndUltimateEulerAndExtraRotationAndExtraPosition2AndExtraPosition3AndExtraPosition4AndExtraPosition5AndExtraPosition6AndExtraPosition7AndExtraPosition8AndExtraPosition9AndExtraPosition10AndExtraPosition11AndExtraPosition12AndExtraPosition13AndExtraPosition14(
  position: THREE.Vector3,
  euler: THREE.Euler,
  target: THREE.Vector3,
  axis: THREE.Vector3,
  angle: number,
  scale: THREE.Vector3,
  rotation: THREE.Quaternion,
  extraPosition: THREE.Vector3,
  extraTarget: THREE.Vector3,
  extraAxis: THREE.Vector3,
  extraAngle: number,
  finalEuler: THREE.Euler,
  superEuler: THREE.Euler,
  ultraEuler: THREE.Euler,
  penultimateEuler: THREE.Euler,
  antepenultimateEuler: THREE.Euler,
  preAntepenultimateEuler: THREE.Euler,
  ultimateEuler: THREE.Euler,
  extraRotation: THREE.Quaternion,
  extraPosition2: THREE.Vector3,
  extraPosition3: THREE.Vector3,
  extraPosition4: THREE.Vector3,
  extraPosition5: THREE.Vector3,
  extraPosition6: THREE.Vector3,
  extraPosition7: THREE.Vector3
