# Agent 365 – Third‑Party Agent Registry Demo

A tiny **third‑party** agent (Python + LangGraph + a local Ollama model) that answers
*"What's the weather in San Francisco?"* or *"Geocode 1 Microsoft Way, Redmond"*, and that you
register in **Microsoft Agent 365**. It's built with two Microsoft SDKs:

- the **Agent 365 Observability SDK** (OpenTelemetry), which sends activity telemetry to **Microsoft Defender**,
  **Purview Audit** and the **Microsoft 365 admin center**;
- the **Purview SDK** (Microsoft Graph Purview APIs), which sends each **prompt and response** to **Microsoft Purview**
  for policy evaluation (DLP, DSPM for AI) before the LLM runs and before the answer is shown.

It runs entirely on a laptop or VM: no Docker, no Azure hosting, no paid model.

```mermaid
flowchart TB
  U[User browser] -- "Entra sign-in (MSAL)" --> W["Web UI :8001 / :8002<br/>FastAPI"]
  W --> A["LangGraph agent<br/>Ollama qwen2.5:7b"]
  A -- tools --> OM["Open-Meteo / OSM Nominatim<br/>weather + geocode"]
  subgraph PVP["Purview SDK path: policy on prompt + response"]
    PS["Purview SDK<br/>guard.py / purview.py"] <== "Graph processContent (OBO)<br/>allow / block" ==> PV["Microsoft Purview<br/>DLP / DSPM for AI / Activity explorer"]
  end
  subgraph OTP["OpenTelemetry path: telemetry only, no policy"]
    D{"Agent 365<br/>Observability SDK"} -. OTLP .-> J["Jaeger :16686<br/>local"]
    D -. "OBO token" .-> A365[Agent 365 Observability]
    A365 -.-> DEF[Defender]
    A365 -.-> PVA["Purview Audit (activity)"]
    A365 -.-> MAC[M365 admin center]
  end
  A == "prompt (uploadText)<br/>response (downloadText)" ==> PS
  A -. "OTel spans<br/>invoke_agent / chat / execute_tool" .-> D
```

> **Two separate channels.** Prompts and responses go from LangGraph to Purview **through the Purview SDK**
> (`processContent`). That's where DLP allows or blocks them. OpenTelemetry carries activity telemetry; it does
> **not** evaluate or enforce prompt/response policies.

| Component | Choice | Why |
|---|---|---|
| Agent framework | LangGraph `create_react_agent` | Genuinely third‑party (not Foundry / Copilot Studio) |
| Model | Ollama `qwen2.5:7b` (default) or GitHub Models | Free, local, works offline |
| Tools | Open‑Meteo (weather, city geocode) + OSM Nominatim (address geocode) | Free, no API keys |
| Identity | Entra Agent ID **blueprint → agent identity**, OBO | The Agent 365 pattern for user‑driven agents |
| Telemetry | Agent 365 Observability SDK (`microsoft-opentelemetry`) → Agent 365 exporter **and** local Jaeger | Show the same trace locally and in Microsoft 365 |
| Data security | **Purview SDK**: Graph `protectionScopes/compute`, `processContent`, `contentActivities` (`agent/purview.py`) | Prompt/response text reaches Purview; DLP can block per policy |

## Quick start

```powershell
.\scripts\setup.ps1     # Python 3.12 venv, Ollama + model, Jaeger, .env + .env.agent1/.env.agent2
.\scripts\run.ps1 -EnvFile .env.agent1   # DemoAgent1: local-only baseline on :8000 + Jaeger :16686
```

Open <http://localhost:8000> and ask *"What's the weather in San Francisco?"*. DemoAgent1 has no sign‑in and its traces go only to Jaeger.

The demo compares three instances of the same code:

| Agent | Port | Env file | Integration |
|---|---|---|---|
| DemoAgent1 | 8000 | `.env.agent1` | None: local only, no Agent 365 integration (Jaeger traces only) |
| DemoAgent2 | 8001 | `.env.agent2` | Entra agent identity + Agent 365 observability (Purview SDK on, no DLP policy targeted) |
| DemoAgent3 | 8002 | `.env.agent3` | Entra + observability + manageability: the demo DLP policy applied |

