<#
.SYNOPSIS
  Install (or update) Microsoft's Agent 365 skills, which this demo uses to create and register agents.

.DESCRIPTION
  Microsoft publishes guided-setup skills for coding assistants in https://github.com/microsoft/agent365-skills
  (Learn: https://learn.microsoft.com/en-us/microsoft-agent-365/developer/agent-365-skills).
  scripts\Register-Agent.ps1 starts them with "set up this project for Agent 365": a365-setup checks the
  prerequisites and the az sign-in, then make-a365-agent runs `a365 setup all` (blueprint, agent identity,
  Agent 365 registry record).

  Idempotent: does nothing when `gh skill list` already shows agent365/a365-setup and agent365/make-a365-agent
  for the chosen assistant and scope. Restart the assistant after a first install so it loads the skills.

.PARAMETER Agent   Assistant to install for: github-copilot (Copilot CLI and VS Code, default) or claude-code.
.PARAMETER Scope   user (default: every repository on this machine) or project (this repository only,
                   .agents\skills or .claude\skills, both git-ignored).
.PARAMETER Update  Re-download the latest release even when the skills are already installed.
.PARAMETER WhatIf  Show what would run without installing anything.

.EXAMPLE
  .\scripts\Install-Agent365Skills.ps1
  .\scripts\Install-Agent365Skills.ps1 -Update
  .\scripts\Install-Agent365Skills.ps1 -Agent claude-code
#>
[CmdletBinding()]
param(
    [ValidateSet("github-copilot", "claude-code")][string]$Agent = "github-copilot",
    [ValidateSet("user", "project")][string]$Scope = "user",
    [switch]$Update,
    [switch]$WhatIf
)
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$SkillRepo = "microsoft/agent365-skills"
$Required = @("agent365/a365-setup", "agent365/make-a365-agent")

function Have($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Info($m) { Write-Host "    $m" }

Write-Host "==> Microsoft Agent 365 skills ($SkillRepo) for $Agent, $Scope scope" -ForegroundColor Cyan
if (-not (Have gh)) { throw "GitHub CLI (gh) not found. Install it (winget install GitHub.cli), run 'gh auth login', then re-run." }

function Get-InstalledAgent365Skills {
    # Windows PowerShell 5.1 turns redirected native stderr into terminating errors under "Stop"
    $prevEap = $ErrorActionPreference; $ErrorActionPreference = "Continue"
    try { $out = & gh skill list 2>&1; $code = $LASTEXITCODE } finally { $ErrorActionPreference = $prevEap }
    if ($code -ne 0) {
        throw "'gh skill' is not available ($("$($out | Select-Object -First 1)".Trim())). Update the GitHub CLI: winget upgrade GitHub.cli"
    }
    # name <TAB> agents <TAB> scope <TAB> source
    foreach ($l in $out) {
        $c = "$l" -split "`t"
        if ($c.Count -ge 3 -and $c[0] -like "agent365/*" -and ($c[1] -split ',\s*') -contains $Agent -and $c[2] -eq $Scope) { $c[0] }
    }
}

$installed = @(Get-InstalledAgent365Skills)
$missing = @($Required | Where-Object { $_ -notin $installed })
if (-not $missing -and -not $Update) {
    Info "already installed: $(($installed | Sort-Object) -join ', ')"
    Info "update later with: .\scripts\Install-Agent365Skills.ps1 -Update"
    return
}

$ghArgs = @("skill", "install", $SkillRepo, "--all", "--agent", $Agent, "--scope", $Scope)
if ($Update -or $installed) { $ghArgs += "--force" }
if ($WhatIf) { Info "[WhatIf] gh $($ghArgs -join ' ')"; return }

Push-Location $root   # project scope installs into this repository
try { & gh @ghArgs; $code = $LASTEXITCODE } finally { Pop-Location }
if ($code -ne 0) { throw "gh skill install failed (exit $code). Sign in with 'gh auth login' and retry." }

$installed = @(Get-InstalledAgent365Skills)
$missing = @($Required | Where-Object { $_ -notin $installed })
if ($missing) { throw "Installed, but 'gh skill list' does not show: $($missing -join ', ')" }
Info "installed: $(($installed | Sort-Object) -join ', ')"
Write-Host "    Restart your assistant (Copilot CLI, VS Code or Claude Code) so it loads the new skills." -ForegroundColor Yellow
