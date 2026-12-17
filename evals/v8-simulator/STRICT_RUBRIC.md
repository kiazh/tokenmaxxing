# Strict V8 eval diagnostics rubric

`grade.mjs` / `rubric.md` / `SPEC.md` are the **frozen functional contract** and
stay unchanged for historical comparability. `strict-grade.mjs` is a companion
diagnostics grader that answers the question the frozen checklist cannot:
*what is actually wrong with the model's output?*

> **v3 reference-tier grader:** after the operator flagged the v2 bar as too
> lenient and supplied the reference-tier artifact/source, a new
> `strict-grade-v3.mjs` (45 checks, calibrated to `aydintb/v8-engine@90d8262`
> and the target screenshot) was added. See `STRICT_V3_RUBRIC.md`. v2 remains
> the functional-diagnostics rubric below; frozen `grade.mjs` is unchanged.

It drives the app in headless Chrome (SwiftShader) at 1280x720 and 1920x1080,
instruments WebGL draw calls/primitives and canvas export APIs, measures
motion-only pixel diffs in the central engine region (side panels and top HUD
excluded), and compares visual statistics against the reference video frame
`reference-video/reference-21.1s.png`. It does **not** replace the frozen
grader as the contract gate; run both.

Usage:

```powershell
node evals/v8-simulator/strict-grade.mjs `
  --dir 'C:\v8-eval\run-qwen4-20261216' `
  --base-url 'http://127.0.0.1:8151/' `
  --out 'evals/v8-simulator/runs/20261216-qwen4-iq1s-final-strict'
