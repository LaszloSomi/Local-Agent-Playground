"use strict";
// Set up the test agents: Activities 01-11 (second portrait section, after Requirements).
const {
  C, state, H1, H2, P, lead, callout, label, code, bullets, stepper, table, figure, visual, twoCol, spacer,
} = require("./helpers");

// "Expected check:" sits under the numbered step it belongs to.
const check = (t) => lead("Expected check", t, { indent: { left: 350 }, keepNext: /:\s*$/.test(t) || undefined });

function intro() {
  const fig = figure("d4.png", 642, 560, "Setup and registration steps");
  const n = state.figures;
  return [
    H1("Set up the test agents"),
    P("Run the activities in numeric order, with two exceptions: run Activities 07 and 10 between the sessions, because Purview needs time before their changes take effect. Activity 11 is an optional design discussion."),
    P("Activities 04–08 and 10 change the customer's tenant. Before each one, confirm gate G0 and have the customer approver review the exact change: the `-WhatIf` output, the dry-run plan or, for a portal step, the settings in this manual."),
    ...fig,
    P(`Figure ${n} labels its checks A–E, as \`docs/02-register.md\` does. In this manual, A and B are part of Checkpoint 1, C closes Activity 05, D is part of Checkpoint 2, and E is Activity 09 and Checkpoint 3. The figure shows \`Register-Agent.ps1\` running \`Configure-Entra.ps1\`. Here, Activity 04 stops before it with \`-SkipConfigure\`, so the approver can review the permissions in Activity 05 first.`,
      { size: 18, color: C.grey, spacing: { before: 0, after: 200 } }),
    P("The activities at a glance:", { keepNext: true }),
    ...table(
      ["#", "Activity", "Who", "When"],
      [
        ["01", "Prepare the workstation", "Lab administrator", "Session 1"],
        ["02", "Run DemoAgent1, the local-only baseline", "Lab administrator", "Session 1"],
        ["03", "Sign in to the tenant and take a baseline", "Lab administrator", "Session 1"],
        ["04", "Register DemoAgent2 with the Agent 365 skills", "Lab administrator, approver", "Session 2"],
        ["05", "Grant permissions and turn on the SDKs", "Global Administrator, approver", "Session 2"],
        ["06", "Add DemoAgent3 to the blueprint", "Lab administrator", "Session 2"],
        ["07", "Create the sensitive information type", "Compliance administrator", "Between sessions"],
        ["08", "Apply the DLP policy to DemoAgent3", "Compliance administrator, approver", "Session 2"],
        ["09", "Compare the agents as Alice", "Alice, facilitator", "Session 2"],
        ["10", "Grant the content viewer role", "Global Administrator", "Between sessions"],
        ["11", "Design Conditional Access (optional)", "Conditional Access administrator, approver", "Discussion"],
      ],
      [900, 4338, 2400, 2000],
    ),
  ];
}

function a01() {
  const s = stepper();
  return [
    H2("Activity 01  |  Prepare the workstation"),
    label("LIVE BUILD", "Lab administrator"),
    P("Install the agent, its local model and the trace viewer on the lab workstation. Nothing in this activity touches the tenant.", { keepNext: true }),
    ...s(["Open PowerShell 7 and clone the repository to a short local path:"]),
    code([
      "git clone https://github.com/LaszloSomi/Local-Agent-Playground.git",
      "cd Local-Agent-Playground",
    ]),
    ...s(["Run the setup script. It takes 10–20 minutes, mostly to download the model:"]),
    code(".\\scripts\\setup.ps1"),
    ...s(["Read the output as it runs:"]),
    ...table(
      ["Output", "What it means"],
      [
        ["`==> Python 3.12`", "Installs Python 3.12 with winget if it's missing."],
        ["`==> Virtual environment + packages`", "Creates `.venv` with LangGraph, FastAPI, MSAL and the Microsoft OpenTelemetry distro, which includes Agent 365 observability."],
        ["`==> Ollama + qwen2.5:7b`", "Installs Ollama and downloads the local model, about 5 GB. `-SkipOllama` skips this part."],
        ["`==> Jaeger <version> (local trace viewer)`", "Downloads Jaeger to `tools\\jaeger`."],
        ["`Created .env (registration fills …)`", "The shared settings for all three agents. Activity 05 fills in the IDs and secrets, including DemoAgent2's identity."],
        ["`Created .env.agent1 (DemoAgent1, …)`", "DemoAgent1's overlay: port 8000, with sign-in, export and Purview off."],
        ["`Created .env.agent2 (DemoAgent2 on :8001; …)`", "DemoAgent2's overlay: port 8001 and its sign-in address. Its identity comes from `.env`."],
        ["`==> Microsoft Agent 365 skills …`", "Installs Microsoft's Agent 365 skills, including `a365-setup` and `make-a365-agent`, with `gh skill install`."],
        ["A warning that starts with `Agent 365 skills not installed`", "Usually GitHub CLI isn't signed in. The local agent still works. Before Activity 04, run `gh auth login`, then `.\\scripts\\Install-Agent365Skills.ps1`."],
      ],
      [3400, 6238],
    ),
    ...s(["Confirm that the script ends with `Setup complete.` and that `ollama list` shows `qwen2.5:7b`."]),
    lead("No local model", "Use GitHub Models instead. Run `.\\scripts\\setup.ps1 -SkipOllama`, then set these values in both `.env` and `.env.agent1`:", { keepNext: true }),
    code([
      "LLM_PROVIDER=github",
      "GITHUB_TOKEN=<fine-grained personal access token with Models: read>",
      "GITHUB_MODELS_MODEL=openai/gpt-4.1-mini",
    ]),
    ...visual({
      title: "Setup complete",
      capture: "The end of the `setup.ps1` output in PowerShell, from `==> Jaeger` to `Setup complete.`",
      file: "sprint4-01-setup-complete.png",
      read: "Every `==>` part finished without red text. The yellow `Created` lines appear only on the first run.",
      verify: "`ollama list` shows `qwen2.5:7b`, or `.env` and `.env.agent1` both set `LLM_PROVIDER=github`.",
      limit: "A clean setup shows that the workstation is ready. It doesn't show anything about the tenant.",
    }),
    lead("Facilitator explanation", "So far, nothing involves Microsoft 365. The agent is an ordinary Python web app: LangGraph calls a local model, and two tools call public weather and geocoding services. Most third-party agents start here."),
    lead("Outcome", "The workstation can run the agent locally."),
  ];
}

