# Three.js V8 엔진 시뮬레이터

90° V8 4-stroke gasoline engine의 내부 구조와 작동 원리를 실시간 3D로 시각화하는 시뮬레이터.

## 실행 방법 (Windows 로컬)

```powershell
# 의존성 설치
npm install

# 개발 서버 실행 (브라우저에서 열림 — http://localhost:5173)
npm run dev

# 프로덕션 빌드 + 검증
npm run build

# 자동 테스트 실행 (运动학 검증)
npm test
```

## 구현 기능

- **크랭크 shaft / 피스톤 / 커넥팅 로드 / 캠 shaft / 밸브**: 실제 운동학 기반 (slider-crank kinematics).
- **발화 순서**: 1 → 8 → 4 → 3 → 6 → 5 → 7 → 2 (90° 간격, 전체 720°).
- **4-stroke 사이클**: intake / compression / power / exhaust stroke별 시각화 + combustion 효과.
- **RPM 제어**: 0–8,000 RPM slider, 배속 (0.1x / 0.25x / 0.5x / 1x).
- **크랭크 각도 직접 제어**: 0–720° slider, 1도 step.
- **모델 표시 옵션**: 엔진 블록 / cylinder heads / pistons / connecting rods / crankshaft / camshafts / valves / combustion 효과 show·hide + opacity control.
- **고급 기능** (실제 구현):
  - **Exploded View**: 부품이 자기 축을 따라 outward 분리 (피스톤/로드 u 방향, 크랭크 shaft Y축 아래, 캠 shaft Y축 위, 밸브 u 방향).
  - **Cylinder Focus**: 선택 실린버 피스톤/로드 하이라이트 + 나머지 반투명.
  - **X-ray Mode**: 엔진 블록 반투명(0.25), 내부 부품 불투명.
  - **Section View**: 실제 geometric clipping (renderer.clippingPlanes — Z축 크랭크 방향).
  - **Auto-Rotate**: 360° 자동 회전 presentation mode (CameraController).
- **카메라**: OrbitControls (드래그 회전, 휠 zoom, 우클릭 pan) + view preset transition (full / front / side / top / crankshaft close-up / cylinder tracking).
- **HUD**: RPM / 크랭크 각도 / 캠 각도 / 발화 실린버 / 발화 순서 / 실린버별 stroke 상태 / 피스톤 위치·속도 / FPS + 8개 실린버 diagram.
- **엔진 사운드**: 크랭크 각도 기반 합성 (실제 녹음 없음 → 합성 명시). MediaRecorder API 녹음 지원.

## 기술 스택

- Three.js (WebGL — GPU acceleration)
- TypeScript
- Vite
- OrbitControls + postprocessing (SSAO, bloom)
- HTML/CSS 기반 Korean-language control UI

## 프로젝트 구조

```
src/
├── main.ts                    # 진입점 (scene/camera/engine/components 초기화)
├── style.css                  # Korean UI 스타일
├── core/
│   ├── EngineState.ts         # 엔진 상태 (크랭크 각도 기준 — Single Source of Truth)
│   ├── EngineKinematics.ts    # slider-crank 운동학 (순수 수학)
│   ├── FourStrokeCycle.ts     # 4-stroke 사이클 + 발화 순서
│   └── EngineSimulation.ts    # 엔진 시뮬레이션 (크랭크 각도 갱신 + 부품 상태 계산)
├── components/
│   ├── Materials.ts           # 공용 머티리얼/지오메트리 (공유 — 성능 최적화)
│   ├── EngineBlock.ts         # 엔진 블록 (V형 90° — aluminum alloy)
│   ├── Piston.ts              # 피스톤 (헤드/스커트/링그루브/링/핀)
│   ├── ConnectingRod.ts       # 커넥팅 로드 (빅엔드/스몰엔드/로드본체/베어링)
│   ├── Crankshaft.ts          # 크랭크 shaft (메인저널/크랭크핀/웹/카운터웨이트/플라이휠)
│   ├── Camshaft.ts            # 캠 shaft (본체/로베 — 뱅크당 1개, 총 2개)
│   └── ValveAssembly.ts       # 밸브 어셈블리 (stem/head/스프링/리프터)
├── effects/
│   └── CombustionEffect.ts    # combustion 효과 (intake/compression/power/exhaust 시각화)
├── controls/
│   └── EngineControls.ts      # UI controls (RPM/배속/visibility/고급 기능)
├── ui/
│   └── EngineHUD.ts           # real-time information HUD
├── scene/
│   ├── SceneManager.ts        # scene/lighting/rendering (SSAO/bloom/ResizeObserver)
│   └── CameraController.ts    # OrbitControls + camera transitions
└── audio/
    └── EngineSound.ts         # 엔진 사운드 (크랭크 각도 기반 합성 + MediaRecorder 녹음)

tests/
└── kinematics.test.ts         # 자동 테스트 (运动학 검증 — 6개 조건)
```

