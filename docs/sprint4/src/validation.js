"use strict";
// Validation: Checkpoints 1-3, the optional checks and the scorecard (portrait, after Setup).
const {
  state, H1, H2, H3, P, lead, callout, label, code, bullets, stepper, table, figure, visual, twoCol, spacer,
} = require("./helpers");

// "Expected check:" sits under the numbered step it belongs to.
const check = (t) => lead("Expected check", t, { indent: { left: 350 }, keepNext: /:\s*$/.test(t) || undefined });
const RESULT_W = [2200, 4238, 3200];

function intro() {
  return [
    H1("Validation"),
    label("VERIFY", "15 minutes in Session 2, plus a follow-up for late evidence"),
    P("Validation checks the three proof points in the customer's tenant and records a result for gates G1–G3. Run the checkpoints in order, record each result in the Lab Record, then complete the scorecard."),
    P("A gate is Met only by the evidence its decision rule names: native portal records for G1 and G2, and for G3 Purview's inline decision as the agent reports it, plus DemoAgent2's contrast. Scripts, local logs and traces support a result, but they don't decide it."),
    lead("Customer value", "The customer sees each claim proved in their own tenant, in the portals they would use to govern a production agent."),
    lead("Exit evidence", "A completed scorecard and Lab Record. Each gate is Met, or Pending with an owner and a follow-up date."),

    H2("Before you start"),
    ...bullets([
      "Open the Lab Record (Appendix A). You compare each portal record with the IDs from Activities 04–06 and Alice's prompt times from Activity 09.",
      "Keep DemoAgent2, DemoAgent3 and Jaeger running. Restarting Jaeger loses the local traces. If you stopped DemoAgent1, start it again with `.\\scripts\\run.ps1 -EnvFile .env.agent1`; Checkpoint 3 uses it.",
      "Open the admin portals as the lab administrator in a separate browser profile, so Alice's InPrivate window stays signed in to the agents.",
      "Compare times in UTC. Portals differ, so note whether each one shows UTC or local time.",
      "If Alice's turns are less than an hour old, run Checkpoint 1 and the local checks now, and the portal checks at the follow-up. Turns from an earlier rehearsal in the same tenant can serve as evidence; record which turns you used.",
    ]),
    P("Record each check with one of these results:", { keepNext: true }),
    ...table(
      ["Result", "Use it when"],
      [
        ["**Met**", "The evidence that the decision rule names is present, and its IDs and times match the Lab Record."],
        ["**Partially met**", "Some of the named evidence is present. For example, DemoAgent2 has a registry record and DemoAgent3 doesn't."],
        ["**Not met**", "The evidence is still absent at the follow-up, or it contradicts the expected result. Record what you saw."],
        ["**Pending**", "The evidence can still arrive. Record the time of the turn or change, an owner and a follow-up date."],
        ["**Not run**", "An optional check that this delivery skipped."],
      ],
      [2000, 7638],
    ),
    P("Each kind of evidence arrives at its own speed:", { keepNext: true }),
    ...table(
      ["Evidence", "Where", "Typical delay", "If it hasn't arrived"],
      [
        ["Local trace", "Jaeger, `http://localhost:16686`", "Seconds", "Check that the agent and Jaeger are running."],
        ["Agent identities and registry records", "Entra admin center, Microsoft 365 admin center", "Minutes", "Read the registry records with Microsoft Graph (Checkpoint 1)."],
        ["Telemetry events", "Defender advanced hunting", "5–30 minutes", "Confirm the export (Checkpoint 2), then record Pending with the turn time."],
        ["Audit records", "Purview > Audit", "About an hour, sometimes longer", "Record Pending and search again at the follow-up."],
        ["AI activity and DLP matches", "Purview > DSPM > Activity explorer", "30–60 minutes or longer", "Use Audit for G2. G3 doesn't depend on it."],
        ["DLP enforcement", "DemoAgent3's meta line", "Up to an hour after the policy is created", "Record G3 as Pending with the policy creation time (Activity 08)."],
      ],
      [2200, 2800, 1500, 3138],
    ),
  ];
}

