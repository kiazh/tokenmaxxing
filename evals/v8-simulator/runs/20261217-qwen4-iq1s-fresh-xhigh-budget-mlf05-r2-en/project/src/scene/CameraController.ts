/**
 * CameraController.ts
 * OrbitControls (드래그 360° 회전, 휠 zoom, 우클릭 pan) +
 * 뷰 프리셋 (전체/전면/측면/상단/크랭크 close-up/실린드 추적) +
 * 부드러운 전환 애니메이션.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CYLINDERS } from '../core/EngineKinematics';

export type ViewName =
  | 'full' | 'front' | 'side' | 'top'
  | 'crankshaft' | 'cylinder';

export interface CameraControllerOptions {
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
}

export class CameraController {
  readonly controls: OrbitControls;
  private camera: THREE.PerspectiveCamera;
  private canvas: HTMLCanvasElement;

  // 전환 상태
  private transition: {
    active: boolean;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    t: number;       // 0..1
    duration: number;
  } | null = null;

  /** 공개 접근자 (PresentationMode/기타가 camera 참조 가능) */
  getCamera(): THREE.PerspectiveCamera {
    return this.camera;
  }

  constructor(options: CameraControllerOptions) {
    this.camera = options.camera;
    this.canvas = options.canvas;

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.15;
    this.controls.maxDistance = 3.0;
    this.controls.target.set(0, 0.15, 0);
    this.controls.update();
  }

  /** 뷰 전환 시작 (부드러운 애니메이션) */
  setView(view: ViewName, cylinderId?: number): void {
    let toPos = new THREE.Vector3();
    let toTarget = new THREE.Vector3(0, 0.15, 0);

    switch (view) {
      case 'full':
        toPos.set(0.6, 0.4, 0.7);
        toTarget.set(0, 0.15, 0);
        break;
      case 'front':
        toPos.set(0, 0.2, 0.9);
        toTarget.set(0, 0.15, 0);
        break;
      case 'side':
        toPos.set(0.9, 0.2, 0);
        toTarget.set(0, 0.15, 0);
        break;
      case 'top':
        toPos.set(0, 0.9, 0.01);
        toTarget.set(0, 0.15, 0);
        break;
      case 'crankshaft':
        toPos.set(0.25, 0.05, 0.25);
        toTarget.set(0, 0, 0);
        break;
      case 'cylinder': {
        // 특정 실린드 추적: 실린드 축 상 위치를 lookAt
        const cyl = CYLINDERS.find((c) => c.id === cylinderId);
        if (cyl) {
          const axis = new THREE.Vector3(
            Math.cos(cyl.axisAngle), Math.sin(cyl.axisAngle), 0,
          );
          // 실린드 중심: 축 상 s=0.16 (midpoint) + zPosition
          const center = axis.clone().multiplyScalar(0.16).add(new THREE.Vector3(0, 0, cyl.zPosition));
          toTarget.copy(center);
          // 카메라는 실린드에서 ~0.3m 거리, 축 perpendicular 방향
          const perp = new THREE.Vector3(-axis.y, axis.x, 0);
          toPos.copy(center).add(perp.multiplyScalar(0.25)).add(new THREE.Vector3(0, 0.1, 0));
        }
        break;
      }
    }

    // 현재 위치/타겟에서 시작
    const fromPos = this.camera.position.clone();
    const fromTarget = this.controls.target.clone();

    this.transition = {
      active: true,
      fromPos, toPos,
      fromTarget, toTarget,
      t: 0,
      duration: 1.2, // 초
    };
  }

  /** 매 프레임: 전환 적용 + OrbitControls 업데이트 */
  update(dt: number): void {
    if (this.transition && this.transition.active) {
      const tr = this.transition;
      tr.t += dt / tr.duration;
      const t = Math.min(1, tr.t);
      // smoothstep easing
      const eased = t * t * (3 - 2 * t);

      const pos = tr.fromPos.clone().lerp(tr.toPos, eased);
      const target = tr.fromTarget.clone().lerp(tr.toTarget, eased);

      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.camera.lookAt(target);

      if (t >= 1) {
        this.transition.active = false;
        this.transition = null;
      }
    }

    this.controls.update();
  }

  /** 전환 취소 (사용자 입력 시) */
  cancelTransition(): void {
    if (this.transition) {
      this.transition.active = false;
      this.transition = null;
    }
  }

  get isTransitioning(): boolean {
    return this.transition !== null && this.transition.active;
  }

  dispose(): void {
    this.controls.dispose();
  }
}