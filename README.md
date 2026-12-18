# tokenmaxxing - Qwen4-35B-A3B at 250K context on a 10 GB RX 6700

## Abstract

I serve Qwen4-35B-A3B (35B MoE, 3B active) with a 250,112-token window on a single
RX 6700 (10,224 MiB) under Windows/Vulkan, with the desktop remaining usable.
**The default Frugal profile measured 107.5 tok/s for code (700-token natural
run) and 75.6-76.5 tok/s for prose at temperature 0.2 on the final build.**
On a 12-seed extended executable code gate the default averaged **7.00/8**,
against 6.33/8 for uniform top-3 and 7.25/8 for full-8 routing; repeatable
8/8 has not been established (one 8/8 in those 12 seeds).

Frugal uses calibrated top-3 expert routing except layers 10-19, which keep
full-8 routing, plus the DFlash2 `attn_mix` drafter, conditional sampler
cloning, and a dense penalty-count lookup. I measured code at draft depth 3
and prose at per-request depth 2 in the [final natural-run probe](results/raw/qwen/final-natural-probe-20261216.tsv).
The window was allocated for these short-prompt probes. On a **rebuilt
249K slot** for the final profile, filled-context decode measured **90.7
tok/s** on two repeats of one RingBuffer prompt; retrieval was mixed (single
needles 7/9, failing at the earliest two positions). Raw artifacts are in
[`results/raw/qwen/`](results/raw/qwen/), with dated evidence in
[`docs/autonomous-log.md`](docs/autonomous-log.md).

## 1. Results

Table 1 separates the main Frugal results from the full-expert reference.
Decode rates exclude prompt processing; the code gate is a separate set of
eight executable tasks.

| Workload | tok/s | Draft acceptance | Method (how the result is achieved) |
|---|---:|---|---|
| **Frugal code (main)** | **107.5** | 77.6% | 700 generated tokens (natural stop at budget), seed 42, depth 3, temperature 0.2; hybrid routing + dense sampler |
| **Frugal prose (main)** | **75.6** (story, temp 0.2); **76.5** (essay, temp 0.2); **73.2** (story, temp 0) | 47.3% / 48.3% / 43.6% | Lighthouse story 182 tokens, coastal essay 400 tokens, greedy story 207 tokens; per-request depth 2, seed 42 |
| Executable code gate (main) | **7.00/8 mean** across 12 fixed seeds (84/96) | — | Extended suite: palindrome 2/12, LRU 10/12, Roman numerals 12/12, other five 12/12. Uniform top-3 6.33/8; full-8 7.25/8. Repeatable 8/8 not established (one 8/8). |
| Prose peak (alternate draft, one prompt, historical) | **89.1** | 56.7% | `hc_mean` at top-3 depth 3, temperature 0 on one prompt; code fell to 97.0 tok/s and one probe stalled; not re-measured on the final build |
| Full-expert reference (`-TopR 0`) | **86.6** code; **57.0** story; **60.3** essay | 75.7% code / 38.3% story / 43.5% essay | Same-session conditional-clone binary, temperature 0.2, depth 3 code / 2 prose; gate 7.25/8 |
| Decode @249K filled (final hybrid) | **90.7 mean** (88.9 / 92.6) on prior slot; **89.7** on canonical raw-prefix slot | 334/493; 335/490 | qa3 500-token RingBuffer prompt, depth 3, temp 0.2, seed 7. Historical 90.7 used the chat-prefix slot (249,445 tokens, 1,580 replay tokens, 2 repeats); canonical slot holds 249,434 tokens and replayed 51 tokens for this check. Historical full-expert row-list was 77.4-78.7 (dense-mask 72.2-73.1). |
| Prefill | **~675–770 tok/s flat**; 32.9K in 43 s; final cold fill **249,438 tokens in 318.6 s (783 tok/s avg)** | — | QSA kv_rows prefill + PLE conv direct |
| TTFT after restart @249K | **1.12-1.39 s slot restore + 0.51-0.71 s replay (33-51 tokens)** | - | Canonical `slots/deep249k.bin` rebuilt from the raw prompt prefix (249,434 tokens, 2,043,487,056 bytes): test restore 1.34-1.39 s, live 1.12-1.18 s; batched host-memory slot load/write cut restore from 6.08-6.22 s and save from 4.95 s to 2.12 s; recent-1860 = 13033 and qa3 passed after restore. Chat-prefix slot archived as `deep249k-chatprefix-20261216.bin`, older slot as `deep249k-oldstack-20261213.bin`. Configuration-locked to final stack. |
| Quality gate (recorded answers / fixtures) | 16K QA **10/10** at top_k 1024 and 2048 after scorer correction (recorded answers); 100K multi-needle 3/3; 249K adversarial needles 1/3 at 512 and 1024 on one older fixture | — | `qa-topk1024.tsv`, `qa-topk2048.tsv`, `needle-qa.tsv`; final hybrid 16K QA not re-run |
| Deep retrieval @249K (final hybrid, rebuilt slot) | Single needles **7/9** (fail at ~3% and ~10%; pass 20%-98%); recent `dequeue_1860` = 13033 pass; combined 10/50/90 lists all three correct values (1343, 6663, 11983) but ignores comma-only format and truncates at 192 tokens; explicit "not another module's definition" wording recovered 190=1343, and a quote prompt returned 57's signature with limit=412 | — | Code-library fixture; `deep-final-20261216.tsv`, `deep-followup-20261216.tsv`, `deep-query-20261216.tsv` |

Table 2 is the historical decode-step decomposition on the full-expert reference
(fresh code prompt, depth 3, 4-row verify), measured with env-gated host timers
(`GGML_SPEC_TIMING`, `GGML_SRV_TIMING`). It predates the final sampler fixes.

| Phase | ms/step |
|---|---:|
| target process (record + submit) | 8.2 |
| target verify GPU wait (`tgt_sync`) | 27.2 |
| accept / rollback | 4.7 |
| draft pass (block decode + lattice sample) | 4.5 — decode 1.2, sample 3.3 |
| process hook (target features for the drafter) | 0.4 |
| **Total** | **39.0** |

The same step produces 3.27 tokens on code (75.6% acceptance) and 1.96 on prose
(31.9%), so 83.7 code tok/s = 3.27/39.0 ms and 54.4 prose tok/s = 1.96/35.7 ms.
Verify compute, not host record, is the largest reported term. Note that the
listed subphase timers use overlapping scopes (top-level timers sum to more
than elapsed); they are attribution evidence, not a closed budget.

On the final sampler path, conditional cloning removed the 0.47 ms clone and
dense penalty counts cut the top-3 accept/sample phase from 2.6-2.8 ms to
1.0-1.1 ms per step in a same-binary A/B (`dense-penalty-frugal-ab.tsv`).
The final hybrid step was not re-decomposed.

Table 3 gives the historical full-expert draft-depth sweep (temp 0.2, 400-token cap).

| `--spec-draft-n-max` | code tok/s | prose tok/s | code mean len | prose mean len |
|---:|---:|---:|---:|---:|
| 1 | 66.3 | 54.6 | 1.87 | 1.90 |
| 2 | 79.7 | **60.9** | 2.66 | 1.91 |
| 3 (reference) | **83.7** | 54.4 | 3.27 | 1.96 |

