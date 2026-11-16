# Registration: Agent 365 skills, a365 CLI, Entra wiring, registry

Customer-facing walkthrough: `docs/02-register.md` in the template. This file is the operator's cheat sheet.

## Prerequisites

- Microsoft's [Agent 365 skills](https://learn.microsoft.com/en-us/microsoft-agent-365/developer/agent-365-skills)
  (`microsoft/agent365-skills`). `scripts\Install-Agent365Skills.ps1` installs them for GitHub Copilot (user scope) with
  `gh skill install … --all`; `setup.ps1` and `Register-Agent.ps1` call it. Needs a GitHub CLI that has `gh skill`
  (`winget upgrade GitHub.cli`, `gh auth login`) and GitHub Copilot CLI (`npm install -g @github/copilot`), or VS Code or
  Claude Code (`-Agent claude-code`).
- .NET 8+ and `dotnet tool install -g Microsoft.Agents.A365.DevTools.Cli` (validated with 1.1.174). The skill offers to install them.
- `az login --tenant <domain> --allow-no-subscriptions` **before** the skill. Demo tenants often have no Azure subscription.
  Without it the CLI opens a Windows sign-in (WAM) dialog; complete it and don't kill it. If Conditional Access blocks
  that sign-in, the skill falls back to device code.
- Agent ID Developer (or higher) to create the blueprint. Global Admin, or Application Admin plus Cloud App Admin, for consent.
  Admin consent for inheritable permissions needs Global Admin or Privileged Role Admin.
- At least one user with an **assigned** E7 or Agent 365 license.
- Frontier or preview enrollment as required by the tenant. `a365 setup requirements` (manual path) warns about it. Azure hosting checks can be ignored for a local agent.

## Sequence (Microsoft's Agent 365 skill, the default)

```powershell
az login --tenant <domain> --allow-no-subscriptions
.\scripts\Register-Agent.ps1 -AgentName <Name> -PrintOnly   # rehearsal: prints the answer sheet, starts nothing
.\scripts\Register-Agent.ps1 -AgentName <Name>              # skills -> Copilot CLI -> checks -> Configure-Entra.ps1 -UseAzCli
.\scripts\Test-Readiness.ps1 -Tenant
```

`Register-Agent.ps1` runs `copilot -i "set up this project for Agent 365. Use the agent name <Name>."` in the repo root.
It's interactive: run it in a real console and let the user answer and approve each command the assistant proposes.

| Skill question | Answer for this template |
|---|---|
| Here's what we detected about your agent (Python, LangChain, Agent) | yes |
| I found an existing Agent 365 config *(only when one exists)* | 1 Reuse keeps that agent and skips `a365 setup all`; 2 Create fresh makes a new one |
| Capabilities | 1 Register (the code already exports telemetry) |
| How will your agent authenticate? | 1 On-behalf-of (OBO) |
| Agent name and project directory | `<Name>` (3–20 letters, digits, hyphens, starting with a letter), current directory |
| Where will your agent run? | 3 Skip (own web UI, no `/api/messages`) |
| Dry run: does this look correct? | yes, if it is `a365 setup all --agent-name <Name> --authmode obo` with no App Service |
| Add observability now? / Add WorkIQ tools? | skip both (SKILL.md rules) |

After "✅ Agent provisioned with Agent 365!" type `/exit`; the script checks `a365.generated.config.json` and runs
`Configure-Entra.ps1 -UseAzCli`. Switches: `-SkipLaunch` (the skill already ran, in VS Code, Claude Code or because you
invoked `a365-setup` yourself), `-SkipConfigure` (stop after the skill), `-Prompt` (other wording).

What the two skills do:
- `a365-setup` detects the stack and asks for the capability and auth mode. It checks .NET, the a365 CLI, PowerShell 7
  and `az`, and looks for the tenant's "Agent 365 CLI" client app by display name. If there isn't one, the CLI uses
  Microsoft's managed app. It does **not** run `a365 setup requirements`. Detection is cached for 60 minutes in
  `.a365-workspace-detection.local.json` (git-ignored).
