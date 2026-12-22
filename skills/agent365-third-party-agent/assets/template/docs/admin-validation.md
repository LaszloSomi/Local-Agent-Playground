# Admin lab: reproduce the demo in your own tenant

Use a **dedicated test tenant**, not production. Run PowerShell 7 from the cloned project root.
Replace all `<...>` placeholders with values from your own tenant. No existing tenant credentials
or registration output are distributed with this project.

## What is implemented

Local weather/geocode tools, Entra OBO sign-in, registry integration, Agent 365 telemetry,
Purview prompt/response checks, DLP setup, additional registered instances and Diagnostics are implemented.
**Conditional Access is a manual design, not an automated or verified deployment.**
The demo compares three instances of the same code: **{{AGENT_NAME}}-1** (:8000, `.env.agent1`, local only, no Agent 365
integration), **{{AGENT_NAME}}** (:8001, `.env.agent2`, Entra agent identity + Agent 365 observability, Purview SDK on, no
DLP policy targeted) and **{{AGENT_NAME}}-3** (:8002, `.env.agent3`, Entra + observability + manageability: the demo DLP
policy applied). Each env file is an overlay on the shared `.env`, which also holds {{AGENT_NAME}}'s identity.

## Prerequisites and impact

Use Windows with Python 3.12, PowerShell 7, Git and winget; allow disk space for the local model.
Setup downloads Python dependencies, Ollama/model and Jaeger. Tools need internet even when the model is local.
Tenant setup requires Azure CLI, .NET/Agent 365 CLI and Microsoft.Graph.Authentication, plus GitHub CLI and
GitHub Copilot CLI for Microsoft's Agent 365 skills (the guided registration path):
see [02-register.md](02-register.md) for commands and current tenant prerequisites.

Arrange the relevant Entra admin/consent permissions, an assigned Agent 365/E7 license for telemetry,
Defender hunting access, Purview audit/DSPM for AI and billing prerequisites for DLP.
Install the policy-management module before the DLP or content-viewer steps:

```powershell
Install-Module ExchangeOnlineManagement -Scope CurrentUser
```

Registration creates identities, credentials, a browser client and tenant-wide consent.
Microsoft's Agent 365 skill runs commands through a coding assistant with your sign-in: read each command before you approve it.
The DLP script enables an enforcement policy. Content-viewer setup grants access to sensitive content.
CA can lock users out: exclude emergency accounts, use a dedicated test group, and begin report-only.
Review each change and its preview before applying it. Do not expose this localhost demo on the internet.
Licensing, preview availability and admin portals may vary; confirm current requirements in the linked
Microsoft documentation before incurring charges or changing policies.

## Run in this order

