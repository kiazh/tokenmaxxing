# Fresh run 8 (Fable IQ4_XS, cache2048 d3, DRY disabled, clean profile, strict rules) - aborted by watchdog

Ran 558.9 s (9.3 min), 20 steps / 36 tool calls. Big progress: DRY-off eliminated the token-corruption
cascade completely. Steps 1-9 wrote ALL project configs and 14 source modules cleanly with single write calls:
package.json, tsconfig.json, vite.config.ts, index.html, src/core/{EngineKinematics,FourStrokeCycle,EngineSimulation}.ts,
src/components/{EngineBlock,Piston,ConnectingRod,Crankshaft,Camshaft,ValveAssembly}.ts,
src/controls/EngineControls.ts, src/scene/CameraController.ts, src/ui/EngineHUD.ts,
src/effects/CombustionEffect.ts; ran `npm install-scripts approve esbuild && npm install`.
- Step 10: two edits to EngineHUD.ts. First edit succeeded (`'吸기'` -> `'흡기'`). Second edit passed
  identical oldString and newString (model thought a Korean label had a typo, but generated the same Hangul
  text twice); OpenCode returned "No changes to apply: oldString and newString are identical".
- Steps 11-19: DB reasoning repeats "I'm noticing the piston label has a typo..." and resubmits the exact
  same no-op edit 10x; watchdog exact-repeat threshold killed it. The model hallucinated a Unicode/Korean
  label defect and could not stop trying to fix it with the edit tool.
- Fix for run 9: prompt forbids using the edit tool entirely (write whole file at most once only for a
  concrete build/type error), forbids post-write proofreading/Korean micro-fixes, and says never retry a
  failed tool call. Server unchanged (still DRY off).
