import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * CameraController — OrbitControls + camera preset views + smooth transitions.
 *
 * Spec §7.C — "Camera":
 *   - Mouse drag: 360-degree rotation (OrbitControls)
 *   - Wheel: zoom in and out
 *   - Right-click drag: pan camera
 *   - Full engine view / Front view / Side view / Top view /
 *     Crankshaft close-up / Camera tracking a specific cylinder
 *   - Camera transitions with smooth animation
 */
export class CameraController {
  readonly controls: OrbitControls;

  private camera: THREE.PerspectiveCamera;

  /** 현재 camera preset (null = free orbit) */
  private currentPreset: string | null = null;

  /** smooth transition target (position + lookAt) */
  private transitionTarget: { position: THREE.Vector3; lookAt: THREE.Vector3 } | null = null;
  private transitionProgress = 0;
  private transitionDuration = 1.5; // 초

  constructor(camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer) {
    this.camera = camera;

    // ---------- OrbitControls setup ----------
    this.controls = new OrbitControls(camera, renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.1;
    this.controls.maxDistance = 2.0;
    this.controls.maxPolarAngle = Math.PI * 0.95;
    this.controls.minPolarAngle = Math.PI * 0.05;
    this.controls.target.set(0, 0, 0);
    this.controls.update();

    // mouse button mapping: left=rotate, right=pan, middle=dolly
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
  }

  /**
   * camera preset view — smooth transition.
   */
  setPreset(presetName: string): void {
    this.currentPreset = presetName;

    let targetPosition: THREE.Vector3;
    let targetLookAt: THREE.Vector3;

    switch (presetName) {
      case 'full':
        targetPosition = new THREE.Vector3(0.6, 0.4, 0.6);
        targetLookAt = new THREE.Vector3(0, 0, 0);
        break;

      case 'front':
        targetPosition = new THREE.Vector3(0, 0.2, 0.8);
        targetLookAt = new THREE.Vector3(0, 0, 0);
        break;

      case 'side':
        targetPosition = new THREE.Vector3(0.8, 0.2, 0);
        targetLookAt = new THREE.Vector3(0, 0, 0);
        break;

      case 'top':
        targetPosition = new THREE.Vector3(0, 0.8, 0.01);
        targetLookAt = new THREE.Vector3(0, 0, 0);
        break;

      case 'crankshaft':
        targetPosition = new THREE.Vector3(0.2, 0.1, 0.3);
        targetLookAt = new THREE.Vector3(0, 0, 0);
        break;

      case 'cylinder_1':
      case 'cylinder_2':
      case 'cylinder_3':
      case 'cylinder_4':
      case 'cylinder_5':
      case 'cylinder_6':
      case 'cylinder_7':
      case 'cylinder_8': {
        const cylNum = parseInt(presetName.split('_')[1]);
        const idx = cylNum - 1;
        const axis = new THREE.Vector3(
          idx % 2 === 0 ? 0.7071 : -0.7071,
          0.7071,
          0,
        );
        const z = [-1.5, -0.5, 0.5, 1.5][Math.floor(idx / 2)] * 0.095;
        targetPosition = new THREE.Vector3().copy(axis).multiplyScalar(0.3).add(new THREE.Vector3(0, 0, z));
        targetLookAt = new THREE.Vector3().copy(axis).multiplyScalar(0.18).add(new THREE.Vector3(0, 0, z));
        break;
      }

      default:
        targetPosition = new THREE.Vector3(0.6, 0.4, 0.6);
        targetLookAt = new THREE.Vector3(0, 0, 0);
    }

    this.transitionTarget = { position: targetPosition, lookAt: targetLookAt };
    this.transitionProgress = 0;
  }

  /**
   * update — OrbitControls + smooth transition.
   */
  update(dt: number): void {
    if (this.transitionTarget && this.transitionProgress < 1) {
      this.transitionProgress += dt / this.transitionDuration;

      const t = Math.min(1, this.transitionProgress);
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;

      const startPos = this.camera.position.clone();
      const endPos = this.transitionTarget.position;
      this.camera.position.lerpVectors(startPos, endPos, eased);

      const startTarget = this.controls.target.clone();
      const endTarget = this.transitionTarget.lookAt;
      this.controls.target.lerpVectors(startTarget, endTarget, eased);

      if (this.transitionProgress >= 1) {
        this.transitionTarget = null;
        this.transitionProgress = 0;
      }
    }

    this.controls.update();
  }

  /**
   * 현재 preset getter.
   */
  get preset(): string | null {
    return this.currentPreset;
  }

  /**
   * auto-rotate (360-degree presentation mode).
   */
  setAutoRotate(enabled: boolean, speed = 0.5): void {
    this.controls.autoRotate = enabled;
    this.controls.autoRotateSpeed = speed;
  }

  /**
   * dispose.
   */
  dispose(): void {
    this.controls.dispose();
  }
}