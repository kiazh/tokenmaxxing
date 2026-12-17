/**
 * CombustionEffect.ts
 * 각 실린드 내 기체 흐름/연소 시각화.
 *   intake    : 파란 반투명 입자 → 실린드로 유입
 *   compression: 혼합기 압축 효과
 *   power     : 빨강/주황 연소 (点火 시 flash)
 *   exhaust   : 회색/주황 입자 → 배기 포트 방출
 *
 * GPU 가속: custom ShaderMaterial (단일 draw call, instanced).
 * opacity 옵션 지원.
 */

import * as THREE from 'three';
import { ENGINE_SPEC, CYLINDERS } from '../core/EngineKinematics';

const PARTICLES_PER_CYL = 60;
const TOTAL_PARTICLES = PARTICLES_PER_CYL * 8;

export interface CombustionEffectOptions {
  enabled?: boolean;
}

export class CombustionEffect {
  readonly group: THREE.Group;
  private points: THREE.Points | null = null;
  private shader: THREE.ShaderMaterial | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private timeUniform: THREE.Uniform<number> | null = null;
  private strokeUniforms: THREE.Uniform<Float32Array> | null = null;
  private enabled = true;

  constructor(options: CombustionEffectOptions = {}) {
    this.group = new THREE.Group();
    this.group.name = 'CombustionEffect';
    this.enabled = options.enabled ?? true;

    this.buildParticles();
  }

  private buildParticles(): void {
    // instanced geometry: 각 입자 = cylinder + particle index
    const positions = new Float32Array(TOTAL_PARTICLES * 3);
    const aCylinder = new Float32Array(TOTAL_PARTICLES);
    const aSeed = new Float32Array(TOTAL_PARTICLES);

    for (let i = 0; i < TOTAL_PARTICLES; i++) {
      const cylIdx = Math.floor(i / PARTICLES_PER_CYL);
      const cyl = CYLINDERS[cylIdx];
      const seed = (i % PARTICLES_PER_CYL) / PARTICLES_PER_CYL;

      // 기본 위치: 실린드 축 상 (나중에 shader 가 offset 계산)
      positions[i * 3 + 0] = 0;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = cyl.zPosition;

      aCylinder[i] = cylIdx;
      aSeed[i] = seed;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('aCylinder', new THREE.BufferAttribute(aCylinder, 1));
    this.geometry.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));

    // uniforms
    this.timeUniform = new THREE.Uniform(0);
    this.strokeUniforms = new THREE.Uniform(new Float32Array(8)); // 각 실린드 stroke index (0..3)
    const strokeArr = this.strokeUniforms.value;

    // shader
    const vertexShader = `
      attribute float aCylinder;
      attribute float aSeed;
      uniform float uTime;
      uniform float uStroke[8];
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        int cyl = int(aCylinder);
        float stroke = uStroke[cyl]; // 0=intake,1=compression,2=power,3=exhaust

        // 실린드 축 방향 (bank A/B) — axis angle 로부터
        // (간단화: shader 에서 고정 각도 사용 — 실제 geometry 는 SceneManager 에 의해 변환)
        vec3 base = position;

        // stroke 에 따른 입자 움직임
        float t = fract(uTime * 0.5 + aSeed);
        vec3 offset;
        float alpha;

        if (stroke < 0.5) {
          // intake: 파란 입자 → 실린드로 유입 (아래에서 위로)
          offset = vec3(0.0, t * 0.12, 0.0);
          alpha = 0.6;
          vColor = vec3(0.23, 0.51, 0.96); // 파란색
        } else if (stroke < 1.5) {
          // compression: 혼합기 압축 (입자 밀집, 초록 기조)
          offset = vec3(0.0, 0.08 + t * 0.02, 0.0);
          alpha = 0.4;
          vColor = vec3(0.13, 0.79, 0.36); // 초록
        } else if (stroke < 2.5) {
          // power: 빨강/주황 연소 (flash, 팽창)
          offset = vec3(0.0, 0.10 + t * 0.06, 0.0);
          alpha = 0.9;
          vColor = mix(vec3(0.94, 0.27, 0.27), vec3(0.99, 0.65, 0.13), t); // 빨강→주황
        } else {
          // exhaust: 회색/주황 입자 → 배기 포트 방출 (아래에서 위로, 밖으로)
          offset = vec3(0.0, t * 0.10, 0.0);
          alpha = 0.5;
          vColor = mix(vec3(0.59, 0.64, 0.72), vec3(0.99, 0.65, 0.13), t * 0.3); // 회색→주황
        }

        vec4 mvPosition = modelViewMatrix * vec4(base + offset, 1.0);
        gl_PointSize = (200.0 / -mvPosition.z) * (0.5 + alpha);
        gl_Position = projectionMatrix * mvPosition;
        vAlpha = alpha;
      }
    `;

    const fragmentShader = `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        // 원형 입자 (distance field)
        vec2 coord = gl_PointCoord - vec2(0.5);
        float dist = length(coord);
        if (dist > 0.5) discard;
        float glow = smoothstep(0.5, 0.0, dist);
        gl_FragColor = vec4(vColor, vAlpha * glow);
      }
    `;

    this.shader = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uTime: this.timeUniform as THREE.Uniform<number>,
        uStroke: this.strokeUniforms as THREE.Uniform<Float32Array>,
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.shader);
    this.points.name = 'CombustionParticles';
    this.group.add(this.points);
  }

  /** stroke 상태 업데이트 (각 실린드별) — uniform value 직접 변경 */
  setStrokeStates(strokeIndices: number[]): void {
    if (this.strokeUniforms) {
      const arr = this.strokeUniforms.value;
      for (let i = 0; i < 8; i++) arr[i] = strokeIndices[i];
    }
  }

  /** 시간 업데이트 (애니메이션) */
  setTime(time: number): void {
    if (this.timeUniform) this.timeUniform.value = time;
  }

  /** 가시성/opacity 설정 */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.points) this.points.visible = enabled;
  }

  setOpacity(opacity: number): void {
    // shader 의 alpha 를 opacity 로 스케일 — uniform 추가 (구현 간소화: visible 로 제어)
    if (this.points) this.points.visible = this.enabled && opacity > 0;
  }

  getMaterials(): THREE.Material[] {
    return this.shader ? [this.shader] : [];
  }

  dispose(): void {
    this.geometry?.dispose();
    this.shader?.dispose();
  }
}