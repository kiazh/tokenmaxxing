# Three.js V8 엔진 3D 시뮬레이터

실시간 3D로 자동차 **90° V8 4-stroke gasoline engine**의 내부 구조와 작동 원리를 시각화하는 프로젝트입니다. 단순한 3D 모델 뷰어가 아니라, 크랭크轴 회전, 피스톤 왕복, connecting rod motion, 밸브 개폐, firing order까지 실제 운동학(EK) 관계를 구현한 엔진 operation education / mechanical-engineering simulation application입니다.

## 실행 방법 (Windows)

```powershell
# 의존성 설치
npm install

# 개발 서버 실행 (기본: http://localhost:5173)
npm run dev

# 또는 프로덕션 빌드 후 미리보기
npm run build
npm run preview   # http://localhost:4173
```

브라우저에서 `http://localhost:5173`을 열면 엔진 시뮬레이터가 즉시 실행됩니다.

## 자동 테스트 실행

运动学 검증 조건(Section 5)을 자동으로 확인합니다:

```powershell
npm test          # vitest run (21개 테스트 전부 통과)
npm run typecheck # tsc --noEmit (타입 오류 없음)
```

## 스크린샷 캡처 (Playwright, 옵션)

개발 서버가 실행 중인 상태에서 다음 명령으로 여러 각도의 스크린샷을captures합니다:

```powershell
node scripts/capture-screenshots.mjs
```

`screenshots/` 폴더에 6개 각도(전체/전면/측면/상단/크랭轴 closeup/X-ray)의 PNG가 저장됩니다.

## 구현된 기능 요약

- **정밀 운동학**: 단일 크랭크 각도(crankAngle)에서 모든 부품 위치를 계산. slider-crank formula `s = dot(q,u) + sqrt(L² − dot(q,v)²)` 사용. sine wave나 keyframe animation이 아닌 실제 mechanical structure 기반 motion.
- **90° V8 cross-plane 크랭**: 4 crank pins at 90° phases, 각 pin은 양 bank의 cylinder 1개씩(2개)를 담당. axial interference 없는 rod arrangement.
- **Firing order**: `1 → 8 → 4 → 3 → 6 → 5 → 7 → 2` (90° 간隔), 각 cylinder당 720°에 1회 power stroke.
- **Camshaft**: bank당 1개(총 2개), 크랭크轴的 1/2 속도로 회전.
- **Valves**: cylinder당 intake 1 + exhaust 1 (총 16개), cam profile 기반 lift, spring/lifter 포함.
- **4-stroke cycle visualization**: intake(파란 particles) → compression(노란 compressed mixture) → power(빨강/주황 combustion) → exhaust(회색 particles). ignition은 각 cylinder의 compression TDC에서.
- **카메라**: OrbitControls(드래그 360° 회전, 휠 zoom, 우클릭 pan), preset views(전체/전면/측면/상단/크랭轴 closeup/실린더 추적), smooth transition animation.
- **UI (한국어)**: 좌측 engine info/HUD, 우측 control panel. start/stop, RPM slider(0–8000), slow motion(0.1/0.25/0.5/1x), direct crank angle(0–720°), step, direction/firing indicator.
- **모델 표시 옵션**: block/heads/pistons/rods/crankshaft/camshafts/valves/combustion show-hide, block opacity slider.
- **고급 기능**: exploded view(부품 smooth separation), cylinder focus(highlight + others semi-transparent), X-ray mode, section view(실제 geometric clipping).
- **부가기능**: engine sound(합성, Web Audio), recording(MediaRecorder), high-res PNG screenshot, 360° auto-rotate, educational mode, staged disassembly.

## 검증 결과

- TypeScript 컴러: `tsc --noEmit` exit 0 (오류 없음)
- 자동 테스트: **21/21 통과** (运动学 조건 6개 + cycle/valve/simulation 검증)
- 프로덕션 빌드: `vite build` 성공 (595 KB, gzip 148 KB)
- 개발 서버: HTTP 200 응답 확인

## 남은 제한점 (Remaining limitations)

- **엔진 사운드는 합성(synthesized)**입니다. 실제 engine recording이 없으므로 Web Audio API로 합성하며, spec에 따라 이를 명시합니다.
- **torque/pressure/power 값**은 실제 physical calculation으로 backed되지 않으므로 HUD에 표시하지 않습니다(spec 요구). 운동학 양(angle, position, velocity)만 표시.
- **부품 geometry는 procedural** modeling이며 external 3D models을 쓰지 않습니다. 다만 실제 engine과 100% 일치하는 치수/세부 구조는 아님.
- **Section view**는 block material에 clipping plane을 적용하되 moving parts는 clip하지 않는 방식입니다. 완전한 cross-section rendering은 아님.
- **Recording**은 MediaRecorder를 지원하는 브라우저에서만 작동(대부분의 Chromium/Firefox). Safari는 제한적.

## 코드 구조 (spec Section 10)

```
src/
├── main.ts                    # 앱 진입점, UI wiring
├── style.css                  # 한국어 UI 스타일
├── core/
│   ├── EngineSimulation.ts    # 엔진 상태 컨트롤러 (crank angle single source of truth)
│   ├── EngineKinematics.ts    # V8 cross-plane 운동학
│   └── FourStrokeCycle.ts     # 720° cycle tracking
├── components/
│   ├── EngineBlock.ts         # crankcase/banks/heads/pan/covers/manifolds
│   ├── Piston.ts              # head/skirt/rings/pin
│   ├── ConnectingRod.ts       # big end/small end/body/bearing
│   ├── Crankshaft.ts          # journals/pins/webs/counterweights/flywheel
│   ├── Camshaft.ts            # shaft + lobes (bank당 1개)
│   └── ValveAssembly.ts       # valves/springs/lifters
├── effects/
│   └── CombustionEffect.ts    # stroke별 gas flow particles
├── controls/
│   └── EngineControls.ts      # control panel wiring
├── ui/
│   └── EngineHUD.ts           # real-time HUD + cylinder diagram
└── scene/
    ├── SceneManager.ts        # renderer/scene/lights/animation loop
    └── CameraController.ts    # OrbitControls + preset transitions
```

모든 부품은 common engine state를 공유하며 크랭크 회전 각도를 single source of truth로 사용합니다. rendering FPS와 physics-calculation time을 분리하여 frame rate가 바뀌어도 엔진 rotation state가 consistency를 유지합니다.