function a02() {
  const s = stepper();
  return [
    H2("Activity 02  |  Run DemoAgent1, the local-only baseline"),
    label("LIVE BUILD / INSPECT EVIDENCE", "Lab administrator"),
    P("Run the agent with no Microsoft integration, so the customer can see later what each integration adds.", { keepNext: true }),
    ...s(["Start DemoAgent1. The script runs in the foreground, so keep this window open:"]),
    code(".\\scripts\\run.ps1 -EnvFile .env.agent1"),
    check("The script prints `Instance overlay:` with the path to `.env.agent1`, starts Jaeger if it isn't running, and prints the agent's address, `http://localhost:8000`. The app's log includes `Agent 365 exporter enabled: False`."),
    ...s(["Open `http://localhost:8000` in a browser."]),
    check("The header shows **DemoAgent1**, `Local User (auth disabled)` and `Agent 365 export: off · Purview: off`. There's no sign-in button."),
    ...s(["Select the suggestion **What's the weather in San Francisco?**"]),
    check("The agent answers with the current weather. The line under the answer reads `tools: get_weather(…) · telemetry: disabled`."),
    ...s(["Select **What's the weather in Dallas, TX?**"]),
    check("The agent answers this one too. DemoAgent1 has no identity and no policy to apply."),
    ...s(["Open Jaeger at `http://localhost:16686`, select the service **DemoAgent1**, then **Find Traces**, and open the newest trace."]),
    check("The tree shows `invoke_agent DemoAgent1` with `Chat qwen2.5:7b`, `execute_tool get_weather` and a second `Chat qwen2.5:7b` under it. With GitHub Models, the chat spans name that model. In the span tags, `gen_ai.agent.id` is `local-dev-agent` and `user.email` is `local.user@localhost`: placeholders, because the agent has no identity yet."),
    ...s(["Optional: in a second window, run the local span check. It needs Ollama:"]),
    code(".\\.venv\\Scripts\\python -m agent.verify_spans"),
    check("It ends with `PASS: local span validation only; no cloud delivery was tested.`"),
    lead("Port already in use", "If `run.ps1` stops with `Port 8000 is already in use by <name> (PID <pid>)`, another copy is running. Close its window, or run `Stop-Process -Id <pid>` with the PID it printed, then start again."),
    ...visual({
      title: "DemoAgent1 answers both queries",
      route: "`http://localhost:8000`, then Jaeger at `http://localhost:16686`",
      capture: "The DemoAgent1 chat with both answers and their meta lines, beside the Jaeger trace for the Dallas weather query with the span tags open.",
      file: "sprint4-02-demoagent1.png",
      read: "The header shows `Agent 365 export: off · Purview: off`, both answers show `telemetry: disabled`, and the trace has four spans.",
      verify: "`gen_ai.agent.id` is `local-dev-agent`.",
      limit: "Jaeger shows what the agent emitted on this workstation. It doesn't show that anything reached Microsoft 365.",
    }),
    lead("Facilitator explanation", "This is the agent before Agent 365. It works and emits OpenTelemetry, but nobody in the organization can see it, govern it or protect its data. The next activities add each of those."),
    lead("Learning check", "Does a trace in Jaeger meet gate G2? Expected answer: No. Jaeger runs on this workstation. G2 needs Defender or Purview Audit to show Alice's turn with DemoAgent2's agent ID."),
    lead("Outcome", "DemoAgent1 answers both queries locally, with placeholder IDs and no Microsoft 365 integration. Stop it with Ctrl+C, or leave it running; Validation uses it again."),
  ];
}

function a03() {
  const s = stepper();
  return [
    H2("Activity 03  |  Sign in to the tenant and take a baseline"),
    label("LIVE BUILD", "Lab administrator"),
    P("Sign in to the customer's test tenant and check the registration tools before anything changes.", { keepNext: true }),
    ...s(["Sign in with the Azure CLI as the lab administrator, and show the account:"]),
    code([
      "az login --tenant <TENANT_ID> --allow-no-subscriptions",
      "az account show --query \"{tenant:tenantId, user:user.name}\" -o table",
    ]),
    check("The table shows the test tenant's ID and the lab administrator. Record both in the Lab Record."),
    lead("No subscriptions found", "That message is normal. Registering the agent doesn't need an Azure subscription, and `--allow-no-subscriptions` signs in at tenant level. If the skill later reports failed Azure checks, ignore them: they're for Azure hosting, which this lab doesn't use."),
    ...s(["Check the registration tools:"]),
    code(["gh auth status", "gh skill list", "copilot --version", "a365 --version"]),
    check("`gh auth status` shows a signed-in account, `gh skill list` includes `agent365/a365-setup` and `agent365/make-a365-agent`, and both version commands answer. If the skills are missing, run `.\\scripts\\Install-Agent365Skills.ps1` and restart Copilot CLI. If `a365` is missing, install it now (see Requirements); the skill can also install it in Activity 04."),
    ...s(["Take the readiness baseline:"]),
    code(".\\scripts\\Test-Readiness.ps1"),
    check("The export checks show `[FAIL]`, and the verdict is `VERDICT: local configuration prerequisites are incomplete.` That's the expected baseline, because nothing is registered yet. Record the date and the verdict in the Lab Record."),
    lead("Facilitator explanation", "Microsoft's Agent 365 skills drive the Agent 365 CLI, and the CLI uses this Azure CLI sign-in. Nothing is deployed to Azure: the agent stays on this workstation, and only Microsoft Entra objects are created."),
    lead("Transition", "Before Session 2, complete the between-session tasks, including Activities 07 and 10. Session 2 opens with gate G0, then Activity 04."),
  ];
}

