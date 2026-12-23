# Running the independent edition on Windows

## Prerequisites and first launch

Use Node 20 or newer, npm and PostgreSQL 17 binaries (postgres, pg_ctl, initdb). The launcher does not install a system service. Use an account permitted to run local PowerShell scripts. If local policy prevents execution, keep that policy in place.

1. Keep the project in a writable directory. By default the launcher uses a sibling directory named `.td-private-standalone`. For another location set the user variable `TD_HOME` to a dedicated non-synced private directory outside the repository. The launcher creates a missing directory for the current user and SYSTEM. Existing permissions must be restricted.
2. If PostgreSQL is outside PATH, set `TD_BIN` to its bin directory. The original local installation can reuse the PostgreSQL binaries already under the private workspace. The launcher installs missing backend dependencies from package-lock.json using npm ci with install scripts disabled. If an existing dependency directory is incomplete, repair it in a clean checkout.
3. Double-click [Start-TravelDesk.cmd](../Start-TravelDesk.cmd). The first run creates a loopback-only SCRAM cluster on 56483 and a synthetic td_lab database. The web process checks schema version 2 and listens at `http://127.0.0.1:8788/`. A healthy endpoint returns `{"ok":true,"mode":"postgres"}` from `/travel-qa/health`. Keep the launcher window open.
4. Use the private `td_lab-accounts.json` file for the generated credentials. Sign in as employee, manager, finance or admin in separate browser profiles. The other two synthetic accounts support authorization tests. Never share that file or type secrets into the command line.
5. Double-click [Stop-TravelDesk.cmd](../Stop-TravelDesk.cmd). A matching local ownership marker requests a graceful HTTP drain and database shutdown. It preserves data and never kills processes by name. If the app was previously started manually, stop it using its original console and [operator instructions](../backend/standalone/README.md).

For a session-only configuration, run in PowerShell from the repository root.

```powershell
$env:TD_BIN = Join-Path $env:ProgramFiles 'PostgreSQL\17\bin'
./Start-TravelDesk.cmd
```

For diagnostics use `./backend/standalone/launch.ps1 Start -NoBrowser`. To test another installation, use a fresh private TD_HOME with unused TD_PGPORT and TD_WEBPORT values in both consoles. A conflicting port, existing schema mismatch or incomplete workspace stops initialization. Do not remove a PostgreSQL PID file. After a crash, verify the launcher PID, data directory and ports before archiving stale launcher markers. Never initialize over an existing cluster.

## Hosting decision

Local-only release. A public URL and external sign-in are intentionally absent. The local login endpoint assumes a single trusted machine. Publishing this build directly could let visitors share a workspace or interfere with role assignments and records.

The [Neon plan](https://neon.com/docs/introduction/plans) offers free compute and storage within plan limits. Idle compute can suspend. [Render free services](https://render.com/docs/free) can sleep, their local filesystem is ephemeral, and free Render Postgres expires after 30 days. These public specifications do not establish an available account quota. See [capacity notes](DUAL_ARCHITECTURE.md). No existing personal workspace or unrelated project is a deployment target.

A future public deployment needs an approved isolated database and least-privilege runtime identity, per-visitor data isolation and expiry, restricted admin actions, HTTPS and Secure cookies, an approved origin, rate and storage controls, and a worker that reconciles pending rows after wake-up. Never enable external mail for visitors. Authorization and a cost check must precede deployment.

## Release boundaries

The public candidate is based on the reviewed public branch. CI packages the Power Platform solution and checks source contracts. Independent startup, browser and database checks are recorded separately. The connector templates contain no usable production registration. Follow the [migration runbook](TRAVEL_DESK_RECOVERY.md) before restoring data. Do not distribute private snapshots or historic tenant packages.
