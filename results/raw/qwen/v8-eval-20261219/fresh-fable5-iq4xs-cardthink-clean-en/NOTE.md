# Fresh run 10 (Fable IQ4_XS, Frugal cache2048 d3, DRY off, model-card thinking sampler temp1.0/top_k20, clean profile, edit forbidden) - first complete fresh build (killed at final test/build re-repeat)

Ran 1,603.3 s (26.7 min), 61 steps / 76 tool calls; killed by watchdog after 10 identical `npm test; npm run build`
calls at steps 52-60. Workspace had a complete buildable project: package/tsconfig/vite config, index.html,
src/main.ts, styles.css, tests/kinematics.test.ts, README.md, REPORT.md, dist/ built by Vite, 12 src TS
modules (EngineBlock, EngineControls, EngineKinematics, EngineSimulation, FourStrokeCycle, vector-types,
CombustionEffect, CameraController, SceneManager, EngineHUD, main, styles). Build and tsc --noEmit passed;
3/8 own kinematics tests remained failing (piston axis 1.99746 vs 1.99810, firing/TDC stroke, crank integration);
the model kept rerunning the same test/build command without fixing them and was killed.

Grades (frozen/spec and strict v2/v3.1, external preview on 8151):
- frozen grade.mjs: **37/56** (fails project_tests_pass, slow motion, cylinder focus, camera presets, HUD fields,
  stroke diagram, optional controls, source clipping/variables/optional features)
- strict v2 strict-grade.mjs: **16/51, weighted 0.373, FAIL (critical)**
- strict v3.1 strict-grade-v3.mjs: **7/48, weighted 0.266, FAIL (critical)** (very thin 3D scene, 1 draw call /
  ~2 primitives, dark viewport, no analog gauge/plots/callouts/checklist >=12, missing component modules)
- Workspace runtime had no console errors/page errors. Chinese/Korean REPORT text rendered as '????' in
  places (model wrote '?' replacements/README wasn't Korean-bound).
Compared to earlier Fable runs: this is the first one to reach a complete buildable app + report and pass
frozen build/typecheck; quality still far below stock fresh Run 8 (52/55 frozen, 58/71 0.867 strict v2) because
the app is minimal and tests fail. Loop fixes (DRY off + edit forbidden + clean profile + model-card thinking
sampler) did stop the previous catastrophic loops, though final test-loop still killed it.
