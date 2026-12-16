# V8 simulator eval rubric

Source spec: `SPEC.md` (Korean, reproduced verbatim from the LocalLLM prompt).
The grader (`grade.mjs`) emits `grade.json` with raw measurements; this rubric maps the spec's completion conditions to evidence and pass/partial/fail criteria.

## Hard gate

A run fails the hard gate if any of these are false:

- `build_ok`: `npm run build` (Vite + TypeScript) exits 0.
- `typecheck_ok`: `npx tsc --noEmit` exits 0.
- `serve_ok`: the built app serves and loads.
- `no_runtime_errors`: no `pageerror` and no console errors in headless Chrome.
- `canvas_present`, `canvas_webgl`, `canvas_nonblank`: a WebGL canvas renders non-trivial pixels.
- `screenshots_valid`: initial and interaction screenshots are valid PNGs at 1920×1080.

The model's own `npm test` (`project_tests_pass`) is recorded separately. A failed model-authored test does not by itself fail the app hard gate, but it is strong evidence for the kinematics criterion.

## Spec completion conditions

| # | Spec criterion | Automated / visual evidence | Pass rule |
|---|---|---|---|
| 1 | 8 cylinders maintain the exact 90° V layout | `source_kinematics`, `source_kinematics_variables`, visual geometry inspection, cylinder positions in source | Banks are ±45°, 8 bores/pistons on cylinder axes, axes perpendicular to crank axis |
| 2 | 8 pistons reciprocate with correct phase when crank rotates | `interactions.animation`, `interactions.rpm`, `interactions.crankAngle`, HUD piston position/velocity, project tests | Crank-driven motion updates and phase follows firing order; slider to 8000 RPM and pause/manual angle behave |
| 3 | Connecting rods connect exactly and move with true slider-crank kinematics | `source_kinematics`, `project_tests_pass`, visual inspection, rod length invariant | Rod endpoints coincide with crank pin and piston pin over 0–720°; `s = q·u + sqrt(L² - (q·v)²)` uses consistent geometry; own tests pass |
| 4 | Intake/compression/power/exhaust strokes are distinct | `hud_stroke_states`, `cylinder_diagram_8`, `hud_live_update`, visual HUD | 8-cylinder diagram shows four distinguishable stroke states and updates with crank |
| 5 | Camshaft rotates at exactly half crank speed | `hud_camshaft_angle`, `source_cam_half_speed`, visual angle check | HUD cam angle = crank/2 modulo 360; 2 camshafts, 16 valves |
| 6 | Firing order is 1-8-4-3-6-5-7-2 at 90° intervals | `hud_firing_order`, `firing_order_cylinder`, `firing_order_evidence`, visual | Order displayed and current cylinder advances in that order |
| 7 | User can freely inspect internals and adjust RPM | camera presets, OrbitControls, RPM/start/stop/crank controls, visual interactions | Camera presets work; drag/zoom via OrbitControls configured; RPM 0–8000, slow motion, 0–720° manual crank, steps |
| 8 | Exploded view and transparency modes work | `exploded_control`, `exploded_changes`, `xray_control`, `xray_changes`, `section_control`, `section_changes`, `visibility_toggle_changes`, screenshots | Buttons/toggles exist and produce visible changes; exploded returns cleanly; X-ray/section semantically correct |
| 9 | No TypeScript build errors or browser runtime errors | `build_ok`, `typecheck_ok`, `no_runtime_errors` | All true |
| A | Component modeling (block, heads, crankcase, oil pan, covers, manifolds; piston parts; rod parts; cross-plane crank; cams/valves) | source + visual inspection | Parts exist as independent Object3D groups and are added to the scene; major parts visible |
| B | Korean UI + HUD (RPM, crank, cam, firing cylinder/order, strokes, piston pos/velocity, FPS, 8-cylinder diagram) | `korean_ui`, `hud_*`, DOM text/inventory, screenshots | All HUD fields present and live-updating; Korean labels readable |
| C | Four-stroke visualization (blue intake, compression effect, red/orange combustion, gray/orange exhaust; TDC ignition) | source + visual screenshots | Effects exist per cylinder, do not obscure view, and transparency option exposes interior |
| D | Performance/delivery (1920×1080, rAF, ResizeObserver, shared geometry/material, particles/draw-call optimization, 60 FPS target on RTX 5090) | source evidence + visual | Architecture satisfies requested patterns; headless SwiftShader FPS is not comparable to RTX 5090 and is reported only as a runtime observation |
| E | Optional extensions (synchronized sound, firing animation, single-cylinder teaching mode, staged assembly, recording, PNG screenshot, 360° auto-rotate) | `optional_*`, source optional evidence | Controls exist and are functional (not just inert toggles) |
| F | Final Korean report: run instructions, implemented features, verification results, remaining limitations | model transcript | Present after completion |

## Scoring

- **Hard gate:** all hard-gate checks true.
- **Spec completion:** count of pass criteria in the table, with partial evidence noted explicitly.
- **Report-only gaps** (e.g. optional audio, section geometry quality) are called out separately and do not get silently promoted to pass.
- Headless Chrome runs with SwiftShader in the grader (no RTX 5090); any FPS reading is software-renderer evidence, not the spec's RTX 5090 performance target.