# without --base-url it builds, typechecks, tests, starts vite preview and grades
```

Outputs: `strict-grade.json` (full measurements), `strict-report.md`
(failure-first summary + all checks), `screenshots/` (default, stopped,
exploded, x-ray, section, focus, layouts). Console prints a compact failure
list.

## Severity and verdict

- `critical` weight 5: broken runtime, no default animation, start/stop
  failure, wrong firing order, wrong cam speed, missing manual crank behaviour,
  HUD angle not applied.
- `major` weight 2: visual-fidelity failures vs reference, layout failures,
  piston HUD stale, toggle effects/restores, RPM/slow-motion scaling, HUD
  fields, tests failing.
- `minor` weight 1: optional extensions, teaching mode, 720p below-fold
  controls, draw-call budget.

Verdict is `FAIL (critical)` if any critical check fails, `FAIL (major)` if any
major check fails, `PASS (minor issues)` otherwise. Weighted score is printed
for trend tracking, never as a "perfect" claim.

## Checks

### Functional / source (hard gate)

- build, typecheck, model-authored tests (clearly labelled as not independent).
- 14 required component modules present; slider-crank sqrt + 720 cycle; firing
  order evidence; cam = crank/2 evidence; geometric clipping evidence (Section
  cannot be just hiding); PBR + shadows; optional feature evidence; teaching
  mode evidence.
- WebGL canvas present/sized; zero page/console errors; >=20 Korean chars.

### Default-load behaviour (no interaction)

`default_autoplay_visible` — takes screenshots at t0 and t+1.4 s without
touching any control, and requires **both** engine-region `meanAbs >= 0.3`,
`changedFrac >= 0.008`, and a HUD crank-angle change > 0.5°. This catches the
original 0 RPM / frozen default that the frozen grader missed.

### Motion-control semantics

- `stop_freezes_engine`: after Stop, 800 ms apart frames must have engine-region
  `meanAbs <= 0.15`, `changedFrac <= 0.003`, HUD crank stable <= 0.2°.
- `start_resumes_motion`: after Start, >= 0.3 meanAbs, >= 0.8% pixels changed,
  crank advances.
- `rpm_speed_scaling`: measure HUD crank unwrapped speed at 500 and 1500 RPM
  (slow-motion 0.1x): high speed must be > 1.6x low and > 80 deg/s; HUD RPM
  must show 500±120 / 1500±200.
- `slowmo_speed_ratio`: at 100 RPM, 1x crank speed must exceed 0.1x by > 3x
  (expected ~10x).
- `manual_crank_slider_works`: while stopped, setting 90/450° must put HUD at
  90/450±2° and visibly change the render (meanAbs >= 0.3).
- `step_one_degree_works`: 1-degree Step must advance the HUD crank by ~+1°.

### HUD / mechanics consistency

Samples the crank slider at 45, 135, ..., 675° while stopped:

- `hud_manual_angle_applied`: every sample matches the requested angle ±2°.
- `hud_firing_order_sequence`: sampled "current firing cylinder" must visit all
  8 cylinders in a cyclic rotation of **1-8-4-3-6-5-7-2**.
- `hud_cam_half_speed`: cam angle must satisfy `cam = ±crank/2 + const (mod
  360)` across all 8 samples with max residual <= 3°.
- `hud_piston_fields_live`: piston position must vary > 5 mm across the 8
  samples and velocity must be numeric in every sample. (Catches the current
  repaired app where HUD piston fields stay frozen while stopped/manual crank.)
- `hud_cylinder_diagram_8`: 8 state tiles numbered 1-8; `hud_diagram_updates`:
  tile text changes between 45° and 315°; `hud_stroke_states_distinct`: all
  four stroke words present; `hud_left_panel_updates`: left panel pixels change.
- `hud_required_fields`: parseable RPM/crank/cam/firing cylinder/order/piston
  position/velocity + 8 tiles.

### Paused visual toggles (engine stopped, deterministic diffs)

- `exploded_effect_visible` (meanAbs >= 0.8, >=1.5% px) and
  `exploded_restores_cleanly` (residual <= max(0.8, 14% of effect)).
- `xray_effect_visible` (meanAbs >= 0.6, >=1.2% px).
- `section_effect_visible` (meanAbs >= 0.4, >=0.8% px).
- `opacity_slider_changes_visual` (diff >= 0.15 for 0.2 vs 0.9).
- `visibility_toggles_present` 8/8 component toggles found;
  `visibility_toggles_effect` >= 7/8 produce visible canvas change (diff >=
  0.03 or >= 0.03% px).
- `cylinder_focus_works`: selecting cylinder 3 changes render diff >= 0.25.
- `camera_presets_work`: >= 3 camera presets each change view diff >= 0.15.

### Visual fidelity vs reference frame

The central 44% width crop is area-averaged to a fixed 480x480 grid for both
our 1280x720 initial screenshot and `reference-21.1s.png`, so edge density is
resolution-independent.

| Check | Threshold (current live reference values) |
|---|---|
| `visual_brightness_metal` | meanLum >= 78% of ref (52.03 → 40.6) **and** silverFrac >= 62% of ref (0.2487 → 0.154) |
| `visual_detail_density` | edgeDensity >= 72% of ref (0.1216 → 0.0876) |
| `visual_engine_framing` | coverage >= 0.42 (ref 0.528) and abs(centerOffsetX) <= 0.16 |
| `visual_not_too_dark` (minor) | darkFrac <= ref + 0.18 (0.35 → 0.53) |
| `webgl_geometry_detail` (major) | >= 50,000 primitives/frame (detail proxy) |
| `webgl_draw_call_budget` (minor) | <= 800 draw calls/frame |

### Layout

- `ui_primary_controls_visible_720p`: start/stop/RPM/slow-mo/crank/exploded/
  x-ray/section must all be within the 1280x720 viewport above the fold.
- `ui_panel_width_budget`: side panels must occupy <= 45% of viewport width
  (reference ~37%). Current app 52.5% at 1280x720.
- `ui_no_clipped_controls_1080p` (major) / `ui_no_clipped_controls_720p`
  (minor): count interactives outside the viewport or below a scroll fold.

### Optional extensions

- `optional_controls_present`: screenshot, record, sound, auto-rotate found;
  `optional_teaching_mode`: teaching/single-cylinder control found.
- `optional_auto_rotate_changes`: camera moves while stopped (diff >= 0.15).
- `optional_sound_responds`: click triggers AudioContext create/resume/suspend/
  oscillator or a UI state change.
- `optional_recording_responds`: click changes record state/button.
- `optional_screenshot_responds`: click triggers canvas `toDataURL`/`toBlob`
  or a download event.

## v2 hardening (70 checks)

After Run 4 and the Run 5 screenshots showed a functioning UI around a tiny
vertical "tower" engine, the strict grader gained nine stricter checks and
tighter thresholds:

- `visual_engine_extent` (major): engine bright-core bounding box (lum > 50,
  ignoring faint floor-grid lines) must span >= 62% width / >= 52% height of
  the central crop with aspect >= 0.60 (reference bright bbox 99% / 79%, aspect
  1.25). A narrow tower (Run 5: 50% x 58%, aspect 0.86) fails even if the UI is
  complete.
- `visual_brightness_metal` tightened to meanLum >= 80% of ref, silverFrac >=
  60% of ref, brightFrac >= 55% of ref; `visual_detail_density` >= 78% of ref;
  `visual_engine_framing` coverage >= 45%, |centerX| <= 0.12, |centerY| <= 0.30;
  `visual_not_too_dark` darkFrac <= ref + 0.12 (upgraded to major).
- `default_view_exposes_internals` (major): without changing opacity, at least
  5/6 internal components (pistons/rods/crankshaft/camshaft/valves/combustion)
  must visibly change the render when toggled. An opaque default block hiding
  everything fails.
- `cylinder_head_toggle_independent` (major): the cylinder-head visibility
  toggle's pixel effect must differ from the whole-block toggle; identical
  effects flag "head toggle hides the whole block".
- `camera_full_view_frames_engine` (major): clicking the full/overview camera
  preset must produce coverage >= 42%, bright-core bbox >= 60% width / >= 50%
  height, |centerX| <= 0.12.
- `hud_firing_cylinder_live` (major): four samples while running must show a
  numeric firing cylinder in >= 3 (fails the ±5° window indicator showing `-`).
- `control_rpm_range_0_8000` and `control_crank_range_0_720` (major): range
  input min/max must match spec.
- `kinematics_curve_consistent` (critical): 24 samples at 30° steps across
  720°; for every cylinder (or the single HUD field fallback) position range
  must be 10-200 mm, the 360° repeat error <= max(5 mm, 12% of range), and the
  correlation between the centered position derivative and the displayed
  velocity must be >= 0.80 in absolute value.
- `hud_cycle_all_strokes` (major): every cylinder must visit all four stroke
  categories (intake/compression/power/exhaust) across the 720° samples.

Motion tests now also avoid revolution-period aliasing (e.g. 1200 RPM at 1x =
50 ms/rev; 600/800 ms waits are exact multiples and snap back to the same
crank phase) and handle single-button Start/Stop toggles, record/staged button
name collisions, mixed Korean/English labels (`camshaft 각도`, `1번 흡입`),
and per-cylinder HUD telemetry rows.

Run 7 parser/state follow-ups (no thresholds changed): firing labels may
contain `firing`; piston labels may carry `(#1)` suffix/punctuation; cylinder
tiles may be `#1`; power stroke may be `연소/동력`; Section may be a `<select>`
with off/non-off options; `섀션` accepted as a section synonym; rods label/id;
teaching `<select>` with cylinder options; cam half-speed unwraps a 0–360 HUD
crank relation (HUD wrap still fails `hud_manual_angle_applied`); full-view
camera wait 2.2 s. Also fixed test-ordering/state artifacts found on the
refined build: `layoutInPage` detects static grid/flex side panels (not only
fixed/absolute overlays, so CSS-grid panels are measured at their real width);
`exploded_restores_cleanly` clicks the same control by id/index for restore
instead of picking a different "분해 애니메이션" button; default-view visibility
runs before X-ray/opacity tests mutate state; opacity slider handles both
0..1 and 0..100 ranges and restores its original value; `stop_freezes_engine`
waits until transient toast overlays are hidden before diffing; restores save
`08b-exploded-restored.png` for diagnostics. Run 8 follow-ups (no threshold
changes): combined Start/Stop toggle buttons such as `시작 / 정지` are
recognized (same button used to stop then start; pure Start button only used
for ensure-running); mixed labels `캠 shaft 각도` / `현재 firing cylinder`;
compact per-cylinder piston rows `#1: pos 117.2 mm / vel -4984.3 mm/s`; `캠
shaft` visibility toggle matching. Pre-fix strict output is archived under
`strict-preparser/`. Run 9 follow-ups (no threshold changes): `findRange`
prefers control name / previous-sibling label over whole-section parent text
(RPM vs crank-slider disambiguation); `waitRpmSettled` waits up to 15 s for
ramping-RPM implementations before HUD/speed sampling; visibility accepts
`실린드 헤드`; camera labels accept standalone `전체`/`전면`/`크랭크`; primary
start/stop accepts one toggle button. Re-grade: Run 8 unchanged 58/71 (0.867),
Run 9 53/70 (0.791).

## Findings on the current repaired artifact (55/55 frozen grade)

`runs/20261216-qwen4-iq1s-final-strict/` — **51/61 checks pass, 0 critical,
6 major fail, 4 minor fail, weighted score 0.890, verdict FAIL (major)**:

- Visual: meanLum 35.24 vs 52.03 (68%), silverFrac 0.1018 vs 0.2487 (41%),
  edge density 0.0827 vs 0.1216 (68%), engine coverage 33.3% vs 52.8%, dark
  pixels 62.7% vs 35.0%. The engine is darker, smaller, and less detailed than
  the reference; metallic highlight area is ~2.4x smaller.
- Layout: side panels take 52.5% width at 1280x720; Exploded/X-ray/Section and
  13 other controls are below the fold (scroll required) at 720p.
- HUD bug: while stopped/manual crank at 45..675°, HUD piston position stays
  **175.6 mm** and velocity **4.2 mm/s** for all samples (should follow the
  kinematic state; velocity should be 0 when stopped or reflect slow-motion).
- Missing teaching mode (spec §12 extension).
- Passing: default autoplay, stop freeze, start resume, RPM scaling 2.99x,
  slow-motion ratio 8.4x, manual crank/step, firing order 1-8-4-3-6-5-7-2,
  cam half-speed residual 0.00°, 8 cylinder tiles/update, exploded/X-ray/
  Section effects + exploded restore, 8/8 toggles (7/8 visible), focus,
  6/6 camera presets, sound/record/screenshot export, zero runtime errors.
