"""Get-or-create the Agent 365 registry record (Graph /beta/copilot/agentRegistrations) for an agent identity.

Microsoft's Agent 365 skill (`a365 setup all`) registers only the first identity of a blueprint. Extra instances are
registered here, signed in as the presenter through an Agent 365 CLI client app with the delegated
AgentRegistration.ReadWrite.All permission:
  - the tenant's own "Agent 365 CLI" app (a365.config.json clientAppId, else looked up by that display name): system
    browser on an http://localhost loopback, so no WAM window-handle issue (--auth browser), or
  - Microsoft's managed Agent 365 CLI app (MS_CLI_APP, what the CLI uses when the tenant has none): Windows broker
    (WAM, needs msal[broker]) or device code (--auth broker / device).
The last stdout line is the registration (or the error) as JSON; sign-in prompts go to stderr.
"""
import argparse
import json
import os
import sys
from datetime import datetime, timezone

import httpx
import msal

GRAPH = "https://graph.microsoft.com/beta/copilot/agentRegistrations"
MS_CLI_APP = "f54280f4-395e-4ea8-9e48-bf2d4952aa14"  # Microsoft-managed "Agent 365 CLI" (multi-tenant)


def _broker_available() -> bool:
    """Windows broker (WAM) sign-in needs Windows and pymsalruntime (pip install "msal[broker]")."""
    if sys.platform != "win32":
        return False
    try:
        import pymsalruntime  # noqa: F401
    except ImportError:
        return False
    return True


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--tenant-id", required=True)
    ap.add_argument("--client-id", default=MS_CLI_APP,
                    help="Agent 365 CLI client app: a365.config.json clientAppId or the tenant's 'Agent 365 CLI' app; "
                         "default: Microsoft's managed app")
    ap.add_argument("--auth", choices=["auto", "browser", "broker", "device"], default="auto",
                    help="auto: browser for a tenant app; Windows broker (else device code) for Microsoft's managed app")
    ap.add_argument("--agent-id", required=True)
    ap.add_argument("--blueprint-id", required=True)
    ap.add_argument("--owner-oid", required=True)
    ap.add_argument("--display-name", required=True)
    ap.add_argument("--description", default="")
    ap.add_argument("--registration-id", default="", help="existing record to verify instead of creating")
    ap.add_argument("--login-hint", default=None)
    ap.add_argument("--cache", default=os.path.join(os.getenv("LOCALAPPDATA") or os.path.expanduser("~"),
                                                    "agent365-demo", "registry_msal_cache.bin"),
                    help="MSAL token cache file (user profile, never the repo) so reruns don't prompt")
    a = ap.parse_args()

    mode = a.auth
    if mode == "auto":
        mode = ("broker" if _broker_available() else "device") if a.client_id.lower() == MS_CLI_APP else "browser"
    if mode == "broker" and not _broker_available():
        print(json.dumps({"error": "broker_unavailable",
                          "description": 'Windows broker sign-in needs Windows and pip install "msal[broker]"; '
                                         "use --auth device"}))
        return 1

    cache = msal.SerializableTokenCache()
    if os.path.exists(a.cache):
        cache.deserialize(open(a.cache, encoding="utf-8").read())
    app = msal.PublicClientApplication(a.client_id, authority=f"https://login.microsoftonline.com/{a.tenant_id}",
                                       token_cache=cache, enable_broker_on_windows=(mode == "broker"))
    scopes = ["https://graph.microsoft.com/AgentRegistration.ReadWrite.All"]
    accts = app.get_accounts(username=a.login_hint) or app.get_accounts()
    tok = app.acquire_token_silent(scopes, account=accts[0]) if accts else None
    if not tok or "access_token" not in tok:
        if mode == "device":
            flow = app.initiate_device_flow(scopes=scopes)
            if "user_code" not in flow:
                print(json.dumps({"error": flow.get("error"), "description": flow.get("error_description")}))
                return 1
            print(flow["message"], file=sys.stderr, flush=True)  # stdout stays JSON-only
            tok = app.acquire_token_by_device_flow(flow)
        else:
            extra = {"parent_window_handle": app.CONSOLE_WINDOW_HANDLE} if mode == "broker" else {}
            tok = app.acquire_token_interactive(scopes, login_hint=a.login_hint, timeout=300, **extra)
    if cache.has_state_changed:
        os.makedirs(os.path.dirname(a.cache), exist_ok=True)
        with open(a.cache, "w", encoding="utf-8") as f:
            f.write(cache.serialize())
    if "access_token" not in tok:
        print(json.dumps({"error": tok.get("error"), "description": tok.get("error_description")}))
        return 1
    h = {"Authorization": f"Bearer {tok['access_token']}"}

    for rid in filter(None, [a.registration_id, a.agent_id]):  # the service reuses the agent identity ID as record ID
        r = httpx.get(f"{GRAPH}/{rid}", headers=h, timeout=60)
        if r.status_code == 200 and r.json().get("agentIdentityId") == a.agent_id:
            print(json.dumps({"status": "exists", **r.json()}))
            return 0

    now = datetime.now(timezone.utc).isoformat()
    body = {"displayName": a.display_name, "description": a.description, "createdBy": a.owner_oid,
            "ownerIds": [a.owner_oid], "sourceCreatedDateTime": now, "sourceLastModifiedDateTime": now,
            "agentIdentityId": a.agent_id, "agentIdentityBlueprintId": a.blueprint_id, "sourceAgentId": a.agent_id}
    r = httpx.post(GRAPH, headers=h, json=body, timeout=60)
    if r.status_code not in (200, 201):
        print(json.dumps({"error": r.status_code, "body": r.text[:500]}))
        return 1
    print(json.dumps({"status": "created", **r.json()}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
