# Strict V8 eval diagnostics

Generated: 2026-12-17T04:56:02.454Z
Verdict: **FAIL (critical)** — weighted score 0.75, checks passed 52/70

Critical: 11 pass / 3 fail; Major: 30 / 12; Minor: 11 / 3

## Visual metrics vs reference video frame (central engine crop, 480x480 normalized)

| Metric | Ours | Reference | Ratio |
|---|---:|---:|---:|
| meanLum | 21.58 | 52.03 | 0.415 |
| silverFrac | 0.0051 | 0.2487 | 0.021 |
| brightFrac | 0.0267 | 0.1304 | 0.205 |
| darkFrac | 0.7584 | 0.3497 | 2.169 |
| coverage | 0.1434 | 0.528 | 0.272 |
| edgeDensity | 0.0382 | 0.1216 | 0.314 |
| saturatedFrac | 0.0202 | 0.0075 | undefined |

## Failures (what is wrong)

- **[critical] default_autoplay_visible** (default_behavior): page does not visibly animate on load: engine diff 0 (0.0%), crank 0->0, RPM 800 [threshold: meanAbs>=0.3 & changedFrac>=0.008 & crank changes]
- **[critical] hud_firing_order_sequence** (mechanics): observed firing sequence incomplete/duplicated: 1-4-3-3-5-5-2-1 — current firing cylinder indicator does not follow the V8 firing order [threshold: cyclic rotation of 1-8-4-3-6-5-7-2]
- **[critical] kinematics_curve_consistent** (mechanics): piston curve inconsistency: cyl1 position-vs-velocity corr 0.00; cyl2 position-vs-velocity corr 0.16; cyl3 position-vs-velocity corr 0.05; cyl4 position-vs-velocity corr 0.05; cyl5 position-vs-velocity corr 0.16; cyl6 position-vs-velocity corr 0.00 (+2 more) [threshold: range 10-200mm, 360° repeat error <=12%, |corr(ds, velocity)|>=0.80]
- **[major] rpm_hud_reflects_slider** (hud): HUD RPM after setting 500/1500: 50/150 [threshold: 500±120 and 1500±200]
- **[major] ui_primary_controls_visible_720p** (layout): primary controls below fold or missing at 1280x720: slowmo, exploded, xray, section [threshold: none missing]
- **[major] ui_panel_width_budget** (layout): side panels occupy 56.0% of width at 1280x720 (reference ~37%); free centre 358..922px [threshold: <=45%]
- **[major] ui_no_clipped_controls_1080p** (layout): 5 interactive controls are clipped/outside the 1920x1080 viewport (e.g. 전체, 정면, 측면, 상단) [threshold: 0 clipped]
- **[major] visual_brightness_metal** (visual): meanLum 21.58 vs ref 52.03 (41%); silverFrac 0.0051 vs ref 0.2487 (2%); brightFrac 0.0267 vs ref 0.1304 (20%) [threshold: meanLum>=41.6, silverFrac>=0.149, brightFrac>=0.072]
- **[major] visual_detail_density** (visual): edge density 0.0382 vs ref 0.1216 (31%) — model detail/edges are sparser than reference [threshold: >=0.0948]
- **[major] visual_engine_framing** (visual): engine coverage 14.3% of central view vs ref 52.8%; centerOffset -0.002/-0.052 [threshold: coverage>=0.45, |centerX|<=0.12, |centerY|<=0.30]
- **[major] visual_engine_extent** (visual): bright engine bbox width 50.2% / height 58.5% of central crop, aspect 0.858 (ref 99.0% / 79.0%, aspect 1.253; floor-grid lines ignored via lum>50 mask) — a narrow/short tower silhouette fails the V8 framing bar [threshold: bright bboxW>=0.62, bright bboxH>=0.52, aspect>=0.60]
- **[major] visual_not_too_dark** (visual): dark pixel fraction 75.8% vs ref 35.0% — scene is darker/emptier than reference [threshold: <=0.470]
- **[major] default_view_exposes_internals** (visual): default view hides internals: only 2/6 internal component toggles produce a visible change in the default state (opaque block / X-ray off); hidden toggles: rods(diff 0.015), camshaft(diff 0.001), valves(diff 0.018), combustion(diff 0.011) [threshold: >=5/6 internal toggles visible in default view]
- **[major] camera_full_view_frames_engine** (visual): full-view preset leaves engine poorly framed: coverage 12.9% (need 42%), bright bbox 50.2% x 58.5% (need 60% x 50%), centerX -0.002 [threshold: coverage>=0.42, bright bboxW>=0.60/H>=0.50, |centerX|<=0.12]
- **[major] cylinder_focus_works** (visual_toggle): Cylinder Focus 3 produced little/no visible change (diff 0.025) [threshold: diff>=0.25]
- **[minor] ui_no_clipped_controls_720p** (layout): 13 interactive controls are below the fold at 1280x720 (폭발도, 없음 #1 #2 #3 #4 #5 #6 #7 #8, X-ray 모드, 섹션 뷰, 360° 자동 회전); scrollable panel may hide them [threshold: 0 clipped]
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
| PASS | critical | functional | typecheck_ok | typecheck passed |
| PASS | major | functional | project_tests_pass | model-authored tests passed (not independent verification) |
| PASS | critical | functional | serve_ok | served at http://127.0.0.1:4195/ |
| PASS | critical | functional | canvas_webgl | WebGL canvas present and sized |
| FAIL | critical | default_behavior | default_autoplay_visible | page does not visibly animate on load: engine diff 0 (0.0%), crank 0->0, RPM 800 |
| PASS | major | hud | hud_firing_cylinder_live | firing-cylinder HUD populated in 4/4 running samples (1,1,1,1) |
| FAIL | major | visual | visual_brightness_metal | meanLum 21.58 vs ref 52.03 (41%); silverFrac 0.0051 vs ref 0.2487 (2%); brightFrac 0.0267 vs ref 0.1304 (20%) |
| FAIL | major | visual | visual_detail_density | edge density 0.0382 vs ref 0.1216 (31%) — model detail/edges are sparser than reference |
| FAIL | major | visual | visual_engine_framing | engine coverage 14.3% of central view vs ref 52.8%; centerOffset -0.002/-0.052 |
| FAIL | major | visual | visual_engine_extent | bright engine bbox width 50.2% / height 58.5% of central crop, aspect 0.858 (ref 99.0% / 79.0%, aspect 1.253; floor-grid lines ignored via lum>50 mask) — a narrow/short tower silhouette fails the V8 framing bar |
| FAIL | major | visual | visual_not_too_dark | dark pixel fraction 75.8% vs ref 35.0% — scene is darker/emptier than reference |
| PASS | major | visual | webgl_geometry_detail | ~103536 primitives/frame across ~521 draw calls (scene detail proxy; SwiftShader 9.3 rAF fps) |
| PASS | minor | performance | webgl_draw_call_budget | ~521 draw calls/frame (high draw-call counts hurt real-GPU FPS) |
| FAIL | major | layout | ui_primary_controls_visible_720p | primary controls below fold or missing at 1280x720: slowmo, exploded, xray, section |
| FAIL | major | layout | ui_panel_width_budget | side panels occupy 56.0% of width at 1280x720 (reference ~37%); free centre 358..922px |
| FAIL | major | layout | ui_no_clipped_controls_1080p | 5 interactive controls are clipped/outside the 1920x1080 viewport (e.g. 전체, 정면, 측면, 상단) |
| FAIL | minor | layout | ui_no_clipped_controls_720p | 13 interactive controls are below the fold at 1280x720 (폭발도, 없음 #1 #2 #3 #4 #5 #6 #7 #8, X-ray 모드, 섹션 뷰, 360° 자동 회전); scrollable panel may hide them |
| PASS | critical | motion | controls_start_stop_found | start/stop control found (stop=⏸ 정지 start=엔진 시작) |
| PASS | critical | motion | stop_freezes_engine | Stop freezes motion (diff 0.007, 0.00% px, crank 0->0) |
| PASS | critical | motion | start_resumes_motion | Start resumes visible motion (diff 3.487, 4.1% px, crank 0->60) |
| PASS | critical | motion | control_rpm_slider_found | RPM range control found: RPM RPM 800 |
| PASS | major | motion | control_rpm_range_0_8000 | RPM slider range 0..8000 (spec requires 0..8,000) |
| PASS | major | motion | control_slowmo_found | slow-motion 0.1x selectable via button |
| PASS | major | motion | rpm_speed_scaling | RPM 500 -> 1500 raised measured crank speed 269.2 -> 828.6 deg/s (ratio 3.08x, expected ~3x) |
| FAIL | major | hud | rpm_hud_reflects_slider | HUD RPM after setting 500/1500: 50/150 |
| PASS | major | motion | slowmo_speed_ratio | 1x vs 0.1x at 100 RPM: measured 545.1 vs 55.4 deg/s (ratio 9.84x, expected ~10x) |
| PASS | major | motion | control_crank_slider_found | crank range found: 크랭크각 크랭크각 582° |
| PASS | major | motion | control_crank_range_0_720 | crank slider range 0..720 (spec requires 0..720) |
| PASS | major | motion | manual_crank_slider_works | crank slider sets HUD 90 / 270 deg and changes engine render (diff 14.721) |
| PASS | major | motion | step_one_degree_works | 1-degree Step moved crank 270 -> 271 (delta 1) |
| PASS | critical | mechanics | hud_manual_angle_applied | crank slider applied all 8 sampled angles exactly (±2°) while stopped |
| FAIL | critical | mechanics | hud_firing_order_sequence | observed firing sequence incomplete/duplicated: 1-4-3-3-5-5-2-1 — current firing cylinder indicator does not follow the V8 firing order |
| PASS | critical | mechanics | hud_cam_half_speed | cam = +crank/2 + 0.5° across 8 samples (max residual 0.00°) |
| PASS | major | hud | hud_piston_fields_live | piston position varies 70.0 over 8 crank samples; velocity present in all samples |
| PASS | major | hud | hud_cylinder_diagram_8 | 8 cylinder state tiles detected (1 압축 15% 476 mm/s / 2 압축 85% -204 mm/s / 3 배기 85% 52 mm/s / 4 흡기 85% -368 mm/s / 5 동력 15% -204 mm/s / 6 배기 15% 476 mm/s ) |
| PASS | major | hud | hud_diagram_updates | cylinder state text changed between crank 45° and 315° |
| PASS | major | hud | hud_stroke_states_distinct | stroke words in DOM: intake=true, compression=true, power=true, exhaust=true |
| PASS | minor | hud | hud_left_panel_updates | left panel pixel diff between crank 45° and 315°: 2.262 (3.10% px) |
| FAIL | critical | mechanics | kinematics_curve_consistent | piston curve inconsistency: cyl1 position-vs-velocity corr 0.00; cyl2 position-vs-velocity corr 0.16; cyl3 position-vs-velocity corr 0.05; cyl4 position-vs-velocity corr 0.05; cyl5 position-vs-velocity corr 0.16; cyl6 position-vs-velocity corr 0.00 (+2 more) |
| PASS | major | mechanics | hud_cycle_all_strokes | every cylinder visits all four strokes across 720° (8/8) |
| PASS | major | visual_toggle | exploded_effect_visible | Exploded View visibly moves parts (diff 9.824, 24.9% px) |
| PASS | major | visual_toggle | exploded_restores_cleanly | Exploded View restores near original (residual diff 0 vs effect 9.824) |
| PASS | major | visual_toggle | xray_effect_visible | X-ray toggle changes render (diff 3.745, 13.0% px, restore 0.025) |
| PASS | major | visual_toggle | section_effect_visible | Section View changes render (diff 5.266, 14.6% px, restore 0) |
| PASS | minor | visual_toggle | opacity_slider_changes_visual | block opacity slider changes render (diffs 5.473/5.472) |
| PASS | major | visual_toggle | visibility_toggles_present | all 8 component visibility toggles found |
| PASS | major | visual_toggle | visibility_toggles_effect | 7/8 component toggles produce visible canvas change (with block opacity lowered) |
| FAIL | major | visual | default_view_exposes_internals | default view hides internals: only 2/6 internal component toggles produce a visible change in the default state (opaque block / X-ray off); hidden toggles: rods(diff 0.015), camshaft(diff 0.001), valves(diff 0.018), combustion(diff 0.011) |
| PASS | major | visual_toggle | cylinder_head_toggle_independent | block toggle diff 3.128, cylinder-head toggle diff 0.018 (distinct effects) |
| FAIL | major | visual_toggle | cylinder_focus_works | Cylinder Focus 3 produced little/no visible change (diff 0.025) |
| PASS | major | visual_toggle | camera_presets_work | 3/3 camera presets visibly move the view |
| FAIL | major | visual | camera_full_view_frames_engine | full-view preset leaves engine poorly framed: coverage 12.9% (need 42%), bright bbox 50.2% x 58.5% (need 60% x 50%), centerX -0.002 |
| PASS | minor | optional | optional_controls_present | screenshot=true, record=true, sound=true, autoRotate=true, teaching=false |
| FAIL | minor | optional | optional_teaching_mode | teaching mode / single-cylinder teaching control not found (spec section 12) |
| PASS | minor | optional | optional_auto_rotate_changes | auto-rotate moves camera while stopped (diff 7.354) |
| PASS | minor | optional | optional_sound_responds | sound toggle responded (audio events: ctx 0->1, resume 0->0, suspend 0->0, osc 0->1; UI changed=true) |
| PASS | minor | optional | optional_recording_responds | record control click changed UI state |
| PASS | minor | optional | optional_screenshot_responds | screenshot button exported canvas (download=true, toDataURL 0->1, toBlob 0->0) |
| PASS | critical | functional | no_runtime_errors | no page or console errors |
| PASS | minor | functional | korean_ui | Korean characters in DOM: 194 |
| PASS | major | hud | hud_required_fields | all required HUD fields parsed with numeric values and 8 cylinder tiles |
