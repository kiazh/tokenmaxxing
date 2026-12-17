import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * 카메라 컨트롤러: OrbitControls (마드 drag 360° 회전, 휠 zoom, 우클릭 pan).
 *
 * 카메라 transition (smooth animation):
 * - 전체 엔진 뷰 / front / side / top 뷰
 * - 크랭크 shaft 클로즈업
 * - 특정 실린더 추적
 *
 * Smooth transition: lerp position/target over time (easeInOut).
 */
export type CameraPreset = 'full' | 'front' | 'side' | 'top' | 'crankshaft' | 'cylinder';

export class CameraController {
  readonly controls: OrbitControls;
  private readonly camera: THREE.PerspectiveCamera;
  private transitionActive = false;
  private transitionTime = 0;
  private transitionDuration = 1.2; // 초
  private startPos: THREE.Vector3;
  private endPos: THREE.Vector3;
  private startTarget: THREE.Vector3;
  private endTarget: THREE.Vector3;

  constructor(camera: THREE.PerspectiveCamera, domElement: HTMLElement) {
    this.camera = camera;
    this.controls = new OrbitControls(camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.2;
    this.controls.maxDistance = 4;
    this.controls.target.set(0, 0.1, 0);
    this.controls.update();

    this.startPos = new THREE.Vector3();
    this.endPos = new THREE.Vector3();
    this.startTarget = new THREE.Vector3();
    this.endTarget = new THREE.Vector3();
  }

  /**
   * 카메라 transition 시작 (smooth animation).
   * @param preset 'full' | 'front' | 'side' | 'top' | 'crankshaft' | 'cylinder'
   * @param cylinderNumber 실린더 번호 (cylinder preset용, 1..8)
   */
  transitionTo(preset: CameraPreset, cylinderNumber?: number): void {
    this.startPos.copy(this.camera.position);
    this.startTarget.copy(this.controls.target);

    let target = new THREE.Vector3(0, 0.1, 0);
    let pos = new THREE.Vector3(1.2, 0.8, 1.2);

    switch (preset) {
      case 'full':
        pos.set(1.2, 0.8, 1.2);
        target.set(0, 0.1, 0);
        break;
      case 'front':
        pos.set(0, 0.3, 1.5); // 정면 (Z=+1.5, 엔진 앞)
        target.set(0, 0.1, 0);
        break;
      case 'side':
        pos.set(1.5, 0.3, 0); // 측면 (X=+1.5)
        target.set(0, 0.1, 0);
        break;
      case 'top':
        pos.set(0, 1.5, 0.01); // 상단 (Y=+1.5)
        target.set(0, 0.1, 0);
        break;
      case 'crankshaft':
        pos.set(0.6, 0.2, 0.8); // 크랭크 shaft 클로즈업
        target.set(0, 0, 0.3);
        break;
      case 'cylinder': {
        const cylNumber = cylinderNumber ?? 1;
        // 실린더 위치: 뱅크 내 Z (-0.18..+0.18), 축 위
        const cyl = this.getCylinderGeometry(cylNumber);
        if (cyl) {
          const u = new THREE.Vector3(cyl.axis.x, cyl.axis.y, cyl.axis.z).normalize();
          pos.copy(u.clone().multiplyScalar(0.5)).add(new THREE.Vector3(0, 0.2, cyl.zCenter));
          target.set(0, 0.1, cyl.zCenter);
        }
        break;
      }
    }

    this.endPos.copy(pos);
    this.endTarget.copy(target);
    this.transitionActive = true;
    this.transitionTime = 0;
  }

  private getCylinderGeometry(n: number): { axis: { x: number; y: number; z: number }; zCenter: number } | null {
    // (실린더 기하학은 SceneManager/EngineSimulation에서 — 여기서는 간단히)
    return null;
  }

  /** 매 프레임 update (transition + OrbitControls damping) */
  update(dt: number): void {
    if (this.transitionActive) {
      this.transitionTime += dt;
      const t = Math.min(this.transitionTime / this.transitionDuration, 1);
      // easeInOutCubic
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-t * 2 + 2, 3) / 2;

      this.camera.position.lerpVectors(this.startPos, this.endPos, eased);
      this.controls.target.lerpVectors(this.startTarget, this.endTarget, eased);

      if (t >= 1) {
        this.transitionActive = false;
      }
    }
    this.controls.update();
  }

  /** transition 중인지 */
  isTransitioning(): boolean {
    return this.transitionActive;
  }

  dispose(): void {
    this.controls.dispose();
  }
}