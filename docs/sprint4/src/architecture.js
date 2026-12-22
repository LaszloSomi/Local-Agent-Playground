"use strict";
// Solution architecture (landscape section).
const { H1, H2, P, lead, callout, bullets, steps, table, figure, twoCol, spacer, C } = require("./helpers");

function architecture() {
  return [
    H1("Solution architecture", { pageBreak: false }),
    P("The reference agent is an ordinary Python web app: a FastAPI chat UI, a LangGraph agent, a local or hosted model and three public tools. Agent 365 integration adds four things, in build order: a Microsoft Entra agent identity, a registry record, the Agent 365 Observability SDK and the Microsoft Purview SDK. Nothing is deployed to Azure. The agent runs on the lab workstation and calls Microsoft services over HTTPS."),
    ...figure("d1.png", 970, 470, "High-level architecture: Agent 365 integration points"),
    lead("Two channels, two jobs", "The Purview SDK sends the prompt and response text to Purview and gets back a verdict, which the agent enforces. OpenTelemetry carries activity telemetry to Agent 365 for Defender, Purview Audit and the admin center; it enforces nothing."),

    H2("Four integration points"),
    ...table(
      ["#", "Integration point", "What it gives the customer", "How this lab adds it"],
      [
        ["1", "**Microsoft Entra agent identity**", "A blueprint and one agent identity per instance. The agent acts for the signed-in user with its own auditable identity, which sign-in logs and Conditional Access can see.", "Microsoft's Agent 365 skills run `a365 setup all --authmode obo` (Activity 04). `Configure-Entra.ps1` adds the web sign-in client and the consents (Activity 05)."],
        ["2", "**Agent 365 registry**", "A record in the Microsoft 365 admin center with the agent's publisher, owner and identity. Administrators can find and block the agent without touching its code.", "The same `a365 setup all` run registers DemoAgent2. `New-AgentInstance.ps1` registers DemoAgent3 (Activity 06)."],
        ["3", "**Agent 365 Observability SDK**", "OpenTelemetry spans for each turn, model call and tool call, exported as the agent identity on behalf of the user. They feed Defender advanced hunting, Purview Audit and DSPM for AI.", "Already in the code: `agent/telemetry.py` and `agent/a365_callbacks.py`. Turned on by the `.env` values that `Configure-Entra.ps1` writes."],
        ["4", "**Microsoft Purview SDK**", "DLP evaluation of each prompt before the model runs and of each response before it's shown, plus the content record behind Activity explorer.", "Already in the code: `agent/purview.py` and `agent/guard.py`. The DLP policy targets DemoAgent3 only (Activities 07 and 08)."],
      ],
      [600, 2800, 5600, 5570],
    ),

    H2("Components and endpoints"),
    ...figure("d2.png", 970, 520, "Solution architecture"),
    ...table(
      ["Component", "Address", "Notes"],
      [
        ["Agent web UIs", "`http://localhost:8000`, `:8001`, `:8002`", "DemoAgent1, DemoAgent2 and DemoAgent3. FastAPI serves the chat page, sign-in, the Diagnostics tab and `/api/purview/scopes`."],
        ["Model", "Ollama `qwen2.5:7b` (local), or\nGitHub Models `openai/gpt-4.1-mini`", "To use GitHub Models, set `LLM_PROVIDER=github` and a `GITHUB_TOKEN` with **Models: read**."],
        ["Tools", "`api.open-meteo.com`\n`geocoding-api.open-meteo.com`\n`nominatim.openstreetmap.org`", "Public weather, city geocoding and address geocoding. No API keys."],
        ["Jaeger", "UI `http://localhost:16686`\nOTLP `http://localhost:4318/v1/traces`", "Local trace viewer for all three agents. It proves emission only."],
        ["Microsoft Entra", "`login.microsoftonline.com`", "User sign-in (authorization code with PKCE), the blueprint token and the on-behalf-of exchange."],
        ["Agent 365 observability", "`https://agent365.svc.cloud.microsoft`\n`/observability/tenants/{tenantId}`\n`/otlp/agents/{agentId}/traces`", "OTLP endpoint for the Observability SDK. The token is issued to the agent identity on behalf of the user."],
        ["Microsoft Graph (Purview)", "`https://graph.microsoft.com/v1.0`\n`/me/dataSecurityAndGovernance/`", "`protectionScopes/compute`, `processContent` and `activities/contentActivities`."],
      ],
      [2400, 4400, 7770],
    ),

    H2("Three agents, one codebase"),
    P("All three agents run the same code. Only their env overlay files and the policy targeting differ. Each overlay is loaded before the shared `.env`, which holds DemoAgent2's identity:", { keepNext: true }),
    ...table(
      ["Capability / expected result", "DemoAgent1: no integration", "DemoAgent2: Entra + observability", "DemoAgent3: Entra + observability + manageability"],
      [
        ["Local UI / env file", "`:8000` / `.env.agent1`", "`:8001` / `.env.agent2`", "`:8002` / `.env.agent3`"],
        ["Entra sign-in / Agent 365 registry", "No integration", "Yes, shared blueprint", "Yes, shared blueprint"],
        ["Observability", "Local Jaeger only", "Jaeger + Agent 365", "Jaeger + Agent 365"],
        ["Purview SDK", "Disabled", "Enabled", "Enabled"],
        ["DLP policy applied", "No Purview enforcement", "Not targeted", "Applied"],
        ["Dallas weather query", "Answer returned*", "Answer returned*", "**Blocked before LLM/tools**"],
        ["San Francisco query", "Answer returned*", "Answer returned*", "Answer returned*"],
      ],
      [3170, 3800, 3800, 3800],
      { firstBold: true },
    ),
    P("*Expected with a healthy model and tools and no other blocking policy.", { size: 18, color: C.grey, spacing: { before: 0, after: 120 } }),
    P("The blueprint shares permissions, not DLP scope. DemoAgent2 and DemoAgent3 inherit the same permissions from one blueprint, but the DLP policy targets only DemoAgent3's agent identity. The Purview SDK stays on in DemoAgent2, so the comparison shows policy targeting, not a disabled SDK."),

    H2("Identity objects and permissions"),
    twoCol(
      [figure("d5.png", 425, 520, "Entra objects and permissions")],
      [
        P("Registration creates three kinds of Entra object, plus the permissions that every agent identity inherits:", { keepNext: true }),
        bullets([
          "**Blueprint** (`DemoAgent2 Blueprint`): the parent app. It exposes the `access_agent_as_user` scope that users sign in to, holds the demo client secret and carries the inheritable permissions.",
          "**Agent identities**: `DemoAgent2 Identity`, created by the skill, and `DemoAgent3 Agent`, created by `New-AgentInstance.ps1`. Each identity's app ID is the `gen_ai.agent.id` in telemetry and the `AgentId` in Defender.",
          "**Web client** (`DemoAgent2-WebClient`): the app that users sign in to in the browser. Its redirect URIs are `http://localhost:8001/auth/callback` and the `:8002` equivalent.",
          "**Inheritable permissions**: the Microsoft Graph Purview scopes (`ProtectionScopes.Compute.User`, `Content.Process.User`, `ContentActivity.Write`), Agent 365 Observability `Agent365.Observability.OtelWrite` and Power Platform `Connectivity.Connections.Read`, an Agent 365 CLI developer default for OBO agents.",
        ]),
      ],
      [6600, 7970],
    ),
    spacer(),

    H2("Sign-in and on-behalf-of token chain"),
    twoCol(
      [figure("d6.png", 600, 470, "User sign-in and on-behalf-of token chain")],
      (() => {
        const s = steps([
          "**Tc.** Alice signs in to the web client (authorization code with PKCE) for `api://<BLUEPRINT_ID>/access_agent_as_user`. The token's audience is the blueprint.",
          "**T1.** The agent requests a blueprint token with the blueprint secret and `fmi_path` set to the agent identity.",
          "**On-behalf-of.** The agent exchanges T1 (client assertion) and Tc (user assertion) for tokens issued to the agent identity for Alice: `OtelWrite` and the Purview Graph scopes.",
          "**Export.** The Observability SDK posts spans to `…/otlp/agents/{agentId}/traces`. The token's `azp` is the agent identity, and the user is Alice.",
        ]);
        return [s, callout("Diagnostics tab", "Each agent UI shows the decoded claims of these tokens (audience, scopes, expiry and a fingerprint), never the raw tokens.")];
      })(),
      [9200, 5370],
    ),
    spacer(),

    H2("One chat turn"),
    ...figure("d7.png", 970, 520, "One chat turn: Purview SDK checks and the spans it produces"),
    ...table(
      ["When", "Microsoft Graph call", "Permission (agent identity, for the user)"],
      [
        ["Before the first prompt, then cached", "`POST protectionScopes/compute`: which activities the user's policies cover (`uploadText` for prompts, `downloadText` for responses) and whether to evaluate inline or offline. Cached per user with its ETag; refreshed after 60 minutes or when Purview reports `modified`.", "`ProtectionScopes.Compute.User`"],
        ["Prompt, before the model runs", "`POST processContent` with the prompt text and `aiAgentInfo` (agent and blueprint IDs). A block verdict ends the turn here.", "`Content.Process.User`"],
        ["Response, before it's shown", "`POST processContent` with the response text.", "`Content.Process.User`"],
        ["No policy scopes the user", "`POST activities/contentActivities`: a metadata-only record, without the text.", "`ContentActivity.Write`"],
      ],
      [4500, 6070, 4000],
    ),
    P("With `evaluateInline`, the agent waits for the verdict before it continues. With `evaluateOffline`, it sends the content and continues. A blocked prompt never reaches the model or the tools, so its trace has only the root `invoke_agent` span."),

    H2("Where the telemetry shows up"),
    ...figure("d8.png", 970, 400, "Where the OpenTelemetry shows up"),
    ...table(
      ["Where", "Typical delay", "What to look for"],
      [
        ["Jaeger (local)", "Seconds", "A root `invoke_agent` span with `Chat` and `execute_tool` children; `gen_ai.agent.id` matches the agent identity."],
        ["Defender advanced hunting (`CloudAppEvents`)", "5–30 minutes", "`InvokeAgent`, `InferenceCall` and `ExecuteToolBySDK` events with the user and the agent ID."],
        ["Purview Audit", "About 1 hour", "Agent activity records for Alice."],
        ["DSPM for AI Activity explorer", "30–60 minutes", "AI interactions with the prompt and response text (content viewers only), and DLP rule matches for DemoAgent3."],
        ["Microsoft 365 admin center, agent page", "Verify in your tenant", "Activity for the registered agent, where the tab is available."],
      ],
      [3600, 2600, 8370],
    ),
    callout("Jaeger proves emission only", "A trace in Jaeger shows that the agent produced the spans. Only Defender, Purview or the admin center prove that Agent 365 received and kept them."),

    H2("DLP through the Purview SDK"),
    P("A custom sensitive information type, `Demo - Restricted City`, matches the keyword Dallas. The DLP policy `Demo - Agent restricted city (Dallas)` blocks prompts and responses that contain it, and its only location is DemoAgent3's agent identity. Because the agent asks Purview before the model runs, a Dallas weather query to DemoAgent3 ends with the Purview block message, while the same query to DemoAgent2 is answered. Checkpoint 3 shows the flow."),
  ];
}

module.exports = { architecture };
