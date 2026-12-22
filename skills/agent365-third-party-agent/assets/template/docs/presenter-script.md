# Presenter script: Agent 365 third‑party agent registry

> 📊 Diagrams for this walkthrough: [00-diagrams.html](00-diagrams.html) (open in a browser)

The [PowerPoint deck](Agent365-Demo-Diagrams-clean.pptx) opens with the current walkthrough. The
**Appendix - superseded slides** section retains the earlier cover, comparison, storyline and registration
slides unchanged for reference; use the main section for the current skill-first setup and three-agent demo.

**Audience:** IT, security and compliance leads (optionally developers). **Length:** about 35 minutes plus Q&A.
**Story:** "Your developers already build agents outside Microsoft's stack. Agent 365 gives each one an
identity, puts it in the registry, makes it visible to Defender and Purview through the Observability SDK, and puts
its prompts and responses under Purview policy through the Purview SDK, without re‑platforming."

## Before the call (T‑60 min)

### Three-agent comparison

Use [diagram 11](00-diagrams.html#d11) to introduce the comparison. The columns read left to right in demo order.

| Capability / expected result | {{AGENT_NAME}}-1: no integration | {{AGENT_NAME}}: Entra + observability | {{AGENT_NAME}}-3: Entra + observability + manageability |
|---|---|---|---|
| Local UI / env file | :8000 / `.env.agent1` | :8001 / `.env.agent2` | :8002 / `.env.agent3` |
| Entra sign-in / Agent 365 registry | No integration | Yes, shared blueprint | Yes, shared blueprint |
| Observability | Local Jaeger only | Jaeger + Agent 365 | Jaeger + Agent 365 |
| Purview SDK | Disabled | Enabled | Enabled |
| DLP policy applied | No Purview enforcement | Not targeted | Applied |
| Dallas weather query | Answer returned* | Answer returned* | Blocked before LLM/tools |
| San Francisco query | Answer returned* | Answer returned* | Answer returned* |

*Expected with healthy model/tools and no other blocking policy.

Setup: {{AGENT_NAME}}-1 from [01-run-agent.md](01-run-agent.md); {{AGENT_NAME}} from [02-register.md](02-register.md) steps 2–5;
{{AGENT_NAME}}-3 from step 6 (`New-AgentInstance.ps1 -Name "{{AGENT_NAME}}-3 Agent" -Port 8002`); the DLP policy from
[05-phase2-dlp-ca.md](05-phase2-dlp-ca.md) (`New-PurviewDlpDemo.ps1` targets {{AGENT_NAME}}-3 only). Start {{AGENT_NAME}}-1 with
`.\scripts\run.ps1 -EnvFile .env.agent1`, then {{AGENT_NAME}} (`.\scripts\run.ps1 -EnvFile .env.agent2 -NoJaeger`) and {{AGENT_NAME}}-3
(`.\scripts\run.ps1 -EnvFile .env.agent3 -NoJaeger`) in separate terminals. The Purview SDK stays enabled on {{AGENT_NAME}}:
the contrast is policy targeting, not a disabled SDK. Optionally target {{AGENT_NAME}} with a collection policy to show
prompt/response content without the DLP block.

- [ ] All three UIs ready; verify the Dallas weather query and the San Francisco query against each
- [ ] Verify {{AGENT_NAME}}-3 is targeted by the DLP policy and {{AGENT_NAME}} is not; check for other blocking policies
- [ ] Diagnostics: {{AGENT_NAME}}-1 has no Entra tokens; {{AGENT_NAME}}/3 have their own agent IDs and SDK tokens
- [ ] Pre-stage {{AGENT_NAME}}/3 telemetry; show distinct identities in the registry and Defender

> "We will compare the same weather agent at three levels. {{AGENT_NAME}}-1 works without Agent 365 integration.
> {{AGENT_NAME}} has an identity and visibility. {{AGENT_NAME}}-3 adds manageability: a DLP policy applied to that agent.
> The blueprint shares permissions; it does not require every agent to have the same DLP policy scope."

### Existing walkthrough readiness

- [ ] All three agents running; <http://localhost:8000>, <http://localhost:8001>, <http://localhost:8002> and <http://localhost:16686> open
- [ ] Signed in as **Alice**; ran 3–4 prompts (SF weather, Redmond address geocode, Paris) → **pre‑stages Defender/Purview data**
- [ ] Browser tabs (signed in as GA, in a separate profile): Entra admin center (Agent ID), M365 admin center (Agents),
      Defender advanced hunting (query from 03 pasted in), Purview Audit
- [ ] `.env` `AGENT365_AGENT_ID` copied into the KQL
- [ ] Fallback: if the tenant is slow, screenshots of Defender/Purview from the pre‑stage run

> If you're showing registration **live** (Part 2), reset first: `.\scripts\reset.ps1 -Tenant`, then pre‑stage
> telemetry with a *second* agent name, or rely on screenshots for Part 4.
> Rehearse with `.\scripts\Register-Agent.ps1 -PrintOnly`, and install the skills (`.\scripts\Install-Agent365Skills.ps1`)
> before the call. If the skill finds an existing Agent 365 config, it asks what to do with it: **1 Reuse** keeps
> the pre‑staged agent but skips the dry run; **2 Create fresh** points `.env` at the new agent.

- [ ] Live registration: `copilot --version` works, and `gh skill list` shows `agent365/a365-setup` and `agent365/make-a365-agent`

---

## Part 1: The agent (5 min)

**Show:** {{AGENT_NAME}}-1 at <http://localhost:8000>, the local-only baseline; code tree in VS Code.

> "This is a deliberately simple third‑party agent: Python, LangGraph, and a local open‑source model
> running in Ollama. No Azure, no Copilot Studio, no Foundry. It has two tools, current weather and
> geocoding, and calls public APIs."

- Ask: *"What's the weather in San Francisco?"* → point at **tools: get_weather**
- Ask the Dallas weather query: *"What's the weather in Dallas?"* → answer returned; no Purview enforcement on this instance
- Ask: *"Geocode 1 Microsoft Way, Redmond, WA"*
- Switch to Jaeger → open the trace → root `invoke_agent`, children `Chat` and `execute_tool`

> "It's already emitting standard OpenTelemetry with the GenAI conventions. Right now only my laptop can see
> it. The question every CISO asks is: *what agents are running, who's using them, and what are they doing
> with our data?*"

## Part 2: Give it an identity and register it (10 min)

**Show:** terminal + Entra admin center + M365 admin center. Follow [02-register.md](02-register.md) steps 2–4.

1. `.\scripts\Register-Agent.ps1 -AgentName {{AGENT_NAME}} -SkipConfigure` → it prints the answers to give and starts
   GitHub Copilot CLI with Microsoft's Agent 365 skill
   > "Microsoft ships Agent 365 onboarding as skills for coding assistants. The skill reads the project, checks the
   > prerequisites and drives the Agent 365 CLI. I approve every command it runs."
2. The detection summary → point at *Python, LangChain* and *observability already wired* → **yes**. Then **1 Register**,
   **1 OBO** ("the agent acts on behalf of the signed‑in user") and **3 Skip** for hosting ("it stays on this laptop")
3. The `a365 setup all --authmode obo` dry run → read the plan aloud → **yes**. The real run (≈2–3 min, the assistant
   may stay quiet until it finishes). While it runs:
   > "Entra Agent ID introduces a **blueprint**, which is the template and holds credentials. Agent **identities**
   > are created from it and are what the agent runs as. They're first‑class identities: sign‑in logs,
   > Conditional Access, lifecycle, sponsors, all of it."
4. **skip** the observability and WorkIQ add‑ons ("this agent already sends telemetry on behalf of the user"), then
   `/exit` after *Agent provisioned with Agent 365*
5. **Checkpoint A:** Entra → Agent ID → the blueprint and the identity. Copy the identity's App ID.
6. **Checkpoint B:** MAC → Agents → All agents → the agent is in the **registry**.
7. `.\scripts\Configure-Entra.ps1 -UseAzCli` → explain two lines: "the web app signs the user in; the agent then acts
   **on behalf of** that user", and "the blueprint now has **inheritable permissions** for the Observability SDK
   and the **Purview SDK**, so every agent identity built from it can send telemetry and ask Purview for a policy decision."

**Key message:** registration takes minutes, is guided by Microsoft's skill (or the `a365` CLI directly), and doesn't
change where or how the agent runs.

> **Fallback:** if the assistant stalls, or the customer doesn't allow coding assistants, run the same
> `a365 setup all` by hand ([02-register.md](02-register.md) step 2b). Both paths create the same objects.

## Part 3: Users, OpenTelemetry and the Purview SDK (5 min)

**Show {{AGENT_NAME}}** at <http://localhost:8001>, signed in as Alice. Ask the Dallas weather query: an answer is expected
because the DLP policy is not applied to this instance, **not** because the Purview SDK is disabled.
Show its registry entry, Diagnostics tokens and agent ID, and pre-staged Agent 365 telemetry.
Do not promise prompt/response visibility without a covering collection policy.

1. On {{AGENT_NAME}} (`run.ps1 -EnvFile .env.agent2`, :8001), **sign in** as Alice → *"weather in San Francisco"* → *telemetry: token-ok* and a `purview:` status
2. Jaeger: the same trace now carries Alice's `user.id` / `user.email` and the agent identity in `gen_ai.agent.id`
3. Entra → Sign‑in logs → Alice → WebClient; Agent sign‑ins → the agent identity acting for Alice

> "The agent uses two Microsoft SDKs, on two separate channels. The **Observability SDK** sends the same OpenTelemetry
> spans to Agent 365, authenticated as the agent on behalf of Alice. That's activity telemetry. The **Purview SDK**
> sends Alice's prompt, and the agent's answer, to Purview *before* the model runs and *before* the answer is shown,
> and Purview says allow or block. OpenTelemetry doesn't enforce anything; the Purview SDK does."

## Part 4: Security and compliance see it (10 min)

Follow [03-observability.md](03-observability.md) §2–§4. Use the pre‑staged data.

1. **Defender** advanced hunting → query 1 → expand an `ExecuteToolBySDK` row → the tool and arguments
   > "Your SOC can hunt across agent actions in the same place as email and endpoint telemetry."
2. **Defender** AI agents view → the agent's activity
3. **Purview** Activity explorer → Alice's interaction → the prompt and the response
   > "The prompt and answer text got here through the Purview SDK (`processContent`), and DSPM for AI classifies it."
4. **MAC** → agent → Activity and **Security** tabs → *(optional)* **Block** the agent → retry in the UI → it fails → unblock

## Part 5: Managed agent comparison and what's next (3 min)

Switch to **{{AGENT_NAME}}-3** at <http://localhost:8002>, with the same user and the Dallas weather query. Show the Purview
block before the LLM/tools run, then run the San Francisco query and show the successful answer. Open Diagnostics and
the Purview policy evidence. Revisit diagram 11: {{AGENT_NAME}}-1 has no integration; {{AGENT_NAME}} is registered and observable;
{{AGENT_NAME}}-3 is registered, observable and has the DLP policy applied.

> "The code and model are the same. {{AGENT_NAME}} and {{AGENT_NAME}}-3 share a blueprint and the SDK permissions,
> but the DLP policy is applied only to {{AGENT_NAME}}-3. The difference is the policy scope, not a hard-coded city check."

> "Because the agent has an identity and runs on behalf of a user, the policies you already have apply to it:"

- **DLP** (built in via the Purview SDK): the San Francisco query is allowed and the Dallas weather query is blocked on {{AGENT_NAME}}-3 by the targeted Purview policy (`scripts\New-PurviewDlpDemo.ps1`), not code.
- **Conditional Access** (Phase 2): Alice on a compliant device or the corporate network can use the agent; Bob on an
  unmanaged device or network is blocked at sign‑in.

## Likely questions

| Q | A |
|---|---|
| Does the agent have to run in Azure? | No. This one runs on a laptop; production can be any cloud or on‑prem. Only the identity and telemetry go to Microsoft. |
| What does the agent need to change? | Add the Agent 365 Observability SDK exporter (≈50 lines here), the Purview SDK calls before and after the LLM (`agent/purview.py`, `agent/guard.py`), and acquire tokens as the agent identity. The business logic doesn't change. |
| Do I need a coding assistant to register an agent? | No. Microsoft's Agent 365 skills guide the setup and run the same `a365` CLI commands you can run by hand. Microsoft also ships skills that add observability (`instrument-observability`, app‑only S2S export) and Purview DLP (`purview-dlp-integration`, for agents on the Agent 365 hosting SDK). This agent is a plain FastAPI app that sends both per user (OBO), so it carries the equivalent code itself. |
| Is the prompt content sent to Microsoft? | Yes, on two channels. The **Purview SDK** (`processContent`) sends prompt and response text to Purview, which applies DLP and DSPM for AI. OpenTelemetry spans carry activity telemetry for Defender, Purview Audit and the admin center, but OTel doesn't evaluate or enforce prompt/response policies. |
| Which license? | Identity needs only Agent 365 enabled. Observability needs at least one E7/Agent 365 license assigned in the tenant. DLP for AI needs Purview PAYG. |
| OBO vs S2S? | OBO for user‑driven agents (per‑user attribution and CA). S2S for autonomous or background agents. |
| What about secrets? | The demo uses 30‑day client secrets. Production uses certificates or managed identity (federated credentials). |
