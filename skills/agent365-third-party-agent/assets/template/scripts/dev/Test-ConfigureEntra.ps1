#Requires -Version 7.0
<#
.SYNOPSIS
  Offline test of scripts\Configure-Entra.ps1 (and the Sync-AgentPermissions.ps1 call it makes) against a FAKE
  tenant. No sign-in, no network, no a365 CLI: az, a365, Connect-MgGraph, Invoke-MgGraphRequest and
  Invoke-RestMethod are replaced by in-process stubs backed by an in-memory Microsoft Graph.

.DESCRIPTION
  Each scenario runs in its own folder under %TEMP%. The real .env*, a365.config.json and
  a365.generated.config.json in the repo root are hashed before and after and must be unchanged.

    A   a365.config.json present (manual CLI path), Connect-MgGraph path, blueprint without a user scope,
        unreadable DPAPI secret -> reuses the secret `a365 setup all` wrote to .env (CONNECTIONS__...)
    B   config-free (Microsoft's Agent 365 skill), -UseAzCli, DPAPI-protected secret, no .env
    B2  re-run of B: idempotent (no POSTs, no new secrets, web app refreshed once)
    C   config-free, -AgentName override, agent ID discovered via Graph, stale .env from another blueprint
    D   -WhatIf: GET requests only, `a365 ... --dry-run`, no .env written, fake tenant unchanged
    E   -IdsOnly: no Graph or CLI calls, only the three IDs written to .env

  The fake Graph rejects what the real one would: unsupported $filter properties, non-GUID values in
  appId/clientId/resourceId filters, duplicate grants and role assignments, and missing bearer tokens or JSON
  content types. It also rejects what a correct run never sends: placeholders such as "(not created in -WhatIf)"
  and a second "<name>-WebClient" app.

.EXAMPLE
  pwsh -NoProfile -File scripts\dev\Test-ConfigureEntra.ps1
.EXAMPLE
  pwsh -NoProfile -File scripts\dev\Test-ConfigureEntra.ps1 -Scenario C -ShowOutput
#>
param(
    [ValidateSet("A", "B", "B2", "C", "D", "E")][string[]]$Scenario,
    [switch]$ShowOutput,
    [switch]$KeepTemp
)
if ($MyInvocation.InvocationName -eq '.') { throw "Run this script, don't dot-source it: its stubs shadow az, Invoke-RestMethod and Import-Module." }
$ErrorActionPreference = "Stop"
if (-not $IsWindows) { throw "Windows only: Configure-Entra.ps1 decrypts the a365 CLI's DPAPI-protected secret." }

# The stubs run INSIDE Configure-Entra.ps1 / Sync-AgentPermissions.ps1 and reach harness state through PowerShell's
# dynamic scoping. Every harness name is therefore prefixed (Harness*, Fz/Fl/Fm/Fr/Fg/Fw/Fx/Ff/Fs/Fo...) so it can't
# collide with a variable or function of the scripts under test.
function New-HarnessGuid([string]$Seed) {
    [guid]::new([System.Security.Cryptography.MD5]::HashData([Text.Encoding]::UTF8.GetBytes($Seed))).ToString()
}
function Protect-HarnessSecret([string]$Plain) {
    Add-Type -AssemblyName System.Security
    [Convert]::ToBase64String([System.Security.Cryptography.ProtectedData]::Protect(
        [Text.Encoding]::UTF8.GetBytes($Plain), $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser))
}

$HarnessRepo        = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$HarnessConfigure   = Join-Path $HarnessRepo "scripts\Configure-Entra.ps1"
$HarnessTenantId    = "11111111-0000-4000-8000-000000000001"
$HarnessBlueprintId = "22222222-0000-4000-8000-000000000002"
$HarnessAgentId     = "33333333-0000-4000-8000-000000000003"
$HarnessStaleTenant = "66666666-0000-4000-8000-000000000006"
$HarnessStaleAgent  = "77777777-0000-4000-8000-000000000007"
$HarnessStaleWeb    = "88888888-0000-4000-8000-000000000008"
$HarnessStaleBp     = "99999999-0000-4000-8000-000000000009"
$HarnessGraphApp    = "00000003-0000-0000-c000-000000000000"
$HarnessObsApp      = "9b975845-388f-4429-889e-eab1ef63949c"
$HarnessPpApp       = "8578e004-a5c6-46e7-913e-12f58912df43"
$HarnessName        = "Harness-Agent"
$HarnessToken       = "FAKE-AZ-TOKEN"
$HarnessBearer      = ("Bearer", $HarnessToken) -join ' '
$HarnessGarbageSecret = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("not-dpapi-data"))
$HarnessPurviewScopes = @("Content.Process.User", "ContentActivity.Write", "ProtectionScopes.Compute.User")
$HarnessWebGraphScopeIds = @("37f7f235-527c-4136-accd-4a02d197296e", "14dad69e-099b-42c9-810b-d002981feec1",
                             "7427e0e9-2fba-42fe-b0c0-848c9e6a8182", "e1fe6dd8-ba31-4d61-89e7-88639da4683d")
$HarnessExpectedCli = [ordered]@{   # a365 setup permissions custom, in this order
    $HarnessGraphApp = ($HarnessPurviewScopes -join ",")
    $HarnessObsApp   = "Agent365.Observability.OtelWrite"
    $HarnessPpApp    = "Connectivity.Connections.Read"
}
$HarnessRoleInherit = New-HarnessGuid "role:inheritable"
$HarnessRoleBlocked = New-HarnessGuid "role:not-inheritable"
$HarnessFilterable = @{   # $filter properties the real endpoints accept (oauth2PermissionGrants: no consentType)
    oauth2PermissionGrants = @("clientId", "resourceId", "principalId")
    servicePrincipals      = @("appId", "displayName")
    applications           = @("appId", "displayName")
    agentIdentity          = @("agentIdentityBlueprintId")
}
$HarnessGuidProps = @("appId", "clientId", "resourceId", "principalId", "agentIdentityBlueprintId")
$HarnessResults = [System.Collections.Generic.List[object]]::new()
$HarnessTemp = Join-Path ([IO.Path]::GetTempPath()) ("a365-harness-" + [guid]::NewGuid().ToString("N").Substring(0, 8))

