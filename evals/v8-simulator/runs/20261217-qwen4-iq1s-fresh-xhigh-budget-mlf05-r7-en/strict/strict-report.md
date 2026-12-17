# Strict V8 eval diagnostics

Generated: 2026-12-17T15:39:45.976Z
Verdict: **FAIL (critical)** — weighted score 0.472, checks passed 28/64

Critical: 8 pass / 6 fail; Major: 15 / 24; Minor: 5 / 6

## Visual metrics vs reference video frame (central engine crop, 480x480 normalized)

| Metric | Ours | Reference | Ratio |
|---|---:|---:|---:|
| meanLum | 60.32 | 52.03 | 1.159 |
| silverFrac | 0.0078 | 0.2487 | 0.031 |
| brightFrac | 0.2256 | 0.1304 | 1.73 |
| darkFrac | 0.511 | 0.3497 | 1.461 |
| coverage | 0.3179 | 0.528 | 0.602 |
| edgeDensity | 0.0602 | 0.1216 | 0.495 |
| saturatedFrac | 0.1131 | 0.0075 | undefined |

## Failures (what is wrong)

- **[critical] default_autoplay_visible** (default_behavior): page does not visibly animate on load: engine diff 0 (0.0%), crank 0->0, RPM 0 [threshold: meanAbs>=0.3 & changedFrac>=0.008 & crank changes]
- **[critical] hud_manual_angle_applied** (mechanics): crank slider did not apply requested angles while stopped: 45->0, 135->0, 225->0, 315->0, 405->0, 495->0, 585->0, 675->0 [threshold: all samples match requested ±2°]
- **[critical] hud_firing_order_sequence** (mechanics): observed firing sequence incomplete/duplicated: ?-?-?-?-?-?-?-? — current firing cylinder indicator does not follow the V8 firing order [threshold: cyclic rotation of 1-8-4-3-6-5-7-2]
- **[critical] kinematics_curve_consistent** (mechanics): piston curve inconsistency: per-cylinder piston rows incomplete and no single piston field series available [threshold: range 10-200mm, 360° repeat error <=12%, |corr(ds, velocity)|>=0.80]
- **[critical] start_resumes_motion** (motion): Start did not resume visible motion: diff 0, 0.00% px, crank 0->0 [threshold: diff>=0.3, changedFrac>=0.008, crank moves]
- **[critical] control_rpm_slider_found** (motion): RPM slider not found [threshold: range with RPM label]
- **[major] hud_firing_cylinder_live** (hud): firing-cylinder HUD is empty ('-') in 4/4 running samples (-,-,-,-) — indicator only lights inside a narrow window or is broken [threshold: >=3/4 numeric samples while running]
- **[major] hud_piston_fields_live** (hud): piston position/velocity missing or static across crank samples (pos values: ; vel values: ) [threshold: pos varies >5 & 8 numeric velocity samples]
- **[major] hud_diagram_updates** (hud): cylinder diagram did not update between crank 45° and 315° [threshold: state updates with crank]
- **[major] hud_required_fields** (hud): missing/malformed HUD fields: firingCyl, pistonPos, pistonVel [threshold: all true]
- **[major] ui_primary_controls_visible_720p** (layout): primary controls below fold or missing at 1280x720: start/stop, rpm, slowmo, crank, exploded, xray, section [threshold: none missing]
- **[major] ui_panel_width_budget** (layout): side panels occupy 56.0% of width at 1280x720 (reference ~37%); free centre 358..922px [threshold: <=45%]
- **[major] ui_no_clipped_controls_1080p** (layout): 14 interactive controls are clipped/outside the 1920x1080 viewport (e.g. 엔진 블록 표시/숨김, range, 실린버 헤드 표시/숨김, 피스톤 표시/숨김) [threshold: 0 clipped]
- **[major] control_rpm_range_0_8000** (motion): RPM slider missing [threshold: min<=0 and max>=8000]
- **[major] control_crank_range_0_720** (motion): crank slider range 0..1 (spec requires 0..720) [threshold: min=0 and max=720]
- **[major] manual_crank_slider_works** (motion): crank slider failed: HUD 0/0 after setting 90/270, engine diff 0 [threshold: HUD 90±2/270±2 and diff>=0.3]
- **[major] step_one_degree_works** (motion): 1-degree Step failed: 0 -> 0 (delta 0), button=1도 스텝 | 스텝 (Step) [threshold: delta ≈ +1 deg]
- **[major] visual_brightness_metal** (visual): meanLum 60.32 vs ref 52.03 (116%); silverFrac 0.0078 vs ref 0.2487 (3%); brightFrac 0.2256 vs ref 0.1304 (173%) [threshold: meanLum>=41.6, silverFrac>=0.149, brightFrac>=0.072]
- **[major] visual_detail_density** (visual): edge density 0.0602 vs ref 0.1216 (50%) — model detail/edges are sparser than reference [threshold: >=0.0948]
- **[major] visual_engine_framing** (visual): engine coverage 31.8% of central view vs ref 52.8%; centerOffset -0.002/-0.002 [threshold: coverage>=0.45, |centerX|<=0.12, |centerY|<=0.30]
- **[major] visual_not_too_dark** (visual): dark pixel fraction 51.1% vs ref 35.0% — scene is darker/emptier than reference [threshold: <=0.470]
- **[major] default_view_exposes_internals** (visual): default view hides internals: only 0/6 internal component toggles produce a visible change in the default state (opaque block / X-ray off); hidden toggles:  [threshold: >=5/6 internal toggles visible in default view]
- **[major] camera_full_view_frames_engine** (visual): no full/overview camera preset control found [threshold: true]
- **[major] exploded_restores_cleanly** (visual_toggle): Exploded View does not return cleanly: residual diff 71.02 vs effect 70.886 [threshold: residual <= max(0.8, 14% of effect)]
- **[major] xray_effect_visible** (visual_toggle): X-ray toggle produced little/no visible change (diff 0.128, 0.13% px) [threshold: diff>=0.6 & changedFrac>=0.012]
- **[major] section_effect_visible** (visual_toggle): Section View produced little/no visible change (diff 0.681, 0.71% px) [threshold: diff>=0.4 & changedFrac>=0.008]
- **[major] visibility_toggles_present** (visual_toggle): missing visibility toggles: block, head, pistons, rods, crankshaft, camshaft, valves, combustion (found 0/8) [threshold: 8/8 found]
- **[major] visibility_toggles_effect** (visual_toggle): 0/8 component toggles visibly change the engine even with block opacity lowered; weak/no effect: none [threshold: >=7/8 with visible change]
- **[major] cylinder_focus_works** (visual_toggle): Cylinder Focus 3 produced little/no visible change (diff 0.018) [threshold: diff>=0.25]
- **[major] camera_presets_work** (visual_toggle): only 0/0 camera presets visibly changed the view (found: ) [threshold: >=3 presets with diff>=0.15]
- **[minor] hud_left_panel_updates** (hud): left panel pixel diff between crank 45° and 315°: 0 (0.00% px) [threshold: panel visually updates]
- **[minor] ui_no_clipped_controls_720p** (layout): 22 interactive controls are below the fold at 1280x720 (엔진 시작, range, 0.1x, 0.25x, 0.5x); scrollable panel may hide them [threshold: 0 clipped]
- **[minor] optional_controls_present** (optional): screenshot=false, record=false, sound=false, autoRotate=true, teaching=false [threshold: screenshot/record/sound/autoRotate all present]
- **[minor] optional_teaching_mode** (optional): teaching mode / single-cylinder teaching control not found (spec section 12) [threshold: true]
- **[minor] source_teaching_mode** (source): teaching mode / single-cylinder mode not found [threshold: true]
- **[minor] opacity_slider_changes_visual** (visual_toggle): opacity slider had little visual effect (diffs 0.125/0.098; X-ray may be off/ignored) [threshold: diff>=0.15]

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
| PASS | critical | functional | serve_ok | served at http://127.0.0.1:4221/ |
| PASS | critical | functional | canvas_webgl | WebGL canvas present and sized |
| FAIL | critical | default_behavior | default_autoplay_visible | page does not visibly animate on load: engine diff 0 (0.0%), crank 0->0, RPM 0 |
| FAIL | major | hud | hud_firing_cylinder_live | firing-cylinder HUD is empty ('-') in 4/4 running samples (-,-,-,-) — indicator only lights inside a narrow window or is broken |
| FAIL | major | visual | visual_brightness_metal | meanLum 60.32 vs ref 52.03 (116%); silverFrac 0.0078 vs ref 0.2487 (3%); brightFrac 0.2256 vs ref 0.1304 (173%) |
| FAIL | major | visual | visual_detail_density | edge density 0.0602 vs ref 0.1216 (50%) — model detail/edges are sparser than reference |
| FAIL | major | visual | visual_engine_framing | engine coverage 31.8% of central view vs ref 52.8%; centerOffset -0.002/-0.002 |
| PASS | major | visual | visual_engine_extent | bright engine bbox width 99.6% / height 99.6% of central crop, aspect 1 (ref 99.0% / 79.0%, aspect 1.253; floor-grid lines ignored via lum>50 mask) — a narrow/short tower silhouette fails the V8 framing bar |
| FAIL | major | visual | visual_not_too_dark | dark pixel fraction 51.1% vs ref 35.0% — scene is darker/emptier than reference |
| PASS | major | visual | webgl_geometry_detail | ~84298 primitives/frame across ~618 draw calls (scene detail proxy; SwiftShader 2 rAF fps) |
| PASS | minor | performance | webgl_draw_call_budget | ~618 draw calls/frame (high draw-call counts hurt real-GPU FPS) |
| FAIL | major | layout | ui_primary_controls_visible_720p | primary controls below fold or missing at 1280x720: start/stop, rpm, slowmo, crank, exploded, xray, section |
| FAIL | major | layout | ui_panel_width_budget | side panels occupy 56.0% of width at 1280x720 (reference ~37%); free centre 358..922px |
| FAIL | major | layout | ui_no_clipped_controls_1080p | 14 interactive controls are clipped/outside the 1920x1080 viewport (e.g. 엔진 블록 표시/숨김, range, 실린버 헤드 표시/숨김, 피스톤 표시/숨김) |
| FAIL | minor | layout | ui_no_clipped_controls_720p | 22 interactive controls are below the fold at 1280x720 (엔진 시작, range, 0.1x, 0.25x, 0.5x); scrollable panel may hide them |
| PASS | critical | motion | controls_start_stop_found | start/stop control found ( start=엔진 시작) |
| FAIL | critical | motion | start_resumes_motion | Start did not resume visible motion: diff 0, 0.00% px, crank 0->0 |
| FAIL | critical | motion | control_rpm_slider_found | RPM slider not found |
| FAIL | major | motion | control_rpm_range_0_8000 | RPM slider missing |
| PASS | major | motion | control_slowmo_found | slow-motion 0.1x selectable via button |
| PASS | major | motion | control_crank_slider_found | crank range found: 엔진 블록 opacity 모델 표시 옵션 엔진 블록 표시/숨김엔진 블록 opacity실린버 헤드 표시/숨김피스톤 표시/숨김커넥팅 로드 표시/숨김크랭크 shaft  |
| FAIL | major | motion | control_crank_range_0_720 | crank slider range 0..1 (spec requires 0..720) |
| FAIL | major | motion | manual_crank_slider_works | crank slider failed: HUD 0/0 after setting 90/270, engine diff 0 |
| FAIL | major | motion | step_one_degree_works | 1-degree Step failed: 0 -> 0 (delta 0), button=1도 스텝 / 스텝 (Step) |
| FAIL | critical | mechanics | hud_manual_angle_applied | crank slider did not apply requested angles while stopped: 45->0, 135->0, 225->0, 315->0, 405->0, 495->0, 585->0, 675->0 |
| FAIL | critical | mechanics | hud_firing_order_sequence | observed firing sequence incomplete/duplicated: ?-?-?-?-?-?-?-? — current firing cylinder indicator does not follow the V8 firing order |
| PASS | critical | mechanics | hud_cam_half_speed | cam = +crank/2 + 0.0° across 8 samples (max residual 0.00°) |
| FAIL | major | hud | hud_piston_fields_live | piston position/velocity missing or static across crank samples (pos values: ; vel values: ) |
| PASS | major | hud | hud_cylinder_diagram_8 | 8 cylinder state tiles detected (#1 연소 / #2 연소 / #3 흡입 / #4 압축 / #5 배기 / #6 흡입 / #7 배기 / #8 압축) |
| FAIL | major | hud | hud_diagram_updates | cylinder diagram did not update between crank 45° and 315° |
| PASS | major | hud | hud_stroke_states_distinct | stroke words in DOM: intake=true, compression=true, power=true, exhaust=true |
| FAIL | minor | hud | hud_left_panel_updates | left panel pixel diff between crank 45° and 315°: 0 (0.00% px) |
| FAIL | critical | mechanics | kinematics_curve_consistent | piston curve inconsistency: per-cylinder piston rows incomplete and no single piston field series available |
| PASS | major | mechanics | hud_cycle_all_strokes | every cylinder visits all four strokes across 720° |
| PASS | major | visual_toggle | exploded_effect_visible | Exploded View visibly moves parts (diff 70.886, 38.6% px) |
| FAIL | major | visual_toggle | exploded_restores_cleanly | Exploded View does not return cleanly: residual diff 71.02 vs effect 70.886 |
| FAIL | major | visual_toggle | xray_effect_visible | X-ray toggle produced little/no visible change (diff 0.128, 0.13% px) |
| FAIL | major | visual_toggle | section_effect_visible | Section View produced little/no visible change (diff 0.681, 0.71% px) |
| FAIL | minor | visual_toggle | opacity_slider_changes_visual | opacity slider had little visual effect (diffs 0.125/0.098; X-ray may be off/ignored) |
| FAIL | major | visual_toggle | visibility_toggles_present | missing visibility toggles: block, head, pistons, rods, crankshaft, camshaft, valves, combustion (found 0/8) |
| FAIL | major | visual_toggle | visibility_toggles_effect | 0/8 component toggles visibly change the engine even with block opacity lowered; weak/no effect: none |
| FAIL | major | visual | default_view_exposes_internals | default view hides internals: only 0/6 internal component toggles produce a visible change in the default state (opaque block / X-ray off); hidden toggles:  |
| PASS | major | visual_toggle | cylinder_head_toggle_independent | block toggle diff 0, cylinder-head toggle diff 0 (distinct effects) |
| FAIL | major | visual_toggle | cylinder_focus_works | Cylinder Focus 3 produced little/no visible change (diff 0.018) |
| FAIL | major | visual_toggle | camera_presets_work | only 0/0 camera presets visibly changed the view (found: ) |
| FAIL | major | visual | camera_full_view_frames_engine | no full/overview camera preset control found |
| FAIL | minor | optional | optional_controls_present | screenshot=false, record=false, sound=false, autoRotate=true, teaching=false |
| FAIL | minor | optional | optional_teaching_mode | teaching mode / single-cylinder teaching control not found (spec section 12) |
| PASS | minor | optional | optional_auto_rotate_changes | auto-rotate moves camera while stopped (diff 0.308) |
| PASS | critical | functional | no_runtime_errors | no page or console errors |
| PASS | minor | functional | korean_ui | Korean characters in DOM: 220 |
| FAIL | major | hud | hud_required_fields | missing/malformed HUD fields: firingCyl, pistonPos, pistonVel |
