<#
.SYNOPSIS
  Create and register the demo agent with Microsoft's Agent 365 skills, then finish the Entra wiring this demo needs.

.DESCRIPTION
  Uses Microsoft's guided setup skills (https://learn.microsoft.com/en-us/microsoft-agent-365/developer/agent-365-skills):
    1. Makes sure the skills are installed (scripts\Install-Agent365Skills.ps1).
    2. Prints the answers to give the skill for this demo.
    3. Starts GitHub Copilot CLI in the repo root with "set up this project for Agent 365". The a365-setup skill checks
       the prerequisites and the az sign-in, then make-a365-agent runs `a365 setup all --authmode obo`: agent
       blueprint, agent identity and Agent 365 registry record. Answer skip to the observability and WorkIQ
       add-ons, then type /exit after the final summary ("Agent provisioned with Agent 365").
    4. Checks a365.generated.config.json and runs Configure-Entra.ps1 -UseAzCli (web client app, consent, inheritable
       permissions including Agent365.Observability.OtelWrite, .env), then creates the .env.agent2 overlay if missing.

  Running the skill in VS Code or Claude Code instead? Ask the same there, then run this script with -SkipLaunch.

.PARAMETER AgentName      Name to give the skill: 3-20 letters, digits or hyphens, starting with a letter (the skill's
                          rule). The CLI names the objects "<name> Blueprint", "<name> Identity" and "<name> Agent".
                          Optional: without it, the skill asks (or reuses the existing agent).
.PARAMETER Prompt         What to ask the assistant. Default: "set up this project for Agent 365".
.PARAMETER PrintOnly      Print the answer sheet and the commands; start nothing (rehearsal).
.PARAMETER SkipLaunch     Don't start Copilot CLI (the skill already ran); verify the result and run Configure-Entra.ps1.
.PARAMETER SkipConfigure  Stop after the skill; run .\scripts\Configure-Entra.ps1 -UseAzCli yourself.

.EXAMPLE
  .\scripts\Register-Agent.ps1 -AgentName {{AGENT_NAME}}
  .\scripts\Register-Agent.ps1 -PrintOnly
  .\scripts\Register-Agent.ps1 -SkipLaunch
#>
[CmdletBinding()]
param(
    [ValidatePattern('^[A-Za-z][A-Za-z0-9-]{2,19}$')][string]$AgentName,
    [string]$Prompt = "set up this project for Agent 365",
    [switch]$PrintOnly,
    [switch]$SkipLaunch,
    [switch]$SkipConfigure
)
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$genPath = Join-Path $root "a365.generated.config.json"
$cfgPath = Join-Path $root "a365.config.json"

function Step($m) { Write-Host "==> $m" -ForegroundColor Cyan }
function Info($m) { Write-Host "    $m" }

$askPrompt = if ($AgentName) { "$Prompt. Use the agent name $AgentName." } else { $Prompt }
$existing = (Test-Path $cfgPath) -or (Test-Path $genPath)
$answers = [ordered]@{
    "Here's what we detected about your agent" = "yes (Python, LangChain, Agent (Non AI Teammate))"
}
if ($existing) { $answers["Existing Agent 365 config: what to do?"] = "1 Reuse (keep this agent) | 2 Create fresh (new agent)" }
$answers["Capabilities"]                             = "1 Register - the code already exports telemetry"
$answers["How will your agent authenticate?"]        = "1 On-behalf-of (OBO)"
$answers["Install missing prerequisites?"]           = "yes (.NET 8, a365 CLI, PowerShell 7, az, ...)"
$answers["Azure sign-in"]                            = "keep the az login account (demo tenant Global Administrator)"
$answers["Agent Name, Project directory"]            = "$(if ($AgentName) { $AgentName } else { '<3-20 letters, digits, hyphens>' }), current"
$answers["Where will your agent run?"]               = "3 Skip (the agent has its own web UI, no /api/messages)"
$answers["Dry run: does this look correct?"]         = "yes, if the command has --authmode obo and no App Service is planned"
$answers["Would you like to add observability now?"] = "skip (this demo exports OBO; Configure-Entra.ps1 adds OtelWrite)"
$answers["Would you like to add WorkIQ tools?"]      = "skip"

# ── 1. Skills ────────────────────────────────────────────────────────────────────
if (-not $SkipLaunch) { & (Join-Path $PSScriptRoot "Install-Agent365Skills.ps1") -WhatIf:$PrintOnly }

# ── 2. Answer sheet ──────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "  Answers for Microsoft's Agent 365 skill (this demo)" -ForegroundColor Yellow
foreach ($q in $answers.Keys) { Write-Host ("  {0,-48} -> {1}" -f $q, $answers[$q]) }
Write-Host "  After the final summary (Agent provisioned with Agent 365), type /exit to come back here." -ForegroundColor Yellow
Write-Host ""

