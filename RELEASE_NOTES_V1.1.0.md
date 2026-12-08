# Travel Desk Power Platform v1.1.0

## Verified cloud work

- Real `TravelDesk-Dev` solution import.
- Seven Dataverse tables and relationships.
- Four imported security roles.
- Real Canvas component import/download using a modern PAC 2.4 package.
- Two imported Draft cloud-flow definitions.
- Sixteen fictional records imported and re-exported.
- Live unmanaged and managed solution exports.
- Unmanaged export unpack/repack round trip.

## Explicit external blocker

The real Canvas Player reports:

> You need a Power Apps license to use this app.

The account's Power Apps AppPass entitlement is zero and the attempted 30-day trial did not activate. No paid license or Managed Environment conversion was attempted.

Microsoft's current deprecation policy suspends existing unmanaged Developer environments beginning December 15, 2026 and starts deletion January 15, 2027. This release therefore includes complete exports and data backups for migration.

## Not claimed as runtime-verified

- Canvas Player/App Checker/mobile execution
- Cloud-flow runs, Outlook notification, or SharePoint evidence
- Cross-user record-level RBAC
- Power BI refresh/publish

See `TASK_STATUS.json`, `TEST_REPORT.md`, and `docs/EVIDENCE_REGISTER.md`.
