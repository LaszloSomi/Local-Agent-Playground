"use strict";
// Appendices A-D: Lab Record, troubleshooting and safe stopping, script reference, technical basis (portrait, last).
const { H1, H2, P, lead, callout, label, bullets, stepper, table, code } = require("./helpers");

// "Expected check:" sits under the numbered step it belongs to.
const check = (t) => lead("Expected check", t, { indent: { left: 350 }, keepNext: /:\s*$/.test(t) || undefined });

function appA() {
  const blank4 = ["", "", "", ""];
  return [
    H1("Appendix A  |  Lab Record"),
    P("Complete one Lab Record for each tenant and delivery. Copy this appendix into the customer's evidence folder before Session 1, fill it in as you go and review it with the customer approver at the end of Session 2. If the customer already has an approved system of record for test evidence, use it instead and keep the same fields."),
    P("Validation compares each portal record with the IDs and times recorded here. A blank field is neither approved nor passed. If a value isn't available yet, leave it blank and mark it Pending; don't copy an ID from another lab."),
    callout("No secrets", "Record names, IDs and times only. Client secrets stay in the `.env` files on the lab workstation and never go into the Lab Record. Keep the record and its screenshots with the customer's evidence, not in the public repository, and mask tenant and object IDs in any screenshot you share outside the customer."),

    H2("Lab identity and readiness"),
    ...table(
      ["Field", "Entry"],
      [
        ["Customer, lab title and session dates", "[Session 1 and Session 2 dates]"],
        ["Facilitator and customer approver", "[Named people, and the approver's title]"],
        ["Tenant name and full tenant ID", "[From Activity 03. Check that every portal shows the same tenant]"],
        ["Lab administrator UPN", "[The dedicated test administrator]"],
        ["Alice's UPN, and Bob's UPN (optional)", "[Distinct standard test users]"],
        ["Microsoft 365 E7 or Agent 365 license for Alice", "[License name and the date it was assigned]"],
        ["Purview pay-as-you-go billing, DSPM for AI and auditing", "[The date each was turned on, and by whom]"],
        ["Workstation or VM, and repository commit", "[Machine name; `git rev-parse --short HEAD`]"],
        ["Agent 365 CLI version and skills", "[`a365 --version`; the skills installed in Activity 01]"],
        ["Portal time zones", "[UTC or local, for Defender, Purview Audit, Activity explorer and the sign-in logs]"],
        ["Baseline readiness (Activity 03)", "[Date and verdict of `Test-Readiness.ps1`. Expected: incomplete]"],
        ["**G0** Ready to build", "[Result, date and approver]"],
      ],
      [4200, 5438],
    ),

    H2("Agent identity record"),
    P("Label every ID. The blueprint, each agent identity, each registry record and the web client are different objects, even when two values match.", { keepNext: true }),
    ...table(
      ["Object", "Value", "Where to find it"],
      [
        ["Blueprint `DemoAgent2 Blueprint`", "", "Activity 04 check block; `AGENT365_BLUEPRINT_ID` in `.env`"],
        ["Agent identity `DemoAgent2 Identity`", "", "Activity 04 check block, or `AGENT365_AGENT_ID` in `.env` after Activity 05"],
        ["Registry record `DemoAgent2 Agent`", "", "Activity 04 check block"],
        ["Web client `DemoAgent2-WebClient`", "", "Activity 05; `WEB_CLIENT_ID` in `.env`"],
        ["Readiness after consent (Activity 05)", "", "Date and verdict of `Test-Readiness.ps1 -Tenant`"],
        ["Agent identity `DemoAgent3 Agent`", "", "Activity 06; `AGENT365_AGENT_ID` in `.env.agent3`"],
        ["DemoAgent3 registry record", "", "Activity 06; `AGENT365_REGISTRATION_ID` in `.env.agent3`. Same value as the identity ID, but a different object"],
      ],
      [3400, 3038, 3200],
    ),

    H2("Policy and access record"),
    ...table(
      ["Item", "Entry", "Source"],
      [
        ["Sensitive information type `Demo - Restricted City`", "[Creation time]", "Activity 07"],
        ["DLP policy `Demo - Agent restricted city (Dallas)` and its rule", "[Creation time]", "Activity 08"],
        ["Policy location ID", "[Must equal DemoAgent3's agent identity ID]", "Activity 08 output"],
        ["Content viewer membership", "[Member and grant time. Remove it at the end of the lab]", "Activity 10"],
        ["Admin center block (optional)", "[Block time and unblock time]", "Validation, optional check"],
        ["Conditional Access (optional)", "[Policy name, state, named location and test group]", "Activity 11"],
      ],
      [3800, 3238, 2600],
    ),

    H2("Turn and evidence record"),
    P("Record Alice's four turns from Activity 09. Enter what you observed, not the expected text, and use the result values from Validation: Met, Partially met, Not met, Pending or Not run.", { keepNext: true }),
    ...table(
      ["Evidence field", "DemoAgent2\nSan Francisco", "DemoAgent2\nDallas", "DemoAgent3\nSan Francisco", "DemoAgent3\nDallas"],
      [
        ["Prompt, exactly", "What's the weather in San Francisco?", "What's the weather in Dallas, TX?", "What's the weather in San Francisco?", "What's the weather in Dallas, TX?"],
        ["User", ...blank4],
        ["Local time and UTC", ...blank4],
        ["Expected result", "Answered, `no-scope-activity-logged`", "Answered, `no-scope-activity-logged`", "Answered, `inline-allowed`", "**Blocked**, `inline-blocked`"],
        ["Observed `purview:` status", ...blank4],
        ["Jaeger trace ID", ...blank4],
        ["Exporter correlation ID (optional)", ...blank4],
        ["Defender row time", ...blank4],
        ["Purview Audit record time and ID", ...blank4],
        ["Activity explorer row (optional)", ...blank4],
        ["Result", ...blank4],
        ["Reviewer, check time and remaining gap", ...blank4],
      ],
      [2238, 1850, 1850, 1850, 1850],
    ),
    lead("Turns used", "[Today's turns, or the date of an earlier rehearsal in the same tenant]"),

    H2("Approval record"),
    P("Record each decision before the change runs. A visible admin control isn't an approval.", { keepNext: true }),
    ...table(
      ["Change", "Preview to review", "Approver and decision time", "Final state"],
      [
        ["Activity 04: register DemoAgent2 (blueprint, agent identity, registry record)", "The `a365 setup all` dry run that the skill shows", "", ""],
        ["Activity 05: tenant-wide consent, inheritable permissions, web client and secrets", "`Configure-Entra.ps1 -UseAzCli -WhatIf`", "", ""],
        ["Activity 06: DemoAgent3's agent identity, registry record and redirect URI", "`New-AgentInstance.ps1 … -WhatIf`", "", ""],
        ["Activity 07: the sensitive information type", "The settings in Activity 07", "", ""],
        ["Activity 08: the DLP policy, DemoAgent3 only", "`New-PurviewDlpDemo.ps1 -WhatIf`", "", ""],
        ["Activity 10: content viewer membership", "`Grant-PurviewContentViewer.ps1 … -WhatIf`", "", ""],
        ["Optional: block DemoAgent2 in the admin center", "The agent, the block window and the unblock", "", ""],
        ["Optional: Conditional Access policy (Activity 11)", "Report-only, the test group, emergency access accounts excluded", "", ""],
        ["Lab removal (Appendix B)", "`a365 cleanup … --dry-run` and the `Get-*` output", "", ""],
      ],
      [3238, 2600, 2000, 1800],
    ),
    ...table(
      ["Field", "Entry"],
      [
        ["Operator for each change", "[The customer administrator who ran it]"],
        ["Recovery owner", "[Who restores or removes each change, and by when]"],
        ["What must keep working", "[For example: Alice signs in, and DemoAgent2 answers both prompts]"],
        ["Separate license, consent or role changes", "[Approved individually, or excluded]"],
      ],
      [4200, 5438],
    ),

    H2("Gates and handoff"),
    ...table(
      ["Gate", "Result", "Evidence reference", "Owner and follow-up date"],
      [
        ["**G0** Ready to build", "", "", ""],
        ["**G1** Registered", "", "", ""],
        ["**G2** Observed", "", "", ""],
        ["**G3** Protected", "", "", ""],
        ["Optional checks", "", "", ""],
        ["**Complete**", "", "", ""],
      ],
      [2200, 1600, 3238, 2600],
    ),
    P("Keep each open item with an accepted owner. Don't close it without its evidence.", { keepNext: true }),
    ...table(
      ["Open item", "Accepted owner", "Review trigger or date", "Evidence needed to close"],
      [
        ["[Record an actual gap]", "[Named owner]", "[Agreed, not assumed]", "[The native record that closes it]"],
        ["[Record an actual gap]", "[Named owner]", "[Agreed, not assumed]", "[The native record that closes it]"],
        ["[Record an actual gap]", "[Named owner]", "[Agreed, not assumed]", "[The native record that closes it]"],
      ],
      [3038, 2000, 2000, 2600],
    ),

    H2("Customer sign-off"),
    ...table(
      ["Sign-off question", "Customer response"],
      [
        ["Can the team explain the blueprint, the agent identities, the registry records and the web client, and which ID each portal shows?", "[Yes, or needs follow-up]"],
        ["Can the team tell a local trace, exported telemetry, an audit record and a policy decision apart?", "[Yes, or needs follow-up]"],
        ["Are G1–G3 Met, or Pending with owners and dates?", "[Result for each gate]"],
        ["Keep, reset or remove the lab (Appendix B)? Who owns that, and by when?", "[Decision, owner and date]"],
        ["Which of the customer's own agents is registered next, and who owns its policies?", "[Agent, owner and next review]"],
      ],
      [5638, 4000],
    ),
    lead("Signed off", "[Customer approver's name and the date]"),
  ];
}

