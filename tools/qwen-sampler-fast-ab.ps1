$ErrorActionPreference = 'Stop'
$root = 'C:\Users\kiash\inkling-500k'
$launcher = Join-Path $root 'tools/qwen-serve.ps1'
$res = Join-Path $root 'results/raw/qwen/sampler-fast-ab-20261216'
New-Item -ItemType Directory -Force -Path $res | Out-Null
$oldExe = Join-Path $env:LOCALAPPDATA 'Temp/opencode/llama-server-before-samplerfast.exe'
$newExe = Join-Path $root 'llama-fuse/build-vulkan/bin/llama-server.exe'
$lora = 'E:\models-ablit\stock\Qwen4-35B-A3B-abliterated-P3-LoRA-r2-F16.gguf'
$model = 'E:\models-ablit\stock\Qwen4-35B-A3B-UD-IQ1_S-00001-of-00002.gguf'
$port = 8101
$key = 'a8672ea6ac8d4cdc86233e58'
Remove-Item Env:\QWEN_API_KEY -ErrorAction SilentlyContinue

$prompts = [ordered]@{
    duration_code = @{ prompt = "Write a Python function ``parse_duration(s)`` converting strings like '1h30m15s' to total seconds, raising ValueError on malformed input. Code only."; n = 500 }
    limiter_code = @{ prompt = "Write a Python function ``token_bucket_rate_limiter`` as a class with ``allow(tokens)`` and refill logic using time.monotonic, thread-safe with a lock. Code only."; n = 400 }
    story_lighthouse = @{ prompt = "Write a vivid 400-word story about a lighthouse keeper on a stormy night."; n = 400 }
}

function Wait-Healthy($proc, [int]$p, [int]$timeoutSec = 150) {
    $deadline = (Get-Date).AddSeconds($timeoutSec)
    do {
        if ($proc.HasExited) { throw "server exited with code $($proc.ExitCode)" }
        try { $h = Invoke-RestMethod "http://127.0.0.1:$p/health" -TimeoutSec 3; if ($h.status -eq 'ok') { return } } catch {}
        Start-Sleep -Milliseconds 500
    } while ((Get-Date) -lt $deadline)
    throw "server not healthy on $p"
}

function Run-Arm([string]$label, [string]$exe, [int]$order) {
    $plan = & $launcher -ConfigOnly -Frugal -Ctx 250000 -NoAdaptCtx -Port $port -Model $model -Lora $lora -ServerExe $exe 6>$null
    $child = @{}
    foreach ($name in $plan.Environment.Keys) { $child[$name] = $plan.Environment[$name] }
    $outLog = Join-Path $res "$label.$order.out.log"
    $errLog = Join-Path $res "$label.$order.err.log"
    $p = Start-Process -FilePath $plan.Executable -ArgumentList $plan.Argv -Environment $child -PassThru -WindowStyle Hidden -RedirectStandardOutput $outLog -RedirectStandardError $errLog
    try {
        Wait-Healthy $p $port 150
        try { $p.PriorityClass = 'High' } catch {}
        Start-Sleep -Seconds 10
        $sha = [Security.Cryptography.SHA256]::Create()
        $probeList = @(
            @{ task='duration_code'; run=1 }, @{ task='duration_code'; run=2 }, @{ task='duration_code'; run=3 },
            @{ task='limiter_code'; run=1 }, @{ task='story_lighthouse'; run=1 }
        )
        foreach ($pr in $probeList) {
            $task = $pr.task
            $payload = @{
                model='Qwen4-35B-A3B';
                messages=@(@{role='user'; content=$prompts[$task].prompt});
                n_predict=$prompts[$task].n; max_tokens=$prompts[$task].n;
                temperature=0.2; seed=42; stream=$false;
                chat_template_kwargs=@{enable_thinking=$false; reasoning_effort='off'}
            } | ConvertTo-Json -Depth 6
            $t0 = Get-Date
            $r = Invoke-RestMethod "http://127.0.0.1:$port/v1/chat/completions" -Method Post -ContentType 'application/json' -Body $payload -TimeoutSec 300
            $wall = [math]::Round(((Get-Date)-$t0).TotalSeconds,2)
            $tm = $r.timings
            $text = $r.choices[0].message.content
            $hash = [Convert]::ToHexString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($text)))
            $row = [ordered]@{
                arm=$label; order=$order; exe=(Split-Path -Leaf $exe); task=$task; run=$pr.run
                tok_s=[math]::Round($tm.predicted_per_second,2); predicted_n=$tm.predicted_n; prompt_n=$tm.prompt_n
                prompt_tps=[math]::Round($tm.prompt_per_second,2)
                draft_accepted=$tm.draft_n_accepted; draft_n=$tm.draft_n
                acceptance=if($tm.draft_n -gt 0){[math]::Round($tm.draft_n_accepted/$tm.draft_n,4)}else{$null}
                wall_s=$wall; content_len=$text.Length; content_sha256=$hash
            }
            $row | ConvertTo-Json -Compress | Add-Content -Path (Join-Path $res 'probes.jsonl') -Encoding utf8
            Write-Host ("{0} order={1} {2}#{3} {4} tok/s pred={5} acc={6}/{7} sha={8}" -f $label,$order,$task,$pr.run,$row.tok_s,$row.predicted_n,$tm.draft_n_accepted,$tm.draft_n,$hash.Substring(0,12))
        }
    } finally {
        if ($p -and -not $p.HasExited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue; try { $p.WaitForExit(15000) | Out-Null } catch {} }
        Start-Sleep -Seconds 4
    }
}

try {
    $existing = Get-CimInstance Win32_Process -Filter "Name='llama-server.exe'"
    if ($existing) { foreach ($e in $existing) { Stop-Process -Id $e.ProcessId -Force -ErrorAction SilentlyContinue }; Start-Sleep -Seconds 2 }
    Run-Arm 'old' $oldExe 1
    Run-Arm 'new' $newExe 1
    Run-Arm 'old' $oldExe 2
    Run-Arm 'new' $newExe 2
} finally {
    try {
        & $launcher -Frugal -Ctx 250000 -NoAdaptCtx -Bind 0.0.0.0 -ApiKey $key
        $now = Get-CimInstance Win32_Process -Filter "Name='llama-server.exe'"
        if ($now) {
            $proc = Get-Process -Id $now.ProcessId -ErrorAction SilentlyContinue
            if ($proc) { Wait-Healthy $proc 8099 180 }
            Write-Host "Live serving restored: pid $($now.ProcessId)"
        }
    } catch { Write-Host "LIVE RESTORE ERROR: $($_.Exception.Message)" }
}
exit 0
