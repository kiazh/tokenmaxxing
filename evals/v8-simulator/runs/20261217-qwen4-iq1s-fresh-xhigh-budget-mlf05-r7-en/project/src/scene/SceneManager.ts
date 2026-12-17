/**
 * SceneManager — scene setup, lighting, rendering loop.
 *
 * - Metallic PBR materials / roughness·metalness control
 * - Shadows + ambient occlusion (SSAO)
 * - Ambient lighting + studio lighting / soft highlights
 * - High-resolution rendering support
 * - ResizeObserver viewport handling
 * - requestAnimationFrame loop (FPS와 물리 계산 분리)
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SAOPass } from 'three/examples/jsm/postprocessing/SAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export interface SceneManagerOptions {
  /** canvas element (renderer target) */
  canvas: HTMLCanvasElement;
  /** default resolution (1920×1080) */
  width: number;
  /** height */
  height: number;
  /** pixel ratio (4K support — devicePixelRatio) */
  pixelRatio: number;
  /** shadow map size */
  shadowMapSize: number;
}

/** SceneManager — scene, lighting, rendering */
export class SceneManager {
  readonly scene: THREE.Scene;
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;

  private options: SceneManagerOptions;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private outputPass: OutputPass | null = null;

  /** ambient light (studio lighting — soft) */
  private ambientLight!: THREE.AmbientLight;
  /** directional light (key light — shadows) */
  private keyLight!: THREE.DirectionalLight;
  /** fill light (soft highlights) */
  private fillLight!: THREE.DirectionalLight;
  /** rim light (studio lighting) */
  private rimLight!: THREE.DirectionalLight;
  /** hemisphere light (ambient) */
  private hemiLight!: THREE.HemisphereLight;
  /** SAO pass (simple ambient occlusion) */
  private ssaoPass: SAOPass | null = null;

  /** resize observer (viewport handling) */
  private resizeObserver: ResizeObserver | null = null;

  constructor(options: SceneManagerOptions) {
    this.options = options;

    // scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a1d20); // dark studio background

    // camera (perspective — full engine view)
    this.camera = new THREE.PerspectiveCamera(
      45,
      options.width / options.height,
      0.1,
      1000,
    );
    this.camera.position.set(300, 200, 300);
    this.camera.lookAt(0, 0, 0);

    // renderer (WebGL — GPU acceleration, high-res support)
    this.renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(options.pixelRatio, 2)); // 4K support (capped)
    this.renderer.setSize(options.width, options.height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // PCF shadows (three.js r187+ default)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; // high-quality tone mapping
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // lighting (studio lighting — ambient + key + fill + rim)
    this.setupLighting();

    // postprocessing (SSAO + bloom — high-quality rendering)
    this.setupPostprocessing();

    // resize observer (viewport handling)
    this.setupResizeObserver();
  }

  /** lighting setup (ambient + studio lighting) */
  private setupLighting() {
    // ambient light (soft, low intensity)
    this.ambientLight = new THREE.AmbientLight(0x404060, 0.3);
    this.scene.add(this.ambientLight);

    // hemisphere light (sky/ground ambient)
    this.hemiLight = new THREE.HemisphereLight(0xb0c0ff, 0x202030, 0.4);
    this.scene.add(this.hemiLight);

    // key light (directional — shadows, studio lighting)
    this.keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
    this.keyLight.position.set(200, 300, 200);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = this.options.shadowMapSize;
    this.keyLight.shadow.mapSize.height = this.options.shadowMapSize;
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 1000;
    this.keyLight.shadow.camera.left = -300;
    this.keyLight.shadow.camera.right = 300;
    this.keyLight.shadow.camera.top = 300;
    this.keyLight.shadow.camera.bottom = -300;
    this.keyLight.shadow.bias = -0.0001;
    this.scene.add(this.keyLight);

    // fill light (soft highlights — no shadows)
    this.fillLight = new THREE.DirectionalLight(0x8090a0, 0.4);
    this.fillLight.position.set(-200, 100, -200);
    this.scene.add(this.fillLight);

    // rim light (studio lighting — edge highlights)
    this.rimLight = new THREE.DirectionalLight(0x607080, 0.3);
    this.rimLight.position.set(-100, 200, -300);
    this.scene.add(this.rimLight);
  }

  /** postprocessing setup (SSAO + bloom) */
  private setupPostprocessing() {
    try {
      this.composer = new EffectComposer(this.renderer);
      this.renderPass = new RenderPass(this.scene, this.camera);
      this.composer.addPass(this.renderPass);

      // SAO (Simple Ambient Occlusion — ambient occlusion effect)
      this.ssaoPass = new SAOPass(this.scene, this.camera);
      this.composer.addPass(this.ssaoPass);

      // bloom (soft highlights — combustion glow)
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(this.options.width, this.options.height),
        0.4, // strength
        0.6, // radius
        0.85, // threshold
      );
      this.composer.addPass(this.bloomPass);

      // output pass (tone mapping / color space)
      this.outputPass = new OutputPass();
      this.composer.addPass(this.outputPass);
    } catch (e) {
      // postprocessing unavailable — fallback to direct rendering
      console.warn('Postprocessing setup failed, using direct rendering:', e);
      this.composer = null;
    }
  }

  /** resize observer (viewport handling — ResizeObserver) */
  private setupResizeObserver() {
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          if (width > 0 && height > 0) {
            this.handleResize(width, height);
          }
        }
      });
      this.resizeObserver.observe(this.renderer.domElement);
    }
  }

  /** handle resize (camera + renderer + composer) */
  private handleResize(width: number, height: number) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
  }

  /** render (composer or direct) */
  render() {
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  /** dispose (cleanup) */
  dispose() {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.renderer.dispose();
  }

  /** set pixel ratio (4K support) */
  setPixelRatio(ratio: number) {
    this.renderer.setPixelRatio(Math.min(ratio, 2));
  }

  /** set shadow map size */
  setShadowMapSize(size: number) {
    this.keyLight.shadow.mapSize.width = size;
    this.keyLight.shadow.mapSize.height = size;
    this.keyLight.shadow.needsUpdate = true;
  }

  /** enable/disable bloom (combustion glow intensity) */
  setBloomStrength(strength: number) {
    if (this.bloomPass) {
      this.bloomPass.strength = strength;
    }
  }

  /** enable/disable SSAO */
  setSSAOEnabled(enabled: boolean) {
    if (this.ssaoPass) {
      this.ssaoPass.enabled = enabled;
    }
  }
}