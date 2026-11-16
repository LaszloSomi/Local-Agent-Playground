"use strict";
// Requirements (first H1 of the second portrait section).
const { H1, H2, P, callout, bullets, steps, table } = require("./helpers");

function requirements() {
  return [
    H1("Requirements", { pageBreak: false }),
    P("Sprint 4 changes the customer's tenant. It creates Entra objects and client secrets, grants tenant-wide consent and turns on a DLP policy. Agree each change with the customer approver before Session 2, and record the approvals in the Lab Record (Appendix A)."),

    H2("Licensing and tenant readiness"),
    ...steps([
      "**Assign an Agent 365 license.** At least one user, normally Alice, has a Microsoft 365 E7 or Agent 365 license assigned (Microsoft 365 admin center > Billing > Licenses). Without an assigned license, the exporter still gets HTTP 200, but the service drops the data (`tenant_not_licensed`).",
      "**Confirm that Agent 365 is on.** Microsoft 365 admin center > **Agents** is visible.",
      "**Prepare Purview for AI.** Purview pay-as-you-go billing is linked, DSPM for AI is turned on and auditing is on (Purview > Audit doesn't offer to start recording). Pay-as-you-go needs an active Azure subscription and a resource group in the same tenant, and only a Global Administrator can turn it on. Allow a few hours.",
      "**Registration needs no Azure subscription.** The agent runs on the workstation, and `az login --allow-no-subscriptions` signs in at tenant level. The only Azure subscription in this lab is the one that pays for Purview.",
    ]),

    H2("Roles"),
    P("Use time-bound role activation (PIM) where the customer has it, and plan the activations for the session window:", { keepNext: true }),
    ...table(
      ["Task", "Minimum role", "Activities"],
      [
        ["Register the agent: blueprint, agent identity and registry record", "Global Administrator, or Agent ID Developer with a Global Administrator for consent", "04, 06"],
        ["Grant tenant-wide consent and inheritable permissions", "Global Administrator", "05"],
        ["Turn on Purview pay-as-you-go billing", "Global Administrator, plus access to the Azure subscription and resource group", "Before Session 2"],
        ["Block or unblock the agent in the Microsoft 365 admin center", "AI Administrator or Global Administrator", "Validation (optional block)"],
        ["Create the sensitive information type and the DLP policy", "Compliance Administrator or Global Administrator", "07, 08"],
        ["Read prompt and response text in Activity explorer", "Member of the Purview role group **Data Security AI Content Viewers**. Global Administrator isn't enough.", "10, Checkpoints 2 and 3"],
        ["Run advanced hunting queries in Defender", "Security Reader or higher", "Checkpoint 2"],
        ["Search the Purview audit log", "Audit Logs or View-Only Audit Logs role, for example through the Audit Reader role group", "Checkpoint 2"],
        ["Read agent objects, permissions and sign-in logs", "Directory Readers for `a365 query-entra`; Reports Reader or Security Reader for the sign-in logs", "Checkpoints 1 and 2"],
        ["Create Conditional Access policies", "Conditional Access Administrator", "11 (optional)"],
        ["Use the agent as a signed-in user", "Standard user with the license (Alice)", "09"],
      ],
      [3200, 4238, 2200],
    ),

    H2("Workstation"),
    ...bullets([
      "Windows 10 or 11, or Windows Server 2022 or later, with winget and 16 GB of memory.",
      "About 5 GB of free disk for the local model. With `setup.ps1 -SkipOllama`, use GitHub Models instead and skip the download.",
      "Outbound HTTPS to Microsoft services, the public weather and geocoding APIs, GitHub and the package sources.",
      "On a VM, run the browser on the VM itself: the sign-in redirects go to `localhost`.",
    ]),

    H2("Tools"),
    P("`setup.ps1` installs the runtime pieces. The registration tools come from winget, the .NET tool feed and npm:", { keepNext: true }),
    ...table(
      ["Tool", "Install", "Check"],
      [
        ["PowerShell 7", "`winget install Microsoft.PowerShell`", "`pwsh --version`"],
        ["Git", "`winget install Git.Git`", "`git --version`"],
        ["Python 3.12, Ollama with `qwen2.5:7b`, Jaeger and Microsoft's Agent 365 skills", "`.\\scripts\\setup.ps1` (Activity 01)", "Ends with `Setup complete.`"],
        ["Azure CLI", "`winget install Microsoft.AzureCLI`", "`az version`"],
        [".NET 8 SDK or later and the Agent 365 CLI", "`winget install Microsoft.DotNet.SDK.8`\n`dotnet tool install --global`\n`Microsoft.Agents.A365.DevTools.Cli`", "`a365 --version`"],
        ["GitHub CLI with `gh skill` (preview)", "`winget install GitHub.cli`, then `gh auth login`", "`gh skill --help`\n`gh auth status`"],
        ["Node.js and GitHub Copilot CLI (needs a GitHub Copilot license)", "`winget install OpenJS.NodeJS.LTS`\n`npm install -g @github/copilot`", "`copilot --version`"],
        ["ExchangeOnlineManagement module", "`Install-Module ExchangeOnlineManagement -Scope CurrentUser`", "Used in Activities 07, 08 and 10"],
        ["Microsoft.Graph.Authentication module", "`Install-Module Microsoft.Graph.Authentication -Scope CurrentUser`", "Only for `Configure-Entra.ps1` without `-UseAzCli`, and the registry read in Checkpoint 1"],
      ],
      [2600, 3800, 3238],
    ),
    P("The Agent 365 skills also run in VS Code agent mode or Claude Code. Activity 04 notes the differences."),

    H2("People"),
    ...table(
      ["Person", "Account", "Role in the lab"],
      [
        ["Lab administrator", "A dedicated test admin, for example `admin@contoso.onmicrosoft.com`", "Holds the roles above. Runs Activities 03–08 and 10."],
        ["Alice, the allowed user", "Standard user with the license", "Uses DemoAgent2 and DemoAgent3. Her turns are the evidence in Validation."],
        ["Bob, the blocked user (optional)", "Standard user", "Only for the Conditional Access design in Activity 11."],
        ["Facilitator", "None in the tenant", "Explains each step, guides the sequence and records the evidence. Doesn't perform privileged actions."],
        ["Customer approver", "None needed", "Approves the consent, the DLP policy and any Conditional Access policy, and signs off the Lab Record."],
      ],
      [2400, 3200, 4038],
    ),

    H2("Permitted lab boundary"),
    ...bullets([
      "Use a dedicated test tenant, or a test scope that the customer approves. Don't use production users or groups.",
      "Use only the synthetic prompts in this manual: weather and geocoding for public places. Don't type customer data into the agent.",
      "Keep the agents on `localhost`. Don't expose ports 8000–8002 or 16686 to a network.",
      "Use the demo client secrets only for this lab. They expire after 30 days. Production agents use certificates or managed identities.",
      "Apply the DLP policy to DemoAgent3's agent identity only, and don't change existing DLP policies.",
      "Start any Conditional Access policy in report-only mode, scoped to a test group, with emergency access accounts excluded.",
    ]),

    H2("Prepare your Lab Record"),
    P("Copy Appendix A into the customer's evidence folder before Session 1 and fill it in as you go. Validation compares the portal records with the IDs you record here."),
    callout("Identity discipline", "Label every ID you record: the blueprint ID, each agent identity's app ID, each registry ID and the web client ID. They're different objects, even when two values match. For example, the registry ID that `New-AgentInstance.ps1` creates equals the agent identity ID."),

    H2("Portal starting points"),
    ...table(
      ["Portal", "Address", "Used in"],
      [
        ["Microsoft Entra admin center", "`https://entra.microsoft.com`", "Activities 04–06 and 11, Checkpoints 1 and 2"],
        ["Microsoft 365 admin center", "`https://admin.cloud.microsoft`", "Checkpoints 1 and 2, optional block"],
        ["Microsoft Defender portal", "`https://security.microsoft.com`", "Checkpoints 2 and 3"],
        ["Microsoft Purview portal", "`https://purview.microsoft.com`", "Activities 07 and 10, Checkpoints 2 and 3"],
        ["Agent UIs", "`http://localhost:8000`, `:8001`, `:8002`", "Activities 02 and 09, Checkpoints 2 and 3"],
        ["Jaeger", "`http://localhost:16686`", "Activity 02, Checkpoints 2 and 3"],
      ],
      [2600, 3200, 3838],
      { keep: true },
    ),
  ];
}

module.exports = { requirements };