# ── Fake tenant: the state `a365 setup all` + `setup permissions custom` leave behind ─────────────────────────
function New-HarnessTenant([switch]$NoScope) {
    $NtState = @{ Seq = 0 }
    foreach ($NtList in "Apps", "Sps", "Grants", "Roles", "Inheritable", "Passwords", "Calls", "Cli", "Az", "MgConnect", "BadAuth", "BadRequests") {
        $NtState[$NtList] = [System.Collections.Generic.List[object]]::new()
    }
    $NtUris = @()
    $NtScopes = @()
    if (-not $NoScope) {
        $NtUris = @("api://$HarnessBlueprintId")
        $NtScopes = @([pscustomobject]@{
            adminConsentDescription = "Access $HarnessName"; adminConsentDisplayName = "Access $HarnessName"
            id = (New-HarnessGuid "scope:$HarnessBlueprintId"); isEnabled = $true; type = "User"; value = "access_agent_as_user"
        })
    }
    $NtState.Apps.Add([pscustomobject]@{
        id = (New-HarnessGuid "app:$HarnessBlueprintId"); appId = $HarnessBlueprintId; displayName = "$HarnessName Blueprint"
        identifierUris = $NtUris; api = [pscustomobject]@{ oauth2PermissionScopes = $NtScopes }
    })
    $NtSpNames = [ordered]@{
        $HarnessBlueprintId = "$HarnessName Blueprint"
        $HarnessAgentId     = "$HarnessName Identity"
        $HarnessGraphApp    = "Microsoft Graph"
        $HarnessObsApp      = "Agent 365 Observability"
        $HarnessPpApp       = "Power Platform API"
    }
    foreach ($NtAppId in $NtSpNames.Keys) {
        $NtSp = [pscustomobject]@{ id = (New-HarnessGuid "sp:$NtAppId"); appId = $NtAppId; displayName = $NtSpNames[$NtAppId] }
        if ($NtAppId -eq $HarnessAgentId) { $NtSp | Add-Member -NotePropertyName agentIdentityBlueprintId -NotePropertyValue $HarnessBlueprintId }
        $NtState.Sps.Add($NtSp)
    }
    $NtAdmin = New-HarnessGuid "user:admin"
    $NtBpSp = New-HarnessGuid "sp:$HarnessBlueprintId"
    $NtAgentSp = New-HarnessGuid "sp:$HarnessAgentId"
    $NtGraphSp = New-HarnessGuid "sp:$HarnessGraphApp"
    $NtObsSp = New-HarnessGuid "sp:$HarnessObsApp"
    $NtPpSp = New-HarnessGuid "sp:$HarnessPpApp"
    $NtSeed = @(   # client, resource, consentType, principalId, scope
        , @($NtBpSp, $NtGraphSp, "AllPrincipals", $null, "User.Read Content.Process.User ContentActivity.Write ProtectionScopes.Compute.User")
        , @($NtBpSp, $NtObsSp, "AllPrincipals", $null, "Agent365.Observability.OtelWrite")
        , @($NtBpSp, $NtPpSp, "AllPrincipals", $null, "Connectivity.Connections.Read")
        , @($NtBpSp, $NtGraphSp, "Principal", $NtAdmin, "Mail.Read")                          # admin's own consent
        , @($NtAgentSp, $NtObsSp, "Principal", $NtAdmin, "Agent365.Observability.OtelWrite")  # what --authmode obo leaves
    )
    foreach ($NtG in $NtSeed) {
        $NtState.Grants.Add([pscustomobject]@{
            id = (New-HarnessGuid "grant:$($NtG -join '|')"); clientId = $NtG[0]; resourceId = $NtG[1]
            consentType = $NtG[2]; principalId = $NtG[3]; scope = $NtG[4]
        })
    }
    $NtState.Inheritable.Add([pscustomobject]@{ BlueprintAppId = $HarnessBlueprintId; Entry = [pscustomobject]@{
        resourceAppId     = $HarnessGraphApp
        inheritableScopes = [pscustomobject]@{ kind = "enumerated"; scopes = $HarnessPurviewScopes }
        inheritableRoles  = [pscustomobject]@{ kind = "enumerated"; roles = @($HarnessRoleInherit) } } })
    $NtState.Inheritable.Add([pscustomobject]@{ BlueprintAppId = $HarnessBlueprintId; Entry = [pscustomobject]@{
        resourceAppId     = $HarnessObsApp
        inheritableScopes = [pscustomobject]@{ kind = "enumerated"; scopes = @("Agent365.Observability.OtelWrite") } } })
    $NtState.Inheritable.Add([pscustomobject]@{ BlueprintAppId = $HarnessBlueprintId; Entry = [pscustomobject]@{
        resourceAppId     = $HarnessPpApp
        inheritableScopes = [pscustomobject]@{ kind = "enumerated"; scopes = @("Connectivity.Connections.Read") } } })
    $NtState.Roles.Add([pscustomobject]@{ id = (New-HarnessGuid "ra:bp-graph"); principalId = $NtBpSp; resourceId = $NtGraphSp; appRoleId = $HarnessRoleInherit })
    $NtState.Roles.Add([pscustomobject]@{ id = (New-HarnessGuid "ra:bp-obs"); principalId = $NtBpSp; resourceId = $NtObsSp; appRoleId = $HarnessRoleBlocked })
    $NtState
}

# ── Stubs ─────────────────────────────────────────────────────────────────────────────────────────────────────
function az {
    $FzLine = @($args | ForEach-Object { "$_" }) -join " "
    $HarnessState.Az.Add($FzLine)
    if ($FzLine -ceq "account show --query tenantId -o tsv") { return $HarnessTenantId }
    if ($FzLine -ceq "account show") {
        return (ConvertTo-Json -Compress -InputObject @{ tenantId = $HarnessTenantId; user = @{ name = "admin@harness.example"; type = "user" } })
    }
    if ($FzLine -ceq "account get-access-token --resource https://graph.microsoft.com --query accessToken -o tsv") { return $HarnessToken }
    if ($FzLine -ceq "account get-access-token --resource-type ms-graph --query accessToken -o tsv") { return $HarnessToken }
    throw "UNEXPECTED az CALL: az $FzLine"
}

# Mirrors the real CLI's contract: runs from the folder holding a365.generated.config.json; without
# a365.config.json (Microsoft's skill, config-free) it needs --agent-name. Exit code + "Verified:" line on success.
function a365 {
    $FlArgs = @($args | ForEach-Object { "$_" })
    $FlLine = $FlArgs -join " "
    $FlCwd = (Get-Location).Path
    $HarnessState.Cli.Add([pscustomobject]@{ Line = $FlLine; Cwd = $FlCwd })
    $global:LASTEXITCODE = 1
    $FlVerb = @($FlArgs | Select-Object -First 3) -join " "
    if ($FlVerb -cne "setup permissions custom") { return "ERROR: unexpected command: a365 $FlLine" }
    if (-not (Test-Path -LiteralPath (Join-Path $FlCwd "a365.generated.config.json"))) { return "ERROR: a365.generated.config.json not found in $FlCwd" }
    $FlKnown = @("--resource-app-id", "--scopes", "--agent-name", "--tenant-id")
    $FlOpt = @{}
    $FlDry = $false
    for ($FlI = 3; $FlI -lt $FlArgs.Count; $FlI++) {
        $FlA = $FlArgs[$FlI]
        if ($FlA -ceq "--dry-run") { $FlDry = $true }
        elseif (($FlKnown -ccontains $FlA) -and ($FlI + 1 -lt $FlArgs.Count)) { $FlOpt[$FlA] = $FlArgs[$FlI + 1]; $FlI++ }
        else { return "ERROR: unexpected argument '$FlA'" }
    }
    $FlConfigFree = -not (Test-Path -LiteralPath (Join-Path $FlCwd "a365.config.json"))
    if ($FlConfigFree -and -not $FlOpt["--agent-name"]) { return "ERROR: a365.config.json not found. Pass --agent-name to use a365.generated.config.json." }
    if ($FlOpt["--tenant-id"] -and $FlOpt["--tenant-id"] -cne $HarnessTenantId) { return "ERROR: --tenant-id $($FlOpt['--tenant-id']) is not the signed-in tenant" }
    if ("$($FlOpt['--resource-app-id'])" -notmatch '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$') { return "ERROR: --resource-app-id must be a GUID" }
    if (-not $FlOpt["--scopes"]) { return "ERROR: --scopes is required" }
    $FlCount = @($FlOpt["--scopes"] -split ",").Count
    $global:LASTEXITCODE = 0
    if ($FlDry) { return "DRY RUN: would configure $FlCount inheritable permission(s) for $($FlOpt['--resource-app-id'])" }
    "Configuring inheritable permissions for $($FlOpt['--resource-app-id'])"
    "Verified: $FlCount inheritable permissions correctly configured"
}

function Connect-MgGraph {
    param([string]$TenantId, [switch]$NoWelcome, [string[]]$Scopes)
    $HarnessState.MgConnect.Add([pscustomobject]@{ TenantId = $TenantId; Scopes = @($Scopes) })
}

function Import-Module {
    if ($args.Count -eq 1 -and "$($args[0])" -ceq "Microsoft.Graph.Authentication") { return }
    Microsoft.PowerShell.Core\Import-Module @args
}

function Invoke-MgGraphRequest {
    [CmdletBinding()]
    param([string]$Method, [string]$Uri, [hashtable]$Headers, $Body, [string]$ContentType, [string]$OutputType)
    if ($HarnessState.MgConnect.Count -eq 0) { $HarnessState.BadRequests.Add("Invoke-MgGraphRequest before Connect-MgGraph: $Method $Uri") }
    if ($OutputType -cne "PSObject") { $HarnessState.BadRequests.Add("Invoke-MgGraphRequest without -OutputType PSObject: $Method $Uri") }
    if ($null -ne $Body -and "$ContentType" -notmatch '^application/json') { $HarnessState.BadRequests.Add("Mg body without a JSON content type: $Method $Uri") }
    Invoke-FakeGraph "Mg" $Method $Uri $Body
}

function Invoke-RestMethod {
    [CmdletBinding()]
    param([string]$Method, [string]$Uri, [hashtable]$Headers, $Body, [string]$ContentType)
    $FrAuth = $null
    $FrType = $ContentType
    if ($Headers) {
        $FrAuth = $Headers["Authorization"]
        if (-not $FrType) { $FrType = $Headers["Content-Type"] }
    }
    if ("$FrAuth" -cne $HarnessBearer) { $HarnessState.BadAuth.Add("$Method $Uri") }
    if ($null -ne $Body -and "$FrType" -notmatch '^application/json') { $HarnessState.BadRequests.Add("REST body without a JSON content type: $Method $Uri") }
    Invoke-FakeGraph "Rest" $Method $Uri $Body
}

