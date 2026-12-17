import * as THREE from 'three';

/** 공유 머티리얼 풀 — 지오메트리/머티리얼 재사용으로 드로우콜·메모리 최적화 */
export class MaterialLibrary {
  readonly blockAluminum: THREE.MeshStandardMaterial;
  readonly blockAluminumDark: THREE.MeshStandardMaterial;
  readonly steel: THREE.MeshStandardMaterial;
  readonly steelDark: THREE.MeshStandardMaterial;
  readonly pistonAluminum: THREE.MeshStandardMaterial;
  readonly pistonRing: THREE.MeshStandardMaterial;
  readonly valveStem: THREE.MeshStandardMaterial;
  readonly valveHead: THREE.MeshStandardMaterial;
  readonly spring: THREE.MeshStandardMaterial;
  readonly bearingBronze: THREE.MeshStandardMaterial;
  readonly flywheelSteel: THREE.MeshStandardMaterial;
  readonly camShaft: THREE.MeshStandardMaterial;
  readonly manifoldIron: THREE.MeshStandardMaterial;
  readonly exhaustManifold: THREE.MeshStandardMaterial;
  readonly oilPan: THREE.MeshStandardMaterial;
  readonly valveCover: THREE.MeshStandardMaterial;
  readonly cylinderLiner: THREE.MeshStandardMaterial;
  readonly gasket: THREE.MeshStandardMaterial;
  readonly bolt: THREE.MeshStandardMaterial;

  constructor() {
    this.blockAluminum = new THREE.MeshStandardMaterial({
      color: 0xb9bdc6, metalness: 0.85, roughness: 0.38,
    });
    this.blockAluminumDark = new THREE.MeshStandardMaterial({
      color: 0x8f949e, metalness: 0.8, roughness: 0.45,
    });
    this.steel = new THREE.MeshStandardMaterial({
      color: 0x9aa0aa, metalness: 1.0, roughness: 0.28,
    });
    this.steelDark = new THREE.MeshStandardMaterial({
      color: 0x6b7078, metalness: 0.95, roughness: 0.4,
    });
    this.pistonAluminum = new THREE.MeshStandardMaterial({
      color: 0xd2d6dd, metalness: 0.9, roughness: 0.3,
    });
    this.pistonRing = new THREE.MeshStandardMaterial({
      color: 0x4a4d52, metalness: 0.9, roughness: 0.5,
    });
    this.valveStem = new THREE.MeshStandardMaterial({
      color: 0xa8adb5, metalness: 1.0, roughness: 0.35,
    });
    this.valveHead = new THREE.MeshStandardMaterial({
      color: 0x8d929b, metalness: 0.95, roughness: 0.4,
    });
    this.spring = new THREE.MeshStandardMaterial({
      color: 0x3a3d42, metalness: 0.8, roughness: 0.6,
    });
    this.bearingBronze = new THREE.MeshStandardMaterial({
      color: 0xb08d57, metalness: 0.9, roughness: 0.35,
    });
    this.flywheelSteel = new THREE.MeshStandardMaterial({
      color: 0x7a7f88, metalness: 1.0, roughness: 0.35,
    });
    this.camShaft = new THREE.MeshStandardMaterial({
      color: 0x848992, metalness: 0.95, roughness: 0.35,
    });
    this.manifoldIron = new THREE.MeshStandardMaterial({
      color: 0x6f747c, metalness: 0.85, roughness: 0.5,
    });
    this.exhaustManifold = new THREE.MeshStandardMaterial({
      color: 0x5a5048, metalness: 0.8, roughness: 0.6,
    });
    this.oilPan = new THREE.MeshStandardMaterial({
      color: 0x2e3238, metalness: 0.7, roughness: 0.55,
    });
    this.valveCover = new THREE.MeshStandardMaterial({
      color: 0x1f2937, metalness: 0.6, roughness: 0.45,
    });
    this.cylinderLiner = new THREE.MeshStandardMaterial({
      color: 0x2a2d31, metalness: 0.85, roughness: 0.5, side: THREE.DoubleSide,
    });
    this.gasket = new THREE.MeshStandardMaterial({
      color: 0x14161a, metalness: 0.2, roughness: 0.9,
    });
    this.bolt = new THREE.MeshStandardMaterial({
      color: 0x555a62, metalness: 0.9, roughness: 0.45,
    });
  }

  dispose(): void {
    Object.values(this).forEach((m) => {
      if (m instanceof THREE.Material) m.dispose();
    });
  }
}

/** 공유 지오메트리 풀 */
export class GeometryLibrary {
  readonly cylinder: THREE.CylinderGeometry;
  readonly box: THREE.BoxGeometry;
  readonly sphere: THREE.SphereGeometry;
  readonly torus: THREE.TorusGeometry;
  readonly cone: THREE.ConeGeometry;

  constructor() {
    this.cylinder = new THREE.CylinderGeometry(1, 1, 1, 24);
    this.box = new THREE.BoxGeometry(1, 1, 1);
    this.sphere = new THREE.SphereGeometry(1, 16, 12);
    this.torus = new THREE.TorusGeometry(1, 0.3, 8, 24);
    this.cone = new THREE.ConeGeometry(1, 1, 16);
  }

  dispose(): void {
    Object.values(this).forEach((g) => {
      if (g instanceof THREE.BufferGeometry) g.dispose();
    });
  }
}

/** 공유 지오메트리를 스케일링하여 사용 (재사용 최적화) */
export function scaledMesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  scale: THREE.Vector3 | number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  if (typeof scale === 'number') mesh.scale.setScalar(scale);
  else mesh.scale.copy(scale as THREE.Vector3);
  return mesh;
}