function appB() {
  const W = [2700, 4338, 2600];
  const HDR = ["Symptom", "First useful check", "Stop boundary"];
  const SAFE = "Safe to repeat.";
  const late = stepper();
  const rm = stepper();
  return [
    H1("Appendix B  |  Troubleshooting and safe stopping"),
    P("Use the cheapest check that fits the symptom, and fix one cause at a time. Most problems in this lab come from a wrong ID, missing consent, a stale `.env` value or evidence that hasn't arrived yet, not from the agent's code. Checkpoint 3 in Validation lists the DLP symptoms you're most likely to meet in Activity 09; this appendix collects every known symptom in one place."),
    P("The last column is the stop boundary: the point at which you stop troubleshooting and record the result. Don't widen permissions, recreate tenant objects or change the customer's own policies to make a check pass. Record the gap in the Lab Record with an owner instead."),

    H2("Registration and sign-in"),
    ...table(HDR, [
      ["`AADSTS65001` (consent required) at sign-in or on a turn", "Run `Configure-Entra.ps1 -UseAzCli` again, then `Test-Readiness.ps1 -Tenant`. Or grant admin consent on `DemoAgent2-WebClient` and on the agent identity.", "Grant only the permissions the script lists, and record them in the Approval record."],
      ["`AADSTS50011` (redirect URI mismatch)", "`WEB_REDIRECT_URI` must be exactly `http://localhost:8001/auth/callback`, or `:8002` for DemoAgent3. `Configure-Entra.ps1` resets the web client's redirect URIs to DemoAgent2's, so run `New-AgentInstance.ps1` again after it.", "Don't add wildcard or extra redirect URIs to the web client."],
      ["`AADSTS50013`, or another invalid-assertion error on the OBO exchange", "`AGENT365_AGENT_ID` isn't an agent identity under `AGENT365_BLUEPRINT_ID`, or the blueprint secret is wrong. Compare both IDs with the Lab Record and the **Diagnostics** tab.", "Fix the `.env` values. Don't register a second blueprint to work around it."],
      ["`AADSTS700016` (application not found)", "`.env` holds another tenant's IDs, or the CLI ran against another tenant. Compare `az account show` and `AGENT365_TENANT_ID` with the Lab Record.", "Stop all setup until the tenant matches the Lab Record."],
      ["`AADSTS500011` (resource not found) for `api://…`", "The blueprint's user scope isn't exposed. Run `Configure-Entra.ps1 -UseAzCli` again.", "If a second run fails the same way, stop and keep its output."],
      ["`AADSTS53000` or `AADSTS53003` for Alice", "Conditional Access blocked her sign-in. Open her sign-in log entry and read the **Conditional Access** tab.", "Change only the lab's policy, with the approver; report-only is the safe step. Never edit the customer's other policies."],
      ["HTTP 401 from `/api/chat` after a restart, or `Your sign-in expired`", "Reload the page and sign in again.", "Don't set `AUTH_ENABLED=false` to get past it. Turns without sign-in aren't attributed to Alice."],
      ["`registry failed` from `New-AgentInstance.ps1`", "Run it again with `-RegistryAuth device` or `-RegistryAuth browser`, or pass `-ClientAppId`.", "If the record still fails, record G1 as Partially met with an owner."],
      ["`No registry record recorded` after Activity 04", "Run `a365 setup all --agent-name DemoAgent2 --agent-registration-only`, then check again with `Register-Agent.ps1 -AgentName DemoAgent2 -SkipLaunch -SkipConfigure`.", "G1 stays Partially met until the record exists."],
      ["The skill describes the steps but doesn't run them", "The assistant needs permission to run terminal commands. Allow it, or use the manual CLI path in Activity 04.", "Don't paste secrets or tokens into the assistant."],
      ["`a365 setup all` prints nothing", "Normal for 2–3 minutes. The CLI's logs are in `%LOCALAPPDATA%\\Microsoft.Agents.A365.DevTools.Cli\\logs`.", "Don't interrupt it. If it was interrupted, check Entra for a partly created blueprint before running it again."],
    ], W),

    H2("Telemetry"),
    ...table(HDR, [
      ["`FAILED to grant Agent365.Observability.OtelWrite`, or exporter HTTP 403 right after Activity 05", "Grant admin consent: Entra admin center > Enterprise applications > the agent identity's app ID > Permissions > **Grant admin consent**. Then run `Test-Readiness.ps1 -Tenant`.", "Grant only `Agent365.Observability.OtelWrite`."],
      ["Exporter HTTP 401", "The observability token has the wrong scope. It must be `9b975845-388f-4429-889e-eab1ef63949c/Agent365.Observability.OtelWrite`. Check the **Token chain** card on the **Diagnostics** tab.", SAFE],
      ["Exporter HTTP 403", "The `gen_ai.agent.id` that the agent sends doesn't match the token's `azp`. It must be the agent identity ID, not the blueprint ID. Compare them on the **Token chain** card.", "Fix `AGENT365_AGENT_ID`. Don't change the exporter code."],
      ["HTTP 200, but nothing in Defender or Purview a day later", "No user in the tenant has an assigned license, so the service drops the data (`tenant_not_licensed`). Check the license row in the Lab Record.", "Record G2 as Not met. Don't send more prompts until a license is assigned."],
      ["`Agent 365 exporter enabled: False` at startup", "`Configure-Entra.ps1` hasn't run, so `ENABLE_A365_OBSERVABILITY_EXPORTER` is still false. Complete Activity 05.", SAFE],
      ["Jaeger shows `local-dev-agent` or `local-dev-tenant`", "`.env` lacks the real IDs. Run `Configure-Entra.ps1 -UseAzCli -IdsOnly`, then restart the agent.", SAFE],
      ["No traces in Jaeger", "Jaeger keeps traces in memory, so restarting it or running `reset.ps1` clears them. Check `http://localhost:16686`, then send a new prompt.", SAFE],
    ], W),

    H2("Purview and DLP"),
    ...table(HDR, [
      ["Prompt and response text hidden in Activity explorer", "Run `Grant-PurviewContentViewer.ps1 -CheckOnly`. The permission is a Purview role group, not an Entra role, so PIM doesn't help. Wait 15–30 minutes, sign out and in again, and open the agent invocation row, not a tool row.", "Don't grant broader roles to see the text."],
      ["`Related activity not found`", "Open the root record and read its raw `AuditData`, then check the exporter result for that turn. The message alone doesn't show a permission problem.", SAFE],
      ["Activity explorer is empty, but Audit has records", "Audit is the authoritative record. DSPM for AI can take 30–60 minutes or more.", "Record G2 from Audit; don't wait on Activity explorer."],
      ["`purview: prompt:error: … HTTP 403`", "Run `Test-Readiness.ps1 -Tenant`, and check Purview billing and DSPM for AI in Requirements.", "An error isn't a decision. G3 isn't Met until a check returns a verdict."],
      ["`purview: token-error: … AADSTS65001`", "The inherited Microsoft Graph scopes aren't consented. Run `Configure-Entra.ps1 -UseAzCli`, then `Test-Readiness.ps1 -Tenant`.", SAFE],
      ["DemoAgent3 always shows `no-scope-activity-logged`", "Leave `PURVIEW_APP_LOCATION_ID` blank in `.env` and `.env.agent3`, so DemoAgent3 sends its own agent identity ID. Signed in, open `http://localhost:8002/api/purview/scopes`: `applicationLocation` must equal the policy location.", "Allow up to an hour for sync. Don't recreate the policy."],
      ["Always `offline-sent`, never blocked", "The policy was created in the Purview portal, or hasn't synced. Create it with `New-PurviewDlpDemo.ps1` (Activity 08).", "Allow up to an hour after creating it."],
      ["Inline scopes, but the Dallas weather query isn't blocked", "The sensitive information type hasn't replicated (about 15 minutes), or the rule lacks the block action. Check `Get-DlpComplianceRule` for `RestrictAccess` with `Block`.", "Don't widen the policy to other agents or users to force a match."],
      ["`Blocked: Purview policy check unavailable.`", "`PURVIEW_FAIL_CLOSED=true` is set and the Purview call failed. Read the error on the meta line, then use the rows above.", "This is fail-closed working. Fix the cause; don't turn fail-closed off."],
    ], W),

    H2("Workstation and tools"),
    ...table(HDR, [
      ["`Port 8001 is already in use by <name> (PID <pid>)`, or `[Errno 10048]`", "Another copy of the agent is running. Run `Stop-Process -Id <pid>` with the PID it printed, or `.\\scripts\\reset.ps1`.", "Stop only the process that the message names."],
      ["`A window handle must be configured` when connecting to Purview", "`Grant-PurviewContentViewer.ps1` retries with `-DisableWAM`. For the other Purview steps, run `Connect-IPPSSession -UserPrincipalName <ADMIN_UPN> -DisableWAM` first.", SAFE],
      ["Replies fail or are very slow", "Ollama isn't running, or the model isn't pulled. `ollama list` should show `qwen2.5:7b`; `run.ps1` starts Ollama when it's needed.", SAFE],
      ["Microsoft Defender notification for `api.nuget.org`", "Harmless in this lab. No action needed.", SAFE],
    ], W),

    H2("Handling evidence latency"),
    P("Portal evidence arrives on its own schedule. The timing table in Validation lists typical delays: Defender 5–30 minutes, Purview Audit about an hour, DSPM for AI 30–60 minutes or more, DLP policy sync up to an hour, a new sensitive information type about 15 minutes, and the content viewer role 15–30 minutes plus a sign-out. When a record is late:", { keepNext: true }),
    ...late([
      "Record the last check time in UTC, the account you checked with and the evidence layer that's missing.",
      "Continue with the evidence that's available. Turns from an earlier rehearsal in the same tenant can stand in, if you record their date.",
      "Agree a read-only follow-up review with an owner and a date. Pending isn't Met.",
    ]),

    H2("Reset and repeat safely"),
    P("To run the demo again without changing the tenant, reset the workstation:", { keepNext: true }),
    code(".\\scripts\\reset.ps1"),
    P("It stops the agents on ports 8000, 8001 and 8002 and Jaeger on port 16686, which clears the local traces and chat sessions. Then start each agent in its own PowerShell window:", { keepNext: true }),
    code([
      ".\\scripts\\run.ps1 -EnvFile .env.agent1            # DemoAgent1, :8000 (starts Jaeger)",
      ".\\scripts\\run.ps1 -EnvFile .env.agent2 -NoJaeger  # DemoAgent2, :8001",
      ".\\scripts\\run.ps1 -EnvFile .env.agent3 -NoJaeger  # DemoAgent3, :8002",
    ]),
    P("Sign out of each agent and close the InPrivate window, so the next run starts with a fresh sign-in."),

    H2("Remove the lab from the tenant"),
    label("APPROVE / LIVE BUILD", "Lab administrator, customer approver"),
    P("Remove the lab when the customer decides not to keep it. Review each preview with the approver and record the decision in the Approval record. These scripts can't restore deleted objects.", { keepNext: true }),
    ...rm(["Preview what the Agent 365 CLI would delete. Nothing changes:"]),
    code("a365 cleanup --agent-name DemoAgent2 --dry-run"),
    check("The list matches the Lab Record: `DemoAgent2 Blueprint`, its service principal and the agent identities created from it. Stop if it lists anything else."),
    ...rm(["Remove the tenant objects and reset `.env`:"]),
    code(".\\scripts\\reset.ps1 -Tenant"),
    P("The script runs `a365 cleanup` for `AGENT365_AGENT_NAME`, which asks you to confirm. It then deletes `DemoAgent2-WebClient`, blanks the IDs and secrets in `.env`, and sets `AUTH_ENABLED=false` and `ENABLE_A365_OBSERVABILITY_EXPORTER=false`. It has no `-WhatIf`; step 1 is the preview.", { indent: { left: 350 } }),
    ...rm([
      "Check that both registry records are gone, in the Microsoft 365 admin center or through Microsoft Graph as in Checkpoint 1. Don't assume that DemoAgent3's record went with the blueprint.",
      "Delete `.env.agent3`. `.env.agent1` and `.env.agent2` can stay, because they hold no tenant values.",
      "Preview, then remove, the DLP rule, the policy and the sensitive information type, in that order. `-WhatIf` doesn't work in Security & Compliance PowerShell, so each `Remove-` command asks you to confirm instead:",
    ]),
    code([
      "Connect-IPPSSession -UserPrincipalName <ADMIN_UPN>",
      "Get-DlpComplianceRule -Identity \"Block restricted city in agent prompts and responses\"",
      "Get-DlpCompliancePolicy -Identity \"Demo - Agent restricted city (Dallas)\"",
      "Remove-DlpComplianceRule -Identity \"Block restricted city in agent prompts and responses\"",
      "Remove-DlpCompliancePolicy -Identity \"Demo - Agent restricted city (Dallas)\"",
      "Remove-DlpSensitiveInformationType -Identity \"Demo - Restricted City\"",
    ], { size: 18 }),
    P("If the sensitive information type is still in use, wait for the policy removal to finish, then try again.", { indent: { left: 350 } }),
    ...rm(["Remove the content viewer membership: Purview portal > Settings > Roles and scopes > Role groups > **Data Security AI Content Viewers**, or:"]),
    code("Remove-RoleGroupMember -Identity \"Data Security AI Content Viewers\" -Member <ADMIN_UPN>"),
    check("`Grant-PurviewContentViewer.ps1 -UserPrincipalName <ADMIN_UPN> -CheckOnly` no longer finds the membership."),
    ...rm([
      "If you created them in Activity 11, delete the Conditional Access policy and the **Corp network** named location.",
      "Turn off Purview pay-as-you-go billing only if the customer asks. Other Purview features may depend on it.",
    ]),
    lead("What stays", "Telemetry and audit records that were already ingested follow the tenant's retention, and the lab can't delete them. Deleted app registrations stay in Entra under Deleted applications for 30 days, and registering again creates new IDs. If the skill later finds an old `a365.generated.config.json`, answer **2 Create fresh** or delete the file. The client secrets that `Configure-Entra.ps1` created expire after 30 days."),
    callout("Privacy", "Use synthetic prompts only, keep the evidence with the customer and never record secrets, in the Lab Record or anywhere else."),
  ];
}

