/**
 * Combustion effect — 실린버별 4-스트로크 시각화.
 *
 * - Intake: 파란 translucent particles flow into cylinder
 * - Compression: fuel-air mixture compressed visual effect
 * - Power: red/orange combustion effect
 * - Exhaust: gray/orange particles discharged through exhaust port
 *
 * Ignition occurs at each cylinder's compression TDC in the 720° cycle.
 * Combustion visual effects tuned to not obscure the screen excessively.
 */

import * as THREE from 'three';
import { EngineMaterials, GeometryCache } from '../components/Materials';
import { EngineRuntimeState } from '../core/EngineSimulation';
import { getStrokeState } from '../core/FourStrokeCycle';

export interface CombustionEffectOptions {
  /** 실린버 번호 (1~8) */
  cylinderNumber: number;
  /** 뱅크 부호 (A=+1, B=−1) */
  bankSign: 1 | -1;
  /** 실린버 Z 위치 (mm) */
  zPositionMm: number;
  /** 실린버 보어 지름 (mm) */
  boreDiameterMm: number;
}

/** Combustion effect Object3D 그룹 */
export class CombustionEffect {
  readonly group: THREE.Group;
  private options: CombustionEffectOptions;
  private materials: EngineMaterials;
  private geometryCache: GeometryCache;

  /** combustion glow sphere (power stroke — red/orange) */
  private glow: THREE.Mesh;
  /** gas particles (intake/compression/exhaust — blue/gray) */
  private particles: THREE.Points;
  private particlePositions: Float32Array;
  private particleCount = 40;

  constructor(
    options: CombustionEffectOptions,
    materials: EngineMaterials,
    geometryCache: GeometryCache,
  ) {
    this.options = options;
    this.materials = materials;
    this.geometryCache = geometryCache;

    this.group = new THREE.Group();
    this.group.name = `Combustion_${options.cylinderNumber}`;

    const boreRadius = options.boreDiameterMm / 2;

    // combustion glow sphere (power stroke — 자체 발화, additive)
    this.glow = new THREE.Mesh(
      geometryCache.sphere,
      materials.combustionGlow,
    );
    this.glow.scale.set(boreRadius * 0.9, boreRadius * 0.9, boreRadius * 0.9);
    this.glow.visible = false; // power stroke에서만 표시
    this.group.add(this.glow);

    // gas particles (intake/compression/exhaust — Points)
    this.particlePositions = new Float32Array(this.particleCount * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    this.particles = new THREE.Points(
      geometry,
      materials.gasParticle,
    );
    this.particles.visible = false;
    this.group.add(this.particles);
  }

  /** 엔진 상태 기반 효과 적용 (크랭크 각도 기준 — 임의 보간 아님) */
  applyState(state: EngineRuntimeState): void {
    const cs = state.cylinders[this.options.cylinderNumber - 1];
    if (!cs) return;

    const stroke = getStrokeState(this.options.cylinderNumber, state.cycleAngleDeg);

    // stroke별 효과:
    // - intake: 파란 particles flow into cylinder
    // - compression: mixture compressed (particles 밀집)
    // - power: red/orange combustion glow
    // - exhaust: gray/orange particles discharged

    if (stroke === 'power') {
      // combustion glow (red/orange — 자체 발화, additive)
      this.glow.visible = true;
      const glowIntensity = 1 - cs.pistonOffsetMm / 60; // TDC 부근에서 최대
      this.glow.scale.setScalar(
        (this.options.boreDiameterMm / 2) * 0.9 * Math.max(0.3, glowIntensity),
      );
      const mat = this.glow.material as THREE.MeshBasicMaterial;
      mat.color.set(0xff4400); // red/orange
      mat.opacity = 0.6 * Math.max(0, glowIntensity);
    } else {
      this.glow.visible = false;
    }

    if (stroke === 'intake' || stroke === 'compression' || stroke === 'exhaust') {
      // gas particles (blue for intake, gray for exhaust)
      this.particles.visible = true;
      const mat = this.particles.material as THREE.PointsMaterial;
      if (stroke === 'intake') {
        mat.color.set(0x44aaff); // blue (파란 translucent particles)
        mat.opacity = 0.5;
      } else if (stroke === 'compression') {
        mat.color.set(0x8899aa); // gray-blue (mixture compressed)
        mat.opacity = 0.4;
      } else {
        mat.color.set(0x997766); // gray/orange (exhaust discharged)
        mat.opacity = 0.4;
      }

      // particle positions (실린버 축 u 방향으로 flow)
      const bankAngleRad = (45 * Math.PI) / 180;
      const sin = Math.sin(bankAngleRad);
      const cos = Math.cos(bankAngleRad);
      const sign = this.options.bankSign;
      const axisU: [number, number, number] = [sign * sin, cos, 0];

      for (let i = 0; i < this.particleCount; i++) {
        // particle은 실린버 축(u) 방향으로 flow (intake: 들어옴, exhaust: 나감)
        const progress = (i / this.particleCount);
        const offset = stroke === 'intake'
          ? progress * 30 // intake: 들어옴 (u 방향 +)
          : stroke === 'exhaust'
            ? -progress * 30 // exhaust: 나감 (u 방향 −)
            : progress * 15; // compression: 밀집

        this.particlePositions[i * 3] = axisU[0] * offset + (Math.random() - 0.5) * 8;
        this.particlePositions[i * 3 + 1] = axisU[1] * offset + (Math.random() - 0.5) * 8;
        this.particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 8;
      }
      const attr = this.particles.geometry.getAttribute('position') as THREE.BufferAttribute;
      attr.needsUpdate = true;
    } else {
      this.particles.visible = false;
    }
  }

  /** visibility 설정 ( combustion visual effects show/hide) */
  setVisible(visible: boolean) {
    this.group.visible = visible;
  }

  /** opacity 설정 (cylinder opacity option — 내부 combustion state 관찰) */
  setOpacity(opacity: number) {
    const glowMat = this.glow.material as THREE.MeshBasicMaterial;
    if (glowMat instanceof THREE.MeshBasicMaterial) {
      glowMat.opacity = opacity * 0.6;
      glowMat.needsUpdate = true;
    }
    const particleMat = this.particles.material as THREE.PointsMaterial;
    if (particleMat instanceof THREE.PointsMaterial) {
      particleMat.opacity = opacity * 0.5;
      particleMat.needsUpdate = true;
    }
  }
}