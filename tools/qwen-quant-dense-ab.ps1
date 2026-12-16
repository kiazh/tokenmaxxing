param(
    [string]$Arms = 'A_stock,B_rx6700,C_dense',
    [string]$Seeds = '51,52,53,54',
    [int]$Port = 8101,
    [string]$OutDir = '',
    [switch]$SkipGate
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$launcher = Join-Path $PSScriptRoot 'qwen-serve.ps1'
$resDir = if ($OutDir) { $OutDir } else { Join-Path $root 'results/raw/qwen/quant-dense-ab-20261216' }
New-Item -ItemType Directory -Force -Path $resDir | Out-Null

$lora = 'E:\models-ablit\stock\Qwen4-35B-A3B-abliterated-P3-LoRA-r2-F16.gguf'
$draft = 'E:\models-ablit\stock\Qwen4-35B-A3B-DFlash2-attn_mix-Q8_0.gguf'
# Control and candidate dirs need the DFlash2 drafter beside the target shard.
foreach ($d in @('E:\models-ablit\custom\rx6700', 'E:\models-ablit\custom\rx6700-dense')) {
    $dst = Join-Path $d 'Qwen4-35B-A3B-DFlash2-attn_mix-Q8_0.gguf'
    if (-not (Test-Path $dst)) { Copy-Item -LiteralPath $draft -Destination $dst -Force }
}

# The launcher selects the moe-cache/Frugal profile when the model path contains
# IQ1_S/IQ1S etc. Create hardlink alias paths with IQ1_S in the name (same E: volume,
# zero extra disk) so custom builds run the same Frugal profile as stock.
$aliasB = 'E:\models-ablit\custom\IQ1_S-rx6700'
$aliasC = 'E:\models-ablit\custom\IQ1_S-rx6700-dense'
New-Item -ItemType Directory -Force -Path $aliasB, $aliasC | Out-Null
for ($i = 1; $i -le 3; $i++) {
    $src = 'E:\models-ablit\custom\rx6700\Qwen4-35B-A3B-RX6700-0000{0}-of-00003.gguf' -f $i
    $dst = Join-Path $aliasB ('Qwen4-35B-A3B-IQ1_S-RX6700-0000{0}-of-00003.gguf' -f $i)
    if (-not (Test-Path $dst)) { New-Item -ItemType HardLink -Path $dst -Target $src | Out-Null }
}
if (-not (Test-Path (Join-Path $aliasB 'Qwen4-35B-A3B-DFlash2-attn_mix-Q8_0.gguf'))) {
    Copy-Item -LiteralPath $draft -Destination $aliasB -Force
}
$denseAlias = Join-Path $aliasC 'Qwen4-35B-A3B-UD-IQ1_S-RX6700DENSE.gguf'
if (-not (Test-Path $denseAlias)) {
    New-Item -ItemType HardLink -Path $denseAlias -Target 'E:\models-ablit\custom\rx6700-dense\Qwen4-35B-A3B-RX6700DENSE' | Out-Null
}
if (-not (Test-Path (Join-Path $aliasC 'Qwen4-35B-A3B-DFlash2-attn_mix-Q8_0.gguf'))) {
    Copy-Item -LiteralPath $draft -Destination $aliasC -Force
}

$models = @{
    A_stock = 'E:\models-ablit\stock\Qwen4-35B-A3B-UD-IQ1_S-00001-of-00002.gguf'
    B_rx6700 = (Join-Path $aliasB 'Qwen4-35B-A3B-IQ1_S-RX6700-00001-of-00003.gguf')
    C_dense = $denseAlias
}

# Capture live server key before stopping it so we can restore live serving at the end.
$live = Get-CimInstance Win32_Process -Filter "Name='llama-server.exe'"
$liveKey = $env:QWEN_API_KEY
if ($live) {
    if (@($live).Count -ne 1) { throw 'Expected one live llama-server' }
    $m = [regex]::Match($live.CommandLine, '--api-key\s+"?([^"\s]+)')
    if ($m.Success) { $liveKey = $m.Groups[1].Value }
    if (-not $liveKey) { throw 'Could not read live server key' }
}
Remove-Item Env:\QWEN_API_KEY -ErrorAction SilentlyContinue

$status = [ordered]@{
    started = (Get-Date).ToString('o')
    arms = @()
    speed = @()
    gate = @()
    error = $null
    live_pid = $null
}
$statusPath = Join-Path $resDir 'status.json'
function Save-Status { $status | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $statusPath -Encoding utf8 }

function Wait-Healthy($proc, [int]$p, [int]$timeoutSec = 120) {
    $deadline = (Get-Date).AddSeconds($timeoutSec)
    do {
        if ($proc.HasExited) { throw "server exited with code $($proc.ExitCode)" }
        try {
            $h = Invoke-RestMethod "http://127.0.0.1:$p/health" -TimeoutSec 3
            if ($h.status -eq 'ok') { return }
        } catch {}
        Start-Sleep -Milliseconds 500
    } while ((Get-Date) -lt $deadline)
    throw "server did not become healthy on port $p"
}

$script:srv = $null
function Stop-ArmServer {
    if ($script:srv) {
        if (-not $script:srv.HasExited) {
            Stop-Process -Id $script:srv.Id -Force -ErrorAction SilentlyContinue
            try { $script:srv.WaitForExit(15000) | Out-Null } catch {}
        }
        $script:srv = $null
        Start-Sleep -Seconds 4
    }
}

$prompts = [ordered]@{
    duration_code = @{
        prompt = "Write a Python function ``parse_duration(s)`` converting strings like '1h30m15s' to total seconds, raising ValueError on malformed input. Code only."
        n = 500
    }
    limiter_code = @{
        prompt = "Write a Python function ``token_bucket_rate_limiter`` as a class with ``allow(tokens)`` and refill logic using time.monotonic, thread-safe with a lock. Code only."
        n = 400
    }
    story_lighthouse = @{
        prompt = "Write a vivid 400-word story about a lighthouse keeper on a stormy night."
        n = 400
    }
}

try {
    if ($live) {
        $lp = Get-Process -Id $live.ProcessId -ErrorAction SilentlyContinue
        if ($lp) { Stop-Process -InputObject $lp; $lp.WaitForExit() }
        Start-Sleep -Seconds 2
    }

    foreach ($arm in ($Arms -split ',')) {
        if (-not $models.ContainsKey($arm)) { throw "unknown arm $arm" }
        $model = $models[$arm]
        $plan = & $launcher -ConfigOnly -Frugal -Ctx 250000 -NoAdaptCtx -Port $Port -Model $model -Lora $lora 6>$null
        $outLog = Join-Path $resDir "$arm.server.out.log"
        $errLog = Join-Path $resDir "$arm.server.err.log"
        $child = @{}
        foreach ($name in $plan.Environment.Keys) { $child[$name] = $plan.Environment[$name] }
        $p = Start-Process -FilePath $plan.Executable -ArgumentList $plan.Argv -Environment $child -PassThru -WindowStyle Hidden `
            -RedirectStandardOutput $outLog -RedirectStandardError $errLog
        $script:srv = $p
        Wait-Healthy $p $Port 150
        try { $p.PriorityClass = 'High' } catch {}
        Start-Sleep -Seconds 10
        $props = Invoke-RestMethod "http://127.0.0.1:$Port/props" -TimeoutSec 5
        $ctx = $props.default_generation_settings.n_ctx
        $armRec = @{ arm = $arm; model = $model; pid = $p.Id; ctx = $ctx; started = (Get-Date).ToString('o') }
        Write-Host "ARM $arm pid=$($p.Id) ctx=$ctx"
        Save-Status

        # Speed probes: duration twice, limiter once, story once (greedy-free temp 0.2 seed 42, thinking off)
        $probeList = @(
            @{ task = 'duration_code'; run = 1 },
            @{ task = 'duration_code'; run = 2 },
            @{ task = 'limiter_code'; run = 1 },
            @{ task = 'story_lighthouse'; run = 1 }
        )
        foreach ($pr in $probeList) {
            $task = $pr.task
            $payload = @{
                model = 'Qwen4-35B-A3B'
                messages = @(@{ role = 'user'; content = $prompts[$task].prompt })
                n_predict = $prompts[$task].n
                max_tokens = $prompts[$task].n
                temperature = 0.2
                seed = 42
                stream = $false
                chat_template_kwargs = @{ enable_thinking = $false; reasoning_effort = 'off' }
            } | ConvertTo-Json -Depth 6
            $t0 = Get-Date
            $r = Invoke-RestMethod "http://127.0.0.1:$Port/v1/chat/completions" -Method Post -ContentType 'application/json' -Body $payload -TimeoutSec 300
            $wall = [math]::Round(((Get-Date) - $t0).TotalSeconds, 2)
            $tm = $r.timings
            $row = [ordered]@{
                arm = $arm; task = $task; run = $pr.run
                tok_s = [math]::Round($tm.predicted_per_second, 2)
                predicted_n = $tm.predicted_n
                prompt_n = $tm.prompt_n
                prompt_tps = [math]::Round($tm.prompt_per_second, 2)
                draft_accepted = $tm.draft_n_accepted
                draft_n = $tm.draft_n
                acceptance = if ($tm.draft_n -gt 0) { [math]::Round($tm.draft_n_accepted / $tm.draft_n, 4) } else { $null }
                wall_s = $wall
                content_len = if ($r.choices[0].message.content) { $r.choices[0].message.content.Length } else { 0 }
            }
            $status.speed += $row
            Write-Host ("{0} {1}#{2} {3} tok/s pred={4} acc={5}/{6}" -f $arm, $task, $pr.run, $row.tok_s, $row.predicted_n, $row.draft_accepted, $row.draft_n)
            Save-Status
        }

        if (-not $SkipGate) {
            foreach ($seed in ($Seeds -split ',')) {
                $outTsv = Join-Path $resDir ("code-{0}-s{1}.tsv" -f $arm, $seed)
                $gateLog = Join-Path $resDir ("code-{0}-s{1}.log" -f $arm, $seed)
                $env:QWEN_API_KEY = $null
                & python (Join-Path $PSScriptRoot 'code-eval.py') --tag ("{0}-s{1}" -f $arm, $seed) --seed $seed --n-predict 700 --extended --server "http://127.0.0.1:$Port" --out $outTsv *> $gateLog
                $exit = $LASTEXITCODE
                $passed = 0; $rows = 0
                if (Test-Path $outTsv) {
                    $lines = Get-Content $outTsv
                    if ($lines.Count -gt 1) {
                        $rows = $lines.Count - 1
                        $passed = @($lines | Select-Object -Skip 1 | Where-Object { ($_ -split "`t")[1] -eq 'PASS' }).Count
                    }
                }
                $row = [ordered]@{ arm = $arm; seed = $seed; exit = $exit; passed = $passed; total = $rows }
                $status.gate += $row
                Write-Host ("{0} seed {1}: {2}/{3} pass exit={4}" -f $arm, $seed, $passed, $rows, $exit)
                Save-Status
            }
        }
        $armRec.finished = (Get-Date).ToString('o')
        $status.arms += $armRec
        Save-Status
        Stop-ArmServer
    }
} catch {
    $status.error = $_.Exception.ToString()
    Write-Host "[quant-ab] ERROR: $($_.Exception.Message)" -ForegroundColor Red
} finally {
    try { Stop-ArmServer } catch {}
    Save-Status
    if ($liveKey) {
        try {
            & $launcher -Frugal -Ctx 250000 -NoAdaptCtx -Bind 0.0.0.0 -ApiKey $liveKey
            $now = Get-CimInstance Win32_Process -Filter "Name='llama-server.exe'"
            Wait-Healthy (Get-Process -Id $now.ProcessId) 8099 180
            $status.live_pid = $now.ProcessId
            Write-Host "Live serving restored: pid $($now.ProcessId)"
        } catch {
            $status.live_restore_error = $_.Exception.ToString()
            Write-Host "[quant-ab] LIVE RESTORE ERROR: $($_.Exception.Message)" -ForegroundColor Red
        }
    }
    $status.finished = (Get-Date).ToString('o')
    Save-Status
}
exit 0
