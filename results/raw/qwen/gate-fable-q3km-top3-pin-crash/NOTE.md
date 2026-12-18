# Crash evidence: stock moe-pin with Fable Q3_K_M
This 12-seed gate run on the Fable-5-Coder Q3_K_M server launched with `-Frugal -ForceMoeCache`
(the stock `tools/moe-pin.txt` pin set active) stopped at seed 56 merge with:

`llama-moe-cache.cpp:305: no MoE cache victim`

Seeds 56-62 recorded ERR (server dead), so the 3.0/8 mean here is invalid. Re-launching with
`-NoMoePin` fixed the crash; clean runs are `../gate-fable-q3km-top3-nopin/` (Frugal 3072)
and `../gate-fable-q3km-max4000-d3/` (Max 4000).
