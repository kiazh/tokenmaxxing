# tokenmaxxing — Qwen4-35B-A3B at 250K context on a 10 GB RX 6700

Local inference of Qwen4-35B-A3B (35B MoE, 3B active) at a **250,112-token window** on an
RX 6700 (10,224 MiB), i7-11700KF, 32 GiB RAM, Windows + Vulkan — with the desktop still usable.
Everything below is measured on this box. Raw artifacts: `results/raw/qwen/`. Full history:
`docs/autonomous-log.md`, `docs/sub-8500-wall.md`.

## Current shipping configuration

| | |
|---|---|
| Model | Stock Unsloth **UD-IQ1_S** (256 experts, unpruned; shards in `E:\models-ablit\stock\`) + **SC117 P3 rank-2 LoRA** (69 MB) applied at runtime — the abliteration is a graph-level LoRA edit, not baked into the weights |
| Window | 250,112 tokens allocated |
| VRAM | ≈8,000 MiB class (7,999 MiB measured on the identical-size UD-IQ1_S file; the LoRA adds ≤69 MiB of adapter tensors) |
| KV | q4_0 target + draft (≈1.7 GiB at 250K; only 10 of 40 layers carry KV — the other 30 are gated-delta-net with fixed 71 MiB recurrent state) |
| Speculation | Embedded MTP draft (`blk.40`), depth **3** (Frugal) / 6 (Max), draft ubatch 16 |
| Sampling | Temp clamped to 0.2 server-side, thinking off by default, `--min-p 0.05 --repeat-penalty 1.05` |

Measured speeds (loaded desktop, Frugal, 250K window):

| Workload | tok/s | Notes |
|---|---:|---|
| Executable code gate (8 tasks, mean) | **80–83** | 8/8 typical at depth 3 (`results/raw/qwen/code-sg-fix-gate.tsv`) |
| From-scratch code (sustained, 400 tok) | **75–78** at d3 | Draft acceptance ~85% conditional; step ≈48 ms |
| Copy/edit-style short prompts | 85–95 | Acceptance 81–99%; short outputs |

Measured 2026-12-12 with the host-fix stack below (LoRA-on-device, sched sync-once, wave32
subgroups) on the fuse binary, desktop loaded. Earlier baseline on this file: 69.6 / 77.6.

Quality: executable gate **7/8–8/8** across runs; the historically broken palindrome task now
passes **4/4 greedy** and 4/6 at temp 0.2 (old baked model: 0/4 greedy).

## Methodology — what I did, and why it works

**1. Budget first.** At 250K tokens on 10 GB, the question is where every megabyte goes:
experts (32B params — cannot all be resident), KV (10 layers only), the 11.5 GiB PLE n-gram
table (mmap'd on CPU, ~72 bytes read per token), recurrent state (fixed). Context turned out
to be a *capacity* problem, not a bandwidth problem: decode time is nearly flat from 16K to
250K filled positions at my occupancy.

**2. moe-cache instead of whole-layer offload.** Experts stay pinned in host RAM; a 3,584 MiB
GPU cache holds the hot set; misses upload over PCIe on demand. The assign/book/fill cache
operations run **in-graph** (upstream llama.cpp PR #33963, ported to Vulkan shaders in my
fork — see `test-moe-cache-ops` 11/11). Stream-K splits long expert rows across workgroups.
The draft layer's experts are pinned on GPU so draft steps never fall to CPU. CPU share is 0:
every expert computes on the GPU.

**3. Kernel and host fixes where the profile pointed.** Decode is launch/host-bound (~1,000 tiny
dispatches/pass), so I fixed the actual cliffs:
- a bit-exact 1×N IQ1_S `mul_mat_vec_id` kernel (0 ULP vs reference, +3–4% paired);
- a 16-column tiled path fixing the 8-row Vulkan cliff (depth 8: 47.6 → 79.3 tok/s);
- a vec-id token cap for large-ubatch prefill (`GGML_VK_VEC_ID_MAX_TOKENS`; 32 measured +13% at
  verify batches ≥12, banked for long-block drafts);
- **LoRA tensors on the device buft** (`GGML_LORA_DEVICE`): the adapter inherited the streamed
  experts' host buffer type, so the scheduler re-copied 68 MB of adapter host→device *every
  graph*. Found by phase timers; fix + sync-once below measured **+17% fresh, gate 8/8**;
- **hoisted split-input synchronizes** (`GGML_SCHED_SYNC_ONCE`): one backend sync per split
  phase instead of per copied tensor (mask cleared after each split's compute submission —
  the naive version broke acceptance to 42%, caught and fixed);
- **wave32 subgroups on RDNA2** (`GGML_VK_SUBGROUP32`): driver default is wave64 where native is
  wave32; two A/Bs measured +3–9% fresh, gate +3%. (The Linux/RADV large-workgroup result,
  `GGML_VK_DMMV_LARGE`, *regresses* −10% on this Windows driver — rejected by measurement.)

**4. Speculation tuned by content, not by hope.** Acceptance is the decode ceiling: ~85% on
copy/edit code, ~62% on from-scratch code. Depth 6 harvests copy work; depth 3 wastes fewer
draft passes on novel code (+5.8% sustained, gate unchanged). Hence Frugal=d3, Max=d6.

**5. Sampling is a speed knob.** Thinking tokens draft at 20–40% acceptance vs ~85% direct —
so thinking is off by default (explicit `reasoning_effort=xhigh` still works), and temperature
is clamped server-side because the web UI otherwise overrides it to 1.0 (acceptance ~48%).

**6. Model choice by elimination, locally measured.** I downloaded and gate-tested four
same-size abliterated candidates head-to-head (palindrome probe + executable gate + sustained
speed, identical Frugal config):

| Candidate | Verdict (measured) |
|---|---|
| huihui UD-IQ1_S (former shipping) | Crude broad edit, no published metrics; palindrome greedy 0/4 |
| hletrd IQ1_S | Best published KL at tier, palindrome greedy 4/4 — but LRU fails deterministically (0/3), gate 6–7/8 |
| CHiPS UD-IQ1_S | Gate 6–7/8, palindrome still 0/4; **draft acceptance collapsed to 30%** (edited target vs stock MTP draft) — speculation net-negative, 44.6 tok/s |
| **Stock UD-IQ1_S + SC117 P3 LoRA** | **Winner:** greedy 4/4, gate 7/8+8/8, 69.6–77.6 tok/s; LoRA applies in-graph to target *and* draft, so no mismatch |

**7. Benchmark hygiene.** Settle ~10 s after load, one GPU job at a time, record desktop/VRAM
state with every number (a loaded desktop costs ~10% via WDDM demotion of host-visible
buffers), and gate with *executable* tests — a retrieval harness cannot see token-level
damage (mangled output passes retrieval, fails execution).

**Rejected with measurements** (details in `docs/sub-8500-wall.md` and `docs/methodology.md`):
grouped-expert kernel (−5%), transfer-queue fill (65.4 vs 79.2 tok/s), GPU-router and
host-Markov prefetch, `-ub 128`, draft-ub 64, SMT `-t 16`, top-4 experts, q2_0 KV, expert
pruning on the old baked model (all ≤ plain/unpruned where it mattered, gate ≤7/8),
ngram+MTP combos, TurboQuant KV (prefill collapse 42→7.3 tok/s by 5K tokens), DFlash2
(64.3 fresh < MTP), suffix-automaton drafting (55–64 < MTP wherever tested), external MTP
sidecars, DFS/EMA adaptive draft depth, Jacobi block drafting (batched draft ~3.2 ms/row,
guesses don't converge in 1–3 iterations), graphics-queue submissions on Windows (44.6),
serialized submissions (38.8), DMMV large workgroups (−10% here).

## Run it

Build (fork: [kiazh/llama.cpp](https://github.com/kiazh/llama.cpp) branch
`tokenmaxxing-overnight-20261212` — moe-cache Vulkan port, cols16, 1×N IQ1_S kernel, stream-K,
attn_mix, counters/pinning, sa_spec, LoRA-device/sync-once/wave32 host fixes):

```powershell
pwsh -File tools\build-fuse.ps1   # llama-fuse tree (preferred by the launcher)
# or: pwsh -File tools\build-qwen4-llama.ps1   # build-tree binary (fallback)
```

Model files (expected in `E:\models-ablit\stock\`):

- `Qwen4-35B-A3B-UD-IQ1_S-00001-of-00002.gguf` + `…-00002…` —
  [unsloth/Qwen4-35B-A3B-GGUF](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF) (`UD-IQ1_S/`)
- `Qwen4-35B-A3B-abliterated-P3-LoRA-r2-F16.gguf` —
  [SC117/Qwen4-35B-A3B-abliterated-UD-GGUF](https://huggingface.co/SC117/Qwen4-35B-A3B-abliterated-UD-GGUF)

Serve:

```powershell
# Desktop shortcut "Turn On Qwen Server" (host-mode), or directly:
pwsh -File tools\qwen-serve.ps1 -Frugal -Ctx 250000 -NoAdaptCtx -Bind 0.0.0.0 -ApiKey <secret>
pwsh -File tools\qwen-serve.ps1 -Lite    # 3,080 MiB cache, for a busy desktop
pwsh -File tools\qwen-serve.ps1 -Max     # 4,000 MiB cache + d6 — headless host only (8,415 MiB class)
pwsh -File tools\qwen-serve.ps1 -Frugal -ConfigOnly   # preview exact argv/env, no side effects
```

Endpoints: web UI + OpenAI-compatible API on `:8099` (loopback by default; non-loopback binds
require `-ApiKey`). Explicit `-Model <path>` / `-Lora <path>` override the defaults;
`-Lora ''` serves the stock (censored) weights.

Verify:

```powershell
pwsh -File tests\test-qwen-profile.ps1            # launcher argv contract (13 checks)
python tools\code-eval.py --tag verify --n-predict 700   # executable 8-task gate vs :8099
```

## Next levers (harvested, not yet adopted)

- **Fused gate+up+SiLU·up expert matvec** (in progress): one dispatch per expert-token pair
  instead of gate + up + GLU (1040 → 640 expert dispatches per verify graph in two-pass
  moe-cache mode). Attacks the ~19 ms verify GPU execution directly.
- **DSpark-class parallel block draft**: best published mechanism (one-pass block draft +
  Markov head + confidence gating), but no checkpoint exists for Qwen4-35B-A3B and training
  needs a 96 GB GPU. Blocked on checkpoint, not on runtime (merged upstream).
- **Command-buffer replay / record decision cache**: backend record is ~5.3 ms/graph
  (fusion checks 1.4 ms cacheable today; full replay is the larger build).
- **GSQ-RCO quality-first build** (ISTA-DASLab allocation + baked edit, e.g. Abiray uncensored
  IQ2_S): better fidelity at ~55–65 tok/s class. Only if quality ever outranks speed.
- **Clean-desktop runs** (host-mode): +10–13% from removing VRAM pressure — operator-run.

Full harvest record — every external method, what it measured, which of my constraints it
touches, and my measured verdict: `docs/methodology.md`. The 150 tok/s arithmetic (why
single-stream 150 needs ~6 accepted tokens per ≤40 ms step, and what each lever buys):
`docs/cap-proof-2026-12-12.md`.

## Repo map

- `tools/qwen-serve.ps1` — shipping launcher (Frugal/Lite/Max, temp clamp, force-no-thinking)
- `tools/code-eval.py` — executable 8-task gate (the quality bar)
- `tools/qwen-serve-budget.ps1`, `tools/qwen-ctx.ps1` — opt-in budget presets, slot save/restore
- `tests/test-qwen-profile.ps1` — launcher contract tests
- `docs/autonomous-log.md` — dated measurement log (every claim above traces to an entry + TSV)
- `docs/methodology.md` — harvest record: every external method tried, mechanism, local verdict
- `docs/cap-proof-2026-12-12.md` — measured step decomposition vs the 150 tok/s target
- `docs/sub-8500-wall.md` — full wall-by-wall measurement history (older archive in `docs/`)

## Credits

Qwen team (model, Apache-2.0) · Unsloth (UD quants) · SC117 (P3 abliteration LoRA) ·
ggml-org llama.cpp (upstream moe-cache PR #33963; Vulkan backend) · sigmaSd (fuse fusions) ·
Baseten (sa_spec, Apache-2.0). Fork changes: [kiazh/llama.cpp](https://github.com/kiazh/llama.cpp)
branch `tokenmaxxing-overnight-20261212`.