function cp1() {
  const sE = stepper(), sM = stepper(), sC = stepper();
  return [
    H2("Checkpoint 1  |  Identity and registry"),
    label("VERIFY / INSPECT EVIDENCE", "Lab administrator, customer approver"),
    P("Confirm that DemoAgent2 and DemoAgent3 each have an agent identity under one blueprint and a record in the Agent 365 registry. This covers checks A and B.", { keepNext: true }),

    H3("Entra admin center"),
    ...sE(["Go to `https://entra.microsoft.com` > **Agent ID** > **Agent blueprints**, and open `DemoAgent2 Blueprint`. Labels can change while Agent ID is in preview."]),
    check("Its app ID matches the blueprint ID in the Lab Record, and the lab administrator is an owner or sponsor."),
    ...sE(["Go to **All agent identities** and search for `DemoAgent`."]),
    check("`DemoAgent2 Identity` and `DemoAgent3 Agent` both belong to `DemoAgent2 Blueprint`, and their app IDs match the Lab Record."),
    ...sE(["Open `DemoAgent2 Identity`."]),
    check("The overview shows the blueprint and the sponsor. The permissions list the Purview SDK scopes, `Agent365.Observability.OtelWrite` and `Connectivity.Connections.Read`, as in Activity 05."),
    ...visual({
      title: "DemoAgent2's agent identity",
      route: "Entra admin center > Agent ID > All agent identities > `DemoAgent2 Identity`",
      capture: "The identity's overview: its app ID, its blueprint and its sponsor or owner.",
      file: "sprint4-cp1a-entra-identity.png",
      read: "The agent has its own identity in the directory, linked to the blueprint and to an accountable person.",
      verify: "The app ID matches the Lab Record. It's the agent ID that Defender and Purview Audit show in Checkpoint 2.",
      limit: "An agent identity shows that the agent can get tokens. It doesn't show a registry record or telemetry.",
    }),

    H3("Microsoft 365 admin center"),
    ...sM(["Go to `https://admin.cloud.microsoft` > **Agents** > **All agents**, and search for `DemoAgent`."]),
    check("The list includes a record for each agent, as `DemoAgent2 Agent` and `DemoAgent3 Agent` or by the agent name."),
    ...sM(["Open DemoAgent2's record."]),
    check("**Overview** shows the publisher, the blueprint, the agent identity and the owner or sponsor."),
    ...visual({
      title: "The registry record in the Microsoft 365 admin center",
      route: "Microsoft 365 admin center > Agents > All agents > DemoAgent2",
      capture: "The agent's **Overview**, with the blueprint, the agent identity and the owner or sponsor.",
      file: "sprint4-cp1b-admin-center.png",
      read: "The agent built outside Microsoft's stack is listed with Microsoft's agents, with an accountable owner.",
      verify: "The agent identity matches DemoAgent2's in the Lab Record.",
      limit: "Not captured in the reference lab. If the record doesn't appear, use the Graph read below and record the admin center view as Pending.",
    }),

    H3("Registry records through Microsoft Graph"),
    P("Read both registry records directly. This also works while the admin center catches up. Replace the placeholder with DemoAgent3's registry ID from the Lab Record:", { keepNext: true }),
    code([
      "$gen = Get-Content .\\a365.generated.config.json -Raw | ConvertFrom-Json",
      "$tenant = az account show --query tenantId -o tsv",
      "$cliApp = az ad app list --display-name \"Agent 365 CLI\" --query \"[0].appId\" -o tsv",
      "Connect-MgGraph -TenantId $tenant -ClientId $cliApp `",
      "  -Scopes AgentRegistration.ReadWrite.All -NoWelcome",
      "$uri = \"https://graph.microsoft.com/beta/copilot/agentRegistrations\"",
      "Invoke-MgGraphRequest GET \"$uri/$($gen.agentRegistrationId)\"",
      "Invoke-MgGraphRequest GET \"$uri/<DEMOAGENT3_REGISTRATION_ID>\"",
    ], { size: 17 }),
    check("Each response has an `agentIdentityId` that matches that agent's identity ID in the Lab Record, and an `agentIdentityBlueprintId` that matches the blueprint ID. `managedByAppId` is the Agent 365 first-party app."),
    lead("No Agent 365 CLI app", "If `$cliApp` is empty, the tenant has no app registration with that name. Use the admin center view, or pass `-ClientId` for an app that has the delegated `AgentRegistration.ReadWrite.All` permission."),
    lead("Don't use these as checks", "The legacy `/beta/agentRegistry/agentInstances` endpoint returns 404. `scripts\\agent_registry.py` creates a record when none exists, so it isn't read-only."),

    H3("Read-only CLI checks"),
    ...sC(["Confirm the same objects and their permissions with the Agent 365 CLI. None of these commands changes anything:"]),
    code([
      "$name = \"DemoAgent2\"",
      "$tid  = az account show --query tenantId -o tsv",
      "a365 setup all --agent-name $name --authmode obo --dry-run",
      "a365 query-entra blueprint-scopes --agent-name $name --tenant-id $tid",
      "a365 query-entra instance-scopes --agent-name $name --tenant-id $tid",
      "a365 query-entra inheritance --agent-name $name --tenant-id $tid",
    ], { size: 17 }),
    ...table(
      ["Command", "Expected result"],
      [
        ["`setup all … --dry-run`", "Every phase says reuse or skipped, never create. The messaging endpoint is skipped, as expected."],
        ["`query-entra blueprint-scopes`", "Microsoft Graph `Content.Process.User`, `ContentActivity.Write` and `ProtectionScopes.Compute.User`, `Agent365.Observability.OtelWrite`, and Power Platform API `Connectivity.Connections.Read`. The observability resource may be listed as `maven-prod`."],
        ["`query-entra instance-scopes`", "`Agent365.Observability.OtelWrite` on the observability resource."],
        ["`query-entra inheritance` (newer CLI versions)", "`Effective inheritance: OK` for each resource. The command exits with 1 if any resource isn't OK."],
      ],
      [3000, 6638],
    ),
    ...sC(["Read the summary of the last `a365 setup` run from the CLI's log:"]),
    code([
      "$log = \"$env:LOCALAPPDATA\\Microsoft.Agents.A365.DevTools.Cli\\logs\\a365.setup.log\"",
      "Select-String $log -Pattern 'Setup Summary' -Context 0,9",
    ], { size: 17 }),
    check("The summary lists what each phase created, reused or skipped, and ends without errors."),
    lead("Read with care", "`\"completed\": false` in `a365.generated.config.json` doesn't mean that setup failed. Rely on the dry run and the portal records."),
    lead("Shortcut", "`.\\scripts\\Test-Readiness.ps1 -Tenant` runs the scope checks in one step. A pass supports G1, but doesn't decide it."),

    P("Record the results:", { keepNext: true }),
    ...table(
      ["Check", "Met when", "Result and note"],
      [
        ["Blueprint", "`DemoAgent2 Blueprint` exists, and its app ID matches the Lab Record.", ""],
        ["DemoAgent2 identity", "`DemoAgent2 Identity` belongs to the blueprint, and its app ID matches the Lab Record.", ""],
        ["DemoAgent3 identity", "`DemoAgent3 Agent` belongs to the same blueprint, with its own app ID.", ""],
        ["Registry records", "The admin center or the Graph read shows a record for each agent, linked to its agent identity.", ""],
        ["Permissions", "The blueprint's scopes are inheritable and consented, and the agent identity has `OtelWrite`.", ""],
      ],
      RESULT_W,
    ),
    callout("Decision rule", "G1 is Met when both agents have an agent identity under the blueprint and a registry record. It's Partially met when one agent lacks either, for example when DemoAgent3 was created with `-SkipRegistry`. It's Not met when neither agent has a registry record."),
    lead("Learning check", "The admin center lists both agents, but Defender has no events for them yet. Is G1 Met? Expected answer: Yes. G1 is about identity and registration. Telemetry is G2, checked next."),
    lead("Result boundary", "A registry record shows that Agent 365 knows the agent. It doesn't show that the agent's telemetry arrives, or that a policy applies to it."),
  ];
}

