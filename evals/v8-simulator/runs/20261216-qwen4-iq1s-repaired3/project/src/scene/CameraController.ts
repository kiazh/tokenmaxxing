// FILE CameraController.ts

/**
 * scene/CameraController.ts
 *
 * SPEC §7: Camera — mouse drag 360° rotation, wheel zoom, right-click pan.
 * Engine full view / front / side / top / crankshaft zoom / specific cylinder tracking.
 * Camera transitions are smooth animations (SPEC §7).
 *
 * Upright-rendered engine mapping:
 *   EngineAssembly is rotated -90° about X.
 *   Local physics point (x, y, z) maps to world (x, z, -y).
 *   Crank axis is world X at origin; engine physical vertical (local +Z) is world +Y up.
 *   Bank0 axis local (0, +sin45, cos45) maps to world direction (0, cos45, -sin45).
 *   Bank1 axis local (0, +sin45, cos45) maps to world direction (0, cos45, +sin45).
 *   Cylinder x stations: [-120, -40, 40, 120] for odd cylinders 1,3,5,7 and even 2,4,6,8.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { getCylinderAxis } from '../core/EngineKinematics';

/** Camera view names (English) */
export type CameraViewName =
  | 'full'      // Engine full view
  | 'front'     // Front view
  | 'side'      // Side view
  | 'top'       // Top view
  | 'crank'     // Crankshaft zoom
  | 'cylinder'; // Specific cylinder tracking

export interface CameraTransition {
  targetPosition: THREE.Vector3;
  targetLookAt: THREE.Vector3;
  durationMs: number;
}

/**
 * CameraController — camera transitions and cylinder tracking.
 * Linked with OrbitControls, smooth animation (SPEC §7).
 */
export class CameraController {
  private controls: OrbitControls;
  private camera: THREE.PerspectiveCamera;

  /** Current transition state */
  private transition: CameraTransition | null = null;
  private transitionStart = 0;

  /** Cylinder tracking target (SPEC §7: specific cylinder tracking camera) */
  private trackedCylinder: number = -1;

  constructor(camera: THREE.PerspectiveCamera, controls: OrbitControls) {
    this.camera = camera;
    this.controls = controls;
  }

  /**
   * View transition — smooth animation (SPEC §7).
   * @param viewName Camera view
   * @param cylinderId For specific cylinder tracking (viewName='cylinder')
   */
  setView(viewName: CameraViewName, cylinderId = -1): void {
    let targetPos: THREE.Vector3;
    let targetLookAt = new THREE.Vector3(0, 100, 0); // Engine center default

    switch (viewName) {
      case 'full':
        // Engine full view — default offset
        targetPos = new THREE.Vector3(520, 360, 540);
        targetLookAt = new THREE.Vector3(10, 100, 0);
        break;

      case 'front':
        // Front view — looking along X axis from positive side
        targetPos = new THREE.Vector3(680, 190, 0);
        targetLookAt = new THREE.Vector3(0, 100, 0);
        break;

      case 'side':
        // Side view — looking along Z axis from positive side
        targetPos = new THREE.Vector3(0, 210, 680);
        targetLookAt = new THREE.Vector3(0, 100, 0);
        break;

      case 'top':
        // Top view — looking down Y axis
        targetPos = new THREE.Vector3(0, 760, 0);
        targetLookAt = new THREE.Vector3(0, 80, 0);
        break;

      case 'crank':
        // Crankshaft zoom — close-up on crank axis area
        targetPos = new THREE.Vector3(250, 80, 230);
        targetLookAt = new THREE.Vector3(0, 10, 0); // Crank center
        break;

      case 'cylinder':
        // Specific cylinder tracking — based on cylinder axis (SPEC §7)
        if (cylinderId >= 1 && cylinderId <= 8) {
          const bankIndex = Math.floor((cylinderId - 1) / 2); // 0-3 for each bank
          const xOffset = bankIndex * 80 - 120; // [-120, -40, 40, 120]

          // Bank selection: odd cylinders (1,3,5,7) -> bank0, even cylinders (2,4,6,8) -> bank1
          const isOdd = cylinderId % 2 === 1;
          const bank = isOdd ? 0 : 1;

          // Cylinder center in world coordinates:
          //   x = xOffset, y = 100, z = -99 (bank0) or +99 (bank1)
          const cylinderCenter = new THREE.Vector3(
            xOffset,
            100,
            bank === 0 ? -99 : 99
          );

          // Camera position: target + offset (170, 90, 210)
          targetPos = cylinderCenter.clone().add(new THREE.Vector3(170, 90, 210));

          // Look at the cylinder center
          targetLookAt = cylinderCenter.clone();
        } else {
          // Invalid cylinder — fallback to full view
          targetPos = new THREE.Vector3(520, 360, 540);
          targetLookAt = new THREE.Vector3(10, 100, 0);
        }
        break;

      default:
        targetPos = new THREE.Vector3(520, 360, 540);
        targetLookAt = new THREE.Vector3(10, 100, 0);
    }

    this.transition = {
      targetPosition: targetPos,
      targetLookAt,
      durationMs: 1200, // Smooth transition (SPEC §7)
    };
    this.transitionStart = performance.now();
    this.trackedCylinder = viewName === 'cylinder' ? cylinderId : -1;
  }

  /**
   * Per-frame update — transition interpolation.
   * @param nowMs Current time (ms)
   */
  update(nowMs: number): void {
    if (!this.transition) return;

    const elapsed = nowMs - this.transitionStart;
    const progress = Math.min(1, elapsed / this.transition.durationMs);

    // easeInOutCubic — smooth animation (SPEC §7)
    const eased = progress < 0.5
      ? 4 * progress * progress * progress
      : 1 - Math.pow(-progress + 2, 3) / 2;

    // Camera position interpolation
    const startPos = this.camera.position.clone();
    const endPos = this.transition.targetPosition;
    this.camera.position.lerpVectors(startPos, endPos, eased);

    // LookAt interpolation — OrbitControls target
    const startTarget = this.controls.target.clone();
    const endTarget = this.transition.targetLookAt;
    this.controls.target.lerpVectors(startTarget, endTarget, eased);

    if (progress >= 1) {
      this.transition = null;
    }
  }

  /** Cylinder tracking state */
  getTrackedCylinder(): number {
    return this.trackedCylinder;
  }

  /** Cancel transition (when user manually operates) */
  cancelTransition(): void {
    this.transition = null;
  }
}