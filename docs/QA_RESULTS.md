# Isolated QA results, December 21, 2026

The original matrix has **12 PASS, 2 PARTIAL, 1 BLOCKED**. The release is on hold. The public summary supersedes older snapshots for this increment. Runtime identifiers, account details, original captures and tenant-bound exports stay private.

| Scenario | Status | What was verified or remains |
|---|---|---|
| 1 Employee request | PARTIAL | Draft and same-record edits passed. A scoped submission completed. Independent Employee authorization and full page migration remain open. |
| 2 Expense details | PASS | Add, edit, reload, parent lookup, native SharePoint receipt upload and validated receipt link, and caller-scoped totals through 501 rows passed. |
| 3 Invalid input | PASS | 15 draft checks plus formal zero-amount denial with no application state, history or approval change. |
| 4 Policy and budget | PASS | Active, disabled and date checks, threshold, cap and over-budget routing, missing department and a live budget race passed in QA. |
| 5–11 Approval routes, decisions and revision | PASS | Seven scenarios exercised under one authorized test identity. |
| 12 Unauthorized operations | BLOCKED | Isolated ownership pilot exported. Four unassigned roles have extra SharePoint privileges to review. Independent access tests pending. |
| 13 Duplicate triggers | PASS | Two Player sessions, one version, one snapshot, one claim and one Manager history. A later submission was refused. |
| 14 Audit history | PASS | Linked decisions and deferred notifications verified. |
| 15 Recovery and delivery | PARTIAL | The fault queue uses conditional writes. Actual Outlook delivery and unattended recovery remain open. |

Supplemental checks are counted separately. **16 PASS** covers the five-table Desktop CSV report, **17 PARTIAL** covers responsive source with 390 px Player outstanding, and **18 PASS** covers solution export and unpack/repack. A separate eight-page export was created. Import alone did not establish Player readiness. No final release import is claimed.

## Expense evidence

The published QA app limit was 500 rows. The isolated service read 501 expenses totaling USD 632.31, one separate expense of USD 987.65 and an empty parent of USD 0.00. Player text and an independent Dataverse query agreed. No approval was created. The [annotated crop](expense-501-redacted.png) shows the count only. See the [procedure](DEVELOPMENT_GUIDE.md#expense-aggregation-beyond-the-client-limit).

The test uses a separate read-only branch scoped to three specific drafts. It does not establish unrestricted service access, consistent reads during concurrent edits, the limits of the legacy 5,000-row query, automatic refresh after writes, in-app binary upload or independent file permissions.

## Release scope

The three-screen QA app is still deployed. The initial Pages QA solution failed to open. A separate Business QA app saved in Studio was downloaded successfully with eight screens, seven table bindings and a corrected gallery formula. Standalone Player verification remains open. Conditional writes and pre-dispatch faults ran in an isolated Dataverse web resource. Original flows remain off. Private exports were read back for the policy, isolated QA and low-approval solutions. The project remains active. Historical packages contain organizational connection metadata and an expired signed reference. Keep them out of new distributions pending owner review.

## Current acceptance scope

The two-session check used one authorized account. The manager approved once through native Approvals. The protected request finished Approved v1. Three independently recomputed operation keys matched the persisted claim, Manager history and notification intent. The conditional Web API tests used a separate audit-backed test queue. The approval flow still uses connector CreateRecord and does not use the HTTP adapter for its parent update.

The budget test changed a synthetic department from USD 1,500.00 to USD 1,499.99 during a 30-second QA window. The request was refused and the original amount restored. This covers a concurrent change between reads. Cross-request atomic budget reservation, a separate null-budget row and a race after the last read remain outside the evidence. Missing department was the required-data case.

See the [annotated execution sequence](TESTING_ACCEPTANCE_GUIDE.md#formal-submission-and-concurrency).
