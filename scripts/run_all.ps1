#requires -Version 5.1
<#
.SYNOPSIS
  Run the Kavach main app and (when available) the optional voice agent service together.

.DESCRIPTION
  Starts the main app from .venv on -Port and the voice service from .venv-voice on
  -VoicePort. Waits for /api/health and, when the voice env exists, /voice/health.
  Both child processes are stopped when this script exits or Ctrl+C is pressed.
  If .venv-voice is missing, only the main app runs (with a clear notice).

.PARAMETER Port
  Main app port (default 8000).

.PARAMETER VoicePort
  Voice service port (default 8010). Ignored when no .venv-voice exists or -NoVoice is set.

.PARAMETER Offline
  Force deterministic offline mode on the main app for this run only.

.PARAMETER NoVoice
  Do not start the voice service even if .venv-voice exists.

.PARAMETER TimeoutSec
  Health-check timeout for the main app (default 60).

.PARAMETER VoiceTimeoutSec
  Health-check timeout for the voice service; first run may download Whisper/Piper models (default 240).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\run_all.ps1
  powershell -ExecutionPolicy Bypass -File scripts\run_all.ps1 -Port 8001 -NoVoice
#>
[CmdletBinding()]
param(
    [int]$Port = 8000,
    [int]$VoicePort = 8010,
    [switch]$Offline,
    [switch]$NoVoice,
    [int]$TimeoutSec = 60,
    [int]$VoiceTimeoutSec = 240
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $Root

function Write-Ok([string]$m)   { Write-Host "  [ OK ] $m" -ForegroundColor Green }
function Write-Warn([string]$m) { Write-Host "  [WARN] $m" -ForegroundColor Yellow }
function Write-Fail([string]$m) { Write-Host "  [FAIL] $m" -ForegroundColor Red }

function Test-PortFree {
    param([int]$p)
    $listener = $null
    try {
        $listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $p)
        $listener.Start()
        return $true
    } catch {
        return $false
    } finally {
        if ($listener) { try { $listener.Stop() } catch { } }
    }
}

function Wait-Health {
    param([string]$Url, [int]$Seconds, [System.Diagnostics.Process]$Process)
    $deadline = (Get-Date).AddSeconds($Seconds)
    while ((Get-Date) -lt $deadline) {
        if ($Process -and $Process.HasExited) { return $null }
        try {
            return (Invoke-RestMethod -Uri $Url -TimeoutSec 2 -ErrorAction Stop)
        } catch {
            Start-Sleep -Milliseconds 500
        }
    }
    return $null
}

function Stop-Child {
    param([System.Diagnostics.Process]$Process, [string]$Label)
    if ($Process -and -not $Process.HasExited) {
        try { Stop-Process -Id $Process.Id -Force -ErrorAction SilentlyContinue } catch { }
        Write-Host "Stopped $Label (pid $($Process.Id))." -ForegroundColor DarkGray
    }
}

$mainPy = Join-Path $Root ".venv\Scripts\python.exe"
$voicePy = Join-Path $Root ".venv-voice\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $mainPy)) {
    Write-Fail "No .venv found. Run: powershell -ExecutionPolicy Bypass -File scripts\setup.ps1"
    exit 1
}
if (-not (Test-Path -LiteralPath (Join-Path $Root "app.py"))) {
    Write-Fail "app.py not found in $Root."
    exit 1
}

$useVoice = ((-not $NoVoice) -and (Test-Path -LiteralPath $voicePy))
if ($NoVoice) {
    Write-Host "Voice service disabled (-NoVoice)." -ForegroundColor DarkGray
} elseif (-not $useVoice) {
    Write-Warn ".venv-voice not found; running the main app only."
    Write-Host "        Add voice later with: powershell -ExecutionPolicy Bypass -File scripts\setup.ps1 -WithVoice" -ForegroundColor DarkGray
}

