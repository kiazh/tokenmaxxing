import * as THREE from 'three';
import {
  EngineGeometry,
  crankRadius,
  cylinderAxisUnit,
  cylinderAxisPerpendicular,
  cylinderZPosition,
} from './EngineParams';

/** 로브 지널 오프셋 (두 뱅크 로브가 동일 크랭크 핀에=axially 오프셋으로 부착) */
const ROD_JOURNAL_OFFSET = 0.012; // 12mm — 간섭 방지

/**
 * 슬라이더-크레인 운동학 계산기.
 *
 * 모든 피스턴/커맨드 로브 위치는 단일 크랭크 각도 θ에서 계산된다.
 * (Spec §5 — "모든 부품의 위치를 단일 크랭크 축 회전각에서 계산")
 *
 * 좌표계:
 *   X = lateral(뱅크 A +X / 뱅크 B -X), Y = up, Z = longitudinal(크랭크 축)
 *   크랭크 축 = Z축, 크랭크 핀은 XY 평면 내 r 반경에 위치.
 *
 * 피스턴 피핀의 축선상 위치 s (Spec §5 수식):
 *   s = dot(q, u) + sqrt(L² - dot(q, v)²)
 *   (q = 크랭크 핀 위치, u = 실린더 축 단위벡터, v = u에 수직 벡터, L = 로브 길이)
 *
 * 이 formulation은 "실린더 축선이 크랭크 중심을 통과"하는 표준 슬라이더-크레인
 * 기하학에 해당 — V8에서 보어 축선은 크랭크 중심을 통과하므로(뱅크 오프셋이
 * 작음), 피스턴은 u 방향으로만 이동.
 */
export class EngineKinematics {
  constructor(readonly geometry: EngineGeometry) {}

  /**
   * 크랭크 핀의 XY 평면 위치 (Z 제외).
   * @param theta 크랭크 각도 (라디안)
   * @param pinIndex 크랭크 핀 그룹 (0-3)
   */
  crankPinXY(theta: number, pinIndex: number): THREE.Vector2 {
    const r = crankRadius(this.geometry);
    // 크로스 플레인: 핀 k는 θ + k*90° 위상
    const angle = theta + pinIndex * (Math.PI / 2);
    return new THREE.Vector2(r * Math.cos(angle), r * Math.sin(angle));
  }

  /**
   * 실린더 i의 피스턴 피핀 위치 계산.
   * @param theta 크랭크 각도 (라디안)
   * @param cylinderIndex 실린더 인덱스 (0-7)
   */
  computeCylinder(theta: number, cylinderIndex: number): CylinderKinematics {
    const g = this.geometry;
    const u = cylinderAxisUnit(g, cylinderIndex);
    const v = cylinderAxisPerpendicular(g, cylinderIndex);
    const pinGroup = Math.floor(cylinderIndex / 2); // 0-3

    // 크랭크 핀 위치 (XY + Z 오프셋)
    const qXY = this.crankPinXY(theta, pinGroup);
    const zBase = cylinderZPosition(g, cylinderIndex);
    // 두 뱅크 로브는 동일 핀에=axially 오프셋(-δ/+δ)으로 부착 → 간섭 방지
    const bankSide = cylinderIndex % 2 === 0 ? -1 : +1; // 뱅크A=-, 뱅크B=+
    const q = new THREE.Vector3(qXY.x, qXY.y, zBase + bankSide * ROD_JOURNAL_OFFSET);

    // 슬라이더-크레인: s = dot(q,u) + sqrt(L² - dot(q,v)²)
    const dotU = q.dot(u);
    const dotV = q.dot(v);
    const L = g.rodLength;
    const discriminant = L * L - dotV * dotV;
    if (discriminant < 0) {
      throw new Error(`Kinematics: rod cannot reach cylinder axis (dotV=${dotV}, L=${L})`);
    }
    const s = dotU + Math.sqrt(discriminant);

    // 피스턴 피핀 위치: 축선상 s (크랭크 중심 기준)
    const pistonPin = new THREE.Vector3().copy(u).multiplyScalar(s);

    // 로브 방향 단위벡터 (피스턴 피핀 → 크랭크 핀)
    const rodDir = new THREE.Vector3().subVectors(q, pistonPin).normalize();

    return {
      pistonPin,
      crankPin: q.clone(),
      axialPosition: s,
      rodDirection: rodDir,
      cylinderAxis: u.clone(),
      cylinderPerpendicular: v.clone(),
    };
  }