- `make-a365-agent` asks for the name, project directory and hosting target, shows the dry run and runs `a365 setup all`.
  Then it offers the `instrument-observability` and WorkIQ add-ons; skip both.

**No `a365.config.json`.** The skill runs the CLI config-free and leaves only `a365.generated.config.json`, which has no
`tenantId`. The template scripts handle this:
- Later `a365` commands get `--agent-name <Name>` and `--tenant-id`: `setup permissions custom` (Configure-Entra),
  `query-entra` (Test-Readiness -Tenant) and `cleanup` (reset -Tenant). `AGENT365_AGENT_NAME` in `.env` holds the name.
- Configure-Entra gets the tenant from `az account show` and the name from the blueprint (`<Name> Blueprint`). For the
  secret it tries `.env`, then the DPAPI-protected generated config (decrypted for the current Windows user), then the
  CLI's `CONNECTIONS__…CLIENTSECRET`. Only if none works does it mint a 30-day `local-demo` secret.

## Manual CLI path (fallback)

Use this when Copilot CLI or `gh skill` isn't available, or to show the raw CLI. It creates the same objects:

```powershell
a365 config init                                    # writes a365.config.json (tenantId, clientAppId, display names)
a365 setup requirements
a365 setup all --agent-name <Name> --authmode obo --dry-run
a365 setup all --agent-name <Name> --authmode obo   # may show a WAM sign-in window
.\scripts\Configure-Entra.ps1 -UseAzCli -WhatIf     # preview
.\scripts\Configure-Entra.ps1 -UseAzCli             # web client, consent, inheritable perms, .env
.\scripts\Test-Readiness.ps1 -Tenant
```

## What `a365 setup all` leaves behind

Either path creates the following and writes `a365.generated.config.json`:
- Blueprint, blueprint SP, `access_agent_as_user` scope and secret.
- Agent identity.
- Registry entry. If it's missing, run `a365 setup all --agent-name <Name> --agent-registration-only`.
- OtelWrite grant on older CLI versions only. Configure-Entra adds it either way.

The generated file contains `agentBlueprintId`, `agenticAppId`, `agentRegistrationId` and `agentBlueprintClientSecret`.
When `agentBlueprintClientSecretProtected` is true, the secret is DPAPI-encrypted for the Windows user who ran setup.
Only that user, on that machine, can decrypt it. Configure-Entra does that, so a fresh clone or a VM needs `.env` or a
new secret. `completed: false` can persist even after a successful run. Check
`%LOCALAPPDATA%\Microsoft.Agents.A365.DevTools.Cli\logs\a365.setup.log` for "Setup completed successfully".
It logs "Skipping Federated Identity Credential creation (no MSI…)" for local agents, which is expected.

Never commit these files: `.env`, `a365.config.json`, `a365.generated.config.json` and `.a365-workspace-detection.local.json`.
Skills installed at project scope go to `.agents/` or `.claude/`. The template `.gitignore` covers all of these.

## Inheritable permissions (agent identities inherit from the blueprint)

```powershell
a365 setup permissions custom --resource-app-id 00000003-0000-0000-c000-000000000000 `
  --scopes "Content.Process.User,ContentActivity.Write,ProtectionScopes.Compute.User"     # Purview SDK