if (-not (Test-PortFree -p $Port)) {
    Write-Fail "Port $Port is already in use. Pick another with -Port (for example -Port 8011)."
    exit 1
}
if ($useVoice -and -not (Test-PortFree -p $VoicePort)) {
    Write-Fail "Voice port $VoicePort is already in use. Pick another with -VoicePort."
    exit 1
}
if ($useVoice -and $VoicePort -eq $Port) {
    Write-Fail "Port and VoicePort must differ."
    exit 1
}

$healthUrl = "http://127.0.0.1:$($Port)/api/health"
$appUrl = "http://127.0.0.1:$($Port)/"
$voiceHealthUrl = "http://127.0.0.1:$($VoicePort)/voice/health"
$voiceUrl = "http://127.0.0.1:$($VoicePort)/"

$oldOffline = $env:KAVACH_OFFLINE
if ($Offline) { $env:KAVACH_OFFLINE = "1" }

$mainProc = $null
$voiceProc = $null
try {
    Write-Host "Starting Kavach main app on $appUrl ..." -ForegroundColor Cyan
    $mainProc = Start-Process -FilePath $mainPy -ArgumentList @("app.py", "--host", "127.0.0.1", "--port", "$Port") -WorkingDirectory $Root -NoNewWindow -PassThru
    $health = Wait-Health -Url $healthUrl -Seconds $TimeoutSec -Process $mainProc
    if (-not $health) {
        Write-Fail "Main app did not become healthy on $healthUrl within $TimeoutSec s."
        if ($mainProc.HasExited) { Write-Host "  Main app exited early (code $($mainProc.ExitCode)). See output above." }
        exit 1
    }
    $mode = "unknown"
    try { $mode = [string]$health.llm.mode } catch { }
    Write-Ok "Main health OK (llm.mode=$mode)"

    if ($useVoice) {
        Write-Host "Starting Kavach voice service on $voiceUrl (warming Whisper/Piper; first run may download models) ..." -ForegroundColor Cyan
        $voiceProc = Start-Process -FilePath $voicePy -ArgumentList @("-m", "uvicorn", "voice.server:app", "--host", "127.0.0.1", "--port", "$VoicePort") -WorkingDirectory $Root -NoNewWindow -PassThru
        $vhealth = Wait-Health -Url $voiceHealthUrl -Seconds $VoiceTimeoutSec -Process $voiceProc
        if (-not $vhealth) {
            if ($voiceProc.HasExited) {
                Write-Fail "Voice service exited before becoming healthy (code $($voiceProc.ExitCode)). See output above."
            } else {
                Write-Fail "Voice service did not become healthy on $voiceHealthUrl within $VoiceTimeoutSec s."
                Write-Host "        It may still be downloading Whisper/Piper models. Check HF_TOKEN in .env and network access." -ForegroundColor DarkGray
            }
            exit 1
        }
        Write-Ok "Voice health OK ($voiceHealthUrl)"
    }

    Write-Host ""
    Write-Host "Kavach UI:     $appUrl" -ForegroundColor Green
    Write-Host "API health:    $healthUrl" -ForegroundColor Green
    if ($useVoice) {
        Write-Host "Voice UI:      $voiceUrl" -ForegroundColor Green
        Write-Host "Voice health:  $voiceHealthUrl" -ForegroundColor Green
    }
    Write-Host "Press Ctrl+C to stop all services." -ForegroundColor Yellow
    Write-Host ""

    while ($true) {
        if ($mainProc.HasExited) { Write-Host "Main app exited (code $($mainProc.ExitCode))." -ForegroundColor Yellow; break }
        if ($useVoice -and $voiceProc.HasExited) { Write-Host "Voice service exited (code $($voiceProc.ExitCode)); main app is still running." -ForegroundColor Yellow; $useVoice = $false }
        Start-Sleep -Milliseconds 500
    }
} finally {
    Stop-Child -Process $voiceProc -Label "voice service"
    Stop-Child -Process $mainProc -Label "main app"
    $env:KAVACH_OFFLINE = $oldOffline
}
