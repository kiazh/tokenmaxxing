import * as THREE from 'three';
import { EngineState } from '../core/EngineState.js';
import { StrokeState } from '../core/EngineKinematics.js';

/**
 * 연소 및 가스 흐름 효과.
 * - 실린더당 파티클 시스템 (흡기: 파란색 유입 / 압축: 밀집 / 동력: 적·주황 화염 / 배기: 회색 배출)
 * - 점화 시점(압축 TDC)에 발화 글로우 + 공유 점화 광원 플래시
 * - 파티클은 단일 BufferGeometry로 관리 (드로우콜 최적화)
 */
export class CombustionEffect {
  readonly group: THREE.Group;
  private readonly state: EngineState;

  private readonly particleCount = 30;
  private readonly positions: Float32Array[] = [];
  private readonly colors: Float32Array[] = [];
  private readonly phases: Float32Array[] = [];
  private readonly pointsList: THREE.Points[] = [];

  /** 공유 점화 광원 (발화 중인 실린더를 따라감) */
  private readonly ignitionLight: THREE.PointLight;
  private readonly glowMeshes: THREE.Mesh[] = [];
  private readonly glowGeo: THREE.SphereGeometry;
  private readonly glowMat: THREE.MeshBasicMaterial;

  private readonly _tmp = new THREE.Vector3();
  private readonly _axis = new THREE.Vector3();

  constructor(state: EngineState) {
    this.state = state;
    this.group = new THREE.Group();
    this.group.name = 'combustion-effects';

    this.glowGeo = new THREE.SphereGeometry(1, 12, 8);
    this.glowMat = new THREE.MeshBasicMaterial({
      color: 0xff6622, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });

    for (const cyl of state.cylinders) {
      this.buildCylinderParticles(cyl);
      this.buildGlow(cyl);
    }

    // 공유 점화 광원
    this.ignitionLight = new THREE.PointLight(0xff5511, 0, 0.6, 2);
    this.group.add(this.ignitionLight);
  }