# ── Fake Microsoft Graph ──────────────────────────────────────────────────────────────────────────────────────
function Find-FakeOne($FoItems, [string]$FoProp, [string]$FoValue) {
    foreach ($FoItem in $FoItems) { if ("$($FoItem.$FoProp)" -eq $FoValue) { return $FoItem } }
    return $null
}
function ConvertTo-FakeWire($FwObject, [string]$FwSelect) {   # exact $select projection + a JSON round trip
    $FwOut = $FwObject
    if ($FwSelect) {
        $FwOut = [ordered]@{}
        foreach ($FwProp in ($FwSelect -split ",")) { $FwOut[$FwProp.Trim()] = $FwObject.($FwProp.Trim()) }
    }
    ConvertTo-Json -InputObject $FwOut -Depth 12 | ConvertFrom-Json
}
function New-FakeList($FxItems, [string]$FxSelect) {
    $FxValue = [System.Collections.Generic.List[object]]::new()
    foreach ($FxItem in @($FxItems)) { if ($null -ne $FxItem) { $FxValue.Add((ConvertTo-FakeWire $FxItem $FxSelect)) } }
    ConvertTo-Json -InputObject @{ value = $FxValue } -Depth 12 | ConvertFrom-Json
}
function Get-FakeFilter([string]$FfCollection, [string]$FfFilter) {
    if (-not $FfFilter) { return }
    foreach ($FfPart in ($FfFilter -split ' and ')) {
        $FfM = [regex]::Match($FfPart.Trim(), '^(\w+) eq ''([^'']*)''$')
        if (-not $FfM.Success) { throw "Request_UnsupportedQuery: unsupported filter clause '$FfPart'" }
        $FfProp = $FfM.Groups[1].Value
        $FfValue = $FfM.Groups[2].Value
        if ($HarnessFilterable[$FfCollection] -cnotcontains $FfProp) { throw "Request_UnsupportedQuery: '$FfProp' is not filterable on $FfCollection" }
        if (($HarnessGuidProps -ccontains $FfProp) -and $FfValue -notmatch '^[0-9a-fA-F]{8}-([0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$') {
            throw "BadRequest: '$FfValue' is not a valid GUID for $FfProp"
        }
        [pscustomobject]@{ Prop = $FfProp; Value = $FfValue }
    }
}
function Select-FakeItems($FsItems, $FsClauses) {
    foreach ($FsItem in $FsItems) {
        $FsOk = $true
        foreach ($FsClause in @($FsClauses)) {
            if ($null -eq $FsClause) { continue }
            if ("$($FsItem.($FsClause.Prop))" -ne $FsClause.Value) { $FsOk = $false }
        }
        if ($FsOk) { $FsItem }
    }
}

function Invoke-FakeGraph([string]$FgVia, [string]$FgMethod, [string]$FgUri, $FgBody) {
    $FgMethod = $FgMethod.ToUpperInvariant()
    $FgBodyText = ""
    if ($null -ne $FgBody) { $FgBodyText = "$FgBody" }
    $FgCall = [pscustomobject]@{ Via = $FgVia; Method = $FgMethod; Uri = $FgUri; Version = ""; Path = ""; Body = $FgBodyText }
    $HarnessState.Calls.Add($FgCall)
    foreach ($FgText in @($FgUri, $FgBodyText)) {
        if ($FgText -match '[<>]|\\u003[ceCE]|not created|generated at run time') { throw "PLACEHOLDER SENT TO GRAPH: $FgMethod $FgUri $FgBodyText" }
    }
    $FgUrl = [regex]::Match($FgUri, '^https://graph\.microsoft\.com/(v1\.0|beta)/([^?]+)(?:\?(.*))?$')
    if (-not $FgUrl.Success) { throw "NOT A GRAPH URL (empty or shadowed variable?): '$FgUri'" }
    $FgVer = $FgUrl.Groups[1].Value
    $FgPath = $FgUrl.Groups[2].Value
    $FgCall.Version = $FgVer
    $FgCall.Path = $FgPath
    $FgFilter = ""
    $FgSelect = ""
    if ($FgUrl.Groups[3].Success) {
        foreach ($FgOpt in ($FgUrl.Groups[3].Value -split '&')) {
            $FgKv = [regex]::Match($FgOpt, '^\$(filter|select)=(.+)$')
            if (-not $FgKv.Success) { throw "Request_UnsupportedQuery: '$FgOpt' in $FgUri" }
            if ($FgKv.Groups[1].Value -ceq "filter") { $FgFilter = $FgKv.Groups[2].Value } else { $FgSelect = $FgKv.Groups[2].Value }
        }
    }
    $FgData = $null
    if ($FgBodyText) { $FgData = $FgBodyText | ConvertFrom-Json }
    $FgKey = "$FgMethod $FgVer/$FgPath"

    if ($FgKey -ceq "GET beta/servicePrincipals/microsoft.graph.agentIdentity") {
        $FgAgents = @($HarnessState.Sps | Where-Object { $_.agentIdentityBlueprintId })
        return New-FakeList @(Select-FakeItems $FgAgents @(Get-FakeFilter "agentIdentity" $FgFilter)) $FgSelect
    }
    $FgM = [regex]::Match($FgKey, '^GET v1\.0/applications\(appId=''([^'']+)''\)$')
    if ($FgM.Success) {
        if ($FgFilter) { throw "Request_UnsupportedQuery: `$filter on a single entity: $FgUri" }
        $FgApp = Find-FakeOne $HarnessState.Apps "appId" $FgM.Groups[1].Value
        if (-not $FgApp) { throw "Request_ResourceNotFound (404): no application with appId '$($FgM.Groups[1].Value)'" }
        return ConvertTo-FakeWire $FgApp $FgSelect
    }
    $FgM = [regex]::Match($FgKey, '^GET beta/applications/microsoft\.graph\.agentIdentityBlueprint\(appId=''([^'']+)''\)/inheritablePermissions$')
    if ($FgM.Success) {
        $FgBpAppId = $FgM.Groups[1].Value
        return New-FakeList @($HarnessState.Inheritable | Where-Object { $_.BlueprintAppId -eq $FgBpAppId } | ForEach-Object { $_.Entry }) ""
    }
    $FgM = [regex]::Match($FgKey, '^POST v1\.0/applications/([^/]+)/addPassword$')
    if ($FgM.Success) {
        $FgApp = Find-FakeOne $HarnessState.Apps "id" $FgM.Groups[1].Value
        if (-not $FgApp) { throw "Request_ResourceNotFound (404): application object $($FgM.Groups[1].Value)" }
        if (-not $FgData.passwordCredential.displayName) { throw "BadRequest: passwordCredential.displayName missing" }
        $HarnessState.Seq += 1
        $FgSecret = "FAKE-MINTED-SECRET-$($HarnessState.Seq)"
        $HarnessState.Passwords.Add([pscustomobject]@{ AppId = $FgApp.appId; Secret = $FgSecret })
        return ConvertTo-FakeWire ([pscustomobject]@{ keyId = (New-HarnessGuid "key:$FgSecret"); displayName = $FgData.passwordCredential.displayName; secretText = $FgSecret }) ""
    }
    $FgM = [regex]::Match($FgKey, '^PATCH v1\.0/applications/([^/()]+)$')
    if ($FgM.Success) {
        $FgApp = Find-FakeOne $HarnessState.Apps "id" $FgM.Groups[1].Value
        if (-not $FgApp) { throw "Request_ResourceNotFound (404): application object $($FgM.Groups[1].Value)" }
        foreach ($FgProp in $FgData.PSObject.Properties) { $FgApp | Add-Member -NotePropertyName $FgProp.Name -NotePropertyValue $FgProp.Value -Force }
        return
    }
    if ($FgKey -ceq "GET v1.0/applications") {
        return New-FakeList @(Select-FakeItems $HarnessState.Apps @(Get-FakeFilter "applications" $FgFilter)) $FgSelect
    }
    if ($FgKey -ceq "POST v1.0/applications") {
        if (-not $FgData.displayName) { throw "BadRequest: displayName missing" }
        if (Find-FakeOne $HarnessState.Apps "displayName" $FgData.displayName) { throw "HARNESS: a second '$($FgData.displayName)' app - a re-run must reuse the existing one" }
        $FgApp = [pscustomobject]@{ id = (New-HarnessGuid "app:$($FgData.displayName)"); appId = (New-HarnessGuid "appId:$($FgData.displayName)") }
        foreach ($FgProp in $FgData.PSObject.Properties) { $FgApp | Add-Member -NotePropertyName $FgProp.Name -NotePropertyValue $FgProp.Value -Force }
        $HarnessState.Apps.Add($FgApp)
        return ConvertTo-FakeWire $FgApp ""
    }
    if ($FgKey -ceq "GET v1.0/servicePrincipals") {
        return New-FakeList @(Select-FakeItems $HarnessState.Sps @(Get-FakeFilter "servicePrincipals" $FgFilter)) $FgSelect
    }
    if ($FgKey -ceq "POST v1.0/servicePrincipals") {
        $FgApp = Find-FakeOne $HarnessState.Apps "appId" "$($FgData.appId)"
        if (-not $FgApp) { throw "Request_ResourceNotFound: no application with appId '$($FgData.appId)'" }
        if (Find-FakeOne $HarnessState.Sps "appId" $FgApp.appId) { throw "Request_MultipleObjectsWithSameKeyValue: service principal for $($FgApp.appId) already exists" }
        $FgSp = [pscustomobject]@{ id = (New-HarnessGuid "sp:$($FgApp.appId)"); appId = $FgApp.appId; displayName = $FgApp.displayName }
        $HarnessState.Sps.Add($FgSp)
        return ConvertTo-FakeWire $FgSp ""
    }
    $FgM = [regex]::Match($FgKey, '^(GET|POST) v1\.0/servicePrincipals/([^/]+)/appRoleAssignments$')
    if ($FgM.Success) {
        $FgSpId = $FgM.Groups[2].Value
        if (-not (Find-FakeOne $HarnessState.Sps "id" $FgSpId)) { throw "Request_ResourceNotFound (404): servicePrincipal $FgSpId" }
        if ($FgFilter) { throw "HARNESS: `$filter not expected on appRoleAssignments" }
        if ($FgMethod -ceq "GET") { return New-FakeList @($HarnessState.Roles | Where-Object { $_.principalId -eq $FgSpId }) $FgSelect }
        if ("$($FgData.principalId)" -ne $FgSpId) { throw "BadRequest: principalId must be the service principal in the URL" }
        if (-not (Find-FakeOne $HarnessState.Sps "id" "$($FgData.resourceId)")) { throw "BadRequest: resource service principal '$($FgData.resourceId)' not found" }
        $FgDup = @($HarnessState.Roles | Where-Object { $_.principalId -eq $FgSpId -and $_.resourceId -eq $FgData.resourceId -and $_.appRoleId -eq $FgData.appRoleId })
        if ($FgDup.Count) { throw "Request_BadRequest: Permission being assigned already exists on the object" }
        $FgRole = [pscustomobject]@{
            id = (New-HarnessGuid "ra:$FgSpId|$($FgData.resourceId)|$($FgData.appRoleId)"); principalId = $FgSpId
            resourceId = "$($FgData.resourceId)"; appRoleId = "$($FgData.appRoleId)"
        }
        $HarnessState.Roles.Add($FgRole)
        return ConvertTo-FakeWire $FgRole ""
    }
    $FgM = [regex]::Match($FgKey, '^GET v1\.0/servicePrincipals/([^/]+)$')
    if ($FgM.Success) {
        if ($FgFilter) { throw "Request_UnsupportedQuery: `$filter on a single entity: $FgUri" }
        $FgSp = Find-FakeOne $HarnessState.Sps "id" $FgM.Groups[1].Value
        if (-not $FgSp) { throw "Request_ResourceNotFound (404): servicePrincipal $($FgM.Groups[1].Value)" }
        return ConvertTo-FakeWire $FgSp $FgSelect
    }
    if ($FgKey -ceq "GET v1.0/oauth2PermissionGrants") {
        return New-FakeList @(Select-FakeItems $HarnessState.Grants @(Get-FakeFilter "oauth2PermissionGrants" $FgFilter)) $FgSelect
    }
    if ($FgKey -ceq "POST v1.0/oauth2PermissionGrants") {
        if (@("AllPrincipals", "Principal") -cnotcontains "$($FgData.consentType)") { throw "BadRequest: consentType '$($FgData.consentType)'" }
        if ((("$($FgData.consentType)" -ceq "Principal") -ne [bool]$FgData.principalId)) { throw "BadRequest: principalId is required for Principal grants and not allowed for AllPrincipals" }
        foreach ($FgSide in "clientId", "resourceId") {
            if (-not (Find-FakeOne $HarnessState.Sps "id" "$($FgData.$FgSide)")) { throw "BadRequest: $FgSide '$($FgData.$FgSide)' is not a service principal" }
        }
        if (-not "$($FgData.scope)".Trim()) { throw "BadRequest: empty scope" }
        $FgDup = @($HarnessState.Grants | Where-Object {
            $_.clientId -eq $FgData.clientId -and $_.resourceId -eq $FgData.resourceId -and $_.consentType -ceq $FgData.consentType -and "$($_.principalId)" -eq "$($FgData.principalId)" })
        if ($FgDup.Count) { throw "Request_MultipleObjectsWithSameKeyValue (409): a grant already exists for this client, resource and consentType" }
        $HarnessState.Seq += 1
        $FgGrant = [pscustomobject]@{
            id = "grant-$($HarnessState.Seq)"; clientId = "$($FgData.clientId)"; resourceId = "$($FgData.resourceId)"
            consentType = "$($FgData.consentType)"; principalId = $FgData.principalId; scope = "$($FgData.scope)"
        }
        $HarnessState.Grants.Add($FgGrant)
        return ConvertTo-FakeWire $FgGrant ""
    }
    $FgM = [regex]::Match($FgKey, '^PATCH v1\.0/oauth2PermissionGrants/([^/]+)$')
    if ($FgM.Success) {
        $FgGrant = Find-FakeOne $HarnessState.Grants "id" $FgM.Groups[1].Value
        if (-not $FgGrant) { throw "Request_ResourceNotFound (404): oauth2PermissionGrant $($FgM.Groups[1].Value)" }
        if ((@($FgData.PSObject.Properties.Name) -join ",") -cne "scope" -or -not "$($FgData.scope)".Trim()) { throw "BadRequest: only a non-empty scope can be updated" }
        $FgGrant.scope = "$($FgData.scope)"
        return
    }
    throw "UNEXPECTED GRAPH CALL: $FgMethod $FgUri"
}

