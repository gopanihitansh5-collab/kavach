#requires -Version 5.1
<#
.SYNOPSIS
  One-time (idempotent) setup for Kavach V2 on Windows.

.DESCRIPTION
  Creates a project-local .venv (Python 3.14 preferred, 3.13/3.12 fallback),
  installs requirements.txt, optionally creates .venv-voice with Python 3.13,
  copies .env.example to .env when .env is missing, and runs the offline test
  suite against throw-away temp databases.

.PARAMETER WithVoice
  Also create .venv-voice with Python 3.13 and install voice/requirements.txt.
  The voice extra is heavy (~pipecat, faster-whisper, piper-tts, onnxruntime).

.PARAMETER SkipTests
  Skip the offline pytest verification step.

.PARAMETER Python
  Explicit path to a Python interpreter for .venv (overrides auto-detection).

.PARAMETER VoicePython
  Explicit path to a Python 3.10-3.13 interpreter for .venv-voice.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
  powershell -ExecutionPolicy Bypass -File scripts\setup.ps1 -WithVoice
#>
[CmdletBinding()]
param(
    [switch]$WithVoice,
    [switch]$SkipTests,
    [string]$Python = "",
    [string]$VoicePython = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $Root

function Write-Step([string]$Message) { Write-Host ""; Write-Host "== $Message" -ForegroundColor Cyan }
function Write-Ok([string]$Message)   { Write-Host "  [ OK ] $Message" -ForegroundColor Green }
function Write-Warn([string]$Message) { Write-Host "  [WARN] $Message" -ForegroundColor Yellow }
function Write-Fail([string]$Message) { Write-Host "  [FAIL] $Message" -ForegroundColor Red }

function Get-PythonVersion {
    param([string]$Exe)
    if (-not $Exe -or -not (Test-Path -LiteralPath $Exe)) { return $null }
    $oldEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $out = & $Exe -c "import sys; print('%d.%d.%d' % sys.version_info[:3])" 2>$null
        if ($LASTEXITCODE -ne 0 -or -not $out) { return $null }
        $text = ($out | Select-Object -First 1).ToString().Trim()
        if ($text -match '^(\d+)\.(\d+)\.(\d+)$') {
            return [pscustomobject]@{ Text = $text; Major = [int]$Matches[1]; Minor = [int]$Matches[2]; Micro = [int]$Matches[3] }
        }
        return $null
    } catch {
        return $null
    } finally {
        $ErrorActionPreference = $oldEap
    }
}

function Find-Python {
    param([int]$MinMinor = 10, [int]$MaxMinor = 14, [string]$Explicit = "", [string]$EnvVar = "")
    $candidates = New-Object System.Collections.ArrayList
    if ($Explicit) { [void]$candidates.Add($Explicit) }
    if ($EnvVar) {
        $fromEnv = [Environment]::GetEnvironmentVariable($EnvVar)
        if ($fromEnv) { [void]$candidates.Add($fromEnv) }
    }
    $local = $env:LOCALAPPDATA
    if ($local) {
        foreach ($minor in @(14, 13, 12, 11, 10)) {
            if ($minor -lt $MinMinor -or $minor -gt $MaxMinor) { continue }
            [void]$candidates.Add((Join-Path $local "Python\pythoncore-3.$minor-64\python.exe"))
            [void]$candidates.Add((Join-Path $local "Programs\Python\Python3$minor\python.exe"))
            [void]$candidates.Add((Join-Path $local "Python\pythoncore-3.$minor-32\python.exe"))
        }
    }
    foreach ($minor in @(14, 13, 12, 11, 10)) {
        if ($minor -lt $MinMinor -or $minor -gt $MaxMinor) { continue }
        [void]$candidates.Add("C:\Python3$minor\python.exe")
    }
    $cmd = Get-Command python -ErrorAction SilentlyContinue
    if ($cmd -and $cmd.Source) { [void]$candidates.Add($cmd.Source) }
    $pyCmd = Get-Command py -ErrorAction SilentlyContinue
    if ($pyCmd -and $pyCmd.Source) {
        foreach ($minor in @(14, 13, 12, 11, 10)) {
            if ($minor -lt $MinMinor -or $minor -gt $MaxMinor) { continue }
            $oldEap = $ErrorActionPreference
            $ErrorActionPreference = "Continue"
            try {
                $exe = & $pyCmd.Source "-3.$minor" -c "import sys; print(sys.executable)" 2>$null
                if ($LASTEXITCODE -eq 0 -and $exe) { [void]$candidates.Add(($exe | Select-Object -First 1).ToString().Trim()) }
            } catch {
            } finally {
                $ErrorActionPreference = $oldEap
            }
        }
    }
    $seen = @{}
    foreach ($c in $candidates) {
        if (-not $c) { continue }
        $key = $c.ToLowerInvariant()
        if ($seen.ContainsKey($key)) { continue }
        $seen[$key] = $true
        $ver = Get-PythonVersion -Exe $c
        if ($ver -and $ver.Major -eq 3 -and $ver.Minor -ge $MinMinor -and $ver.Minor -le $MaxMinor) {
            return [pscustomobject]@{ Exe = $c; Version = $ver.Text; Minor = $ver.Minor }
        }
    }
    return $null
}