function a04() {
  const s = stepper();
  return [
    H2("Activity 04  |  Register DemoAgent2 with the Agent 365 skills"),
    label("LIVE BUILD / APPROVE", "Lab administrator, customer approver"),
    P("Use Microsoft's Agent 365 skills to create the agent blueprint, DemoAgent2's agent identity and its registry record."),
    P("`Register-Agent.ps1` opens GitHub Copilot CLI with Microsoft's skills. The `a365-setup` skill checks the tools, the sign-in and the agent's code, then hands over to `make-a365-agent`, which shows an `a365 setup all` dry run and runs it after you confirm. The CLI names the objects after the agent: `DemoAgent2 Blueprint`, `DemoAgent2 Identity` and the registry record `DemoAgent2 Agent`.", { keepNext: true }),
    ...s(["Confirm gate G0. Then rehearse: `-PrintOnly` prints the answer sheet and changes nothing:"]),
    code(".\\scripts\\Register-Agent.ps1 -AgentName DemoAgent2 -PrintOnly"),
    ...s(["Start the skill. `-SkipConfigure` stops before the permissions, which the approver reviews in Activity 05:"]),
    code(".\\scripts\\Register-Agent.ps1 -AgentName DemoAgent2 -SkipConfigure"),
    check("The script prints `==> Starting GitHub Copilot CLI: set up this project for Agent 365. Use the agent name DemoAgent2.` and Copilot CLI opens."),
    ...s(["Answer the skill's questions:"]),
    ...table(
      ["The skill asks", "Answer"],
      [
        ["Here's what we detected about your agent (Python, LangChain, Agent (Non AI Teammate), observability already wired)", "**yes**"],
        ["I found an existing Agent 365 config (only when one exists)", "**2 Create fresh** creates a new agent. **1 Reuse** keeps the existing one and skips `a365 setup all`."],
        ["Capabilities", "**1 Register**. The code already exports telemetry and calls the Purview SDK."],
        ["How will your agent authenticate when calling downstream APIs?", "**1 On-behalf-of (OBO)**, so telemetry, Purview checks and Conditional Access apply per user."],
        ["Install missing prerequisites?", "**yes**"],
        ["Azure sign-in", "Keep the Activity 03 account."],
        ["Agent Name, Project directory", "`DemoAgent2`, **current**"],
        ["Where will your agent run?", "**3 Skip**. The agent has its own web UI and no `/api/messages` endpoint."],
        ["Here's what a365 setup all will create. Does this look correct?", "**yes**, after the approver reviews the plan (next steps)."],
        ["Would you like to add observability now?", "**skip** (see Why skip the observability add-on, below)."],
        ["Would you like to add WorkIQ tools?", "**skip**"],
      ],
      [3800, 5838],
    ),
    ...s([
      "When Copilot CLI asks to run a command, approve only `az`, `a365`, `dotnet` and `winget` commands. You can allow them for the session. Decline anything else and ask the facilitator.",
      "When the dry run appears, read the plan aloud with the approver. With Agent 365 CLI 1.1.x and no Azure subscription, it looks like this:",
    ]),
    code([
      "1. Prerequisites            validate (Azure CLI, PowerShell modules)",
      "2. Blueprint                create (multi-tenant): DemoAgent2 Blueprint",
      "                              create service principal",
      "                              create client secret",
      "                              create federated identity credential (FIC)",
      "                              create managed identity",
      "3. Inheritable Permissions  skipped (permissions set directly on agent identity)",
      "4. Agent identity           create: DemoAgent2 Identity",
      "5. Permission Grants        delegated grants - attempted programmatically for the signed-in principal",
      "6. Agent Registration       register: DemoAgent2 Agent",
      "7. Messaging endpoint       skipped (non-M365 agent)",
      "8. Project settings         write to appsettings.json",
    ], { size: 16 }),
    ...table(
      ["Plan line", "What it means in this lab"],
      [
        ["2: FIC and managed identity", "Used only when the agent is hosted in Azure. The CLI logs that it skips the federated identity credential, which is expected."],
        ["2: client secret", "The blueprint's secret. The CLI stores it in `a365.generated.config.json`, protected for the current Windows user. Activity 05 reuses it."],
        ["3: inheritable permissions skipped", "With OBO, the CLI puts permissions directly on the agent identity. Activity 05 sets up inheritance, so DemoAgent3 gets the same permissions."],
        ["5: grants for the signed-in principal", "These cover only the lab administrator. Activity 05 adds tenant-wide consent so Alice can use the agent."],
        ["7: messaging endpoint skipped", "Correct for a local web agent: you answered **3 Skip**."],
        ["8: appsettings.json", "For .NET projects; this Python agent ignores it. The CLI may also add `CONNECTIONS__*` and `AGENT365OBSERVABILITY__*` lines to `.env`. Leave them."],
      ],
      [3000, 6638],
    ),
    callout("Guardrail", "If the plan includes an Azure App Service, answer **no**. This lab runs on localhost. Start again and answer **3 Skip** for where the agent runs, or run `a365 setup blueprint -n DemoAgent2 --no-endpoint`, then `a365 setup all -n DemoAgent2 --authmode obo --agent-registration-only`."),
    ...s([
      "If the approver agrees, answer **yes**. `a365 setup all` takes 2–3 minutes and may print nothing until it finishes. If a Windows sign-in dialog appears, sign in as the lab administrator.",
      "Answer **skip** to the observability and WorkIQ add-ons. After the summary `Agent provisioned with Agent 365`, type `/exit`.",
      "Read the check block that the script prints after Copilot CLI closes:",
    ]),
    code([
      "==> Checking what the skill created",
      "    Blueprint:       <blueprint-app-id>",
      "    Agent identity:  <agent-identity-app-id>",
      "    Registry record: <registry-id>",
      "    Next: .\\scripts\\Configure-Entra.ps1 -UseAzCli",
    ], { size: 17 }),
    check("All three IDs are present. Record them in the Lab Record as the blueprint ID and DemoAgent2's agent identity ID and registry ID. If the agent identity shows `(not recorded …)`, Activity 05 looks it up; record it then from `AGENT365_AGENT_ID` in `.env`."),
    lead("No registry record", "The script prints `No registry record recorded`. Run `a365 setup all --agent-name DemoAgent2 --agent-registration-only`, then check again with `.\\scripts\\Register-Agent.ps1 -AgentName DemoAgent2 -SkipLaunch -SkipConfigure`."),
    lead("Setup didn't finish", "The script stops with `No agentBlueprintId in a365.generated.config.json`. Run it again and answer **yes** after the dry run."),
    lead("The skill skips a step", "The skills skip work that's already done, based on `a365.generated.config.json`. To create a new agent, answer **2 Create fresh**."),
    callout("Why skip the observability add-on", "The agent already contains the Agent 365 Observability SDK and exports telemetry on behalf of the signed-in user. Microsoft's `instrument-observability` skill would switch it to an app-only token. Per-user export needs `Agent365.Observability.OtelWrite` on the agent identity, which newer `a365 setup all` versions don't grant, so Activity 05 grants it."),
    lead("VS Code or Claude Code instead", "Print the answer sheet with `-PrintOnly`, and ask “set up this project for Agent 365” in VS Code agent mode or Claude Code. Then check the result with `.\\scripts\\Register-Agent.ps1 -AgentName DemoAgent2 -SkipLaunch -SkipConfigure`. For Claude Code, install the skills with `.\\scripts\\Install-Agent365Skills.ps1 -Agent claude-code`."),
    lead("No coding assistant allowed", "Run the same CLI by hand. `a365 config init` writes `a365.config.json`, and `a365 setup requirements` checks roles and tenant readiness. The dry run and the result match the skill's:", { keepNext: true }),
    code([
      "a365 config init",
      "a365 setup requirements",
      "a365 setup all --agent-name DemoAgent2 --authmode obo --dry-run",
      "a365 setup all --agent-name DemoAgent2 --authmode obo",
    ]),
    ...visual({
      title: "The skill provisioned DemoAgent2",
      capture: "Copilot CLI showing the `a365 setup all` summary that ends with `Agent provisioned with Agent 365`, then the script's check block with the three IDs.",
      file: "sprint4-04-skill-provisioned.png",
      read: "The run created a blueprint, an agent identity and a registry record, and skipped the messaging endpoint.",
      verify: "The IDs match `a365.generated.config.json`. Checkpoint 1 finds the same objects in the portals.",
      limit: "The CLI summary shows what the CLI did. The portal records in Checkpoint 1 are the evidence.",
    }),
    lead("Customer checkpoint", "The approver confirms that the result matches the plan: one blueprint, one agent identity, one registry record and no Azure resources."),
    lead("Outcome", "DemoAgent2 has a Microsoft Entra agent identity and an Agent 365 registry record. It can't sign users in or export telemetry yet."),
  ];
}

