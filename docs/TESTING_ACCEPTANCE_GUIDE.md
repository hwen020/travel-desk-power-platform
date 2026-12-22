# Testing & Acceptance Guide

The authoritative original 15 scenarios and supplemental 16–18 are in
[TEST_REPORT.md](../TEST_REPORT.md). Current original results are 12 PASS,
2 PARTIAL and 1 BLOCKED. Existing real run and record evidence is in
[QA results](QA_RESULTS.md) and [HANDOFF](../HANDOFF.md).

## Cloud test procedure and remaining coverage

| Priority | Test | Required evidence |
|---|---|---|
| 1 | Expense total | Save invalidation, add/edit refresh, mixed currencies and legacy full-page denial |
| 2 | Policy/input | Existing negative cases reused; missing mapping/budget, whitespace, length and invalid submit, date boundaries; no state/version or native approval change |
| 3 | Concurrent claim | New authorized synthetic request, two sessions, one snapshot and one claim, distinct stage history keys, no duplicate native approval |
| 4 | Recovery | Inject failure before/after claim and history using isolated test; read persisted artifacts, conditional state reconciliation, notification unknown-state handling |
| 5 | Security | Four independently authenticated principals, allowed/denied read/write, cross-row access, stage assignment; separate user/team ownership migration |
| 6 | Remaining pages and supplemental | Actual deployed pages, responsive Player and final integrated solution readback |

## Local regression evidence

`node --test tests/qa-operation-key.mjs` and the targeted version-two definition
case in `tests/linked-qa-definition.mjs` check deterministic IDs, stage separation,
claim dependency and recovery decisions. These exercise local definitions and
decisions. Cloud collision, conditional update, notification delivery and
four-account security remain unverified. Do not mark Matrix PASS from local
test results alone.

## Independent policy fixture cases

Use `tests/qa-policy-matrix.mjs` as the synthetic acceptance oracle. Values are
integer cents: base amount 100000, threshold 100000, cap 500000 and budget
150000. Dates span 2027-01-01 through 2027-01-02. Exactly one active matching
policy is required. Cases include inclusive date/threshold, disabled, absent,
future, expired, above cap, above threshold, over-budget, missing employee,
missing budget, changed budget revision, invalid input, ambiguous policy and
negative aggregate. On every denial, the live test must confirm no submission
version, claim or approval change. A department modified-time recheck is in
the candidate; atomic reservation across separate requests is still pending.

## Recovery steps

1. Verify the exact current request/version and the prior claim and native approval.
2. Read deterministic Manager and Finance history IDs and queue intent.
3. A duplicate key or HTTP 412 requires reconciliation. Do not replace the winner.
4. If a notification might have been sent, keep the row in reconcile state until
   delivery is independently established. Only confirmed pre-send failures may
   retry, with a maximum of three failures and bounded backoff.
5. Use the generated manual reconciliation endpoint with the precise scope and
   an invoker connection. Actual mutation and email integration require the
   approved authenticated transport and real cloud tests.

## Repeatable checks for the eight pages

Run `node --test tests/canvas-pages.mjs` for reachability, decision write restrictions, parent refresh, and lookup bindings. For Player, record app version, account role, viewport and result at 390 px and desktop width for every row.

| Screen | Action | Expected evidence |
| --- | --- | --- |
| Employee Dashboard | Open as each mapped role and an unmapped account | Only the relevant workbench or administrator entries appear |
| New Travel Request | Enter spaces, fractional cents, reversed dates and a valid request | Invalid inputs write nothing. The valid request has a unique Draft v0 identity |
| Request History | Switch between employees and select a request | Selected parent belongs to the active employee |
| Expense Items | Open a draft then change its status in an isolated fixture | Saves stop on the stale draft. No stale amount survives failure |
| Manager Approval | Compare the pending list with native assignments | Only authorized decisions reach native approval history |
| Finance Approval | Check a low and a high route | Low never reaches Finance. Check the high transition and history |
| Policy Administration | Open with administrator and employee identities | Verify cap and threshold, then independently test denied table access |
| Audit History | Check ordering and match the flow correlation | Confirm event timestamps and reject unauthorized reads |

