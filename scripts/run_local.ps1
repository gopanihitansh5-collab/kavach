#requires -Version 5.1
<#
.SYNOPSIS
  Run the Kavach main app (FastAPI + static web UI) from the project-local .venv.

.DESCRIPTION
  Starts app.py on the requested port, waits for GET /api/health, prints the URL and
  provider mode, then stays in the foreground until Ctrl+C / process exit. The child
  process is stopped in the finally block so no stray server is left behind.

.PARAMETER Port
  TCP port for the main app (default 8000).

.PARAMETER HostAddress
  Bind address (default 127.0.0.1).

.PARAMETER Reload
  Enable uvicorn auto-reload (development).

.PARAMETER Offline
  Force deterministic offline mode (KAVACH_OFFLINE=1) for this run only.

.PARAMETER TimeoutSec
  How long to wait for /api/health before giving up (default 60).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\run_local.ps1
  powershell -ExecutionPolicy Bypass -File scripts\run_local.ps1 -Port 8001 -Offline
#>
[CmdletBinding()]
param(
    [int]$Port = 8000,
    [string]$HostAddress = "127.0.0.1",
    [switch]$Reload,
    [switch]$Offline,
    [int]$TimeoutSec = 60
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
            $resp = Invoke-RestMethod -Uri $Url -TimeoutSec 2 -ErrorAction Stop
            return $resp
        } catch {
            Start-Sleep -Milliseconds 500
        }
    }
    return $null
}

$python = Join-Path $Root ".venv\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $python)) {
    Write-Fail "No .venv found at $python."
    Write-Host "  Run: powershell -ExecutionPolicy Bypass -File scripts\setup.ps1"
    exit 1
}
if (-not (Test-Path -LiteralPath (Join-Path $Root "app.py"))) {
    Write-Fail "app.py not found in $Root."
    exit 1
}
if (-not (Test-Path -LiteralPath (Join-Path $Root ".env"))) {
    Write-Warn "No .env configured; the app will run with whatever is in the environment (likely offline mode)."
}

if (-not (Test-PortFree -p $Port)) {
    Write-Fail "Port $Port is already in use. Pick another with -Port (for example -Port 8011)."
    exit 1
}

$healthUrl = "http://$($HostAddress):$($Port)/api/health"
$appUrl = "http://$($HostAddress):$($Port)/"
$argsList = @("app.py", "--host", $HostAddress, "--port", "$Port")
if ($Reload) { $argsList += "--reload" }

$oldOffline = $env:KAVACH_OFFLINE
if ($Offline) { $env:KAVACH_OFFLINE = "1" }

$proc = $null
try {
    Write-Host "Starting Kavach main app on $appUrl ..." -ForegroundColor Cyan
    $proc = Start-Process -FilePath $python -ArgumentList $argsList -WorkingDirectory $Root -NoNewWindow -PassThru
    $health = Wait-Health -Url $healthUrl -Seconds $TimeoutSec -Process $proc
    if (-not $health) {
        if ($proc.HasExited) {
            Write-Fail "App exited before becoming healthy (exit code $($proc.ExitCode)). See output above."
        } else {
            Write-Fail "No healthy response from $healthUrl within $TimeoutSec s."
        }
        exit 1
    }
    $mode = "unknown"
    $chain = @()
    $lastModel = "-"
    try {
        $mode = [string]$health.llm.mode
        if ($health.llm.chain) { $chain = @($health.llm.chain) }
        if ($health.llm.last_model) { $lastModel = [string]$health.llm.last_model }
    } catch { }
    Write-Ok "Health: $healthUrl -> status=$($health.status) llm.mode=$mode"
    if ($chain.Count -gt 0) { Write-Host ("         LLM chain: " + ($chain -join " -> ")) -ForegroundColor DarkGray }
    if ($lastModel -ne "-") { Write-Host "         last model: $lastModel" -ForegroundColor DarkGray }
    if ($mode -eq "offline") {
        Write-Warn "Offline mode: scoring/check flow work with deterministic templates; add NVIDIA_API_KEY to .env for live LLM."
    }
    Write-Host ""
    Write-Host "Kavach UI:  $appUrl" -ForegroundColor Green
    Write-Host "API health: $healthUrl" -ForegroundColor Green
    Write-Host "Mock UI:    $($appUrl)index.html?mock=1" -ForegroundColor DarkGray
    Write-Host "Press Ctrl+C to stop." -ForegroundColor Yellow
    Write-Host ""
    while (-not $proc.HasExited) { Start-Sleep -Milliseconds 500 }
    Write-Host "App process exited (code $($proc.ExitCode))." -ForegroundColor Yellow
} finally {
    if ($proc -and -not $proc.HasExited) {
        try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch { }
        Write-Host "Stopped Kavach main app (pid $($proc.Id))." -ForegroundColor DarkGray
    }
    $env:KAVACH_OFFLINE = $oldOffline
}
