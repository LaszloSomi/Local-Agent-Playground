<#
.SYNOPSIS
  One-time setup for the Agent 365 3rd-party agent demo (laptop or VM).
  Installs Python 3.12, Ollama + model, Jaeger, creates .venv, .env and the .env.agent1 / .env.agent2 overlays, and
  installs Microsoft's Agent 365 skills (used by scripts\Register-Agent.ps1 to create and register the agent).
#>
param(
    [string]$Model = "qwen2.5:7b",
    [string]$JaegerVersion = "2.21.0",
    [switch]$SkipOllama,
    [switch]$SkipAgent365Skills
)
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

function Have($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }

Write-Host "==> Python 3.12" -ForegroundColor Cyan
$py312 = $false
try { py -3.12 --version | Out-Null; $py312 = $LASTEXITCODE -eq 0 } catch {}
if (-not $py312) {
    winget install -e --id Python.Python.3.12 --scope user --silent --accept-package-agreements --accept-source-agreements
}

Write-Host "==> Virtual environment + packages" -ForegroundColor Cyan
if (-not (Test-Path .venv)) { py -3.12 -m venv .venv }
.\.venv\Scripts\python.exe -m pip install -q --upgrade pip
.\.venv\Scripts\python.exe -m pip install -q -r requirements.txt

if (-not $SkipOllama) {
    Write-Host "==> Ollama + $Model" -ForegroundColor Cyan
    $ollama = "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe"
    if (-not (Test-Path $ollama)) {
        winget install -e --id Ollama.Ollama --silent --accept-package-agreements --accept-source-agreements
    }
    if (-not (Get-Process ollama -ErrorAction SilentlyContinue)) {
        Start-Process $ollama -ArgumentList serve -WindowStyle Hidden
        Start-Sleep 5
    }
    & $ollama pull $Model
}

Write-Host "==> Jaeger $JaegerVersion (local trace viewer)" -ForegroundColor Cyan
$jdir = Join-Path $root "tools\jaeger"
if (-not (Test-Path "$jdir\jaeger.exe")) {
    New-Item -ItemType Directory -Force $jdir | Out-Null
    $zip = Join-Path $env:TEMP "jaeger.zip"
    Invoke-WebRequest "https://github.com/jaegertracing/jaeger/releases/download/v$JaegerVersion/jaeger-$JaegerVersion-windows-amd64.zip" -OutFile $zip
    Expand-Archive $zip -DestinationPath $jdir -Force
    Get-ChildItem $jdir -Recurse -Filter jaeger.exe | Select-Object -First 1 | Move-Item -Destination "$jdir\jaeger.exe" -Force
    Remove-Item $zip
}

if (-not (Test-Path .env)) {
    Copy-Item .env.example .env
    $secret = -join ((1..48) | ForEach-Object { '{0:x}' -f (Get-Random -Max 16) })
    (Get-Content .env) -replace '^SESSION_SECRET=.*', "SESSION_SECRET=$secret" | Set-Content .env
    Write-Host "Created .env (registration fills in the rest - see docs\02-register.md)" -ForegroundColor Yellow
}
if ((Test-Path .env.agent1.example) -and -not (Test-Path .env.agent1)) {
    Copy-Item .env.agent1.example .env.agent1
    Write-Host "Created .env.agent1 ({{AGENT_NAME}}-1, local-only on :8000)" -ForegroundColor Yellow
}
if ((Test-Path .env.agent2.example) -and -not (Test-Path .env.agent2)) {
    Copy-Item .env.agent2.example .env.agent2
    Write-Host "Created .env.agent2 ({{AGENT_NAME}} on :8001; registration writes its identity to .env)" -ForegroundColor Yellow
}

if (-not $SkipAgent365Skills) {
    # Registration only; the local agent runs without them, so a missing gh is a warning, not a failure.
    try { & (Join-Path $PSScriptRoot "Install-Agent365Skills.ps1") }
    catch { Write-Warning "Agent 365 skills not installed: $($_.Exception.Message) Install later: .\scripts\Install-Agent365Skills.ps1" }
}

Write-Host "`nSetup complete. Next: .\scripts\run.ps1 -EnvFile .env.agent1  ({{AGENT_NAME}}-1, local demo on :8000)" -ForegroundColor Green
Write-Host "Register with Agent 365: .\scripts\Register-Agent.ps1  (Microsoft's a365-setup skill, docs\02-register.md)" -ForegroundColor Green