function cp2() {
  const sJ = stepper(), sD = stepper(), sA = stepper(), sX = stepper(), sS = stepper();
  return [
    H2("Checkpoint 2  |  Observability SDK"),
    label("VERIFY / INSPECT EVIDENCE", "Lab administrator, security reviewer"),
    P("Follow one of Alice's DemoAgent2 turns from the local trace to Microsoft Defender and Microsoft Purview, attributed to Alice and to DemoAgent2's agent identity. This includes check D, the sign-in logs.", { keepNext: true }),

    H3("Supporting evidence: Jaeger and the exporter log"),
    ...sJ(["In Jaeger, `http://localhost:16686`, select the service **DemoAgent2** and **Find Traces**. Open the trace for the San Francisco query at the time in the Lab Record."]),
    check("The trace has four spans: `invoke_agent DemoAgent2`, two `Chat` spans and `execute_tool get_weather`. On the `invoke_agent` span, `user.id` is Alice's object ID, `user.email` is her user name, `gen_ai.agent.id` is DemoAgent2's agent identity ID and `gen_ai.conversation.id` is set."),
    ...sJ(["Optional: list which spans carry the prompt. The Jaeger API needs RFC 3339 times:"]),
    code([
      "$svc   = \"DemoAgent2\"",
      "$end   = (Get-Date).ToUniversalTime().ToString(\"yyyy-MM-ddTHH:mm:ssZ\")",
      "$start = (Get-Date).ToUniversalTime().AddHours(-1).ToString(\"yyyy-MM-ddTHH:mm:ssZ\")",
      "$q = \"query.service_name=$svc&query.start_time_min=$start&query.start_time_max=$end\"",
      "$r = Invoke-RestMethod \"http://localhost:16686/api/v3/traces?$q\"",
      "foreach ($s in $r.result.resourceSpans.scopeSpans.spans) {",
      "  $op    = ($s.attributes | Where-Object key -eq 'gen_ai.operation.name').value.stringValue",
      "  $hasIn = ($s.attributes | Where-Object key -eq 'gen_ai.input.messages') -ne $null",
      "  \"{0,-42} op={1,-14} input={2}\" -f $s.name, $op, $hasIn",
      "}",
    ], { size: 17 }),
    check("`invoke_agent` and `Chat` show `input=True`, and `execute_tool` shows `input=False`. Tool spans don't carry the prompt, by design."),
    ...sJ([
      "If Defender and Audit are still empty after the expected delay, confirm that the export left the workstation. Set `A365_VERBOSE=true` in `.env`, restart DemoAgent2, sign in as Alice again and send the San Francisco query.",
    ]),
    check("The DemoAgent2 window shows `Exporting 4 spans to endpoint: https://agent365.svc.cloud.microsoft/observability/…`, then `HTTP 200 success. Correlation ID: …`. Record the correlation ID in the Lab Record. Then set `A365_VERBOSE=false` and restart DemoAgent2."),
    lead("Read with care", "HTTP 200 shows that the service accepted the spans, not that it kept them. Without an assigned license, the service drops the data silently (`tenant_not_licensed`). `Instrumentation skipped for library …` lines are harmless."),

    H3("Defender advanced hunting"),
    ...sD([
      "Go to `https://security.microsoft.com` > **Investigation & response** > **Hunting** > **Advanced hunting**.",
      "Run this query with DemoAgent2's agent identity ID from the Lab Record:",
    ]),
    code([
      "let agentId = \"<AGENT365_AGENT_ID>\";",
      "CloudAppEvents",
      "| where Timestamp > ago(24h)",
      "| where ActionType in (\"InvokeAgent\", \"InferenceCall\", \"ExecuteToolBySDK\")",
      "| where RawEventData has agentId",
      "| project Timestamp, ActionType, AccountDisplayName, AccountObjectId, IPAddress, RawEventData",
      "| order by Timestamp desc",
    ], { size: 17 }),
    check("Each of Alice's turns has an `InvokeAgent` row and, usually, two `InferenceCall` rows and one `ExecuteToolBySDK` row, at the times in the Lab Record. The `InvokeAgent` row names Alice; the other rows may not."),
    ...sD(["Expand `RawEventData` on an `ExecuteToolBySDK` row."]),
    check("It shows the tool and its arguments, such as `{\"place\": \"San Francisco\"}`: the same content as the Jaeger span."),
    ...sD(["Summarize the turns per conversation:"]),
    code([
      "let agentId = \"<AGENT365_AGENT_ID>\";",
      "CloudAppEvents",
      "| where Timestamp > ago(24h) and RawEventData has agentId",
      "| extend Raw = todynamic(RawEventData)",
      "| extend Conversation = tostring(Raw.ConversationId), Tool = tostring(Raw.ToolName)",
      "| summarize Turns = countif(ActionType == \"InvokeAgent\"),",
      "            LlmCalls = countif(ActionType == \"InferenceCall\"),",
      "            Tools = make_set_if(Tool, ActionType == \"ExecuteToolBySDK\" and isnotempty(Tool)),",
      "            Users = make_set(AccountDisplayName)",
      "            by Conversation",
    ], { size: 17 }),
    check("One row per conversation, with its turns, model calls, tools and users. If `Tools` is empty, expand a row from the first query and adjust the `Raw.` field names to match your tenant."),
    ...sD(["Check how Defender inventories the agents. The `AgentsInfo` table is in preview:"]),
    code([
      "AgentsInfo",
      "| where AgentName has \"DemoAgent\"",
      "| summarize arg_max(Timestamp, *) by AgentId",
      "| project Timestamp, AgentName, Platform, EntraAgentId, EntraBlueprintId,",
      "          LifecycleStatus, ObservabilityId",
    ], { size: 17 }),
    check("A row for each agent, with `EntraAgentId` equal to its agent identity ID and `LifecycleStatus` `Active`."),
    ...sD(["Run the first query again with DemoAgent3's agent identity ID."]),
    check("The San Francisco turn has all three event types. The blocked Dallas weather turn has only `InvokeAgent`, because the model and the tools never ran."),
    lead("Agent views", "Defender may also list the agents under **Assets** > **AI agents**, depending on the preview ring. The queries are the evidence."),
    ...visual({
      title: "Alice's turn in Defender",
      route: "Defender portal > Investigation & response > Hunting > Advanced hunting",
      capture: "The first query's results for DemoAgent2, with Alice's `InvokeAgent` row and the `RawEventData` of an `ExecuteToolBySDK` row expanded.",
      file: "sprint4-cp2a-defender.png",
      read: "One turn becomes several events: the agent invocation, each model call and the tool call. The `InvokeAgent` row names Alice.",
      verify: "The agent ID in `RawEventData` is DemoAgent2's agent identity ID, and the time matches the Lab Record.",
      limit: "Not captured in the reference lab. If no rows appear after 30 minutes, record Defender as Pending and rely on Purview Audit for G2.",
    }),

    H3("Purview Audit"),
    ...sA([
      "Go to `https://purview.microsoft.com` > **Audit** > **New search**. Your account needs the Audit Logs or View-Only Audit Logs role, for example through the Audit Reader role group.",
      "Set the date range to cover Alice's turns and set **Users** to Alice. If the workload filter offers `Agent365`, select it. Run the search; it can take several minutes.",
      "Open the `InvokeAgent` record at the time of the San Francisco query.",
      "To see the child records, search again without the user filter. They have no user, so a search for Alice doesn't return them. Match them to the root record by `TraceId`.",
    ]),
    P("Read the records:", { keepNext: true }),
    ...table(
      ["Field", "Root record (InvokeAgent)", "Child records"],
      [
        ["User", "`UserId` is Alice's user name, and `UserType` is 0.", "`UserId` is `N/A`, and `UserType` is 13."],
        ["Agent", "`TargetAgentId`, `TargetAgentName` and `TargetAgentBlueprintID`. The top-level `AgentId` is all zeros.", "`AgentId` and `AgentName`."],
        ["Correlation", "`ConversationId`, `TraceId` and `OpId`.", "`ParentId` is the root's `OpId`, with the same `TraceId`."],
        ["Detail", "`PlatformTargetAgentType` is `CustomBuiltAgentsUsingSDK`, and `InvokeSource` is `microsoft-opentelemetry`.", "`InferenceCall` records have `ModelTransparencyDetails`; `ExecuteToolBySDK` records have `ToolName`."],
      ],
      [2400, 3619, 3619],
    ),
    check("The root record's `TargetAgentId` is DemoAgent2's agent identity ID, and its `UserId` is Alice. A typical turn has one root record, two `InferenceCall` records and one tool record. Export the results to CSV for the customer's evidence folder."),
    ...visual({
      title: "Alice's turn in Purview Audit",
      route: "Purview portal > Audit > the search results > the `InvokeAgent` record",
      capture: "The root record's details, with `UserId`, `TargetAgentId`, `TargetAgentName` and `ConversationId` visible.",
      file: "sprint4-cp2b-purview-audit.png",
      read: "One record attributes the turn to both Alice and DemoAgent2's agent identity.",
      verify: "`TargetAgentId` matches the Lab Record, and `TraceId` matches the Jaeger trace.",
      limit: "In the reference lab, the audit records held metadata, not the prompt text.",
    }),

    H3("Activity explorer"),
    ...sX([
      "In the Purview portal, go to **DSPM** > **Discover** > **Activity explorer** > **AI activities**. Some tenants still label it DSPM for AI.",
      "Filter to DemoAgent2, or search for Alice. Open the invoke-agent row for the San Francisco query, not the **Execute Tool by SDK** row.",
    ]),
    check("The details show Alice, DemoAgent2's agent identity as the agent participant and the blueprint under **Instance of**."),
    lead("Prompt text", "The prompt and the response need the Data Security AI Content Viewers role from Activity 10 and a full sign-out and sign-in. Tool rows never carry them. In the reference lab, the details showed `Related activity not found` and no prompt text. G2 doesn't depend on the text."),
    lead("Empty explorer", "If Audit has records but Activity explorer is empty, check that you're in the DSPM explorer, not the classic one under Information Protection, and that DSPM is turned on under **DSPM** > **Getting started**."),
    lead("Banner", "The banner \"Your role can't view AI Visits or user risk levels\" is about Insider Risk Management. It doesn't affect this check."),
    ...visual({
      title: "The interaction in Activity explorer",
      route: "Purview portal > DSPM > Discover > Activity explorer > AI activities",
      capture: "The invoke-agent row for Alice's San Francisco query, with its details open.",
      file: "sprint4-cp2c-activity-explorer.png",
      read: "Purview lists the third-party agent's interaction with the same user and agent attribution as Microsoft's own AI apps.",
      verify: "The agent participant ID matches DemoAgent2's agent identity ID.",
      limit: "The prompt text may not appear, even with the content viewer role.",
    }),

    H3("Admin center and sign-in logs"),
    ...sS(["In the Microsoft 365 admin center, open DemoAgent2's record > **Activity**."]),
    check("Runs and active users include Alice's turns. The **Security** tab needs an E7 or Agent 365 license. Labels can change while Agent 365 is in preview."),
    ...sS(["In the Entra admin center, go to **Monitoring & health** > **Sign-in logs**."]),
    check("**User sign-ins (interactive)** shows Alice signing in to `DemoAgent2-WebClient`. **Agent sign-ins**, or **Service principal sign-ins** in some tenants, shows `DemoAgent2 Identity` getting tokens on her behalf."),
    ...visual({
      title: "Alice's sign-in and the agent's token requests",
      route: "Entra admin center > Monitoring & health > Sign-in logs",
      capture: "Alice's interactive sign-in to `DemoAgent2-WebClient`, and the agent sign-in for `DemoAgent2 Identity` at about the same time.",
      file: "sprint4-cp2d-sign-ins.png",
      read: "Alice signs in to the web client, and the agent identity then gets tokens on her behalf.",
      verify: "The times match Alice's first prompt in the Lab Record.",
      limit: "Sign-ins show that tokens were issued. They don't show what the agent did with them.",
    }),

    P("Record the results:", { keepNext: true }),
    ...table(
      ["Check", "Met when", "Result and note"],
      [
        ["Local trace", "DemoAgent2's trace has four spans with Alice's and DemoAgent2's IDs.", ""],
        ["Export (optional)", "The verbose log shows `HTTP 200 success` with a correlation ID.", ""],
        ["Defender", "`CloudAppEvents` rows for Alice's turn, with DemoAgent2's agent ID in `RawEventData`.", ""],
        ["Purview Audit", "An `InvokeAgent` record with Alice as `UserId` and DemoAgent2 as `TargetAgentId`.", ""],
        ["DemoAgent3", "Defender or Audit shows DemoAgent3's turns. The blocked turn has the root event only.", ""],
        ["Activity explorer (optional)", "The invoke-agent row shows Alice and DemoAgent2.", ""],
      ],
      RESULT_W,
    ),
    callout("Decision rule", "G2 is Met when Defender or Purview Audit shows Alice's turn with DemoAgent2's agent ID: in Defender, in `RawEventData`; in Audit, as `TargetAgentId`. If neither shows it yet, record Pending with the turn time and the correlation ID. If both are still empty a day later, record Not met and check the license and the exporter (Appendix B)."),
    lead("Learning check", "The exporter logs `HTTP 200 success`, but Defender and Audit are still empty after an hour. Is G2 Met? Expected answer: No. Record Pending with the correlation ID, and check that a user in the tenant has an E7 or Agent 365 license. Without one, the service drops the data silently."),
    lead("Result boundary", "G2 shows that the agent's telemetry reaches the security and compliance portals, attributed to the user and the agent. It doesn't show that a policy evaluates the agent's content: that's G3."),
  ];
}

