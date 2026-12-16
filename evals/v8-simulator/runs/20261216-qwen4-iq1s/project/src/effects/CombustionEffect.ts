/**
 * effects/CombustionEffect.ts
 *
 * SPEC §6: 4행정 사이클 시각화 — 연소 시각 효과.
 * - 흡기: 파란색 반투명 입자 유입
 * - 압축: 연료·공기 혼합물 압축 시각 효과
 * - 폭발: 붉은색/주황색 연소 효과 (过度 가리지 않도록 조정)
 * - 배기: 회색/주황색 입자 배출
 * - 점화: 720도 사이클의 실린더별 압축 상사점(TDC)에서 발생
 */

import * as THREE from 'three';
import { getCylinderAxis, ENGINE_GEOMETRY } from '../core/EngineKinematics';

export interface CombustionEffectOptions {
  visible: boolean;
  /** 연소 강도 (0~1) — SPEC: "过度하게 화면을 가리지 않도록 조정" */
  intensity: number;
}

/**
 * 연소 효과 — 각 실린더의 폭발 행정 중 TDC 시점.
 *
 * 프로시저럴 파티스크(Points) + emissive mesh로 구현.
 * GPU 가속 (SPEC §2: WebGL 기반 GPU 가속).
 */
export class CombustionEffect {
  readonly group: THREE.Group;

  private particleSystem: THREE.Points;
  private particleGeometry: THREE.BufferGeometry;
  private particleMaterial: THREE.PointsMaterial;
  private glowMeshes: THREE.Mesh[] = [];

  /** 실린더별 파티스크 상태 */
  private particlePositions: Float32Array = new Float32Array(0);
  private particleVelocities: Float32Array = new Float32Array(0);
  private particleCount = 64; // 각 실린더당 (SPEC §11: Particle 최적화)

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'CombustionEffects';

    // 파티스크 geometry — 프로시저럴 (SPEC §2: 외부 3D 모델 없이)
    const positions = new Float32Array(this.particleCount * 8 * 3);
    const velocities = new Float32Array(this.particleCount * 8 * 3);

    for (let cyl = 0; cyl < 8; cyl++) {
      const axis = getCylinderAxis(cyl + 1);
      for (let p = 0; p < this.particleCount; p++) {
        // 실린더 내부 — bore 반경 내 랜덤 위치
        const r = Math.random() * ENGINE_GEOMETRY.bore / 2 * 0.8;
        const angle = Math.random() * Math.PI * 2;
        const x = axis.x * r * Math.cos(angle);
        const y = axis.y * r * Math.sin(angle) + (Math.random() - 0.5) * 20;
        const z = axis.z * r * Math.cos(angle) + (Math.random() - 0.5) * 20;

        positions[cyl * this.particleCount * 3 + p * 3] = x;
        positions[cyl * this.particleCount * 3 + p * 3 + 1] = y;
        positions[cyl * this.particleCount * 3 + p * 3 + 2] = z;

        velocities[p * 3] = (Math.random() - 0.5) * 2;
        velocities[p * 3 + 1] = (Math.random() - 0.5) * 2;
        velocities[p * 3 + 2] = (Math.random() - 0.5) * 2;
      }
    }

    this.particleGeometry = new THREE.BufferGeometry();
    this.particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    // 재질 — additive blending (SPEC §6: "过度하게 화면을 가리지 않도록")
    this.particleMaterial = new THREE.PointsMaterial({
      color: 0xff6b2c,
      size: 4,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.particleSystem = new THREE.Points(this.particleGeometry, this.particleMaterial);
    this.particleSystem.name = 'CombustionParticles';
    this.group.add(this.particleSystem);

    // 글로우 mesh (각 실린더 — 폭발 행정 중 TDC 시점)
    for (let cyl = 0; cyl < 8; cyl++) {
      const glow = new THREE.Mesh(
        new THREE.SphereGeometry(ENGINE_GEOMETRY.bore / 2 * 0.9, 16, 16),
        new THREE.MeshBasicMaterial({
          color: 0xff4400,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      glow.name = `Glow${cyl}`;
      this.glowMeshes.push(glow);
      this.group.add(glow);
    }
  }

  /**
   * 연소 효과 업데이트 — 각 실린더의 폭발 행정 (strokePhase=2) 중 TDC 시점.
   * @param states 실린더별 상태 (FourStrokeCycle)
   * @param crankAngleDeg 크랭크 각도
   * @param opts 표시 옵션
   */
  update(states: Array<{ id: number; strokePhase: number }>, crankAngleDeg: number, opts: CombustionEffectOptions): void {
    // 표시 여부
    this.group.visible = opts.visible;

    if (!opts.visible) return;

    // 각 실린더의 폭발 행정 중 TDC 시점 — 점화 (SPEC §6: "점화는 720도 사이클의 실린더별 압축 상사점에서 발생")
    for (const state of states) {
      const cylIdx = state.id - 1;
      const glow = this.glowMeshes[cylIdx];

      if (state.strokePhase === 2) {
        // 폭발 행정 — TDC 시점 이후 연소 강도
        const relPhase = ((crankAngleDeg - 360) % 720 + 720) % 720; // 점화 시점 기준
        const intensity = Math.max(0, 1 - relPhase / 180); // TDC→BDC 감쇠

        // 글로우 — SPEC §6: "연소 시각 효과는过度하게 화면을 가리지 않도록 조정"
        (glow.material as THREE.MeshBasicMaterial).opacity = intensity * opts.intensity * 0.3;

        // 파티스크 — 붉은색/주황색 (SPEC §6)
        this.particleMaterial.color.setHex(0xff4400);
        this.particleMaterial.opacity = intensity * opts.intensity * 0.5;
      } else {
        (glow.material as THREE.MeshBasicMaterial).opacity = 0;
      }
    }

    // 파티스크 animation — SPEC §11: "불필요한 Geometry 재생성 금지"
    const posAttr = this.particleGeometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      // simple drift — GPU 가속, CPU-side update (SPEC §11: Draw Call 최적화)
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);
      posAttr.setXYZ(i, x + 0.01, y + 0.01, z + 0.01);
    }
    posAttr.needsUpdate = true;
  }

  dispose(): void {
    this.particleGeometry.dispose();
    this.particleMaterial.dispose();
    for (const glow of this.glowMeshes) {
      (glow.material as THREE.Material).dispose();
    }
  }
}
