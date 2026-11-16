"use strict";
// Cover, contents, executive summary and "How to use this manual".
const { Paragraph, BorderStyle, TableOfContents } = require("docx");
const { C, run, P, H1, H2, lead, callout, bullets, table } = require("./helpers");

const REPO = "https://github.com/LaszloSomi/Local-Agent-Playground";

function cover() {
  return [
    new Paragraph({
      children: [run("LIGHTHOUSE POV  |  SPRINT 4 (OPTIONAL)  |  CUSTOMER LEARNING LAB", { bold: true, color: C.teal, size: 20 })],
      spacing: { before: 1500, after: 240 },
    }),
    new Paragraph({ children: [run("Agent 365", { bold: true, size: 64 })], spacing: { after: 40 } }),
    new Paragraph({ children: [run("SDK and Agent Identity", { size: 44, color: C.teal })], spacing: { after: 320 } }),
    new Paragraph({
      children: [run("Register the agent you built. Observe what it does. Protect the data it touches.", { size: 26, color: C.grey })],
      spacing: { after: 320 },
    }),
    new Paragraph({
      children: [run("Register  >  Observe  >  Protect  >  Verify", { bold: true, color: C.teal, size: 24 })],
      border: { bottom: { style: BorderStyle.SINGLE, size: 12, space: 8, color: C.teal } },
      spacing: { after: 360 },
    }),
    P("One agent built outside Microsoft's stack. Three instances of the same code. A repeatable way to bring customer-built agents under Agent 365.",
      { spacing: { after: 160 } }),
    P("Identity and registry  |  Observability SDK  |  Purview SDK DLP", { bold: true, color: C.blue, spacing: { after: 320 } }),
    P(`**Reference agent:** [github.com/LaszloSomi/Local-Agent-Playground](${REPO}). A Python weather and geocoding agent, built with LangGraph and FastAPI, that runs on a Windows workstation or VM.`,
      { spacing: { after: 200 } }),
    callout("Primary evidence", "The live records in the customer's tenant: Microsoft Entra, the Microsoft 365 admin center, Microsoft Defender and Microsoft Purview. Local output, such as Jaeger traces and console logs, shows only what the agent emitted."),
    P("Version 0.1  |  October 29, 2026  |  Draft for review", { color: C.grey, spacing: { before: 280, after: 120 } }),
    P("**Readiness status:** In an isolated reference lab, CLI registration and telemetry export were exercised, and Purview Audit recorded the agent's turns. A live DLP block, Defender records, the skill-guided registration and this manual's three-agent layout aren't yet recorded there, and the Conditional Access design isn't validated. Appendix D lists what was observed. Complete the readiness checks, the approvals in Appendix A and a timed rehearsal before delivery. Preview capabilities and portal labels can change.",
      { size: 20, color: C.grey }),
  ];
}

function contents() {
  return [
    new Paragraph({ pageBreakBefore: true, children: [run("Contents", { bold: true, size: 36 })], spacing: { after: 220 } }),
    new TableOfContents("Contents", { hyperlink: true, headingStyleRange: "1-2" }),
  ];
}

