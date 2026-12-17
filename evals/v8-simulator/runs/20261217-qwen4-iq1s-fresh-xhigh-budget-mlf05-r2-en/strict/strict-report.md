# Strict V8 eval diagnostics

Generated: 2026-12-17T10:21:01.028Z
Verdict: **FAIL (critical)** — weighted score 0.791, checks passed 53/70

Critical: 13 pass / 2 fail; Major: 31 / 11; Minor: 9 / 4

## Visual metrics vs reference video frame (central engine crop, 480x480 normalized)

| Metric | Ours | Reference | Ratio |
|---|---:|---:|---:|
| meanLum | 43.3 | 52.03 | 0.832 |
| silverFrac | 0.0194 | 0.2487 | 0.078 |
| brightFrac | 0.0579 | 0.1304 | 0.444 |
| darkFrac | 0.2582 | 0.3497 | 0.738 |
| coverage | 0.5441 | 0.528 | 1.03 |
| edgeDensity | 0.0656 | 0.1216 | 0.539 |
| saturatedFrac | 0.0342 | 0.0075 | undefined |

## Failures (what is wrong)

- **[critical] hud_firing_order_sequence** (mechanics): observed firing sequence incomplete/duplicated: ?-?-?-?-?-?-?-? — current firing cylinder indicator does not follow the V8 firing order [threshold: cyclic rotation of 1-8-4-3-6-5-7-2]
- **[critical] kinematics_curve_consistent** (mechanics): piston curve inconsistency: single position-vs-velocity corr 0.00 [threshold: range 10-200mm, 360° repeat error <=12%, |corr(ds, velocity)|>=0.80]
- **[major] hud_firing_cylinder_live** (hud): firing-cylinder HUD is empty ('-') in 4/4 running samples (-,-,-,-) — indicator only lights inside a narrow window or is broken [threshold: >=3/4 numeric samples while running]
- **[major] hud_required_fields** (hud): missing/malformed HUD fields: firingCyl [threshold: all true]
- **[major] ui_primary_controls_visible_720p** (layout): primary controls below fold or missing at 1280x720: xray, section [threshold: none missing]
- **[major] ui_panel_width_budget** (layout): side panels occupy 47.8% of width at 1280x720 (reference ~37%); free centre 296..964px [threshold: <=45%]
- **[major] ui_no_clipped_controls_1080p** (layout): 5 interactive controls are clipped/outside the 1920x1080 viewport (e.g. 전체, 전면, 측면, 상단) [threshold: 0 clipped]
- **[major] visual_brightness_metal** (visual): meanLum 43.3 vs ref 52.03 (83%); silverFrac 0.0194 vs ref 0.2487 (8%); brightFrac 0.0579 vs ref 0.1304 (44%) [threshold: meanLum>=41.6, silverFrac>=0.149, brightFrac>=0.072]
- **[major] visual_detail_density** (visual): edge density 0.0656 vs ref 0.1216 (54%) — model detail/edges are sparser than reference [threshold: >=0.0948]
- **[major] webgl_geometry_detail** (visual): ~47898 primitives/frame across ~267 draw calls (scene detail proxy; SwiftShader 7.3 rAF fps) [threshold: primitives/frame >= 50000]
- **[major] exploded_effect_visible** (visual_toggle): Exploded View produced little/no visible change (diff 0.047, 0.12% px) [threshold: diff>=0.8 & changedFrac>=0.015]
- **[major] section_effect_visible** (visual_toggle): Section View produced little/no visible change (diff 0.029, 0.05% px) [threshold: diff>=0.4 & changedFrac>=0.008]
- **[major] cylinder_focus_works** (visual_toggle): Cylinder Focus 3 produced little/no visible change (diff 0.02) [threshold: diff>=0.25]
- **[minor] ui_no_clipped_controls_720p** (layout): 17 interactive controls are below the fold at 1280x720 (range, 분해 (Exploded View), 1, 2, 3); scrollable panel may hide them [threshold: 0 clipped]
- **[minor] optional_controls_present** (optional): screenshot=true, record=false, sound=true, autoRotate=true, teaching=false [threshold: screenshot/record/sound/autoRotate all present]
- **[minor] optional_teaching_mode** (optional): teaching mode / single-cylinder teaching control not found (spec section 12) [threshold: true]
- **[minor] opacity_slider_changes_visual** (visual_toggle): opacity slider had little visual effect (diffs 0/0; X-ray may be off/ignored) [threshold: diff>=0.15]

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
| PASS | major | source | project_test_files | test files: tests/kinematics.test.ts |
| PASS | critical | functional | build_ok | build passed |
| PASS | critical | functional | typecheck_ok | typecheck passed |
| PASS | major | functional | project_tests_pass | model-authored tests passed (not independent verification) |
| PASS | critical | functional | serve_ok | served at http://127.0.0.1:4214/ |
| PASS | critical | functional | canvas_webgl | WebGL canvas present and sized |
| PASS | critical | default_behavior | default_autoplay_visible | page animates on load: engine diff 1.175 (2.2% px), crank 687->527 |
| FAIL | major | hud | hud_firing_cylinder_live | firing-cylinder HUD is empty ('-') in 4/4 running samples (-,-,-,-) — indicator only lights inside a narrow window or is broken |
| FAIL | major | visual | visual_brightness_metal | meanLum 43.3 vs ref 52.03 (83%); silverFrac 0.0194 vs ref 0.2487 (8%); brightFrac 0.0579 vs ref 0.1304 (44%) |
| FAIL | major | visual | visual_detail_density | edge density 0.0656 vs ref 0.1216 (54%) — model detail/edges are sparser than reference |
| PASS | major | visual | visual_engine_framing | engine coverage 54.4% of central view vs ref 52.8%; centerOffset -0.002/-0.021 |
| PASS | major | visual | visual_engine_extent | bright engine bbox width 99.6% / height 96.3% of central crop, aspect 1.035 (ref 99.0% / 79.0%, aspect 1.253; floor-grid lines ignored via lum>50 mask) — a narrow/short tower silhouette fails the V8 framing bar |
| PASS | major | visual | visual_not_too_dark | dark pixel fraction 25.8% vs ref 35.0% — scene is darker/emptier than reference |
| FAIL | major | visual | webgl_geometry_detail | ~47898 primitives/frame across ~267 draw calls (scene detail proxy; SwiftShader 7.3 rAF fps) |
| PASS | minor | performance | webgl_draw_call_budget | ~267 draw calls/frame (high draw-call counts hurt real-GPU FPS) |
| FAIL | major | layout | ui_primary_controls_visible_720p | primary controls below fold or missing at 1280x720: xray, section |
| FAIL | major | layout | ui_panel_width_budget | side panels occupy 47.8% of width at 1280x720 (reference ~37%); free centre 296..964px |
| FAIL | major | layout | ui_no_clipped_controls_1080p | 5 interactive controls are clipped/outside the 1920x1080 viewport (e.g. 전체, 전면, 측면, 상단) |
| FAIL | minor | layout | ui_no_clipped_controls_720p | 17 interactive controls are below the fold at 1280x720 (range, 분해 (Exploded View), 1, 2, 3); scrollable panel may hide them |
| PASS | critical | motion | controls_start_stop_found | start/stop control found (stop=정지) |
| PASS | critical | motion | stop_freezes_engine | Stop freezes motion (diff 0, 0.00% px, crank 667->667) |
| PASS | critical | motion | start_resumes_motion | Start resumes visible motion (diff 9.383, 6.7% px, crank 617->458) |
| PASS | critical | motion | control_rpm_slider_found | RPM range control found: RPM (0–8,000) 엔진 기본 제어 정지 RPM (0–8,000) 800 RPM 배속 (Slow Motion) 0.1x 0.25x 0.5x 1x 크랭크 각도 |
| PASS | major | motion | control_rpm_range_0_8000 | RPM slider range 0..8000 (spec requires 0..8,000) |
| PASS | major | motion | control_slowmo_found | slow-motion 0.1x selectable via button |
| PASS | major | motion | rpm_speed_scaling | RPM 500 -> 1500 raised measured crank speed 97.7 -> 314.4 deg/s (ratio 3.22x, expected ~3x) |
| PASS | major | hud | rpm_hud_reflects_slider | HUD RPM after setting 500/1500: 590/1370 |
| PASS | major | motion | slowmo_speed_ratio | 1x vs 0.1x at 100 RPM: measured 192.2 vs 21 deg/s (ratio 9.15x, expected ~10x) |
| PASS | major | motion | control_crank_slider_found | crank range found: 크랭크 각도 (0–720°) 엔진 기본 제어 시작 RPM (0–8,000) 0 RPM 배속 (Slow Motion) 0.1x 0.25x 0.5x 1x 크랭크 각도 |
| PASS | major | motion | control_crank_range_0_720 | crank slider range 0..720 (spec requires 0..720) |
| PASS | major | motion | manual_crank_slider_works | crank slider sets HUD 90 / 270 deg and changes engine render (diff 7.966) |
| PASS | major | motion | step_one_degree_works | 1-degree Step moved crank 270 -> 271 (delta 1) |
| PASS | critical | mechanics | hud_manual_angle_applied | crank slider applied all 8 sampled angles exactly (±2°) while stopped |
| FAIL | critical | mechanics | hud_firing_order_sequence | observed firing sequence incomplete/duplicated: ?-?-?-?-?-?-?-? — current firing cylinder indicator does not follow the V8 firing order |
| PASS | critical | mechanics | hud_cam_half_speed | cam = +crank/2 + 0.5° across 8 samples (max residual 1.00°) |
| PASS | major | hud | hud_piston_fields_live | piston position varies 70.7 over 8 crank samples; velocity present in all samples |
| PASS | major | hud | hud_cylinder_diagram_8 | 8 cylinder state tiles detected (#1 연소 / #2 연소 / #3 흡기 / #4 압축 / #5 배기 / #6 흡기 / #7 배기 / #8 압축) |
| PASS | major | hud | hud_diagram_updates | cylinder state text changed between crank 45° and 315° |
| PASS | major | hud | hud_stroke_states_distinct | stroke words in DOM: intake=true, compression=true, power=true, exhaust=true |
| PASS | minor | hud | hud_left_panel_updates | left panel pixel diff between crank 45° and 315°: 1.893 (2.32% px) |
| FAIL | critical | mechanics | kinematics_curve_consistent | piston curve inconsistency: single position-vs-velocity corr 0.00 |
| PASS | major | mechanics | hud_cycle_all_strokes | every cylinder visits all four strokes across 720° |
| FAIL | major | visual_toggle | exploded_effect_visible | Exploded View produced little/no visible change (diff 0.047, 0.12% px) |
| PASS | major | visual_toggle | exploded_restores_cleanly | Exploded View restores near original (residual diff 0.046 vs effect 0.047) |
| PASS | major | visual_toggle | xray_effect_visible | X-ray toggle changes render (diff 20.095, 37.3% px, restore 0.056) |
| FAIL | major | visual_toggle | section_effect_visible | Section View produced little/no visible change (diff 0.029, 0.05% px) |
| FAIL | minor | visual_toggle | opacity_slider_changes_visual | opacity slider had little visual effect (diffs 0/0; X-ray may be off/ignored) |
| PASS | major | visual_toggle | visibility_toggles_present | all 8 component visibility toggles found |
| PASS | major | visual_toggle | visibility_toggles_effect | 8/8 component toggles produce visible canvas change (with block opacity lowered) |
| PASS | major | visual | default_view_exposes_internals | default view exposes 6/6 internal component toggles |
| PASS | major | visual_toggle | cylinder_head_toggle_independent | block toggle diff 44.219, cylinder-head toggle diff 1.834 (distinct effects) |
| FAIL | major | visual_toggle | cylinder_focus_works | Cylinder Focus 3 produced little/no visible change (diff 0.02) |
| PASS | major | visual_toggle | camera_presets_work | 4/5 camera presets visibly move the view |
| PASS | major | visual | camera_full_view_frames_engine | full-view preset frames engine: coverage 89.8%, bright bbox 99.6% x 99.6%, centerX -0.002 |
| FAIL | minor | optional | optional_controls_present | screenshot=true, record=false, sound=true, autoRotate=true, teaching=false |
| FAIL | minor | optional | optional_teaching_mode | teaching mode / single-cylinder teaching control not found (spec section 12) |
| PASS | minor | optional | optional_auto_rotate_changes | auto-rotate moves camera while stopped (diff 42.435) |
| PASS | minor | optional | optional_sound_responds | sound toggle responded (audio events: ctx 0->1, resume 0->0, suspend 0->0, osc 0->3; UI changed=true) |
| PASS | minor | optional | optional_screenshot_responds | screenshot button exported canvas (download=true, toDataURL 0->1, toBlob 0->0) |
| PASS | critical | functional | no_runtime_errors | no page or console errors |
| PASS | minor | functional | korean_ui | Korean characters in DOM: 181 |
| FAIL | major | hud | hud_required_fields | missing/malformed HUD fields: firingCyl |