| Stage | Action | Evidence required before continuing |
|---|---|---|
| 1. Local baseline | Follow [01-run-agent.md](01-run-agent.md): `.\scripts\setup.ps1`, then `.\scripts\run.ps1 -EnvFile .env.agent1` ({{AGENT_NAME}}-1, :8000) | San Francisco weather and Redmond geocode return results; Jaeger shows a root `invoke_agent` with inference/tool children |
| 2. Identity and registry | Follow [02-register.md](02-register.md): `az login`, then `.\scripts\Register-Agent.ps1 -AgentName {{AGENT_NAME}} -SkipConfigure` (Microsoft's Agent 365 skill; confirm its `a365 setup all` dry run), then `Configure-Entra.ps1 -UseAzCli -WhatIf` and the real run. Manual CLI alternative: step 2b | Blueprint, {{AGENT_NAME}} identity and registry entry exist; browser sign-in works on :8001 |
| 3. Permissions | `.\scripts\Test-Readiness.ps1 -Tenant`; review `Sync-AgentPermissions.ps1` from the registration guide | Purview scopes and OtelWrite are consented/inheritable; explicit grant mirror matches the blueprint if using the Entra Permissions blade |
| 4. Telemetry | Follow [03-observability.md](03-observability.md); enable `A365_VERBOSE=true`, restart and sign in again | Export response/routing and matching records in Defender/Purview/M365; Jaeger alone is not cloud-delivery proof |
| 5. {{AGENT_NAME}}-3 | Follow step 6 in [02-register.md](02-register.md): `New-AgentInstance.ps1 -Name "{{AGENT_NAME}}-3 Agent" -Port 8002`, then `run.ps1 -EnvFile .env.agent3` | Distinct agent ID/registry record, sign-in on :8002 and both SDK tokens; telemetry identifies the correct instance |
| 6. Purview DLP | Follow section A of [05-phase2-dlp-ca.md](05-phase2-dlp-ca.md): billing/DSPM, custom Dallas SIT, policy preview, then apply to {{AGENT_NAME}}-3 | On :8002, `/api/purview/scopes` shows inline evaluation; San Francisco query succeeds; Dallas weather query is blocked before the model/tools run. On :8001 the Dallas weather query is answered |
| 7. Content access | Follow the content-viewer section in [03-observability.md](03-observability.md) | Authorized viewer can read prompt/response in AI Activity explorer; a Global Admin role alone is not proof of content access |
| 8. Optional CA | Manually follow section B of [05-phase2-dlp-ca.md](05-phase2-dlp-ca.md) | Report-only/What If checked, then real allow/block sign-in logs after explicitly enabling the test policy |

Allow service propagation time; pre-stage activity an hour before presenting. Restarting the app clears
sessions: sign in again. SDK configuration or a passing local readiness check does not prove cloud ingestion.
Purview fail-open is the demo default: an API error is **not** an allow verdict. Inspect the per-turn status;
use `PURVIEW_FAIL_CLOSED=true` when validating that inline-check failures block.

## Diagnostics and privacy

Diagnostics shows decoded token claims/fingerprints, not raw token strings.
With `DIAG_ADMIN_GRAPH=true`, it uses the operator's local Azure CLI session to read directory/CA information;
any signed-in demo user can see that information. Keep the service local, use synthetic prompts and
`DIAG_ADMIN_GRAPH=false` when directory details are not needed.
Prompts, responses and tool arguments can be recorded locally and/or sent to Microsoft services.
Do not use customer confidential information or publish screenshots, traces or HTTP archives without review.

## Three-agent comparison

The talk track is **{{AGENT_NAME}}-1 (no integration) → {{AGENT_NAME}} (Entra + observability) → {{AGENT_NAME}}-3 (Entra +
observability + manageability)**. {{AGENT_NAME}}-1 uses `.env.agent1` on port 8000 with auth, cloud export, Purview and
tenant diagnostics disabled (see [01-run-agent.md](01-run-agent.md)). {{AGENT_NAME}} and {{AGENT_NAME}}-3 share the blueprint
and keep the Purview SDK enabled; `New-PurviewDlpDemo.ps1` applies the DLP policy to {{AGENT_NAME}}-3 (`.env.agent3`) only.
Start {{AGENT_NAME}}-1 with `.\scripts\run.ps1 -EnvFile .env.agent1`, then {{AGENT_NAME}} (`-EnvFile .env.agent2`) and {{AGENT_NAME}}-3
(`-EnvFile .env.agent3`) with `-NoJaeger` in separate terminals.
Verify all three with the Dallas weather query and the San Francisco query, and check no other blocking policy covers {{AGENT_NAME}}.
See [presenter-script.md](presenter-script.md) and diagram 11 for the matrix and expected results.

## Reset and cleanup limits

Follow [04-reset.md](04-reset.md), but do not assume cleanup is comprehensive:
the reset script stops ports 8000/8001/8002/16686; stop listeners on any other port by their verified PID. Tenant reset uses CLI cleanup and removes the browser client;
inspect remaining additional identities/registry entries manually.
Remove test DLP policies/rules, sensitive info types, content-viewer role memberships and CA policies
separately, and review any billing resources created for the lab.
Ignored overlays and generated configs can still contain secrets/stale IDs after cleanup; never reuse them blindly.
Cloud audit/telemetry records follow service retention and are not erased by local reset.

## Before publishing your fork

```powershell
python .\scripts\Test-PublishReadiness.py
```

This checks ignore rules and publication candidates without contacting the tenant.
It compares candidates with your local credential/identity values and scans for token/private-key patterns;
it prints paths and categories, never matched secret values.
It is a heuristic, not a guarantee: review all staged files, document metadata and any images manually.
Use Git to upload **only reviewed tracked files**, not an archive of this working folder.
`.gitignore` does not protect already tracked files, existing Git history or a ZIP upload.
If a credential has been published, revoke/rotate it before addressing Git history.
Operator-specific `docs/planning/` notes remain local and ignored; this admin guide replaces them for public use.
Do not publish until you have chosen appropriate licensing/redistribution terms for your code and bundled material.

## Optional presentation rebuild

The saved PPTX is ready to view; rebuilding is not needed to run the lab.
For a rebuild, install the separate authoring tools (not part of runtime setup):
Node.js with `npm install -g pptxgenjs`, and
`.\.venv\Scripts\python.exe -m pip install playwright`. Microsoft Edge must be installed.
Run `.\docs\deck\Build-Deck.ps1`. The existing appendix is preserved automatically; desktop PowerPoint is
required when preserving or adding archived slides, and for `-Render` (PNG previews).
When replacing slides, add `-ArchiveSlides 1,6` with their **current, one-based slide numbers** to retain
their original versions and notes in the appendix. Do not select slides already in the appendix.
The build stages a new file before replacing the clean deck and never edits the operator-specific original.
The appendix is historical reference, not the current setup procedure.
The HTML diagrams load Mermaid from a public CDN, so the preview/export needs internet access.