a365 setup permissions custom --resource-app-id 9b975845-388f-4429-889e-eab1ef63949c --scopes "Agent365.Observability.OtelWrite"
a365 setup permissions custom --resource-app-id 8578e004-a5c6-46e7-913e-12f58912df43 --scopes "Connectivity.Connections.Read"  # optional, Power Platform
```

Each command adds the required resource access, an AllPrincipals grant from the blueprint SP and the inheritable scopes, then verifies them.
It's idempotent and resolves `a365.config.json` / `a365.generated.config.json` from the current directory. Config-free (skill)
runs also need `--agent-name <Name> --tenant-id <tenant>`. `Configure-Entra.ps1` loops `$InheritablePermissions` and adds
those flags when there's no `a365.config.json`.
In the Entra portal, the agent identity shows the permissions as "Inherited from parent".
To read them back: `GET https://graph.microsoft.com/beta/applications/{bpObjectId}/microsoft.graph.agentIdentityBlueprint/inheritablePermissions`.

**Portal gotcha:** inheritance is resolved at token time. The agent identity's Enterprise application → Permissions blade lists only
explicit `oauth2PermissionGrants` and app role assignments, so it can look empty, or show only the admin's `Principal` grants from
`--authmode obo`, while tokens still work. Customers expect it to match the blueprint, so run `scripts\Sync-AgentPermissions.ps1`.
It copies each blueprint `AllPrincipals` grant, filtered to its inheritable scopes, and each inheritable app role assignment
(observability `OtelWrite` role `8f71190c-…`) to every agent ID in `.env`/`.env.agent*`. It's idempotent and uses the az token,
which has `DelegatedPermissionGrant.ReadWrite.All` and `AppRoleAssignment.ReadWrite.All`. `Configure-Entra.ps1` and
`New-AgentInstance.ps1` call it.

**Every `a365` invocation** (even `--version`) queries `api.nuget.org/v3-flatcontainer/microsoft.agents.a365.devtools.cli` for updates.
On corp devices with Defender network protection, that pops a "blocked" toast each time. It's harmless, but prefer Graph for read-only checks.

## More agent instances on the same blueprint

The skill and the CLI create only the first agent identity. `scripts\New-AgentInstance.ps1 -Name "<X> Agent" -Port 8002` adds more (the demo adds `DemoAgent3 Agent`), idempotently:

1. Identity: get a blueprint client-credentials token (`client_id`=blueprint, the blueprint secret, scope Graph `.default`), then
   `POST /beta/serviceprincipals/Microsoft.Graph.AgentIdentity` with header `OData-Version: 4.0` and body
   `{displayName, agentIdentityBlueprintId, "sponsors@odata.bind": [user], "owners@odata.bind": [user]}`. Admin tokens can list
   identities (`/beta/servicePrincipals/microsoft.graph.agentIdentity?$filter=agentIdentityBlueprintId eq '<bp>'`) but creation uses the blueprint token.
2. Add `http://localhost:<port>/auth/callback` to the web client's `web.redirectUris` (PATCH, az token).
3. Registry: `POST /beta/copilot/agentRegistrations` with required `displayName, createdBy, sourceCreatedDateTime, sourceLastModifiedDateTime`
   plus `ownerIds, agentIdentityId, agentIdentityBlueprintId, sourceAgentId`. It needs delegated `AgentRegistration.ReadWrite.All`, which az lacks.
   `scripts\agent_registry.py` signs in as the presenter through an Agent 365 CLI client app, trying these in order:
   - `a365.config.json` `clientAppId` (manual path).
   - The tenant's own "Agent 365 CLI" app, via MSAL loopback in the system browser. This avoids the WAM window-handle problem.
   - Microsoft's managed app `f54280f4-395e-4ea8-9e48-bf2d4952aa14`, via the Windows broker (`msal[broker]`) or device code.

   Override with `New-AgentInstance.ps1 -ClientAppId <appId> -RegistryAuth browser|broker|device`; `-SkipRegistry` skips the step.
   Whether the managed app's token carries the registry scope is unverified. If it fails, use a tenant app or add the record in the admin center.
   The record ID equals the agent identity ID. GET-by-id works, but collection GET returns 404.
