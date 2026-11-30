# Travel Desk - Microsoft Power Platform Edition

An independently versioned enterprise travel and expense approval solution inspired by the separate [`travel-desk-demo`](https://github.com/hwen020/travel-desk-demo). It uses fictional people, departments, policies, and expenses only.

## English project summary

Travel Desk is a source-controlled Microsoft Power Platform solution for employee travel requests, expense evidence, manager and finance approval, policy administration, Dataverse audit history, Microsoft 365 notifications, SharePoint evidence storage, and Power BI operational analytics. The repository includes PAC-packable solution source, cloud-flow definitions, Power Fx formulas, security roles, synthetic data, responsive screen specifications, Power BI Project (`.pbip`) sources, deployment automation, and reproducible acceptance checks.

**Resume-ready result:** Designed a Dataverse-backed Power Platform travel workflow with role-based access, policy-threshold routing, multi-stage approvals, idempotency, audit logging, failure handling, Outlook/SharePoint integration points, and an operational Power BI semantic model; packaged source-managed artifacts with PAC CLI and CI validation.

## Honest delivery status

| Capability | Status | Evidence |
| --- | --- | --- |
| PAC solution source and package | `VERIFIED` | `pac solution pack` completed; ZIP under `artifacts/` |
| Dataverse model, relationships, choices, security roles | `COMPLETED` locally / `BLOCKED` tenant import | Unpacked source and package log |
| Cloud-flow definitions | `COMPLETED` source / `BLOCKED` execution | `src/flows`, solution workflow components |
| Canvas Power Fx and responsive screen inventory | `COMPLETED` source / `BLOCKED` runtime | `src/canvas-app` |
| SharePoint and Outlook connection references | `COMPLETED` source / `BLOCKED` binding | Solution customizations and flow definitions |
| Power BI Project sources and DAX measures | `COMPLETED` source / `BLOCKED` Dataverse refresh | `src/power-bi` |
| Local structural and policy/routing acceptance tests | `VERIFIED` | `artifacts/acceptance-results.json` |
| Solution import, app run, flow run, RBAC server test, screenshots/video | `BLOCKED` | No authenticated Power Platform profile was available |
| GitHub release and production/public demo | `PARTIALLY_COMPLETED` | Requires repository push; public Microsoft access is intentionally not enabled for security/licensing reasons |

No UI mock is represented as a real Power App, and no local simulation is reported as a live Power Platform test.

## Architecture

Canvas App → Dataverse tables/security → Power Automate approvals → Outlook/SharePoint → Power BI DirectQuery. See [docs/architecture.svg](docs/architecture.svg) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Solution contents

- Seven Dataverse tables: Employees, Departments, Travel Requests, Expense Items, Travel Policies, Approval Records, Audit Logs
- Employee, Manager, Finance, and Admin security-role definitions
- Manager and finance approval routing; return/reject/resubmit; overdue reminder; failure logging; notifications
- Four connection references and environment variables for threshold, reminder duration, SharePoint site, and mailbox
- Responsive Canvas screen inventory and Power Fx validation/formulas
- PBIP semantic model with all requested measures
- Fictional seed records and no real company/customer data

## Local verification

Requirements: Windows, Node.js 20+, and PAC CLI 2.16+.

```powershell
npm test
.\scripts\verify.ps1
```

The scripts regenerate source and create the importable unmanaged solution artifact with PAC. The test report distinguishes local/source/package verification from unavailable tenant runtime execution.

## Deploy to a free Power Apps Developer environment

1. Obtain a Microsoft 365 work or school account eligible for Power Apps Developer Plan.
2. Sign in interactively (the CLI must not receive a password through this repository):

   ```powershell
   pac auth create --environment <https://your-org.crm.dynamics.com>
   pac auth list
   ```

3. Ensure Dataverse, SharePoint, Outlook, and Approvals connectors are permitted by tenant DLP policy.
4. Import:

   ```powershell
   .\scripts\deploy.ps1 -EnvironmentUrl https://your-org.crm.dynamics.com
   ```

5. Bind each connection reference, replace the fictional environment-variable values, assign the four security roles, and turn on flows only after review.
6. Import or recreate the Canvas app from the versioned Power Fx/screen source, then `pac canvas unpack` it into `src/canvas-app` after authenticated save.
7. Open the PBIP project in Power BI Desktop and bind it to the developer-environment Dataverse endpoint.

Full steps and post-deployment checks: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Security

Dataverse roles are platform-enforced and must not be replaced by hidden Canvas buttons. Employees receive Basic access, managers Local access, finance Global approval read/record access, and administrators policy access. The deployment guide includes negative API tests and a least-privilege review. No token, password, private endpoint, or real company data belongs in this repository.

## Licensing and limitations

This project does not purchase a license, create a paid service, or use a production environment. Power Apps Developer Plan, Dataverse, SharePoint, Outlook, Power Automate Approvals, and Power BI tenant availability depend on the user's Microsoft account and organizational policy. A Dataverse environment and interactive Microsoft authorization are required for live verification.