function a05() {
  const s = stepper();
  return [
    H2("Activity 05  |  Grant permissions and turn on the SDKs"),
    label("APPROVE / LIVE BUILD", "Global Administrator, customer approver"),
    P("Review and grant the sign-in, observability and Purview permissions, then start DemoAgent2 with its SDKs turned on.", { keepNext: true }),
    ...s(["Preview the changes with the approver:"]),
    code(".\\scripts\\Configure-Entra.ps1 -UseAzCli -WhatIf"),
    ...table(
      ["Change", "What the approver agrees to"],
      [
        ["Expose an API", "Reuses the `access_agent_as_user` scope on `api://<blueprint-app-id>`, so users can sign in to the agent."],
        ["Blueprint secret", "Reuses the secret the CLI created. Adds a 30-day `local-demo` secret only if it can't read that one."],
        ["Web client", "App registration `DemoAgent2-WebClient`, with the redirect URI `http://localhost:8001/auth/callback` and a secret."],
        ["Tenant-wide consent", "The web client may call the blueprint's scope and sign users in (`openid profile offline_access User.Read`). The agent identity may write telemetry for all users (`Agent365.Observability.OtelWrite`)."],
        ["Inheritable permissions", "Adds the Purview SDK scopes (`Content.Process.User`, `ContentActivity.Write`, `ProtectionScopes.Compute.User`), `Agent365.Observability.OtelWrite` and Power Platform `Connectivity.Connections.Read` to the blueprint, admin-consented and inheritable, with `a365 setup permissions custom`."],
        ["Mirror grants", "Copies the blueprint's tenant-wide grants onto each agent identity, so the Entra admin center lists them."],
        ["`.env`", "Fills in the IDs and secrets, and turns on sign-in, the exporter and the Purview SDK (`AUTH_ENABLED`, `ENABLE_A365_OBSERVABILITY_EXPORTER`, `PURVIEW_ENABLED`)."],
      ],
      [2800, 6838],
    ),
    ...s(["If you activated the Global Administrator role with PIM after Activity 03, run `az login --tenant <TENANT_ID> --allow-no-subscriptions` again so the token carries the role. Then apply the changes:"]),
    code(".\\scripts\\Configure-Entra.ps1 -UseAzCli"),
    ...s(["Check the consent lines:"]),
    code([
      "==> Granting admin consent",
      "    <blueprint-app-id> : access_agent_as_user",
      "    00000003-0000-0000-c000-000000000000 : offline_access openid profile User.Read",
      "    Agent identity -> Agent 365 Observability : Agent365.Observability.OtelWrite (all users)",
    ], { size: 17 }),
    check("Under `==> Blueprint inheritable permissions`, three lines end with `(inheritable, admin consented)`: Microsoft Graph (`00000003-…`) with the three Purview SDK scopes, the Agent 365 Observability API (`9b975845-…`) with `Agent365.Observability.OtelWrite`, and Power Platform API (`8578e004-…`) with `Connectivity.Connections.Read`. The script then mirrors the grants onto the agent identity."),
    callout("Stop on a red box", "If the script prints a red box that starts with `FAILED to grant Agent365.Observability.OtelWrite`, don't continue. Without that grant the exporter gets HTTP 403, and nothing appears in Defender or Purview. Grant it as the box says: Entra admin center > Enterprise applications > the agent identity's app ID > Permissions > **Grant admin consent**. Remove the Application type filter to find the agent identity in the list."),
    ...s([
      "Record the web client's app ID in the Lab Record. It's on App registrations > `DemoAgent2-WebClient`, and in `.env` as `WEB_CLIENT_ID`.",
      "Start DemoAgent2 in a new PowerShell window. It runs from the `.env.agent2` overlay on port 8001, with its identity from `.env`, next to DemoAgent1 on port 8000:",
    ]),
    code(".\\scripts\\run.ps1 -EnvFile .env.agent2"),
    check("The log shows `Agent 365 exporter enabled: True`."),
    ...s(["In another window, check the configuration and the tenant:"]),
    code([".\\scripts\\Test-Readiness.ps1", ".\\scripts\\Test-Readiness.ps1 -Tenant"]),
    check("Every line shows `[ OK ]`, and the verdict is `VERDICT: local configuration prerequisites are present; delivery is NOT verified.` The `-Tenant` run adds the five inheritable scopes and the agent identity's `OtelWrite` grant. Record the result in the Lab Record."),
    ...s(["Check C in the Entra admin center: on App registrations, `DemoAgent2-WebClient` > **API permissions** shows **Granted for <tenant>** for every permission, and the blueprint's **Expose an API** page lists `access_agent_as_user`."]),
    ...visual({
      title: "DemoAgent2's permissions",
      route: "Entra admin center > Agent ID > All agent identities > `DemoAgent2 Identity`, then its permissions",
      capture: "The agent identity's permissions, showing the Microsoft Graph Purview scopes, `Agent365.Observability.OtelWrite` and `Connectivity.Connections.Read`.",
      file: "sprint4-05-agent-permissions.png",
      read: "The scopes come from the blueprint: inherited scopes are marked as inherited from the parent, and the mirrored grants show admin consent for all users. Labels can change while Agent ID is in preview.",
      verify: "The scopes match the `-Tenant` lines of `Test-Readiness.ps1`.",
      limit: "Granted permissions let the agent get tokens. They don't show that telemetry arrived or that a policy applies.",
    }),
    lead("Facilitator explanation", "Permissions are set once, on the blueprint, and marked inheritable. Every agent identity created from the blueprint gets them at token time, with no new consent. That's what makes Activity 06 quick."),
    lead("Customer checkpoint", "The approver confirms that the consent lines match the preview."),
    lead("Learning check", "Alice signs in, and the agent shows `purview: token-error: … AADSTS65001`. What's missing? Expected answer: Consent for the inherited Microsoft Graph scopes. Run `Configure-Entra.ps1 -UseAzCli` again, then `Test-Readiness.ps1 -Tenant`."),
    lead("Outcome", "DemoAgent2 can sign users in, get tokens on their behalf, export telemetry and call the Purview SDK. Activity 09 shows it working."),
  ];
}

