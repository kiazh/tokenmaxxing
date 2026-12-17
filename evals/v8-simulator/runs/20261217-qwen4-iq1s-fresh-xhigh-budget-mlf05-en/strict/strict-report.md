# Strict V8 eval diagnostics

Generated: 2026-12-17T10:18:30.351Z
Verdict: **FAIL (major)** — weighted score 0.867, checks passed 58/71

Critical: 15 pass / 0 fail; Major: 32 / 10; Minor: 11 / 3

## Visual metrics vs reference video frame (central engine crop, 480x480 normalized)

| Metric | Ours | Reference | Ratio |
|---|---:|---:|---:|
| meanLum | 30.73 | 52.03 | 0.591 |
| silverFrac | 0.0058 | 0.2487 | 0.023 |
| brightFrac | 0.0394 | 0.1304 | 0.302 |
| darkFrac | 0.5847 | 0.3497 | 1.672 |
| coverage | 0.3964 | 0.528 | 0.751 |
| edgeDensity | 0.0619 | 0.1216 | 0.509 |
| saturatedFrac | 0.0239 | 0.0075 | undefined |

## Failures (what is wrong)

- **[major] ui_primary_controls_visible_720p** (layout): primary controls below fold or missing at 1280x720: slowmo, exploded, xray, section [threshold: none missing]
- **[major] ui_panel_width_budget** (layout): side panels occupy 50.3% of width at 1280x720 (reference ~37%); free centre 312..948px [threshold: <=45%]
- **[major] ui_no_clipped_controls_1080p** (layout): 9 interactive controls are clipped/outside the 1920x1080 viewport (e.g. 전체, 정면, 측면, 상단) [threshold: 0 clipped]
- **[major] manual_crank_slider_works** (motion): crank slider failed: HUD 90/270 after setting 90/270, engine diff 0.271 [threshold: HUD 90±2/270±2 and diff>=0.3]
- **[major] visual_brightness_metal** (visual): meanLum 30.73 vs ref 52.03 (59%); silverFrac 0.0058 vs ref 0.2487 (2%); brightFrac 0.0394 vs ref 0.1304 (30%) [threshold: meanLum>=41.6, silverFrac>=0.149, brightFrac>=0.072]
- **[major] visual_detail_density** (visual): edge density 0.0619 vs ref 0.1216 (51%) — model detail/edges are sparser than reference [threshold: >=0.0948]
- **[major] visual_engine_framing** (visual): engine coverage 39.6% of central view vs ref 52.8%; centerOffset -0.002/0.09 [threshold: coverage>=0.45, |centerX|<=0.12, |centerY|<=0.30]
- **[major] visual_not_too_dark** (visual): dark pixel fraction 58.5% vs ref 35.0% — scene is darker/emptier than reference [threshold: <=0.470]
- **[major] camera_full_view_frames_engine** (visual): full-view preset leaves engine poorly framed: coverage 39.9% (need 42%), bright bbox 99.6% x 87.9% (need 60% x 50%), centerX -0.002 [threshold: coverage>=0.42, bright bboxW>=0.60/H>=0.50, |centerX|<=0.12]
- **[major] section_effect_visible** (visual_toggle): Section View produced little/no visible change (diff 0.02, 0.03% px) [threshold: diff>=0.4 & changedFrac>=0.008]
- **[minor] ui_no_clipped_controls_720p** (layout): 18 interactive controls are below the fold at 1280x720 (checkbox, checkbox, checkbox, checkbox, checkbox); scrollable panel may hide them [threshold: 0 clipped]
- **[minor] optional_teaching_mode** (optional): teaching mode / single-cylinder teaching control not found (spec section 12) [threshold: true]
- **[minor] source_teaching_mode** (source): teaching mode / single-cylinder mode not found [threshold: true]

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
| PASS | major | source | project_test_files | test files: tests/kinematics.test.ts |
| PASS | critical | functional | build_ok | build passed |
| PASS | critical | functional | typecheck_ok | typecheck passed |
| PASS | major | functional | project_tests_pass | model-authored tests passed (not independent verification) |
| PASS | critical | functional | serve_ok | served at http://127.0.0.1:4213/ |
| PASS | critical | functional | canvas_webgl | WebGL canvas present and sized |
| PASS | critical | default_behavior | default_autoplay_visible | page animates on load: engine diff 0.516 (1.1% px), crank 93->708 |
| PASS | major | hud | hud_firing_cylinder_live | firing-cylinder HUD populated in 4/4 running samples (1,6,1,1) |
| FAIL | major | visual | visual_brightness_metal | meanLum 30.73 vs ref 52.03 (59%); silverFrac 0.0058 vs ref 0.2487 (2%); brightFrac 0.0394 vs ref 0.1304 (30%) |
| FAIL | major | visual | visual_detail_density | edge density 0.0619 vs ref 0.1216 (51%) — model detail/edges are sparser than reference |
| FAIL | major | visual | visual_engine_framing | engine coverage 39.6% of central view vs ref 52.8%; centerOffset -0.002/0.09 |
| PASS | major | visual | visual_engine_extent | bright engine bbox width 99.6% / height 87.9% of central crop, aspect 1.133 (ref 99.0% / 79.0%, aspect 1.253; floor-grid lines ignored via lum>50 mask) — a narrow/short tower silhouette fails the V8 framing bar |
| FAIL | major | visual | visual_not_too_dark | dark pixel fraction 58.5% vs ref 35.0% — scene is darker/emptier than reference |
| PASS | major | visual | webgl_geometry_detail | ~97074 primitives/frame across ~583 draw calls (scene detail proxy; SwiftShader 4.6 rAF fps) |
| PASS | minor | performance | webgl_draw_call_budget | ~583 draw calls/frame (high draw-call counts hurt real-GPU FPS) |
| FAIL | major | layout | ui_primary_controls_visible_720p | primary controls below fold or missing at 1280x720: slowmo, exploded, xray, section |
| FAIL | major | layout | ui_panel_width_budget | side panels occupy 50.3% of width at 1280x720 (reference ~37%); free centre 312..948px |
| FAIL | major | layout | ui_no_clipped_controls_1080p | 9 interactive controls are clipped/outside the 1920x1080 viewport (e.g. 전체, 정면, 측면, 상단) |
| FAIL | minor | layout | ui_no_clipped_controls_720p | 18 interactive controls are below the fold at 1280x720 (checkbox, checkbox, checkbox, checkbox, checkbox); scrollable panel may hide them |
| PASS | critical | motion | controls_start_stop_found | start/stop control found (stop=시작 / 정지 start=시작 / 정지) |
| PASS | critical | motion | stop_freezes_engine | Stop freezes motion (diff 0.056, 0.14% px, crank 126->126) |
| PASS | critical | motion | start_resumes_motion | Start resumes visible motion (diff 2.047, 4.8% px, crank 513->590) |
| PASS | critical | motion | control_rpm_slider_found | RPM range control found: rpm-slider / RPM (0–8,000) RPM (0–8,000) 1200 RPM |
| PASS | major | motion | control_rpm_range_0_8000 | RPM slider range 0..8000 (spec requires 0..8,000) |
| PASS | major | motion | control_slowmo_found | slow-motion 0.1x selectable via button |
| PASS | major | motion | rpm_speed_scaling | RPM 500 -> 1500 raised measured crank speed 63.6 -> 222.9 deg/s (ratio 3.5x, expected ~3x) |
| PASS | major | hud | rpm_hud_reflects_slider | HUD RPM after setting 500/1500: 500/1500 |
| PASS | major | motion | slowmo_speed_ratio | 1x vs 0.1x at 100 RPM: measured 127.9 vs 12.8 deg/s (ratio 9.99x, expected ~10x) |
| PASS | major | motion | control_crank_slider_found | crank range found: angle-slider / 크랭크 각도 직접 제어 (0–720°) 크랭크 각도 직접 제어 (0–720°) 0 ° ◀ 1도 ▶ 1도 0으로 리셋 |
| PASS | major | motion | control_crank_range_0_720 | crank slider range 0..720 (spec requires 0..720) |
| FAIL | major | motion | manual_crank_slider_works | crank slider failed: HUD 90/270 after setting 90/270, engine diff 0.271 |
| PASS | major | motion | step_one_degree_works | 1-degree Step moved crank 270 -> 271 (delta 1) |
| PASS | critical | mechanics | hud_manual_angle_applied | crank slider applied all 8 sampled angles exactly (±2°) while stopped |
| PASS | critical | mechanics | hud_firing_order_sequence | observed sequence 8-4-3-6-5-7-2-1 (cyclic rotation of 1-8-4-3-6-5-7-2) |
| PASS | critical | mechanics | hud_cam_half_speed | cam = +crank/2 + 0.5° across 8 samples (max residual 0.00°) |
| PASS | major | hud | hud_piston_fields_live | piston position varies 56.6 over 8 crank samples; velocity present in all samples |
| PASS | major | hud | hud_cylinder_diagram_8 | 8 cylinder state tiles detected (1 흡입 / 2 흡입 / 3 폭발 / 4 배기 / 5 압축 / 6 폭발 / 7 압축 / 8 배기) |
| PASS | major | hud | hud_diagram_updates | cylinder state text changed between crank 45° and 315° |
| PASS | major | hud | hud_stroke_states_distinct | stroke words in DOM: intake=true, compression=true, power=true, exhaust=true |
| PASS | minor | hud | hud_left_panel_updates | left panel pixel diff between crank 45° and 315°: 5.023 (15.65% px) |
| PASS | critical | mechanics | kinematics_curve_consistent | 24-angle piston curves consistent for all 8 cylinders: 360° periodic, position/velocity derivative correlated (/r/>=0.80), plausible range |
| PASS | major | mechanics | hud_cycle_all_strokes | every cylinder visits all four strokes across 720° (8/8) |
| PASS | major | visual_toggle | exploded_effect_visible | Exploded View visibly moves parts (diff 23.737, 48.9% px) |
| PASS | major | visual_toggle | exploded_restores_cleanly | Exploded View restores near original (residual diff 0.07 vs effect 23.737) |
| PASS | major | visual_toggle | xray_effect_visible | X-ray toggle changes render (diff 17.234, 54.0% px, restore 0.061) |
| FAIL | major | visual_toggle | section_effect_visible | Section View produced little/no visible change (diff 0.02, 0.03% px) |
| PASS | minor | visual_toggle | opacity_slider_changes_visual | block opacity slider changes render (diffs 17.781/16.108) |
| PASS | major | visual_toggle | visibility_toggles_present | all 8 component visibility toggles found |
| PASS | major | visual_toggle | visibility_toggles_effect | 8/8 component toggles produce visible canvas change (with block opacity lowered) |
| PASS | major | visual | default_view_exposes_internals | default view exposes 6/6 internal component toggles |
| PASS | major | visual_toggle | cylinder_head_toggle_independent | block toggle diff 4.608, cylinder-head toggle diff 2.317 (distinct effects) |
| PASS | major | visual_toggle | cylinder_focus_works | Cylinder Focus 3 highlights/filters parts (diff 30.026) |
| PASS | major | visual_toggle | camera_presets_work | 5/5 camera presets visibly move the view |
| FAIL | major | visual | camera_full_view_frames_engine | full-view preset leaves engine poorly framed: coverage 39.9% (need 42%), bright bbox 99.6% x 87.9% (need 60% x 50%), centerX -0.002 |
| PASS | minor | optional | optional_controls_present | screenshot=true, record=true, sound=true, autoRotate=true, teaching=false |
| FAIL | minor | optional | optional_teaching_mode | teaching mode / single-cylinder teaching control not found (spec section 12) |
| PASS | minor | optional | optional_auto_rotate_changes | auto-rotate moves camera while stopped (diff 0.797) |
| PASS | minor | optional | optional_sound_responds | sound toggle responded (audio events: ctx 0->1, resume 0->0, suspend 0->0, osc 0->1; UI changed=true) |
| PASS | minor | optional | optional_recording_responds | record control click changed UI state |
| PASS | minor | optional | optional_screenshot_responds | screenshot button exported canvas (download=true, toDataURL 0->1, toBlob 0->0) |
| PASS | critical | functional | no_runtime_errors | no page or console errors |
| PASS | minor | functional | korean_ui | Korean characters in DOM: 223 |
| PASS | major | hud | hud_required_fields | all required HUD fields parsed with numeric values and 8 cylinder tiles |
