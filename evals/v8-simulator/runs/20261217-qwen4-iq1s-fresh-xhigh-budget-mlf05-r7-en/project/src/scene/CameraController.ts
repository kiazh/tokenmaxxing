/**
 * CameraController — OrbitControls + camera transitions.
 *
 * - Mouse drag: 360-degree rotation (OrbitControls)
 * - Wheel: zoom in and out
 * - Right-click drag: pan camera
 * - Full engine view / front view / side view / top view / crankshaft close-up
 * - Camera tracking a specific cylinder
 * - Smooth animation transitions (lerp/easing)
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export type ViewPreset =
  | 'full'      // 전체 엔진 뷰
  | 'front'     // front view
  | 'side'      // side view
  | 'top'       // top view
  | 'crankshaft' // 크랭크 shaft close-up
  | 'cylinder'; // 특정 실린버 tracking

export interface CameraControllerOptions {
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  /** cylinder tracking target (실린버 Z 위치) */
  getCylinderZPosition: (cylinderNumber: number) => number;
}

/** CameraController — OrbitControls + smooth transitions */
export class CameraController {
  readonly controls: OrbitControls;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private getCylinderZPosition: (n: number) => number;

  /** 현재 transition target (smooth animation) */
  private transitionTarget: {
    position: THREE.Vector3;
    lookAt: THREE.Vector3;
    duration: number;
    elapsed: number;
  } | null = null;

  /** auto-rotate presentation mode (360-degree auto-rotating) */
  private autoRotate = false;
  private autoRotateSpeed = 0.5; // deg/s

  constructor(options: CameraControllerOptions) {
    this.camera = options.camera;
    this.renderer = options.renderer;
    this.getCylinderZPosition = options.getCylinderZPosition;

    // OrbitControls (mouse drag rotation, wheel zoom, right-click pan)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; // smooth damping
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 50;
    this.controls.maxDistance = 1000;
    this.controls.maxPolarAngle = Math.PI * 0.95; // prevent over-rotation
    this.controls.target.set(0, 0, 0); // look at engine center
    this.controls.update();
  }

  /** view preset transition (smooth animation) */
  setView(preset: ViewPreset, cylinderNumber?: number) {
    const target = this.computeViewTarget(preset, cylinderNumber);
    this.startTransition(target.position, target.lookAt, 1.5); // 1.5s smooth transition
  }

  /** compute view target position/lookAt for preset */
  private computeViewTarget(
    preset: ViewPreset,
    cylinderNumber?: number,
  ): { position: THREE.Vector3; lookAt: THREE.Vector3 } {
    const engineCenter = new THREE.Vector3(0, 0, 0);

    switch (preset) {
      case 'full':
        // 전체 엔진 뷰 — diagonal, distance ~400
        return {
          position: new THREE.Vector3(300, 250, 300),
          lookAt: engineCenter.clone(),
        };
      case 'front':
        // front view — +Z (flywheel end) looking toward −Z
        return {
          position: new THREE.Vector3(0, 100, 400),
          lookAt: engineCenter.clone(),
        };
      case 'side':
        // side view — +X looking toward −X
        return {
          position: new THREE.Vector3(400, 100, 0),
          lookAt: engineCenter.clone(),
        };
      case 'top':
        // top view — +Y looking down
        return {
          position: new THREE.Vector3(0, 500, 0),
          lookAt: engineCenter.clone(),
        };
      case 'crankshaft':
        // 크랭크 shaft close-up — near crank axis
        return {
          position: new THREE.Vector3(150, 80, 150),
          lookAt: new THREE.Vector3(0, 0, 0),
        };
      case 'cylinder':
        // 특정 실린버 tracking — cylinder Z position
        if (cylinderNumber !== undefined) {
          const z = this.getCylinderZPosition(cylinderNumber);
          return {
            position: new THREE.Vector3(200, 150, z + 100),
            lookAt: new THREE.Vector3(0, 0, z),
          };
        }
        // fallback to full
        return {
          position: new THREE.Vector3(300, 250, 300),
          lookAt: engineCenter.clone(),
        };
    }
  }

  /** start smooth transition (lerp/easing) */
  private startTransition(
    position: THREE.Vector3,
    lookAt: THREE.Vector3,
    duration: number,
  ) {
    this.transitionTarget = {
      position: position.clone(),
      lookAt: lookAt.clone(),
      duration,
      elapsed: 0,
    };
  }

  /** update (per frame — smooth transition + auto-rotate) */
  update(deltaTimeSec: number) {
    // smooth transition (ease-in-out)
    if (this.transitionTarget) {
      this.transitionTarget.elapsed += deltaTimeSec;
      const t = Math.min(1, this.transitionTarget.elapsed / this.transitionTarget.duration);
      // ease-in-out cubic
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-t * 2 + 2, 3) / 2;

      // lerp camera position/lookAt
      this.camera.position.lerp(this.transitionTarget.position, eased);
      this.controls.target.lerp(this.transitionTarget.lookAt, eased);
      this.controls.update();

      if (t >= 1) {
        this.transitionTarget = null;
      }
    }

    // auto-rotate presentation mode (360-degree auto-rotating)
    if (this.autoRotate && !this.transitionTarget) {
      const angle = (this.autoRotateSpeed * Math.PI / 180) * deltaTimeSec;
      // rotate camera around Y axis (auto-rotate)
      const radius = this.camera.position.length();
      const theta = Math.atan2(this.camera.position.x, this.camera.position.z);
      const newTheta = theta + angle;
      this.camera.position.x = radius * Math.sin(newTheta);
      this.camera.position.z = radius * Math.cos(newTheta);
      this.controls.update();
    }

    // OrbitControls update (damping)
    this.controls.update();
  }

  /** enable/disable auto-rotate (presentation mode) */
  setAutoRotate(enabled: boolean, speedDegPerSec = 0.5) {
    this.autoRotate = enabled;
    this.autoRotateSpeed = speedDegPerSec;
  }

  /** get auto-rotate state */
  isAutoRotateEnabled(): boolean {
    return this.autoRotate;
  }

  /** dispose (cleanup) */
  dispose() {
    this.controls.dispose();
  }

  /** reset camera to default position */
  reset() {
    this.camera.position.set(300, 250, 300);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }
}