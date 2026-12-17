# Strict V8 eval diagnostics

Generated: 2026-12-17T02:20:16.853Z
Verdict: **FAIL (critical)** — weighted score 0.491, checks passed 19/43

Critical: 6 pass / 4 fail; Major: 9 / 14; Minor: 4 / 6

## Visual metrics vs reference video frame (central engine crop, 480x480 normalized)

| Metric | Ours | Reference | Ratio |
|---|---:|---:|---:|
| meanLum | 22.84 | 52.03 | 0.439 |
| silverFrac | 0.0369 | 0.2487 | 0.148 |
| brightFrac | 0.0392 | 0.1304 | 0.301 |
| darkFrac | 0.8221 | 0.3497 | 2.351 |
| coverage | 0.1543 | 0.528 | 0.292 |
| edgeDensity | 0.0888 | 0.1216 | 0.73 |
| saturatedFrac | 0.0496 | 0.0075 | undefined |

## Failures (what is wrong)

- **[critical] default_autoplay_visible** (default_behavior): page does not visibly animate on load: engine diff 0 (0.0%), crank 0->0, RPM 0 [threshold: meanAbs>=0.3 & changedFrac>=0.008 & crank changes]
- **[critical] hud_sampling** (mechanics): no crank slider available for sampling
- **[critical] controls_start_stop_found** (motion): missing: start=false, stop=false [threshold: both found]
- **[critical] control_rpm_slider_found** (motion): RPM slider not found [threshold: range with RPM label]
- **[major] hud_required_fields** (hud): missing/malformed HUD fields: cam, firingCyl, pistonPos, pistonVel, tiles8, allStrokes [threshold: all true]
- **[major] ui_primary_controls_visible_720p** (layout): primary controls below fold or missing at 1280x720: start, stop, rpm, slowmo, crank, exploded, xray, section [threshold: none missing]
- **[major] ui_panel_width_budget** (layout): side panels occupy 49.4% of width at 1280x720 (reference ~37%); free centre 316..964px [threshold: <=45%]
- **[major] control_slowmo_found** (motion): no slow-motion control for 0.1x found [threshold: 0.1x and 1x selectable]
- **[major] control_crank_slider_found** (motion): crank angle slider not found [threshold: range 0..720]
- **[major] visual_brightness_metal** (visual): meanLum 22.84 vs ref 52.03 (44%); silverFrac 0.0369 vs ref 0.2487 (15%) [threshold: meanLum>=40.6, silverFrac>=0.154]
- **[major] visual_engine_framing** (visual): engine coverage 15.4% of central view vs ref 52.8%; centerOffsetX 0.081 [threshold: coverage>=0.42 & |centerOffsetX|<=0.16]
- **[major] exploded_effect_visible** (visual_toggle): Exploded View control not found [threshold: true]
- **[major] xray_effect_visible** (visual_toggle): X-ray toggle not found [threshold: true]
- **[major] section_effect_visible** (visual_toggle): Section View control not found [threshold: true]
- **[major] visibility_toggles_present** (visual_toggle): missing visibility toggles: block, head, pistons, rods, crankshaft, camshaft, valves, combustion (found 0/8) [threshold: 8/8 found]
- **[major] visibility_toggles_effect** (visual_toggle): 0/8 component toggles visibly change the engine; weak/no effect: none [threshold: >=7/8 with visible change]
- **[major] cylinder_focus_works** (visual_toggle): Cylinder Focus control with cylinder numbers 1-8 not found [threshold: diff>=0.25]
- **[major] camera_presets_work** (visual_toggle): only 0/0 camera presets visibly changed the view (found: ) [threshold: >=3 presets with diff>=0.15]
- **[minor] optional_controls_present** (optional): screenshot=false, record=false, sound=false, autoRotate=false, teaching=false [threshold: screenshot/record/sound/autoRotate all present]
- **[minor] optional_teaching_mode** (optional): teaching mode / single-cylinder teaching control not found (spec section 12) [threshold: true]
- **[minor] source_optional_features** (source): audio=false, screenshot=true, recorder=false, autoRotate=true [threshold: all true]
- **[minor] source_teaching_mode** (source): teaching mode / single-cylinder mode not found [threshold: true]
- **[minor] visual_not_too_dark** (visual): dark pixel fraction 82.2% vs ref 35.0% — scene is darker/emptier than reference [threshold: <=0.530]
- **[minor] opacity_slider_changes_visual** (visual_toggle): opacity slider not found [threshold: true]

## All checks

