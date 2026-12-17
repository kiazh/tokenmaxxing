import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { EngineSimulation } from '../core/EngineSimulation.js';

/** Camera view presets for the engine simulator. */
export type ViewPreset = 'full' | 'front' | 'side' | 'top' | 'crankshaft' | 'cylinder';

/**
 * Manages camera interaction and smooth transitions between view presets.
 * Mouse drag rotates, wheel zooms and right-drag pans via OrbitControls.
 */
export class CameraController {
  readonly controls: OrbitControls;

  private camera: THREE.PerspectiveCamera;
  private simulation: EngineSimulation;
  private domElement: HTMLElement;

  /** Transition state: interpolate from the current pose to a target pose. */
  private startPos = new THREE.Vector3();
  private startLookAt = new THREE.Vector3();
  private endPos = new THREE.Vector3();
  private endLookAt = new THREE.Vector3();
  private transitionActive = false;
  private transitionTime = 0;
  private transitionDuration = 1.2;

  constructor(
    camera: THREE.PerspectiveCamera,
    simulation: EngineSimulation,
    domElement: HTMLElement,
  ) {
    this.camera = camera;
    this.simulation = simulation;
    this.domElement = domElement;

    this.controls = new OrbitControls(camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.2;
    this.controls.maxDistance = 4;
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  /** Update the camera each frame (damping + preset transitions). */
  update(dtSeconds: number): void {
    if (this.transitionActive) {
      this.transitionTime += dtSeconds;
      const t = Math.min(1, this.transitionTime / this.transitionDuration);
      // Smoothstep easing for a natural camera move.
      const eased = t * t * (3 - 2 * t);
      this.camera.position.lerpVectors(this.startPos, this.endPos, eased);
      this.controls.target.lerpVectors(this.startLookAt, this.endLookAt, eased);
      if (t >= 1) {
        this.transitionActive = false;
      }
    }
    this.controls.update();
  }

  /** Begin a transition from the current camera pose to a preset pose. */
  private beginTransition(endPos: THREE.Vector3, endLookAt: THREE.Vector3): void {
    this.startPos.copy(this.camera.position);
    this.startLookAt.copy(this.controls.target);
    this.endPos.copy(endPos);
    this.endLookAt.copy(endLookAt);
    this.transitionActive = true;
    this.transitionTime = 0;
  }

  /** Apply a view preset with smooth animation. */
  setView(preset: ViewPreset): void {
    const pos = new THREE.Vector3();
    const look = new THREE.Vector3();
    switch (preset) {
      case 'full':
        pos.set(1.2, 0.6, 1.2);
        look.set(0, 0, 0);
        break;
      case 'front':
        pos.set(0, 0.2, 1.4);
        look.set(0, 0, 0);
        break;
      case 'side':
        pos.set(1.4, 0.2, 0);
        look.set(0, 0, 0);
        break;
      case 'top':
        pos.set(0, 1.4, 0.01);
        look.set(0, 0, 0);
        break;
      case 'crankshaft':
        pos.set(0.5, 0.1, 0.6);
        look.set(0, 0, 0.2);
        break;
      case 'cylinder': {
        const id = this.simulation.focusedCylinderId ?? 1;
        const cyl = this.simulation.kinematics.getCylinder(id);
        pos.copy(cyl.axis).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.2, 0));
        look.copy(cyl.axis).multiplyScalar(0.3);
        break;
      }
    }
    this.beginTransition(pos, look);
  }

  /** Smoothly move the camera to track a specific cylinder. */
  trackCylinder(id: number): void {
    const cyl = this.simulation.kinematics.getCylinder(id);
    const pos = cyl.axis.clone().multiplyScalar(0.4).add(new THREE.Vector3(0, 0.15, 0));
    const look = cyl.axis.clone().multiplyScalar(0.25);
    this.beginTransition(pos, look);
  }

  dispose(): void {
    this.controls.dispose();
  }
}