function cp3() {
  const s = stepper();
  const fig = figure("d9.png", 270, 640, "DLP through the Purview SDK: the San Francisco query allowed, the Dallas weather query blocked");
  const n = state.figures;
  const left = [
    P(`**How the decision is made** (Figure ${n})`, { keepNext: true, spacing: { after: 60 } }),
    ...bullets([
      "Before the model runs, the agent's prompt guard asks Purview which policies apply to Alice on this agent (`protectionScopes/compute`), and caches the answer per user.",
      "When a policy applies inline, the guard sends the prompt to Purview's `processContent` API as `uploadText`, with DemoAgent3's agent identity acting on Alice's behalf.",
      "The policy's location is DemoAgent3's agent identity ID. Its condition is the sensitive information type `Demo - Restricted City`, which matches Dallas.",
      "The San Francisco query doesn't match. The model and the tool run, and the response guard checks the answer the same way, as `downloadText`.",
      "The Dallas weather query matches. Purview returns a block, the agent shows the policy message and nothing else runs. Purview records the match.",
    ]),
  ];
  return [
    H2("Checkpoint 3  |  Purview SDK DLP"),
    label("VERIFY / INSPECT EVIDENCE", "Lab administrator, compliance reviewer"),
    P("Confirm that a Purview policy, not the agent's code, blocks the Dallas weather query on DemoAgent3, and that the same query gets an answer on DemoAgent2. This is check E.", { keepNext: true }),
    twoCol(left, fig, [4900, 4738]),
    spacer(),

    ...s(["Signed in to DemoAgent3, `http://localhost:8002`, as Alice, open `http://localhost:8002/api/purview/scopes`."]),
    check("`modes.uploadText` is `evaluateInline`. If it's `none` or `evaluateOffline`, the policy hasn't reached this agent and user yet."),
    ...s(["On DemoAgent3's **Diagnostics** tab, read the **Purview policies (Purview SDK)** card."]),
    check("It lists an `evaluateInline` scope for DemoAgent3's location. On DemoAgent2, the same card says that no Purview protection scope covers this user and agent."),
    ...s(["Send **What's the weather in San Francisco?** and **What's the weather in Dallas, TX?** to DemoAgent3, or use Alice's turns from Activity 09. Compare the meta lines:"]),
    ...table(
      ["Query", "DemoAgent3 shows", "What it means"],
      [
        ["San Francisco query", "The answer, with `purview: prompt:inline-allowed · response:inline-allowed`", "A policy evaluated the prompt and the response, and allowed both."],
        ["Dallas weather query", "`Blocked by your organization's data protection policy (Microsoft Purview).` with `purview: prompt:inline-blocked` and no `tools:` part", "The policy matched the prompt. The model and the tools never ran."],
        ["Either query", "`no-scope-activity-logged`, `offline-sent`, `error: …` or `token-error`", "No inline decision was made. Use the troubleshooting table below. G3 isn't Met."],
      ],
      RESULT_W,
    ),
    ...s(["In Jaeger, select the service **DemoAgent3** and **Find Traces**."]),
    check("The San Francisco turn shows **4 Spans**. The blocked turn shows **1 Span**: `invoke_agent DemoAgent3` alone."),
    ...visual({
      title: "The blocked turn in Jaeger",
      route: "Jaeger, `http://localhost:16686`, service DemoAgent3",
      capture: "The trace list with the San Francisco turn (4 spans) and the blocked Dallas weather turn (1 span).",
      file: "sprint4-cp3a-jaeger-root-only.png",
      read: "The blocked turn ended at the prompt guard, with no model call and no tool call.",
      verify: "The blocked trace's time matches the Dallas weather query in the Lab Record.",
      limit: "Jaeger is local, supporting evidence. Purview's decision, as the meta line reports it, decides G3.",
    }),
    ...s(["In the Purview portal, open **DSPM** > **Discover** > **Activity explorer** > **AI activities**, and find DemoAgent3's turn for the Dallas weather query."]),
    check("The activity shows a match for the rule `Block restricted city in agent prompts and responses` and the sensitive information type `Demo - Restricted City`. It can take 30–60 minutes to appear, and the labels may differ."),
    ...visual({
      title: "The DLP match in Purview",
      route: "Purview portal > DSPM > Discover > Activity explorer > AI activities",
      capture: "DemoAgent3's Dallas weather turn, with the DLP rule match in its details.",
      file: "sprint4-cp3b-dlp-match.png",
      read: "Purview recorded the match against a policy that the compliance team owns.",
      verify: "The policy and the rule match Activity 08, and the agent is DemoAgent3.",
      limit: "Not captured in the reference lab. If the match hasn't appeared, record it as Pending; G3 can still be Met from the inline decision.",
    }),
    ...s([
      "Optional: check Purview > **Data loss prevention** > **Alerts**, and Defender > **Incidents & alerts**. The script creates the rule with alerts turned on, but alerts for an agent location haven't been verified.",
      "Send the Dallas weather query to DemoAgent2, `http://localhost:8001`, and to DemoAgent1, `http://localhost:8000`.",
    ]),
    check("Both answer. DemoAgent2 shows `prompt:no-scope-activity-logged`, because the policy isn't applied to its agent identity. DemoAgent1's header shows `Purview: off`: it never asks Purview."),
    callout("Pending is valid", "If the policy hasn't synced, record G3 as Pending with the policy creation time, as Activity 08 describes, and test again at the follow-up."),
    callout("Fail-open by design", "If Purview can't be reached, the agent answers and the meta line shows the error. That keeps the demo running, but a production agent should fail closed. With `PURVIEW_FAIL_CLOSED=true`, the reply becomes `Blocked: Purview policy check unavailable.`"),
    P("If DemoAgent3 doesn't behave as expected:", { keepNext: true }),
    ...table(
      ["Symptom", "Cause", "Fix"],
      [
        ["`purview: token-error: … AADSTS65001`", "The inherited Microsoft Graph scopes aren't consented.", "Run `Configure-Entra.ps1 -UseAzCli` again, then `Test-Readiness.ps1 -Tenant`."],
        ["`purview: prompt:error: … HTTP 403`", "The token lacks the scope, or Purview billing or DSPM for AI isn't set up.", "Check the Purview readiness steps in Requirements, then `Test-Readiness.ps1 -Tenant`."],
        ["Always `no-scope-activity-logged` on DemoAgent3", "No policy covers Alice at the location that the agent sends.", "Leave `PURVIEW_APP_LOCATION_ID` blank in `.env`, so each agent sends its own `AGENT365_AGENT_ID`. Then allow time for sync."],
        ["Always `offline-sent`, never blocked", "The policy was created in the portal, or hasn't synced.", "Create it with `New-PurviewDlpDemo.ps1` (Activity 08), then wait up to an hour."],
        ["The scopes are inline, but the Dallas weather query isn't blocked", "The sensitive information type hasn't replicated, or the rule lacks the block action.", "Wait, then check the rule with `Get-DlpComplianceRule` for `RestrictAccess` with `Block`."],
      ],
      [3000, 3400, 3238],
    ),
    P("Record the results:", { keepNext: true }),
    ...table(
      ["Check", "Met when", "Result and note"],
      [
        ["Policy scope", "`/api/purview/scopes` shows `evaluateInline` for `uploadText` on DemoAgent3.", ""],
        ["Allowed turn", "The San Francisco query shows `inline-allowed` for the prompt and the response.", ""],
        ["Blocked turn", "The Dallas weather query shows the policy message and `prompt:inline-blocked`, and its trace has one span.", ""],
        ["Contrast", "DemoAgent2 answers the Dallas weather query, with `no-scope-activity-logged`.", ""],
        ["Purview record (optional)", "Activity explorer shows the DLP match for DemoAgent3.", ""],
      ],
      RESULT_W,
    ),
    callout("Decision rule", "G3 is Met when DemoAgent3 blocks the Dallas weather query with `prompt:inline-blocked`, allows the San Francisco query with `inline-allowed`, and DemoAgent2 answers the Dallas weather query. It's Pending while the policy syncs. It's Not met when the scopes are inline and the Dallas weather query still gets an answer."),
    lead("Learning check", "DemoAgent3 answers the Dallas weather query, and the meta line shows `purview: prompt:error: … HTTP 403`. Is G3 Met? Expected answer: No. An error isn't a policy decision. The agent failed open; fix the cause and test again."),
    lead("Result boundary", "G3 shows that a Purview policy, targeted at one agent identity, decides what that agent may process. It doesn't show that every sensitive prompt is caught: the sensitive information type defines what matches."),
  ];
}

