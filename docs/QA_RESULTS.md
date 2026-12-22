# Isolated QA results, December 21, 2026

The original matrix has **9 PASS, 5 PARTIAL, 1 BLOCKED**. The release is on hold. The public summary supersedes older snapshots for this increment. Runtime identifiers, account details, original captures and tenant-bound exports stay private.

| Scenario | Status | What was verified or remains |
|---|---|---|
| 1 Employee request | PARTIAL | Draft and same-record edits passed. Full employee submission remains open. |
| 2 Expense details | PASS | Add, edit, reload, parent lookup, native SharePoint receipt upload and validated receipt link, and caller-scoped totals through 501 rows passed. |
| 3 Invalid input | PARTIAL | 15 draft checks. Formal invalid submissions still need a no-write check. |
| 4 Policy and budget | PARTIAL | Real scoped approvals and 14 local cases. Cloud policy negatives and budget revision conflicts remain open. |
| 5–11 Approval routes, decisions and revision | PASS | Seven scenarios exercised under one authorized test identity. |
| 12 Unauthorized operations | BLOCKED | Four independent identities and record-level controls required. |
| 13 Duplicate triggers | PARTIAL | Sequential and stale replay checks passed. Same-version races and recovery remain open. |
| 14 Audit history | PASS | Linked decisions and deferred notifications verified. |
| 15 Recovery and delivery | PARTIAL | Live fault injection, retry reconciliation and mailbox delivery remain open. |

Supplemental checks are counted separately. **16 PASS** covers the five-table Desktop CSV report, **17 PARTIAL** covers responsive source with 390 px Player outstanding, and **18 PASS** covers solution export and unpack/repack. The QA export excludes a complete eight-page app. No final release import is claimed.

## Expense evidence

The published QA app limit was 500 rows. The isolated service read 501 expenses totaling USD 632.31, one separate expense of USD 987.65 and an empty parent of USD 0.00. Player text and an independent Dataverse query agreed. No approval was created. The [annotated crop](expense-501-redacted.png) shows the count only. See the [procedure](DEVELOPMENT_GUIDE.md#expense-aggregation-beyond-the-client-limit).

The test uses a separate read-only branch scoped to three specific drafts. It does not establish unrestricted service access, consistent reads during concurrent edits, the limits of the legacy 5,000-row query, automatic refresh after writes, in-app binary upload or independent file permissions.

## Release scope

The three-screen QA app is still deployed. The eight-page app, conditional writes and notification worker have local checks only. Original flows remain off. Private exports were read back for the policy, isolated QA and low-approval solutions. The project remains active. Historical packages contain organizational connection metadata and an expired signed reference. Keep them out of new distributions pending owner review.
