/**
 * scene/CameraController.ts
 *
 * SPEC §7: 카메라 — 마우스 드래그 360도 회전, 휠 확대/축소, 우클릭 이동.
 * 엔진 전체 보기 / 정면 / 측면 / 상단 / 크랭크샤프트 확대 / 특정 실린더 추적.
 * 카메라 전환은 부드러운 애니메이션 (SPEC §7).
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { getCylinderAxis } from '../core/EngineKinematics';

/** 카메라 뷰 이름 (한국어) */
export type CameraViewName =
  | 'full'      // 엔진 전체 보기
  | 'front'     // 정면 보기
  | 'side'      // 측면 보기
  | 'top'       // 상단 보기
  | 'crank'     // 크랭크샤프트 확대
  | 'cylinder'; // 특정 실린더 추적

export interface CameraTransition {
  targetPosition: THREE.Vector3;
  targetLookAt: THREE.Vector3;
  durationMs: number;
}

/**
 * CameraController — 카메라 전환 및 실린더 추적.
 * OrbitControls와 연동, 부드러운 애니메이션 (SPEC §7).
 */
export class CameraController {
  private controls: OrbitControls;
  private camera: THREE.PerspectiveCamera;

  /** 현재 전환 상태 */
  private transition: CameraTransition | null = null;
  private transitionStart = 0;

  /** 실린더 추적 대상 (SPEC §7: 특정 실린더 추적 카메라) */
  private trackedCylinder: number = -1;

  constructor(camera: THREE.PerspectiveCamera, controls: OrbitControls) {
    this.camera = camera;
    this.controls = controls;
  }

  /**
   * 뷰 전환 — 부드러운 애니메이션 (SPEC §7).
   * @param viewName 카메라 뷰
   * @param cylinderId 특정 실린더 추적 시 (viewName='cylinder')
   */
  setView(viewName: CameraViewName, cylinderId = -1): void {
    const engineCenter = new THREE.Vector3(0, 30, 0); // 엔진 중심

    let targetPos: THREE.Vector3;
    let targetLookAt = engineCenter.clone();

    switch (viewName) {
      case 'full':
        // 엔진 전체 보기 — 기본 오프셋
        targetPos = new THREE.Vector3(300, 200, 300);
        break;
      case 'front':
        // 정면 보기 — x축 기준 정면
        targetPos = new THREE.Vector3(400, 100, 0);
        break;
      case 'side':
        // 측면 보기 — y-z 평면 측면
        targetPos = new THREE.Vector3(0, 100, 400);
        break;
      case 'top':
        // 상단 보기 — y축 상단
        targetPos = new THREE.Vector3(0, 500, 0);
        break;
      case 'crank':
        // 크랭크샤프트 확대 — 크랭크 위치 (x=0, y=30)
        targetPos = new THREE.Vector3(150, 80, 150);
        targetLookAt = new THREE.Vector3(0, 30, 0); // 크랭크 중심
        break;
      case 'cylinder':
        // 특정 실린더 추적 — 실린더 축 기준 (SPEC §7)
        if (cylinderId >= 1 && cylinderId <= 8) {
          const axis = getCylinderAxis(cylinderId);
          targetPos = axis.clone().multiplyScalar(200).add(new THREE.Vector3(0, 60, 0));
          targetLookAt = axis.clone().multiplyScalar(100).add(new THREE.Vector3(0, 60, 0));
        } else {
          targetPos = new THREE.Vector3(300, 200, 300);
        }
        break;
      default:
        targetPos = new THREE.Vector3(300, 200, 300);
    }

    this.transition = {
      targetPosition: targetPos,
      targetLookAt,
      durationMs: 1500, // 부드러운 전환 (SPEC §7)
    };
    this.transitionStart = performance.now();
    this.trackedCylinder = viewName === 'cylinder' ? cylinderId : -1;
  }

  /**
   * 매 프레임 업데이트 — 전환 interpolation.
   * @param nowMs 현재 시간 (ms)
   */
  update(nowMs: number): void {
    if (!this.transition) return;

    const elapsed = nowMs - this.transitionStart;
    const progress = Math.min(1, elapsed / this.transition.durationMs);

    // easeInOutCubic — 부드러운 애니메이션 (SPEC §7)
    const eased = progress < 0.5
      ? 4 * progress * progress * progress
      : 1 - Math.pow(-progress + 2, 3) / 2;

    // 카메라 위치 interpolation
    const startPos = this.camera.position.clone();
    const endPos = this.transition.targetPosition;
    this.camera.position.lerpVectors(startPos, endPos, eased);

    // lookAt interpolation — OrbitControls target
    const startTarget = this.controls.target.clone();
    const endTarget = this.transition.targetLookAt;
    this.controls.target.lerpVectors(startTarget, endTarget, eased);

    if (progress >= 1) {
      this.transition = null;
    }
  }

  /** 실린더 추적 상태 */
  getTrackedCylinder(): number {
    return this.trackedCylinder;
  }

  /** 전환 cancel (사용자 수동 조작 시) */
  cancelTransition(): void {
    this.transition = null;
  }
}