function Invoke-Checked {
    param([string]$Exe, [string[]]$Arguments, [string]$What)
    # Windows PowerShell 5.1 turns native stderr into a terminating error when
    # $ErrorActionPreference is Stop and stderr is piped; keep it Continue here and
    # rely on $LASTEXITCODE instead.
    $oldEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & $Exe @Arguments 2>&1 | ForEach-Object { Write-Host $_ }
    } finally {
        $ErrorActionPreference = $oldEap
    }
    if ($LASTEXITCODE -ne 0) {
        Write-Fail "$What failed (exit $LASTEXITCODE)."
        exit 1
    }
}

function Invoke-Capture {
    param([string]$Exe, [string[]]$Arguments)
    # Run a native command and return trimmed stdout+stderr as text; never throws on stderr.
    $oldEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $out = & $Exe @Arguments 2>&1 | Out-String
        return $out.Trim()
    } finally {
        $ErrorActionPreference = $oldEap
    }
}

function Test-Imports {
    param([string]$Exe, [string]$Modules)
    $text = Invoke-Capture -Exe $Exe -Arguments @("-c", "import $Modules; print('kavach-imports-ok')")
    return ($text -match 'kavach-imports-ok')
}

function New-Venv {
    param([string]$Name, [string]$BasePython, [string]$Requirements)
    $venvDir = Join-Path $Root $Name
    $venvPy = Join-Path $venvDir "Scripts\python.exe"
    if (Test-Path -LiteralPath $venvPy) {
        $cur = Get-PythonVersion -Exe $venvPy
        $want = Get-PythonVersion -Exe $BasePython
        if ($cur -and $want -and $cur.Text -ne $want.Text) {
            Write-Warn "$Name has Python $($cur.Text), requested $($want.Text). Delete '$Name' and re-run if you need the other version."
        } else {
            Write-Ok "$Name already exists (Python $($cur.Text))."
        }
    } else {
        Write-Host "  Creating $Name with Python $((Get-PythonVersion -Exe $BasePython).Text) ..."
        $oldEap = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            & $BasePython -m venv $venvDir 2>&1 | ForEach-Object { Write-Host $_ }
        } finally {
            $ErrorActionPreference = $oldEap
        }
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $venvPy)) {
            Write-Fail "Could not create $Name with '$BasePython'."
            exit 1
        }
        Write-Ok "Created $Name."
    }
    Write-Host "  Upgrading pip/setuptools/wheel in $Name ..."
    Invoke-Checked -Exe $venvPy -Arguments @("-m", "pip", "install", "--disable-pip-version-check", "--quiet", "--upgrade", "pip", "setuptools", "wheel") -What "pip upgrade in $Name"
    Write-Host "  Installing $Requirements into $Name (this can take a few minutes) ..."
    Invoke-Checked -Exe $venvPy -Arguments @("-m", "pip", "install", "--disable-pip-version-check", "-r", $Requirements) -What "pip install -r $Requirements"
    Write-Ok "$Name dependencies installed."
    return $venvPy
}

# --------------------------------------------------------------------------- main
Write-Host "Kavach V2 setup" -ForegroundColor White
Write-Host "Project: $Root"

Write-Step "1/4  Locate Python"
if (-not $Python) {
    $found = Find-Python -MinMinor 10 -MaxMinor 14 -EnvVar "KAVACH_PYTHON"
    if (-not $found) {
        Write-Fail "No Python 3.10-3.14 found. Install Python 3.14 (recommended) or 3.13 and re-run."
        exit 1
    }
    $Python = $found.Exe
    Write-Ok "Using Python $($found.Version) at $Python"
} else {
    $ver = Get-PythonVersion -Exe $Python
    if (-not $ver) { Write-Fail "Not a usable Python: $Python"; exit 1 }
    Write-Ok "Using Python $($ver.Text) at $Python"
}

Write-Step "2/4  Main environment (.venv) + requirements.txt"
$venvPy = New-Venv -Name ".venv" -BasePython $Python -Requirements "requirements.txt"

# Python 3.14 on Windows can hit a transient file lock (WinError 32) during a large install;
# one quiet, idempotent retry of the same requirements install is safe.
$coreModules = "fastapi, uvicorn, httpx, pydantic, numpy, sklearn, dotenv, pytest"
if (-not (Test-Imports -Exe $venvPy -Modules $coreModules)) {
    Write-Warn "Import check failed; retrying requirements install once ..."
    Invoke-Checked -Exe $venvPy -Arguments @("-m", "pip", "install", "--disable-pip-version-check", "-r", "requirements.txt") -What "pip install requirements.txt (retry)"
    if (-not (Test-Imports -Exe $venvPy -Modules $coreModules)) {
        Write-Fail "Core imports still failing in .venv."
        exit 1
    }
}
Write-Ok "Core imports OK: fastapi, uvicorn, httpx, pydantic, numpy, sklearn, dotenv, pytest"

