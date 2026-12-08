# v1.1 deployment checkpoint

Updated: 2026-12-08 18:25 Pacific.

## Safe repository resume point

The commit containing this file is a checkpoint, not a final v1.1 release.

### VERIFIED in the real Developer environment

- PAC authenticated to the intended developer organization and matched friendly name, environment ID, organization ID, Dataverse URL, and account.
- Seven Dataverse tables and eight custom relationships imported and published.
- A genuine Canvas `.msapp` was built with PAC, imported as solution component `td_traveldesk_00001`, published, listed as **Travel Desk**, and downloaded back from the cloud.
- Four Dataverse security roles imported and published.
- Environment-variable files imported through the `EnvironmentVariables` component format.
- Two modern cloud flows imported and published as Draft:
  - `TD-TravelRequestApproval`
  - `TD-ApprovalReminder`
- Multiple live unmanaged solution exports completed.

### COMPLETED in source

- Eight Canvas screens: Employee Dashboard, New Travel Request, Expense Items, Request History, Manager Approval, Finance Approval, Policy Administration, Audit History.
- Dataverse data-source metadata for Travel Requests, Expense Items, Travel Policies, Approval Records, Audit Logs, and Employees.
- Flow definitions include manager routing, finance threshold path, reject/return branch, idempotency guard, reminder, audit, notifications, and catch scope.
- Reproducible scripts:
  - `scripts/generate-source.mjs`
  - `scripts/build-canvas-source.mjs`
  - `scripts/verify.ps1`

### PARTIALLY_COMPLETED

- Canvas package is cloud-imported and downloadable, but Power Apps Studio validation/save has not completed. The Maker home blanked initially; direct Edit actions did not navigate reliably.
- Environment variables are present in imported/unpacked solution output, but flow parameters currently use typed defaults after Dataverse repeatedly failed to resolve environment-variable metadata during workflow import.
- Security roles are valid for organization-owned tables using Global depth. Row-level employee isolation is therefore not yet verified and cannot be represented as if it were.

### BLOCKED

- Connection state: Standard Approvals is Connected; Dataverse and Outlook report Reconnect; SharePoint is not created.
- Flow activation, email delivery, approval runs, SharePoint evidence, and failure-run evidence.
- Cross-account RBAC; no additional test account is available.
- Power BI Desktop validation and Dataverse reconciliation.
- Canvas 390px mobile execution and deidentified screenshots.

### License and environment diagnosis — 2026-12-08

- Real Player evidence: `You need a Power Apps license to use this app`.
- Trial page no longer provides a working trial entitlement for this account; repeated activation is not attempted.
- PAC licensing reports AppPass allocated/available `0.0`.
- Environment is Developer and Managed=`No`.
- Microsoft policy: unmanaged Developer environments suspend on 2026-12-15 and deletion begins 2027-01-15. Migration or conversion requires appropriate premium/Managed Environment rights.
- Conversion and paid licensing are not attempted.

### Verified cloud backup

- Live unmanaged and managed solution ZIP exported.
- Live Canvas `.msapp` downloaded.
- 16 fictional records imported and exported across all seven custom tables.
- Live unmanaged export unpack/repack completed.
- Backup ZIP/MSAPP privacy scan found zero tenant/account/token patterns.

### Updated immediate resume path

1. Do not reopen/retry the Power Apps trial.
2. Preserve `artifacts/v1.1-backup-20261208`.
3. If an organization-provided licensed sandbox is later available, import the unmanaged solution and synthetic-data ZIP there.
4. Otherwise publish v1.1 as `PARTIALLY_COMPLETED / BLOCKED_BY_LICENSE`, retaining all source and cloud exports.

### Actual cloud-side failures and fixes

1. Missing `EntityRelationshipType` — fixed with full one-to-many relationship metadata.
2. Missing primary name — fixed with PrimaryName display mask and required metadata.
3. Option-set collision — converted to valid local choice metadata.
4. Missing self-manager relationship — added.
5. Canvas source format 0.24 failed PAC 2.16.1 — unpacked a genuine `.msapp`, upgraded to 0.30, and rebuilt.
6. Canvas solution component missing `CanvasApps` marker/background image — fixed and imported.
7. Organization-owned tables rejected Basic/Local privilege depth — valid Global roles imported; row-level limitation documented.
8. Flow client data lacked `schemaVersion` — fixed.
9. Flow connection references were malformed — fixed using exported Dataverse shape.
10. Environment variables required `EnvironmentVariables` marker, legacy definition files, and values JSON.
11. Environment-variable metadata could not be resolved by workflow import — temporarily removed flow metadata binding while retaining source variables and typed parameters.

### Immediate resume steps

1. Run `pac org who` and confirm the selected organization remains the intended `TravelDesk-Dev`.
2. Run `pac connection list`.
3. Complete only the required Microsoft connector consent in Maker.
4. Open **Solutions → Travel Desk - Power Platform → Connection references** and bind Dataverse, Approvals, and Outlook to authorized owner connections.
5. Turn on flows after binding; keep notification recipients limited to the signed-in account.
6. Load `data/seed-data.json` using a Dataverse-authorized data operation.
7. Open the live **Travel Desk** app from Power Apps Maker, validate, save, publish, and run the 390px/mobile test.
8. Re-download/unpack the Studio-validated app and replace `src/canvas-app/TravelDesk`.
9. Execute the 18 platform acceptance scenarios and update `TEST_REPORT.md`.
10. Export final unmanaged and managed solution packages; run secret/tenant-data scans; publish v1.1.0 without moving v1.0.0.

### Do not repeat

- Do not recreate the repository, environment, solution, tables, roles, Canvas app, or workflows.
- Do not re-authenticate unless PAC profile validation fails.
- Do not change the developer organization.
- Do not delete the existing solution or environment to fix row-level ownership.