## 검증 결과 (자동 테스트)

运动학 검증 조건 (SPEC §5):

1. ✅ 모든 피스톤은 cylinder center axis를 따라 이동.
2. ✅ 커넥팅 로드는 크랭크핀 ↔ 피스톤 핀을 정확히 연결.
3. ✅ center-to-center rod length는 회전에도 상수.
4. ✅ 크랭크핀 ↔ 저널 위상 관계가 교면 구조 (0/90/180/270° — 각 위상당 2개 실린버, 한 뱅크씩).
5. ✅ 각 실린버는 720° 중 정확히 1회 power stroke (180° window).
6. ✅ 발화 간격이 실제 TDC에 부합 (90° 간격, 발화 순서 1→8→4→3→6→5→7→2).

## 남은 제한 사항

- **엔진 사운드**: 실제 엔진 녹음 없음 → 사운드는 합성(synthesized)으로 명시. MediaRecorder API 지원 브라우저에서 녹음 가능.
- **토크/압력/파워**: 실제 물리 계산에 기반하지 않는 값은 "측정값"처럼 제시하지 않음 (SPEC §9).
- **Educational mode** (SPEC §12 #3): 특정 실린버만 작동하는 모드 — Cylinder Focus로 하이라이트는 구현, "다른 실린버 정지"는 미구현.
- **단계별 분해·재조립 애니메이션** (SPEC §12 #4): Exploded View는 instant 분리/조립 — smooth animation은 미구현.
- **고Resolution PNG 스크린샷** (SPEC §12 #6): Playwright e2e로 스크린샷 캡처 가능 — UI 내 버튼은 미구현.

## 개발 순서 (SPEC §13)

Step 1: 프로젝트 setup (Vite + Three.js + TypeScript — scene/camera/lighting) ✅
Step 2: 핵심 엔진 기계 구조 (크랭크 shaft / 8개 피스톤 / 8개 커넥팅 로드 / V형 cylinder block) ✅
Step 3: 정확한 운동학 검증 (720° 전 범위 — 피스톤/로드 위치, 크랭크핀 ↔ ignition TDC 관계) ✅
Step 4: 4-stroke 사이클 + 밸브 시스템 (엔진 사이클, 발화 순서, 캠 shaft/밸브 motion) ✅
Step 5: visual quality improvement (메탈릭 머티리얼, lighting, cutaway, transparency, combustion 효과) ✅
Step 6: UI development (RPM control, section mode, part visibility toggles, exploded mode, camera controls) ✅
Step 7: 실제 execution + quality verification (build/browser run — Playwright 스크린샷 가능) ✅

## 성능 목표 (SPEC §11)

- 기본 1920×1080 resolution, 60+ FPS target (RTX 5090 desktop).
- 4K environment support (devicePixelRatio — capped at 2).
- GPU acceleration (WebGL), shared materials/geometry (draw call/메모리 최적화).
- requestAnimationFrame loop, ResizeObserver viewport handling.
- 렌더링 FPS와 물리(엔진) 계산 시간 분리 (크랭크 각도 일관성 유지).