/**
 * 공용 머티리얼/지오메트리 — 재사용 및 공유.
 *
 * 성능 최적화: 지오메트리와 머티리얼을 공유하여 draw call/메모리를 최소화.
 */

import * as THREE from 'three';

/** 엔진에 사용되는 머티리얼 (PBR 메탈릭) */
export interface EngineMaterials {
  /** 알루미늄 합금 (엔진 블록/크랭크 케이스/오일 팬) */
  aluminum: THREE.MeshStandardMaterial;
  /** 크랭크 shaft (강철, 매끄럽게) */
  steel: THREE.MeshStandardMaterial;
  /** 피스톤 (알루미늄, 약간 매끄럽게) */
  pistonAluminum: THREE.MeshStandardMaterial;
  /** 커넥팅 로드 (강철) */
  rodSteel: THREE.MeshStandardMaterial;
  /** 밸브 (강철/합금) */
  valveSteel: THREE.MeshStandardMaterial;
  /** 밸브 스프링 (강철) */
  springSteel: THREE.MeshStandardMaterial;
  /** 캠 shaft (강철) */
  camSteel: THREE.MeshStandardMaterial;
  /** 캠 로베 (강철) */
  camLobeSteel: THREE.MeshStandardMaterial;
  /** 인테이크 매니 fold (알루미늄) */
  intakeAluminum: THREE.MeshStandardMaterial;
  /** egzhaust 매니 fold (스테인리스/주철) */
  exhaustSteel: THREE.MeshStandardMaterial;
  /** 밸브 커버 (알루미늄) */
  valveCoverAluminum: THREE.MeshStandardMaterial;
  /** 플라이휠 (강철, 어둡게) */
  flywheelSteel: THREE.MeshStandardMaterial;
  /** combustion glow (자체 발화, emissive) */
  combustionGlow: THREE.MeshBasicMaterial;
  /** gas particle (투명, additive) */
  gasParticle: THREE.PointsMaterial;
}

/** 지오메트리 캐시 (공유) */
export interface GeometryCache {
  cylinder: THREE.CylinderGeometry;
  box: THREE.BoxGeometry;
  sphere: THREE.SphereGeometry;
  torus: THREE.TorusGeometry;
  plane: THREE.PlaneGeometry;
}

/** 머티리얼 생성 및 공유 */
export function createEngineMaterials(): EngineMaterials {
  const aluminum = new THREE.MeshStandardMaterial({
    color: 0xb8bcc0,
    metalness: 0.9,
    roughness: 0.35,
  });

  const steel = new THREE.MeshStandardMaterial({
    color: 0x9aa0a6,
    metalness: 1.0,
    roughness: 0.25,
  });

  const pistonAluminum = new THREE.MeshStandardMaterial({
    color: 0xc8ccd0,
    metalness: 0.85,
    roughness: 0.3,
  });

  const rodSteel = new THREE.MeshStandardMaterial({
    color: 0x8a9096,
    metalness: 1.0,
    roughness: 0.3,
  });

  const valveSteel = new THREE.MeshStandardMaterial({
    color: 0xa0a4a8,
    metalness: 1.0,
    roughness: 0.2,
  });

  const springSteel = new THREE.MeshStandardMaterial({
    color: 0x707478,
    metalness: 0.9,
    roughness: 0.4,
  });

  const camSteel = new THREE.MeshStandardMaterial({
    color: 0x8a8e92,
    metalness: 1.0,
    roughness: 0.3,
  });

  const camLobeSteel = new THREE.MeshStandardMaterial({
    color: 0x76787c,
    metalness: 1.0,
    roughness: 0.25,
  });

  const intakeAluminum = new THREE.MeshStandardMaterial({
    color: 0xb0b4b8,
    metalness: 0.8,
    roughness: 0.4,
  });

  const exhaustSteel = new THREE.MeshStandardMaterial({
    color: 0x6a6e72,
    metalness: 0.9,
    roughness: 0.5,
  });

  const valveCoverAluminum = new THREE.MeshStandardMaterial({
    color: 0xa8acb0,
    metalness: 0.8,
    roughness: 0.4,
  });

  const flywheelSteel = new THREE.MeshStandardMaterial({
    color: 0x3a3e42,
    metalness: 1.0,
    roughness: 0.5,
  });

  const combustionGlow = new THREE.MeshBasicMaterial({
    color: 0xff6600,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const gasParticle = new THREE.PointsMaterial({
    color: 0x44aaff,
    size: 0.6,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  return {
    aluminum,
    steel,
    pistonAluminum,
    rodSteel,
    valveSteel,
    springSteel,
    camSteel,
    camLobeSteel,
    intakeAluminum,
    exhaustSteel,
    valveCoverAluminum,
    flywheelSteel,
    combustionGlow,
    gasParticle,
  };
}

/** 지오메트리 캐시 생성 (공유) */
export function createGeometryCache(): GeometryCache {
  return {
    cylinder: new THREE.CylinderGeometry(1, 1, 1, 24),
    box: new THREE.BoxGeometry(1, 1, 1),
    sphere: new THREE.SphereGeometry(1, 16, 12),
    torus: new THREE.TorusGeometry(1, 0.3, 8, 24),
    plane: new THREE.PlaneGeometry(1, 1),
  };
}

/** 머티리얼 opacity 설정 (X-ray/투명 모드) */
export function setMaterialOpacity(
  material: THREE.Material,
  opacity: number,
  transparent = true,
) {
  if (material instanceof THREE.MeshStandardMaterial ||
      material instanceof THREE.MeshBasicMaterial) {
    material.opacity = opacity;
    material.transparent = transparent;
    material.needsUpdate = true;
  }
}

/** 머티리얼 depthWrite/transparent 설정 */
export function configureTransparency(
  material: THREE.Material,
  transparent: boolean,
  depthWrite = true,
) {
  if (material instanceof THREE.MeshStandardMaterial ||
      material instanceof THREE.MeshBasicMaterial) {
    material.transparent = transparent;
    material.depthWrite = depthWrite;
    material.needsUpdate = true;
  }
}