function execSummary() {
  return [
    H1("Executive summary"),
    P("Earlier sprints in the Lighthouse PoV govern agents that Microsoft platforms already know about: Copilot Studio agents, agents on connected platforms such as Amazon Bedrock, Google Vertex AI and Salesforce Agentforce, and local agents that Microsoft Defender discovers on devices. Sprint 4 covers the agents customers write themselves. Those agents run on the customer's own framework, model and hosting, so Agent 365 sees them only when the code integrates with it."),
    P("This sprint takes one such agent through three integration layers and then verifies each one in the customer's tenant:", { keepNext: true }),
    ...bullets([
      "**Register.** Give the agent a Microsoft Entra agent identity and a record in the Agent 365 registry, using Microsoft's Agent 365 skills and CLI.",
      "**Observe.** Add the Agent 365 Observability SDK, so every conversation turn appears in Microsoft Defender and Microsoft Purview with the user and the agent that took part.",
      "**Protect.** Add the Microsoft Purview SDK, so a Purview DLP policy can block a prompt before the model sees it.",
      "**Verify.** Prove each layer with the tenant's own records, not with local logs.",
    ]),
    callout("Delivery rule", "The customer's tenant is the primary demo. Each lab registers its own agent identities, grants its own permissions, creates its own policy and generates its own evidence. The screenshots in this manual are placeholders to capture in that tenant, not results to show in place of it."),
    lead("Audience", "Agent owners and developers, identity administrators, security operations and compliance teams. The lab needs no coding: the integrations are already in the reference agent, and Microsoft's Agent 365 skills generate the registration. A customer administrator performs every privileged action; the facilitator explains the purpose, guides the sequence and records the evidence."),

    H2("The reference agent"),
    P("The reference agent answers weather and geocoding questions with three public tools. It runs as three instances of the same code, and each instance adds more Agent 365 integration:", { keepNext: true }),
    ...table(
      ["Agent", "What it adds", "Dallas weather query", "San Francisco query"],
      [
        ["**DemoAgent1**\n`:8000`", "No integration: the local-only baseline", "Answered*", "Answered*"],
        ["**DemoAgent2**\n`:8001`", "Entra agent identity, registry record, Agent 365 Observability SDK and Purview SDK", "Answered* (policy not applied to this agent)", "Answered*"],
        ["**DemoAgent3**\n`:8002`", "Everything in DemoAgent2, plus the DLP policy applied to its agent identity", "**Blocked before the model runs**", "Answered*"],
      ],
      [2000, 3638, 2200, 1800],
    ),
    P("*Expected with a healthy model and tools and no other blocking policy. Permissions enable the integration; policy targeting determines enforcement.",
      { size: 18, color: C.grey, spacing: { before: 0, after: 200 } }),

    H2("What the customer will learn"),
    ...bullets([
      "Register an agent built outside Microsoft's stack with a Microsoft Entra agent identity and an Agent 365 registry record, using Microsoft's Agent 365 skills.",
      "Follow one user's conversation turn from the agent's OpenTelemetry spans to Microsoft Defender advanced hunting and Microsoft Purview Audit, attributed to both the user and the agent identity.",
      "Show a Purview DLP policy blocking a prompt for one agent but not for another that runs the same code, and explain why targeting, not code, decides enforcement.",
      "Tell apart what each signal proves: a registry record, an exporter log line, a portal record and an enforcement decision.",
    ]),

    H2("Proof points and exit evidence"),
    ...table(
      ["Proof point", "Exit evidence in the customer's tenant", "Verified in"],
      [
        ["**1. Identity and registry**", "DemoAgent2 and DemoAgent3 each have an agent identity under one blueprint and a record in the Microsoft 365 admin center. Their IDs are in the Lab Record.", "Checkpoint 1"],
        ["**2. Observability SDK**", "Defender `CloudAppEvents` shows `InvokeAgent`, `InferenceCall` and `ExecuteToolBySDK` events for Alice and DemoAgent2, and Purview Audit has a matching record.", "Checkpoint 2"],
        ["**3. Purview SDK DLP**", "DemoAgent3 blocks the Dallas weather query with the Purview message and its trace has only the root span. DemoAgent2 answers the same query.", "Checkpoint 3"],
      ],
      [2400, 4838, 2400],
    ),

    H2("Evidence boundaries"),
    ...bullets([
      "A registry record proves that Agent 365 knows the agent. It doesn't prove that the agent's telemetry arrives.",
      "`Exporting N spans` or an HTTP 200 response proves that the agent sent telemetry, not that the service kept it. Without an assigned license, the service drops the data silently (`tenant_not_licensed`).",
      "`Purview: off` in the header, `no-scope-activity-logged` and a Purview error aren't allow decisions. Only `inline-allowed` shows that a policy evaluated the content and allowed it.",
      "DemoAgent2 answering the Dallas weather query is expected. The DLP policy is applied only to DemoAgent3.",
      "`Test-Readiness.ps1` is a read-only configuration check. A pass shows that the pieces are in place, not that telemetry was delivered or a policy enforced.",
      "The Conditional Access design in Activity 11 isn't validated. Treat it as a discussion until it's tested in the customer's tenant.",
    ]),

    H2("Where this sits in the PoV"),
    P("Sprint 4 is optional and runs as two 90-minute sessions. This manual supports the SDK-overview variant of Session 1 and all of Session 2. Identity governance in depth, such as access packages, lifecycle workflows and sponsor reviews, is out of scope. If Session 1 covers identity governance instead, run Activities 01–03 at the start of Session 2 or before it."),
    callout("Customer value", "The customer leaves with a repeatable path to register, observe and protect the agents they build, and with evidence of each step in their own tenant. This lab is not a production deployment, a security certification or proof that every threat is prevented."),
  ];
}