# ── Scenario plumbing ─────────────────────────────────────────────────────────────────────────────────────────
$HarnessManagedKeys = @("AGENT365_TENANT_ID", "AGENT365_BLUEPRINT_ID", "AGENT365_BLUEPRINT_CLIENT_SECRET", "AGENT365_AGENT_ID",
    "AGENT365_AGENT_NAME", "AGENT365_BLUEPRINT_SCOPE", "WEB_CLIENT_ID", "WEB_CLIENT_SECRET", "WEB_REDIRECT_URI",
    "AUTH_ENABLED", "ENABLE_A365_OBSERVABILITY_EXPORTER")
$HarnessRuns = @{}

function New-HarnessGeneratedConfig([string]$GcDir, [string]$GcSecret, [switch]$NoAgent) {
    $GcAgent = $HarnessAgentId
    if ($NoAgent) { $GcAgent = $null }
    $GcBpObject = New-HarnessGuid "app:$HarnessBlueprintId"
    $GcBpSp = New-HarnessGuid "sp:$HarnessBlueprintId"
    $GcRegistration = New-HarnessGuid "registration:$HarnessAgentId"
    $GcConfig = [ordered]@{   # the keys a real `a365 setup all` writes - note: no tenantId
        managedIdentityPrincipalId = $null; agentBlueprintId = $HarnessBlueprintId; agentInstanceId = $null
        agentRegistrationId = $GcRegistration; agentBlueprintObjectId = $GcBpObject; agentBlueprintServicePrincipalObjectId = $GcBpSp
        agenticAppId = $GcAgent; agenticUserId = $null
        agentBlueprintClientSecret = $GcSecret; agentBlueprintClientSecretProtected = $true
        botId = $null; botMsaAppId = $null; messagingEndpoint = $null; azureOpenAIEndpoint = $null; azureOpenAIApiKey = $null
        resourceConsents = @(); lastUpdated = "2025-01-01T00:00:00Z"; cliVersion = "0.0.0-harness"; completed = $false; completedAt = $null
    }
    ConvertTo-Json -InputObject $GcConfig -Depth 5 | Set-Content -LiteralPath (Join-Path $GcDir "a365.generated.config.json") -Encoding utf8
}