Rows 1→4 add only ~1.5 ms (the 4th verify row is nearly free on code and ~11%
of the step on prose), but verify cost turns superlinear past 8 rows on
streamed experts: ~83.7 ms/step at 8 rows (70.0 tok/s, mean len 5.87) and
~168 ms/step at 16 rows (25.1 tok/s, mean len 4.23) — `wideblock-verify-20261215.tsv`.
Prose is acceptance-bound, not depth-bound; depth 2 is the right per-request
setting for prose-only use (`"speculative_n_max": 2`, no restart).

## 2. Shipping configuration

| Item | Value |
|---|---|
| Model | Stock Unsloth **UD-IQ1_S** (256 experts, unpruned; `E:\models-ablit\stock\`) + **SC117 P3 rank-2 LoRA** applied in-graph at runtime |
| Window | 250,112 tokens allocated |
| VRAM | ≈8,000 MiB (Frugal); Max profile (4,000 MiB cache + depth 6) ≈8,415 MiB, headless host only |
| KV | q4_0 target + draft (≈1.7 GiB at 250K; only 10 of 40 layers carry KV — the other 30 are gated-delta-net with fixed 71 MiB recurrent state) |
| Experts | moe-cache 3,072 MiB GPU cache over host experts; Frugal/Lite default keeps layers **10-19 full-8** and routes calibrated **top-3** elsewhere (`-MoeLayerTopR '10-19:8'`; `-MoeLayerTopR ''` = uniform top-3; `-TopR 0` = full-8, §3.2b); draft layer (`blk.40`) experts GPU-resident; CPU share 0. `tools/moe-pin.txt` is still passed, but in-graph lookup ignores it (enforcing it cost ~10% and was reverted) |
| Speculation | **DFlash2** drafter (`attn_mix` tap, Q8_0 431 MiB, depth **3** Frugal; depth **2** for prose-only use); historical full-expert mean accepted length **3.27 code / 1.96 prose**, varies by prompt/run; MTP fallback via `-SpecType draft-mtp` |
| Indexer | `indexer.top_k=1024` (Frugal/Lite): flips flash-attention dense→sparse above ~16K filled; recorded 16K QA 10/10 at 1024 and 2048 after scorer correction; fused gather+score indexer (exact scores, −93% indexer traffic at 250K) |
| Sampling | Temperature clamped to 0.2 server-side, thinking off by default, `--min-p 0.05 --repeat-penalty 1.05`; dense penalty-count mirror in the CPU sampler (`GGML_SMPL_NO_PEN_DENSE=1` restores the map path) |
| Binary | [kiazh/llama.cpp](https://github.com/kiazh/llama.cpp) `tokenmaxxing-overnight-20261212` at `5a335f305` (in `llama-fuse/`), incl. command-buffer capture/replay (PR #34011 port), QSA kv_rows prefill + decode row lists, LoRA-tail/GDN/PLE/WO epilogue fusions, two-segment SSM conv custom op, fused gather+score indexer, slot-restore LoRA fix, checkpoint thinning (PR #34101 port), conditional sampler clone (`b472516e4`), dense penalty counts (`19e9679cc`), batched slot restore (`4b9f7e346`), batched slot save (`f984d0e20`), fast penalty apply (`5a335f305`), env-gated phase timers and FA tuning trace |

Baseline at session start on the same file: 69.6 fresh, 77.6 gate (MTP stack).
The 150 tok/s single-stream target is not met; Section 7 discusses the remaining terms.

## 3. Method

### 3.1 Memory budget at 250K

At 250K on 10 GB, residency is allocated deliberately: experts (32B params)
cannot all be resident, so they stream (§3.2); KV occupies ≈1.7 GiB because
only 10 of 40 layers are attention layers; the PLE n-gram table is mmap'd on
CPU (~72 bytes/token); gated-delta-net layers carry fixed 71 MiB recurrent
state. Context is therefore a capacity problem more than a pure bandwidth
problem: the final hybrid measured 90.7 tok/s at 249K filled on the qa3
prompt (§3.3), with the raw-prefix rebuilt slot restoring in 1.12-1.39 s plus ~0.5-0.7 s replay.

### 3.2 Expert streaming (moe-cache)

Experts remain pinned in host RAM. A 3,584 MiB GPU cache (3,072 MiB in the
Frugal arithmetic with the draft resident) holds the hot set; misses upload
on demand. Assign/book/fill run **in-graph** (upstream PR #33963 ported to
Vulkan in my fork): +20% vs the host-lookup path (66.5 vs 55.3 fresh A/B).
The launcher still passes `tools/moe-pin.txt`, but the in-graph slot assign
does not apply those static pins: an earlier +6–11% claim came from the
host-lookup path. Enforcing the stale top-48 set in-graph measured 78.4/75.9
vs 86.3/86.9 tok/s without it and was reverted. Stream-K splits long expert
rows. CPU share is 0 — every expert computes on the GPU.

### 3.2b Expert-count reduction and the layer-10-19 exception

Routing fewer experts per token cuts expert reads and verify compute. With
norm calibration (upstream #34752, `--moe-norm-cal`), top-r routed weights
are scaled by top-r/top-8 probability mass (Watch Your Norms Eq. 4). I
first shipped uniform top-3 across all target layers, then tested it against
full-8 on the same binary with fixed seeds 51-62 on the extended executable
suite (temperature 0.2, thinking off; each answer runs under a subprocess
timeout). Uniform top-3 averaged **6.33/8** vs full-8 **7.25/8**. Across 96
paired task runs top-3 won **0** and lost **11**: Roman numerals 6/12 vs
12/12, LRU 10/12 vs 12/12, palindrome 0/12 vs 3/12; the other five tasks
passed 12/12 in both arms. The earlier "parity" and "zero marginal loss"
wording is retracted for this suite: uniform top-3 costs measurable code
quality. Removing norm calibration is worse, not better: uniform no-cal
top-3 failed 0/11 sensitivity checks and was slower (94.5 tok/s) in the
screen. The historical per-task ladder at the bottom of this table remains
the record of how top-r was first chosen, but its single-run 7/8 gate
columns did not resolve this difference.

A per-layer screen (`LLAMA_MOE_TOP_R`) kept full-8 in one 10-layer target
block at a time. Layers 10-19 recovered **9/11** selected failure checks,
vs 6-7/11 for each other single 10-layer block. Confirmation on all 12
seeds and all eight tasks gave **7.00/8** for layers 10-19 full-8 with
calibrated top-3 elsewhere: palindrome 2/12, LRU 10/12, Roman numerals
12/12, other five 12/12. I therefore ship this hybrid as the Frugal/Lite
default (`-TopR 3` + `LLAMA_MOE_TOP_R=10-19:8`, `-MoeLayerTopR '10-19:8'`);
`-MoeLayerTopR ''` gives uniform top-3, `-TopR 0` gives full-8, and Max
stays full-8 unless overridden.

| Routing | Gate mean (12 seeds) | Code tok/s | Story / essay tok/s | Verdict |
|---|---:|---:|---:|---|
| Calibrated top-3 + layers 10-19 full-8 | **7.00/8** | **100.4** (180-token probe) | **71.2-71.9 / 72.4-72.5** | **Frugal/Lite default** |
| Uniform calibrated top-3 | 6.33/8 | 110.5 | 72.6 / 70.5 | Faster; measurable quality cost |
| Full-8 (`-TopR 0`) | 7.25/8 | 86.6 | 57.0 / 60.3 | Quality reference |
| Uniform no-cal top-3 | 0/11 screen | 94.5 (500 tokens) | 69.6 / 82.6 | Rejected: calibration load-bearing |

These routing rows were measured on the conditional-clone binary before the
dense sampler; probe output lengths differ with routing. The dense penalty
lookup later improved all arms output-identically (+5.9-8.8%), and the final
live hybrid measured 107.5 code / 75.6-76.5 prose tok/s (§3.6, Table 1).
Other screens at 11 checks each: top-4 calibrated 9/11 (99.4 code on 500
tokens), top-5 8/11; layers 10-19 at r4/r5/r6 passed 8/11, 8/11, 6/11;
layers 10-14 full-8 7/11; layers 15-19 full-8 9/11. The full 10-19 block
has the only completed 12-seed confirmation among the hybrid candidates.
Artifacts: `routing-extended-summary-20261216.tsv`,
`layer-screen-20261216.tsv`, `screen2-20261216.tsv`, and the per-seed gate TSVs.

Historical ladder (uniform r, conditional-clone binary, single-run gate):
r8 86.6 code / 56.6-64.7 prose, 7/8; r6 85.4, 57.5/61.4, 7/8; r4 98.4,
68.6/68.8, 7/8; r3 108.1-108.5, 70.3/79.1, 7/8; r2 123.9, 85.2/83.7, 4/8
(rejected: balanced/LRU/Roman break). The `hc_mean` draft tap at r3 peaked at
89.1 prose on one prompt (depth 3, temp 0; temp 0.1 collapsed it to 64.9),
with code at 97.0 and one server wedge; `attn_mix` remains the default.

### 3.3 Attention, KV, and the QSA indexer

KV is q4_0 for target and draft. Prefill uses QSA kv_rows (per-token gathered
rows) plus a direct PLE conv port: prefill is linear, and on the final
hybrid the cold fill of 249,438 tokens took 318.6 s (783 tok/s avg),
replacing the older ~675 tok/s / 370 s reference. Above ~16K filled
positions, `indexer.top_k=1024` flips flash-attention from dense to sparse;
a fused gather+score indexer computes exact scores with −93% of the dense
indexer traffic at 250K. On the final hybrid, decode at 249K filled measured
**88.89/92.55 tok/s (mean 90.72)** over two repeats of the qa3 500-token
prompt (depth 3, temp 0.2, seed 7, draft 334/493). On the older full-expert
configuration, row-list decode measured 77.43/78.65 vs dense-mask 72.22/73.14
on the same prompt; the final hybrid's dense-mask-off arm was not re-run.

### 3.4 Speculative decoding (DFlash2)

The embedded MTP head drafts one token per pass. I instead ship a trained
**DFlash2** block drafter (395M, 5 layers, Q8_0 431 MiB) that drafts the
whole block in one forward from the `attn_mix` target tap (PR #33695 port);
the target verifies the block. At adoption (depth 3, shipping binary):
fresh 79 → 90 tok/s, gate ~82 → ~101, prose ~50 → ~61,
occupancy@21K ~51 → ~58. The tap matters: `attn_mix` beats the stock
`hc_mean` tap on code; `hc_mean` is better on prose at depth 2.
Per-sequence adaptive depth (`GGML_SPEC_ADAPTIVE=1`, EMA of tokens/step,
drop the deepest slot when it stops paying) measured neutral
(code 83.2, prose 55.9 vs fixed depth 3) and is opt-in, off by default:
switching depth mid-request lowered prose acceptance (mean len 1.77 vs 1.91
at fixed depth 2). No DSpark checkpoint exists for this model (checked
HF/GitHub 2026-12-12); an EAGLE-3 checkpoint exists for other bases and
projects below DFlash2 here (see `docs/methodology.md`).

### 3.5 Prefill and checkpoint restore

Cold prefill is linear (§3.3). For fast first response at 249K filled, a
prebuilt checkpoint (`slots/deep249k.bin`, 2.04 GB / 2,043,487,056 bytes)
rebuilt on the final hybrid stack now holds 249,434 tokens and restores in
**1.12-1.18 s live** (`slot-restore-live-20261216.tsv`) and **1.34-1.39 s**
on the test server (`rawslot-status.json`). Before the restore optimization
it took 6.08-6.22 s across 17 restores; profiling showed 5.7 s in per-read
file I/O and only 0.27 s in Vulkan tensor writes across 181 tensors.
`state_seq_load_file` now reads the payload once into a host buffer and
applies it via `llama_io_read_host`, which batches tensor writes with
`ggml_backend_tensor_set_n` (fork `4b9f7e346`); `state_seq_save_file`
mirrors this with `llama_io_write_host`, cutting save from **4.95 s
(4,946 ms) to 2.12 s (2,124 ms)** on the canonical slot (fork `f984d0e20`).
Direct unbuffered I/O was tested and rejected at 153 s. I rebuilt the
canonical slot from the raw prompt prefix without a chat tail so its newest
checkpoint falls on the reusable prefix boundary: requests now replay only
**33-51 tokens in 0.51-0.71 s** instead of 1,562-1,580 tokens in 2.60-3.14 s,
putting restart TTFT at 249K near **1.6-2.1 s**. On the canonical slot, qa3
ran at **89.7 tok/s** (draft 335/490), recent-1860 returned 13033, and a
save-to-restore round trip restored in 1.345 s and still returned 13033. The
previous chat-prefix slot is archived as `slots/deep249k-chatprefix-20261216.bin`;
an older pre-final-stack slot is `slots/deep249k-oldstack-20261213.bin`.
Two conditions apply: the request token prefix must match the saved slot's tokens
(chat template included), and the server configuration must be identical (KV
type / window / binary / speculative depth / routing stack), otherwise restore
fails cleanly with HTTP 400. My 2026-12-14 fix restores the server's LoRA
config with the slot, so the shipped `--lora` adapter no longer clears the
restored cache. Checkpoint thinning (PR #34101 port) keeps multi-turn slots
compact: 12-turn/24K-token chat went from 31 to 14 checkpoints, slot file
2.43 → 1.22 GiB, save 1.93 → 1.12 s (`ckpt-thin-20261214.tsv`).

### 3.6 Host-path fixes found by phase timers

Env-gated phase timers (`GGML_SPEC_TIMING`, `GGML_CTX_TIMING`,
`GGML_SCHED_TIMING`, `GGML_SRV_TIMING`, `GGML_VK_*_TIMING`) attribute step
cost before kernel work. Eight fixes came from that attribution, in order:

1. **LoRA re-copy.** Adapter tensors inherited the streamed experts' host
   buffer type, so the scheduler re-copied 68 MB host→device every graph.
   `GGML_LORA_DEVICE=1` places the adapter on the device buffer type.
   Copy inputs eliminated (156 → 0).
2. **Per-input backend synchronizes.** With pipeline-parallel off (moe-cache),
   every split input copy paid a full `ggml_backend_synchronize`.
   `GGML_SCHED_SYNC_ONCE=1` hoists to one sync per backend per phase (bit
   cleared after each split's compute submission; the naive version dropped
   acceptance to 42% and the timers caught it).
   Together: **fresh 64.3 → 75.1 tok/s (+17%), gate mean 69.3 → 79.6**, same session.
3. **Wave32 subgroups** (`GGML_VK_SUBGROUP32=1`): RDNA2 native wave width vs
   the Windows driver's wave64 default. Two A/Bs: fresh +3–9%, gate +3%, 8/8.
4. **Conditional sampler clone** (fork `b472516e4`). The accept path cloned
   the full sampler before verification even when partial acceptance could
   not restore a target checkpoint; the clone was unused in that case. Only
   clone when `use_ckpt_tgt` can restore, with `GGML_SRV_ALWAYS_CLONE_SAMPLER=1`
   as kill switch. Same-session interleaved A/B, identical output hashes on
   code/story/exposition: +1.6% / +1.7% / +3.6%; timer 0.47 ms/step.
5. **Dense penalty-count lookup** (fork `19e9679cc`). `llama_sampler_penalties_apply`
   did a 248,320-entry `unordered_map::find` per candidate. A dense
   `int32_t` mirror of `token_count` is updated on accept/evict/reset/clone/
   copy, with out-of-range fallback to the original map path and kill switch
   `GGML_SMPL_NO_PEN_DENSE=1`. New edge tests plus existing `test-sampling`
   pass under both paths. Same-binary interleaved A/B on top-3, identical
   output hashes on all 12 runs: code **+8.8%**, story **+6.6%**, exposition
   **+5.9%**; `accept`/`sample` timer 2.6–2.8 ms → **1.0–1.1 ms** per step.
   Artifact: `dense-penalty-frugal-ab.tsv`.
6. **Batched slot restore + raw-prefix checkpoint** (fork `4b9f7e346`).
   Slot restore read the state file through per-read file I/O and applied
   181 tensors one at a time. Reading the payload once into host memory and
   using `llama_io_read_host` cut 249K restore from **6.08-6.22 s to
   1.12-1.39 s** (live 1.12-1.18 s). Rebuilding `deep249k.bin` from the raw
   prompt prefix moved its newest checkpoint onto the reusable boundary, so
   replay fell from **1,562-1,580 tokens / 2.60-3.14 s** to **33-51 tokens /
   0.51-0.71 s**. Restored recent context still answered 13033; qa3 ran at
   89.7 tok/s. Direct/unbuffered I/O was 153 s and rejected. Artifacts:
   `slot-restore-20261216.tsv`, `slot-restore-live-20261216.tsv`,
   `deep-final-20261216/`.
7. **Batched slot save** (fork `f984d0e20`). `state_seq_save_file` now writes
   the state through a host buffer and `llama_io_write_host` instead of
   per-read file I/O, cutting 249K save from **4.95 s to 2.12 s**. The saved
   slot restored in 1.345 s and passed the recent-1860 = 13033 probe.
   Artifacts: `deep-final-20261216/save-opt-status.json`,
   `save-opt-probe.jsonl`.
8. **Fast penalty apply** (fork `5a335f305`). `llama_sampler_penalties_apply`
   still scanned all 248,320 candidates even though only the active
   `token_count` keys are penalized. When the candidate array is the full
   vocabulary in token-id order (verified at every touched id, with the old
   path as fallback and `GGML_SMPL_NO_PEN_FAST=1` kill switch), apply penalties
   directly at those indices. Same-session old/new/old/new A/B, stock model:
   duration code **109.35 -> 111.94 tok/s (+2.4%)**, limiter **111.65 -> 115.48
   (+3.4%)**, lighthouse story **63.89 -> 66.03 (+3.3%)**; all five probe
   outputs SHA-256 identical; `test-sampling` passes. Artifact:
   `results/raw/qwen/sampler-fast-ab-20261216/`.

Kernel fixes that predate the timers: bit-exact 1×N IQ1_S `mul_mat_vec_id`
(0 ULP, +3–4%), a 16-column path fixing the 8-row Vulkan cliff (47.6 → 79.3
at depth 8), and the vec-id token cap (`GGML_VK_VEC_ID_MAX_TOKENS=32`,
+13% at verify batches ≥12, banked with no effect at depth 3). The sigmaSd
fuse fusions (HC/GDN prologues, scale→silu chains) add +20–26% vs the
build-tree binary on the same prompt. Command-buffer capture/replay
(PR #34011 port) engages on verify graphs: +1–3%, greedy-identical.

### 3.7 Model selection by elimination

I evaluated four same-size abliterated candidates under identical
configuration (palindrome probe + executable gate + sustained speed):
huihui palindrome greedy 0/4; hletrd greedy 4/4 but LRU-case fails
deterministically 0/3 (gate 6–7/8); CHiPS gate 6–7/8 with draft acceptance
collapsed to 30% (edited target vs stock draft); **stock + SC117 P3 LoRA
wins** (greedy 4/4, gate 7/8 + 8/8) because the LoRA applies in-graph to
target *and* draft — no mismatch. A custom RX6700 GGUF built from BF16
sources with a hardware-optimal type map (`tools/qwen4-rx6700.types`)
reproduced the shipping byte layout exactly (0 type diffs) and measured no
speed win (fresh 76.5 vs 76.1; prose 46.3/46.4 vs 49.2/52.3; gate 6/8 vs
7/8) — not adopted (`custom-rx6700-vs-ship-20261215.tsv`). A leaner
variant (all 120 non-blk.40 expert tensors re-quantized to IQ1_S,
−1.03 GiB of 7.31 GiB expert bytes; blk.40 stays Q4_K because those
tensors have no importance-matrix data and IQ1_S quantize bails without
it; `tools/qwen4-rx6700-lean.types`) measured **gate 3/8**
(merge/LRU/bsearch/flatten break) with draft acceptance collapsing
75.7% → 45.6% — the UD mixed types are load-bearing for capability, so
the lean build is rejected (`code-ln8.tsv`).

### 3.8 Sampling

Thinking tokens draft at 20–40% acceptance vs ~85% direct, so thinking is
off by default (explicit `reasoning_effort=xhigh` still works). Temperature
is clamped server-side to 0.2 because the web UI otherwise overrides it to
1.0 (acceptance ~48%). Sampling parameters: `--min-p 0.05`,
`--repeat-penalty 1.05`. The CPU sampler's penalty-count mirror is
output-identical (§3.6); on live re-check seeds 51 and 52 all 16 task
results, details, token counts, and finish reasons matched the pre-change
hybrid artifacts.

## 4. Measurement protocol

I settle ~10 s after load, run one GPU job at a time, and record
desktop/Parsec state with every number. Current comparisons are same-session,
fixed-seed paired runs with repeats; routing quality is judged on 12 fixed
seeds (51-62) of the extended executable suite at temperature 0.2, not on a
single 8/8 run or a temperature-0 probe. `tools/code-eval.py` runs each
generated answer in a subprocess with a 5 s timeout; this is a guard against
hangs, not a security sandbox. The 16K QA scorer checks recorded answers
with contraction-aware phrasing and heuristic negation; numeric scoring
remains keyword-based and can accept an answer that also states a wrong
number. Every current claim in this document traces to a TSV in
`results/raw/qwen/` and a dated entry in `docs/autonomous-log.md`; older
historical sections keep their original qualifications.

## 5. Negative results

Table 4 lists candidates and routing variants I ported, built, or screened
and rejected. The routing/sampler screens and A/Bs were sequential runs on
the same binary; older single-arm comparisons keep their historical session
caveats. None of the rejected experimental branches is merged into shipping.

| Candidate | Mechanism | Measured verdict here |
|---|---|---|
| Fused MoE expert kernels (#33745) | gate+up / down+sum in one kernel, kill switch `GGML_VK_DISABLE_MOE_FUSION` | Speed-neutral: no-spec decode 56.5–57.7 tok/s on/off (2 runs each); step is verify-bandwidth bound, fusion removes dispatches, not bytes |
| FA f32 output accumulator (#33725) | `O_TYPE` follows `ACC_TYPE` (f32 P*V running sum) | **−10.5%** short code (83.3/83.7 → 74.6/74.9); deep 73.7 → 75.6 with equivalent output; f16 sum never saturates with q4_0-bounded V |
| Scheduler buffer sharing (#34202, incl. #34398) | draft child scheduler shares target compute buffers | Saves 127.8 MiB VRAM (736.37+62.92+62.92 → 796.37 MiB shared); costs **−2.9%** (11.35 → 11.68 ms/tok) from the partner synchronize per target↔draft switch |
| Vulkan top-k rework (#34804) | histogram/short/rank kernels, tile+merge, column tie-break | **−7.5% deep @249K** (74.5/77.0 → 70.1/69.9); acceptance drops (347/456 → 334/494, 343/465) because tie-break changes equal-score sparse selections |
| SoloSpec schedule (NVIDIA) | 32-wide self-draft blocks, LoRA-on draft pass | Verify superlinear in rows on streamed MoE (§1); even width 8 cannot win — a full-model draft forward plus an 8-row verify exceeds the 39.0 ms step at any acceptance ≤8 |
| SoloSpec carry-seeding in DFlash2 | seed draft block with verifier tail argmax (`GGML_SPEC_CARRY=1`) | **−24%**: acceptance 75.6% → 55.4%, mean len 3.26 → 2.65, code 88.0 → 67.6 tok/s. SoloSpec trains its adapter with this seeding; the cold transplant is off-distribution |
| Backend (GPU) sampling for target rows (`-bs`) | offload temp/top-k/top-p/min-p/dist chain to Vulkan | Neutral: code 107.1 vs 108.3 off; accept sample phase 3.68 → 3.33 ms (per-row backend graph sync + host logits copy eat the saving) |
| Probabilistic rejection sampling (DFlash2) | accept draft token with prob. min(1, p/q) from the lattice selector | Negative: code 108 → 95.8, prose down on every arm; the lattice q is top-k-truncated, unlike MTP's full-vocab head where this measured +5–15pp |
| Adaptive draft depth v1/v2 | EMA-sized draft depth | v1 (accepted-count EMA): code −15%, rejected. v2 (tokens/step EMA): neutral, opt-in off |
| TurboQuant KV, Basalt draft shortlist | KV rotation / draft vocab slice | KV prefill collapse (42→7.3 tok/s); shortlist trades step time for deep acceptance — see `docs/methodology.md` |
| hc_mean DFlash2 tap (vs attn_mix) | alternate draft feature tap | Worse at r8 on every arm (code 84.0, prose 55.1, d5 acceptance 40.3% collapse); at r3 sharp prose peak 89.1 @d3/temp0 only (temp 0.1 → 64.9), code 97.0; one server wedge in probing |
| MoE top-r reduction below 3 | route top-2 experts | Speed without quality: gate 4/8, balanced/LRU/Roman fail deterministically; rejected (uniform r3 also removed as default after the 12-seed result in §3.2b) |
| Uniform top-3 without norm calibration | `-TopR 3` with `--moe-norm-cal` removed | 0/11 sensitivity checks, slower (94.5 tok/s code on 500 tokens); norm calibration is required |
| Top-4/top-5 and partial layer-r variants | calibrated r4/r5, layers 10-19 r4/r5/r6, layers 10-14 or 15-19 full-8 | Screened 6-9/11 on the sensitivity set; none beat the confirmed 10-19 full-8 hybrid on full 12-seed evidence, so not adopted |

Earlier kernel-level negatives (all reverted): submit batching (neutral),
GPU token embedding (neutral), sched splits (2.9/graph, sync ~0),
narrow/skip barriers (neutral / crash), allocator no-reuse (16.5 GiB
workspace), codegen epilogue fusion (slower: churn + AMD pipeline-create
cost), HC_UP_PRE Q4_K variant (neutral-negative; the Q8_0 original never
fired — `w_up` is Q4_K). Artifacts: `fa-f32acc-33725-20261215.tsv`,
`bufshare-34202-20261215.tsv`, `topk-34804-20261215.tsv`,
`wideblock-verify-20261215.tsv`, `solospec-carry-20261215.tsv`,
`depth-adaptive-moefused-20261215.tsv`, `decode-step-split-20261215.tsv`.

## 6. Reproduction

All commands below were measured on the reference box (RX 6700 10 GB,
i7-11700KF, 32 GiB RAM, Windows 11, Vulkan). Different hardware scales the
tok/s figures, not the procedure.

### 6.1 Prerequisites

- Windows 11, PowerShell 7 (`pwsh`), Git
- AMD GPU with Vulkan support; ≥8 GB VRAM recommended (10 GB for the numbers
  here; 8 GB can work with `-Lite`)
- ~55 GB free disk (model shards 47 GB + build tree)
- MSYS2 ucrt64 toolchain:
  `C:\msys64\ucrt64\bin\pacman.exe -S --needed mingw-w64-ucrt-x86_64-cmake mingw-w64-ucrt-x86_64-ninja mingw-w64-ucrt-x86_64-shaderc`
  (the build script checks for `glslc.exe` and reports what is missing)

### 6.2 Clone

The engine is a fork of llama.cpp, kept at the repo top level in `llama-fuse/`
(gitignored here; tracked on the fork remote):

```powershell
git clone https://github.com/kiazh/tokenmaxxing.git
cd tokenmaxxing
git clone -b tokenmaxxing-overnight-20261212 https://github.com/kiazh/llama.cpp.git llama-fuse
```

### 6.3 Model and LoRA

Default location `E:\models-ablit\stock\` (any path works with
`-Model`/`-Lora`):

- `Qwen4-35B-A3B-UD-IQ1_S-00001-of-00002.gguf` + shard 2 —
  [unsloth/Qwen4-35B-A3B-GGUF](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF)
  (`UD-IQ1_S/`), ~47 GB total
- `Qwen4-35B-A3B-abliterated-P3-LoRA-r2-F16.gguf` —
  [SC117/Qwen4-35B-A3B-abliterated-UD-GGUF](https://huggingface.co/SC117/Qwen4-35B-A3B-abliterated-UD-GGUF)

Optional: replace shard 2's PLE n-gram table with the BF16 version
(`Qwen4-35B-A3B-ngram-BF16.gguf` from the same Unsloth repo) via hardlink —
measured neutral locally, retained in the reference setup for fidelity.

### 6.4 Build

```powershell
pwsh -File tools\build-fuse.ps1
```

Configures and builds `llama-server` into `llama-fuse\build-vulkan\bin\`
(~10–15 min). Fallback binary: `tools\build-qwen4-llama.ps1`
(build-tree source in `build\llama-qwen4\`).

### 6.5 Serve

```powershell
# Desktop shortcut "Turn On Qwen Server" (host-mode), or directly:
pwsh -File tools\qwen-serve.ps1 -Frugal -Ctx 250000 -NoAdaptCtx -Bind 0.0.0.0 -ApiKey <secret>
pwsh -File tools\qwen-serve.ps1 -Lite    # 3,080 MiB expert cache, for a busy desktop
pwsh -File tools\qwen-serve.ps1 -Max     # 4,000 MiB cache + depth 6 — headless host only (≈8,415 MiB); full-8
pwsh -File tools\qwen-serve.ps1 -Frugal -MoeLayerTopR ''  # uniform calibrated top-3 (faster, lower gate quality)
pwsh -File tools\qwen-serve.ps1 -Frugal -TopR 0           # all layers full-8 (quality reference)
pwsh -File tools\qwen-serve.ps1 -Frugal -ConfigOnly       # preview exact argv/env, no side effects
```

The Frugal/Lite default is calibrated top-3 plus `LLAMA_MOE_TOP_R=10-19:8`
(layers 10-19 full-8). `-MoeLayerTopR '10-19:8'` is redundant; an explicit
`-TopR` other than 3 does not inherit the hybrid default. Endpoints: web UI
+ OpenAI-compatible API on `:8099` (loopback by default; non-loopback binds
require `-ApiKey`). Explicit `-Model <path>` / `-Lora <path>` override
defaults; `-Lora ''` serves the stock weights.

The launcher sets the measured host fixes: `GGML_LORA_DEVICE=1`,
`GGML_SCHED_SYNC_ONCE=1`, `GGML_VK_SUBGROUP32=1`, `GGML_VK_MUL_MAT_ID_GLU=1`
(fused gate+up+swiglu vec-id GLU, adopted; also opt-out),
`GGML_QSA_KVROWS_PREFILL=1`, `GGML_QSA_KVROWS_DECODE=1`,
`GGML_QSA_CONV2SEG=1`, temperature clamp 0.2, thinking off, and the
conditionally cloned, dense-penalty sampler in the binary. It also passes
`GGML_MOE_CACHE_PIN=tools\moe-pin.txt`, but the in-graph lookup ignores
those pins (enforcing them was reverted, §3.2). I do not set
`GGML_VK_GRAPH_REPLAY`, `GGML_VK_FUSION_CACHE`, or `GGML_VK_DMMV_LARGE` —
all measured neutral-to-regressing here (see Methodology).

Workload tuning (short-prompt probes, 250,112-token window allocated):

| Workload | Settings | Expected |
|---|---|---|
| Code generation/editing | `-Frugal` default (depth 3; 700-token natural run measured 107.5 tok/s before fast penalties) | ~110-112 tok/s in same-session A/B |
| Sampler fast-path A/B (2026-12-16) | old vs new binary, stock model, 3 prompts | duration code **111.94** (old 109.35, +2.4%); limiter **115.48** (old 111.65, +3.4%); story **66.03** (old 63.89, +3.3%); output hashes identical |
| Prose / chat writing | per-request `"speculative_n_max": 2` (no restart); story and essay at 75.6-76.5 tok/s temp 0.2 | ~75-77 tok/s; greedy story 73.2 tok/s |
| Uniform top-3 (speed opt-in, lower quality) | `-Frugal -MoeLayerTopR ''` | ~119 code / 76 prose on dense sampler; gate 6.33/8 |
| Full-8 quality reference | `-Frugal -TopR 0` | 86.6 code / 57-60 prose; gate 7.25/8 |
| Busy desktop / small VRAM | `-Lite` (same hybrid routing default) | lower cache, slower occupancy |
| Headless max throughput | `-Max` (no desktop, full-8) | historical gate ~82, occ@21K ~68 |

### 6.6 Verify

```powershell
pwsh -File tests\test-qwen-profile.ps1
python tools\code-eval.py --tag verify --n-predict 700 --seed 42 --extended
```

For a keyed server, set `QWEN_API_KEY` in the client environment.
`--extended` keeps the eight task prompts and adds behavioral cases. Omit it
to run the original cases. Use the same seeds for paired comparisons and
keep results from each suite separate. The launcher test checks the resolved
arguments, including routing defaults; it does not run the model.

### 6.7 Fast first response at 250K filled

1. **Same session:** the RAM prefix cache prefills only new tokens when the
   request resends the matching prompt/history prefix.
2. **After a restart:** restore the prebuilt checkpoint, then replay
   (§3.5). Save once at deep fill; restore only under the identical
   launcher configuration:

```powershell
# save (once, at deep fill)
Invoke-RestMethod -Method Post -ContentType application/json `
  -Body '{"filename":"deep.bin"}' http://127.0.0.1:8099/slots/0?action=save
# restore (after restart with the SAME launcher config)
Invoke-RestMethod -Method Post -ContentType application/json `
  -Body '{"filename":"deep.bin"}' http://127.0.0.1:8099/slots/0?action=restore
```

### 6.8 Troubleshooting

- *"A llama-server is already running"* — the launcher refuses a second
  instance. Stop the existing server first, then relaunch.
- Build fails on stale toolchain paths — `tools\build-fuse.ps1` pins MSYS2
  cmake/ninja explicitly; verify `C:\msys64\ucrt64\bin\ninja.exe` exists.
- OOM on load — drop to `-Lite` (3,080 MiB cache) or close GPU-heavy apps;
  Frugal needs ≈8,000 MiB free.
- Slow first tokens — normal: slot settle + expert cache warm-up; sustained
  numbers start after ~10 s.

## 7. Limitations

The 150 tok/s single-stream target is not met, and 100 tok/s prose has not
been measured. On the final short-prompt probes the default measured 107.5
code and 75.6-76.5 prose tok/s. Table 2's historical decomposition shows the
step-cost trade: tok/s = accepted tokens / step time. Verify GPU wait was
the largest reported term (~17 ms/step at top-3); the sampler host phase is
now ~1 ms/step after the dense penalty lookup, and acceptance remains a
drafter-training property. Every alternative checkpoint I measured drafts
worse (MTP baseline 69.6 fresh; DSpark/EAGLE-3/SoloSpec adapters are not
released for this base, and training one needs datacenter BF16 capacity —
35B BF16 weights alone are 70 GB). Wide-block verification, the standard
remedy on resident GPUs, turns superlinearly expensive here because each
verify row wakes new streamed experts (§1). The remaining bytes-per-step
lever was not moved: the custom RX6700 recipe (§3.7) reproduced the shipping
layout exactly, and the lean all-IQ1_S-experts variant broke capability
(gate 3/8).

Quality limitations remain. On the 12-seed extended code gate the default
averaged 7.00/8, with palindrome failures in every routing tested (hybrid
2/12, uniform top-3 0/12, full-8 3/12); LRU failed 2/12 on the hybrid, and
repeatable 8/8 is unestablished. The 16K QA recorded answers score 10/10
after the scorer correction, but the final hybrid was not re-run on that QA
set. On the prior rebuilt 249K slot the final hybrid measured 90.7 tok/s deep
decode (two repeats of one RingBuffer prompt); on the canonical raw-prefix
slot one qa3 check ran at 89.7 tok/s with 51 replay tokens (output truncated
at the 500-token cap and not executed). Retrieval is mixed and not solved: the
single-needle sweep passed 7/9, failing at the two earliest positions (~3%
and ~10% depth) by returning another module's limit, while passing from
~20% through ~98%; recent-context `dequeue_1860` = 13033 passed; and the
combined 10/50/90 question listed all three correct values but ignored the
requested comma-only format and truncated at 192 tokens while verifying.
Query wording shifts the early misses: "not another module's definition"
recovered `dequeue_190` = 1343, and a quote-the-signature prompt returned
`dequeue_57` with `limit=412`, while a plain single-value question still
returned another module's value. The 700-token code and 182/400-token prose
probes are short-prompt rates with the window allocated, not broad-workload
averages or evidence of sustained deep-context quality.

## 8. Evaluations

- **V8 Three.js simulator eval** (`evals/v8-simulator/`): built from the LocalLLM
  Qwen4-35B-A3B V8 simulator prompt (`SPEC.md`, verbatim), with a frozen rubric
  and Playwright grader (`grade.mjs`, 55 boolean checks) and full baseline/repaired
  runs (screenshots, `grade.json`, source snapshots).
  - **Baseline from scratch:** **52/55** checks on the frozen grader, model tests
    4/9 failed, 63.5-min repetition loop, no final report.
  - **Model-only refinement pass** (direct-API reasoning turns + targeted
    single-file test feedback; 18 model-authored patches, 108.7–124.5 tok/s per
    call): **55/55 checks**, **12/12 tests pass**, build/typecheck/runtime clean,
    working exploded/X-ray/Section/Cylinder Focus/camera views, English comments.
    Model passes `repaired2`/`repaired3` (both **55/55**) added TDC-aligned
    cross-plane pins/firing, pistons/valves rotated onto bank axes, radial
    crankshaft throws, RoomEnvironment lighting, rounded-box block/head/manifold
    detail, upright Y-up rendering with updated camera presets, and fixed
    floating head/cover bolts, default auto-run 1200 RPM / 0.1× slow-motion
    with working Start/Stop/manual crank/Step and frozen particles on stop,
    default X-ray 35% opacity showing detailed forged pistons/I-beam rods/
    eccentric cams/timing gears/helical valve springs, and xhigh reasoning
    wiring in the OpenCode harness. Still procedural geometry, not photoreal.
  - **Strict diagnostics grader** (`strict-grade.mjs`, 70 checks): complements
    the frozen gate with real motion/HUD/mechanics/visibility/layout checks and
    reference-frame visual metrics (luminance, silver/metal, coverage, edge
    density, bright-core bbox extent/aspect/center). It caught a stopped
    default, wrong firing order, bad piston-velocity curve, HUD RPM scaling bug,
    hidden internals, clipped layouts, and a narrow "tower" engine in fresh
    outputs.
  - **Fresh xhigh + 2,048 reasoning-budget runs** (English `SPEC.en.md`, clean
    workspace each): Run 3 medium 25/55 frozen; Run 4 top-3 + SC117 **51/55
    frozen, 49/61 strict, 0.829**; Run 5 full top-8 routing **49/55 frozen,
    52/70 strict v2, 0.750** (rejected: slower and worse); Run 6 Multilingual
    Fix v3.2 LoRA aborted at step 51 (corrupted tool-call path, repeat loop;
    ungraded); Run 7 repeats Run 4's best config and scored **51/55 frozen,
    49/70 strict v2 (0.667)** — complete app killed late in a REPORT.md
    Chinese-character rewrite loop; real defects were stopped-by-default,
    HUD 360° crank wrap, zero velocity when paused, near-black visuals, opaque
    default block, Section clipping not enabled, and clipped 56%-wide panels.
    Strict parser/state false negatives were fixed without loosening
    thresholds. A model-authored refinement pass (18 direct-API calls, separate
    track, not a fresh score) on a copy reached **55/55 frozen, 71/71 strict v2
    (1.000, PASS)**: auto-run defaults, clean Korean UI, Section clipping,
    studio lighting/contrast, compact 35.9%-width layout with 0 clipped
    controls, EngineBlock detail passes (edge density 0.106 vs ref 0.122), and
    real spatial fixes (camshaft/valve placement, `pinSpacingZ` 0.0 -> 0.10,
    exploded-view base positions). Fresh `55/55` is only a proxy; strict
    failures on fresh runs describe the real quality gap vs the reference.
    Run 8 (SC117 + Multilingual Fix v3.2 LoRA at scale 0.5, xhigh + 2,048
    budget, top-3): **52/55 frozen, 58/71 strict v2 (0.867, FAIL major)** —
    new best fresh scores (Run 7: 51/55, 49/70, 0.667). Zero Hanja/Japanese/
    Chinese in source/UI/report; remaining fresh gaps are dark/zoomed visuals,
    wide/clipped panels, Section no-op, missing teaching mode, and residual
    Konglish labels. App reached its final report in 44.7 min; monitor killed
    stuck `background_wait`. Run 9 repeated the same config: **50/55 frozen,
    53/70 strict v2 (0.791, FAIL critical)** — worse than Run 8, so Run 8
    remains best fresh; Run 9 improved brightness/coverage (meanLum 52.6,
    coverage 55.8%) but lacked silver/edge detail, clipped layout, mistranslated
    the firing label (`피어싱`), showed zero paused velocity, and returned CJK
    comments. Run 10 (budget 4096) was aborted at 25 steps (8.9 min) after a
    degenerate repeated tool-call loop before writing source; 4096 budget
    rejected, reverted to 2048. Both Korean `SPEC.md` prompt trials were aborted
    by watchdog tool loops/build errors (Run 11: 10× `main.ts` write loop at
    35 steps; Run 12: 10× debug-test loop at 76 steps) — shelved. MLF 0.75
    probe showed no clear Korean gain over 0.5; reverted to 0.5. Run 13
    (third English-SPEC sample) scored **47/55 frozen, 46/69 strict (0.701)**
    — below Run 8; default stopped, firing sequence stuck at 1, missing piston
    fields/stroke words, 56% panels, low-detail visuals. Run 14 (budget 1024)
    was aborted at 25 steps by a 10× `FourStrokeCycle.ts` write loop, so 1024
    and 4096 budgets are rejected (2048 is the working sweet spot). Run 15
    (fourth English-SPEC sample) completed cleanly with zero CJK but scored
    **43/55 frozen, 36/69 strict (0.544)** — default stopped, firing sequence
    stuck at 4, crank slider 0..100, missing stroke/piston HUD, no-op Section,
    plain bright low-edge geometry. Run 16 (fifth English-SPEC sample) was
    killed at ~18 steps after a 4× identical `EngineKinematics.ts` write loop
    (~7,970 output tokens/step). Added `-Temp` (default 0.2) to
    `tools/qwen-serve.ps1` and restarted the server at temp 0.1; Run 17 was
    aborted at 29 steps after a ~5-min stall and a 10× identical
    `EngineKinematics.ts` write loop, so temp 0.1 is rejected and the server
    reverted to 0.2. Run 18 (sixth English-SPEC sample at temp 0.2) was killed
    at 73 steps after entering a `debug.ts` write/run loop on failing kinematics
    tests (all 16 source modules + tests + index.html written; ungraded). Run 19
    (seventh English-SPEC sample) reached a clean final report (138 steps, 46.9
    min; build/tests/e2e pass) but scored **41/55 frozen, 28/64 strict (0.472)**
    — default stopped, Start no-op, RPM slider missing, crank slider 0..1,
    firing sequence `?-?-?-?-?-?-?-?`, 0/0 camera presets, 56% panels, giant
    zoomed engine; also Chinese `动运` in comments. Five clean English samples
    now spread 0.867 / 0.791 / 0.701 / 0.544 / 0.472. Run 20 (eighth
    English-SPEC sample) exited cleanly (build pass, no tests) but scored
    **44/55 frozen, 33/68 strict (0.559)** — basically a black/empty viewport
    (meanLum 13.8, coverage 0.8%, dark 99.2%), 0/0 camera presets, all visual
    toggles diff 0, HUD missing piston fields, panels 50.9% width, strict
    criticals on WebGL viewport/autoplay/start/kinematics. Run 21 (ninth
    English-SPEC sample) was stopped on operator return at 106 steps (ungraded);
    the 30-minute automation was removed. Operator then posted a reference-tier
    target (three-panel dark studio hero render: analog tach, live plots,
    callouts, ≥13 component toggles, display controls) plus its source
    (`aydintb/v8-engine`, Qwen4-35B-A3B MXFP8 1M, 37 tests). Because v2 strict
    (1.000 refined / 0.867 fresh-best) was far too lenient, a **strict v3
    reference-tier grader** (`strict-grade-v3.mjs`, `STRICT_V3_RUBRIC.md`) was
    added: 45 checks calibrated to that reference implementation's measured
    render and to the target screenshot's product UI. Calibration:
    `aydintb` reference **35/45, 0.796** (passes all engine-fidelity, framing,
    dark-glass, part-inspect, pause/resume & interaction checks; fails product-
    tier UI items + starts stopped + RPM 0..4000); our refined build **22/45,
    0.524** (white 64%-wide canvas, edge density 0.106 vs ref 0.168, saturated
    3.1%, 8 toggles, no gauge/plots/callouts/pause/display sliders/part
    inspector, no stand/timing chain); fresh-best Run 8 **17/45, 0.476**.
    Artifacts: `evals/v8-simulator/runs/reference-aydintb-v8-engine-strict-v3/`,
    `…/20261217-qwen4-iq1s-refined-20261217/strict-v3/`,
    `…/20261217-qwen4-iq1s-fresh-xhigh-budget-mlf05-en/strict-v3/`.
- **v3.1 hardened + model-quality benchmark (Fable-5-Coder pivot):** hardened v3.1 grader (48 checks,
  added exposure/tonal/micro-contrast checks + color-richness band; reference impl re-graded 38/48 = 0.807)
  keeps the refined model-authored build all-green at **frozen 55/55, v2 71/71, v3.1 48/48**
  (`runs/20261217-qwen4-iq1s-refined-v3-hardened-20261217/`). Re-verified hardware is 31.8 GB RAM + RX 6700 10 GB. Stock ablations (seed-42 extended gate +
  probe suite) score the same 7/8 on every arm (default 115 tok/s, no-MLF 118, no-LoRA 118, full-8 101,
  recommended sampler 114; thinking-xhigh probes 97-103 tok/s), so short tasks are saturated and the fresh
  V8 gap is long-horizon agent behavior. `Rumiii/Qwen4-35B-A3B-Fable-5-Coder-GGUF` files lack tokenizer
  merges/chat template; `tools/fix-fable-gguf.py` grafts the identical stock vocab metadata. Q2_K is
  unusable (0/8 gate, degenerate code); **Q3_K_M** with `-Frugal/-Max -ForceMoeCache -NoMoePin` reaches
  **7.333/8 over 12 fixed seeds at 94.38 tok/s** (Max 4000 MiB cache, top-3 hybrid + layers 10-19 full-8,
  DFlash2 depth 3) vs stock hybrid 7.00/8 @ 110.9 tok/s and full-8 7.25/8. Stock `moe-pin.txt` must be
  disabled for Fable (else `no MoE cache victim` abort). **Fresh agentic V8 verdict: 0/6 Fable Q3_K_M runs
  completed** (all hit reasoning/tool-call loops or giant single-file writes; see per-run notes under
  `results/raw/qwen/v8-eval-20261217/fresh-fable5-*`), so stock remains the shipping `:8099` server. Infrastructure
  kept: `tools/fix-fable-gguf.py`, `tools/model-probe.py`, `tools/code-gate-multiseed.py`, `-NoMoePin` and DRY
  sampler flags in `qwen-serve.ps1`, reasoning-off support in `run-opencode.ps1`, and the finding that default
  `--repeat-last-n 64` blinds repeat/presence penalties to long reasoning loops (DRY with a 16k window breaks early
  cycles in exact-context replay). Artifacts in `results/raw/qwen/gate-fable-q3km-*`, `probes/`, `ab-20261217/`,
  `evals/v8-simulator/README.md`.
- **Quant iso-tok/s candidate rejected:** `tools/qwen4-rx6700-dense.types` built
  successfully (net −119 MiB) but measured **98.9 code tok/s vs 107.2 stock** and
  code gate **16/32 vs 28/32**; the exact-layout BF16 rebuild control also lost
  quality (15/32). Root cause: missing imatrix coverage for `output.weight`,
  `token_embd`, `output_hc_*`/blk.40 plus an older quantize binary in the dense
  build. Stock UD-IQ1_S remains the shipping quant; artifacts in
  `results/raw/qwen/quant-dense-ab-20261216/` and `evals/v8-simulator/README.md`.

## Companion documents

- **`docs/methodology.md`** — the harvest record: every external method
  considered, what it measured elsewhere, which constraint it touches, and
  the measured verdict (adopted / rejected / blocked), including DSpark,
  DFlash2, SoloSpec, TurboQuant, and Ada-KV.
- **`docs/autonomous-log.md`** — dated measurement log; every claim above
  traces to an entry plus a TSV artifact.
- `docs/cap-proof-2026-12-12.md` — step decomposition vs the 150 tok/s target.
- `docs/sub-8500-wall.md` — earlier wall-by-wall history (large archive in `docs/`).

## Repository map

- `tools/qwen-serve.ps1` — shipping launcher (Frugal/Lite/Max; hybrid
  routing default; LoRA-device, sync-once, wave32 envs; temp clamp;
  force-no-thinking)
- `tools/build-fuse.ps1` — builds the llama-fuse fork binary the launcher prefers
- `tools/code-eval.py` — executable eight-task gate plus `--extended` cases and fixed seeds
- `tools/moe-pin.txt` — legacy top-48/layer pin file (still passed, ignored by in-graph lookup)
- `tests/test-qwen-profile.ps1` — launcher contract tests (24 checks)

## Credits

Qwen team (model, Apache-2.0) · Unsloth (UD quants) · SC117 (P3 abliteration
LoRA) · ggml-org llama.cpp (upstream moe-cache PR #33963; Vulkan backend) ·
sigmaSd (fuse fusions) · Aman Gupta / Pascal (buffer-sharing and scheduler
work measured in Section 5) · NVIDIA SoloSpec authors (schedule analyzed
in Section 5).