| Result | Severity | Category | Check | Detail |
|---|---|---|---|---|
| PASS | major | source | source_modules | all 14 required component modules present |
| PASS | major | source | source_kinematics_formula | slider-crank sqrt formula and 720-degree cycle evidence found |
| PASS | critical | source | source_firing_order | firing order 1-8-4-3-6-5-7-2 evidence found |
| PASS | major | source | source_cam_half_speed | cam = crank/2 evidence found |
| PASS | major | source | source_section_clipping | geometric clipping evidence found |
| PASS | minor | source | source_pbr_shadows | PBR=true, shadows/AO=true |
| FAIL | minor | source | source_optional_features | audio=false, screenshot=true, recorder=false, autoRotate=true |
| FAIL | minor | source | source_teaching_mode | teaching mode / single-cylinder mode not found |
| PASS | major | source | project_test_files | test files: tests/EngineKinematics.test.ts |
| PASS | critical | functional | build_ok | build passed |
| PASS | critical | functional | typecheck_ok | typecheck passed |
| PASS | major | functional | project_tests_pass | model-authored tests passed (not independent verification) |
| PASS | critical | functional | serve_ok | served at http://127.0.0.1:4182/ |
| PASS | critical | functional | canvas_webgl | WebGL canvas present and sized |
| FAIL | critical | default_behavior | default_autoplay_visible | page does not visibly animate on load: engine diff 0 (0.0%), crank 0->0, RPM 0 |
| FAIL | major | visual | visual_brightness_metal | meanLum 22.84 vs ref 52.03 (44%); silverFrac 0.0369 vs ref 0.2487 (15%) |
| PASS | major | visual | visual_detail_density | edge density 0.0888 vs ref 0.1216 (73%) — model detail/edges are sparser than reference |
| FAIL | major | visual | visual_engine_framing | engine coverage 15.4% of central view vs ref 52.8%; centerOffsetX 0.081 |
| FAIL | minor | visual | visual_not_too_dark | dark pixel fraction 82.2% vs ref 35.0% — scene is darker/emptier than reference |
| PASS | major | visual | webgl_geometry_detail | ~57932 primitives/frame across ~243 draw calls (scene detail proxy; SwiftShader 13.3 rAF fps) |
| PASS | minor | performance | webgl_draw_call_budget | ~243 draw calls/frame (high draw-call counts hurt real-GPU FPS) |
| FAIL | major | layout | ui_primary_controls_visible_720p | primary controls below fold or missing at 1280x720: start, stop, rpm, slowmo, crank, exploded, xray, section |
| FAIL | major | layout | ui_panel_width_budget | side panels occupy 49.4% of width at 1280x720 (reference ~37%); free centre 316..964px |
| PASS | major | layout | ui_no_clipped_controls_1080p | no interactive controls are clipped at 1920x1080 |
| PASS | minor | layout | ui_no_clipped_controls_720p | no interactive controls clipped at 1280x720 |
| FAIL | critical | motion | controls_start_stop_found | missing: start=false, stop=false |
| FAIL | critical | motion | control_rpm_slider_found | RPM slider not found |
| FAIL | major | motion | control_slowmo_found | no slow-motion control for 0.1x found |
| FAIL | major | motion | control_crank_slider_found | crank angle slider not found |
| FAIL | critical | mechanics | hud_sampling | no crank slider available for sampling |
| FAIL | major | visual_toggle | exploded_effect_visible | Exploded View control not found |
| FAIL | major | visual_toggle | xray_effect_visible | X-ray toggle not found |
| FAIL | major | visual_toggle | section_effect_visible | Section View control not found |
| FAIL | minor | visual_toggle | opacity_slider_changes_visual | opacity slider not found |
| FAIL | major | visual_toggle | visibility_toggles_present | missing visibility toggles: block, head, pistons, rods, crankshaft, camshaft, valves, combustion (found 0/8) |
| FAIL | major | visual_toggle | visibility_toggles_effect | 0/8 component toggles visibly change the engine; weak/no effect: none |
| FAIL | major | visual_toggle | cylinder_focus_works | Cylinder Focus control with cylinder numbers 1-8 not found |
| FAIL | major | visual_toggle | camera_presets_work | only 0/0 camera presets visibly changed the view (found: ) |
| FAIL | minor | optional | optional_controls_present | screenshot=false, record=false, sound=false, autoRotate=false, teaching=false |
| FAIL | minor | optional | optional_teaching_mode | teaching mode / single-cylinder teaching control not found (spec section 12) |
| PASS | critical | functional | no_runtime_errors | no page or console errors |
| PASS | minor | functional | korean_ui | Korean characters in DOM: 49 |
| FAIL | major | hud | hud_required_fields | missing/malformed HUD fields: cam, firingCyl, pistonPos, pistonVel, tiles8, allStrokes |
