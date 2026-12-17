# Strict V8 eval diagnostics

Generated: 2026-12-17T23:05:18.216Z
Verdict: **PASS** — weighted score 1, checks passed 71/71

Critical: 15 pass / 0 fail; Major: 42 / 0; Minor: 14 / 0

## Visual metrics vs reference video frame (central engine crop, 480x480 normalized)

| Metric | Ours | Reference | Ratio |
|---|---:|---:|---:|
| meanLum | 80.38 | 52.03 | 1.545 |
| silverFrac | 0.1683 | 0.2487 | 0.677 |
| brightFrac | 0.3166 | 0.1304 | 2.428 |
| darkFrac | 0.2161 | 0.3497 | 0.618 |
| coverage | 0.6611 | 0.528 | 1.252 |
| edgeDensity | 0.1942 | 0.1216 | 1.597 |
| saturatedFrac | 0.2129 | 0.0075 | undefined |

## Failures (what is wrong)

No failures.

## All checks

| Result | Severity | Category | Check | Detail |
|---|---|---|---|---|
| PASS | major | source | source_modules | all 14 required component modules present |
| PASS | major | source | source_kinematics_formula | slider-crank sqrt formula and 720-degree cycle evidence found |
| PASS | critical | source | source_firing_order | firing order 1-8-4-3-6-5-7-2 evidence found |
| PASS | major | source | source_cam_half_speed | cam = crank/2 evidence found |
| PASS | major | source | source_section_clipping | geometric clipping evidence found |
| PASS | minor | source | source_pbr_shadows | PBR=true, shadows/AO=true |
| PASS | minor | source | source_optional_features | audio=true, screenshot=true, recorder=true, autoRotate=true |
| PASS | minor | source | source_teaching_mode | teaching/single-cylinder mode evidence found |
| PASS | major | source | project_test_files | test files: src/core/EngineKinematics.test.ts |
| PASS | critical | functional | build_ok | build passed |
| PASS | critical | functional | typecheck_ok | typecheck passed |
| PASS | major | functional | project_tests_pass | model-authored tests passed (not independent verification) |
| PASS | critical | functional | serve_ok | served at http://127.0.0.1:4221/ |
| PASS | critical | functional | canvas_webgl | WebGL canvas present and sized |
| PASS | critical | default_behavior | default_autoplay_visible | page animates on load: engine diff 0.825 (1.9% px), crank 150->510 |
| PASS | major | hud | hud_firing_cylinder_live | firing-cylinder HUD populated in 4/4 running samples (5,5,7,7) |
| PASS | major | visual | visual_brightness_metal | meanLum 80.38 vs ref 52.03 (154%); silverFrac 0.1683 vs ref 0.2487 (68%); brightFrac 0.3166 vs ref 0.1304 (243%) |
| PASS | major | visual | visual_detail_density | edge density 0.1942 vs ref 0.1216 (160%) — model detail/edges are sparser than reference |
| PASS | major | visual | visual_engine_framing | engine coverage 66.1% of central view vs ref 52.8%; centerOffset -0.002/0 |
| PASS | major | visual | visual_engine_extent | bright engine bbox width 99.6% / height 99.4% of central crop, aspect 1.002 (ref 99.0% / 79.0%, aspect 1.253; floor-grid lines ignored via lum>50 mask) — a narrow/short tower silhouette fails the V8 framing bar |
| PASS | major | visual | visual_not_too_dark | dark pixel fraction 21.6% vs ref 35.0% — scene is darker/emptier than reference |
| PASS | major | visual | webgl_geometry_detail | ~162893 primitives/frame across ~708 draw calls (scene detail proxy; SwiftShader 2 rAF fps) |
| PASS | minor | performance | webgl_draw_call_budget | ~708 draw calls/frame (high draw-call counts hurt real-GPU FPS) |
| PASS | major | layout | ui_primary_controls_visible_720p | all primary controls visible above the fold at 1280x720 |
| PASS | major | layout | ui_panel_width_budget | side panels occupy 29.0% of width at 1280x720 (reference ~37%); free centre 174..1083px |
| PASS | major | layout | ui_no_clipped_controls_1080p | no interactive controls are clipped at 1920x1080 |
| PASS | minor | layout | ui_no_clipped_controls_720p | no interactive controls clipped at 1280x720 |
| PASS | critical | motion | controls_start_stop_found | start/stop control found (stop=정지) |
| PASS | critical | motion | stop_freezes_engine | Stop freezes motion (diff 0, 0.00% px, crank 6->6) |
| PASS | critical | motion | start_resumes_motion | Start resumes visible motion (diff 1.102, 2.1% px, crank 438->582) |
| PASS | critical | motion | control_rpm_slider_found | RPM range control found: rpm-slider / RPM 1200 RPM 1200 |
| PASS | major | motion | control_rpm_range_0_8000 | RPM slider range 0..8000 (spec requires 0..8,000) |
| PASS | major | motion | control_slowmo_found | slow-motion 0.1x selectable via select |
| PASS | major | motion | rpm_speed_scaling | RPM 500 -> 1500 raised measured crank speed 63.6 -> 183.8 deg/s (ratio 2.89x, expected ~3x) |
| PASS | major | hud | rpm_hud_reflects_slider | HUD RPM after setting 500/1500: 500/1500 |
| PASS | major | motion | slowmo_speed_ratio | 1x vs 0.1x at 100 RPM: measured 127.6 vs 12.6 deg/s (ratio 10.13x, expected ~10x) |
| PASS | major | motion | control_crank_slider_found | crank range found: crank-slider / 크랭크축 각도 (0–720°) 192° 크랭크축 각도 (0–720°) 192° |
| PASS | major | motion | control_crank_range_0_720 | crank slider range 0..720 (spec requires 0..720) |
| PASS | major | motion | manual_crank_slider_works | crank slider sets HUD 90 / 270 deg and changes engine render (diff 0.874) |
| PASS | major | motion | step_one_degree_works | 1-degree Step moved crank 270 -> 271 (delta 1) |
| PASS | critical | mechanics | hud_manual_angle_applied | crank slider applied all 8 sampled angles exactly (±2°) while stopped |
| PASS | critical | mechanics | hud_firing_order_sequence | observed sequence 1-8-4-3-6-5-7-2 (cyclic rotation of 1-8-4-3-6-5-7-2) |
| PASS | critical | mechanics | hud_cam_half_speed | cam = +crank/2 + 0.5° across 8 samples (max residual 0.00°) |
| PASS | major | hud | hud_piston_fields_live | piston position varies 63.6 over 8 crank samples; velocity present in all samples |
| PASS | major | hud | hud_cylinder_diagram_8 | 8 cylinder state tiles detected (#1 연소/동력 / #3 압축 / #5 흡기 / #7 압축 / #2 압축 / #4 흡기 / #6 압축 / #8 연소/동력) |
| PASS | major | hud | hud_diagram_updates | cylinder state text changed between crank 45° and 315° |
| PASS | major | hud | hud_stroke_states_distinct | stroke words in DOM: intake=true, compression=true, power=true, exhaust=true |
| PASS | minor | hud | hud_left_panel_updates | left panel pixel diff between crank 45° and 315°: 1.257 (2.90% px) |
| PASS | critical | mechanics | kinematics_curve_consistent | 24-angle piston curves consistent (single HUD field): 360° periodic, position/velocity derivative correlated (/r/>=0.80), plausible range |
| PASS | major | mechanics | hud_cycle_all_strokes | every cylinder visits all four strokes across 720° |
| PASS | major | visual_toggle | exploded_effect_visible | Exploded View visibly moves parts (diff 6.837, 12.5% px) |
| PASS | major | visual_toggle | exploded_restores_cleanly | Exploded View restores near original (residual diff 0 vs effect 6.837) |
| PASS | major | visual_toggle | xray_effect_visible | X-ray toggle changes render (diff 1.972, 5.6% px, restore 0) |
| PASS | major | visual_toggle | section_effect_visible | Section View changes render (diff 1.709, 4.2% px, restore 0.296) |
| PASS | minor | visual_toggle | opacity_slider_changes_visual | block opacity slider changes render (diffs 1.008/2.371) |
| PASS | major | visual_toggle | visibility_toggles_present | all 8 component visibility toggles found |
| PASS | major | visual_toggle | visibility_toggles_effect | 8/8 component toggles produce visible canvas change (with block opacity lowered) |
| PASS | major | visual | default_view_exposes_internals | default view exposes 6/6 internal component toggles |
| PASS | major | visual_toggle | cylinder_head_toggle_independent | block toggle diff 2.502, cylinder-head toggle diff 0.378 (distinct effects) |
| PASS | major | visual_toggle | cylinder_focus_works | Cylinder Focus 3 highlights/filters parts (diff 83.301) |
| PASS | major | visual_toggle | camera_presets_work | 6/6 camera presets visibly move the view |
| PASS | major | visual | camera_full_view_frames_engine | full-view preset frames engine: coverage 66.1%, bright bbox 99.6% x 99.4%, centerX -0.002 |
| PASS | minor | optional | optional_controls_present | screenshot=true, record=true, sound=true, autoRotate=true, teaching=true |
| PASS | minor | optional | optional_teaching_mode | teaching mode control found |
| PASS | minor | optional | optional_auto_rotate_changes | auto-rotate moves camera while stopped (diff 44.34) |
| PASS | minor | optional | optional_sound_responds | sound toggle responded (audio events: ctx 0->1, resume 0->0, suspend 0->0, osc 0->1; UI changed=true) |
| PASS | minor | optional | optional_recording_responds | record control click changed UI state |
| PASS | minor | optional | optional_screenshot_responds | screenshot button exported canvas (download=true, toDataURL 0->2, toBlob 0->0) |
| PASS | critical | functional | no_runtime_errors | no page or console errors |
| PASS | minor | functional | korean_ui | Korean characters in DOM: 368 |
| PASS | major | hud | hud_required_fields | all required HUD fields parsed with numeric values and 8 cylinder tiles |
