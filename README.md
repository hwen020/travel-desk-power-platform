# Travel Desk - Microsoft Power Platform Edition

An independently versioned enterprise travel and expense approval solution inspired by the separate [`travel-desk-demo`](https://github.com/hwen020/travel-desk-demo). It uses fictional people, departments, policies, and expenses only.

## English project summary

Travel Desk is a source-controlled Microsoft Power Platform solution for employee travel requests, expense evidence, manager and finance approval, policy administration, Dataverse audit history, Microsoft 365 notifications, SharePoint evidence storage, and Power BI operational analytics. The repository includes PAC-packable solution source, cloud-flow definitions, Power Fx formulas, security roles, synthetic data, responsive screen specifications, Power BI Project (`.pbip`) sources, deployment automation, and reproducible acceptance checks.

**Resume-ready result:** Designed a Dataverse-backed Power Platform travel workflow with role-based access, policy-threshold routing, multi-stage approvals, idempotency, audit logging, failure handling, Outlook/SharePoint integration points, and a Power BI semantic model; packaged source-managed artifacts with PAC CLI and CI validation.

## Honest delivery status

Isolated QA verified two-stage approval, Manager and Finance rejection, low-amount approval, return and resubmission, and a stale replay. Both stages used one approved test identity. The published QA app also verified two caller-connected totals and a SharePoint receipt link. See the [latest QA matrix](docs/QA_RESULTS.md) and [annotated results](docs/DEVELOPMENT_GUIDE.md#successful-repair-after-activation).

| Capability | Status | Evidence |
| --- | --- | --- |
| PAC solution source and package | `VERIFIED` | Source and live exports under release assets |
| Dataverse model, relationships, choices, security roles | `VERIFIED` | Imported/published and re-exported from the Developer environment |
| Cloud flows | QA verified in part | Original flows remain off. QA approval and total paths ran. Two concurrent submissions produced one approval. A separate fault queue stopped after three attempts. Outlook delivery remains open. |
| Canvas | Eight pages validated in Studio | The published three-screen QA app passed selected Player tests. Independent eight-page Player verification and phone runtime remain open. |
| SharePoint and Outlook | Partial | QA library upload and link verified. In-app upload and Outlook delivery remain open. |
| Power BI Project sources and DAX measures | Desktop CSV refresh verified | `src/power-bi` |
| Local structural and policy/routing acceptance tests | `VERIFIED` | `artifacts/acceptance-results.json` |
| Solution import, data migration, backups, source package | `VERIFIED` | Live managed/unmanaged exports, Canvas download, 16-record data re-export |
| Security | Blocked | Four independent identities and row-level authorization are unavailable. |
| GitHub | New release held | Existing public repository reviewed. See [release scope](docs/QA_RESULTS.md#release-scope). |

The formal application retains its historical license blocker. QA results are scoped to the isolated app.

## Architecture

Canvas App → Dataverse tables/security → Power Automate approvals → Outlook/SharePoint → Power BI (separate CSV import model). See [docs/architecture.svg](docs/architecture.svg) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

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
7. Run `node scripts/prepare-powerbi.mjs`, then open the generated PBIP in Desktop and refresh its five CSV tables.

Full steps and post-deployment checks: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Security

Dataverse roles are platform-enforced and must not be replaced by hidden Canvas buttons. Employees receive Basic access, managers Local access, finance Global approval read/record access, and administrators policy access. The deployment guide includes negative API tests and a least-privilege review. No token, password, private endpoint, or real company data belongs in this repository.

## Licensing and limitations

This project does not purchase a license, create a paid service, convert to a Managed Environment, or use a production environment. The existing unmanaged Developer environment is affected by Microsoft's December 15, 2026 suspension policy; durable exports are included for migration.
