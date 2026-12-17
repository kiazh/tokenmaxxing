/**
 * CameraController.ts
 *
 * Manages camera transitions and view presets:
 *   - Full engine view
 *   - Front view
 *   - Side view
 *   - Top view
 *   - Crankshaft close-up
 *   - Camera tracking a specific cylinder
 *
 * Implements smooth animated transitions between views.
 */

import * as THREE from 'three';
import { ENGINE_SPEC } from '../core/EngineKinematics';

export type ViewPreset =
  | 'full'
  | 'front'
  | 'side'
  | 'top'
  | 'crankshaft'
  | 'cylinder';

export interface CameraTransition {
  /** Target position */
  position: THREE.Vector3;
  /** Target look-at point */
  target: THREE.Vector3;
  /** Duration in seconds */
  duration: number;
}

/**
 * CameraController — manages smooth camera transitions.
 */
export class CameraController {
  private camera: THREE.PerspectiveCamera;
  private controls: any; // OrbitControls
  private activeTransition: CameraTransition | null = null;
  private transitionProgress = 0;
  private startPos: THREE.Vector3;
  private startTarget: THREE.Vector3;

  constructor(camera: THREE.PerspectiveCamera, controls: any) {
    this.camera = camera;
    this.controls = controls;
    this.startPos = new THREE.Vector3();
    this.startTarget = new THREE.Vector3();
  }

  /**
   * Get the view preset configuration.
   */
  private getViewConfig(preset: ViewPreset, cylinderId?: number): CameraTransition {
    const bankAngle = ENGINE_SPEC.BANK_ANGLE;

    switch (preset) {
      case 'full':
        return {
          position: new THREE.Vector3(4, 2.5, 4),
          target: new THREE.Vector3(0, 0, 0),
          duration: 1.5,
        };

      case 'front':
        return {
          position: new THREE.Vector3(0, 0.5, 5),
          target: new THREE.Vector3(0, 0, 0),
          duration: 1.2,
        };

      case 'side':
        return {
          position: new THREE.Vector3(5, 0.5, 0),
          target: new THREE.Vector3(0, 0, 0),
          duration: 1.2,
        };

      case 'top':
        return {
          position: new THREE.Vector3(0, 6, 0.5),
          target: new THREE.Vector3(0, 0, 0),
          duration: 1.2,
        };

      case 'crankshaft':
        return {
          position: new THREE.Vector3(1.5, 0.3, 1.5),
          target: new THREE.Vector3(0, 0, 0),
          duration: 1.0,
        };

      case 'cylinder':
        // Track a specific cylinder
        if (cylinderId !== undefined) {
          const isLeft = cylinderId % 2 === 1;
          const tiltSign = isLeft ? 1 : -1;
          const axis = new THREE.Vector3(
            Math.sin(bankAngle) * tiltSign,
            Math.cos(bankAngle),
            0
          ).normalize();

          // Position camera to look at the cylinder from its axis direction
          const cylPos = axis.clone().multiplyScalar(1.5);
          return {
            position: cylPos.add(new THREE.Vector3(0, 0.5, 0.5)),
            target: axis.clone().multiplyScalar(0.8),
            duration: 1.0,
          };
        }
        return {
          position: new THREE.Vector3(2, 1, 2),
          target: new THREE.Vector3(0, 0, 0),
          duration: 1.0,
        };

      default:
        return {
          position: new THREE.Vector3(4, 2.5, 4),
          target: new THREE.Vector3(0, 0, 0),
          duration: 1.5,
        };
    }
  }

  /**
   * Start a transition to a view preset.
   */
  public transitionTo(preset: ViewPreset, cylinderId?: number): void {
    const config = this.getViewConfig(preset, cylinderId);

    // Record current position and target
    this.startPos.copy(this.camera.position);
    this.startTarget.copy(this.controls.target);

    this.activeTransition = config;
    this.transitionProgress = 0;
  }

  /**
   * Update the camera transition each frame.
   * @param dtSeconds - time delta in seconds
   */
  public update(dtSeconds: number): void {
    if (!this.activeTransition) return;

    this.transitionProgress += dtSeconds / this.activeTransition.duration;

    if (this.transitionProgress >= 1) {
      // Transition complete — snap to final position
      this.camera.position.copy(this.activeTransition.position);
      this.controls.target.copy(this.activeTransition.target);
      this.activeTransition = null;
      this.transitionProgress = 0;
      return;
    }

    // Smooth easing (ease-in-out cubic)
    const t = this.transitionProgress;
    const eased = t < 0.5
      ? 4 * t * t * t
      : 1 - Math.pow(-2 * t + 2, 3) / 2;

    // Interpolate position and target
    const pos = new THREE.Vector3()
      .copy(this.startPos)
      .lerp(this.activeTransition.position, eased);
    const target = new THREE.Vector3()
      .copy(this.startTarget)
      .lerp(this.activeTransition.target, eased);

    this.camera.position.copy(pos);
    this.controls.target.copy(target);
  }

  /**
   * Check if a transition is currently active.
   */
  public isActive(): boolean {
    return this.activeTransition !== null;
  }

  /**
   * Cancel the current transition.
   */
  public cancel(): void {
    this.activeTransition = null;
    this.transitionProgress = 0;
  }

  /**
   * Get the current transition progress (0..1).
   */
  public getProgress(): number {
    return this.transitionProgress;
  }
}