Each env file is an overlay that `run.ps1 -EnvFile` loads before the shared `.env`, so its values win. `.env` holds the
model, blueprint, web client and secrets, plus DemoAgent2's identity, which registration writes there. `setup.ps1`
creates `.env.agent1` and `.env.agent2`; `New-AgentInstance.ps1` writes `.env.agent3` with DemoAgent3's identity.

After registration, start DemoAgent2 with `.\scripts\run.ps1 -EnvFile .env.agent2` and DemoAgent3 with `.\scripts\run.ps1 -EnvFile .env.agent3`.

To register it in your tenant, sign in with `az login` and run `.\scripts\Register-Agent.ps1 -AgentName DemoAgent2`.
It uses Microsoft's [Agent 365 skills](https://learn.microsoft.com/en-us/microsoft-agent-365/developer/agent-365-skills)
in GitHub Copilot CLI to create the blueprint, agent identity and registry record, then wires up sign‑in and the SDK
permissions. Add DemoAgent3 to the same blueprint with
`.\scripts\New-AgentInstance.ps1 -Name "DemoAgent3 Agent" -Port 8002`, then apply the DLP policy to it with
`.\scripts\New-PurviewDlpDemo.ps1`. See [docs/02-register.md](docs/02-register.md).

> Once registered, `A365_VERBOSE=true` in `.env` makes `run.ps1` print `Exporting N spans to endpoint: …`
> for each attempted batch. This line precedes the HTTP request and does not prove delivery.
> Check the subsequent HTTP response and its body; even HTTP success does not prove Purview
> has processed and made the prompt content viewable. Set it to `false` for a quieter demo console.

## Use GitHub Copilot or another coding agent

You can have a coding agent walk through the same scripts as the PowerShell instructions. Use an agent with access to
the repository **and its local terminal**: GitHub Copilot CLI, VS Code Copilot Chat in Agent mode, the GitHub Copilot
app with this folder added, or another coding agent such as Claude Code. Plain chat cannot run the local setup.

1. **Get and open the repo.** Clone it or download the ZIP from GitHub and extract it, then open the repo folder in
   your coding agent. For example:

   ```powershell
   git clone https://github.com/LaszloSomi/Local-Agent-Playground
   cd Local-Agent-Playground
   ```

2. **Set up the local baseline.** Ask:
   > Read `README.md`, then set up this repo on this machine and start DemoAgent1 with Jaeger.

   The setup script installs the local prerequisites and creates the `.env` files; the run script starts the agent
   and Jaeger. Try the San Francisco weather and geocoding examples before moving on.

3. **Register DemoAgent2.** Ask:
   > Set up this project for Agent 365 with the agent name DemoAgent2, then run
   > `.\scripts\Register-Agent.ps1 -AgentName DemoAgent2 -SkipLaunch`.

   Follow [docs/02-register.md](docs/02-register.md) and Microsoft's Agent 365 skills. For a non-Copilot-CLI path,
   first run `.\scripts\Register-Agent.ps1 -PrintOnly`; the `-SkipLaunch` command validates the generated setup and
   finishes the Entra wiring. DemoAgent2 has Entra agent identity and Agent 365 observability, with the Purview SDK
   enabled but no DLP policy targeted.

4. **Add the DLP example.** Ask:
   > Add DemoAgent3 on port 8002 to the same blueprint, then apply the demo DLP policy to DemoAgent3 only.

   The scripts are `.\scripts\New-AgentInstance.ps1 -Name "DemoAgent3 Agent" -Port 8002` and
   `.\scripts\New-PurviewDlpDemo.ps1`. Follow [docs/05-phase2-dlp-ca.md](docs/05-phase2-dlp-ca.md).

5. **Run and validate the examples.** Ask:
   > Start all three agents and test the San Francisco and Dallas weather queries on each one.

   Run each with `.env.agent1`, `.env.agent2` or `.env.agent3`. Check the resulting telemetry in Jaeger, Defender and
   Purview as described in [docs/03-observability.md](docs/03-observability.md) and
   [docs/05-phase2-dlp-ca.md](docs/05-phase2-dlp-ca.md).

Keep the work staged: ask for one step at a time and review the plan before moving on. The agent should request approval
before running commands; you complete sign-ins yourself, and secrets stay in the git-ignored `.env` files—never paste
them into chat. Tenant registration and policy setup require the appropriate tenant roles and consent; follow the
checkpoints in the linked guides.