# A scenario folder: a365.generated.config.json (written separately), optionally a365.config.json (manual CLI path) and a
# .env made from the real .env.example plus overrides. No .env at all = what Microsoft's skill leaves behind.
function New-HarnessDir([string]$HdName, [switch]$WithConfig, [hashtable]$HdEnv) {
    $HdDir = Join-Path $HarnessTemp $HdName
    New-Item -ItemType Directory -Path $HdDir -Force | Out-Null
    if ($WithConfig) {
        ConvertTo-Json -InputObject ([ordered]@{ tenantId = $HarnessTenantId; agentIdentityDisplayName = "$HarnessName Identity" }) |
            Set-Content -LiteralPath (Join-Path $HdDir "a365.config.json") -Encoding utf8
    }
    if ($null -ne $HdEnv) {
        $HdLines = [System.Collections.Generic.List[string]]::new()
        $HdLines.AddRange([string[]](Get-Content -LiteralPath (Join-Path $HarnessRepo ".env.example")))
        foreach ($HdKey in $HdEnv.Keys) {
            $HdIdx = -1
            for ($HdI = 0; $HdI -lt $HdLines.Count; $HdI++) { if ($HdLines[$HdI] -match "^\s*$HdKey\s*=") { $HdIdx = $HdI; break } }
            $HdLine = "$HdKey=$($HdEnv[$HdKey])"
            if ($HdIdx -ge 0) { $HdLines[$HdIdx] = $HdLine } else { $HdLines.Add($HdLine) }
        }
        Set-Content -LiteralPath (Join-Path $HdDir ".env") -Value $HdLines -Encoding utf8
    }
    $HdDir
}

function Read-HarnessEnv([string]$ReDir) {
    $ReValues = @{}
    $RePath = Join-Path $ReDir ".env"
    if (Test-Path -LiteralPath $RePath) {
        foreach ($ReLine in (Get-Content -LiteralPath $RePath)) {
            $ReM = [regex]::Match($ReLine, '^\s*([A-Za-z0-9_]+)\s*=(.*)$')
            if ($ReM.Success) { $ReValues[$ReM.Groups[1].Value] = $ReM.Groups[2].Value.Trim() }
        }
    }
    $ReValues
}

# Runs the real Configure-Entra.ps1 against the fake tenant. Captures Write-Host / warnings / errors / exit code.
function Invoke-HarnessScenario([string]$HarnessLabel, $HarnessState, [string]$HarnessDir, [hashtable]$HarnessParams) {
    foreach ($HiList in "Calls", "Cli", "Az", "MgConnect", "BadAuth", "BadRequests") { $HarnessState[$HiList].Clear() }
    $HiSplat = @{ GeneratedConfig = (Join-Path $HarnessDir "a365.generated.config.json"); EnvFile = (Join-Path $HarnessDir ".env") }
    if ($null -ne $HarnessParams) { foreach ($HiKey in @($HarnessParams.Keys)) { $HiSplat[$HiKey] = $HarnessParams[$HiKey] } }
    $HiRun = [pscustomobject]@{
        Lines = [System.Collections.Generic.List[string]]::new(); Warnings = [System.Collections.Generic.List[string]]::new()
        Errors = [System.Collections.Generic.List[string]]::new(); Transcript = [System.Collections.Generic.List[string]]::new()
        Error = $null; ExitCode = $null
    }
    $HarnessRuns[$HarnessLabel] = $HiRun
    $global:LASTEXITCODE = 0
    try {
        & $HarnessConfigure @HiSplat *>&1 | ForEach-Object {
            if ($_ -is [System.Management.Automation.WarningRecord]) { $HiRun.Warnings.Add($_.Message); $HiRun.Transcript.Add("WARNING: $($_.Message)") }
            elseif ($_ -is [System.Management.Automation.ErrorRecord]) { $HiRun.Errors.Add("$_"); $HiRun.Transcript.Add("ERROR: $_") }
            elseif ($_ -is [System.Management.Automation.InformationRecord]) { $HiRun.Lines.Add("$($_.MessageData)"); $HiRun.Transcript.Add("$($_.MessageData)") }
            else { $HiRun.Lines.Add("$_"); $HiRun.Transcript.Add("$_") }
        }
    } catch {
        $HiRun.Error = "$($_.Exception.Message)"
    }
    $HiRun.ExitCode = $global:LASTEXITCODE
    $HiRun
}

function Assert-Harness([string]$AhScenario, [string]$AhCheck, $AhOk, [string]$AhDetail = "") {
    $HarnessResults.Add([pscustomobject]@{ Scenario = $AhScenario; Check = $AhCheck; Ok = [bool]$AhOk; Detail = $AhDetail })
}
function Test-HarnessSet($TsActual, $TsExpected) {   # same members, ignoring order and duplicates (case-sensitive)
    $TsA = @(@($TsActual) | Where-Object { $_ } | ForEach-Object { "$_" } | Sort-Object -CaseSensitive -Unique) -join " "
    $TsE = @(@($TsExpected) | Where-Object { $_ } | ForEach-Object { "$_" } | Sort-Object -CaseSensitive -Unique) -join " "
    ($TsA -ceq $TsE) -and $TsE.Length -gt 0
}
function Get-HarnessSpId($GsState, [string]$GsAppId) { (Find-FakeOne $GsState.Sps "appId" $GsAppId).id }
function Get-HarnessGrants($GgState, [string]$GgClientApp, [string]$GgResourceApp, [string]$GgConsent = "AllPrincipals") {
    $GgClient = Get-HarnessSpId $GgState $GgClientApp
    $GgResource = Get-HarnessSpId $GgState $GgResourceApp
    $GgState.Grants | Where-Object { $_.clientId -eq $GgClient -and $_.resourceId -eq $GgResource -and $_.consentType -ceq $GgConsent }
}
function Get-HarnessSnapshot($SnState) {
    ConvertTo-Json -Compress -Depth 12 -InputObject ([ordered]@{
        Seq = $SnState.Seq; Apps = $SnState.Apps; Sps = $SnState.Sps; Grants = $SnState.Grants
        Roles = $SnState.Roles; Inheritable = $SnState.Inheritable; Passwords = $SnState.Passwords })
}
function Get-HarnessRealFiles {
    @(Get-ChildItem -LiteralPath $HarnessRepo -Force -File | Where-Object { $_.Name -like ".env*" -or $_.Name -like "a365*.json" } |
        Sort-Object Name | ForEach-Object { "$($_.Name)=$((Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash)" }) -join "`n"
}
function Show-HarnessTranscript($StRun) {
    $StLines = @($StRun.Transcript)
    if ($StRun.Error) { $StLines += "EXCEPTION: $($StRun.Error)" }
    if (-not $ShowOutput -and $StLines.Count -gt 40) {
        $StLines = @("... $($StLines.Count - 40) earlier lines (-ShowOutput prints everything)") + @($StLines | Select-Object -Last 40)
    }
    Write-Host "      --- Configure-Entra.ps1 output ---" -ForegroundColor DarkGray
    foreach ($StLine in $StLines) { foreach ($StPart in ("$StLine" -split '\r?\n')) { Write-Host "      | $StPart" -ForegroundColor DarkGray } }
}

