import * as THREE from 'three';

/**
 * 공유 PBR 머티리얼 (성능: geometry/material 재사용).
 * 모든 부품이 이 머티리얼 인스턴스를 공유 -> draw call/메모리 최적화.
 */
export class EngineMaterials {
  readonly blockAluminum: THREE.MeshStandardMaterial;
  readonly headAluminum: THREE.MeshStandardMaterial;
  readonly crankSteel: THREE.MeshStandardMaterial;
  readonly rodSteel: THREE.MeshStandardMaterial;
  readonly pistonAluminum: THREE.MeshStandardMaterial;
  readonly valveSteel: THREE.MeshStandardMaterial;
  readonly camShaftSteel: THREE.MeshStandardMaterial;
  readonly springSteel: THREE.MeshStandardMaterial;
  readonly flywheelSteel: THREE.MeshStandardMaterial;
  readonly manifoldCastIron: THREE.MeshStandardMaterial;
  readonly exhaustCastIron: THREE.MeshStandardMaterial;
  readonly oilPanAluminum: THREE.MeshStandardMaterial;
  readonly valveCoverAluminum: THREE.MeshStandardMaterial;
  readonly darkSteel: THREE.MeshStandardMaterial;
  readonly ringGroove: THREE.MeshStandardMaterial;

  constructor() {
    this.blockAluminum = new THREE.MeshStandardMaterial({
      color: 0x9aa4ad, metalness: 0.85, roughness: 0.35,
    });
    this.headAluminum = new THREE.MeshStandardMaterial({
      color: 0xb0b8bd, metalness: 0.8, roughness: 0.4,
    });
    this.crankSteel = new THREE.MeshStandardMaterial({
      color: 0x8d949c, metalness: 0.95, roughness: 0.25,
    });
    this.rodSteel = new THREE.MeshStandardMaterial({
      color: 0x7d848b, metalness: 0.9, roughness: 0.3,
    });
    this.pistonAluminum = new THREE.MeshStandardMaterial({
      color: 0xc8ccd2, metalness: 0.85, roughness: 0.3,
    });
    this.valveSteel = new THREE.MeshStandardMaterial({
      color: 0x9aa0a6, metalness: 0.9, roughness: 0.2,
    });
    this.camShaftSteel = new THREE.MeshStandardMaterial({
      color: 0x84898f, metalness: 0.9, roughness: 0.3,
    });
    this.springSteel = new THREE.MeshStandardMaterial({
      color: 0x6f747a, metalness: 0.8, roughness: 0.4,
    });
    this.flywheelSteel = new THREE.MeshStandardMaterial({
      color: 0x55595e, metalness: 0.9, roughness: 0.35,
    });
    this.manifoldCastIron = new THREE.MeshStandardMaterial({
      color: 0x4a4d52, metalness: 0.6, roughness: 0.5,
    });
    this.exhaustCastIron = new THREE.MeshStandardMaterial({
      color: 0x3a3d42, metalness: 0.5, roughness: 0.6,
    });
    this.oilPanAluminum = new THREE.MeshStandardMaterial({
      color: 0x8f979e, metalness: 0.8, roughness: 0.4,
    });
    this.valveCoverAluminum = new THREE.MeshStandardMaterial({
      color: 0xa7adb3, metalness: 0.8, roughness: 0.4,
    });
    this.darkSteel = new THREE.MeshStandardMaterial({
      color: 0x2f3236, metalness: 0.7, roughness: 0.5,
    });
    this.ringGroove = new THREE.MeshStandardMaterial({
      color: 0x1a1c1f, metalness: 0.6, roughness: 0.6,
    });
  }

  dispose(): void {
    Object.values(this).forEach((m) => (m as THREE.Material).dispose());
  }
}