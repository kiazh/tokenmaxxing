import * as THREE from 'three';
import { EngineGeometry, DEFAULT_ENGINE_GEOMETRY, cylinderAxisUnit } from '../core/EngineParams';

/**
 * 연소 이펙트 (Combustion Effect) — 각 실린더의 4-스트로크 상태별 시각화.
 *
 * Spec §6 — "각 실린더의 상태를 4중 구분: Intake → Compression → Power → Exhaust":
 *   - Intake: 파란 반투명 particle이 cylinder로 flow.
 *   - Compression: 연료-공기 mixture 압축 시각 효과.
 *   - Power: 적/주황 combustion effect.
 *   - Exhaust: 회색/주황 particle이 exhaust port로 discharge.
 *
 * Ignition은 각 cylinder의 compression TDC(720° 사이클 내)에서 발생.
 *
 * Spec §6 — "cylinder opacity option so internal combustion state can be
 * observed even when the engine exterior is opaque."
 *
 * Geometry approach: 각 실린더별 particle system (Points)을 build.
 * particle은 cylinder axis(u_i) 방향으로 flow. particle color = stroke state.
 */
export class CombustionEffect {
  readonly group: THREE.Group;

  private particleSystems: Record<number, THREE.Points> = {};
  private particleGeometry: THREE.BufferGeometry[] = [];
  private particleMaterial: THREE.PointsMaterial;

  /** 각 실린더의 particle position (cylinder axis u_i direction) */
  private particlePositions: Record<number, Float32Array> = {};

  constructor(geometry: EngineGeometry = DEFAULT_ENGINE_GEOMETRY) {
    this.group = new THREE.Group();
    this.group.name = 'CombustionEffect';

    // 재질 — additive blending (발열/연소 이펙트)
    this.particleMaterial = new THREE.PointsMaterial({
      size: 0.012,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexColors: true,
    });

    this.buildParticles(geometry);
  }

  /** 각 실린더별 particle system build */
  private buildParticles(g: EngineGeometry): void {
    const particleCount = 60; // 각 실린더당 60개 particle (성능 최적화)
    const boreRadius = g.boreDiameter / 2;

    for (let cyl = 1; cyl <= 8; cyl++) {
      const idx = cyl - 1;
      const axis = cylinderAxisUnit(g, idx); // cylinder axis u_i
      const z = [-1.5, -0.5, 0.5, 1.5][Math.floor(idx / 2)] * g.cylinderSpacing;

      // particle geometry — random position within bore (cylinder axis direction)
      const positions = new Float32Array(particleCount * 3);
      const colors = new Float32Array(particleCount * 3);

      for (let i = 0; i < particleCount; i++) {
        // particle position: cylinder axis(u_i) direction + lateral 오프셋
        const alongAxis = (Math.random() - 0.5) * g.stroke; // u_i direction (stroke 범위 내)
        const lateral = (Math.random() - 0.5) * boreRadius * 1.8; // v direction (bore radius)

        positions[i * 3] = axis.x * alongAxis + lateral * (-axis.y);
        positions[i * 3 + 1] = axis.y * alongAxis + lateral * (axis.x);
        positions[i * 3 + 2] = z;

        colors[i * 3] = 0.5;
        colors[i * 3 + 1] = 0.5;
        colors[i * 3 + 2] = 0.5;
      }

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const points = new THREE.Points(geometry, this.particleMaterial);
      points.name = `CombustionParticles_${cyl}`;
      points.position.copy(new THREE.Vector3().copy(axis).multiplyScalar(0.18));
      points.frustumCulled = false;

      this.particleSystems[cyl] = points;
      this.particleGeometry.push(geometry);
      this.particlePositions[cyl] = positions;
      this.group.add(points);
    }
  }

  /**
   * 연소 이펙트 업데이트 — stroke state에 기반.
   * @param strokeStatesFn (cylinderNumber) => StrokeState
   * @param crankAngleDeg 크랭크 각도 (도)
   */
  update(strokeStatesFn: (cylinderNumber: number) => string, _crankAngleDeg: number): void {
    for (let cyl = 1; cyl <= 8; cyl++) {
      const strokeState = strokeStatesFn(cyl);
      const points = this.particleSystems[cyl];
      if (!points) continue;

      const colors = this.particleGeometry[cyl - 1].getAttribute('color') as THREE.BufferAttribute;

      let baseColor: THREE.Color;
      let opacity: number;

      switch (strokeState) {
        case 'intake':
          baseColor = new THREE.Color(0x42a5f5);
          opacity = 0.6;
          break;
        case 'compression':
          baseColor = new THREE.Color(0xab47bc);
          opacity = 0.5;
          break;
        case 'power':
          baseColor = new THREE.Color(0xff7043);
          opacity = 0.8;
          break;
        case 'exhaust':
          baseColor = new THREE.Color(0x9e9e9e);
          opacity = 0.5;
          break;
        default:
          baseColor = new THREE.Color(0x808080);
          opacity = 0.4;
      }

      for (let i = 0; i < colors.count; i++) {
        colors.setXYZ(i, baseColor.r, baseColor.g, baseColor.b);
      }
      colors.needsUpdate = true;

      this.particleMaterial.opacity = opacity;
    }
  }

  /**
   * visibility toggle.
   */
  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  /**
   * 각 실린더별 visibility (cylinder focus 시).
   */
  setCylinderVisibility(cylinderNumber: number, visible: boolean): void {
    const points = this.particleSystems[cylinderNumber];
    if (points) points.visible = visible;
  }

  /**
   * dispose.
   */
  dispose(): void {
    for (const geometry of this.particleGeometry) {
      geometry.dispose();
    }
    this.particleMaterial.dispose();
  }
}