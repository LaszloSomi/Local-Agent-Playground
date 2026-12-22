---
name: agent365-third-party-agent
description: Build, register and demo a third-party (non-Microsoft) AI agent with Microsoft Agent 365, locally or on a VM. Scaffolds a LangGraph + FastAPI agent from a proven template, then registers it in Entra Agent ID and the Agent 365 registry with Microsoft's Agent 365 skills (a365-setup, make-a365-agent) and the a365 CLI (blueprint, agent identity, OBO, inheritable permissions). Covers Agent 365 OpenTelemetry to Defender and Purview, Purview SDK (processContent) DLP blocking, Conditional Access for users and agents, a diagnostics tab and customer walkthrough docs. Use whenever the user wants to create or clone an Agent 365 demo agent, bring a custom, ISV or LangGraph agent under Agent 365, use the a365 CLI or Agent 365 skills, agent registry, blueprint or agent identity, wire microsoft-opentelemetry or Agent 365 observability, show agent activity in Purview or Defender, demo DLP or Conditional Access on an agent, or debug missing Agent 365 telemetry or Purview interactions, even if they don't say "skill".
---

# Agent 365 third-party agent: build, register, observe, govern

This skill packages a working, customer-tested implementation, built and debugged over many sessions.
Reuse the template and follow the phases in order. Most of the expensive failures in this space were
silent: telemetry that never left the machine, scopes Purview ignored, and roles that hid content.
The phases below are built to surface those failures early.

## What you get

`assets/template/` is a complete, sanitized project. `scripts/new_agent.py` stamps it out with a new name:

| Path | Purpose |
|---|---|
| `agent/app.py` | FastAPI chat UI and API. Each turn: Purview prompt guard → LangGraph → response guard, wrapped in `InvokeAgentScope` |
| `agent/graph.py`, `agent/tools.py` | LangGraph ReAct agent and its tools. **These are the parts you replace for a new agent.** |
| `agent/auth.py` | MSAL sign-in, then blueprint T1 (`fmi_path`), then agent-identity OBO tokens (observability and Purview) |
| `agent/telemetry.py`, `agent/a365_callbacks.py` | `microsoft-opentelemetry` distro, Agent 365 exporter, Jaeger, and manual Inference/Tool scopes |
| `agent/purview.py`, `agent/guard.py` | Graph Purview APIs: protectionScopes/compute, processContent, contentActivities |
| `agent/diagnostics.py`, `web/index.html` | Chat and Diagnostics tabs (token claims, identity, grants, CA policies, Purview scopes) |
| `scripts/setup.ps1`, `scripts/run.ps1` | Install Python 3.12, Ollama, Jaeger and `.venv`; start everything |
| `scripts/Register-Agent.ps1`, `scripts/Install-Agent365Skills.ps1` | Install Microsoft's Agent 365 skills (`gh skill`), run `a365-setup` → `make-a365-agent` in GitHub Copilot CLI (blueprint, agent identity, registry record), then Configure-Entra |
| `scripts/Configure-Entra.ps1` | Post-registration wiring, with or without `a365.config.json`: web client app, consent, inheritable permissions, `.env` |
| `scripts/dev/Test-ConfigureEntra.ps1` | Offline harness: runs Configure-Entra against a fake tenant (both registration paths, re-runs, `-WhatIf`, `-IdsOnly`) |
| `scripts/Sync-AgentPermissions.ps1` | Mirror blueprint grants and app roles onto every agent identity so the Entra Permissions blade matches the blueprint |
| `scripts/Test-Readiness.ps1` | Read-only check that config is real, not placeholder (`-Tenant` also checks scopes) |
| `scripts/New-PurviewDlpDemo.ps1`, `scripts/Grant-PurviewContentViewer.ps1` | DLP policy for the agent; role needed to read prompts |
| `scripts/reset.ps1` | Local reset; `-Tenant` for full cleanup |
| `tests/` | Offline tests: span shape, token lifetime, Purview decisions, diagnostics |
| `docs/` | Customer walkthrough: run → register → observability → reset → DLP/CA, presenter script, diagrams |

## Workflow

Track these as todos. Each phase ends with a checkpoint you must actually observe. "It should work" is not enough.

### Phase 0: Interview (short)

