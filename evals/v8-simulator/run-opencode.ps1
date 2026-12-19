param(
    [string]$WorkDir = 'C:\v8-eval\run-qwen4-20261216',
    [string]$ResultDir = (Join-Path $PSScriptRoot '..\..\results\raw\qwen\v8-eval-20261216'),
    [string]$SessionId = 'sesv8evalqwen420261216',
    [string]$Model = 'qwen4/qwen4-35b-a3b',
    [string]$BaseUrl = 'http://127.0.0.1:8099/v1',
    [string]$LogName = 'opencode.jsonl',
    [string]$SpecPath = (Join-Path $PSScriptRoot 'SPEC.md'),
    [string]$ReasoningEffort = 'xhigh',
    [int]$ReasoningBudget = 0,
    [int]$OutputLimit = 65536,
    [int]$TimeoutMinutes = 30,
    [switch]$Continue,
    # Isolate OpenCode from the user's global config/skills (~/.agents/skills, AGENTS.md, etc.).
    # Reduces the fresh-eval system prompt from ~18 KB to ~12.6 KB with no unrelated skills.
    [switch]$CleanProfile,
    [string]$Prompt = ''
)

$ErrorActionPreference = 'Stop'
if (-not $env:QWEN_API_KEY) { throw 'Set QWEN_API_KEY for the keyed local llama-server before running.' }

$specSrc = $SpecPath
New-Item -ItemType Directory -Force -Path $WorkDir | Out-Null
$specDst = Join-Path $WorkDir 'SPEC.md'
if (-not (Test-Path $specDst)) { Copy-Item -LiteralPath $specSrc -Destination $specDst }

$configPath = Join-Path $WorkDir 'opencode.json'
if (-not (Test-Path $configPath)) {
    $reasoningBudgetField = ''
    if ($ReasoningBudget -gt 0 -and $ReasoningEffort -notin @('off', 'none')) {
        $reasoningBudgetField = ',' + "`n" + '              "reasoning_budget_tokens": ' + $ReasoningBudget
    }
    $enableThinkingFlag = if ($ReasoningEffort -in @('off', 'none')) { 'false' } else { 'true' }
    $cfg = @"
{
  "`$schema": "https://opencode.ai/config.json",
  "providers": {
    "qwen4": {
      "name": "Local Qwen4",
      "env": ["QWEN_API_KEY"],
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": {
        "baseURL": "$BaseUrl",
        "timeout": 1800000
      },
      "models": {
        "qwen4-35b-a3b": {
          "name": "Qwen4 35B A3B IQ1_S (local)",
          "modelID": "Qwen4-35B-A3B",
          "capabilities": { "tools": true, "input": ["text"], "output": ["text"] },
          "limit": { "context": 250112, "output": $OutputLimit },
          "body": {
            "chat_template_kwargs": {
              "enable_thinking": $enableThinkingFlag,
              "reasoning_effort": "$ReasoningEffort"
            }$reasoningBudgetField
          }
        }
      }
    }
  }
}
"@
    Set-Content -LiteralPath $configPath -Value $cfg -Encoding utf8
}

$exe = (Get-Command opencode.exe -ErrorAction SilentlyContinue).Source
if (-not $exe) { $exe = Join-Path $env:APPDATA 'npm\node_modules\@opencode\cli\bin\opencode.exe' }
if (-not (Test-Path $exe)) { throw "opencode.exe not found at $exe" }

New-Item -ItemType Directory -Force -Path $ResultDir | Out-Null
$out = Join-Path $ResultDir $LogName
$err = Join-Path $ResultDir ([IO.Path]::GetFileNameWithoutExtension($LogName) + '.err.log')
if (-not $Prompt) {
    if ($Continue) {
        $Prompt = 'Continue implementing the project from SPEC.md in the current directory. Split large file writes into smaller chunks if needed. Build and verify the project when done, and finish with the Korean report required by the spec.'
    } else {
        $Prompt = 'Read SPEC.md in this directory and implement the complete project it specifies from scratch in the current directory. Do not ask questions; make reasonable decisions, build and verify the project, and finish with the Korean report required by the spec.'
    }
}

$argStr = 'run --standalone --auto --session "' + $SessionId + '" --title "V8 Three.js eval - Qwen4 35B A3B IQ1_S" --format json -m "' + $Model + '" "' + $Prompt.Replace('"', '\"') + '"'
$t0 = Get-Date
if ($CleanProfile) {
    $profHome = Join-Path $env:LOCALAPPDATA (Join-Path 'Temp\opencode\profiles' $SessionId)
    New-Item -ItemType Directory -Force -Path $profHome | Out-Null
    Write-Output "clean profile: $profHome"
    $p = Start-Process -FilePath $exe -ArgumentList $argStr -WorkingDirectory $WorkDir -RedirectStandardOutput $out -RedirectStandardError $err -PassThru -WindowStyle Hidden -Environment @{ USERPROFILE = $profHome; HOME = $profHome }
} else {
    $p = Start-Process -FilePath $exe -ArgumentList $argStr -WorkingDirectory $WorkDir -RedirectStandardOutput $out -RedirectStandardError $err -PassThru -WindowStyle Hidden
}
$finished = $p.WaitForExit($TimeoutMinutes * 60000)
if (-not $finished) {
    & taskkill /PID $p.Id /T /F | Out-Null
    "opencode timed out after $TimeoutMinutes min (pid $($p.Id) killed)"
    exit 124
}
$code = $p.ExitCode
"opencode exit: $code ($([math]::Round(((Get-Date)-$t0).TotalSeconds,1)) s)"
Get-Content $err -Tail 20 -ErrorAction SilentlyContinue
exit $code