function a06() {
  const s = stepper();
  return [
    H2("Activity 06  |  Add DemoAgent3 to the blueprint"),
    label("LIVE BUILD", "Lab administrator"),
    P("Create a second agent identity from the same blueprint, so that a policy can target one agent and not the other."),
    P("Microsoft's skills and the Agent 365 CLI create one agent identity per blueprint, and `New-AgentInstance.ps1` adds more. Each identity has its own app ID, registry record, telemetry ID and Purview location. It shares the blueprint's inherited permissions, so it needs no new consent. The web client is shared too: the script adds DemoAgent3's redirect URI to it.", { keepNext: true }),
    ...s([
      "If the Azure CLI sign-in has expired, run `az login --tenant <TENANT_ID> --allow-no-subscriptions` again.",
      "Preview the changes:",
    ]),
    code(".\\scripts\\New-AgentInstance.ps1 -Name \"DemoAgent3 Agent\" -Port 8002 -WhatIf"),
    ...s(["Create DemoAgent3:"]),
    code(".\\scripts\\New-AgentInstance.ps1 -Name \"DemoAgent3 Agent\" -Port 8002"),
    ...table(
      ["Output", "What it means"],
      [
        ["`==> Agent identity 'DemoAgent3 Agent'`", "`created: <app-id>`, or `exists: <app-id>` on a re-run. The blueprint's own credentials create it, with you as sponsor and owner."],
        ["`==> Web client redirect URI for :8002`", "Adds `http://localhost:8002/auth/callback` to `DemoAgent2-WebClient`."],
        ["`==> Permissions inherited from the blueprint`", "Lists the three resources from Activity 05. A yellow `none - run Configure-Entra.ps1 …` means Activity 05 didn't finish, and sign-in would fail with AADSTS65001."],
        ["`==> Mirroring blueprint grants …`", "Copies the grants so that the Entra admin center lists them."],
        ["`==> Agent 365 registry record …`", "A browser or Windows sign-in opens: sign in as the lab administrator. The record ID equals the agent identity ID."],
        ["`==> Writing .env.agent3`", "DemoAgent3's overlay: port 8002 and its agent ID, name, description and registry ID. Everything else comes from `.env`."],
      ],
      [3400, 6238],
    ),
    check("The script ends with `Done. Start it:` and the `run.ps1` command for port 8002."),
    lead("Registry failed", "If `registry failed` appears in yellow, run the script again with `-RegistryAuth device` or `-RegistryAuth browser`, or with `-ClientAppId <app-id>` for an app that has the delegated `AgentRegistration.ReadWrite.All` permission. `-SkipRegistry` skips the record, and Checkpoint 1 then shows it as Not met."),
    ...s([
      "Record DemoAgent3's agent identity ID and registry ID in the Lab Record. The values match, but they're different objects.",
      "Start DemoAgent3 in a new PowerShell window. DemoAgent2 keeps running on port 8001:",
    ]),
    code(".\\scripts\\run.ps1 -EnvFile .env.agent3 -NoJaeger"),
    check("The agent's address is `http://localhost:8002`. Each port keeps its own sign-in cookie, so you can be signed in to both agents at once."),
    callout("Guardrail", "`Configure-Entra.ps1` resets the web client's redirect URIs to DemoAgent2's. If you run it again after this activity, run `New-AgentInstance.ps1` again too, or DemoAgent3's sign-in fails with AADSTS50011."),
    ...visual({
      title: "Two agent identities, one blueprint",
      route: "Entra admin center > Agent ID > All agent identities",
      capture: "The agent identity list showing `DemoAgent2 Identity` and `DemoAgent3 Agent`.",
      file: "sprint4-06-two-identities.png",
      read: "Both identities belong to `DemoAgent2 Blueprint`. Their app IDs differ.",
      verify: "The app IDs match the Lab Record.",
      limit: "Two identities in Entra don't show that each one exports telemetry. Checkpoint 2 does.",
    }),
    lead("Learning check", "Why does DemoAgent3 get its own agent identity instead of reusing DemoAgent2's? Expected answer: Policies, telemetry and the registry act on the agent identity. A separate identity lets Purview target DemoAgent3 alone, and lets an admin block one agent without the other."),
    lead("Outcome", "Two registered agents run the same code from one blueprint. Until Activity 08's policy syncs, DemoAgent3 behaves like DemoAgent2, and its `purview:` status starts with `prompt:no-scope-activity-logged`."),
  ];
}