  /**
   * 피스턴 왕복 속도 (m/s) — 크랭크 각도 θ에 대한 d(s)/dθ.
   * @param theta 크랭크 각도 (라디안)
   * @param cylinderIndex 실린더 인덱스 (0-7)
   * @param rpm 현재 RPM (속도 환산에 사용)
   */
  pistonVelocity(theta: number, cylinderIndex: number, rpm: number): number {
    const g = this.geometry;
    const u = cylinderAxisUnit(g, cylinderIndex);
    const v = cylinderAxisPerpendicular(g, cylinderIndex);
    const pinGroup = Math.floor(cylinderIndex / 2);

    const qXY = this.crankPinXY(theta, pinGroup);
    const zBase = cylinderZPosition(g, cylinderIndex);
    const bankSide = cylinderIndex % 2 === 0 ? -1 : +1;
    const q = new THREE.Vector3(qXY.x, qXY.y, zBase + bankSide * ROD_JOURNAL_OFFSET);

    const dotV = q.dot(v);
    const L = g.rodLength;
    const disc = Math.sqrt(Math.max(0, L * L - dotV * dotV));

    // s = dot(q,u) + sqrt(L² - dot(q,v)²)
    // q = r(cos α, sin α, 0) → dot(q,u) = r(cos α u_x + sin α u_y)
    //                              dot(q,v) = r(cos α v_x + sin α v_y)
    // d(dot(q,u))/dθ = -r(sin α u_x + cos α u_y)
    // d(dot(q,v))/dθ = -r(sin α v_x + cos α v_y)
    // ds/dθ = du + (dv * dotV)/disc
    const alpha = theta + pinGroup * (Math.PI / 2);
    const sinA = Math.sin(alpha);
    const cosA = Math.cos(alpha);
    const du = -(sinA * u.x + cosA * u.y);
    const dv = -(sinA * v.x + cosA * v.y);
    const dsdtheta = du + (dv * dotV) / disc;

    // RPM → 각속도 환산: ω = 2π * rpm / 60 (rad/s)
    const omega = (2 * Math.PI * rpm) / 60;
    return dsdtheta * omega;
  }

  /**
   * 크랭크 핀 위치 (World, Z 포함).
   */
  crankPinWorld(theta: number, pinIndex: number): THREE.Vector3 {
    const g = this.geometry;
    const qXY = this.crankPinXY(theta, pinIndex);
    const zBase = cylinderZPosition(g, pinIndex * 2 + 1);
    return new THREE.Vector3(qXY.x, qXY.y, zBase);
  }

  /**
   * 실린더 i의 크랭크 핀 XY 위치 (World, Z 제외).
   */
  crankPinXYForCylinder(theta: number, cylinderIndex: number): THREE.Vector2 {
    const pinGroup = Math.floor(cylinderIndex / 2);
    return this.crankPinXY(theta, pinGroup);
  }
}

/** 실린더 운동학 결과 */
export interface CylinderKinematics {
  /** 피스턴 피핀 위치 (World) */
  pistonPin: THREE.Vector3;
  /** 크랭크 핀 위치 (World) */
  crankPin: THREE.Vector3;
  /** 피스턴 축선상 위치 s (m, 크랭크 중심 기준) */
  axialPosition: number;
  /** 로브 방향 단위벡터 (피스턴 피핀 → 크랭크 핀) */
  rodDirection: THREE.Vector3;
  /** 실린더 축 단위벡터 u */
  cylinderAxis: THREE.Vector3;
  /** 실린더 축 수직 벡터 v */
  cylinderPerpendicular: THREE.Vector3;
}