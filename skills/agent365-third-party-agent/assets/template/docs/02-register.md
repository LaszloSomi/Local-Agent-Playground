# 02 – Register the agent in Entra ID and Agent 365

> 📊 Diagrams for this walkthrough: [00-diagrams.html](00-diagrams.html) (open in a browser)

Goal: turn the local agent into a **governed, registered agent**. It gets an Entra Agent ID
(blueprint → agent identity), appears in the Agent 365 registry, users sign in to it with Entra ID, and it's
enabled for both Microsoft SDKs it's built with:

- **Agent 365 Observability SDK** (OpenTelemetry): needs `Agent365.Observability.OtelWrite`.
- **Purview SDK** (Graph Purview APIs, `agent/purview.py`): needs Graph `ProtectionScopes.Compute.User`,
  `Content.Process.User` and `ContentActivity.Write`. This is how prompts and responses reach Purview for DLP;
  OpenTelemetry doesn't evaluate prompt/response policies.

Registration has two parts, and `scripts\Register-Agent.ps1` runs both:

1. **Microsoft's Agent 365 skill creates the agent** (step 2). You ask a coding assistant to *"set up this project
   for Agent 365"*. Microsoft's [Agent 365 Skills](https://learn.microsoft.com/en-us/microsoft-agent-365/developer/agent-365-skills)
   check the prerequisites, then run the Agent 365 CLI (`a365 setup all`) to create the blueprint, the agent identity
   and the registry record. This is the path Microsoft's
   [quickstart](https://learn.microsoft.com/en-us/microsoft-agent-365/developer/get-started) uses. The manual CLI
   commands remain available as a fallback (step 2b).
2. **`Configure-Entra.ps1` adds what this demo needs** (step 4): browser sign-in, tenant-wide consent, and both sets
   of scopes as **inheritable permissions** on the blueprint, so every agent identity created from it gets them.

```mermaid
flowchart LR
  R["Register-Agent.ps1"] --> CP["GitHub Copilot CLI<br/>'set up this project for Agent 365'"]
  CP --> S1["a365-setup skill<br/>prerequisites · az sign-in · stack · OBO"]
  S1 --> S2["make-a365-agent skill<br/>a365 setup all --authmode obo"]
  S2 --> GEN[("a365.generated.config.json<br/>blueprint · agent identity · registry")]
  GEN --> CE["Configure-Entra.ps1 -UseAzCli<br/>web client · consent · inheritable permissions · .env"]
```

```mermaid
flowchart TB
  subgraph Entra["Microsoft Entra ID"]
    BP["Agent identity blueprint<br/>{{AGENT_NAME}} Blueprint<br/>exposes api://blueprint/access_agent_as_user"]
    AI["Agent identity<br/>{{AGENT_NAME}} Identity<br/>= gen_ai.agent.id"]
    WC["App registration<br/>{{AGENT_NAME}}-WebClient<br/>(the browser UI)"]
    BP -- "creates + inheritable permissions" --> AI
    WC -- "delegated: access_agent_as_user" --> BP
  end
  AI == "inherited (OBO), Graph: ProtectionScopes.Compute.User<br/>Content.Process.User, ContentActivity.Write" ==> PUR[Purview SDK: Graph Purview APIs]
  AI -. "inherited (OBO): Agent365.Observability.OtelWrite" .-> OBS[Agent 365 Observability API]
  REG[(Agent 365 registry<br/>M365 admin center > Agents)] -. lists .- BP
```

**Why three objects?** A blueprint is the *template and credential holder*, and it carries the inheritable
permissions. The agent identity is the *runtime principal*, and it's what Defender, Purview and the registry show.
Blueprints and agent identities can't run an interactive `/authorize` sign‑in, so a normal app registration (the web
client) signs the user in and requests a token for the blueprint. The agent then exchanges that token
(OBO) for two tokens as the agent identity: a Graph token for the Purview SDK and an observability token for the exporter.

## 0. Prerequisites (check before the customer call)

| Requirement | How to check |
|---|---|
| Global Administrator in the demo tenant (or Agent ID Developer + GA for consent) | Entra admin center → Roles |
| Agent 365 enabled | M365 admin center → **Agents** is visible |
| **E7 or Agent 365 license *assigned* to at least one user** (otherwise telemetry is dropped silently) | M365 admin center → Billing → Licenses |
| Azure CLI | `az version` |
| GitHub CLI with `gh skill` (preview), signed in | `gh skill --help` and `gh auth status`. Update with `winget upgrade GitHub.cli` |
| GitHub Copilot CLI, which `Register-Agent.ps1` starts (or VS Code agent mode, or Claude Code) | `copilot --version`. Install with `npm install -g @github/copilot` |
| Microsoft's Agent 365 skills | `.\scripts\Install-Agent365Skills.ps1` (`setup.ps1` already ran it; `-Update` gets the latest). `gh skill list` shows `agent365/a365-setup`, `agent365/make-a365-agent`, … |
| PowerShell 7, .NET 8+ SDK and the Agent 365 CLI | `pwsh --version`, `a365 --version`. The skill offers to install what's missing; by hand: `dotnet tool install --global Microsoft.Agents.A365.DevTools.Cli` |
| Graph PowerShell (only for `Configure-Entra.ps1` without `-UseAzCli`) | `Install-Module Microsoft.Graph.Authentication -Scope CurrentUser` |
| The agent runs locally | [01-run-agent.md](01-run-agent.md) |

