# Fresh run 7 (Fable IQ4_XS, cache2048 d3, DRY 0.8/16384, clean OpenCode profile, strict rules) - aborted by step cap

Ran 4,530 s (75.5 min), 361 assistant steps / 365 tool calls, output 73,423 tokens (max 2,223/step).
Watchdog killed at the 360-step cap; workspace had only config files, index.html, src/styles.css,
scripts/fix-css.mjs, probe.txt, tmp.txt - no app modules, no tests, no report.

Failure cascade:
- Steps 1-4 normal: read SPEC, `node -v; npm -v`, wrote package.json/tsconfig/vite.config/vitest.config,
  src/styles.css (2980 chars), index.html.
- Step 5: attempted `edit src/styles.css` with hallucinated oldString `var(--bordeder)` ->
  edit failed ("Could not find oldString").
- Steps 6-9: read/grep the CSS line correctly (`border: 1px solid var(--border)`), but OpenCode DB
  reasoning shows the model could not reproduce the token `border`: it cycled through `var(--boreder)`,
  `var(--bordeder)`, `var(--boarder)`, `var(--berdoreder)` while claiming the tool output was garbled.
  It then used a shell regex `-replace 'var\(--[a-z]+\)','$1'` which wrote literal `$1` and a bogus
  `256` into CSS, saw the corruption, and concluded "the harness is corrupting certain tokens".
- Steps 17-26: Node/PowerShell repair attempts, wrote probe.txt, rewrote styles.css twice; still claimed
  "CSS generation keeps corrupting border/px tokens".
- Steps 27-360: wrote `scripts/fix-css.mjs` sample-by-sample using String.fromCharCode "to avoid token
  corruption" and repeated the same file write 333 times ("One more pass", "Another pass", ...).
  Watchdog exact-arg max_tool=10 did not fire because each write content differed slightly; step cap killed it.
- **Root cause found (major):** DRY with `dry_penalty_last_n=16384` penalizes n-grams that appear in the
  recent prompt/context, so when the model tries to quote or reproduce code/text from the context
  (`var(--border)`, `border`, `px`, `$` variables), DRY suppresses those exact tokens and forces garbled
  variants. The model then blames the harness and loops trying to repair phantom corruption. This also
  explains earlier Q3 run5b `$`/template-literal paranoia under DRY16k. DRY is good for free-form
  reasoning loops but harmful for coding agents that must copy exact text from context.
- Fixes for run 8: DRY disabled (server defaults temp0.2/top-k40/top-p0.95/min-p0.05/repeat1.05),
  IQ4_XS Frugal cache2048 + DFlash2 d3 + no-pin, clean profile, strict rules prompt, watchdog adds
  same-path loop detection (>=12) and 480-step cap.
