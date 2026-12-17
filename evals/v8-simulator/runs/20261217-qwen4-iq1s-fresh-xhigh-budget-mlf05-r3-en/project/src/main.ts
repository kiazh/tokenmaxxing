import * as THREE from 'three';
import { EngineSimulation } from './core/EngineSimulation';
import { SceneManager } from './scene/SceneManager';
import { CameraController } from './scene/CameraController';
import { EngineControls } from './controls/EngineControls';
import { EngineHUD } from './ui/EngineHUD';
import { ExtensionManager } from './extensions/ExtensionManager';

/**
 * 메인 엔트리: V8 엔진 시뮬레이터 부팅.
 *
 * 물리(크랭크 각도)와 렌더링 FPS handling 분리:
 * - 물리: SceneManager.update(dt) -> EngineSimulation.update(dt) (고정 timestep).
 * - 렌더링: requestAnimationFrame, HUD에 FPS 별도 표시.
 *
 * 크랭크 각도가 Single Source of Truth -> 모든 부품이 snapshot에서 kinematics 결과 적용.
 */

const container = document.getElementById('app')!;

// 엔진 시뮬레이션 (크랭크 각도 Single Source of Truth)
const simulation = new EngineSimulation();

// 씬 관리 (렌더러, 조명, 카메라, 부품)
const sceneManager = new SceneManager(simulation, container);

// 카메라 컨트롤러 (OrbitControls + transition)
const cameraController = new CameraController(sceneManager.camera, sceneManager.renderer.domElement);

// 엔진 컨트롤 (start/stop, RPM, 배속, 등)
const engineControls = new EngineControls(simulation);

// 확장 기능 매니저 (사운드/녹음/스크린샷/자동회전 — SPEC §12)
const extensionManager = new ExtensionManager(cameraController, sceneManager.renderer);

// 엔진 HUD (좌측 정보 + 우측 컨트롤, 한국어 UI)
const hud = new EngineHUD(simulation, engineControls, sceneManager, cameraController, extensionManager, container);

// FPS tracking (rendering과 분리)
let fps = 60;
let lastFpsUpdate = performance.now();
let frameCount = 0;

// 초기 상태: RPM 3000, 정지 (사용자가 start/stop 눌러야 회전 시작)
simulation.setRpm(3000);
simulation.setTimeScale(1);

// 애니메이션 루프 (requestAnimationFrame)
let lastTime = performance.now();

function animate(): void {
  const now = performance.now();
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  // 물리 업데이트 (크랭크 각도 갱신 — 고정 timestep, FPS와 무관)
  simulation.update(dt);

  // 카메라 transition + OrbitControls damping
  cameraController.update(dt);

  // 엔진 상태 -> 모든 부품에 적용 (kinematics 결과)
  const snapshot = simulation.getSnapshot();
  sceneManager.applyEngineState(snapshot);

  // HUD 정보 갱신
  frameCount++;
  if (now - lastFpsUpdate > 1000) {
    fps = frameCount / ((now - lastFpsUpdate) / 1000);
    frameCount = 0;
    lastFpsUpdate = now;
  }
  hud.update(snapshot, fps);

  // 확장 기능: 사운드 갱신 (크랭크 회전/RPM 동기화)
  extensionManager.updateSound(snapshot);

  // 렌더링
  sceneManager.render();

  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);

// cleanup (window unload)
window.addEventListener('beforeunload', () => {
  extensionManager.dispose();
  sceneManager.dispose();
  cameraController.dispose();
});

// 디버깅 훅: 씬/카메라/시뮬레이션 참조 노출 (검증 스크립트에서 사용)
(window as unknown as Record<string, unknown>).__v8debug = {
  scene: sceneManager.scene,
  camera: sceneManager.camera,
  renderer: sceneManager.renderer,
  engineRoot: sceneManager.engineRoot,
  simulation,
  sceneManager,
};