> Run every command below **from the repo root**. The skill and the CLI write `a365.generated.config.json` to the
> current directory, and `Configure-Entra.ps1` reads it from there. Install the skills **before** the customer call:
> the assistant must be restarted after a first install.

## 1. Sign in to the tenant

```powershell
az login --tenant <tenant-id-or-domain> --allow-no-subscriptions
az account show --query "{tenant:tenantId, user:user.name}" -o table
```

The skill checks this sign-in too and offers to switch account or tenant. Signing in first also stops the
Agent 365 CLI from waiting on a Windows sign-in dialog that never appears.

> **"No subscriptions found for …"** means the tenant has no Azure subscription. That's normal for an
> M365 demo tenant and has nothing to do with the E7 license or the Global Admin role.
> `--allow-no-subscriptions` signs in at tenant level, which is all this localhost‑only demo needs.
> If a prerequisite check (the skill's, or `a365 setup requirements` on the manual path) reports **Azure** checks as
> failed, you can ignore them; the Azure subscription is only needed for hosting (App Service), which this demo skips.
> Pass `--tenant-id <guid>` to the `a365` commands if tenant auto‑detection fails.

*Talk track:* "Microsoft's Agent 365 skill drives the Agent 365 CLI, which uses your Azure CLI sign‑in. Nothing is
installed in Azure for this agent; it stays on this laptop. We only create identities in Entra."

## 2. Register with Microsoft's Agent 365 skill

```powershell
.\scripts\Register-Agent.ps1 -AgentName {{AGENT_NAME}}     # rehearse first with -PrintOnly
```

This first registration is **{{AGENT_NAME}}**, the observable agent in the demo story ({{AGENT_NAME}}-1 stays local-only;
{{AGENT_NAME}}-3 is added to the same blueprint in step 6). The skill accepts 3–20 letters, digits and hyphens, starting
with a letter, so any name such as `Contoso-Weather` works too. The CLI
names the objects after it: `<AgentName> Blueprint`, `<AgentName> Identity` and the registry entry
`<AgentName> Agent`. `Configure-Entra.ps1` adds `<AgentName>-WebClient`. The screens in this walkthrough show `{{AGENT_NAME}}`.
If a name is longer than 20 characters, register it with the manual CLI (step 2b), which accepts longer names.

| Step | What `Register-Agent.ps1` does |
|---|---|
| Skills | Runs `Install-Agent365Skills.ps1`, which installs `microsoft/agent365-skills` with `gh skill install` unless `gh skill list` already shows them |
| Answer sheet | Prints the answers for this demo (below) |
| The skill | Starts GitHub Copilot CLI in the repo root with *"set up this project for Agent 365. Use the agent name `<AgentName>`."* `a365-setup` checks the tools, the `az` sign-in and the stack, then hands over to `make-a365-agent`, which shows the `a365 setup all --authmode obo` dry run and runs it once you confirm |
| Check | Reads `a365.generated.config.json` and prints the blueprint, agent identity and registry record IDs |
| Demo wiring | Runs `Configure-Entra.ps1 -UseAzCli` (step 4) |

Copilot CLI asks before it runs each command. Approve the `az`, `a365`, `dotnet` and `winget` commands, or allow
them for the session. To pause between the skill and the demo wiring (for example, to show checkpoints A and B
first), add `-SkipConfigure` and run step 4 yourself.

Answers for this demo:

| The skill asks | Answer |
|---|---|
| *Here's what we detected about your agent* (Python, LangChain, *Agent (Non AI Teammate)*, observability already wired) | **yes** |
| *I found an existing Agent 365 config* *(only when one exists)* | **1 Reuse** keeps the current agent and skips `a365 setup all` (straight to the add-on questions); **2 Create fresh** creates a new one |
| Capabilities | **1 Register**. The code already exports telemetry and calls the Purview SDK |
| *How will your agent authenticate when calling downstream APIs?* | **1 On-behalf-of (OBO)**, so traces, Purview audit and Conditional Access are per user |
| Install missing prerequisites? | **yes** |
| Azure sign-in | Keep the step 1 account: the demo tenant's Global Administrator |
| *Agent Name*, *Project directory* | `<AgentName>`, **current** |
| *Where will your agent run?* | **3 Skip**. The agent has its own web UI and no `/api/messages` endpoint |
| *Here's what `a365 setup all` will create. Does this look correct?* | **yes**, after reading the plan with the customer (below). The command should include `--authmode obo` |
| *Would you like to add observability now?* | **skip** (see *Why skip* below) |
| *Would you like to add WorkIQ tools?* | **skip** |

After the final summary (*✅ Agent provisioned with Agent 365!*), type `/exit`. The script picks up from there.
`a365 setup all` takes 2–3 minutes, and the assistant may show no output until it finishes.

Read the dry-run plan aloud with the customer. Expected output (CLI 1.1.x, no Azure subscription):

```
1. Prerequisites            validate (Azure CLI, PowerShell modules)
2. Blueprint                create (multi-tenant): {{AGENT_NAME}} Blueprint
                              create service principal
                              create client secret
                              create federated identity credential (FIC)
                              create managed identity
3. Inheritable Permissions  skipped (permissions set directly on agent identity)
4. Agent identity           create: {{AGENT_NAME}} Identity
5. Permission Grants        delegated grants - attempted programmatically for the signed-in principal
6. Agent Registration       register: {{AGENT_NAME}} Agent
7. Messaging endpoint       skipped (non-M365 agent)
8. Project settings         write to appsettings.json
```

What each line means for this demo:

| Step | Note |
|---|---|
| 2 FIC / managed identity | Only used when the agent is hosted in Azure. With no App Service, the CLI logs *"Skipping Federated Identity Credential creation (no MSI Principal ID provided)"*. That's expected. |
| 2 client secret | Stored in `a365.generated.config.json`, DPAPI‑protected on Windows (the skill doesn't display it). `Configure-Entra.ps1` decrypts and reuses it, or the plaintext copy the CLI may add to `.env` as `CONNECTIONS__SERVICE_CONNECTION__SETTINGS__CLIENTSECRET`. It only mints its own `local-demo` secret if neither is usable. |
| 3 inheritable skipped | With `--authmode obo` the CLI puts permissions directly on the agent identity. `Configure-Entra.ps1` (step 4) then configures blueprint inheritance so agent identities inherit the Purview SDK, observability and Power Platform scopes. |
| 5 grants for the signed‑in principal | Covers only you. `Configure-Entra.ps1` adds tenant‑wide consent so Alice and Bob work too. |
| 7 endpoint skipped | Correct: you answered **3 Skip**. This is a standard (non‑Teams) agent on localhost. |
| 8 appsettings.json | Written for .NET projects; this Python app ignores it (it's git‑ignored). The CLI may also append a block of `CONNECTIONS__*` / `AGENT365OBSERVABILITY__*` variables to `.env`. Leave them: they're harmless, and `Configure-Entra.ps1` can read the blueprint secret out of them. |

> If the dry run plans an Azure App Service, answer **no**. This demo is localhost‑only: start again and answer
> **3 Skip** for where the agent runs, or use the granular CLI path:
> `a365 setup blueprint -n <AgentName> --no-endpoint`, then
> `a365 setup all -n <AgentName> --authmode obo --agent-registration-only`.

A Windows sign‑in (WAM) dialog may appear for consent. Sign in as the GA.

`--authmode obo` means the agent acts **on behalf of the signed‑in user**, so each trace is attributed
to a real person. That's what makes Purview audit and Conditional Access (Phase 2) meaningful.

> **Why skip the skill's observability add-on?** The agent already contains the Agent 365 Observability SDK
> (`agent/telemetry.py`, `agent/a365_callbacks.py`) and exports with an OBO token for the signed-in user.
> Microsoft's `instrument-observability` skill would send telemetry with an app-only (S2S) token instead, which needs
> no observability permission. This demo keeps its OBO exporter, so it needs `Agent365.Observability.OtelWrite`,
> which newer `a365 setup all` versions no longer grant. `Configure-Entra.ps1` adds it in step 4.

**VS Code or Claude Code instead of Copilot CLI?** Print the answer sheet with `.\scripts\Register-Agent.ps1 -PrintOnly`,
ask *"set up this project for Agent 365"* in VS Code agent mode or Claude Code, then run
`.\scripts\Register-Agent.ps1 -SkipLaunch`. That checks the result and runs `Configure-Entra.ps1`. For Claude Code,
install the skills with `.\scripts\Install-Agent365Skills.ps1 -Agent claude-code`.

**Validate (optional).** After step 4, ask the assistant to *"validate this Agent 365 integration"*. Microsoft's
`a365-code-validator` skill runs a read-only, code-level check of the instrumentation and the Entra artifacts.

## 2b. Alternative: register with the Agent 365 CLI by hand

Use this when the customer's organization doesn't allow coding assistants, in a nonstandard environment, or to
troubleshoot. It runs the same CLI the skill runs, so the dry run and the result match step 2.

```powershell
a365 config init                 # writes the git-ignored a365.config.json: test tenant, existing agent, no Azure hosting
a365 setup requirements          # roles, the Agent 365 CLI client app, tenant readiness: fix anything red
a365 setup all --agent-name <AgentName> --authmode obo --dry-run
a365 setup all --agent-name <AgentName> --authmode obo
.\scripts\Configure-Entra.ps1 -UseAzCli                    # step 4
```

Review the generated configuration before continuing, and never copy another operator's config or secrets into a
new tenant. The skill runs the same `a365 setup all --agent-name …` without `a365.config.json`; the scripts in this
repo work either way.

## 3. Check the registration

### ✅ Checkpoint A: Entra admin center

<https://entra.microsoft.com> → **Agent ID** (Entra ID → Agents):

- **Agent blueprints** → `{{AGENT_NAME}} Blueprint`. Show the owner or sponsor, and the credentials tab.
- **All agent identities** → `{{AGENT_NAME}} Identity`. Note its **App ID**; this is the value
  you'll see as `AgentId` in Defender later.

### ✅ Checkpoint B: Agent 365 registry

<https://admin.cloud.microsoft> → **Agents** → **All agents**: `{{AGENT_NAME}}` is listed.
Open it and show the publisher, the identity, and the fact that admins can block it here without touching the code.

### Verify CLI setup and registry (read-only)

`a365.generated.config.json` can show `"completed": false` even after a successful blueprint-only
(`--authmode obo`) run. Don't rely on that flag. Check these instead (after step 4,
`.\scripts\Test-Readiness.ps1 -Tenant` runs the `query-entra` checks for you):

```powershell
$name = "<AgentName>"     # AGENT365_AGENT_NAME in .env after step 4
a365 setup all --agent-name $name --authmode obo --dry-run   # every phase should say "reuse" or "skipped", never "create"
a365 query-entra instance-scopes --agent-name $name          # agent identity -> maven-prod: Agent365.Observability.OtelWrite
Select-String "$env:LOCALAPPDATA\Microsoft.Agents.A365.DevTools.Cli\logs\a365.setup.log" -Pattern 'Setup Summary' -Context 0,9
```

`query-entra blueprint-scopes` lists the blueprint's **inheritable permissions** after
`Configure-Entra.ps1` runs (step 4): Microsoft Graph `Content.Process.User`, `ContentActivity.Write`,
`ProtectionScopes.Compute.User` (Purview SDK), `maven-prod` `Agent365.Observability.OtelWrite`, and
Power Platform API `Connectivity.Connections.Read`. Straight after `a365 setup all --authmode obo` it
shows none: OBO setup puts its own grants directly on the agent identity. Messaging endpoint is
**skipped**, which is expected for a non-M365 agent.

To read the registry record itself, sign in with the tenant's own **Agent 365 CLI** app. It already has consent
for `AgentRegistration.ReadWrite.All`:

```powershell
$gen = Get-Content .\a365.generated.config.json -Raw | ConvertFrom-Json
$tenant = az account show --query tenantId -o tsv
$cliApp = az ad app list --display-name "Agent 365 CLI" --query "[0].appId" -o tsv   # manual path: a365.config.json clientAppId
Connect-MgGraph -TenantId $tenant -ClientId $cliApp -Scopes AgentRegistration.ReadWrite.All -NoWelcome
Invoke-MgGraphRequest GET "https://graph.microsoft.com/beta/copilot/agentRegistrations/$($gen.agentRegistrationId)"
```

If `$cliApp` is empty, the tenant has no app of its own because the CLI used Microsoft's managed Agent 365 CLI app.
Check the record in the admin center (checkpoint B) instead.

Expect `agentIdentityId` = agent identity app ID, `agentIdentityBlueprintId` = blueprint ID, and
`managedByAppId` = the **Agent 365** first-party app. The legacy `/beta/agentRegistry/agentInstances`
API returns 404 after the move to the Agent 365 registry, so use the endpoint above.

## 4. Wire up sign‑in, the observability token and the Purview SDK permissions

`Register-Agent.ps1` already ran this step for you. Run it yourself after the manual CLI path (step 2b), after
`Register-Agent.ps1 -SkipConfigure`, or whenever you change something:

```powershell
.\scripts\Configure-Entra.ps1 -UseAzCli -WhatIf   # preview
.\scripts\Configure-Entra.ps1 -UseAzCli
.\scripts\Test-Readiness.ps1                      # check local configuration, not delivery
.\scripts\Test-Readiness.ps1 -Tenant              # + read-only tenant check (Purview SDK scopes, OtelWrite)
```

It reads the blueprint and agent identity from `a365.generated.config.json`, and the tenant from that file,
`a365.config.json` (manual path) or `az account show`. The agent name comes from the blueprint
(`<AgentName> Blueprint`); pass `-AgentName <AgentName>` to set it yourself.

`-UseAzCli` reuses the `az login` session from step 1 instead of opening a second interactive
`Connect-MgGraph` prompt. It's the recommended path: the Azure CLI token already carries
`Application.ReadWrite.All` and `DelegatedPermissionGrant.ReadWrite.All`, which is everything the
script needs **provided `a365 setup all` already created the blueprint scope and secret** (it does).
Drop `-UseAzCli` to use `Connect-MgGraph` instead — that path also asks for
`AgentIdentityBlueprint.*`, so use it if the blueprint scope or secret is missing.

The script is idempotent: re-run it freely. It exits non-zero and prints a red box if the
`Agent365.Observability.OtelWrite` grant fails — that grant is what makes telemetry work, so don't
ignore it. Changing the script? `pwsh -File scripts\dev\Test-ConfigureEntra.ps1` runs it against a fake tenant
(both registration paths, re-runs and `-WhatIf`) without signing in or changing anything.

| Step | Entra change |
|---|---|
| Expose API | Reuses the `access_agent_as_user` scope that `a365 setup` exposes on `api://<blueprintAppId>` (creates it if missing) |
| Blueprint secret | Reuses the blueprint secret in `.env`, or the DPAPI‑protected one in `a365.generated.config.json` (decrypted for the current Windows user); only mints its own 30‑day `local-demo` secret if neither is usable |
| Web client | App registration `<AgentName>-WebClient` (here `{{AGENT_NAME}}-WebClient`), redirect `http://localhost:8001/auth/callback`, secret |
| Consent | Tenant‑wide consent: web client → blueprint `access_agent_as_user` + Graph `openid profile offline_access User.Read`; agent identity → `Agent365.Observability.OtelWrite` |
| Inheritable permissions | For each resource, runs `a365 setup permissions custom --resource-app-id <id> --scopes <scopes>`. That adds the scopes to the blueprint, grants tenant‑wide admin consent, and marks them **inheritable**, so every agent identity created from the blueprint shows them as *Inherited from parent*: Graph `Content.Process.User ContentActivity.Write ProtectionScopes.Compute.User` (Purview SDK), `Agent365.Observability.OtelWrite`, and Power Platform `Connectivity.Connections.Read` |
| Mirror grants | Runs `Sync-AgentPermissions.ps1` so the agent identity also holds the same tenant‑wide grants and app roles as the blueprint (see below) |
| `.env` | Fills in all IDs and secrets; sets `AUTH_ENABLED=true` and `ENABLE_A365_OBSERVABILITY_EXPORTER=true` |

A successful run ends with all three consent lines:

```text
==> Granting admin consent
    <blueprint-app-id> : access_agent_as_user
    00000003-…  : offline_access openid profile User.Read
    Agent identity -> Agent 365 Observability : Agent365.Observability.OtelWrite (all users)
==> Blueprint inheritable permissions
    00000003-0000-0000-c000-000000000000 : Content.Process.User ContentActivity.Write ProtectionScopes.Compute.User (inheritable, admin consented)
    9b975845-388f-4429-889e-eab1ef63949c : Agent365.Observability.OtelWrite (inheritable, admin consented)
    8578e004-a5c6-46e7-913e-12f58912df43 : Connectivity.Connections.Read (inheritable, admin consented)
```

If the third line is missing, telemetry will **not** reach Defender or Purview no matter how long you wait.

### Make the agent identity's Permissions blade match the blueprint

Inheritable permissions are resolved **at token time**. An agent identity can get Purview and OtelWrite tokens even
when Entra admin center → Enterprise applications → *agent* → **Permissions** lists nothing, because that blade only
shows explicit grants. On top of that, `a365 --authmode obo` creates `Principal` grants for the admin only. To make
what a customer sees match the blueprint, mirror the blueprint's tenant‑wide grants onto every agent identity:

```powershell
.\scripts\Sync-AgentPermissions.ps1 -WhatIf   # preview
.\scripts\Sync-AgentPermissions.ps1           # all agents in .env and .env.agent*
```

For every `AllPrincipals` grant on the blueprint principal, the script creates the same grant on each agent identity,
limited to the scopes the blueprint marks inheritable. It also copies the blueprint's inheritable app role
assignments, such as the observability `OtelWrite` role. It's idempotent and only uses the `az login` token, not the
a365 CLI. `Configure-Entra.ps1` and `New-AgentInstance.ps1` call it automatically.

```text
==> {{AGENT_NAME}} Identity (<agent-identity-app-id>)
    grant    Microsoft Graph: Content.Process.User ContentActivity.Write ProtectionScopes.Compute.User (all users)
    grant    maven-prod: Agent365.Observability.OtelWrite (all users)
    grant    Power Platform API: Connectivity.Connections.Read (all users)
    assign   role maven-prod: 8f71190c-00c8-461d-a63b-f74abde9ba52
```

`maven-prod` is the display name of the Agent 365 Observability API (`9b975845-…`).

> Run this **before** `run.ps1` (`Register-Agent.ps1` already did). Straight after `a365 setup all` the `AGENT365_*` keys in `.env` are still
> empty and `AUTH_ENABLED` is `false`, so the app starts with `Agent 365 exporter enabled: False`,
> Jaeger spans carry the placeholders `local-dev-agent` / `local-dev-tenant`, and nothing reaches
> Defender or Purview.
>
> If you only want the **real IDs in local Jaeger** without admin sign-in or any tenant change:
>
> ```powershell
> .\scripts\Configure-Entra.ps1 -IdsOnly
> ```
>
> That copies the tenant, blueprint and agent identity IDs into `.env`.
> Restart the app afterwards. The exporter stays off.

### ✅ Checkpoint C: app registrations

- **App registrations** → *All applications* → `…-WebClient` → **API permissions**: every permission
  shows *Granted for <tenant>*.
- Blueprint → **Expose an API**: `access_agent_as_user` is present.
- `.\scripts\Test-Readiness.ps1` reports local configuration prerequisites present; delivery is not verified.
- Restart `run.ps1`: startup must say `Agent 365 exporter enabled: True` with no warning banner.

## 4b. Fallback: do it by hand in the portal

Only needed if `Configure-Entra.ps1` fails and you can't wait to debug it. This produces exactly the
same result. Values in `< >` come from `a365.generated.config.json` (except `tenantId`);
`.\scripts\Test-Readiness.ps1` tells you which ones are still missing.

| Placeholder | Where to find it |
|---|---|
| `<tenantId>` | `az account show --query tenantId -o tsv` (or `a365.config.json` → `tenantId` on the manual path) |
| `<agentBlueprintId>` | `a365.generated.config.json` → `agentBlueprintId` |
| `<agenticAppId>` | `a365.generated.config.json` → `agenticAppId` (this is `gen_ai.agent.id`) |

<https://entra.microsoft.com>

**1. Confirm the blueprint scope** — *App registrations → All applications →
`<agent> Blueprint` → Expose an API*. You should already see `access_agent_as_user`
(created by `a365 setup all`). If the **Application ID URI** is blank, set it to
`api://<agentBlueprintId>`. If the scope is missing, **Add a scope**:

| Field | Value |
|---|---|
| Scope name | `access_agent_as_user` |
| Who can consent | Admins and users |
| Display name / description | Access the agent as the signed-in user |
| State | Enabled |

**2. Blueprint client secret** — same app → *Certificates & secrets → New client secret*, 30 days.
Copy the **Value** immediately. Skip this if `.env` already has
`CONNECTIONS__SERVICE_CONNECTION__SETTINGS__CLIENTSECRET` (the CLI may write one). The secret in
`a365.generated.config.json` is usually encrypted for your Windows account (DPAPI), so you can't paste it.

**3. Web client app** — *App registrations → New registration*:

| Field | Value |
|---|---|
| Name | `<agent>-WebClient` |
| Supported account types | Accounts in this organizational directory only |
| Redirect URI | **Web** → `http://localhost:8001/auth/callback` |

Then on that new app:
- *Certificates & secrets → New client secret* (30 days). Copy the **Value**.
- *API permissions → Add a permission*:
  - **Microsoft Graph → Delegated**: `openid`, `profile`, `offline_access`, `User.Read`
  - **APIs my organization uses** → search `<agent> Blueprint` → **Delegated** → `access_agent_as_user`
- **Grant admin consent for \<tenant\>**, then confirm every row reads *Granted for \<tenant\>*.

**4. The grant that makes telemetry work** — *Enterprise applications → `<agent> Identity`
→ Permissions → **Grant admin consent***. It must list `Agent365.Observability.OtelWrite`.
Without this the exporter gets HTTP 403 and Defender, Purview and the admin center stay empty.

> `<agent> Identity` is the **agent identity**, not the blueprint. Remove the "Application type"
> filter if it doesn't appear in the list.

**5. Fill in `.env`** by hand:

```ini
AUTH_ENABLED=true
ENABLE_A365_OBSERVABILITY_EXPORTER=true
AGENT365_TENANT_ID=<tenantId>
AGENT365_BLUEPRINT_ID=<agentBlueprintId>
AGENT365_BLUEPRINT_CLIENT_SECRET=<secret from step 2>
AGENT365_AGENT_ID=<agenticAppId>
AGENT365_BLUEPRINT_SCOPE=api://<agentBlueprintId>/access_agent_as_user
WEB_CLIENT_ID=<Application (client) ID from step 3>
WEB_CLIENT_SECRET=<secret from step 3>
WEB_REDIRECT_URI=http://localhost:8001/auth/callback
```

Then `.\scripts\Test-Readiness.ps1` — it should report
local configuration prerequisites present. Confirm delivery separately using the exporter response and audit records.

## 5. Sign in and chat as a user

```powershell
.\scripts\run.ps1 -EnvFile .env.agent2
```

{{AGENT_NAME}} runs from the `.env.agent2` overlay on port 8001, with its identity and the shared settings from `.env`.
(`setup.ps1` creates `.env.agent2`, and `Register-Agent.ps1` adds it if it's missing; by hand:
`Copy-Item .env.agent2.example .env.agent2`.) The overlay must not set `AGENT365_AGENT_ID`: overlay values win, so an
ID there hides {{AGENT_NAME}}'s. A `.env.agent2` from an earlier layout of this repo may hold a second instance's
identity; `Register-Agent.ps1` warns about it. Rename that file and copy the example again.
Open <http://localhost:8001> → **Sign in** → sign in as a demo user (e.g. Alice) → ask for the San Francisco weather.
The header shows the user's name and an **Agent 365 export: ON** badge. Under the answer, *telemetry: token-ok* means the OBO chain worked and the exporter has a token.

What happens behind the scenes, per user:

```mermaid
sequenceDiagram
  participant B as Browser
  participant W as Web UI (web client app)
  participant E as Entra ID
  participant X as A365 exporter
  B->>E: sign in (auth code + PKCE), scope api://blueprint/access_agent_as_user
  E-->>W: user token Tc (aud = blueprint)
  W->>E: blueprint secret + fmi_path=agentIdentity → T1
  W->>E: OBO as agent identity (assertion T1, user Tc) → Agent365.Observability.OtelWrite
  E-->>X: observability token (azp = agent identity, user = Alice)
  X->>X: POST /observability/tenants/{tid}/otlp/agents/{agentId}/traces
```

### ✅ Checkpoint D: sign‑in logs

Entra admin center → **Monitoring & health → Sign‑in logs**:

- *User sign‑ins (interactive)*: Alice → `{{AGENT_NAME}}-WebClient`
- *Agent sign‑ins* (or *Service principal sign‑ins*): `{{AGENT_NAME}} Identity` acting for Alice

This is where Conditional Access results will appear in Phase 2.

### ✅ Checkpoint E: Purview SDK

The Purview SDK is on by default once `AUTH_ENABLED=true` (`PURVIEW_ENABLED=true`, set by `Configure-Entra.ps1`).

- The header shows **Purview: ON**. Under each answer the meta line shows a `purview:` status, for example
  `purview: prompt:inline-allowed · response:inline-allowed` (a DLP policy evaluates inline),
  `prompt:offline-sent` (a policy applies but only audits), or `prompt:no-scope-activity-logged`
  (no policy scopes this user yet, so only a metadata-only `contentActivities` record is written).
- <http://localhost:8001/api/purview/scopes> (signed in) shows the user's protection scopes from
  `protectionScopes/compute`. `evaluateInline` means DLP can block.
- `purview: token-error: … AADSTS65001` means the inherited Graph Purview scopes aren't consented: re-run
  `Configure-Entra.ps1`, then `Test-Readiness.ps1 -Tenant`.

{{AGENT_NAME}} is intentionally **not** targeted by the demo DLP policy, so you will usually see
`prompt:no-scope-activity-logged`. The DLP policy (San Francisco query allowed, Dallas weather query blocked) is applied
to {{AGENT_NAME}}-3 in [05-phase2-dlp-ca.md](05-phase2-dlp-ca.md).

## 6. Add {{AGENT_NAME}}-3 to the same blueprint

One blueprint can have many agent identities, for example one per team or deployment. Each identity gets its own
registry record, its own `gen_ai.agent.id` in telemetry and its own Purview app location, while sharing the
blueprint's credentials and **inherited permissions** (observability `OtelWrite` and the Purview Graph scopes), so no
new consent is needed. Microsoft's skill and the a365 CLI create only the first identity ({{AGENT_NAME}}), so
`scripts\New-AgentInstance.ps1` creates **{{AGENT_NAME}}-3**, the instance the demo DLP policy is applied to.

```powershell
az login --tenant <tenant> --allow-no-subscriptions      # admin, if not already signed in
.\scripts\New-AgentInstance.ps1 -Name "{{AGENT_NAME}}-3 Agent" -Port 8002   # writes .env.agent3
.\scripts\run.ps1 -EnvFile .env.agent3 -NoJaeger                    # {{AGENT_NAME}} keeps running on :8001
```

| Step | What the script does |
|---|---|
| Agent identity | `POST /beta/serviceprincipals/Microsoft.Graph.AgentIdentity` with the **blueprint's own** client-credentials token (that's how Entra authorizes it), `agentIdentityBlueprintId`, you as sponsor and owner |
| Redirect URI | Adds `http://localhost:8002/auth/callback` to the shared web client app (the sign-in front end is shared, the agent identity behind it isn't) |
| Inheritance | Reads `.../agentIdentityBlueprint/inheritablePermissions`, then runs `Sync-AgentPermissions.ps1` to mirror the blueprint's grants onto the new identity so they show in the Entra admin center |
| Registry | `POST /beta/copilot/agentRegistrations` via `scripts\agent_registry.py`, signed in as you with `AgentRegistration.ReadWrite.All` through an Agent 365 CLI app: `a365.config.json` `clientAppId` (manual path), else the tenant's own **Agent 365 CLI** app (browser), else Microsoft's managed one (Windows sign-in broker, or device code). Override with `-ClientAppId <appId>` and `-RegistryAuth browser\|broker\|device`. The record ID equals the agent identity ID |
| `.env.agent3` | Overlay loaded **before** `.env` (`AGENT_ENV_FILE`): port, redirect URI, agent ID and name, registration ID. Everything else is shared |

Every step is idempotent: re-running finds the existing identity, URI and record. Then:

- **Purview DLP:** run `.\scripts\New-PurviewDlpDemo.ps1` in a real console ([05-phase2-dlp-ca.md](05-phase2-dlp-ca.md)).
  By default it applies the policy to {{AGENT_NAME}}-3 only (`.env.agent3`), so the Dallas weather query is blocked there and
  still answered on {{AGENT_NAME}}. Until the policy syncs, {{AGENT_NAME}}-3 shows `purview: prompt:no-scope-activity-logged` (audit only).
- **Checkpoints:** Entra → Agent ID → Agent identities shows both identities under the blueprint, with the
  permissions "Inherited from parent". M365 admin center → Agents shows both. On <http://localhost:8002>,
  🩺 Diagnostics shows the {{AGENT_NAME}}-3 ID as `azp`/`appid` in the observability and Purview tokens. Jaeger shows a
  second service name.
- Each port has its own session cookie (`session_<port>`), so you can be signed in to both instances at once.
- `Configure-Entra.ps1` sets the web client's redirect URIs to the `.env` value only. If you re-run it after this
  step, re-run `New-AgentInstance.ps1` (idempotent) to add the :8002 redirect back.

## Troubleshooting

| Error | Cause / fix |
|---|---|
| The assistant describes the setup steps but doesn't run them | It needs terminal access: use Copilot CLI (what `Register-Agent.ps1` starts) or VS Code **agent** mode, and approve the `az` / `a365` commands |
| `copilot` not found | Install GitHub Copilot CLI (`npm install -g @github/copilot`), or run the skill in VS Code / Claude Code and then `Register-Agent.ps1 -SkipLaunch` |
| The skill says a step is already done, or skips it | The skills skip work that's done: they read `a365.generated.config.json` and `.a365-workspace-detection.local.json`. To create a new agent, answer **2 Create fresh** |
| The skill rejects the agent name | 3–20 letters, digits and hyphens, starting with a letter. For a longer name, use the manual CLI path (step 2b) |
| `a365 setup all` shows no output for minutes | Under an assistant it can print nothing until it finishes (2–3 minutes). Complete any Windows sign-in dialog. If nothing happens for 10 minutes, press Ctrl+C, run `az login --tenant <tenant> --allow-no-subscriptions` again and retry, or run the command in a terminal (step 2b) |
| No registry record (`agentRegistrationId` empty in `a365.generated.config.json`) | `a365 setup all --agent-name <AgentName> --agent-registration-only` retries only the registration, then check checkpoint B |
| Not sure what the skill or the CLI did | The CLI log: `Get-ChildItem "$env:LOCALAPPDATA\Microsoft.Agents.A365.DevTools.Cli\logs"`. Ask the assistant to *"validate this Agent 365 integration"* for a read-only check |
| `AADSTS65001` (consent required) | Re‑run `Configure-Entra.ps1`, or grant admin consent on the WebClient and agent identity |
| `AADSTS50013` / invalid assertion on OBO | `AGENT365_AGENT_ID` is not a child of `AGENT365_BLUEPRINT_ID`, or the blueprint secret is wrong |
| `AADSTS700016` (app not found) | The wrong tenant is in `.env`, or the CLI ran against a different `az` tenant |
| `AADSTS500011` (resource not found) for `api://…` | The expose‑API step didn't run: run `Configure-Entra.ps1` again |
| `AADSTS50011` (redirect URI mismatch) | `WEB_REDIRECT_URI` must be exactly `http://localhost:8001/auth/callback` ({{AGENT_NAME}}-3: `:8002`) |
| CLI can't find the "Agent 365 CLI" client app | See *Custom client app registration for Agent 365 CLI* on Microsoft Learn |
| `Agent 365 exporter enabled: False` at startup | `Configure-Entra.ps1` hasn't run yet (or didn't finish) — `.env` still has `ENABLE_A365_OBSERVABILITY_EXPORTER=false` and empty `AGENT365_*` values |
| `[Errno 10048] … only one usage of each socket address` | Another copy of the app is already on that port (8000/8001/8002). Find it with `Get-NetTCPConnection -LocalPort 8001 -State Listen` and `Stop-Process -Id <OwningProcess>` |
| `Request_UnsupportedQuery` on `servicePrincipals?$filter=appId eq '<new>'` | Fixed — update to the current `Configure-Entra.ps1`, which no longer queries Graph for an app that `-WhatIf` didn't create |
| `Invalid URI: The hostname could not be parsed` on `POST /oauth2PermissionGrants` | Fixed — PowerShell variable names are case‑insensitive, so a local `$g` (grant) was shadowing the script's `$G` (Graph host) and wiping the base URL. Update to the current script, which uses `$GraphBase` |
| `Connect-MgGraph` window never appears / hangs | Use `-UseAzCli` instead; it reuses the `az login` session and never opens a prompt |

## Reference

- [Connect existing agents to Microsoft Agent 365](https://learn.microsoft.com/en-us/microsoft-agent-365/connect-existing-agents)
- [Quickstart: connect an existing agent](https://learn.microsoft.com/en-us/microsoft-agent-365/developer/get-started)
- [Agent 365 Skills for guided agent setup](https://learn.microsoft.com/en-us/microsoft-agent-365/developer/agent-365-skills) and the [microsoft/agent365-skills](https://github.com/microsoft/agent365-skills) repository
- [Agent 365 SDK and CLI](https://learn.microsoft.com/en-us/microsoft-agent-365/developer/)
- [Agent 365 CLI `query-entra` reference](https://learn.microsoft.com/en-us/microsoft-agent-365/developer/reference/cli/query-entra)
- [Create an agent identity blueprint (expose scope, credentials)](https://learn.microsoft.com/en-us/entra/agent-id/identity-platform/create-blueprint)
