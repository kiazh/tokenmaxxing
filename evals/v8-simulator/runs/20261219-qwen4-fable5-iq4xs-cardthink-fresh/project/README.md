# Three.js V8 Engine Interactive 3D Simulator

This project implements a high-quality real-time 3D simulator that visualizes
the internal structure and operating principles of a real automotive
**90° V8 four-stroke gasoline engine**.

- **Stack**: Vite + TypeScript + Three.js (`three@0.182.0`)
- **Renderer**: WebGL with GPU acceleration, PCF soft shadows, ACES tone mapping
- **Camera**: OrbitControls (mouse drag rotation, wheel zoom, right-drag pan) plus
  smooth transitions for full, front, side, top, crank-closeup and cylinder-focus views

## Basic engine specifications

- 90° V8, four-stroke gasoline engine, 8 cylinders, 4 per bank
- Crankshaft: cross-plane, 4 crank pins at 90° phases
- Camshafts: 1 per bank, 2 total, rotating at exactly 1/2 the crank speed
- Valves: 1 intake and 1 exhaust per cylinder, 16 total
- Firing interval: 90° of crank rotation; full operating cycle: 720°
- Firing order: **1 → 8 → 4 → 3 → 6 → 5 → 7 → 2**

## Running the project

```bash
npm install
npm run dev        # development server
npm run build      # TypeScript build + Vite production build
npm test           # vitest kinematics verification
npm run preview    # production preview
```

## Code structure

```
src/
  main.ts
  core/      EngineSimulation, EngineKinematics, FourStrokeCycle, vector-types
  components/EngineBlock, Piston, ConnectingRod, Crankshaft, Camshaft, ValveAssembly
  effects/   CombustionEffect (four-stroke particle visualization)
  controls/  EngineControls (RPM slider 0-8000, slow motion, 0-720° direct input)
  ui/        EngineHUD (RPM, crank/cam angle, firing cylinder, order, strokes, FPS)
  scene/     SceneManager, CameraController
tests/       kinematics.test.ts (spec verification conditions 1-6)
```

The crank rotation angle is the single source of truth: every part position is
computed by kinematics, not interpolated per frame, and the animation loop
separates physics time from rendering FPS.

## Verification tests

`npm test` runs the six spec verification conditions: piston axis alignment,
rod endpoints matching pin centers, constant center-to-center rod length,
cross-plane phase structure, one power stroke per 720°, and 90° firing
intervals at the mechanism TDC.
