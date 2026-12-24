# Travel Desk — Enterprise Travel & Expense Management System with Dual Architecture

[Try live demo](https://travel-desk-isolated-preview.onrender.com/) · [Project showcase](https://hwen020.github.io/hwen020/travel.html) · [Screenshot gallery](https://hwen020.github.io/hwen020/travel.html#gallery) · [Architecture](https://hwen020.github.io/hwen020/travel.html#architecture) · [Source code](https://github.com/hwen020/travel-desk-power-platform/tree/main/backend/standalone)

**One business workflow, two implementations.** Travel Desk takes an employee from a draft and its receipts through policy checks, approval, revision and audit. The Microsoft edition demonstrates low-code automation across enterprise services. The independent edition makes transaction boundaries, access checks and recovery explicit in a Node.js and PostgreSQL application.

[![Microsoft and independent technology stacks, side by side](docs/stack.svg)](docs/DUAL_ARCHITECTURE.md)

**Microsoft · 16/18 verified scenarios**  ·  **Independent · 18/18 equivalent scenarios passed**
[Run locally](#quick-start) · [See the screens](#application-screenshots) · [Compare acceptance results](docs/INDEPENDENT_ACCEPTANCE.md) · [Review the code](#engineering-highlights)

## Live demo

**[Open the independent app](https://travel-desk-isolated-preview.onrender.com/)** · No registration or Microsoft account required. The free service may need a minute to wake up. Use synthetic data only. Each browser gets a 30-minute workspace. Six workspaces are available concurrently.

Choose **Employee**, save an $825 request and attach a small fictional receipt. Submit it. Sign out and choose **Manager** in the same browser to review it. Approve as Manager, then as **Finance**. Check **Admin** for budget and audit history. Return to Employee to see the approval and inbox.

The public rehearsal verified a return and resubmission, both approvals, receipt download, a separate rejection, access revocation, a second visitor with empty history and recovery of the same approved request after a Render restart.

**Local testing.** The independent app uses real database transactions and synthetic records. A local installation generates its own accounts. Four separate authenticated browser sessions exercised the employee, manager, finance and administrator workflows.

[Explore the four-role demo setup](docs/DEMO_DEPLOYMENT.md). The optional isolated mode supports Employee, Manager, Finance and Admin. Sign out and select the next role in the same browser to continue the trip. The standard launcher still uses individual credentials.

The December walkthrough combines the trip and expense in one submission. A manager returns the request, the employee revises it and Finance approves version two after the manager. Booking and payment are outside this workflow.

For a quick walkthrough without installing anything, [follow the evidence gallery](docs/EVIDENCE_GALLERY.md).

## Dual architecture

Both editions establish **who can act on a request, at which version, with what evidence?** The Microsoft edition uses platform identities, connectors and native approvals. The independent edition runs without a Microsoft tenant and stores its own sessions, approval tasks and notifications.

![Runtime paths for authentication, approval, storage, access control, recovery, analytics and release validation](docs/runtime.svg)

### Technology stack comparison

| Layer | 🟣 Microsoft Enterprise Low-Code | 🟢 Independent Full-Stack |
|---|---|---|
| Identity | Microsoft Entra ID | Independent authentication and server-side sessions |
| Interface | Power Apps Canvas | Responsive web frontend |
| Workflow | Power Automate and native Approvals | Node.js HTTP API and transactional tasks |
| Data | Dataverse | PostgreSQL |
| Receipts | SharePoint | Access-controlled receipt storage |
| Notifications | Outlook.com via Power Automate | Persistent outbox and in-app inbox |
| Reporting | Power BI Desktop | Real-time SQL reporting |

The independent mode reuses JavaScript policy, access and retry rules from the QA service. The deployed Canvas and Power Automate workflows do not call the local database. The [OpenAPI connector](backend/connector/apiDefinition.json) is a separate integration candidate.

## Business workflow

1. **Employee** saves a draft, itemizes expenses, attaches receipts and submits.
2. **Policy checks** evaluate dates, amount limits, the approval threshold and remaining department budget.
3. **Manager** approves, rejects or returns the request. A revision keeps the original request ID and increments the submission version.
4. **Finance** handles requests above the threshold or over budget. A low-value request can finish with one manager decision.
5. **Administrator** manages policies, reviews access and follows the audit trail. The independent worker delivers status changes to the appropriate inbox.

## Key features

- Eight functional web screens, verified at **1440 px and 390 px**. The [Canvas edition](src/canvas-app/README.md) has a separate verification scope.
- Record-level authorization for employee records, assigned tasks and receipt downloads. Revoking a local role invalidates existing sessions.
- Versioned edits, duplicate submission protection and atomic task, audit and notification writes.
- Department reporting, month-by-month estimates, policy compliance and approval timing.
- Schema migrations, consistent snapshots, restore verification and rollback rehearsals.

## Application screenshots

Each link opens a full-size, annotated capture. These are QA records using synthetic data.

| Microsoft · Power Apps Player · verified | Independent · Employee Dashboard · verified |
|---|---|
| [![Approved requests in Integrated QA](docs/evidence/pair-approved.png)](docs/evidence/pair-approved.png) | [![Employee view](docs/evidence/independent-135.png)](docs/evidence/independent-135.png) |
| **Independent · Employee request · verified** | **Independent · Manager Approval · verified** |
| [![Trip form](docs/evidence/independent-125.png)](docs/evidence/independent-125.png) | [![Assigned manager task](docs/evidence/independent-129.png)](docs/evidence/independent-129.png) |
| **Independent · Finance Approval · verified** | **Independent · Policy Management · verified** |
| [![Finance review](docs/evidence/independent-131.png)](docs/evidence/independent-131.png) | [![Policy editor](docs/evidence/independent-137.png)](docs/evidence/independent-137.png) |

<details>
<summary>Mobile, recovery, Power BI model and CI evidence</summary>

| Independent · 390 px expenses · verified | Independent · restored SQL reporting · verified |
|---|---|
| [![Mobile expenses](docs/evidence/independent-128.png)](docs/evidence/independent-128.png) | [![Post-restore metrics](docs/evidence/independent-141.png)](docs/evidence/independent-141.png) |
| **Microsoft · Power BI model · source view** | **Microsoft · GitHub Actions · prior successful run** |
| [![Four model relationships in source](docs/evidence/model.png)](src/power-bi/DATA_DICTIONARY.md) | [![Prior CI result](docs/evidence/action-success.png)](https://github.com/hwen020/travel-desk-power-platform/actions/runs/51205136558) |

</details>

[126 annotated and redacted evidence screenshots](docs/EVIDENCE_GALLERY.md) · [Coverage and outstanding evidence](docs/SCREENSHOT_COVERAGE.md)

## Engineering highlights

| Engineering decision | Implementation and evidence |
|---|---|
| [Dual-architecture design](docs/DUAL_ARCHITECTURE.md) | Two deployment paths keep platform dependencies explicit and the business rules portable. |
| [Role-based access control](backend/standalone/start.mjs) and [record-level authorization](scripts/qa-access-contract.mjs) | The server resolves identity and checks ownership or the current assignment before releasing a receipt. |
| [REST API and OpenAPI contracts](backend/connector/apiDefinition.json) | The QA connector routes nine commands from 16 Canvas call sites. [Contract tests](backend/test.mjs) use synthetic upstreams. |
| [JWT validation](backend/identity.mjs) and [server-side sessions](backend/standalone/db.mjs) | The connector candidate validates delegated tokens. The independent app uses salted password hashes and expiring session tokens. |
| [PostgreSQL transactions and optimistic concurrency](backend/standalone/service.mjs) | Department locks serialize budget checks. A stale revision cannot overwrite a newer policy. |
| [Idempotency and approval lifecycle](backend/standalone/001.sql) | A replay key protects a submission. A unique request, version and stage protect each decision. |
| [Transactional outbox](backend/standalone/service.mjs) and [failure recovery](scripts/qa-operation-key.mjs) | Workers claim rows without double delivery. Repeated failures enter manual reconciliation. |
| [Database migration and restore](backend/standalone/manage.mjs) | **10 PostgreSQL tables and 775 records** were verified after a restore into a separate database. Session tokens were excluded. |
| [Automated testing](backend/standalone/integration.mjs) and [CI/CD boundaries](.github/workflows/validate.yml) | GitHub Actions validates Power Platform sources and packaging. Independent browser tests and recovery ran locally. Deployment is manual. |

## Validation and test results

| Acceptance scope | Passed | Partial | Blocked |
|---|---:|---:|---:|
| Microsoft Business Acceptance | 14/15 | 0 | 1 |
| Microsoft Supplemental Acceptance | 2/3 | 1 | 0 |
| Independent Business Acceptance | 15/15 | 0 | 0 |
| Independent Supplemental Acceptance | 3/3 | 0 | 0 |

**Microsoft QA** verified a 501-row server-side expense total, native approvals and an automated Outlook.com delivery. Four-identity isolation remains blocked. Restricted-screen Player coverage remains partial.

**Independent QA** verified a returned request through revision and two-stage approval, six concurrent submission attempts producing one task, and 19 unique inbox deliveries after fault recovery. These are equivalent business scenarios using different infrastructure.

[Dual acceptance matrix](docs/INDEPENDENT_ACCEPTANCE.md) · [Technical implementation status](docs/TECHNICAL_COMPLETENESS.md) · [Recorded QA results](docs/QA_RESULTS.md)

## Quick start

Use Windows, Node.js 20+ with npm and PostgreSQL 17 binaries. No existing database or Microsoft credentials are required.

1. Clone the repository and open [the launcher guide](docs/LOCAL_LAUNCH.md) if PostgreSQL is outside your PATH.
2. Double-click **[Start-TravelDesk.cmd](Start-TravelDesk.cmd)**. It checks dependencies, initializes an isolated synthetic workspace on first use, verifies database connectivity and opens the browser.
3. Sign in with a generated account from `td_lab-accounts.json` in the private workspace. Use separate browser profiles for concurrent roles.
4. Double-click **[Stop-TravelDesk.cmd](Stop-TravelDesk.cmd)** to stop launcher-owned processes. Previously running services remain untouched.

## Repository structure

| Path | Purpose |
|---|---|
| [src](src) | Canvas, cloud flows, Solution sources and Power BI project |
| [backend](backend) | HTTP server, authentication adapters and connector candidate |
| [backend/standalone](backend/standalone) | Web screens, PostgreSQL migrations, worker and local operations |
| [scripts](scripts) · [tests](tests) | Policy rules, access checks, automation and regression suites |
| [docs](docs) | Manuals, acceptance evidence and recovery procedures |

## Documentation

[Development](docs/DEVELOPMENT_GUIDE.md) · [Data model](docs/DATA_MODEL_GUIDE.md) · [Testing and acceptance](docs/TESTING_ACCEPTANCE_GUIDE.md) · [Interview guide](docs/INTERVIEW_GUIDE.md) · [Recovery](docs/TRAVEL_DESK_RECOVERY.md)

### Microsoft Power Platform & Business Automation

**Power Platform Developer · Business Systems Analyst · IT Analyst · Enterprise Automation Engineer**

> Built a Power Apps and Dataverse travel workflow with policy checks, multistage approvals, SharePoint receipts and automated Outlook.com notifications. Verified 16 of 18 Microsoft QA scenarios, including reconciliation of a 501-row expense request.

### Full-Stack & Backend Engineering

**Software Engineer · Full-Stack Developer · Backend Developer · Data & Systems Analyst**

> Delivered an eight-screen Node.js and PostgreSQL application with role-scoped sessions, transactional approvals and a durable notification queue. Verified all 18 equivalent local scenarios and reconciled 775 records across 10 restored tables.

## Security and deployment notes

Use only synthetic data. Keep generated accounts, receipt contents, snapshots and secrets outside Git. The launcher binds to loopback. The opt-in preview uses Render Free, a dedicated Neon Free PostgreSQL database, isolated schemas, restricted role sessions, command limits and automatic expiry. Large receipts are outside the preview limits. Use the reviewed sources in this branch. Earlier release attachments have a separate review history.

## Known limitations

The Microsoft connector candidate still needs a hosted gateway, approved OAuth configuration and target bindings. Independent inbox delivery, protected local receipts and SQL reports do not validate Outlook, SharePoint or Power BI. The restore rehearsal used a second database on the same local cluster. [Deployment boundaries](docs/LOCAL_LAUNCH.md) · [License](LICENSE)