function closing() {
  const s = stepper();
  return [
    H2("Optional  |  Block DemoAgent2 in the admin center"),
    label("APPROVE / LIVE BUILD", "AI Administrator or Global Administrator, customer approver"),
    P("Show that an administrator can stop a registered agent from one place, without changing its code or its host. Run it last, because it interrupts DemoAgent2.", { keepNext: true }),
    callout("Expected, not observed", "This behavior is documented, but it wasn't recorded in the reference lab. The agent caches its tokens for up to about 50 minutes, so restart it and sign in again before you test the block."),
    ...s([
      "In the Microsoft 365 admin center, go to **Agents** > **All agents** > `DemoAgent2 Agent`. Select **Block**, then **Block agent**, and **Save**. Record the time in the Lab Record. Labels can change while Agent 365 is in preview.",
      "Restart DemoAgent2, sign in as Alice again and send the San Francisco query.",
    ]),
    check("The meta line shows `telemetry: token-error: …` and `purview: token-error: …`, and no new records for the turn reach Defender or Audit. The agent fails open, so it may still answer unless `PURVIEW_FAIL_CLOSED=true`. The `AgentsInfo` query in Checkpoint 2 may show a `LifecycleStatus` other than `Active`. DemoAgent3 has its own agent identity and registry record, so it should keep working."),
    ...s(["Unblock the agent: open `DemoAgent2 Agent` again, select **Unblock**, then **Unblock agent**, and **Save**. Restart DemoAgent2 and sign in again."]),
    check("The meta line shows `telemetry: token-ok` again."),
    lead("Teaching point", "Blocking an agent cuts off its tokens, so it can't export telemetry or ask Purview for a decision. An agent that fails open, like this one, keeps answering. A production agent should fail closed, so that a block stops it."),
    lead("Result", "Record Met if the token errors appear and `token-ok` returns after the unblock. Otherwise, record what you saw. This check isn't part of G1–G3."),
  ];
}

