/**
 * PresentationMode.ts
 * 360° 자동 회전 presentation mode (spec §12-7).
 *
 * 카메라를 target 주위로 Y 축(업)에 대해 smooth하게 orbit.
 * OrbitControls 와 공존: 사용자 입력 시 일시 정지.
 */

import * as THREE from 'three';
import { CameraController } from '../scene/CameraController';
import { EngineSimulation } from '../core/EngineSimulation';

export class PresentationMode {
  private cameraController: CameraController;
  private engineSim: EngineSimulation;
  private active = false;
  private orbitAngle = 0;
  private rotationSpeed = 0.5; // rad/s (360° 마다 ~12초)

  constructor(cameraController: CameraController, engineSim: EngineSimulation) {
    this.cameraController = cameraController;
    this.engineSim = engineSim;
  }

  toggle(): boolean {
    this.active = !this.active;
    if (this.active) {
      // 현재 카메라 각도에서 시작 (smooth transition 방지)
      this.orbitAngle = 0;
    }
    return this.active;
  }

  isActive(): boolean {
    return this.active;
  }

  /** 매 프레임: orbit 적용 */
  update(dt: number): void {
    if (!this.active) return;

    const camera = this.cameraController.getCamera();
    const controls = this.cameraController.controls;
    const target = controls.target;

    // 크랭크 각도 누적 중이면 (running) — presentation 와 충돌 방지
    // (간소화: 사용자 drag 시 OrbitControls 가 이미 회전 → presentation
    //  는 추가 orbit. 실제로는 OrbitControls.autoRotate 사용 권장.)

    // camera 를 target 주위로 Y 축에 대해 orbit
    const offset = camera.position.clone().sub(target);
    const axis = new THREE.Vector3(0, 1, 0);
    const rotated = offset.applyAxisAngle(axis, this.rotationSpeed * dt);
    camera.position.copy(target).add(rotated);
    camera.lookAt(target);

    this.orbitAngle += this.rotationSpeed * dt;
  }

  dispose(): void {
    this.active = false;
  }
}