if ($PrintOnly) {
    Info "Start it from ${root}:  copilot -i `"$askPrompt`"   (or ask the same in VS Code / Claude Code)"
    Info "Then: .\scripts\Register-Agent.ps1 -SkipLaunch   (checks the result, then Configure-Entra.ps1 -UseAzCli)"
    return
}

# ── 3. Run the skill ─────────────────────────────────────────────────────────────
$before = if (Test-Path $genPath) { (Get-Item $genPath).LastWriteTimeUtc } else { $null }
if (-not $SkipLaunch) {
    if (-not (Get-Command copilot -ErrorAction SilentlyContinue)) {
        throw "GitHub Copilot CLI not found. Install it (npm install -g @github/copilot), or ask the same in VS Code / Claude Code and re-run with -SkipLaunch."
    }
    Step "Starting GitHub Copilot CLI: $askPrompt"
    Push-Location $root   # the skill works on the current directory
    try { & copilot -i $askPrompt } finally { Pop-Location }
}

# ── 4. Check the result ──────────────────────────────────────────────────────────
Step "Checking what the skill created"
if (-not (Test-Path $genPath)) {
    throw "a365.generated.config.json not found in $root - 'a365 setup all' did not run here. Re-run this script, or use the manual CLI path (docs\02-register.md)."
}
$gen = Get-Content $genPath -Raw | ConvertFrom-Json
if (-not $gen.agentBlueprintId) { throw "No agentBlueprintId in a365.generated.config.json - setup did not finish. Re-run and answer 'yes' after the dry run." }
if ($before -and (Get-Item $genPath).LastWriteTimeUtc -eq $before) { Info "a365.generated.config.json unchanged by this run (Reuse) - continuing with the existing agent" }
Info "Blueprint:       $($gen.agentBlueprintId)"
Info "Agent identity:  $(if ($gen.agenticAppId) { $gen.agenticAppId } else { '(not recorded - Configure-Entra.ps1 looks it up)' })"
if ($gen.agentRegistrationId) { Info "Registry record: $($gen.agentRegistrationId)" }
else { Write-Host "    No registry record recorded. Add it: a365 setup all --agent-name <name> --agent-registration-only" -ForegroundColor Yellow }

if ($SkipConfigure) { Info "Next: .\scripts\Configure-Entra.ps1 -UseAzCli"; return }

# ── 5. Demo wiring ───────────────────────────────────────────────────────────────
# No -AgentName here: Configure-Entra.ps1 reads the name from the blueprint, which is right even if the skill reused an agent.
Step "Demo wiring: Configure-Entra.ps1 -UseAzCli"
$global:LASTEXITCODE = 0
& (Join-Path $PSScriptRoot "Configure-Entra.ps1") -UseAzCli
if ($LASTEXITCODE -ne 0) { Write-Host "`nConfigure-Entra.ps1 reported a problem (see above). Fix it, then re-run: .\scripts\Configure-Entra.ps1 -UseAzCli" -ForegroundColor Red; exit 1 }

$agent2Env = Join-Path $root ".env.agent2"
$agent2Example = Join-Path $root ".env.agent2.example"
if (-not (Test-Path $agent2Env) -and (Test-Path $agent2Example)) {
    Copy-Item $agent2Example $agent2Env
    Info "Created .env.agent2 ({{AGENT_NAME}} overlay: port 8001; its identity is in .env)"
} elseif ((Test-Path $agent2Env) -and (Select-String -Path $agent2Env -Pattern '^\s*AGENT365_AGENT_ID\s*=\s*\S' -Quiet)) {
    # Earlier layouts used .env.agent2 for a second instance. Overlay values win, so its ID would hide {{AGENT_NAME}}'s.
    Write-Host "    .env.agent2 sets its own AGENT365_AGENT_ID, which overrides {{AGENT_NAME}}'s identity in .env." -ForegroundColor Yellow
    Write-Host "    It's probably an instance overlay from an earlier layout. Rename it, then: Copy-Item .env.agent2.example .env.agent2" -ForegroundColor Yellow
}

Write-Host "`nRegistered {{AGENT_NAME}}. Next: .\scripts\run.ps1 -EnvFile .env.agent2, sign in at http://localhost:8001, then .\scripts\Test-Readiness.ps1 -Tenant" -ForegroundColor Green
Write-Host "{{AGENT_NAME}}-3 (same blueprint, DLP target): .\scripts\New-AgentInstance.ps1 -Name '{{AGENT_NAME}}-3 Agent' -Port 8002" -ForegroundColor DarkGray