function ca() {
  const s = stepper();
  return [
    H2("Optional  |  Conditional Access result"),
    label("VERIFY", "Conditional Access administrator, customer approver"),
    P("If the customer built the policy from Activity 11, check that it treats Alice and Bob as designed. If they didn't build it, record this check as Not run.", { keepNext: true }),
    ...s([
      "In the Entra admin center, open **Conditional Access** > **Policies** and select **What If**. Evaluate Alice, then Bob, against `DemoAgent2-WebClient`, with the conditions each of them will sign in with, such as the IP address.",
      "Sign in to DemoAgent2, `http://localhost:8001`, as each user, from the device and network that user has. Then open each sign-in in **Monitoring & health** > **Sign-in logs**.",
    ]),
    check("In report-only mode, the **Report-only** tab shows `Report-only: Success` for Alice, or `Report-only: Not applied` when she's on the corporate network, and `Report-only: Failure` for Bob. Once the policy is on, the **Conditional Access** tab shows the result, and Bob is blocked at sign-in with AADSTS53000."),
    callout("Not validated", "The Conditional Access design hasn't been tested end to end in a lab tenant, and it isn't part of G1–G3. Record what you observe, and agree any follow-up with the customer."),
  ];
}

function scorecard() {
  return [
    H2("Scorecard"),
    P("Complete the scorecard with the customer approver at the end of Session 2, and again at the follow-up for each Pending item. Copy the results into the Lab Record.", { keepNext: true }),
    ...table(
      ["Gate", "Evidence to cite", "Result", "Owner and follow-up date"],
      [
        ["**G1** Registered", "The agent identities under `DemoAgent2 Blueprint`, and the registry records in the admin center or through Microsoft Graph (Checkpoint 1).", "", ""],
        ["**G2** Observed", "The Defender rows or the Purview Audit record for Alice's DemoAgent2 turn, with its time and the agent ID (Checkpoint 2).", "", ""],
        ["**G3** Protected", "DemoAgent3's `prompt:inline-blocked` for the Dallas weather query and `inline-allowed` for the San Francisco query, and DemoAgent2's answer (Checkpoint 3).", "", ""],
        ["Optional: admin center block", "The block time, the token errors and `token-ok` after the unblock.", "", ""],
        ["Optional: Conditional Access", "The report-only or enforced results for Alice and Bob.", "", ""],
      ],
      [1900, 3838, 1500, 2400],
    ),
    P("Sprint 4 is complete when G1–G3 are Met, or when each Pending item has an owner and a follow-up date."),
    P("Make only the claims that the results support:", { keepNext: true }),
    ...table(
      ["Outcome", "Permitted claim"],
      [
        ["G1–G3 Met", "A third-party agent has its own Entra agent identity and a registry record. Its activity reaches Defender and Purview, attributed to the user and the agent. A Purview DLP policy decides what it may process."],
        ["G1 and G2 Met, G3 Pending", "The agent is registered and observed. Enforcement is waiting for the policy to sync; confirm it at the follow-up."],
        ["G1 Met, G2 Pending", "The agent is registered. Don't claim observability until the telemetry arrives."],
        ["Any gate Not met", "Claim only the gates that are Met, and record the cause and the next step for the others."],
      ],
      [3000, 6638],
    ),
    lead("Portal-first fallback", "If time runs short, run the portal checks first, using turns from an earlier rehearsal in the same tenant when today's turns haven't arrived. The local checks support a result, but the portal records decide G1 and G2."),
    callout("Before you close", "Unblock DemoAgent2 if you blocked it, and agree with the customer what to keep. To remove the lab, follow Appendix B, including the Data Security AI Content Viewers role group membership from Activity 10."),
    lead("Transition", "The appendices hold the Lab Record, troubleshooting and safe stopping, the script reference and the technical basis for this manual."),
  ];
}

function validation() {
  return [...intro(), ...cp1(), ...cp2(), ...cp3(), ...closing(), ...ca(), ...scorecard()];
}

module.exports = { validation };
