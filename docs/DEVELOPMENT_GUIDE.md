# Development Guide

## Contents

- [Successful repair and annotated results](#successful-repair-after-activation)

- [Actual development chronology](#actual-development-chronology)
- [Current source increment](#current-source-increment)
- [Eight-page source inventory](#eight-page-source-inventory)
- [Recovery and rollout](#recovery-and-rollout)
- [Evidence awaiting publication](#evidence-awaiting-publication)

## Actual development chronology

Use [Development history](../DEVELOPMENT_HISTORY.md) for the dated timeline and
[QA results](QA_RESULTS.md) for the actual Studio, Dataverse,
Power Automate, SharePoint and approval operations. The protected evidence IDs
are indexed in [HANDOFF](../HANDOFF.md). Reuse the published QA app, its two
flows and the private QA site. The formal app and flows have separate scope.

## Current source increment

- Studio > Tree view > ExpenseItems > Gallery Items: the failed comparison
  of a GUID with `Blank()` is replaced in the local source by a typed all-zero
  GUID comparison. Validate in Studio and preserve the already working literal
  filter if the platform rejects the candidate.
- The server total candidate uses the existing policy service, exact QA parent
  allowlist, invoker connection and bounded complete pages. It rejects negative,
  missing or mixed-currency values. The deployed 1.0.0.9 returned both verified QA totals. Later source changes require a separate
  reviewed deployment.
- `complete-policy-qa.mjs` checks the saved request, caller mapping, active
  effective policy, budget and amount constraints, and rechecks version and
  modified time before creating a snapshot. The scoped service now rechecks the department budget and draft version. The existing snapshot acts as a durable
  submission claim. Do not delete it to recover a partial submission.
- `scope-low-qa-approval.mjs` now creates a deterministic approval claim before
  updating the run ID, with distinct deterministic stage-history IDs. The QA deployment matched one new request and version. Readback confirmed the derived Manager history ID.

## Recovery and rollout

For a failed claim, read the audit row, native approval, stage history and
current request/version. `qa-operation-key.mjs` defines the reconciliation
decision contract. A completed history may permit a conditional state update;
an existing pending approval must be reused. Ambiguous native approval creation
or notification delivery requires reconciliation. A durable stage recovery
worker and CAS state update now have local reference implementations in
`qa-notification-worker.mjs` and `dataverse-conditional.mjs`. The generated
approval candidate persists a unique outbox intent; the generated manual
reconciliation entry (`build-qa-recovery-flow.mjs`) returns authorized durable
record evidence without side effects. The manual fault rehearsal ran against Dataverse. Unattended scheduling and mailbox delivery remain open. Never replay
completed A/B/C or low-amount records to test these changes.

Before deployment, export the existing QA Solution, review the scoped candidate,
restore the caller-provided connection after import, and verify exact trigger
scope. Capture before/after/error/validation images using the existing evidence
script. Follow [release scope](QA_RESULTS.md#release-scope) before pushing any
candidate. Raw screenshots and tenant-bound packages stay in protected storage.

## Eight-page source inventory

| Page | Runtime evidence | Source gap / next operation |
|---|---|---|
| Employee Dashboard | QA landing/navigation only | Full role dashboard, independent identity verification |
| New Request | Free-input QA draft/save/edit/policy/submit and return/resubmit verified | Source button now saves Draft v0; bind general validated server submit endpoint before deployment |
| Expense Details | QA add/edit/reload, receipt link verified | Both Player totals passed. 501-row boundary passed. Write invalidation pending |
| Request History | QA employee history selection and same-GUID edit verified | Dedicated page source filters employee lookup; publish and verify |
| Manager Approval | Native Approvals real responses verified | Workbench source now links native portal; assigned row security and page runtime pending |
| Finance Approval | Native Approvals real responses verified | Same workbench gap; no direct client status Patch |
| Policy Management | Real isolated policy data validated via service | Gallery source present, admin editing and independent admin identity pending |
| Audit History | Actual Dataverse history verified via PAC | Gallery source present; role-scoped Player access pending |

The local role fallback is Unassigned when no employee mapping exists. Canvas
filters are usability controls; the current organization-owned tables still
require a separate server-side ownership migration before multi-user release.

## Evidence awaiting publication

The following historical evidence queue predates the reviewed crops. Keep any missing originals marked unavailable.
The following exact capture folders are indexed for later access, redaction and
annotation. Use screenshots only for the operation recorded by the capture.

| Capture folder | Caption and annotation target |
|---|---|
| `20261221T0029181700706Z-failed` | InvalidTemplate; highlight failed Condition and Boolean parse error |
| `20261221T0037039747552Z-passed` | Low amount response; highlight approval result |
| `20261221T0531235755795Z-passed` | Manager returned v1; highlight response |
| `20261221T0546485208502Z-passed` | Revised same record; highlight USD125 and save notification |
| `20261221T1019407320335Z-passed` | Actual v2 successful run; highlight run outcome |
| `20261221T1021284302744Z-passed` | Stale run guard; highlight Condition False |
| `20261221T1654498296947Z-passed` | Actual SharePoint upload; highlight filename |
| `20261221T1655473053609Z-passed` | Library native item ID; highlight ID column |
| `20261221T1706458318721Z-passed` | Invalid receipt ID rejected; highlight error |
| `20261221T1707298032057Z-passed` | Valid receipt ID linked; highlight success |

Before public use, irreversibly cover organizational identity, mailbox, URL,
environment, app, record and approval identifiers and unrelated browser tabs.
Retain original private captures unchanged. No redacted image is claimed until
its contents have been inspected.

## December 21 published expense total checkpoint

The Gallery Items formula compares the primary GUID with a typed all-zero GUID in empty-parent mode. Studio reported no formula errors, saved at 14:27:49 Pacific, and reported Publish successful. Evidence `20261221T2228510060303Z-deployed`. In the existing Player, use the latest-version Refresh notification and QA expense details. Calculate server total appeared (`20261221T2230146154085Z-passed`). At that earlier checkpoint the policy/total flow was Draft. Its run-only connection change returned to owner-provided after refresh despite Save and OK; runtime acceptance remains open. Protected evidence `20261221T2231594113286Z-fixed` is an intermediate connection dialog capture, not persisted-configuration proof.

### Flow activation nesting failure

Flow details confirmed caller-provided execution (The user who runs the flow); PAC confirmed `runtimeSource: invoker` and Active connection reference. In Flow checker, expand This flow is off and select Turn this flow on. The service rejected four accumulation actions at nesting level 9 (maximum 8). Evidence `20261221T2239100290434Z-failed`. The original policy and expense branches were separated into sequential siblings in `scripts/add-qa-expense-total.mjs`; the policy branch remains identical, and only an exact independently authorized expense call replaces its default denial. `tests/qa-policy-definition.mjs` checks this and the generator enforces depth <=8 with top-level depth zero. An isolated 1.0.0.9 repair package was generated, with the original package retained for rollback. Later activation and Player results are recorded below.

The 1.0.0.9 import and activation succeeded (`20261221T2243344259285Z-deployed`). Open the first new run, Expand all action groups, Zoom view to fit, select Read expense total parent. HTTP 401 Unauthorized, initial failed run; evidence `20261221T2246230284060Z-failed`. Studio > More > Power Automate > existing QA flow > More options > Refresh, Save and Publish (`20261221T2248560648148Z-deployed`), Player latest-version Refresh. Retry still failed closed (`20261221T2250105674214Z-failed`). The later active-flow repair is recorded below.

## Reproducing the December 21 binding repair

1. In TravelDesk-Dev identify the isolated QA Studio tab and the same app in PAC. Back up the app with `pac canvas download --name "<QA display name>" --file-name "<protected folder>/before.msapp"`. Keep the downloaded package private.
2. In the failed run expand Validate and Expense total authorized. Open Read expense total parent. Record the HTTP status and the reason field alone. A handled error can leave the run green.
3. After Refresh alone failed, use Power Automate → the QA policy flow → More options → Remove from app. Use Add flow and select the same instant flow. This changes the app binding only. Keep Dataverse provided by the caller. [Microsoft's V2 trigger guidance](https://learn.microsoft.com/en-us/troubleshoot/power-platform/power-automate/flow-creation/known-issues-power-apps-v2-trigger) describes this sequence.
4. Check formulas, save and compare the saved application with the backup. All five YAML entries matched here. Confirm the exact app and Developer environment in the publish dialog. In Player accept the latest-version prompt before testing. Restore the previous app version if pages or formulas change unexpectedly.

![Retrospective crop of the second failed run showing Unauthorized](expense-401-redacted.png)

This annotated crop was captured retrospectively from the second run detail panel. Only the status label was retained. The diagnostic caption comes from the action output. The protected original remains separate.

### Building the eight-page candidate

Run `node scripts/build-canvas-source.mjs --bindings-only` to regenerate the seven local bindings. The full build invokes PAC before copying the compiled app into solution source. Run it in an isolated checkout because it updates the solution binary and metadata. Verify the copied file hash and unpack to a new folder. Check eight screen files plus App. PAC warns that Experimental layout is deprecated. Conversion to the current source layout and Studio validation are separate work.

The QA backup has three screens. Keep its working receipt and flow bindings during migration. The portable Expense Items screen intentionally shows Total unavailable until an authorized service is attached. No client Sum is presented as a full total.

![QA publication confirmation cropped to the status text](qa-publish-redacted.png)

The deployment capture is from the publication step. The latest Player subsequently rejected the total. The 15:31 run repeated the same authorization-header error after the binding replacement. Do not repeat a refresh or replacement without new evidence.

## Successful repair after activation

The run-only setting had to persist on the active QA flow. Open the flow details, confirm On and verify the Run-only user section shows no sharing. Use Edit within that section. In Connections Used select Microsoft Dataverse → Provided by run-only user. Acknowledge OK before Save. Reload details, open the same section, and verify the selection persists with Save disabled. Check the workflow is still Activated. Do not rely on the exported invoker property or the plan label alone.

In the existing published Player select QA expense details. Load the first approved parent, verify its identifier privately, and select Calculate server total. Load the second parent and check that the first amount disappears before recalculating. Compare both responses to independent Dataverse results.

![First QA parent returned two expenses totaling USD 22](expense-parent-1-redacted.png)

![Second QA parent returned one expense totaling USD 5](expense-parent-2-redacted.png)

These are annotated crops of the live results captured during validation. The original “1 rows” label remains visible for traceability. Correct the singular form at the next app revision. The connection-setting screenshot is unavailable. No live batch-limit verification is implied.

## Expense aggregation beyond the client limit

1. Check MaxGetRowsCount in the downloaded QA app (500). Export the active policy solution and verify the caller connection in the active flow. Keep the formal app and approvals unchanged.
2. Use scripts/build-expense-fixtures.py in a protected directory. Require an empty collision query before importing. Verify three Draft v0 parents and 502 child rows. Reserve the empty and single-row parents as controls.
3. Build the restricted service extension with scripts/extend-qa-boundary.py from the verified 1.0.0.9 export. Version 1.0.0.10 failed inside Dataverse with HTTP 400, 0x80060888. A countcolumn over Money returned Int32 where the serializer expected Money. Inspect the failing action even when the outer run completes.
4. Version 1.0.0.11 counts primary keys and checks invalid amounts separately. After import verify activation and the run-only connection. Use the published Player, load each authorized draft, check that the old result disappears and select Calculate server total. Match the returned identifier privately to the selected record.
5. Compare the results to independent grouped FetchXML and inspect the exported definition. Preserve the previous solution version for rollback. Do not reuse these drafts for submission.

![Retrospective crop of the Player row count](expense-501-redacted.png)

The window clipped the amount. The crop documents only the 501 rows. The Player text and independent totals are recorded in [QA results](QA_RESULTS.md). The single-row screenshot and successful inner-action screenshot are missing. A failed-action capture is retained privately.

## Desktop report repair

Desktop rejected the report without themeCollection. Supply an empty collection, omit the unused null connection and keep CSV source column names unquoted. After refresh the chart repeated the grand total every month. Check the four business relationships in Model view. Restore the active many-to-one StartDate to Date relationship and apply the monthly measure in TravelRequest.tmdl. Refresh, compare January 2024 against USD 64,935.28 in Executive Overview, and verify all grouped outputs before saving the private copy. See [reconciliation](../src/power-bi/DATA_DICTIONARY.md#desktop-checkpoint).

## Reproducing the submission guard and recovery tests

### Scope and deployment

1. In Power Apps → Solutions open the isolated QA policy solution. Record the version, exact environment, current invoker and active state. Export the unmanaged rollback package. In Power Automate confirm the run-only connection is provided by the caller. Keep the formal app and workflows untouched.
2. Provision six new synthetic Draft v0 records with distinct random request IDs and a dedicated employee department. Use the private manifest field ids with keys ZERO, END, MAP, CAP, RACE and CLAIM. The values respectively represent zero amount, dates outside the policy, missing department, USD 5,001, USD 99 and USD 91. Require a zero-collision query, verify each lookup and check for zero history before deployment. The valid submission needs an authorized native approval recipient.
3. From the protected working directory use the repository tooling below. Keep output files in a private directory. Never distribute an exported workflow, the native resource bundle or the manifest.

```powershell
python -B scripts/build-qa-submit.py $guard12 $scope $candidate
pac solution import --path $candidate --activate-plugins --async --max-async-wait-time 8
pac solution export --name TravelDeskQAPolicyRuntime --path $readback
pac solution unpack --zipfile $readback --folder $review
```

The example starts from the archived 1.0.0.12 scaffold. Do not import it over a newer version. Generate a fresh increment after comparing the current export. Check all request and submit expressions for the exact allowlist, both expense branches for equality and the connection for impersonation.source = invoker. The first deployment returned a generic failure on zero. Version 1.0.0.14 returns the negative decision only when validation succeeded and passed is false. Only Mark_submitted success can return submitted = true.

4. Generate the linked workflow with scripts/scope-low-qa-approval.mjs from a private, authorized version-one scaffold. Inspect the held filter before activation. Restrict the released trigger to the new exact GUID and name, Pending Manager and version 1. Disable native email and reassignment in the QA copy. Require one approved recipient, a matching submission snapshot and run concurrency of one. The claim runs before Update_a_row. Manager and Finance history use distinct keys. After export compare the complete definition against the reviewed candidate.
5. Follow the [actual test sequence](TESTING_ACCEPTANCE_GUIDE.md#formal-submission-and-concurrency). The 30-second delay exists only for the isolated RACE fixture. Record the QA budget before changing it, inspect the intervening revision and restore only if the value is still the test write. Keep all real decision IDs private.

### Dataverse recovery web resource

Under Solutions create a separate unmanaged QA solution with an HTML web resource. The private input to scripts/assemble-qa-recovery.py contains user, organization, request, number, intent, test and events. Use the actual authorized IDs and the linked notification key. Allocate seven new GUIDs for test and six events. Keep the generated files outside Git. The Python builder loads the conditional transport, retry policy and worker, checks the JavaScript syntax with Node and writes recovery.html.

The solution root for type 61 must use the resource schemaName. Using only an ID failed at import. The XML declaration uses utf-8. Open the resource in the signed-in Dataverse environment. WhoAmI, approved parent version, exact test request and linked intent must match before buttons appear. The resource writes only the new audit keys. No mail transport is configured.

```javascript
const etag = entry['@odata.etag']
const result = await transport.updateObserved('td_auditlogs', test, etag, {
  td_newvalue: JSON.stringify({ state: 'unknown', failures: 0 })
})
if (result !== 'UPDATED') throw new Error('Reconcile the existing claim')
```

Select initialize once. A duplicate conditional create and competing stale worker should both return 412. Resume only after confirming the injected interruption preceded dispatch. Select attempt, observe the persisted nextRetry and check that an early retry is refused. After the 60-second and 120-second waits invoke the next attempts. Select verify. Require three failures, no fourth dispatch, and unchanged live notification content and ETag. The solution readback matched the locally reconstructed resource.

### Eight-screen Studio workflow

The initial isolated solution import used the older Experimental format. The cloud accepted the component but Player failed to publish it. A second import with a modified resource cache returned ErrOpeningDocument_UnknownError. The working editor path preserved the complete native resource file and used the current page sources. Use a private directory, Python with PyYAML, and the updated policy collection name td_travelpolicys.

```powershell
python -B scripts/build-qa-pages.py $freshStage
pac canvas pack --layout Experimental --sources "$freshStage/app" --msapp $packedEight
pac canvas unpack --msapp $workingQA --layout SourceCode --sources $native
python -B scripts/modernize-qa-pages.py $packedEight $nativeResource $modern
pac canvas pack --layout SourceCode --sources $modern --msapp $studioInput
```

Open [Apps → Import app → From file](https://learn.microsoft.com/en-us/power-apps/maker/canvas-apps/export-import-single-app) in the same Developer environment. Select the local candidate. Inspect all eight names in Tree view. Add Approval Records and Audit Logs using Data → Add data → Tables in the current environment. Keep the existing five native data sources. In App checker → Formulas inspect the first error by property. On ExpenseItems the gallery's Self.Selected caused 22 cascading errors. The repaired formula cleared all 22 in Studio.

```powerfx
Set(varEditingExpense,ThisItem);
Reset(txtExpenseDescription);
Reset(txtExpenseAmount);
Reset(dpExpenseDate);
Reset(txtReceiptReference)
```

Save only to the isolated target. A read-only notice followed the first Save as. The independent Travel Desk Business QA app appeared in the cloud inventory after a delay. The separate Pages QA solution still held the older version. Verify the correct target with the commands below.

```powershell
pac canvas list
pac canvas download --name "Travel Desk Business QA" --file-name $privateDownload
python -B scripts/verify-qa-pages.py $privateDownload
```

The downloaded standalone app passed this check. Dataverse canvasapp lookup by display name did not return a solution component. Keep the standalone document and the failed solution package separate. Review accessibility and performance separately. The standalone eight-page Player and 390 px run are still open.

### CI and rollback

Run the exact test commands in .github/workflows/validate.yml on each increment. Also pack the isolated candidate, inspect root components, compare readback and verify the runtime. Stage only reviewed source, tests, guides and annotated evidence. Check both Git identities, the staged diff and public artifact boundary. Push only the authorized SHA and match the Actions head SHA. A successful source job gives no runtime assurance.

For rollback stop new QA entry, preserve running IDs and export the current package. Restore a known good app version from Apps → Details → Versions and publish only after checking its identity. For an unmanaged workflow repackage the previous scoped definition with an appropriate new version. Validate caller permissions, exact trigger and queue state before enabling. Do not replay an approval or delete a durable claim to force a retry. No production rollback was necessary.
