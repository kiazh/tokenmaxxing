param()
$ErrorActionPreference = 'Stop'
$launcher = Join-Path $PSScriptRoot '..\tools\qwen-serve.ps1'
if (-not (Get-Command -Name $launcher).Parameters.ContainsKey('ConfigOnly')) {
    throw 'FAIL: launcher lacks a side-effect-free -ConfigOnly entry point; not invoking it'
}
function Start-Process { throw 'ConfigOnly must not start a process' }
function Stop-Process { throw 'ConfigOnly must not stop a process' }
function Get-Process { throw 'ConfigOnly must not inspect a live process' }
function New-Item { throw 'ConfigOnly must not write files or directories' }
$before = [Environment]::GetEnvironmentVariable('LLAMA_ARG_CHAT_TEMPLATE_KWARGS', 'Process')
$count = 0
function Check($name, $condition) {
    if (-not $condition) { throw "FAIL: $name" }
    Write-Output "PASS: $name"
    $script:count++
}
function Plan([hashtable]$extra) {
    & $launcher -ConfigOnly -NoAdaptCtx -Model 'unit-test-IQ1_S.gguf' @extra 6>$null
}
function Flag($p, $name) {
    $i = [array]::IndexOf([string[]]$p.Argv, $name)
    if ($i -ge 0) { return [string]$p.Argv[$i+1] }
    return $null
}
$p = Plan @{Frugal=$true;Ub=128;SpecDraftMax=4;CtxCheckpoints=0;ApiKey='FAKE_PREVIEW_KEY'}
Check 'Frugal respects explicit ubatch 128' ((Flag $p '-ub') -ceq '128')
Check 'Frugal respects explicit depth 4' ((Flag $p '--spec-draft-n-max') -ceq '4')
Check 'explicit zero checkpoints is passed literally' ((Flag $p '--ctx-checkpoints') -ceq '0')
Check 'credential redacted in preview' (((Flag $p '--api-key') -ceq '[redacted]') -and (($p | ConvertTo-Json -Depth 5) -notmatch 'FAKE_PREVIEW_KEY'))
$p = Plan @{Frugal=$true}
Check 'Frugal default ubatch 1536, d3, DFlash2 cache 3072' (((Flag $p '-ub') -eq '1536') -and ((Flag $p '--spec-draft-n-max') -eq '3') -and ((Flag $p '--moe-cache-mib') -eq '3072') -and ((Flag $p '--spec-type') -ceq 'draft-dflash2'))
Check 'Frugal defaults to calibrated top-3 with one combined override' (
    ((Flag $p '--override-kv') -ceq 'qwen4exp.attention.indexer.top_k=int:1024,qwen4exp.expert_used_count=int:3') -and
    (@($p.Argv | Where-Object { $_ -eq '--override-kv' }).Count -eq 1) -and
    ($p.Argv -contains '--moe-norm-cal'))
Check 'Frugal default keeps layers 10-19 full-8 and calibrated top-3 elsewhere' (
    ($p.Environment['LLAMA_MOE_TOP_R'] -ceq '10-19:8'))
$pure = Plan @{Frugal=$true;MoeLayerTopR=''}
Check 'explicit empty -MoeLayerTopR gives uniform top-3' ($null -eq $pure.Environment['LLAMA_MOE_TOP_R'])
$custom = Plan @{Frugal=$true;MoeLayerTopR='10-19:6'}
Check 'explicit -MoeLayerTopR is forwarded' ($custom.Environment['LLAMA_MOE_TOP_R'] -ceq '10-19:6')
$r4 = Plan @{Frugal=$true;TopR=4}
Check 'explicit -TopR 4 does not inherit the top-3 hybrid default' ($null -eq $r4.Environment['LLAMA_MOE_TOP_R'])
$p = Plan @{Frugal=$true;TopR=0}
Check 'Frugal -TopR 0 preserves the indexer budget at full routing' (
    ((Flag $p '--override-kv') -ceq 'qwen4exp.attention.indexer.top_k=int:1024') -and
    ($p.Argv -notcontains '--moe-norm-cal') -and ($null -eq $p.Environment['LLAMA_MOE_TOP_R']))
$p = Plan @{Max=$true}
Check 'Max keeps d6 (proven copy-code depth)' ((Flag $p '--spec-draft-n-max') -eq '6')
Check 'Max keeps full routing unless overridden' (
    ($null -eq (Flag $p '--override-kv')) -and ($p.Argv -notcontains '--moe-norm-cal') -and
    ($null -eq $p.Environment['LLAMA_MOE_TOP_R']))
Check 'baseline preserves live checkpoint behavior (server default)' ($null -eq (Flag $p '--ctx-checkpoints'))
$p = Plan @{Lite=$true;Ub=64;SpecDraftMax=3;CtxCheckpoints=4}
Check 'Lite honors explicit ubatch, depth and checkpoints' (((Flag $p '-ub') -eq '64') -and ((Flag $p '--spec-draft-n-max') -eq '3') -and ((Flag $p '--ctx-checkpoints') -eq '4'))
Check 'Lite defaults to calibrated top-3' (
    ((Flag $p '--override-kv') -ceq 'qwen4exp.attention.indexer.top_k=int:1024,qwen4exp.expert_used_count=int:3') -and
    ($p.Argv -contains '--moe-norm-cal'))
Check 'Lite default keeps layers 10-19 full-8' ($p.Environment['LLAMA_MOE_TOP_R'] -ceq '10-19:8')
$p = Plan @{Max=$true;Ub=192;SpecDraftMax=3}
Check 'Max honors explicit ubatch and d3' (((Flag $p '-ub') -eq '192') -and ((Flag $p '--spec-draft-n-max') -eq '3'))
$p = Plan @{}
Check 'classic preserves four checkpoints and d4' (((Flag $p '--ctx-checkpoints') -eq '4') -and ((Flag $p '--spec-draft-n-max') -eq '4'))
Check 'preview leaves caller environment unchanged' ([Environment]::GetEnvironmentVariable('LLAMA_ARG_CHAT_TEMPLATE_KWARGS', 'Process') -ceq $before)
Check 'launcher accepts a distinct draft microbatch (without changing target ubatch)' ((Get-Command -Name $launcher).Parameters.ContainsKey('SpecDraftUb'))
$p = Plan @{Frugal=$true;Ub=256;SpecDraftUb=64}
Check 'draft-only microbatch is 64 while target stays 256' (((Flag $p '--spec-draft-n-ubatch') -eq '64') -and ((Flag $p '-ub') -eq '256'))
$p = Plan @{Frugal=$true}
$otCount = @([string[]]$p.Argv | Where-Object { $_ -eq '-ot' }).Count
Check 'single merged -ot carries PLE CPU + draft-layer experts' (($otCount -eq 1) -and ((Flag $p '-ot') -match 'per_layer_token_embd=CPU') -and ((Flag $p '-ot') -match 'blk\\\.40\\\.ffn'))
Check 'Frugal sets kv_rows prefill + decode + conv2seg env' (($p.Environment['GGML_QSA_KVROWS_PREFILL'] -eq '1') -and ($p.Environment['GGML_QSA_KVROWS_DECODE'] -eq '1') -and ($p.Environment['GGML_QSA_CONV2SEG'] -eq '1'))
Write-Output "$count checks passed"
