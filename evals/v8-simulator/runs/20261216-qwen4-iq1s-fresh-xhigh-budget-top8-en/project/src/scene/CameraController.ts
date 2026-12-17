import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EngineState } from '../core/EngineState.js';

/** 카메라 프리셋 이름 */
export enum CameraPreset {
  FullView = 'full',
  Front = 'front',
  Side = 'side',
  Top = 'top',
  CrankshaftCloseup = 'crank',
  CylinderTracking = 'cylinder',
}

/**
 * 카메라 컨트롤러.
 * - OrbitControls: 마우스 드래그 360° 회전, 휠 줌, 우클릭 패닝
 * - 카메라 프리셋 간 부드러운 전환 애니메이션
 * - 특정 실린더 추적 모드 (피스톤 위치를 따라감)
 */
export class CameraController {
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private readonly state: EngineState;

  /** 현재 전환 애니메이션 상태 */
  private transitionActive = false;
  private transitionTime = 0;
  private transitionDuration = 1.2; // 초
  private fromPos = new THREE.Vector3();
  private toPos = new THREE.Vector3();
  private fromTarget = new THREE.Vector3();
  private toTarget = new THREE.Vector3();

  /** 실린더 추적 대상 */
  private trackingCylinder: number | null = null;

  /** 360도 자동 회전 발표 모드 */
  private autoRotate = false;
  private autoRotateSpeed = 0.4; // 라디안/초

  constructor(state: EngineState, container: HTMLElement) {
    this.state = state;
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.01, 50);
    this.camera.position.set(1.2, 0.8, 1.2);

    this.controls = new OrbitControls(this.camera, container);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.15;
    this.controls.maxDistance = 4;
    this.controls.target.set(0, 0.05, 0);
    this.controls.update();

    this.applyPreset(CameraPreset.FullView, false);
  }

  /** 자동 회전 발표 모드 켜기/끄기 */
  setAutoRotate(on: boolean): void {
    this.autoRotate = on;
    if (on) {
      // 정면에서 시작하지 않고 현재 위치에서 부드럽게 회전 시작
      this.transitionActive = false;
    }
  }

  isAutoRotate(): boolean { return this.autoRotate; }

  /** 프리셋 적용 (smooth=false면 즉시) */
  applyPreset(preset: CameraPreset, smooth = true): void {
    const positions: Record<CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
      [CameraPreset.FullView]: {
        pos: new THREE.Vector3(0.85, 0.5, 0.85),
        target: new THREE.Vector3(0, 0.03, 0),
      },
      [CameraPreset.Front]: {
        pos: new THREE.Vector3(0, 0.1, 1.6),
        target: new THREE.Vector3(0, 0.05, 0),
      },
      [CameraPreset.Side]: {
        pos: new THREE.Vector3(1.6, 0.1, 0),
        target: new THREE.Vector3(0, 0.05, 0),
      },
      [CameraPreset.Top]: {
        pos: new THREE.Vector3(0, 1.6, 0.01),
        target: new THREE.Vector3(0, 0.05, 0),
      },
      [CameraPreset.CrankshaftCloseup]: {
        pos: new THREE.Vector3(0.35, -0.1, 0.35),
        target: new THREE.Vector3(0, -0.05, 0),
      },
      [CameraPreset.CylinderTracking]: {
        pos: new THREE.Vector3(0.4, 0.2, 0.4),
        target: new THREE.Vector3(0, 0.1, 0),
      },
    };

    const p = positions[preset];

    if (smooth) {
      this.fromPos.copy(this.camera.position);
      this.toPos.copy(p.pos);
      this.fromTarget.copy(this.controls.target);
      this.toTarget.copy(p.target);
      this.transitionTime = 0;
      this.transitionActive = true;
    } else {
      this.camera.position.copy(p.pos);
      this.controls.target.copy(p.target);
      this.controls.update();
    }
  }

  /** 실린더 추적 시작/중지 */
  setTrackingCylinder(cylinderId: number | null): void {
    this.trackingCylinder = cylinderId;
    if (cylinderId !== null) {
      this.applyPreset(CameraPreset.CylinderTracking, true);
    }
  }

  /** 매 프레임 업데이트: 전환 애니메이션 + 실린더 추적 + 자동 회전 + OrbitControls */
  update(dtSeconds: number): void {
    // 360도 자동 회전 발표 모드: 타겟 주위를 카메라가 공전
    if (this.autoRotate && !this.transitionActive) {
      const angle = this.autoRotateSpeed * dtSeconds;
      // 현재 카메라-타겟 벡터를 Y축(크랭크축) 주위로 회전
      const offset = this.camera.position.clone().sub(this.controls.target);
      const rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
      offset.applyQuaternion(rot);
      this.camera.position.copy(this.controls.target).add(offset);
    }

    // 전환 애니메이션 (smooth easing)
    if (this.transitionActive) {
      this.transitionTime += dtSeconds;
      const t = Math.min(1, this.transitionTime / this.transitionDuration);
      // easeInOutCubic
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      this.camera.position.lerpVectors(this.fromPos, this.toPos, e);
      this.controls.target.lerpVectors(this.fromTarget, this.toTarget, e);
      this.controls.update();

      if (t >= 1) this.transitionActive = false;
    }

    // 실린더 추적: 타겟을 피스톤 위치로 이동
    if (this.trackingCylinder !== null && !this.transitionActive) {
      const cyl = this.state.getCylinder(this.trackingCylinder);
      const y = [-0.135, -0.045, 0.045, 0.135][cyl.crankPinIndex];
      const pistonPos = this.state.getPistonPinPosition(this.trackingCylinder, new THREE.Vector3());

      const target = pistonPos.clone().add(new THREE.Vector3(0, y, 0));
      this.controls.target.lerp(target, 0.1);
      this.controls.update();
    }

    this.controls.update();
  }

  /** 화면 크기 변경 시 종횡비 업데이트 */
  setAspect(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.controls.dispose();
  }
}