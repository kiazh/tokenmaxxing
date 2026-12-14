# Host mode: turn this PC into a dedicated Qwen server.
#
# Double-click tools\HOST-MODE.cmd (or the "Turn On Qwen Server" desktop shortcut).
# It closes every GPU consumer except Tailscale, restarts Explorer to release dwm's stale
# window buffers, makes sure Tailscale is up, then starts the server and prints the URLs.
# Parsec is stopped LAST, after the server is healthy, so this remote session drops at the
# end by design - reconnect via the MacBook API client, not the desktop.
#
#   pwsh -File tools\host-mode.ps1              # Frugal profile (default, sub-8,000 MiB)
#   pwsh -File tools\host-mode.ps1 -Max         # Max profile (8,415 MiB)
#   pwsh -File tools\host-mode.ps1 -KeepParsec  # leave Parsec running (less free VRAM)

param(
    [switch]$Max,
    [switch]$Frugal,
    [switch]$KeepParsec
)

$ErrorActionPreference = 'SilentlyContinue'
$root = 'C:\Users\kiash\inkling-500k'
$keyFile = Join-Path $env:TEMP 'opencode\api-key.txt'

# Self-elevate: killing the Tailscale service and other users' processes needs admin.
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    $args = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
    if ($Max) { $args += ' -Max' }
    if ($Frugal) { $args += ' -Frugal' }
    if ($KeepParsec) { $args += ' -KeepParsec' }
    Start-Process pwsh -Verb RunAs -ArgumentList $args
    return
}

Write-Host '=== Qwen host mode ===' -ForegroundColor Cyan

Write-Host '[1/7] Stopping any running server / tunnel...'
Get-Process llama-server, ngrok, cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 3

Write-Host '[2/7] Closing GPU-heavy apps (Tailscale is left alone)...'
foreach ($name in @('chrome','Discord','Steam','steamwebhelper','wallpaper32','wallpaperui',
                    'RadeonSoftware','AMDRSSrcExt','Spotify','msedge','msedgewebview2','LM Studio')) {
    Get-Process -Name $name -ErrorAction SilentlyContinue | Stop-Process -Force
}
Start-Sleep -Seconds 4

Write-Host '[3/7] Restarting Explorer to release dwm window buffers...'
Get-Process explorer -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 5
Start-Process explorer.exe
Start-Sleep -Seconds 8

Write-Host '[4/7] Tailscale up, Ultimate Performance power plan...'
$svc = Get-Service Tailscale -ErrorAction SilentlyContinue
if ($svc -and $svc.Status -ne 'Running') { Start-Service Tailscale }
& tailscale up 2>$null | Out-Null
Start-Sleep -Seconds 6
powercfg -s e9a42b02-d5df-448d-aa00-03f14749eb61 2>$null | Out-Null

$c = Get-Counter '\GPU Process Memory(*)\Dedicated Usage' -ErrorAction SilentlyContinue
$free = [int](10224 - ($c.CounterSamples | Measure-Object CookedValue -Sum).Sum / 1MB)
$tsIp = (& tailscale ip -4 2>$null | Select-Object -First 1)
$lanIp = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -match '^192\.168\.' } | Select-Object -First 1).IPAddress
Write-Host "    free VRAM: $free MiB   tailscale: $tsIp   lan: $lanIp"

Write-Host '[5/7] Starting Qwen server...'
if (-not (Test-Path $keyFile)) {
    New-Item -ItemType Directory -Force (Split-Path $keyFile) | Out-Null
    [guid]::NewGuid().ToString('N').Substring(0, 24) | Set-Content -Path $keyFile -Encoding ascii
}
$key = (Get-Content $keyFile -Raw).Trim()
$mode = if ($Max) { '-Max' } else { '-Frugal' }
& pwsh -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'tools\qwen-serve.ps1') `
    $mode -Ctx 250000 -NoAdaptCtx -Bind 0.0.0.0 -ApiKey $key

Write-Host '[6/7] Starting public tunnel (cloudflared)...'
$cfDir = Join-Path $env:LOCALAPPDATA 'qwen-host'
$cfExe = Join-Path $cfDir 'cloudflared.exe'
New-Item -ItemType Directory -Force $cfDir | Out-Null
if (-not (Test-Path $cfExe)) {
    $seed = Join-Path $env:TEMP 'opencode\cloudflared.exe'
    if (Test-Path $seed) { Copy-Item $seed $cfExe -Force }
    else { curl.exe -L -o $cfExe 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' 2>$null }
}
$tunUrl = $null
if (Test-Path $cfExe) {
    $cfErr = Join-Path $cfDir 'cloudflared.err.log'
    Start-Process -FilePath $cfExe -ArgumentList @('tunnel', '--url', 'http://127.0.0.1:8099', '--no-autoupdate') `
        -RedirectStandardOutput (Join-Path $cfDir 'cloudflared.out.log') -RedirectStandardError $cfErr -NoNewWindow
    for ($i = 0; $i -lt 24 -and -not $tunUrl; $i++) {
        Start-Sleep -Seconds 5
        $m = Select-String -Path $cfErr -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($m) { $tunUrl = $m.Matches[0].Value }
    }
}
if ($tunUrl) {
    $tunUrl | Set-Content (Join-Path ([Environment]::GetFolderPath('Desktop')) 'qwen-tunnel-url.txt') -Encoding ascii
    Write-Host "    Public URL: $tunUrl"
} else {
    Write-Host '    tunnel failed to start (see %LOCALAPPDATA%\qwen-host\cloudflared.err.log)' -ForegroundColor Yellow
}

Write-Host '[7/7] Raising server priority, done. Server:' -ForegroundColor Green
Get-Process llama-server -ErrorAction SilentlyContinue | ForEach-Object { $_.PriorityClass = 'High' }
Write-Host "    API (Tailscale): http://$tsIp`:8099/v1"
Write-Host "    API (LAN)      : http://$lanIp`:8099/v1"
if ($tunUrl) { Write-Host "    API (Public)   : $tunUrl/v1" }
Write-Host "    API key        : $key"
Write-Host "    Chat UI        : http://$tsIp`:8099"

if (-not $KeepParsec) {
    Write-Host 'Stopping Parsec now (this remote session will drop - use the API from the MacBook).' -ForegroundColor Yellow
    Start-Sleep -Seconds 3
    Get-Process parsecd, pservice -ErrorAction SilentlyContinue | Stop-Process -Force
}
Read-Host 'Press Enter to close'