function a07() {
  const s = stepper();
  return [
    H2("Activity 07  |  Create the sensitive information type"),
    label("LIVE BUILD", "Compliance administrator, between sessions"),
    P("Create the custom sensitive information type that the DLP policy looks for: the keyword Dallas."),
    P("In this lab, the word Dallas stands in for sensitive data such as account numbers or health records. The sensitive information type finds it in prompts and responses, and the DLP policy in Activity 08 decides what happens.", { keepNext: true }),
    ...s([
      "Sign in to the Purview portal, `https://purview.microsoft.com`, as a compliance administrator.",
      "Go to Information protection > Classifiers > Sensitive info types, and create a new type. Labels can differ slightly as the portal changes.",
      "Name it `Demo - Restricted City`, exactly. The DLP script looks for this name.",
      "Add one primary element: a keyword list with the keyword `Dallas`, case-insensitive, at high confidence. Finish the wizard to create the type.",
      "Wait about 15 minutes, then check that it's available:",
    ]),
    code([
      "Connect-IPPSSession -UserPrincipalName <ADMIN_UPN>",
      "Get-DlpSensitiveInformationType -Identity \"Demo - Restricted City\"",
    ]),
    check("The command returns the type. Record its name and creation time in the Lab Record."),
    ...visual({
      title: "The Demo - Restricted City type",
      route: "Purview portal > Information protection > Classifiers > Sensitive info types",
      capture: "The type's details: its name, the keyword list with Dallas, and the confidence level.",
      file: "sprint4-07-sit.png",
      read: "One primary element, a keyword list.",
      limit: "The type only recognizes the word. It doesn't block anything until a DLP policy uses it.",
    }),
    lead("Outcome", "Purview can recognize the restricted city in text."),
  ];
}

function a08() {
  const s = stepper();
  return [
    H2("Activity 08  |  Apply the DLP policy to DemoAgent3"),
    label("APPROVE / LIVE BUILD", "Compliance administrator, customer approver"),
    P("Create a DLP policy that blocks prompts and responses that contain the restricted city, and apply it to DemoAgent3's agent identity only."),
    callout("Why PowerShell", "The Purview portal can't yet target an Entra-registered agent as a DLP location. `New-PurviewDlpDemo.ps1` uses Security & Compliance PowerShell, which can.", { keepNext: true }),
    ...s(["Preview the policy with the approver. `-WhatIf` doesn't connect to Purview:"]),
    code(".\\scripts\\New-PurviewDlpDemo.ps1 -WhatIf"),
    check("The summary names the policy, its location, its condition and its action:"),
    code([
      "==> DLP policy 'Demo - Agent restricted city (Dallas)'",
      "    Location (Entra app): DemoAgent3 (<agent-identity-app-id>)",
      "    Condition:            content contains SIT 'Demo - Restricted City'",
      "    Action:               RestrictAccess UploadText=Block, DownloadText=Block",
    ], { size: 17 }),
    P("The location is DemoAgent3's agent identity, read from `.env.agent3`. `UploadText` is the prompt and `DownloadText` is the response. Two `What if` lines follow, for the policy and the rule that the script would create.", { indent: { left: 350 } }),
    ...s(["Create the policy. A browser sign-in opens, sometimes behind the PowerShell window:"]),
    code(".\\scripts\\New-PurviewDlpDemo.ps1 -UserPrincipalName <ADMIN_UPN>"),
    check("`Policy created` and `Rule created` appear in green, then a note that sync can take up to about an hour. On a re-run, `Policy exists - locations updated to 1 agent app(s)` and `Rule exists - keeping it` are expected."),
    ...s(["Record the policy name, its creation time and its location ID, which is DemoAgent3's agent identity ID, in the Lab Record."]),
    lead("Guardrails", "", { keepNext: true }),
    ...bullets([
      "Don't recreate or edit the policy in the Purview portal. The portal can't target agents, and a portal policy only audits (`offline-sent`).",
      "Don't add DemoAgent2. The comparison in Activity 09 depends on DemoAgent2 staying outside the policy.",
      "Don't change existing DLP policies. This policy is separate and scoped to one agent.",
    ]),
    lead("Pending is a valid result", "A new policy can take up to an hour to apply. If it hasn't synced by Activity 09, record G3 as Pending with the policy creation time, and test again at the agreed follow-up. Don't recreate the policy to speed it up."),
    ...visual({
      title: "The DLP policy for DemoAgent3",
      capture: "The PowerShell window after the real run: the policy summary, `Policy created`, `Rule created` and the sync note.",
      file: "sprint4-08-dlp-policy.png",
      read: "The location is DemoAgent3's agent identity ID, and the action blocks both the prompt (`UploadText`) and the response (`DownloadText`).",
      verify: "The location ID matches DemoAgent3's agent identity ID in the Lab Record.",
      limit: "A created policy isn't an enforced policy. Activity 09 shows enforcement.",
    }),
    lead("Learning check", "Why does the policy target DemoAgent3's agent identity, not the blueprint or the web client? Expected answer: The agent sends its agent identity ID as the Purview application location with every check. The policy applies where the location matches, so only DemoAgent3's checks match."),
    lead("Outcome", "Once it syncs, a DLP policy that blocks the restricted city applies to DemoAgent3 alone."),
  ];
}

