# Acceptance report

Updated: 2026-12-08.

## Real totals

| Layer | Passed | Failed | Blocked |
| --- | ---: | ---: | ---: |
| Local/source/package | 16 | 0 | 0 |
| Real Dataverse import/data export | 7 table exports, 16 records | 0 | 0 |
| Real solution portability | 1 unmanaged round trip + 1 managed export | 0 | 0 |
| Canvas runtime/App Checker/mobile | 0 | 0 | 18 scenarios/3 runtime classes |
| Cloud flow execution | 0 | 0 | 2 flows |
| Cross-user RBAC | 0 | 0 | 1 class |
| Power BI runtime | 0 | 0 | 1 class |

## Scenario status

| # | Scenario | Evidence/status |
| --- | --- | --- |
| 1 | Employee creates request | Source/local PASS; Player BLOCKED_BY_LICENSE |
| 2 | Expense details | 2 real Dataverse Expense Item rows imported/exported; Canvas runtime BLOCKED |
| 3 | Invalid amount | Local/source PASS |
| 4 | Policy and budget | Policy/request rows verified in Dataverse; runtime check BLOCKED |
| 5 | Low-amount single stage | Local/source PASS |
| 6 | High-amount multi-stage | Local/source PASS, finance decision source test added |
| 7 | Manager approval | 1 real synthetic manager Approval Record imported/exported |
| 8 | Finance approval | Source covered; Flow runtime BLOCKED |
| 9 | Rejection | 1 rejected synthetic request and audit row imported/exported |
| 10 | Return for revision | Source covered; runtime BLOCKED |
| 11 | Resubmit | Source covered; runtime BLOCKED |
| 12 | Unauthorized operation | BLOCKED; no second account and organization-owned tables currently use Global privilege depth |
| 13 | Duplicate trigger prevention | Source covered; flow runtime BLOCKED |
| 14 | Audit log integrity | 3 real Audit Log rows imported/exported |
| 15 | Notification/failure handling | Catch/notify source covered; connector authorization and runtime BLOCKED |
| 16 | Power BI data consistency | PBIP measures/source covered; Desktop refresh BLOCKED |
| 17 | Desktop/390px mobile | Source responsive formulas present; real app blocked before UI by license |
| 18 | Solution portability | VERIFIED: live unmanaged and managed export, unmanaged unpack/repack |

## License evidence

The real Power Apps Player shows **You need a Power Apps license to use this app**. No repeated trial attempt is made. PAC entitlement inspection reports `AppPass` capacity/allocated/available quantity `0.0`.

## Dataverse evidence

PAC `data import` imported 16 records across seven custom tables in 9.44 seconds. A later PAC data export confirmed:

- Departments 2
- Employees 3
- Policies 1
- Travel Requests 3
- Expense Items 2
- Approval Records 2
- Audit Logs 3

## Security truth

The four roles are real Dataverse roles, but their tables are organization-owned, so imported privileges are Global where Dataverse requires it. This is table-level authorization, not record-level employee isolation. Cross-user RBAC remains BLOCKED and is not reported as passed.