4. Write a `.env.agent<N>` overlay (APP_PORT, WEB_REDIRECT_URI, AGENT365_AGENT_ID/NAME, AGENT365_REGISTRATION_ID). `config.py` loads
   `AGENT_ENV_FILE` before `.env`, and `run.ps1 -EnvFile` sets it. Name the session cookie per port; localhost cookies are shared across ports.
5. Permissions are inherited, so there's no new consent. `New-AgentInstance.ps1` also runs `Sync-AgentPermissions.ps1` so the portal shows them. Verify with T1 (`fmi_path`=new ID), then an agent app token for the observability API; it should carry the `OtelWrite` role.
6. `New-PurviewDlpDemo.ps1` sets the policy `-Locations` to the DemoAgent3 overlay (`-EnvFile`, default `.env.agent3`), or to every instance with `-AllInstances` (Set-DlpCompliancePolicy replaces the set).

## Why Configure-Entra exists

- The `--authmode obo` grants are `consentType=Principal`, covering only the admin. Other users need an AllPrincipals grant or inheritance.
- The CLI doesn't create a browser-capable client. Blueprints and agent identities can't do `/authorize`.
- It writes the real IDs to `.env`, so spans carry the real `gen_ai.agent.id` and `microsoft.tenant.id` instead of the
  `local-dev-agent` placeholders.
- It works for both registration paths, with or without `a365.config.json`. `scripts\dev\Test-ConfigureEntra.ps1` checks both offline.
- `-IdsOnly` copies IDs without making Graph calls. `-UseAzCli` reuses the az token, whose `scp` includes Application.ReadWrite.All,
  DelegatedPermissionGrant.ReadWrite.All and AppRoleAssignment.ReadWrite.All.

## Verify the registry (read-only)

- `GET /beta/copilot/agentRegistrations/{agentRegistrationId}` needs AgentRegistration.Read(Write).All. That scope isn't in the az token,
  so use `Connect-MgGraph -ClientId <app> -Scopes AgentRegistration.ReadWrite.All`. `<app>` is `a365.config.json` `clientAppId`
  (manual path) or the tenant's "Agent 365 CLI" app (`az ad app list --display-name "Agent 365 CLI" --query "[0].appId" -o tsv`).
  If the tenant has none, check the admin center instead. The legacy `/beta/agentRegistry/agentInstances` returns 404.
- `GET /beta/servicePrincipals/{agentId}/microsoft.graph.agentIdentity` returns `agentIdentityBlueprintId`, sponsors and owners.
- M365 admin center → Agents → All agents shows the agent. Entra → Agent ID → Agent identities shows the identity.

## Graph and PowerShell pitfalls

- `oauth2PermissionGrants` can be filtered only by `clientId`, `resourceId` or `principalId`.
- `servicePrincipals?$filter=appId eq '<non-guid>'` returns HTTP 400. Never pass placeholders, especially in `-WhatIf` paths.
- PowerShell variable names are case-insensitive (`$g` vs `$G`). Use names like `$GraphBase`.
- `az rest` on Windows mangles `?` and `(`. Use `az account get-access-token --resource-type ms-graph` and then `Invoke-RestMethod`.
- `Connect-MgGraph` and `Connect-IPPSSession` WAM prompts fail in embedded or background terminals ("window handle must be configured").
  Run them in a real console window, or open the terminal canvas for the user.

## Cleanup

`.\scripts\reset.ps1` resets local state. `.\scripts\reset.ps1 -Tenant` also runs `a365 cleanup --agent-name <Name> [--tenant-id <tenant>]`
(no `a365.config.json` needed; the name and tenant come from `.env`) and deletes the `<Name>-WebClient` app via Connect-MgGraph.
Deletion needs explicit user approval; preview with `a365 cleanup --agent-name <Name> --dry-run`. `a365 cleanup` refuses
when it can't find `<Name>`'s blueprint and a local `a365.generated.config.json` points at a different one. Fix the name, or
remove the stale file. Before registering again with the skill, answer **2 Create fresh**, or delete `a365.generated.config.json`.