function a09() {
  const s = stepper();
  return [
    H2("Activity 09  |  Compare the agents as Alice"),
    label("LIVE BUILD / INSPECT EVIDENCE", "Alice, facilitator"),
    P("Sign in as Alice, send the same two queries to DemoAgent2 and DemoAgent3, and compare what each agent did.", { keepNext: true }),
    ...s([
      "Make sure DemoAgent2 (`.\\scripts\\run.ps1 -EnvFile .env.agent2`, port 8001) and DemoAgent3 (`.\\scripts\\run.ps1 -EnvFile .env.agent3 -NoJaeger`, port 8002) are running, each in its own window.",
      "Open an InPrivate browser window, go to `http://localhost:8001`, select **Sign in** and sign in as Alice.",
    ]),
    check("The header shows Alice's name and `Agent 365 export: ON · Purview: ON`."),
    ...s(["Select **What's the weather in San Francisco?**, then **What's the weather in Dallas, TX?**"]),
    check("Both are answered. Each meta line shows `telemetry: token-ok` and a `purview:` status that starts with `prompt:no-scope-activity-logged`. No policy applies to DemoAgent2, so Purview only logs the activity."),
    ...visual({
      title: "DemoAgent2 answers both queries",
      route: "`http://localhost:8001`, signed in as Alice",
      capture: "DemoAgent2's chat with both answers and their meta lines.",
      file: "sprint4-09a-demoagent2.png",
      read: "`telemetry: token-ok` means the agent got an observability token for Alice. `prompt:no-scope-activity-logged` means no policy evaluated the prompt.",
      limit: "`no-scope-activity-logged` isn't an allow decision. `token-ok` isn't proof of delivery: Checkpoint 2 checks that.",
    }),
    ...s(["In the same window, open `http://localhost:8002` and sign in as Alice again. Then open `http://localhost:8002/api/purview/scopes`."]),
    check("`modes.uploadText` is `evaluateInline`. If it's `none` or `evaluateOffline`, the policy hasn't reached this agent and user yet: see Pending is a valid result in Activity 08."),
    ...s(["Back on `http://localhost:8002`, select **What's the weather in San Francisco?**"]),
    check("The meta line ends with `purview: prompt:inline-allowed · response:inline-allowed`. Purview evaluated the prompt and the response, and allowed both."),
    ...s(["Select **What's the weather in Dallas, TX?**"]),
    check("The reply is `Blocked by your organization's data protection policy (Microsoft Purview).` with a red border. The meta line shows `telemetry: token-ok · purview: prompt:inline-blocked` and no tools: the model never ran."),
    ...visual({
      title: "DemoAgent3 blocks the Dallas weather query",
      route: "`http://localhost:8002`, signed in as Alice",
      capture: "DemoAgent3's chat with the San Francisco answer (`inline-allowed`) and the red blocked reply for Dallas.",
      file: "sprint4-09b-demoagent3-blocked.png",
      read: "The blocked reply has no `tools:` part, because the model and tools never ran.",
      verify: "In Jaeger, the service DemoAgent3's trace for the blocked turn has only the `invoke_agent DemoAgent3` span.",
      limit: "The block shows that the policy was enforced on this turn. Purview's own record of the match is checked in Checkpoint 3.",
    }),
    ...s([
      "Open the **Diagnostics** tab on each agent. On DemoAgent3, the **Purview policies (Purview SDK)** card lists an `evaluateInline` scope for its location. On DemoAgent2, it says that no Purview protection scope covers this user and agent. The **Token chain** card shows each agent's own agent identity ID as the token's `azp` or `appid`.",
      "Record the time of each prompt and Alice's user name in the Lab Record. Validation looks the turns up by time.",
    ]),
    ...table(
      ["Agent", "San Francisco query", "Dallas weather query", "Why"],
      [
        ["DemoAgent1 `:8000` (Activity 02)", "Answered, `telemetry: disabled`", "Answered", "No identity and no Purview SDK"],
        ["DemoAgent2 `:8001`", "Answered, `prompt:no-scope-activity-logged`", "Answered, `prompt:no-scope-activity-logged`", "No policy applies to its agent identity"],
        ["DemoAgent3 `:8002`", "Answered, `prompt:inline-allowed`", "**Blocked**, `prompt:inline-blocked`", "The DLP policy's location is its agent identity"],
      ],
      [2000, 2400, 2638, 2600],
    ),
    lead("Facilitator explanation", "Nothing about Dallas is in the agent's code. The agent asks Purview about every prompt and response, and Purview answers according to policies that the compliance team controls."),
    lead("Customer checkpoint", "The customer names one of their own agents that handles data a policy like this should protect, and who would own that policy."),
    lead("Learning check", "If the compliance administrator removed DemoAgent3 from the policy's locations, what would DemoAgent3 do with the Dallas weather query? Expected answer: Answer it, like DemoAgent2, once the change syncs. The code is the same; only the policy targeting differs."),
    lead("Outcome", "Same code, same blueprint, two outcomes, decided by policy targeting. Alice's turns are the evidence for Checkpoints 2 and 3."),
  ];
}