For the QA total use the existing two parents and independently compare 2 rows / USD 22 and 1 row / USD 5. For new isolated fixtures cover 4,999 and 5,000 rows, a continuation link, missing currency and a currency mismatch. Require explicit denial at the cap even without a continuation link. A green wrapper run alone is insufficient. Capture the parent action, list result and displayed response separately.

## December 21 result

The two existing parent reads passed after the active flow kept the caller-provided Dataverse connection. The displayed totals were USD 22.00 (two) and USD 5.00 (one). Switching parent invalidated the previous total. See the [annotated Player evidence](DEVELOPMENT_GUIDE.md#successful-repair-after-activation). Keep write invalidation, continuation and 5,000-row boundary open. Do not replay these two positive calls as a substitute for a boundary test.

Use `node --test tests/powerbi-data.mjs` to check the local model's five CSV inputs, unique keys, scope labels and relationships. Use `node scripts/prepare-powerbi.mjs` for an isolated local project. Desktop CSV refresh passed. Service publication remains outside that evidence.

## Additional live checks

[QA results](QA_RESULTS.md) records the three independent parent reads. Reconcile 500 × 1.25 + 7.31 = 632.31, a separate 987.65 and zero. Compare each response to the selected ID, verify no approval and preserve the action failure if the response is missing. Four Python tests cover local branch construction. Desktop reconciliation uses the runtime query outputs described in the [dictionary](../src/power-bi/DATA_DICTIONARY.md#desktop-checkpoint).

For the formal submit cases snapshot request status, version, claim, budget revision, approvals and history. Use fresh isolated fixtures for disabled and expired policies, overlapping policies, the exact effective dates, cap and one cent over, exact threshold and one cent over, budget exhaustion, stale revision and invalid fields. Require unchanged business state on denial. Over-budget routing requires Finance when otherwise eligible. Before any successful submit verify that native routing is restricted to the authorized QA identity.

## Formal submission and concurrency

Use the QA Player under Power Apps → Apps. Load the employee request gallery and select by the complete synthetic request number. Compare the Editing label with that number before invoking Submit saved QA draft. A previous result may remain on screen for several seconds. Match each result to its own flow start time, selection and final response. Capture the settled result. A transient screenshot for the missing-department case showed the previous result, so the final capture was explicitly marked retrospective.

![Zero amount blocked](submit-zero-redacted.png)

![No applicable policy](submit-policy-redacted.png)

![Above the cap](submit-cap-redacted.png)

![Concurrent budget change](submit-budget-redacted.png)

The four images show actual Player messages. Captions describe the private fixture and independent checks. Missing department produced the same general invalid-draft message as zero. The cap error lists several causes. Distinguish it by checking that the other fields were valid and the cap alone was exceeded. Compare both scoped FetchXML snapshots before the positive case. Six requests remained Draft v0, and no approval or audit existed.

For concurrency use the same new, eligible USD 91 request in two loaded sessions. Require the native trigger to match only that ID, name, Pending Manager status and version 1. Both runs started in the same second. The measured interval between Player invocations was 472 ms. The service returned one success and one failure. Submit the failed caller again before the manager responds. It must reject the stale draft.

![Losing submitter](dual-denied-redacted.png)

![Winning submitter](dual-accepted-redacted.png)

Open Power Automate → Approvals → Received. Match the synthetic number, ID and version to the pending record. With specific authorization, confirm one Approve response. Match exactly one snapshot, approval claim, manager decision, manager history and pending notification. Verify deterministic IDs from qa-operation-key.mjs. A successful parent run can contain an inner denial.

![Conditional create and ETag conflicts](qa-etag-redacted.png)

![Dataverse bounded retry and stop evidence](qa-retry-redacted.png)