**Copilot Cowork is for the Microsoft 365 side, not local setup.** It runs in Microsoft 365 rather than on your laptop
or VM, so it cannot run this repo's scripts. Use it for supporting M365 work such as a customer setup checklist, a
session invitation, or a prerequisites email.

## Documentation

**Start here for a new tenant:** [Admin lab and validation checklist](docs/admin-validation.md).
It lists required access, deployment impact, the evidence for each stage and cleanup limitations.

| Doc | Content |
|---|---|
| [docs/00-diagrams.html](docs/00-diagrams.html) | **All diagrams in one page** (high-level Agent 365 integration points, solution architecture, setup steps, identities, OBO sign-in, chat turn, telemetry routing, DLP, CA) for presenting |
| [docs/Agent365-Demo-Diagrams-clean.pptx](docs/Agent365-Demo-Diagrams-clean.pptx) | Publication copy with generic agent names and author metadata, light background and talk track in speaker notes. Superseded slides are retained in a labeled appendix. Rebuild after editing `00-diagrams.html` with `docs\deck\Build-Deck.ps1` (add `-Render` for PNG previews; `-ArchiveSlides 1,6` archives those existing slide numbers). Rebuilds preserve the appendix; the operator-specific original is kept locally and ignored |
| [docs/sprint4/A365 Sprint 4 - SDK and agent identity.docx](docs/sprint4/A365%20Sprint%204%20-%20SDK%20and%20agent%20identity.docx) | Lighthouse PoV Sprint 4 walkthrough manual (Word): executive summary, solution architecture, requirements, setup activities 01–11, validation checkpoints and appendices, with screenshot placeholders to fill in from the customer's tenant. Rebuild after editing `docs/sprint4/src/` or `00-diagrams.html` with `docs\sprint4\Build-Sprint4Doc.ps1` (prerequisites are in its header; add `-Pdf` for a review PDF in the ignored `docs\sprint4\build` folder) |
| [docs/01-run-agent.md](docs/01-run-agent.md) | Install, run and smoke‑test the agent locally (no tenant needed) |
| [docs/02-register.md](docs/02-register.md) | Register the agent in Entra ID / Agent 365 with Microsoft's Agent 365 skill (or the `a365` CLI by hand), including the Purview SDK permissions, with a portal checkpoint after each step |
| [docs/03-observability.md](docs/03-observability.md) | OpenTelemetry: Jaeger → Defender advanced hunting → Purview → M365 admin center, plus troubleshooting |
| [docs/05-phase2-dlp-ca.md](docs/05-phase2-dlp-ca.md) | Purview SDK + DLP (San Francisco allowed, Dallas blocked), and the Conditional Access design |
| [docs/presenter-script.md](docs/presenter-script.md) | Customer walkthrough talk track with timing cues |
| [docs/04-reset.md](docs/04-reset.md) | Reset between demos, and full tenant cleanup |
| [docs/admin-validation.md](docs/admin-validation.md) | Clean-tenant admin lab, validation evidence, privacy/publishing checks and cleanup limitations |

**Purview SDK (built in):** the Purview SDK is part of the agent and of the registration process.
`Configure-Entra.ps1` makes the Graph Purview scopes (`ProtectionScopes.Compute.User`, `Content.Process.User`,
`ContentActivity.Write`) inheritable permissions on the blueprint, and the agent calls `protectionScopes/compute` +
`processContent` on every prompt and response (as the agent identity, OBO the user). DSPM for AI sees the
prompt/response text and a DLP policy can block it (on DemoAgent3: San Francisco query allowed, Dallas weather query blocked). See
[docs/05-phase2-dlp-ca.md](docs/05-phase2-dlp-ca.md).

**Phase 2 (not built yet):** **Conditional Access** (Alice on a compliant device or corporate network allowed; Bob blocked).

## Repo layout