function a10() {
  const s = stepper();
  return [
    H2("Activity 10  |  Grant the content viewer role"),
    label("LIVE BUILD", "Global Administrator, between sessions"),
    P("Let the lab administrator read the prompt and response text of Alice's turns in Purview."),
    P("A Global Administrator can see that an AI interaction happened, but not its text. The text needs membership in the Purview role group **Data Security AI Content Viewers**.", { keepNext: true }),
    ...s(["Check the current membership. This changes nothing:"]),
    code(".\\scripts\\Grant-PurviewContentViewer.ps1 -UserPrincipalName <ADMIN_UPN> -CheckOnly"),
    check("`[ OK ] MEMBER of …` means the lab administrator already has the role, and the activity is done. `Prompt text will be HIDDEN` means you need the grant."),
    ...s(["Preview, then grant. Each run signs in to Security & Compliance PowerShell:"]),
    code([
      ".\\scripts\\Grant-PurviewContentViewer.ps1 -UserPrincipalName <ADMIN_UPN> -WhatIf",
      ".\\scripts\\Grant-PurviewContentViewer.ps1 -UserPrincipalName <ADMIN_UPN>",
    ]),
    check("The grant prints `Added.`, or `ALREADY a member` on a re-run. If the Windows sign-in broker fails in your terminal, the script retries with a browser sign-in."),
    ...s([
      "Record the time of the grant in the Lab Record, so it can be removed at the end.",
      "Wait 15–30 minutes, then sign out of the Purview portal completely and sign back in so the role loads. Checkpoints 2 and 3 show the result.",
    ]),
    lead("Portal alternative", "Purview portal > Settings > Roles and scopes > Role groups > Data Security AI Content Viewers, then add the lab administrator."),
    lead("Not time-bound", "This is a Purview role group, not an Entra role, so PIM doesn't apply. Remove the membership at the end of the lab (Appendix B)."),
    lead("Outcome", "The lab administrator can read the prompt and response text that Purview holds for Alice's turns, in Checkpoints 2 and 3."),
  ];
}

function a11() {
  const left = [
    P("**Design**", { keepNext: true, spacing: { after: 60 } }),
    ...bullets([
      "Named location **Corp network**: the customer's egress IP ranges, marked as trusted.",
      "Policy **Demo – Agent requires managed device or corp network**, in report-only mode first.",
      "Users: a test group with Alice and Bob. Exclude the emergency access accounts.",
      "Target resources: `DemoAgent2-WebClient` and the blueprint's API, `api://<blueprint-app-id>`.",
      "Conditions: any location, excluding Corp network.",
      "Grant: require a compliant device or a Microsoft Entra hybrid joined device.",
    ]),
    P("**Expected result**", { keepNext: true, spacing: { before: 120, after: 60 } }),
    ...bullets([
      "Alice, on a managed device or on the corporate network, signs in and uses the agent.",
      "Bob, off the corporate network on an unmanaged device, is blocked at sign-in with AADSTS53000 and never reaches the agent.",
    ]),
  ];
  const right = figure("d10.png", 300, 600, "Conditional Access design (planned): Alice allowed, Bob blocked");
  return [
    H2("Activity 11  |  Design Conditional Access (optional)"),
    label("DISCUSS", "Conditional Access administrator, customer approver"),
    P("Design a policy that lets Alice use the agent from a managed device or the corporate network, and blocks Bob when he has neither."),
    callout("Not validated", "This design hasn't been tested end to end in a lab tenant. Treat it as a discussion, and validate it in the customer's tenant before you rely on it.", { keepNext: true }),
    twoCol(left, right, [4900, 4738]),
    spacer(),
    P("Bob is blocked only when both conditions fail: he's off the corporate network **and** on an unmanaged device. On the corporate network, or on a compliant device, he gets in."),
    lead("Test it", "Use **What If** in Conditional Access for Alice and Bob. Then sign in as each and open the sign-in log entry. In report-only mode, the **Report-only** tab shows what the policy would have done; once the policy is on, the **Conditional Access** tab shows the result. The agent's **Diagnostics** tab lists which policies target the agent or the signed-in user, but Entra evaluates device and location only at sign-in."),
    lead("Open questions", "", { keepNext: true }),
    ...bullets([
      "Which devices count as managed: compliant in Intune, hybrid joined, or both?",
      "Which IP ranges make up the corporate network, including VPN egress?",
      "Should a policy also target the agent identity itself? Conditional Access for agent identities is in preview.",
    ]),
    callout("Guardrail", "Start in report-only mode, scope the policy to the test group and exclude the emergency access accounts. Turn it on only after the approver reviews the report-only results."),
    lead("Transition", "The agents are set up. Validation checks each outcome in the customer's tenant."),
  ];
}

function setup() {
  return [
    ...intro(), ...a01(), ...a02(), ...a03(), ...a04(), ...a05(), ...a06(),
    ...a07(), ...a08(), ...a09(), ...a10(), ...a11(),
  ];
}

module.exports = { setup };
