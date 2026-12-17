import './style.css';
import { EngineSimulation } from './core/EngineSimulation.js';
import { EngineControls } from './controls/EngineControls.js';
import { EngineHUD } from './ui/EngineHUD.js';

/**
 * 애플리케이션 진입점.
 * 레이아웃: 좌측 HUD(엔진 정보) / 중앙 3D 뷰포트 / 우측 컨트롤 패널.
 * EngineSimulation이 렌더링 루프를 구동하고, HUD/컨트롤은 프레임 콜백으로 갱신된다.
 */
function init(): void {
  const app = document.getElementById('app');
  if (!app) throw new Error('#app 요소를 찾을 수 없습니다.');

  // 로딩 표시
  const loading = document.createElement('div');
  loading.className = 'loading-overlay';
  loading.innerHTML = '<div class="loading-spinner"></div><p>엔진 시뮬레이터 로딩 중...</p>';
  app.appendChild(loading);

  try {
    // 레이아웃 구성
    const layout = document.createElement('div');
    layout.className = 'app-layout';

    const hudContainer = document.createElement('div');
    hudContainer.className = 'hud-container';

    const viewport = document.createElement('div');
    viewport.className = 'viewport';

    const controlContainer = document.createElement('div');
    controlContainer.className = 'control-container';

    layout.appendChild(hudContainer);
    layout.appendChild(viewport);
    layout.appendChild(controlContainer);
    app.appendChild(layout);

    // 시뮬레이션 초기화
    const sim = new EngineSimulation(viewport);
    const controls = new EngineControls(sim, controlContainer);
    const hud = new EngineHUD(sim, hudContainer);

    // HUD/컨트롤을 프레임 콜백으로 갱신 (렌더링과 물리 계산 분리)
    sim.addFrameListener(() => hud.update());
    sim.addFrameListener(() => controls.refreshIndicators());

    // 시뮬레이션 시작
    sim.start();

    // 디버깅/검증용 노출 (Playwright 스크립트에서 부품 위치 읽기)
    (window as unknown as { __sim: EngineSimulation }).__sim = sim;

    // 로딩 제거
    loading.classList.add('fade-out');
    setTimeout(() => loading.remove(), 600);

    // 키보드 단축키
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        sim.state.setRunning(!sim.state.running);
      }
    });
  } catch (err) {
    console.error('시뮬레이터 초기화 오류:', err);
    loading.innerHTML = `<p style="color:#ef4444">초기화 실패:<br>${(err as Error).message}</p>`;
  }
}

init();