  private buildCylinderParticles(cyl: { id: number; bank: 0 | 1; crankPinIndex: number }): void {
    const n = this.particleCount;
    const positions = new Float32Array(n * 3);
    const colors = new Float32Array(n * 3);
    const phases = new Float32Array(n);

    for (let i = 0; i < n; i++) {
      phases[i] = Math.random();
      positions[i * 3] = 0;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = 0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.012, vertexColors: true, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    points.name = `gas-${cyl.id}`;
    this.pointsList.push(points);
    this.positions.push(positions);
    this.colors.push(colors);
    this.phases.push(phases);
    this.group.add(points);
  }

  private buildGlow(cyl: { id: number }): void {
    const glow = new THREE.Mesh(this.glowGeo, this.glowMat.clone());
    glow.name = `glow-${cyl.id}`;
    glow.scale.setScalar(0.001);
    glow.visible = false;
    this.glowMeshes.push(glow);
    this.group.add(glow);
  }

  /** 매 프레임: 실린더 상태에 따른 파티클/글로우 갱신 */
  update(): void {
    const states = this.state.getCylinderStates();
    let firingCyl = -1;
    let firingIntensity = 0;

    for (let i = 0; i < this.state.cylinders.length; i++) {
      const cyl = this.state.cylinders[i];
      const cs = states[i];
      const n = this.particleCount;
      const pos = this.positions[i];
      const col = this.colors[i];
      const phase = this.phases[i];

      // 실린더 축 및 기준점
      this.state.getCylinderAxis(cyl.bank, this._axis);
      const y = [-0.135, -0.045, 0.045, 0.135][cyl.crankPinIndex];
      const base = new THREE.Vector3(0, y, 0);

      // 피스톤 위치 (axis 방향 s)
      const pistonS = 0.115 + cs.pistonPosition * 0.09; // BDC~TDC 범위 근사
      const headS = 0.23; // 헤드 끝 (보어 상단)

      for (let p = 0; p < n; p++) {
        const t = (phase[p] + this.state.simTime * 0.5) % 1; // 파티클 순환 위상
        let x = 0, yy = 0, z = 0;

        switch (cs.stroke) {
          case StrokeState.Intake: {
            // 흡기: 헤드 포트에서 피스톤 방향으로 파란색 유입
            const s = headS - t * (headS - pistonS);
            const spread = 0.02 * Math.sin(phase[p] * 10 + this.state.simTime * 3);
            x = spread * Math.cos(phase[p] * 6.28);
            z = spread * Math.sin(phase[p] * 6.28);
            yy = s;
            col[p * 3] = 0.25; col[p * 3 + 1] = 0.55; col[p * 3 + 2] = 1.0; // 파랑
            break;
          }
          case StrokeState.Compression: {
            // 압축: 혼합기가 피스톤 방향으로 밀집 (보라/흰색)
            const s = pistonS + (headS - pistonS) * (1 - t);
            const spread = 0.012 * t;
            x = spread * Math.cos(phase[p] * 6.28);
            z = spread * Math.sin(phase[p] * 6.28);
            yy = s;
            col[p * 3] = 0.75; col[p * 3 + 1] = 0.65; col[p * 3 + 2] = 1.0; // 보라빛 흰색
            break;
          }
          case StrokeState.Power: {
            // 동력: 적·주황 화염 (피스톤 위에서 확산 후 피스톤에 밀림)
            const s = headS - t * (headS - pistonS) * 0.7;
            const spread = 0.025 * (1 - t);
            x = spread * Math.cos(phase[p] * 6.28 + this.state.simTime * 8);
            z = spread * Math.sin(phase[p] * 6.28 + this.state.simTime * 8);
            yy = s;
            col[p * 3] = 1.0; col[p * 3 + 1] = 0.4 - t * 0.2; col[p * 3 + 2] = 0.1; // 적→주황
            break;
          }
          case StrokeState.Exhaust: {
            // 배기: 피스톤에서 헤드 포트로 회색 배출
            const s = pistonS + t * (headS - pistonS);
            const spread = 0.015 * (1 - t);
            x = spread * Math.cos(phase[p] * 6.28);
            z = spread * Math.sin(phase[p] * 6.28);
            yy = s;
            col[p * 3] = 0.6; col[p * 3 + 1] = 0.6; col[p * 3 + 2] = 0.65; // 회색
          }
        }

        // 로컬 → 월드 변환 (axis 방향 + Y 오프셋)
        this._tmp.copy(this._axis).multiplyScalar(yy).add(base);
        this._tmp.x += x;
        this._tmp.z += z;
        pos[p * 3] = this._tmp.x;
        pos[p * 3 + 1] = this._tmp.y;
        pos[p * 3 + 2] = this._tmp.z;
      }

      // 글로우: 동력 스트로크 초기(점화 직후)에 플래시
      const glow = this.glowMeshes[i];
      if (cs.stroke === StrokeState.Power && cs.strokeProgress < 0.25) {
        const intensity = 1 - cs.strokeProgress / 0.25;
        glow.visible = true;
        glow.scale.setScalar(0.03 + intensity * 0.04);
        (glow.material as THREE.MeshBasicMaterial).opacity = intensity * 0.8;
        // 글로우 위치: 헤드 끝附近
        this._tmp.copy(this._axis).multiplyScalar(headS - 0.02).add(base);
        glow.position.copy(this._tmp);

        if (intensity > firingIntensity) {
          firingIntensity = intensity;
          firingCyl = cyl.id;
        }
      } else {
        glow.visible = false;
      }
    }

    // 공유 점화 광원: 가장 세게 발화 중인 실린더를 따라감
    if (firingCyl >= 0) {
      const cyl = this.state.getCylinder(firingCyl);
      this.state.getCylinderAxis(cyl.bank, this._axis);
      const y = [-0.135, -0.045, 0.045, 0.135][cyl.crankPinIndex];
      this._tmp.copy(this._axis).multiplyScalar(0.2).add(new THREE.Vector3(0, y, 0));
      this.ignitionLight.position.copy(this._tmp);
      this.ignitionLight.intensity = firingIntensity * 3;
    } else {
      this.ignitionLight.intensity = 0;
    }

    // 지오메트리 업데이트
    for (const points of this.pointsList) {
      (points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (points.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  /** 연소 효과 표시/숨김 */
  setVisible(on: boolean): void {
    this.group.visible = on;
  }

  dispose(): void {
    for (const p of this.pointsList) {
      p.geometry.dispose();
      (p.material as THREE.PointsMaterial).dispose();
    }
    for (const g of this.glowMeshes) {
      (g.material as THREE.MeshBasicMaterial).dispose();
    }
    this.glowGeo.dispose();
  }
}