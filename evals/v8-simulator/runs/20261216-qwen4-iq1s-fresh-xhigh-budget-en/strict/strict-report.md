# Strict V8 eval diagnostics

Generated: 2026-12-17T04:14:24.677Z
Verdict: **FAIL (critical)** — weighted score 0.829, checks passed 49/61

Critical: 12 pass / 1 fail; Major: 24 / 9; Minor: 13 / 2

## Visual metrics vs reference video frame (central engine crop, 480x480 normalized)

| Metric | Ours | Reference | Ratio |
|---|---:|---:|---:|
| meanLum | 29.42 | 52.03 | 0.565 |
| silverFrac | 0.0036 | 0.2487 | 0.014 |
| brightFrac | 0.0165 | 0.1304 | 0.127 |
| darkFrac | 0.5792 | 0.3497 | 1.656 |
| coverage | 0.2971 | 0.528 | 0.563 |
| edgeDensity | 0.055 | 0.1216 | 0.452 |
| saturatedFrac | 0.1463 | 0.0075 | undefined |

## Failures (what is wrong)

- **[critical] hud_firing_order_sequence** (mechanics): observed firing sequence incomplete/duplicated: ?-?-?-?-?-?-?-? — current firing cylinder indicator does not follow the V8 firing order [threshold: cyclic rotation of 1-8-4-3-6-5-7-2]
- **[major] hud_required_fields** (hud): missing/malformed HUD fields: firingCyl [threshold: all true]
- **[major] ui_primary_controls_visible_720p** (layout): primary controls below fold or missing at 1280x720: slowmo, exploded, xray, section [threshold: none missing]
- **[major] ui_panel_width_budget** (layout): side panels occupy 50.0% of width at 1280x720 (reference ~37%); free centre 320..960px [threshold: <=45%]
- **[major] ui_no_clipped_controls_1080p** (layout): 4 interactive controls are clipped/outside the 1920x1080 viewport (e.g. 고해상도 PNG 스크린샷, 360° 자동 회전 모드, 교육 모드 (특정 실린더만), 단계별 분해/조립 애니메이션) [threshold: 0 clipped]
- **[major] visual_brightness_metal** (visual): meanLum 29.42 vs ref 52.03 (57%); silverFrac 0.0036 vs ref 0.2487 (1%) [threshold: meanLum>=40.6, silverFrac>=0.154]
- **[major] visual_detail_density** (visual): edge density 0.055 vs ref 0.1216 (45%) — model detail/edges are sparser than reference [threshold: >=0.0876]
- **[major] visual_engine_framing** (visual): engine coverage 29.7% of central view vs ref 52.8%; centerOffsetX -0.015 [threshold: coverage>=0.42 & |centerOffsetX|<=0.16]
- **[major] section_effect_visible** (visual_toggle): Section View produced little/no visible change (diff 0, 0.00% px) [threshold: diff>=0.4 & changedFrac>=0.008]
- **[major] visibility_toggles_effect** (visual_toggle): 6/8 component toggles visibly change the engine; weak/no effect: camshaft(diff 0), combustion(diff 0.014) [threshold: >=7/8 with visible change]
- **[minor] ui_no_clipped_controls_720p** (layout): 17 interactive controls are below the fold at 1280x720 (전체, 전면, 측면, 상단, 크랭轴 → 크랭크 shaft); scrollable panel may hide them [threshold: 0 clipped]
- **[minor] visual_not_too_dark** (visual): dark pixel fraction 57.9% vs ref 35.0% — scene is darker/emptier than reference [threshold: <=0.530]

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
| PASS | major | source | project_test_files | test files: tests/EngineKinematics.test.ts |
| PASS | critical | functional | typecheck_ok | typecheck passed |
| PASS | major | functional | project_tests_pass | model-authored tests passed (not independent verification) |
| PASS | critical | functional | serve_ok | served at http://127.0.0.1:4189/ |
| PASS | critical | functional | canvas_webgl | WebGL canvas present and sized |
| PASS | critical | default_behavior | default_autoplay_visible | page animates on load: engine diff 2.274 (4.7% px), crank 490->130 |
| FAIL | major | visual | visual_brightness_metal | meanLum 29.42 vs ref 52.03 (57%); silverFrac 0.0036 vs ref 0.2487 (1%) |
| FAIL | major | visual | visual_detail_density | edge density 0.055 vs ref 0.1216 (45%) — model detail/edges are sparser than reference |
| FAIL | major | visual | visual_engine_framing | engine coverage 29.7% of central view vs ref 52.8%; centerOffsetX -0.015 |
| FAIL | minor | visual | visual_not_too_dark | dark pixel fraction 57.9% vs ref 35.0% — scene is darker/emptier than reference |
| PASS | major | visual | webgl_geometry_detail | ~116274 primitives/frame across ~639 draw calls (scene detail proxy; SwiftShader 7.9 rAF fps) |
| PASS | minor | performance | webgl_draw_call_budget | ~639 draw calls/frame (high draw-call counts hurt real-GPU FPS) |
| FAIL | major | layout | ui_primary_controls_visible_720p | primary controls below fold or missing at 1280x720: slowmo, exploded, xray, section |
| FAIL | major | layout | ui_panel_width_budget | side panels occupy 50.0% of width at 1280x720 (reference ~37%); free centre 320..960px |
| FAIL | major | layout | ui_no_clipped_controls_1080p | 4 interactive controls are clipped/outside the 1920x1080 viewport (e.g. 고해상도 PNG 스크린샷, 360° 자동 회전 모드, 교육 모드 (특정 실린더만), 단계별 분해/조립 애니메이션) |
| FAIL | minor | layout | ui_no_clipped_controls_720p | 17 interactive controls are below the fold at 1280x720 (전체, 전면, 측면, 상단, 크랭轴 → 크랭크 shaft); scrollable panel may hide them |
| PASS | critical | motion | controls_start_stop_found | start/stop control found (stop=정지) |
| PASS | critical | motion | stop_freezes_engine | Stop freezes motion (diff 0.001, 0.00% px, crank 9->9) |
| PASS | critical | motion | start_resumes_motion | Start resumes visible motion (diff 2.295, 4.8% px, crank 609->131) |
| PASS | critical | motion | control_rpm_slider_found | RPM range control found: rpm / RPM (0–8000) RPM (0–8000) 1200 RPM |
| PASS | major | motion | control_slowmo_found | slow-motion 0.1x selectable via button |
| PASS | major | motion | rpm_speed_scaling | RPM 500 -> 1500 raised measured crank speed 120.2 -> 319.8 deg/s (ratio 2.66x, expected ~3x) |
| PASS | major | hud | rpm_hud_reflects_slider | HUD RPM after setting 500/1500: 500/1500 |
| PASS | major | motion | slowmo_speed_ratio | 1x vs 0.1x at 100 RPM: measured 211.9 vs 21.2 deg/s (ratio 10x, expected ~10x) |
| PASS | major | motion | control_crank_slider_found | crank range found: crank / 크랭크 각도 직접 제어 (0–720°) 크랭크 각도 직접 제어 (0–720°) 17° |
| PASS | major | motion | manual_crank_slider_works | crank slider sets HUD 90 / 270 deg and changes engine render (diff 2.201) |
| PASS | major | motion | step_one_degree_works | 1-degree Step moved crank 270 -> 271 (delta 1) |
| PASS | critical | mechanics | hud_manual_angle_applied | crank slider applied all 8 sampled angles exactly (±2°) while stopped |
| FAIL | critical | mechanics | hud_firing_order_sequence | observed firing sequence incomplete/duplicated: ?-?-?-?-?-?-?-? — current firing cylinder indicator does not follow the V8 firing order |
| PASS | critical | mechanics | hud_cam_half_speed | cam = +crank/2 + 0.5° across 8 samples (max residual 0.00°) |
| PASS | major | hud | hud_piston_fields_live | piston position varies 90.0 over 8 crank samples; velocity present in all samples |
| PASS | major | hud | hud_cylinder_diagram_8 | 8 cylinder state tiles detected (1번 폭발(동력) 0.205 m 1.590 m/s / 2번 폭발(동력) 0.154 m 5.655 m/s / 3번 흡입 0.154 m -5.655 m/s / 4번 압축 0.205 m 1.590 m/s / 5번 배기 0) |
| PASS | major | hud | hud_diagram_updates | cylinder state text changed between crank 45° and 315° |
| PASS | major | hud | hud_stroke_states_distinct | stroke words in DOM: intake=true, compression=true, power=true, exhaust=true |
| PASS | minor | hud | hud_left_panel_updates | left panel pixel diff between crank 45° and 315°: 4.117 (7.89% px) |
| PASS | major | visual_toggle | exploded_effect_visible | Exploded View visibly moves parts (diff 25.05, 50.5% px) |
| PASS | major | visual_toggle | exploded_restores_cleanly | Exploded View restores near original (residual diff 1.228 vs effect 25.05) |
| PASS | major | visual_toggle | xray_effect_visible | X-ray toggle changes render (diff 2.358, 4.5% px, restore 0.597) |
| FAIL | major | visual_toggle | section_effect_visible | Section View produced little/no visible change (diff 0, 0.00% px) |
| PASS | minor | visual_toggle | opacity_slider_changes_visual | block opacity slider changes render (diffs 1.859/0) |
| PASS | major | visual_toggle | visibility_toggles_present | all 8 component visibility toggles found |
| FAIL | major | visual_toggle | visibility_toggles_effect | 6/8 component toggles visibly change the engine; weak/no effect: camshaft(diff 0), combustion(diff 0.014) |
| PASS | major | visual_toggle | cylinder_focus_works | Cylinder Focus 3 highlights/filters parts (diff 16.684) |
| PASS | major | visual_toggle | camera_presets_work | 3/3 camera presets visibly move the view |
| PASS | minor | optional | optional_controls_present | screenshot=true, record=true, sound=true, autoRotate=true, teaching=true |
| PASS | minor | optional | optional_teaching_mode | teaching mode control found |
| PASS | minor | optional | optional_auto_rotate_changes | auto-rotate moves camera while stopped (diff 38.047) |
| PASS | minor | optional | optional_sound_responds | sound toggle responded (audio events: ctx 0->1, resume 0->0, suspend 0->0, osc 0->1; UI changed=true) |
| PASS | minor | optional | optional_recording_responds | record control click changed UI state |
| PASS | minor | optional | optional_screenshot_responds | screenshot button exported canvas (download=true, toDataURL 0->1, toBlob 0->0) |
| PASS | critical | functional | no_runtime_errors | no page or console errors |
| PASS | minor | functional | korean_ui | Korean characters in DOM: 298 |
| FAIL | major | hud | hud_required_fields | missing/malformed HUD fields: firingCyl |
