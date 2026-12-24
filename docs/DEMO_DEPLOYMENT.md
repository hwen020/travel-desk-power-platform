# Isolated Travel Desk demo

[Browser walkthrough](https://hwen020.github.io/hwen020/travel.html) · [Render configuration](../deploy/render-demo.yaml) · [Browser test](../backend/standalone/demo-check.mjs)

[Try the hosted demo](https://travel-desk-isolated-preview.onrender.com/) or inspect the captures. Render Free runs the Node.js API in Oregon against a dedicated Neon Free PostgreSQL 17 project. The existing Python service has not been replaced. The standard launcher keeps its password requirement.

## Local rehearsal

Use the [local prerequisites](LOCAL_LAUNCH.md) with an initialized lab cluster, its private TD_HOME directory, backend dependencies and the restricted td_web login. Create a **new empty** database named td_demo_preview in the isolated lab cluster using its provisioning account. Never reuse a business database. From the repository root in PowerShell run

```powershell
$env:TD_DEMO_LOCAL='1'
$env:TD_DEMO_DATABASE='td_demo_preview'
node backend/standalone/demo.mjs provision
node backend/standalone/demo.mjs
```

Provision once. Open http://127.0.0.1:8794/ and use synthetic inputs. For an automated rehearsal, run `node backend/standalone/demo-check.mjs` in place of the last command with Playwright and Edge installed. The test occupies two short-lived workspaces.

1. Choose Employee. Save an $825 trip and add a small fictional rail receipt before submitting.
2. Sign out. Choose Manager in the same browser. Return for correction or approve. After a return, Employee can continue, edit and resubmit.
3. After manager approval choose Finance. Approve the revised trip and inspect Employee history and notifications.
4. Choose Admin to review policy, role grants, budget and audit events. These controls affect only the current sample workspace.

## Preview boundaries

Six preallocated schemas use migrations 001 and 002. A server-generated HttpOnly visitor cookie selects the workspace. Role changes issue new application sessions. A different browser profile gets another workspace. The 30-minute lifetime includes signed-out time. A worker clears expired records and restores policy and access while running or on wake. Sessions and tasks persist across process restarts until expiry. Sample commands are limited to 80 per workspace and 64 KiB including JSON and base64. The service limits POST requests to 360 and login attempts to 30 per minute per instance. Capacity exhaustion may prevent entry.

## Managed deployment

Use only a dedicated free PostgreSQL database with a direct TLS endpoint, a dedicated owner and a separate td_web login without privileged grants. The database name must start with td_demo_. Review the free allocation before importing the Blueprint. Keep the old service separate until acceptance. No provider credentials belong in Git.

For one-time provisioning, provide PGHOST, PGDATABASE, PGUSER and PGPASSWORD via a secure process environment using the owner. Set RENDER_EXTERNAL_URL to the intended HTTPS origin. Run the provision command with TD_DEMO_LOCAL unset. The runtime must receive only the restricted login through the host secret store. Render supplies the external origin. Use one instance and disable automatic updates. Verify health, secure cookies, two visitors, receipt retrieval, approval, expiry and restart before publishing any link. Remove traffic from the preview on failure and keep the previous entry unchanged.

Public rehearsal passed on 23 December 2026, including a second visitor and recovery across a service restart. Expiry cleanup was tested locally by advancing the expiry of synthetic records. Free-tier availability is not guaranteed. No enterprise connectors, mail delivery, live booking or payment are enabled by this preview.