function appC() {
  return [
    H1("Appendix C  |  Script reference"),
    P("Run every script from the repository root. The scripts are in `scripts\\`, except `verify_spans`, which is part of the agent. Key parameters are listed here; each script's comment header describes them all.", { keepNext: true }),
    ...table(
      ["Script", "What it does", "Key parameters"],
      [
        ["`setup.ps1`", "One-time workstation setup: Python 3.12, Ollama and the model, Jaeger, the `.venv`, `.env` and the `.env.agent1` and `.env.agent2` overlays, and Microsoft's Agent 365 skills.", "`-Model` (default `qwen2.5:7b`), `-JaegerVersion` (default `2.21.0`), `-SkipOllama`, `-SkipAgent365Skills`"],
        ["`Install-Agent365Skills.ps1`", "Installs or updates Microsoft's Agent 365 skills for a coding assistant. Does nothing when they're already installed.", "`-Agent` (`github-copilot` or `claude-code`), `-Scope` (`user` or `project`), `-Update`, `-WhatIf`"],
        ["`run.ps1`", "Starts one agent. Also starts Jaeger unless it's already running, and Ollama when the local model is used.", "`-EnvFile` (the agent's overlay: `.env.agent1`, `.env.agent2` or `.env.agent3`), `-NoJaeger`"],
        ["`Test-Readiness.ps1`", "Read-only check of the local telemetry prerequisites. With `-Tenant`, it also reads the blueprint's inheritable permissions and the agent identity's OtelWrite grant through the Agent 365 CLI's cached sign-in.", "`-Tenant`"],
        ["`Register-Agent.ps1`", "Checks the skills, prints the answers to give them, opens GitHub Copilot CLI with `set up this project for Agent 365`, then runs `Configure-Entra.ps1 -UseAzCli` and creates `.env.agent2` if it's missing.", "`-AgentName` (3–20 letters, digits or hyphens), `-Prompt`, `-PrintOnly`, `-SkipLaunch`, `-SkipConfigure`"],
        ["`Configure-Entra.ps1`", "Wiring after registration: the blueprint's user scope and secret, the `<agent>-WebClient` app, tenant-wide consent, five inheritable permissions and the `.env` values. Idempotent. Resets the web client's redirect URIs to DemoAgent2's.", "`-UseAzCli`, `-WhatIf`, `-IdsOnly`, `-AgentName`, `-AgentId`, `-EnvFile`, `-GeneratedConfig`"],
        ["`Sync-AgentPermissions.ps1`", "Adds explicit tenant-wide grants that mirror the blueprint's inheritable permissions to each agent identity in `.env` and the `.env.agent*` files, so the Entra admin center lists them. Idempotent.", "`-BlueprintId`, `-AgentIds`, `-WhatIf`"],
        ["`New-AgentInstance.ps1`", "Adds an agent identity under the blueprint, with its redirect URI and registry record, and writes its overlay file, such as `.env.agent3`.", "`-Name` (required), `-Port` (default 8002), `-Description`, `-SponsorUpn`, `-RegistryAuth` (`auto`, `browser`, `broker` or `device`), `-ClientAppId`, `-SkipRegistry`, `-EnvFile`, `-WhatIf`"],
        ["`New-PurviewDlpDemo.ps1`", "Creates the restricted-city DLP policy and rule in Security & Compliance PowerShell, scoped to DemoAgent3's agent identity. `-WhatIf` doesn't connect to Purview.", "`-UserPrincipalName`, `-WhatIf`, `-EnvFile` (default `.env.agent3`), `-AllInstances`, `-SensitiveInfoType`, `-PolicyName`, `-RuleName`, `-BlockResponses`, `-AppId`, `-AppName`"],
        ["`Grant-PurviewContentViewer.ps1`", "Adds a user to the Purview role group that can see AI prompt and response text.", "`-UserPrincipalName` (default: the `az` account), `-RoleGroup` (default `Data Security AI Content Viewers`), `-CheckOnly`, `-WhatIf`"],
        ["`reset.ps1`", "Stops the agents and Jaeger and clears the chat sessions. With `-Tenant`, it also runs `a365 cleanup`, deletes the web client and resets `.env`.", "`-Tenant`"],
        ["`agent_registry.py`", "Gets or creates an Agent 365 registry record through Microsoft Graph. `New-AgentInstance.ps1` runs it.", "Not run directly"],
        ["`Test-PublishReadiness.py`", "Before you publish a copy of the repository, checks the files Git would include for secrets and tenant IDs. Runs locally and never prints the values.", "None"],
        ["`verify_spans`", "Offline check of which spans the exporter would send for a turn.", "`.\\.venv\\Scripts\\python -m agent.verify_spans`"],
        ["`dev\\Test-ConfigureEntra.ps1`", "Offline test of `Configure-Entra.ps1` against a fake tenant. No sign-in and no network.", "`-Scenario` (`A`, `B`, `B2`, `C`, `D` or `E`), `-ShowOutput`, `-KeepTemp`"],
      ],
      [2600, 3838, 3200],
    ),
    lead("Doesn't change the tenant", "`setup.ps1`, `Install-Agent365Skills.ps1`, `run.ps1`, `reset.ps1` without `-Tenant`, `Test-Readiness.ps1`, `Configure-Entra.ps1 -IdsOnly`, every `-WhatIf` and `-CheckOnly` run, `Test-PublishReadiness.py`, `verify_spans`, `Test-ConfigureEntra.ps1`, and `a365 query-entra` with `blueprint-scopes`, `instance-scopes` or `inheritance`."),
    lead("Changes the tenant", "`Register-Agent.ps1` (through the skills), `Configure-Entra.ps1`, `Sync-AgentPermissions.ps1`, `New-AgentInstance.ps1` and `agent_registry.py`, `New-PurviewDlpDemo.ps1`, `Grant-PurviewContentViewer.ps1` and `reset.ps1 -Tenant`. Run them only after the approver reviews the preview."),
    lead("Inheritable permissions", "`Configure-Entra.ps1` sets five on the blueprint, so every agent identity under it inherits them: Microsoft Graph `Content.Process.User`, `ContentActivity.Write` and `ProtectionScopes.Compute.User` for the Purview SDK; `Agent365.Observability.OtelWrite` for telemetry; and Power Platform `Connectivity.Connections.Read`."),
  ];
}

