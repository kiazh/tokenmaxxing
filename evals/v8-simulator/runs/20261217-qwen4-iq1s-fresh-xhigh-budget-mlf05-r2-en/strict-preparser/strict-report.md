# Strict V8 eval diagnostics

Generated: 2026-12-17T10:09:23.330Z
Verdict: **FAIL (critical)** — weighted score 0.663, checks passed 43/70

Critical: 12 pass / 3 fail; Major: 23 / 19; Minor: 8 / 5

## Visual metrics vs reference video frame (central engine crop, 480x480 normalized)

| Metric | Ours | Reference | Ratio |
|---|---:|---:|---:|
| meanLum | 44.44 | 52.03 | 0.854 |
| silverFrac | 0.0175 | 0.2487 | 0.07 |
| brightFrac | 0.0632 | 0.1304 | 0.485 |
| darkFrac | 0.2563 | 0.3497 | 0.733 |
| coverage | 0.5481 | 0.528 | 1.038 |
| edgeDensity | 0.0682 | 0.1216 | 0.561 |
| saturatedFrac | 0.0482 | 0.0075 | undefined |

## Failures (what is wrong)

- **[critical] hud_manual_angle_applied** (mechanics): crank slider did not apply requested angles while stopped: 45->391, 135->391, 225->391, 315->391, 405->391, 495->391, 585->391, 675->391 [threshold: all samples match requested ±2°]
- **[critical] hud_firing_order_sequence** (mechanics): observed firing sequence incomplete/duplicated: ?-?-?-?-?-?-?-? — current firing cylinder indicator does not follow the V8 firing order [threshold: cyclic rotation of 1-8-4-3-6-5-7-2]
- **[critical] kinematics_curve_consistent** (mechanics): piston curve inconsistency: single range 0.0mm; single position-vs-velocity corr 0.00 [threshold: range 10-200mm, 360° repeat error <=12%, |corr(ds, velocity)|>=0.80]
- **[major] hud_firing_cylinder_live** (hud): firing-cylinder HUD is empty ('-') in 4/4 running samples (-,-,-,-) — indicator only lights inside a narrow window or is broken [threshold: >=3/4 numeric samples while running]
- **[major] rpm_hud_reflects_slider** (hud): HUD RPM after setting 500/1500: 710/590 [threshold: 500±120 and 1500±200]
- **[major] hud_piston_fields_live** (hud): piston position/velocity missing or static across crank samples (pos values: 200.8,200.8,200.8,200.8,200.8,200.8,200.8,200.8; vel values: 0,0,0,0,0,0,0,0) [threshold: pos varies >5 & 8 numeric velocity samples]
- **[major] hud_diagram_updates** (hud): cylinder diagram did not update between crank 45° and 315° [threshold: state updates with crank]
- **[major] hud_required_fields** (hud): missing/malformed HUD fields: firingCyl [threshold: all true]
- **[major] ui_primary_controls_visible_720p** (layout): primary controls below fold or missing at 1280x720: start, xray, section [threshold: none missing]
- **[major] ui_panel_width_budget** (layout): side panels occupy 47.8% of width at 1280x720 (reference ~37%); free centre 296..964px [threshold: <=45%]
- **[major] ui_no_clipped_controls_1080p** (layout): 5 interactive controls are clipped/outside the 1920x1080 viewport (e.g. 전체, 전면, 측면, 상단) [threshold: 0 clipped]
- **[major] rpm_speed_scaling** (motion): RPM change did not scale crank speed as expected: 500->108.5 deg/s, 1500->152.1 deg/s (ratio 1.4x), HUD RPM 710/590 [threshold: ratio>1.6 and high>80 deg/s]
- **[major] control_crank_range_0_720** (motion): crank slider range 0..8000 (spec requires 0..720) [threshold: min=0 and max=720]
- **[major] manual_crank_slider_works** (motion): crank slider failed: HUD 390/390 after setting 90/270, engine diff 0.009 [threshold: HUD 90±2/270±2 and diff>=0.3]
- **[major] visual_brightness_metal** (visual): meanLum 44.44 vs ref 52.03 (85%); silverFrac 0.0175 vs ref 0.2487 (7%); brightFrac 0.0632 vs ref 0.1304 (48%) [threshold: meanLum>=41.6, silverFrac>=0.149, brightFrac>=0.072]
- **[major] visual_detail_density** (visual): edge density 0.0682 vs ref 0.1216 (56%) — model detail/edges are sparser than reference [threshold: >=0.0948]
- **[major] webgl_geometry_detail** (visual): ~47898 primitives/frame across ~267 draw calls (scene detail proxy; SwiftShader 7.3 rAF fps) [threshold: primitives/frame >= 50000]
- **[major] exploded_effect_visible** (visual_toggle): Exploded View produced little/no visible change (diff 0.027, 0.06% px) [threshold: diff>=0.8 & changedFrac>=0.015]
- **[major] section_effect_visible** (visual_toggle): Section View produced little/no visible change (diff 0.051, 0.09% px) [threshold: diff>=0.4 & changedFrac>=0.008]
- **[major] visibility_toggles_present** (visual_toggle): missing visibility toggles: head (found 7/8) [threshold: 8/8 found]
- **[major] cylinder_focus_works** (visual_toggle): Cylinder Focus 3 produced little/no visible change (diff 0.043) [threshold: diff>=0.25]
- **[major] camera_presets_work** (visual_toggle): only 2/2 camera presets visibly changed the view (found: 측면, 상단) [threshold: >=3 presets with diff>=0.15]
- **[minor] hud_left_panel_updates** (hud): left panel pixel diff between crank 45° and 315°: 0 (0.00% px) [threshold: panel visually updates]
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
| PASS | critical | functional | serve_ok | served at http://127.0.0.1:4211/ |
| PASS | critical | functional | canvas_webgl | WebGL canvas present and sized |
| PASS | critical | default_behavior | default_autoplay_visible | page animates on load: engine diff 8.382 (6.5% px), crank 0->640 |
| FAIL | major | hud | hud_firing_cylinder_live | firing-cylinder HUD is empty ('-') in 4/4 running samples (-,-,-,-) — indicator only lights inside a narrow window or is broken |
| FAIL | major | visual | visual_brightness_metal | meanLum 44.44 vs ref 52.03 (85%); silverFrac 0.0175 vs ref 0.2487 (7%); brightFrac 0.0632 vs ref 0.1304 (48%) |
| FAIL | major | visual | visual_detail_density | edge density 0.0682 vs ref 0.1216 (56%) — model detail/edges are sparser than reference |
| PASS | major | visual | visual_engine_framing | engine coverage 54.8% of central view vs ref 52.8%; centerOffset -0.002/-0.021 |
| PASS | major | visual | visual_engine_extent | bright engine bbox width 99.6% / height 96.3% of central crop, aspect 1.035 (ref 99.0% / 79.0%, aspect 1.253; floor-grid lines ignored via lum>50 mask) — a narrow/short tower silhouette fails the V8 framing bar |
| PASS | major | visual | visual_not_too_dark | dark pixel fraction 25.6% vs ref 35.0% — scene is darker/emptier than reference |
| FAIL | major | visual | webgl_geometry_detail | ~47898 primitives/frame across ~267 draw calls (scene detail proxy; SwiftShader 7.3 rAF fps) |
| PASS | minor | performance | webgl_draw_call_budget | ~267 draw calls/frame (high draw-call counts hurt real-GPU FPS) |
| FAIL | major | layout | ui_primary_controls_visible_720p | primary controls below fold or missing at 1280x720: start, xray, section |
| FAIL | major | layout | ui_panel_width_budget | side panels occupy 47.8% of width at 1280x720 (reference ~37%); free centre 296..964px |
| FAIL | major | layout | ui_no_clipped_controls_1080p | 5 interactive controls are clipped/outside the 1920x1080 viewport (e.g. 전체, 전면, 측면, 상단) |
| FAIL | minor | layout | ui_no_clipped_controls_720p | 17 interactive controls are below the fold at 1280x720 (range, 분해 (Exploded View), 1, 2, 3); scrollable panel may hide them |
| PASS | critical | motion | controls_start_stop_found | start/stop control found (stop=정지) |
| PASS | critical | motion | stop_freezes_engine | Stop freezes motion (diff 0, 0.00% px, crank 462->462) |
| PASS | critical | motion | start_resumes_motion | Start resumes visible motion (diff 9.141, 6.5% px, crank 572->252) |
| PASS | critical | motion | control_rpm_slider_found | RPM range control found: RPM (0–8,000) 엔진 기본 제어 정지 RPM (0–8,000) 800 RPM 배속 (Slow Motion) 0.1x 0.25x 0.5x 1x 크랭크 각도 |
| PASS | major | motion | control_rpm_range_0_8000 | RPM slider range 0..8000 (spec requires 0..8,000) |
| PASS | major | motion | control_slowmo_found | slow-motion 0.1x selectable via button |
| FAIL | major | motion | rpm_speed_scaling | RPM change did not scale crank speed as expected: 500->108.5 deg/s, 1500->152.1 deg/s (ratio 1.4x), HUD RPM 710/590 |
| FAIL | major | hud | rpm_hud_reflects_slider | HUD RPM after setting 500/1500: 710/590 |
| PASS | major | motion | slowmo_speed_ratio | 1x vs 0.1x at 100 RPM: measured 220 vs 21.3 deg/s (ratio 10.33x, expected ~10x) |
| PASS | major | motion | control_crank_slider_found | crank range found: RPM (0–8,000) 엔진 기본 제어 시작 RPM (0–8,000) 0 RPM 배속 (Slow Motion) 0.1x 0.25x 0.5x 1x 크랭크 각도 ( |
| FAIL | major | motion | control_crank_range_0_720 | crank slider range 0..8000 (spec requires 0..720) |
| FAIL | major | motion | manual_crank_slider_works | crank slider failed: HUD 390/390 after setting 90/270, engine diff 0.009 |
| PASS | major | motion | step_one_degree_works | 1-degree Step moved crank 390 -> 391 (delta 1) |
| FAIL | critical | mechanics | hud_manual_angle_applied | crank slider did not apply requested angles while stopped: 45->391, 135->391, 225->391, 315->391, 405->391, 495->391, 585->391, 675->391 |
| FAIL | critical | mechanics | hud_firing_order_sequence | observed firing sequence incomplete/duplicated: ?-?-?-?-?-?-?-? — current firing cylinder indicator does not follow the V8 firing order |
| PASS | critical | mechanics | hud_cam_half_speed | cam = +crank/2 + 359.5° across 8 samples (max residual 0.00°) |
| FAIL | major | hud | hud_piston_fields_live | piston position/velocity missing or static across crank samples (pos values: 200.8,200.8,200.8,200.8,200.8,200.8,200.8,200.8; vel values: 0,0,0,0,0,0,0,0) |
| PASS | major | hud | hud_cylinder_diagram_8 | 8 cylinder state tiles detected (#1 흡기 / #2 흡기 / #3 연소 / #4 배기 / #5 압축 / #6 연소 / #7 압축 / #8 배기) |
| FAIL | major | hud | hud_diagram_updates | cylinder diagram did not update between crank 45° and 315° |
| PASS | major | hud | hud_stroke_states_distinct | stroke words in DOM: intake=true, compression=true, power=true, exhaust=true |
| FAIL | minor | hud | hud_left_panel_updates | left panel pixel diff between crank 45° and 315°: 0 (0.00% px) |
| FAIL | critical | mechanics | kinematics_curve_consistent | piston curve inconsistency: single range 0.0mm; single position-vs-velocity corr 0.00 |
| PASS | major | mechanics | hud_cycle_all_strokes | every cylinder visits all four strokes across 720° |
| FAIL | major | visual_toggle | exploded_effect_visible | Exploded View produced little/no visible change (diff 0.027, 0.06% px) |
| PASS | major | visual_toggle | exploded_restores_cleanly | Exploded View restores near original (residual diff 0.026 vs effect 0.027) |
| PASS | major | visual_toggle | xray_effect_visible | X-ray toggle changes render (diff 20.189, 37.8% px, restore 0.06) |
| FAIL | major | visual_toggle | section_effect_visible | Section View produced little/no visible change (diff 0.051, 0.09% px) |
| FAIL | minor | visual_toggle | opacity_slider_changes_visual | opacity slider had little visual effect (diffs 0/0; X-ray may be off/ignored) |
| FAIL | major | visual_toggle | visibility_toggles_present | missing visibility toggles: head (found 7/8) |
| PASS | major | visual_toggle | visibility_toggles_effect | 7/8 component toggles produce visible canvas change (with block opacity lowered) |
| PASS | major | visual | default_view_exposes_internals | default view exposes 6/6 internal component toggles |
| PASS | major | visual_toggle | cylinder_head_toggle_independent | block toggle diff 41.609, cylinder-head toggle diff 0 (distinct effects) |
| FAIL | major | visual_toggle | cylinder_focus_works | Cylinder Focus 3 produced little/no visible change (diff 0.043) |
| FAIL | major | visual_toggle | camera_presets_work | only 2/2 camera presets visibly changed the view (found: 측면, 상단) |
| PASS | major | visual | camera_full_view_frames_engine | full-view preset frames engine: coverage 81.6%, bright bbox 99.6% x 99.6%, centerX -0.002 |
| FAIL | minor | optional | optional_controls_present | screenshot=true, record=false, sound=true, autoRotate=true, teaching=false |
| FAIL | minor | optional | optional_teaching_mode | teaching mode / single-cylinder teaching control not found (spec section 12) |
| PASS | minor | optional | optional_auto_rotate_changes | auto-rotate moves camera while stopped (diff 28.805) |
| PASS | minor | optional | optional_sound_responds | sound toggle responded (audio events: ctx 0->1, resume 0->0, suspend 0->0, osc 0->3; UI changed=true) |
| PASS | minor | optional | optional_screenshot_responds | screenshot button exported canvas (download=true, toDataURL 0->1, toBlob 0->0) |
| PASS | critical | functional | no_runtime_errors | no page or console errors |
| PASS | minor | functional | korean_ui | Korean characters in DOM: 181 |
| FAIL | major | hud | hud_required_fields | missing/malformed HUD fields: firingCyl |