Write-Step "3/4  Config (.env)"
$envPath = Join-Path $Root ".env"
$envExample = Join-Path $Root ".env.example"
if (Test-Path -LiteralPath $envPath) {
    Write-Ok ".env exists (left untouched)."
    $envText = Get-Content -LiteralPath $envPath -Raw
    $emptyKeys = @()
    foreach ($line in ($envText -split "\r?\n")) {
        if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*"?\s*"?\s*$') {
            if ($Matches[1] -notmatch '^(KAVACH_|AGENTIC_|HF_TOKEN)') { $emptyKeys += $Matches[1] }
        }
    }
    if ($emptyKeys.Count -gt 0) { Write-Warn ("Empty credential keys in .env: " + ($emptyKeys -join ", ")) }
} elseif (Test-Path -LiteralPath $envExample) {
    Copy-Item -LiteralPath $envExample -Destination $envPath
    Write-Warn "No .env found; copied .env.example -> .env. Fill in NVIDIA_API_KEY (and optional FALLBACK_*) to enable live LLM."
} else {
    Write-Warn "Neither .env nor .env.example is present; the app will start in offline mode."
}

Write-Step "4/4  Verify offline test suite"
if ($SkipTests) {
    Write-Warn "Skipped (-SkipTests)."
} else {
    $tmpAudit = Join-Path $env:TEMP ("kavach_setup_audit_{0}.db" -f $PID)
    $tmpCases = Join-Path $env:TEMP ("kavach_setup_cases_{0}.db" -f $PID)
    $oldOffline = $env:KAVACH_OFFLINE
    $oldAudit = $env:KAVACH_AUDIT_DB
    $oldCases = $env:KAVACH_CASES_DB
    try {
        $env:KAVACH_OFFLINE = "1"
        $env:KAVACH_AUDIT_DB = $tmpAudit
        $env:KAVACH_CASES_DB = $tmpCases
        $oldEap = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            $out = & $venvPy -m pytest -q 2>&1
            $code = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $oldEap
        }
        $tail = ($out | Select-Object -Last 6) -join [Environment]::NewLine
        Write-Host $tail
        if ($code -ne 0) {
            Write-Fail "Offline pytest failed (exit $code)."
            exit 1
        }
        Write-Ok "Offline pytest passed."
    } finally {
        $env:KAVACH_OFFLINE = $oldOffline
        $env:KAVACH_AUDIT_DB = $oldAudit
        $env:KAVACH_CASES_DB = $oldCases
        foreach ($f in @($tmpAudit, $tmpCases, "$tmpAudit-wal", "$tmpAudit-shm", "$tmpCases-wal", "$tmpCases-shm")) {
            if (Test-Path -LiteralPath $f) { Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue }
        }
    }
}

if ($WithVoice) {
    Write-Step "Optional  Voice environment (.venv-voice) + voice/requirements.txt"
    $voiceFound = $null
    if ($VoicePython) {
        $vp = Get-PythonVersion -Exe $VoicePython
        if ($vp -and $vp.Major -eq 3 -and $vp.Minor -ge 10 -and $vp.Minor -le 13) {
            $voiceFound = [pscustomobject]@{ Exe = $VoicePython; Version = $vp.Text; Minor = $vp.Minor }
        } else {
            Write-Fail "VoicePython must be Python 3.10-3.13 (pipecat/piper wheels); got '$VoicePython'."
            exit 1
        }
    } else {
        $voiceFound = Find-Python -MinMinor 10 -MaxMinor 13 -EnvVar "KAVACH_VOICE_PYTHON"
    }
    if (-not $voiceFound) {
        Write-Fail "No Python 3.10-3.13 found for .venv-voice. Install Python 3.13 and re-run with -WithVoice."
        exit 1
    }
    Write-Ok "Voice Python $($voiceFound.Version) at $($voiceFound.Exe)"
    $voicePy = New-Venv -Name ".venv-voice" -BasePython $voiceFound.Exe -Requirements (Join-Path "voice" "requirements.txt")
    $voiceModules = "pipecat, faster_whisper, piper, fastapi, uvicorn, av"
    if (-not (Test-Imports -Exe $voicePy -Modules $voiceModules)) {
        Write-Fail "Voice imports failed in .venv-voice. See messages above."
        exit 1
    }
    Write-Ok "Voice imports OK: pipecat, faster-whisper, piper-tts, av"
} else {
    Write-Host ""
    Write-Host "  Voice env not requested. To add it later: powershell -ExecutionPolicy Bypass -File scripts\setup.ps1 -WithVoice" -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "Setup complete." -ForegroundColor Green
Write-Host "Next: powershell -ExecutionPolicy Bypass -File scripts\run_local.ps1 -Port 8000"
if ($WithVoice) { Write-Host "  or: powershell -ExecutionPolicy Bypass -File scripts\run_all.ps1 -Port 8000" }
