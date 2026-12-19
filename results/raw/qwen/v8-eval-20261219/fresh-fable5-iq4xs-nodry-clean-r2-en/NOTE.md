# Fresh run 9 (Fable IQ4_XS, cache2048 d3, DRY off, temp 0.2, edit forbidden, clean profile) - aborted by watchdog

Ran 1,179 s (19.6 min), 33 steps / 52 tool calls. Biggest progress yet: wrote the complete project skeleton
and all 14 TS modules, tests/kinematics.test.ts, main.ts, style.css, README.md, index.html; npm install
approved esbuild; ran `npm run build; npm test`.

- Build errors in `src/controls/EngineControls.ts` (HTMLElement casts missing `.type/.min/.max/.step/.value`)
  and `src/main.ts` (missing THREE/EngineBlock/Crankshaft/Piston/ConnectingRod/ValveAssembly/Camshaft/
  CombustionEffect imports; TS2304/TS2552).
- 5/7 kinematics unit tests failed (piston axis offset 0.35 vs 0; phase/firing-order expectations).
- Steps 16-17: model rewrote FourStrokeCycle.ts/EngineKinematics.ts/EngineSimulation.ts once with fixes.
- Steps 18-32: reasoning froze on the same 1,331-char "phase convention issue" paragraph and the model
  alternated writing the exact same `FourStrokeCycle.ts` (sha a0e69791) and `EngineSimulation.ts`
  (sha 9e27816f) 8-9x each (tests were not re-run); watchdog exact-repeat threshold killed it.
- Root cause of this loop class: temp 0.2 makes reasoning/actions lock into deterministic attractors;
  Fable's model card recommends **thinking-mode sampler temp 1.0, top_p 0.95, top_k 20, min_p 0.0,
  repeat 1.0**, not the stock 0.2/top_k40/min_p0.05/repeat1.05. Tested that sampler on IQ4_XS
  Frugal cache2048 d3: seed-42 extended gate **8/8 at ~68-74 tok/s** (no speed loss).
- Run 10 launched with the model-card thinking sampler + same edit-forbidden rules prompt, clean profile.
