# 04 – Reset between demos and clean up

> 📊 Diagrams for this walkthrough: [00-diagrams.html](00-diagrams.html) (open in a browser)

## Quick reset (keep the registration)

The script stops the three demo agents ({{AGENT_NAME}}-1 :8000, {{AGENT_NAME}} :8001, {{AGENT_NAME}}-3 :8002) and Jaeger
(:16686). Instances on other ports must be stopped separately by their verified PID. Tenant cleanup does not remove DLP/CA policies, custom sensitive
info types, content-viewer memberships or billing resources. Inspect all additional identities and
registry entries afterwards; overlays/generated configuration may retain secrets and stale IDs.

```powershell
.\scripts\reset.ps1                              # stops the agents + Jaeger; in-memory traces and sessions are cleared
.\scripts\run.ps1 -EnvFile .env.agent1           # {{AGENT_NAME}}-1 :8000 (+ Jaeger)
.\scripts\run.ps1 -NoJaeger                      # {{AGENT_NAME}} :8001 (separate terminal)
.\scripts\run.ps1 -EnvFile .env.agent3 -NoJaeger # {{AGENT_NAME}}-3 :8002 (separate terminal)
```

Browser: sign out in the UI and close the private window so the next demo starts with a fresh sign‑in.

## Full tenant cleanup (demo registration from scratch)

```powershell
.\scripts\reset.ps1 -Tenant
```

This does the following:

1. `a365 cleanup --agent-name <AGENT365_AGENT_NAME from .env>`: deletes the blueprint, its principal, the agent
   identities created from it ({{AGENT_NAME}} and {{AGENT_NAME}}-3) and the registry entry (it prompts for confirmation).
   Delete `.env.agent3` afterwards; it still holds the old {{AGENT_NAME}}-3 IDs. `.env.agent1` (local-only) can stay. It needs no `a365.config.json`,
   so it works the same for an agent created by Microsoft's Agent 365 skill and by the manual CLI path.
2. Deletes the `<AgentName>-WebClient` app registration (here `{{AGENT_NAME}}-WebClient`)
3. Blanks the tenant values in `.env` and sets `AUTH_ENABLED=false` and `ENABLE_A365_OBSERVABILITY_EXPORTER=false`

Preview what step 1 deletes with `a365 cleanup --agent-name <AgentName> --dry-run`. Manual equivalents:
`a365 cleanup blueprint -n <AgentName>` and `a365 cleanup instance -n <AgentName>` for granular removal. For the web
client, Entra → App registrations → delete.

Notes:

- Deleted apps sit in Entra **Deleted applications** for 30 days. Registering again with the same name (Microsoft's
  Agent 365 skill or `a365 setup all`) creates new IDs.
- If the skill later finds a leftover `a365.generated.config.json`, it offers to reuse it. Answer **2 Create fresh**,
  or delete the file after cleanup.
- Telemetry already ingested into Defender and Purview is **not** removed; it follows those services' retention.
- Secrets created by `Configure-Entra.ps1` expire after 30 days anyway. To rotate them, delete the value in `.env`
  and re‑run the script.

## Moving to a VM

1. Copy the repo (without `.venv`, `tools`, `.env`), or `git clone` it.
2. `.\scripts\setup.ps1` on the VM.
3. Either copy `.env` from the laptop (and `.env.agent1` / `.env.agent3`; same registration, same redirect URIs `http://localhost:8001/auth/callback` and `:8002`)
   or run `Configure-Entra.ps1` on the VM (reuses the objects and creates new secrets).
4. Present from a browser **on the VM**: the redirect URI is `localhost`. To use it from another machine, add an
   HTTPS redirect URI to the web client and set `APP_HOST` / `WEB_REDIRECT_URI` accordingly.