function Test-HarnessCli([string]$TcS, $TcState, [string]$TcDir, [bool]$TcConfigFree, [string]$TcName, [bool]$TcDryRun) {
    $TcExpected = @(foreach ($TcApp in $HarnessExpectedCli.Keys) {
        $TcLine = "setup permissions custom --resource-app-id $TcApp --scopes $($HarnessExpectedCli[$TcApp])"
        if ($TcConfigFree) { $TcLine += " --agent-name $TcName --tenant-id $HarnessTenantId" }
        if ($TcDryRun) { $TcLine += " --dry-run" }
        $TcLine
    })
    $TcActual = @($TcState.Cli | ForEach-Object { $_.Line })
    $TcLabel = "a365 setup permissions custom for Graph, Observability, Power Platform"
    if ($TcConfigFree) { $TcLabel += " (config-free: --agent-name $TcName --tenant-id)" }
    if ($TcDryRun) { $TcLabel += " --dry-run" }
    Assert-Harness $TcS $TcLabel (($TcActual -join "`n") -ceq ($TcExpected -join "`n")) ("got: " + ($TcActual -join " || "))
    $TcWrongCwd = @($TcState.Cli | Where-Object { $_.Cwd.TrimEnd('\') -ne $TcDir.TrimEnd('\') })
    Assert-Harness $TcS "a365 runs in the generated config's folder" ($TcActual.Count -gt 0 -and $TcWrongCwd.Count -eq 0) (@($TcWrongCwd | ForEach-Object { $_.Cwd }) -join ", ")
}

# Everything a successful (non-WhatIf) run must leave behind in the tenant, the CLI log and .env
function Test-HarnessFullRun([string]$TfS, $TfState, [string]$TfDir, $TfRun, [hashtable]$TfExpect) {
    Assert-Harness $TfS "completed without an exception" (-not $TfRun.Error) $TfRun.Error
    Assert-Harness $TfS "exit code 0" ($TfRun.ExitCode -eq 0) "exit code $($TfRun.ExitCode)"
    Assert-Harness $TfS "no error records" ($TfRun.Errors.Count -eq 0) ($TfRun.Errors -join "; ")
    Assert-Harness $TfS "prints the next steps" (@($TfRun.Lines | Where-Object { $_ -like "*Next: .\scripts\run.ps1*" }).Count -eq 1) ""

    $TfWebName = "$($TfExpect.Name)-WebClient"
    $TfWebApps = @($TfState.Apps | Where-Object { $_.displayName -ceq $TfWebName })
    Assert-Harness $TfS "exactly one '$TfWebName' app" ($TfWebApps.Count -eq 1) "found $($TfWebApps.Count): $(@($TfState.Apps | ForEach-Object { $_.displayName }) -join ', ')"
    $TfWeb = $TfWebApps | Select-Object -First 1
    $TfBpApp = Find-FakeOne $TfState.Apps "appId" $HarnessBlueprintId
    $TfScope = @($TfBpApp.api.oauth2PermissionScopes | Where-Object { $_.value -ceq "access_agent_as_user" }) | Select-Object -First 1
    $TfScopeOk = (@($TfBpApp.identifierUris) -ccontains "api://$HarnessBlueprintId") -and $null -ne $TfScope -and $TfScope.isEnabled -eq $true -and $TfScope.type -ceq "User"
    Assert-Harness $TfS "blueprint exposes api://<blueprint>/access_agent_as_user" $TfScopeOk (ConvertTo-Json -Compress -Depth 6 -InputObject $TfBpApp)

    $TfEnv = Read-HarnessEnv $TfDir
    $TfWebAppId = $null
    $TfWebSecret = $null
    if ($TfWeb) {
        $TfWebAppId = $TfWeb.appId
        $TfWebSecret = (@($TfState.Passwords | Where-Object { $_.AppId -eq $TfWeb.appId }) | Select-Object -Last 1).Secret
    }
    $TfWant = [ordered]@{
        AGENT365_TENANT_ID = $HarnessTenantId; AGENT365_BLUEPRINT_ID = $HarnessBlueprintId
        AGENT365_BLUEPRINT_CLIENT_SECRET = $TfExpect.BpSecret; AGENT365_AGENT_ID = $HarnessAgentId
        AGENT365_AGENT_NAME = $TfExpect.Name; AGENT365_BLUEPRINT_SCOPE = "api://$HarnessBlueprintId/access_agent_as_user"
        WEB_CLIENT_ID = $TfWebAppId; WEB_CLIENT_SECRET = $TfWebSecret; WEB_REDIRECT_URI = $TfExpect.Redirect
        AUTH_ENABLED = "true"; ENABLE_A365_OBSERVABILITY_EXPORTER = "true"
    }
    foreach ($TfKey in $TfWant.Keys) {
        $TfGot = $TfEnv[$TfKey]
        Assert-Harness $TfS ".env $TfKey" ("$($TfWant[$TfKey])" -ne "" -and $TfGot -ceq "$($TfWant[$TfKey])") "expected '$($TfWant[$TfKey])', got '$TfGot'"
    }

    if ($TfWeb) {
        $TfRedirects = @($TfWeb.web.redirectUris) -join ","
        Assert-Harness $TfS "web app redirect URI" ($TfRedirects -ceq $TfExpect.Redirect) "got '$TfRedirects'"
        $TfRra = @($TfWeb.requiredResourceAccess)
        $TfBpRra = @($TfRra | Where-Object { $_.resourceAppId -eq $HarnessBlueprintId })
        $TfGraphRra = @($TfRra | Where-Object { $_.resourceAppId -eq $HarnessGraphApp })
        $TfNonScope = @($TfRra | ForEach-Object { $_.resourceAccess } | Where-Object { $_.type -cne "Scope" })
        $TfRraOk = $TfRra.Count -eq 2 -and $TfBpRra.Count -eq 1 -and $TfGraphRra.Count -eq 1 -and $TfNonScope.Count -eq 0 -and
            (Test-HarnessSet @($TfBpRra | ForEach-Object { $_.resourceAccess } | ForEach-Object { $_.id }) @($TfScope.id)) -and
            (Test-HarnessSet @($TfGraphRra | ForEach-Object { $_.resourceAccess } | ForEach-Object { $_.id }) $HarnessWebGraphScopeIds)
        Assert-Harness $TfS "web app requests the blueprint scope + openid/profile/offline_access/User.Read" $TfRraOk (ConvertTo-Json -Compress -Depth 6 -InputObject $TfRra)
        Assert-Harness $TfS "web app has one service principal" (@($TfState.Sps | Where-Object { $_.appId -eq $TfWeb.appId }).Count -eq 1) ""
        $TfToBp = @(Get-HarnessGrants $TfState $TfWeb.appId $HarnessBlueprintId)
        Assert-Harness $TfS "web app: tenant-wide consent to the blueprint scope" ($TfToBp.Count -eq 1 -and (Test-HarnessSet ($TfToBp[0].scope -split ' ') @("access_agent_as_user"))) (@($TfToBp | ForEach-Object { $_.scope }) -join " | ")
        $TfToGraph = @(Get-HarnessGrants $TfState $TfWeb.appId $HarnessGraphApp)
        Assert-Harness $TfS "web app: tenant-wide consent to Graph sign-in scopes" ($TfToGraph.Count -eq 1 -and (Test-HarnessSet ($TfToGraph[0].scope -split ' ') @("offline_access", "openid", "profile", "User.Read"))) (@($TfToGraph | ForEach-Object { $_.scope }) -join " | ")
    }

    $TfAgentWant = [ordered]@{ $HarnessObsApp = @("Agent365.Observability.OtelWrite"); $HarnessGraphApp = $HarnessPurviewScopes; $HarnessPpApp = @("Connectivity.Connections.Read") }
    foreach ($TfRes in $TfAgentWant.Keys) {
        $TfGr = @(Get-HarnessGrants $TfState $HarnessAgentId $TfRes)
        $TfResName = (Find-FakeOne $TfState.Sps "appId" $TfRes).displayName
        Assert-Harness $TfS "agent identity: one tenant-wide grant to $TfResName ($($TfAgentWant[$TfRes] -join ' '))" ($TfGr.Count -eq 1 -and (Test-HarnessSet ($TfGr[0].scope -split ' ') $TfAgentWant[$TfRes])) (@($TfGr | ForEach-Object { $_.scope }) -join " | ")
    }
    $TfPrincipal = @($TfState.Grants | Where-Object { $_.consentType -ceq "Principal" })
    Assert-Harness $TfS "admin-only (Principal) grants left as they were" ($TfPrincipal.Count -eq 2 -and (Test-HarnessSet @($TfPrincipal | ForEach-Object { $_.scope }) @("Mail.Read", "Agent365.Observability.OtelWrite"))) (@($TfPrincipal | ForEach-Object { $_.scope }) -join " | ")
    $TfAgentSp = Get-HarnessSpId $TfState $HarnessAgentId
    $TfGraphSp = Get-HarnessSpId $TfState $HarnessGraphApp
    $TfRoles = @($TfState.Roles | Where-Object { $_.principalId -eq $TfAgentSp })
    Assert-Harness $TfS "agent identity: only the inheritable app role is mirrored" ($TfRoles.Count -eq 1 -and $TfRoles[0].resourceId -eq $TfGraphSp -and $TfRoles[0].appRoleId -eq $HarnessRoleInherit) (ConvertTo-Json -Compress -InputObject $TfRoles)

    Test-HarnessCli $TfS $TfState $TfDir ([bool]$TfExpect.ConfigFree) $TfExpect.Name $false
    Assert-Harness $TfS "every REST call carried the az bearer token" ($TfState.BadAuth.Count -eq 0) ($TfState.BadAuth -join "; ")
    Assert-Harness $TfS "every request body was sent as JSON" ($TfState.BadRequests.Count -eq 0) ($TfState.BadRequests -join "; ")
    $TfBadWarn = @($TfRun.Warnings | Where-Object { -not $TfExpect.WarningText -or -not $_.Contains($TfExpect.WarningText) })
    Assert-Harness $TfS "no unexpected warnings" ($TfBadWarn.Count -eq 0) ($TfBadWarn -join "; ")
}

# ── Scenarios ─────────────────────────────────────────────────────────────────────────────────────────────────
function Invoke-ScenarioA {   # manual CLI path: a365.config.json, Connect-MgGraph, scope missing, CLI-written secret in .env
    $SaState = New-HarnessTenant -NoScope
    $SaDir = New-HarnessDir "A" -WithConfig -HdEnv @{
        CONNECTIONS__SERVICE_CONNECTION__SETTINGS__CLIENTID     = $HarnessBlueprintId
        CONNECTIONS__SERVICE_CONNECTION__SETTINGS__CLIENTSECRET = '"FAKE-CLI-ENV-SECRET"'
    }
    New-HarnessGeneratedConfig $SaDir $HarnessGarbageSecret
    $SaRun = Invoke-HarnessScenario "A" $SaState $SaDir @{}
    Test-HarnessFullRun "A" $SaState $SaDir $SaRun @{ Name = $HarnessName; BpSecret = "FAKE-CLI-ENV-SECRET"; Redirect = "http://localhost:8001/auth/callback"; ConfigFree = $false }
    $SaBpObject = New-HarnessGuid "app:$HarnessBlueprintId"
    $SaPatches = @($SaState.Calls | Where-Object { $_.Method -ceq "PATCH" -and $_.Path -ceq "applications/$SaBpObject" })
    Assert-Harness "A" "adds the missing user scope with one blueprint PATCH" ($SaPatches.Count -eq 1) "PATCHes: $($SaPatches.Count)"
    Assert-Harness "A" "reports a DPAPI secret it can't decrypt instead of failing" (@($SaRun.Lines | Where-Object { $_ -like "*not readable here*" }).Count -eq 1) ""
    Assert-Harness "A" "reuses the secret 'a365 setup all' wrote to .env" (@($SaRun.Lines | Where-Object { $_ -like "*Reusing the blueprint secret*" }).Count -eq 1) ""
    Assert-Harness "A" "signs in once with Connect-MgGraph to the config's tenant" ($SaState.MgConnect.Count -eq 1 -and $SaState.MgConnect[0].TenantId -eq $HarnessTenantId) ""
    Assert-Harness "A" "Graph calls go through Invoke-MgGraphRequest" (@($SaState.Calls | Where-Object { $_.Via -ceq "Mg" }).Count -gt 0) ""
    Assert-Harness "A" "az only for Sync-AgentPermissions (tenant comes from a365.config.json)" (($SaState.Az -join "|") -ceq "account get-access-token --resource-type ms-graph --query accessToken -o tsv") ($SaState.Az -join " | ")
    Assert-Harness "A" "no new blueprint secret" (@($SaState.Passwords | Where-Object { $_.AppId -eq $HarnessBlueprintId }).Count -eq 0) ""
}

function Invoke-ScenarioB {   # Microsoft's skill: config-free, -UseAzCli, DPAPI secret, no .env; B2 re-runs it
    $SbState = New-HarnessTenant
    $SbDir = New-HarnessDir "B"
    New-HarnessGeneratedConfig $SbDir (Protect-HarnessSecret "FAKE-DPAPI-SECRET")
    $SbExpect = @{ Name = $HarnessName; BpSecret = "FAKE-DPAPI-SECRET"; Redirect = "http://localhost:8001/auth/callback"; ConfigFree = $true }
    $SbAz = @("account show --query tenantId -o tsv", "account show",
        "account get-access-token --resource https://graph.microsoft.com --query accessToken -o tsv",
        "account get-access-token --resource-type ms-graph --query accessToken -o tsv") -join " | "
    if ($HarnessWanted.Contains("B")) {
        $SbRun = Invoke-HarnessScenario "B" $SbState $SbDir @{ UseAzCli = $true }
        Test-HarnessFullRun "B" $SbState $SbDir $SbRun $SbExpect
        Assert-Harness "B" "az: tenant, account, Graph token, then Sync-AgentPermissions' token" (($SbState.Az -join " | ") -ceq $SbAz) ($SbState.Az -join " | ")
        Assert-Harness "B" "no Connect-MgGraph or Invoke-MgGraphRequest with -UseAzCli" ($SbState.MgConnect.Count -eq 0 -and @($SbState.Calls | Where-Object { $_.Via -ceq "Mg" }).Count -eq 0) ""
        Assert-Harness "B" "decrypts the a365 CLI's DPAPI secret" (@($SbRun.Lines | Where-Object { $_ -like "*Using the secret the a365 CLI stored*" }).Count -eq 1) ""
        Assert-Harness "B" "no new blueprint secret" (@($SbState.Passwords | Where-Object { $_.AppId -eq $HarnessBlueprintId }).Count -eq 0) ""
    } else {
        $null = Invoke-HarnessScenario "B-setup" $SbState $SbDir @{ UseAzCli = $true }
    }
    if (-not $HarnessWanted.Contains("B2")) { return }

    $S2Passwords = $SbState.Passwords.Count
    $S2WebSecret = (Read-HarnessEnv $SbDir)["WEB_CLIENT_SECRET"]
    $S2Run = Invoke-HarnessScenario "B2" $SbState $SbDir @{ UseAzCli = $true }
    Test-HarnessFullRun "B2" $SbState $SbDir $S2Run $SbExpect
    $S2Posts = @($SbState.Calls | Where-Object { $_.Method -ceq "POST" })
    Assert-Harness "B2" "re-run creates nothing (no POST)" ($S2Posts.Count -eq 0) (@($S2Posts | ForEach-Object { $_.Path }) -join ", ")
    Assert-Harness "B2" "no new secrets" ($SbState.Passwords.Count -eq $S2Passwords) "before $S2Passwords, after $($SbState.Passwords.Count)"
    $S2WebNow = (Read-HarnessEnv $SbDir)["WEB_CLIENT_SECRET"]
    Assert-Harness "B2" "keeps the web client secret" ([bool]$S2WebSecret -and $S2WebNow -ceq $S2WebSecret) ""
    Assert-Harness "B2" "keeps the blueprint secret from .env" (@($S2Run.Lines | Where-Object { $_ -like "*Secret already configured*" }).Count -eq 1) ""
    $S2AppPatches = @($SbState.Calls | Where-Object { $_.Method -ceq "PATCH" -and $_.Path -like "applications/*" })
    Assert-Harness "B2" "one application PATCH (web app refresh), blueprint untouched" ($S2AppPatches.Count -eq 1) (@($S2AppPatches | ForEach-Object { $_.Path }) -join ", ")
}

function Invoke-ScenarioC {   # config-free, -AgentName override, agent discovered via Graph, .env from another blueprint
    $ScState = New-HarnessTenant
    $ScDir = New-HarnessDir "C" -HdEnv @{
        AGENT365_TENANT_ID = $HarnessStaleTenant; AGENT365_BLUEPRINT_ID = $HarnessStaleBp
        AGENT365_BLUEPRINT_CLIENT_SECRET = "STALE-BP-SECRET"; AGENT365_AGENT_ID = $HarnessStaleAgent; AGENT365_AGENT_NAME = "Stale-Name"
        WEB_CLIENT_ID = $HarnessStaleWeb; WEB_CLIENT_SECRET = "STALE-WEB-SECRET"; WEB_REDIRECT_URI = "http://localhost:8010/auth/callback"
        CONNECTIONS__SERVICE_CONNECTION__SETTINGS__CLIENTID = $HarnessStaleBp
        CONNECTIONS__SERVICE_CONNECTION__SETTINGS__CLIENTSECRET = "STALE-CLI-SECRET"
    }
    New-HarnessGeneratedConfig $ScDir $HarnessGarbageSecret -NoAgent
    $ScRun = Invoke-HarnessScenario "C" $ScState $ScDir @{ UseAzCli = $true; AgentName = "Override-Name" }
    $ScMinted = @($ScState.Passwords | Where-Object { $_.AppId -eq $HarnessBlueprintId })
    $ScBpSecret = ($ScMinted | Select-Object -Last 1).Secret
    Test-HarnessFullRun "C" $ScState $ScDir $ScRun @{
        Name = "Override-Name"; BpSecret = $ScBpSecret; Redirect = "http://localhost:8010/auth/callback"; ConfigFree = $true
        WarningText = "differs from the blueprint's name 'Harness-Agent'"
    }
    $ScDiscovery = @($ScState.Calls | Where-Object { $_.Method -ceq "GET" -and $_.Version -ceq "beta" -and $_.Path -ceq "servicePrincipals/microsoft.graph.agentIdentity" })
    Assert-Harness "C" "discovers the agent identity from the blueprint" ($ScDiscovery.Count -eq 1) "calls: $($ScDiscovery.Count)"
    Assert-Harness "C" "mints exactly one blueprint secret" ($ScMinted.Count -eq 1) "minted: $($ScMinted.Count)"
    Assert-Harness "C" "ignores the other blueprint's secret" (@($ScRun.Lines | Where-Object { $_ -like "*another blueprint's secret*" }).Count -eq 1) ""
    Assert-Harness "C" "warns once that -AgentName differs from the blueprint" (@($ScRun.Warnings | Where-Object { $_.Contains("differs from the blueprint's name 'Harness-Agent'") }).Count -eq 1) ($ScRun.Warnings -join "; ")
    $ScEnv = Read-HarnessEnv $ScDir
    $ScStale = @($HarnessStaleTenant, $HarnessStaleBp, $HarnessStaleAgent, $HarnessStaleWeb, "STALE-BP-SECRET", "STALE-WEB-SECRET", "STALE-CLI-SECRET", "Stale-Name")
    $ScLeaks = @(foreach ($ScKey in $HarnessManagedKeys) { foreach ($ScTok in $ScStale) { if ("$($ScEnv[$ScKey])".Contains($ScTok)) { "$ScKey=$($ScEnv[$ScKey])" } } })
    Assert-Harness "C" "no stale value left in the keys it manages" ($ScLeaks.Count -eq 0) ($ScLeaks -join "; ")
}

function Invoke-ScenarioD {   # -WhatIf: reads only, dry-run CLI, no .env
    $SdState = New-HarnessTenant
    $SdDir = New-HarnessDir "D"
    New-HarnessGeneratedConfig $SdDir $HarnessGarbageSecret
    $SdBefore = Get-HarnessSnapshot $SdState
    $SdRun = Invoke-HarnessScenario "D" $SdState $SdDir @{ UseAzCli = $true; WhatIf = $true }
    Assert-Harness "D" "completed without an exception" (-not $SdRun.Error) $SdRun.Error
    Assert-Harness "D" "exit code 0" ($SdRun.ExitCode -eq 0) "exit code $($SdRun.ExitCode)"
    Assert-Harness "D" "no error records" ($SdRun.Errors.Count -eq 0) ($SdRun.Errors -join "; ")
    $SdWrites = @($SdState.Calls | Where-Object { $_.Method -cne "GET" })
    Assert-Harness "D" "sends GET requests only" ($SdState.Calls.Count -gt 0 -and $SdWrites.Count -eq 0) (@($SdWrites | ForEach-Object { "$($_.Method) $($_.Path)" }) -join ", ")
    Assert-Harness "D" "fake tenant unchanged" ((Get-HarnessSnapshot $SdState) -ceq $SdBefore) ""
    Assert-Harness "D" "no .env written" (-not (Test-Path -LiteralPath (Join-Path $SdDir ".env"))) ""
    Test-HarnessCli "D" $SdState $SdDir $true $HarnessName $true
    Assert-Harness "D" "announces the web app it would create" (@($SdRun.Lines | Where-Object { $_ -match '\[WhatIf\] POST /v1\.0/applications$' }).Count -eq 1) ""
    Assert-Harness "D" "announces the blueprint secret it would mint" (@($SdRun.Lines | Where-Object { $_ -match '\[WhatIf\] POST /v1\.0/applications/[0-9a-f-]+/addPassword$' }).Count -eq 1) ""
    Assert-Harness "D" "prints the next steps" (@($SdRun.Lines | Where-Object { $_ -like "*Next: .\scripts\run.ps1*" }).Count -eq 1) ""
    Assert-Harness "D" "every REST call carried the az bearer token" ($SdState.BadAuth.Count -eq 0) ($SdState.BadAuth -join "; ")
    Assert-Harness "D" "no unexpected warnings" ($SdRun.Warnings.Count -eq 0) ($SdRun.Warnings -join "; ")
}

function Invoke-ScenarioE {   # -IdsOnly: three IDs into .env, nothing else
    $SeState = New-HarnessTenant
    $SeDir = New-HarnessDir "E"
    New-HarnessGeneratedConfig $SeDir $HarnessGarbageSecret
    $SeRun = Invoke-HarnessScenario "E" $SeState $SeDir @{ IdsOnly = $true }
    Assert-Harness "E" "completed without an exception" (-not $SeRun.Error) $SeRun.Error
    Assert-Harness "E" "exit code 0" ($SeRun.ExitCode -eq 0) "exit code $($SeRun.ExitCode)"
    Assert-Harness "E" "no Graph, a365 or Connect-MgGraph calls" ($SeState.Calls.Count -eq 0 -and $SeState.Cli.Count -eq 0 -and $SeState.MgConnect.Count -eq 0) ""
    Assert-Harness "E" "az only resolves the tenant" (($SeState.Az -join " | ") -ceq "account show --query tenantId -o tsv") ($SeState.Az -join " | ")
    $SeEnv = Read-HarnessEnv $SeDir
    $SeWant = [ordered]@{
        AGENT365_TENANT_ID = $HarnessTenantId; AGENT365_BLUEPRINT_ID = $HarnessBlueprintId; AGENT365_AGENT_ID = $HarnessAgentId
        AUTH_ENABLED = "false"; ENABLE_A365_OBSERVABILITY_EXPORTER = "false"
        AGENT365_BLUEPRINT_CLIENT_SECRET = ""; WEB_CLIENT_ID = ""; WEB_CLIENT_SECRET = ""
    }
    foreach ($SeKey in $SeWant.Keys) {
        Assert-Harness "E" ".env $SeKey='$($SeWant[$SeKey])'" ($SeEnv.ContainsKey($SeKey) -and $SeEnv[$SeKey] -ceq $SeWant[$SeKey]) "got '$($SeEnv[$SeKey])'"
    }
}

# ── Main ──────────────────────────────────────────────────────────────────────────────────────────────────────
$HarnessOrder = @("A", "B", "B2", "C", "D", "E")
$HarnessWanted = [System.Collections.Generic.List[string]]::new()
foreach ($HmS in @(if ($Scenario) { $Scenario } else { $HarnessOrder })) {
    $HmUpper = "$HmS".ToUpperInvariant()   # ValidateSet accepts "b2"; the lookups below are case-sensitive
    if (-not $HarnessWanted.Contains($HmUpper)) { $HarnessWanted.Add($HmUpper) }
}
$HarnessRealBefore = Get-HarnessRealFiles
New-Item -ItemType Directory -Path $HarnessTemp -Force | Out-Null
Write-Host "Offline test of Configure-Entra.ps1 against a fake tenant ($($HarnessWanted -join ', '))" -ForegroundColor Cyan
try {
    foreach ($HmS in "A", "B", "C", "D", "E") {
        $HmRun = $HarnessWanted.Contains($HmS) -or ($HmS -ceq "B" -and $HarnessWanted.Contains("B2"))
        if (-not $HmRun) { continue }
        try { & "Invoke-Scenario$HmS" }
        catch { Assert-Harness $HmS "scenario ran without a harness exception" $false "$($_.Exception.Message) $($_.InvocationInfo.PositionMessage)" }
    }
} finally {
    if ($KeepTemp) { Write-Host "Scenario folders kept in $HarnessTemp" -ForegroundColor DarkGray }
    else { Remove-Item -LiteralPath $HarnessTemp -Recurse -Force -ErrorAction SilentlyContinue }
}
Assert-Harness "repo" "real .env* and a365*.json files in the repo root unchanged" ((Get-HarnessRealFiles) -ceq $HarnessRealBefore) ""

$HarnessFailed = 0
foreach ($HmS in @($HarnessOrder) + "repo") {
    $HmChecks = @($HarnessResults | Where-Object { $_.Scenario -ceq $HmS })
    if (-not $HmChecks.Count) { continue }
    $HmBad = @($HmChecks | Where-Object { -not $_.Ok })
    $HarnessFailed += $HmBad.Count
    if ($HmBad.Count) { Write-Host ("[{0}] {1} of {2} checks FAILED" -f $HmS, $HmBad.Count, $HmChecks.Count) -ForegroundColor Red }
    else { Write-Host ("[{0}] {1} checks, all passed" -f $HmS, $HmChecks.Count) -ForegroundColor Green }
    foreach ($HmC in $HmChecks) {
        if (-not $HmC.Ok) {
            Write-Host "    FAIL  $($HmC.Check)" -ForegroundColor Red
            if ($HmC.Detail) { Write-Host "          $($HmC.Detail)" -ForegroundColor DarkYellow }
        } elseif ($ShowOutput) { Write-Host "    ok    $($HmC.Check)" -ForegroundColor DarkGray }
    }
    if ($HarnessRuns.ContainsKey($HmS) -and ($ShowOutput -or $HmBad.Count)) { Show-HarnessTranscript $HarnessRuns[$HmS] }
}
if ($HarnessFailed) {
    Write-Host "`n$HarnessFailed of $($HarnessResults.Count) checks failed." -ForegroundColor Red
    exit 1
}
Write-Host "`nAll $($HarnessResults.Count) checks passed." -ForegroundColor Green
