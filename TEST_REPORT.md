# Acceptance report

Executed artifact: `artifacts/acceptance-results.json`.

## Executed truthfully

The repository's Node tests execute policy validation, threshold routing, source assertions, mobile-layout assertions, security-component checks, flow-error/idempotency assertions, Power BI measure presence, and PAC artifact existence. Current results are recorded from an actual run and are not estimated.

## Platform matrix

| # | Scenario | Local/source | Live tenant |
| --- | --- | --- | --- |
| 1 | Normal submission | PASS | BLOCKED |
| 2 | Invalid amount | PASS | BLOCKED |
| 3 | Over budget | PASS | BLOCKED |
| 4 | Low amount, manager only | PASS | BLOCKED |
| 5 | High amount, manager + finance | PASS | BLOCKED |
| 6 | Rejection | Source covered | BLOCKED |
| 7 | Return to modify | Source covered | BLOCKED |
| 8 | Resubmit | Source covered | BLOCKED |
| 9 | Unauthorized access | Role/package covered | BLOCKED |
| 10 | Duplicate trigger protection | Source covered | BLOCKED |
| 11 | Approval record integrity | Source covered | BLOCKED |
| 12 | Notifications/failure handling | Source covered | BLOCKED |
| 13 | Mobile layout | Formula covered | BLOCKED |
| 14 | Power BI metric consistency | Measures covered | BLOCKED |
| 15 | Solution export/import round trip | Pack VERIFIED; import/export BLOCKED | BLOCKED |

## Why live runtime is blocked

PAC CLI reports no authentication profile. `DEMO`, `PARTIALLY_COMPLETED`, and `BLOCKED` status are retained rather than misrepresenting the solution as a deployed tenant application.