function howToUse() {
  return [
    H1("How to use this manual"),
    P("Read the Requirements and complete the readiness checks before the first session. During delivery, run the activities in order; later activities depend on earlier ones. The short numbered lists inside an activity are its steps, not a second demo."),
    ...table(
      ["Activity label", "What the facilitator and customer do"],
      [
        ["**LIVE BUILD**", "Perform an approved setup task in the customer's tenant or on the lab workstation, explain its purpose and record the result."],
        ["**INSPECT EVIDENCE**", "Open the native portal record, match the identity, time and agent ID, and record what it proves and what it doesn't."],
        ["**DISCUSS**", "Connect the step to the customer's own agents, owners and data. No tenant change."],
        ["**APPROVE**", "A named customer approver reviews the exact change, using the `-WhatIf` output or the dry-run plan, before anyone runs it."],
        ["**VERIFY**", "Test the outcome against its pass criterion and record Met, Partially met, Not met or Pending."],
      ],
      [2400, 7238],
    ),
    callout("Facilitation pattern", "Show, do, prove. Explain why the step matters, let the customer run it, then open the evidence. Stop at the first red output and fix it before you continue."),
    lead("Conventions", "", { keepNext: true }),
    ...bullets([
      "Run commands in PowerShell 7 from the repository root unless a step says otherwise.",
      "Replace values in angle brackets, such as `<TENANT_ID>`, with this lab's values. Never run a command that still contains a placeholder.",
      "Preview every tenant change with `-WhatIf` or the dry run, and review it with the approver before the real run.",
      "Capture screenshots in your own tenant, mask identifiers and store them with the customer's evidence, not in the public repository.",
      "Use only the synthetic prompts in this manual. Don't type real customer data into the agent.",
    ]),
    lead("Reading the visual checkpoints", "Each placeholder names the screen to capture, a suggested file name and what to read on it. Replace it with the screenshot from your own tenant. Don't reuse another lab's screenshot as evidence."),

    H2("Session 1 agenda (90 minutes)"),
    ...table(
      ["Minutes", "Segment", "What happens", "Label"],
      [
        ["10", "Goals and architecture", "Agree the learning goals, walk the solution architecture and confirm the tenant, roles and approver.", "DISCUSS"],
        ["30", "Reference demo", "Run the three agents side by side with the presenter script (`docs/presenter-script.md`): same code, three outcomes for the Dallas weather query.", "INSPECT EVIDENCE"],
        ["15", "Readiness check", "Review licensing, roles and approvals, and assign the between-session tasks.", "DISCUSS"],
        ["30", "Activities 01–03", "Prepare the workstation, run DemoAgent1 and sign in to the tenant.", "LIVE BUILD"],
        ["5", "Assignments", "Confirm an owner and a date for each between-session task.", "APPROVE"],
      ],
      [1100, 2400, 4638, 1500],
    ),

    H2("Between sessions"),
    ...table(
      ["Task", "Owner", "Why before Session 2"],
      [
        ["Assign an E7 or Agent 365 license to Alice", "License administrator", "The observability service drops telemetry for a tenant with no assigned license."],
        ["Plan PIM activation for the session window", "Each administrator", "Global Administrator for consent, Compliance Administrator for the DLP policy."],
        ["Approve the consent and the DLP scope", "Customer approver", "Activities 05 and 08 change the tenant."],
        ["Create the sensitive information type (Activity 07)", "Compliance administrator", "A new type takes about 15 minutes to become available to policies."],
        ["Grant the content viewer role (Activity 10)", "Global Administrator", "Takes 15–30 minutes, plus a sign-out and sign-in."],
        ["Turn on Purview pay-as-you-go billing, DSPM for AI and auditing", "Global Administrator (billing), compliance administrator", "Pay-as-you-go needs an Azure subscription and resource group in the tenant, and takes a few hours to complete."],
      ],
      [3600, 2400, 3638],
    ),

    H2("Session 2 agenda (90 minutes)"),
    ...table(
      ["Minutes", "Segment", "What happens", "Label"],
      [
        ["5", "Recap and gate G0", "Confirm that the between-session tasks are done.", "VERIFY"],
        ["20", "Activity 04", "Register DemoAgent2 with the Agent 365 skills.", "LIVE BUILD"],
        ["15", "Activity 05", "Review and grant the permissions.", "APPROVE"],
        ["15", "Activities 06 and 08", "Create DemoAgent3 and apply the DLP policy to it.", "LIVE BUILD"],
        ["20", "Activity 09", "Run both agents as Alice and compare the Dallas weather query.", "LIVE BUILD"],
        ["15", "Validation and scorecard", "Run Checkpoints 1–3 and record the results.", "VERIFY"],
      ],
      [1100, 2400, 4638, 1500],
    ),
    callout("Timebox is not a processing SLA", "The agendas fit the live steps, not the service latency. Defender can take 5–30 minutes to show a turn, Purview Audit about an hour and a new DLP policy up to an hour to enforce. Pre-stage a few prompts at least an hour before the Session 2 validation, and agree a short follow-up for evidence that hasn't arrived. Don't call a pending check passed to fit the agenda."),

    H2("Entry and exit gates"),
    ...table(
      ["Gate", "Decision rule", "Evidence"],
      [
        ["**G0** Ready to build", "Licensing, roles, approver, workstation and between-session tasks are confirmed.", "Readiness fields in the Lab Record"],
        ["**G1** Registered", "DemoAgent2 and DemoAgent3 have agent identities and registry records.", "Checkpoint 1"],
        ["**G2** Observed", "Defender or Purview Audit shows Alice's turn with DemoAgent2's agent ID. Jaeger alone doesn't count.", "Checkpoint 2"],
        ["**G3** Protected", "DemoAgent3 blocks the Dallas weather query, and DemoAgent2 answers it.", "Checkpoint 3, or Pending with the policy creation time"],
        ["**Complete**", "G1–G3 are Met, or each Pending item has an owner and a follow-up date.", "Scorecard and Lab Record"],
      ],
      [2000, 4400, 3238],
    ),
  ];
}

module.exports = { cover, contents, execSummary, howToUse };