function appD() {
  const refs = (items) => items.map(([t, u]) => `[${t}](${u})`).join("\n");
  return [
    H1("Appendix D  |  Technical basis and readiness limits"),
    P("Prepared on October 29, 2026, against the Agent 365 documentation, Agent 365 CLI 1.1.x and Microsoft's Agent 365 skills. Agent 365 and several features this lab uses are in preview. Before each delivery, recheck the documentation, the tenant's entitlements and feature availability. Portal labels and navigation can change."),

    H2("What the reference lab established"),
    P("The reference lab is the author's own test tenant, built before the three-agent layout in this manual. Its results show that the design can work. They aren't results for a new tenant, so verify every row again in the customer's tenant.", { keepNext: true }),
    ...table(
      ["Capability", "Observed in the reference lab", "Not established"],
      [
        ["Registration", "`a365 setup all --authmode obo` created the blueprint, the agent identity and the registry record, using the CLI path.", "The skill-guided path and the three-agent layout, end to end."],
        ["Sign-in and OBO", "Token exchanges for the signed-in user. The **Diagnostics** tab read the grants and the Conditional Access evaluation: 8 policies, 5 for users and 3 for agents.", "The lab's Conditional Access design, and its report-only and enforced results."],
        ["Telemetry export", "Exporter HTTP 200, a green `Test-Readiness.ps1` and Jaeger traces with the real IDs. `verify_spans` reported 4 of 4 spans.", "Defender `CloudAppEvents` rows for the agent."],
        ["Purview Audit", "178 Agent365 workload records, 20 for the agent, including five complete four-span runs. Trace IDs, conversation IDs and parent links matched Jaeger. Only the root record carried the user's UPN; its `AgentId` was all zeros, with `TargetAgentId` set. The inference record showed `ollama/qwen2.5:7b`.", "The same records for the current three-agent layout."],
        ["DSPM for AI", "Activity explorer rows matched the Jaeger times.", "Prompt and response text. Rows showed `Related activity not found`, and the text after the content viewer grant wasn't recorded."],
        ["DLP", "The policy existed, scoped to an earlier agent identity.", "A live `inline-blocked` decision, or any live Purview SDK verdict."],
        ["Microsoft 365 admin center", "Not recorded.", "The Agents view, and the block and unblock actions."],
      ],
      [2400, 4238, 3000],
    ),
    P("Document validation isn't tenant validation. This manual was checked against the repository's scripts and Microsoft's documentation. It hasn't been run end to end, in its current form, in a new tenant. Record what you observe in the customer's tenant, not what this manual expects."),

    H2("Official references"),
    ...table(
      ["Area", "Reference"],
      [
        ["Agent 365", refs([
          ["Connect existing agents to Microsoft Agent 365", "https://learn.microsoft.com/en-us/microsoft-agent-365/connect-existing-agents"],
          ["Microsoft Agent 365 SDK and CLI", "https://learn.microsoft.com/en-us/microsoft-agent-365/developer/"],
          ["Quickstart: Connect an existing agent to Agent 365", "https://learn.microsoft.com/en-us/microsoft-agent-365/developer/get-started"],
          ["Agent 365 skills for guided agent setup", "https://learn.microsoft.com/en-us/microsoft-agent-365/developer/agent-365-skills"],
          ["microsoft/agent365-skills on GitHub", "https://github.com/microsoft/agent365-skills"],
          ["Agent 365 CLI reference: query-entra", "https://learn.microsoft.com/en-us/microsoft-agent-365/developer/reference/cli/query-entra"],
        ])],
        ["Observability", refs([
          ["Agent 365 observability concepts", "https://learn.microsoft.com/microsoft-agent-365/developer/observability-concepts"],
          ["Add observability to an agent", "https://learn.microsoft.com/microsoft-agent-365/developer/observability"],
          ["Observability attribute reference", "https://learn.microsoft.com/microsoft-agent-365/developer/observability-attribute-reference"],
        ])],
        ["Microsoft Entra", refs([
          ["Create an agent blueprint", "https://learn.microsoft.com/en-us/entra/agent-id/identity-platform/create-blueprint"],
          ["Conditional Access for agent identities", "https://learn.microsoft.com/entra/identity/conditional-access/agent-id"],
          ["Target agent identities in Conditional Access", "https://learn.microsoft.com/entra/identity/conditional-access/howto-target-agent-identities"],
          ["Conditional Access report-only mode", "https://learn.microsoft.com/entra/identity/conditional-access/concept-conditional-access-report-only"],
        ])],
        ["Microsoft Purview", refs([
          ["Microsoft Purview for Agent 365", "https://learn.microsoft.com/purview/ai-agent-365"],
          ["Purview for Entra-registered AI apps", "https://learn.microsoft.com/purview/ai-entra-registered"],
          ["Use the Purview APIs for AI apps", "https://learn.microsoft.com/purview/developer/use-the-api"],
          ["Data Security Posture Management permissions", "https://learn.microsoft.com/purview/data-security-posture-management-permissions"],
          ["Search the audit log", "https://learn.microsoft.com/purview/audit-search"],
          ["Remove-DlpCompliancePolicy", "https://learn.microsoft.com/powershell/module/exchangepowershell/remove-dlpcompliancepolicy"],
        ])],
        ["Microsoft Defender", refs([
          ["AI agent detection and protection", "https://learn.microsoft.com/defender-xdr/security-for-ai/ai-agent-detection-protection"],
        ])],
        ["Microsoft 365 admin center", refs([
          ["Manage agent details", "https://learn.microsoft.com/microsoft-365/admin/manage/agent-details"],
        ])],
      ],
      [2400, 7238],
    ),

    H2("Before calling this delivery-ready"),
    P("A delivery copy of this manual is ready when:", { keepNext: true }),
    ...bullets([
      "Every name, ID and time in it comes from the customer's tenant, and no reference-lab GUIDs remain.",
      "The Requirements checklist is complete, and `Test-Readiness.ps1 -Tenant` is green on the delivery workstation.",
      "Each tenant change has a recorded approval and a recovery owner.",
      "Each evidence route is open to the people who need it, and any fallback is labeled as one.",
      "A timed rehearsal ran end to end in the customer's tenant. Don't promise telemetry arrival times.",
      "The customer approved how long evidence is kept, whether the lab stays and when it's next reviewed.",
    ]),
  ];
}

function appendices() {
  return [...appA(), ...appB(), ...appC(), ...appD()];
}

module.exports = { appendices };
