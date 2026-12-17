# Strict V8 eval diagnostics

Generated: 2026-12-17T01:59:03.258Z
Verdict: **FAIL (major)** — weighted score 0.89, checks passed 51/61

Critical: 13 pass / 0 fail; Major: 27 / 6; Minor: 11 / 4

## Visual metrics vs reference video frame (central engine crop, 480x480 normalized)

| Metric | Ours | Reference | Ratio |
|---|---:|---:|---:|
| meanLum | 35.24 | 52.03 | 0.677 |
| silverFrac | 0.1018 | 0.2487 | 0.409 |
| brightFrac | 0.0739 | 0.1304 | 0.567 |
| darkFrac | 0.6274 | 0.3497 | 1.794 |
| coverage | 0.3332 | 0.528 | 0.631 |
| edgeDensity | 0.0827 | 0.1216 | 0.68 |
| saturatedFrac | 0.0122 | 0.0075 | undefined |

## Failures (what is wrong)

- **[major] hud_piston_fields_live** (hud): piston position/velocity missing or static across crank samples (pos values: 175.6,175.6,175.6,175.6,175.6,175.6,175.6,175.6; vel values: 4.2,4.2,4.2,4.2,4.2,4.2,4.2,4.2) [threshold: pos varies >5 & 8 numeric velocity samples]
- **[major] ui_primary_controls_visible_720p** (layout): primary controls below fold or missing at 1280x720: exploded, xray, section [threshold: none missing]
- **[major] ui_panel_width_budget** (layout): side panels occupy 52.5% of width at 1280x720 (reference ~37%); free centre 336..944px [threshold: <=45%]
- **[major] visual_brightness_metal** (visual): meanLum 35.24 vs ref 52.03 (68%); silverFrac 0.1018 vs ref 0.2487 (41%) [threshold: meanLum>=40.6, silverFrac>=0.154]
- **[major] visual_detail_density** (visual): edge density 0.0827 vs ref 0.1216 (68%) — model detail/edges are sparser than reference [threshold: >=0.0876]
- **[major] visual_engine_framing** (visual): engine coverage 33.3% of central view vs ref 52.8%; centerOffsetX -0.056 [threshold: coverage>=0.42 & |centerOffsetX|<=0.16]
- **[minor] ui_no_clipped_controls_720p** (layout): 14 interactive controls are below the fold at 1280x720 (Exploded View, X-ray Mode, Section View, 없음 실린더 1 실린더 2 실린더 3 실린더 4 실린더 5 실린더 6 실린더 7 실린더 8, 엔진 전체); scrollable panel may hide them [threshold: 0 clipped]
- **[minor] optional_teaching_mode** (optional): teaching mode / single-cylinder teaching control not found (spec section 12) [threshold: true]
- **[minor] source_teaching_mode** (source): teaching mode / single-cylinder mode not found [threshold: true]
- **[minor] visual_not_too_dark** (visual): dark pixel fraction 62.7% vs ref 35.0% — scene is darker/emptier than reference [threshold: <=0.530]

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
| FAIL | minor | source | source_teaching_mode | teaching mode / single-cylinder mode not found |
| PASS | major | source | project_test_files | test files: src/core/EngineKinematics.test.ts |
| PASS | critical | functional | typecheck_ok | typecheck passed |
| PASS | major | functional | project_tests_pass | model-authored tests passed (not independent verification) |
| PASS | critical | functional | serve_ok | served at http://127.0.0.1:8151/ |
| PASS | critical | functional | canvas_webgl | WebGL canvas present and sized |
| PASS | critical | default_behavior | default_autoplay_visible | page animates on load: engine diff 3.941 (10.1% px), crank 660->672 |
| FAIL | major | visual | visual_brightness_metal | meanLum 35.24 vs ref 52.03 (68%); silverFrac 0.1018 vs ref 0.2487 (41%) |
| FAIL | major | visual | visual_detail_density | edge density 0.0827 vs ref 0.1216 (68%) — model detail/edges are sparser than reference |
| FAIL | major | visual | visual_engine_framing | engine coverage 33.3% of central view vs ref 52.8%; centerOffsetX -0.056 |
| FAIL | minor | visual | visual_not_too_dark | dark pixel fraction 62.7% vs ref 35.0% — scene is darker/emptier than reference |
| PASS | major | visual | webgl_geometry_detail | ~100200 primitives/frame across ~607 draw calls (scene detail proxy; SwiftShader 4 rAF fps) |
| PASS | minor | performance | webgl_draw_call_budget | ~607 draw calls/frame (high draw-call counts hurt real-GPU FPS) |
| FAIL | major | layout | ui_primary_controls_visible_720p | primary controls below fold or missing at 1280x720: exploded, xray, section |
| FAIL | major | layout | ui_panel_width_budget | side panels occupy 52.5% of width at 1280x720 (reference ~37%); free centre 336..944px |
| PASS | major | layout | ui_no_clipped_controls_1080p | no interactive controls are clipped at 1920x1080 |
| FAIL | minor | layout | ui_no_clipped_controls_720p | 14 interactive controls are below the fold at 1280x720 (Exploded View, X-ray Mode, Section View, 없음 실린더 1 실린더 2 실린더 3 실린더 4 실린더 5 실린더 6 실린더 7 실린더 8, 엔진 전체); scrollable panel may hide them |
| PASS | critical | motion | controls_start_stop_found | start and stop controls found |
| PASS | critical | motion | stop_freezes_engine | Stop freezes motion (diff 0, 0.00% px, crank 144->144) |
| PASS | critical | motion | start_resumes_motion | Start resumes visible motion (diff 5.124, 12.3% px, crank 516->240) |
| PASS | critical | motion | control_rpm_slider_found | RPM range control found: rpm-slider / RPM 1200 RPM 1200 |
| PASS | major | motion | control_slowmo_found | slow-motion 0.1x selectable via select |
| PASS | major | motion | rpm_speed_scaling | RPM 500 -> 1500 raised measured crank speed 105.2 -> 314.7 deg/s (ratio 2.99x, expected ~3x) |
| PASS | major | hud | rpm_hud_reflects_slider | HUD RPM after setting 500/1500: 500/1500 |
| PASS | major | motion | slowmo_speed_ratio | 1x vs 0.1x at 100 RPM: measured 213.4 vs 25.4 deg/s (ratio 8.4x, expected ~10x) |
| PASS | major | motion | control_crank_slider_found | crank range found: crank-slider / 크랭크 각도 138° 크랭크 각도 138° |
| PASS | major | motion | manual_crank_slider_works | crank slider sets HUD 90 / 450 deg and changes engine render (diff 0.466) |
| PASS | major | motion | step_one_degree_works | 1-degree Step moved crank 450 -> 451 (delta 1) |
| PASS | critical | mechanics | hud_manual_angle_applied | crank slider applied all 8 sampled angles exactly (±2°) while stopped |
| PASS | critical | mechanics | hud_firing_order_sequence | observed sequence 1-8-4-3-6-5-7-2 (cyclic rotation of 1-8-4-3-6-5-7-2) |
| PASS | critical | mechanics | hud_cam_half_speed | cam = +crank/2 + 359.5° across 8 samples (max residual 0.00°) |
| FAIL | major | hud | hud_piston_fields_live | piston position/velocity missing or static across crank samples (pos values: 175.6,175.6,175.6,175.6,175.6,175.6,175.6,175.6; vel values: 4.2,4.2,4.2,4.2,4.2,4.2,4.2,4.2) |
| PASS | major | hud | hud_cylinder_diagram_8 | 8 cylinder state tiles detected (1 폭발(동력) / 2 폭발(동력) / 3 흡기 / 4 압축 / 5 배기 / 6 흡기 / 7 배기 / 8 압축) |
| PASS | major | hud | hud_diagram_updates | cylinder state text changed between crank 45° and 315° |
| PASS | major | hud | hud_stroke_states_distinct | stroke words in DOM: intake=true, compression=true, power=true, exhaust=true |
| PASS | minor | hud | hud_left_panel_updates | left panel pixel diff between crank 45° and 315°: 7.945 (10.38% px) |
| PASS | major | visual_toggle | exploded_effect_visible | Exploded View visibly moves parts (diff 16.837, 36.2% px) |
| PASS | major | visual_toggle | exploded_restores_cleanly | Exploded View restores near original (residual diff 0.438 vs effect 16.837) |
| PASS | major | visual_toggle | xray_effect_visible | X-ray toggle changes render (diff 9.418, 21.7% px, restore 0.216) |
| PASS | major | visual_toggle | section_effect_visible | Section View changes render (diff 3.757, 13.9% px, restore 0) |
| PASS | minor | visual_toggle | opacity_slider_changes_visual | block opacity slider changes render (diffs 2.243/7.719) |
| PASS | major | visual_toggle | visibility_toggles_present | all 8 component visibility toggles found |
| PASS | major | visual_toggle | visibility_toggles_effect | 7/8 component toggles produce visible canvas change |
| PASS | major | visual_toggle | cylinder_focus_works | Cylinder Focus 3 highlights/filters parts (diff 7.637) |
| PASS | major | visual_toggle | camera_presets_work | 6/6 camera presets visibly move the view |
| PASS | minor | optional | optional_controls_present | screenshot=true, record=true, sound=true, autoRotate=true, teaching=false |
| FAIL | minor | optional | optional_teaching_mode | teaching mode / single-cylinder teaching control not found (spec section 12) |
| PASS | minor | optional | optional_auto_rotate_changes | auto-rotate moves camera while stopped (diff 31.64) |
| PASS | minor | optional | optional_sound_responds | sound toggle responded (audio events: ctx 0->1, resume 0->0, suspend 0->0, osc 0->2; UI changed=true) |
| PASS | minor | optional | optional_recording_responds | record control click changed UI state |
| PASS | minor | optional | optional_screenshot_responds | screenshot button exported canvas (download=true, toDataURL 0->1, toBlob 0->0) |
| PASS | critical | functional | no_runtime_errors | no page or console errors |
| PASS | minor | functional | korean_ui | Korean characters in DOM: 338 |
| PASS | major | hud | hud_required_fields | all required HUD fields parsed with numeric values and 8 cylinder tiles |