Ask only what changes the build. Use ask_user, one question at a time:
1. What does the agent do? Its tools must be simple, keyless public APIs or local logic, so the demo can't break on a key.
2. Agent name (3–20 letters, digits or hyphens, starting with a letter: Microsoft's Agent 365 skill rejects longer names),
   provider/ISV name, and target folder.
3. Tenant domain, and whether the presenter has Global Admin plus an **assigned** Microsoft 365 E7 or Agent 365 license.
   Without an assigned license the service returns 200 but drops all telemetry (`tenant_not_licensed`).
4. LLM: local Ollama (default `qwen2.5:7b`, no key) or GitHub Models (`GITHUB_TOKEN`).
5. Policy demo: which allowed vs blocked value to show for DLP (e.g. "San Francisco" allowed, "Dallas" blocked),
   and which users and devices to show for Conditional Access.

If the user said "grill me", invoke the grill-me skill instead and record decisions in `docs/planning/`.

### Phase 1: Scaffold and customize

```powershell
python <skill>\scripts\new_agent.py --dest D:\Repos\<Folder> --name <Agent-Name> --provider "<ISV>" --description "<one line>"
```
Then follow `references/customize.md`. In short:
- Rewrite `agent/tools.py` (keep `ALL_TOOLS` and `@tool` docstrings, which are what the LLM sees).
- Rewrite `SYSTEM_PROMPT` in `agent/graph.py`.
- Update the UI emoji and examples, and the domain wording in docs (search for weather, geocode, San Francisco, Dallas).
- Adjust the DLP keyword.

Don't touch auth, telemetry, Purview or diagnostics code unless you have a reason. It encodes the fixes listed under "Rules you must not relearn".

**Checkpoint 1:** run `.\scripts\setup.ps1` and `.\scripts\run.ps1 -EnvFile .env.agent1` (the local-only DemoAgent1 baseline). Ask a domain question at http://localhost:8000. A trace with root `invoke_agent` and `chat` / `execute_tool` children appears in Jaeger (http://localhost:16686).
Run the tests with `$env:AUTH_ENABLED='false'; $env:ENABLE_A365_OBSERVABILITY_EXPORTER='true'; .\.venv\Scripts\python.exe -m unittest discover tests`.

### Phase 2: Register in Entra and Agent 365

Read `references/registration.md`. Registration uses Microsoft's
[Agent 365 skills](https://learn.microsoft.com/en-us/microsoft-agent-365/developer/agent-365-skills), which drive the a365 CLI:
1. `az login --tenant <domain> --allow-no-subscriptions`.
2. `.\scripts\Register-Agent.ps1 -AgentName <Name>` (the demo uses `DemoAgent2` on :8001; rehearse with `-PrintOnly`). It installs `microsoft/agent365-skills`
   with `gh skill`, prints the answer sheet and starts GitHub Copilot CLI with "set up this project for Agent 365".
   `a365-setup` checks the prerequisites, then `make-a365-agent` shows the `a365 setup all --agent-name <Name> --authmode obo`
   dry run and runs it. Answers: detection **yes**, **1 Register**, **1 OBO**, hosting **3 Skip**, dry run **yes**,
   **skip** the observability and WorkIQ add-ons, then `/exit`. It's interactive: run it in a real console (or open the
   terminal canvas) and let the user answer and approve each command. If the `a365-setup` skill is available to you
   directly, you can invoke it with the same answers instead, then run `Register-Agent.ps1 -SkipLaunch`.
3. The script checks `a365.generated.config.json` and runs `.\scripts\Configure-Entra.ps1 -UseAzCli`.

The skill creates the blueprint, agent identity and registry entry **without** writing `a365.config.json`, so later
`a365` commands need `--agent-name` (and `--tenant-id`); the template scripts pass them. Newer CLI versions no longer
grant `Agent365.Observability.OtelWrite`; Configure-Entra adds it.
Fallback when Copilot CLI or the skill isn't usable: `a365 config init`, `a365 setup requirements`, then
`a365 setup all --agent-name <Name> --authmode obo` (`--dry-run` first) and `Configure-Entra.ps1 -UseAzCli`
(`docs/02-register.md` step 2b). Both paths create the same objects.

`Configure-Entra.ps1` handles:
- The web client app the browser signs into (agent blueprints and agent identities can't do `/authorize`).
- Tenant-wide consent.
- **Inheritable blueprint permissions** (Graph Purview scopes, OtelWrite, Power Platform) via `a365 setup permissions custom`.
- Writing `.env` with `AUTH_ENABLED=true` and the exporter turned on.

Changing it? `.\scripts\dev\Test-ConfigureEntra.ps1` runs it offline against a fake Graph, `az` and `a365` (both
registration paths, a re-run, a name override, `-WhatIf`, `-IdsOnly`). It needs no tenant and no generated config.

**Checkpoint 2:** `.\scripts\Test-Readiness.ps1 -Tenant` reports all OK. The registry record exists (`GET /beta/copilot/agentRegistrations/{id}`). Restart the app, sign in, and check that the header shows the user.

If the user wants more agents on the same blueprint, run `.\scripts\New-AgentInstance.ps1 -Name "<X> Agent" -Port 8002` (the demo uses `-Name "DemoAgent3 Agent"`), then `.\scripts\run.ps1 -EnvFile .env.agent3`. The script is idempotent and covers the identity, redirect URI, registry record and overlay `.env`. Permissions are inherited, so the new agent needs no consent. See "More agent instances" in `references/registration.md`.

### Phase 3: Observability to Defender, Purview and MAC

Read `references/observability.md`. Telemetry goes to Jaeger and Agent 365 **independently**. A healthy Jaeger proves nothing about Microsoft 365.

**Checkpoint 3:** run with `A365_VERBOSE=true` and check the log shows `Exporting N spans` followed by a 2xx with sinks `sent`. Within 5 to 30 minutes, `CloudAppEvents` in Defender has `InvokeAgent`, `InferenceCall` and `ExecuteToolBySDK`. The agent also appears in Purview DSPM → Activity explorer → **AI activities**.

### Phase 4: Purview SDK and DLP (prompts and responses)

Read `references/purview-dlp.md`. OpenTelemetry is **telemetry only**. Policy evaluation of prompt and response text happens only through the Purview SDK. That means Graph `processContent`, called OBO as the agent identity, before the LLM (uploadText) and after it (downloadText).
Create the sensitive info type (SIT), then run `.\scripts\New-PurviewDlpDemo.ps1`. It targets only the agent in `-EnvFile` (default `.env.agent3`, DemoAgent3); use `-AllInstances` or `-AppId` to change that. DLP for Entra-registered apps must be created in PowerShell. A policy built in the portal only evaluates offline and never blocks.

**Checkpoint 4:** the allowed prompt returns `purview: prompt:inline-allowed`. The blocked prompt returns the block message, and the DLP alert or activity appears in Purview.

### Phase 5: Conditional Access

Read `references/conditional-access.md`. There are two layers:
- **User sign-in CA** targets the web client and the blueprint resource. Use a named location plus a compliant-device rule. Alice is allowed; Bob gets AADSTS53000/53003.
- **Agent identity CA** targets the agent's own token requests, by agent ID or by a custom-security-attribute filter.

Start the policies in report-only, use What If, then turn them on.

**Checkpoint 5:** Bob's block page, plus the Entra sign-in log CA tab. The Diagnostics tab lists which policies target the user and which target the agent.

### Phase 6: Diagnostics, docs and handoff

Use the Diagnostics tab (`references/diagnostics.md`) to show the token chain and the applied policies live. Update `README.md` and `docs/*` for the new domain and regenerate the diagrams. Leave the presenter with `docs/presenter-script.md` and `docs/04-reset.md`.

Start the administrator at `docs/admin-validation.md`: it records deployment impact, clean-tenant
setup order, validation evidence and cleanup limitations. Do not describe passing configuration
checks as proof of cloud delivery. Conditional Access remains a manual design until actually tested.

**Three-agent comparison:** present DemoAgent1 (local only, no Agent 365 integration, :8000, `.env.agent1`) → DemoAgent2
(Entra agent identity + Agent 365 observability, Purview SDK on, no DLP policy targeted, :8001, `.env.agent2`) → DemoAgent3
(Entra + observability + manageability: the demo DLP policy applied, :8002, `.env.agent3`). Each env file is an overlay on
the shared `.env`, which registration fills in (including DemoAgent2's identity). DemoAgent2/3 share a blueprint and keep both SDKs enabled; the DLP policy is applied
only to DemoAgent3, so the Dallas weather query is blocked there and answered on DemoAgent1/2, while
the San Francisco query works on all three. DemoAgent1 uses a local-only overlay with auth, Agent 365
export and Purview disabled. A collection policy can capture DemoAgent2 content without the DLP block.

**Presentation:** HTML diagram 11 and the presenter script contain the comparison.
`docs/deck/Build-Deck.ps1` builds `docs/Agent365-Demo-Diagrams-clean.pptx` with a light background,
generic DemoAgent names (including embedded diagram images) and generic author metadata.
It needs Node/global pptxgenjs, Python playwright and Edge. Desktop PowerPoint is also needed for
`-Render` or to preserve/add appendix slides. When replacing slides, use `-ArchiveSlides 1,6` with their
current one-based numbers; later rebuilds preserve the existing appendix automatically.
The template includes source/build scripts, not a prebuilt deck. Keep an operator-specific deck
locally, Git-ignored; never overwrite it with the clean build.

**Publication:** run `python scripts/Test-PublishReadiness.py`, review the staged files and choose
licensing terms. Ignore credentials/configs, logs/caches, private keys, Office locks, renders,
operator planning notes and private decks. Gitignore does not protect ZIP uploads or Git history.
Diagnostics directory/CA data is visible to all signed-in demo users when `DIAG_ADMIN_GRAPH=true`;
keep the app local and use synthetic content.

**Cleanup:** reset stops ports 8000, 8001, 8002 and 16686 by verified PID. Separately review/remove extra identities, DLP/CA policies, SITs, content-viewer membership
and billing resources. Generated configs/overlays can retain secrets and stale IDs.

## Rules you must not relearn

Each of these cost hours or days. The reasons are in the references.

- **Agent 365 export is separate from Jaeger.** Check Agent 365 delivery with `A365_VERBOSE=true` and `Test-Readiness.ps1`, never by looking at Jaeger.
- **A root `invoke_agent` span is mandatory.** `gen_ai.agent.id` must equal the agent identity app ID, which must also match the token `azp`.
- **Force `gen_ai.operation.name` to lowercase `chat`.** The SDK enum emits `"Chat"` and the exporter's allow-list silently drops it.
- **Turn off LangChain auto-instrumentation.** It floods views with duplicate `invoke_agent` spans. Use the manual scopes with an explicit `parent_context`, because `scope.start()` doesn't attach context.
- **OBO chain:** the user token Tc must have the blueprint audience (`api://<bp>/access_agent_as_user`). T1 is a raw POST with `fmi_path=<agentId>`, because MSAL Python lacks `fmi_path`. The OBO request uses `client_id=<agentId>` and `client_assertion=T1`.
- **Expired user tokens:** they cause AADSTS500133 and endless exporter 401s. Refresh silently through the per-session MSAL cache, and have the resolver return `None` when the token is expired.
- **The `a365 --authmode obo` grants are `Principal`-only** (just the admin who ran setup). Add tenant-wide consent or inheritable permissions so other users work.
- **Skip Microsoft's `instrument-observability` and `purview-dlp-integration` add-ons for this template.** The first wires an app-only (S2S) exporter, but the template exports OBO as the agent identity with the delegated `OtelWrite` grant. The second targets the Agent 365 hosting SDK (`AgentApplication`); this FastAPI agent calls the Purview SDK in `agent/purview.py`.
- **The skill runs config-free.** There's no `a365.config.json`, and the name must be 3–20 characters. Pass `--agent-name` and `--tenant-id` to `a365 cleanup`, `query-entra` and `setup permissions custom`. With a leftover `a365.generated.config.json` it asks Reuse or Create fresh, and Reuse skips `a365 setup all`.
- **Inheritable permissions need `a365 setup permissions custom`.** The `az` token lacks `AgentIdentityBlueprint.UpdateAuthProperties.All`. Read them back via `/beta/applications/{bp}/microsoft.graph.agentIdentityBlueprint/inheritablePermissions`.
- **The Entra Permissions blade doesn't show inherited permissions.** It lists only explicit grants. Run `Sync-AgentPermissions.ps1` so each agent identity holds the blueprint's AllPrincipals grants and app roles.
- **Every `a365` call hits api.nuget.org** for an update check, which Defender network protection blocks with a toast. Use Graph for read-only checks.
- **Graph `$filter` on `oauth2PermissionGrants`** supports only clientId, resourceId and principalId. Never put a non-GUID placeholder in an `appId eq` filter.
- **PowerShell variable names are case-insensitive.** `$g` shadowed `$G` (the Graph base URL) and killed the OtelWrite grant. Use distinctive names.
- **Never call Graph through `az rest` on Windows** when the URL contains `?` or `(`, because cmd mangles it. Get a token and use `Invoke-RestMethod`.
- **Global Admin can't see prompt or response text in Purview.** Grant the *Data Security AI Content Viewers* role group (`Grant-PurviewContentViewer.ps1`), then sign out and back in after 15 to 30 minutes. `execute_tool` rows never carry content, by design.
- **Restarting the app clears in-memory sessions.** Tell the presenter to sign in again.
- **`Settings` is a frozen dataclass.** In tests, patch with `dataclasses.replace(settings, …)` and `patch.object(<module>, "settings", …)` in every module that imported it.
- **Stop processes by exact PID** (`Get-NetTCPConnection -LocalPort 8001`), never by name.

## Reference files

| Read when | File |
|---|---|
| Explaining or changing the architecture or token flow | `references/architecture.md` |
| Phase 1: adapting the template to a new domain | `references/customize.md` |
| Phase 2: Agent 365 skills, a365 CLI, Entra wiring, registry checks | `references/registration.md` |
| Phase 3: SDK details, verification queries, Purview roles | `references/observability.md` |
| Phase 4: Purview SDK calls, statuses, DLP policy | `references/purview-dlp.md` |
| Phase 5: CA design for users and agent identities | `references/conditional-access.md` |
| Phase 6: Diagnostics tab internals | `references/diagnostics.md` |
| Anything fails | `references/troubleshooting.md` |

## Maintaining the template

After improving a reference implementation, refresh the bundled template with:
`python <skill>\scripts\build_template.py <repo> --agent-name <its name> --provider "<its provider>" --domain <tenant domain> --admin <upn prefix>`.
It strips the `.env` file, generated configs and tenant GUIDs, and reports any leftovers.