```
agent/
  app.py              FastAPI web app + per-turn InvokeAgentScope
  graph.py            LangGraph ReAct agent (Ollama or GitHub Models)
  tools.py            get_weather / geocode tools
  telemetry.py        microsoft-opentelemetry distro + Jaeger exporter + token resolver
  a365_callbacks.py   LangChain callback -> InferenceScope / ExecuteToolScope spans
  auth.py             MSAL sign-in + blueprint -> agent identity OBO (exporter token, Purview Graph token)
  guard.py            prompt_guard() / response_guard() -> Purview policy enforcement
  purview.py          Graph Purview APIs: protectionScopes/compute, processContent, contentActivities
  diagnostics.py      /api/diagnostics: token claims, agent identity, grants, CA + Purview policies
  smoke.py            one-turn smoke test (no browser)
  verify_spans.py     prove spans pass the Agent 365 exporter filters, offline
web/index.html        chat UI + Diagnostics tab
scripts/
  setup.ps1           bootstrap (idempotent); creates .env, .env.agent1 and .env.agent2; installs Microsoft's
                      Agent 365 skills
  run.ps1             start Jaeger + Ollama + app (-EnvFile .env.agent1 = DemoAgent1, .env.agent2 = DemoAgent2,
                      .env.agent3 = DemoAgent3)
  Install-Agent365Skills.ps1
                      gh skill install microsoft/agent365-skills (GitHub Copilot or Claude Code)
  Register-Agent.ps1  register with Microsoft's Agent 365 skill in Copilot CLI (blueprint, agent identity,
                      registry record), then run Configure-Entra.ps1; -PrintOnly rehearses
  Configure-Entra.ps1 post-registration wiring (scope, web client app, consent, .env); works with the
                      skill's output or a manual a365.config.json
                      -UseAzCli reuses the `az login` session (no interactive prompt)
                      -IdsOnly writes just the real IDs, no admin sign-in
  New-AgentInstance.ps1
                      add another agent identity to the blueprint: identity, redirect URI,
                      registry record (agent_registry.py), .env.agent<N> overlay
  Sync-AgentPermissions.ps1
                      mirror the blueprint's grants + app roles onto every agent identity
                      (so Entra admin center > Permissions matches the blueprint)
  New-PurviewDlpDemo.ps1
                      DLP policy (Dallas weather query blocked) for DemoAgent3 (-AllInstances: every instance)
  Test-Readiness.ps1  read-only local configuration check (not proof of delivery)
  Grant-PurviewContentViewer.ps1
                      grant a user the Purview role needed to READ prompt/response
                      text in Activity explorer (Global Admin alone is not enough)
                      -CheckOnly reports current membership, changes nothing
  dev/
    Test-ConfigureEntra.ps1  offline harness: runs Configure-Entra.ps1 against a fake tenant (skill and
                             manual CLI output, re-run, name override, -WhatIf, -IdsOnly)
  reset.ps1           local reset; -Tenant for full cleanup
tests/                unit tests (offline; _fixture_env.py fakes blank IDs)
skills/agent365-third-party-agent/
                      Copilot skill to build the NEXT agent from this one (see below)
```

## Reuse: build a new agent with the skill

`skills/agent365-third-party-agent` packages this project as a sanitized template, plus every lesson learned
(registration, observability, Purview SDK and DLP, CA, diagnostics, troubleshooting). It's this repo's own skill, not
one of Microsoft's: the new agent still registers through Microsoft's Agent 365 skills (`Register-Agent.ps1`). It's installed at
`~\.copilot\skills\agent365-third-party-agent`. Ask Copilot something like *"create a new Agent 365 agent that looks up stock prices"*, or scaffold directly:

```powershell
python $HOME\.copilot\skills\agent365-third-party-agent\scripts\new_agent.py `
  --dest D:\Repos\My-New-Agent --name Contoso-StockAgent --provider "Contoso ISV" `
  --description "Looks up stock quotes" --tenant-id <tenant-guid>
```

After changing this repo, refresh the template with
`python skills\agent365-third-party-agent\scripts\build_template.py D:\Repos\Local-Agent-Playground --extra-id <guid>=<name>`
and copy the skill folder back to `~\.copilot\skills`.

> **Security note:** this is a demo. Secrets live in `.env` (git‑ignored) and expire after 30 days.
> In production, use certificates or managed identity (FIC) instead of client secrets.

Before publishing, run `python .\scripts\Test-PublishReadiness.py` and review the staged files.
Local credentials/configs, tools, logs, Office lock files, render output and operator planning notes are ignored.
Do not upload the working folder as a ZIP: ignore rules apply to Git, not arbitrary uploads.
The three-agent comparison and Conditional Access steps are documented plans; they are not provisioned by setup.
