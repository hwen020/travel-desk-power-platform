# Data Model Guide

Generated from the version-controlled Solution entity XML. These are source definitions; cloud metadata can differ. The seven current tables are organization-owned.

## td_approvalrecord

| Logical field | Display label | Type | Required |
|---|---|---|---|
| "td_approvalrecordid" | Approval Record | primarykey | systemrequired |
| "td_name" | Approval Number | nvarchar | required |
| "td_travelrequestid" | Travel Request | lookup | none |
| "td_stage" | Approval Stage | picklist | none |
| "td_decision" | Decision | picklist | none |
| "td_approverobjectid" | Approver Object ID | nvarchar | none |
| "td_approvedat" | Approved At | datetime | none |
| "td_comment" | Comment | nvarchar | none |
| "td_durationminutes" | Duration Minutes | int | none |

## td_auditlog

| Logical field | Display label | Type | Required |
|---|---|---|---|
| "td_auditlogid" | Audit Log | primarykey | systemrequired |
| "td_name" | Event Name | nvarchar | required |
| "td_travelrequestid" | Travel Request | lookup | none |
| "td_actorobjectid" | Actor Object ID | nvarchar | none |
| "td_action" | Action | nvarchar | none |
| "td_oldvalue" | Old Value | nvarchar | none |
| "td_newvalue" | New Value | nvarchar | none |
| "td_correlationid" | Correlation ID | nvarchar | none |
| "td_flowrunid" | Flow Run ID | nvarchar | none |
| "td_occurredon" | Occurred On | datetime | none |
| "td_severity" | Severity | picklist | none |

## td_department

| Logical field | Display label | Type | Required |
|---|---|---|---|
| "td_departmentid" | Department | primarykey | systemrequired |
| "td_name" | Department Name | nvarchar | required |
| "td_code" | Department Code | nvarchar | none |
| "td_annualbudget" | Annual Travel Budget | money | none |
| "td_financeapproverobjectid" | Finance Approver Object ID | nvarchar | none |

## td_employee

| Logical field | Display label | Type | Required |
|---|---|---|---|
| "td_employeeid" | Employee | primarykey | systemrequired |
| "td_name" | Employee Name | nvarchar | required |
| "td_email" | Work Email | nvarchar | none |
| "td_entraidobjectid" | Entra Object ID | nvarchar | none |
| "td_role" | Application Role | nvarchar | none |
| "td_departmentid" | Department | lookup | none |
| "td_managerid" | Manager | lookup | none |

## td_expenseitem

| Logical field | Display label | Type | Required |
|---|---|---|---|
| "td_expenseitemid" | Expense Item | primarykey | systemrequired |
| "td_name" | Expense Description | nvarchar | required |
| "td_travelrequestid" | Travel Request | lookup | none |
| "td_category" | Expense Category | picklist | none |
| "td_amount" | Amount | money | none |
| "td_expensedate" | Expense Date | datetime | none |
| "td_receiptreference" | Receipt Reference | nvarchar | none |
| "td_sharepointitemid" | SharePoint Item ID | int | none |

## td_travelpolicy

| Logical field | Display label | Type | Required |
|---|---|---|---|
| "td_travelpolicyid" | Travel Policy | primarykey | systemrequired |
| "td_name" | Policy Name | nvarchar | required |
| "td_singleapprovalthreshold" | Single Approval Threshold | money | none |
| "td_requestcap" | Request Cap | money | none |
| "td_dailyhotelcap" | Daily Hotel Cap | money | none |
| "td_effectivefrom" | Effective From | datetime | none |
| "td_effectiveuntil" | Effective Until | datetime | none |
| "td_departmentid" | Department | lookup | none |
| "td_active" | Active | bit | none |

## td_travelrequest

| Logical field | Display label | Type | Required |
|---|---|---|---|
| "td_travelrequestid" | Travel Request | primarykey | systemrequired |
| "td_name" | Request Number | nvarchar | required |
| "td_employeeid" | Employee | lookup | none |
| "td_departmentid" | Department | lookup | none |
| "td_destination" | Destination | nvarchar | none |
| "td_businesspurpose" | Business Purpose | nvarchar | none |
| "td_startdate" | Start Date | datetime | none |
| "td_enddate" | End Date | datetime | none |
| "td_estimatedamount" | Estimated Amount | money | none |
| "td_policyid" | Policy Snapshot Source | lookup | none |
| "td_status" | Request Status | picklist | none |
| "td_submissionversion" | Submission Version | int | none |
| "td_idempotencykey" | Idempotency Key | nvarchar | none |
| "td_overbudget" | Over Budget | bit | none |
| "td_returnreason" | Return Reason | nvarchar | none |
| "td_submittedon" | Submitted On | datetime | none |
| "td_lastflowrunid" | Last Flow Run ID | nvarchar | none |

## Ownership and access

See [Architecture](ARCHITECTURE.md) for relationships, status transitions and the separate four-identity security migration. Existing QA organization-owned tables cannot establish per-user row isolation. The proposed user/team-owned replacement model is not deployed.

## Durable QA operation records (source candidate)

Reuse the existing `td_auditlog` table for immutable claim and queue intent rows.
The primary key `td_auditlogid` is a Dataverse GUID primary key; insertion by
CreateRecord must enforce duplicate primary-key rejection on the server. The
local generator supplies a deterministic ID for request GUID, version and
operation. The previously deployed policy snapshot already uses a stable ID;
the additional approval claim and notification queue require cloud acceptance.

| Existing field | Candidate use |
|---|---|
| `td_auditlogid` | Unique stable approval claim or notification intent GUID |
| `td_travelrequestid` | Parent request lookup |
| `td_action` | QA_APPROVAL_CLAIM, QA_NOTIFICATION_QUEUE, QA_FLOW_FAILED |
| `td_correlationid` | Request GUID and submission version |
| `td_flowrunid` | Actual winning or failed flow run |
| `td_newvalue` | Compact JSON state, failure count, bounded error and retry time |
| `td_occurredon` | Audit event UTC time |
| `td_severity` | Audit event severity |

`td_approvalrecordid` derives from the request/version/stage. CreateRecord is
used with connector retries disabled. Duplicate create must be reconciled by
reading the existing row and native approval; it must not replace history.
For mutable worker state, `dataverse-conditional.mjs` implements create-only
and ETag-conditional writes using an injected authenticated transport.
`qa-notification-worker.mjs` writes an unknown/in-flight state before sending,
then commits sent or a bounded retry/reconcile state. Both are locally tested.
The separate worker's authenticated service adapter, persistent attempt-event
audit and trigger are not deployed. The manual recovery Flow candidate reads
exact request, claim, outbox and history records for an authorized caller.

Platform references: [Dataverse create-only operations](https://learn.microsoft.com/power-apps/developer/data-platform/use-upsert-insert-update-record)
and [conditional operations](https://learn.microsoft.com/power-apps/developer/data-platform/webapi/perform-conditional-operations-using-web-api).

## Expense read contract and currency

The QA input is `expense-total|<approved parent GUID>`. The flow checks the caller and exact string before querying Travel Requests. The current design accepts synthetic Draft v0 parents only. Child rows must reference the same parent. A successful response contains passed, requestId, count and total. A failed read must invalidate the previous result. Do not save amounts or change a submission version during this read.

| Source column | Purpose | Reject when |
| --- | --- | --- |
| td_employeeid and td_departmentid | Map the draft to its employee and department | Employee is missing or differs from the signed-in mapping |
| td_effectivefrom and td_effectiveuntil | Include policies covering both request dates | No applicable policy or multiple matches on server |
| _transactioncurrencyid_value | Compare expense currency with the parent in the new local candidate | Parent currency is missing or any child differs |
| td_amount | Sum only validated rows | Missing, zero or negative in the local candidate |
| @odata.nextLink and page length | Detect an incomplete query | Another page exists or count reaches 5,000 |

The original branch from 1.0.0.9 uses the first expense currency for comparison and permits zero. The stricter local candidate has no cloud acceptance yet. A missing response after HTTP 401 conveys no count or amount. Never convert it to zero.

## Verified outcomes

The repaired invoker returned count 2 and USD 22.00, then count 1 and USD 5.00. Switching the selected request cleared the prior display. Neither result updates the request. Treat a transport failure, denied scope, and a permitted parent with zero rows as three distinct outcomes. Only the last can legitimately display zero.

The local Power BI package uses 2,403 request rows, 2,771 expenses, 1,905 approvals, eight departments and 1,827 dates. The checked-in model uses a neutral DataRoot. Local preparation copies the report and model before resolving the folder, preserving a path-free shared source. [Dataset preparation](../src/power-bi/DATA_DICTIONARY.md) explains the sample labels.

## QA aggregate in 1.0.0.11

The original branch requests up to 5,000 rows and rejects a full page or continuation. The new branch checks the caller and three allowed draft identifiers, reads parent currency and status, and applies the same parent filter to both expense queries. A TOP 1 lookup detects null or nonpositive amounts. Dataverse groups by transaction currency and returns count of primary keys, minimum amount and sum. Reject continuation, multiple currency groups and a currency mismatch. An empty group set for an authorized parent yields zero. The reads are separate and do not provide a transaction snapshot.

## Identity boundary

All seven project tables are organization-owned. Four imported roles had zero direct users and zero assigned teams at inspection. A global table permission would expose unrelated requests. Before adding principals, migrate sensitive records to a user/team-owned design in isolation. Map employee ownership to the request and children, grant the assigned manager access for that stage and grant finance only the routed records. Separate policy maintenance from approval and restrict audit writes to the service. Test read, update and direct receipt access as each principal, including reassignment and revoked access.

## Persisted keys and independent recovery records

| Operation | Table and uniqueness | Readback |
|---|---|---|
| Submission snapshot | td_auditlog primary ID equals the new request ID for version 1 | One row containing the policy decision and amount |
| Approval claim | td_auditlog primary ID from request, version and approval-claim | One row before the native action |
| Manager history | td_approvalrecord primary ID from request, version and manager-history | One Manager history after approval |
| Finance history | Separate finance-history operation | Candidate key defined. This low route never entered Finance. |
| Notification | td_auditlog primary ID from request, version and notification | One pending intent and a separate deferral event |

These are primary key constraints. There is no newly provisioned alternate key. A resubmission needs a new version-specific snapshot key. Never recycle the first key. Use operationId in scripts/qa-operation-key.mjs to derive the other identifiers. Compare server IDs to the computed values in protected storage.

The rehearsal uses seven fresh audit IDs with one test correlation. The first holds state, failures and nextRetry. Six immutable event rows record interruption, recovery, three failed attempts and the final stop. No test write targets the real queue, the request or its approval history. The browser validates WhoAmI, parent identity, Approved state and version before enabling operations. Organization ownership still prevents treating this application check as record-level authorization.

## Isolated ownership pilot

Run python -B scripts/build-qa-security.py with a new private output directory. Inspect the generated seven entities, relationships and four role files. Check for collisions in the destination and select the intended Developer profile before importing. Keep the pilot disconnected from the live tables.

```powershell
pac solution pack --folder $pilot --zipfile $privateZip --packagetype Unmanaged
pac solution import --path $privateZip
pac solution export --name TravelDeskQASecurityPilot --path $readback
pac solution unpack --zipfile $readback --folder $inspect
```

The exported pilot has user or team ownership for employees, requests, expenses, approvals and audit events. Departments and policies remain organization-owned. All 33 requested privileges on pilot tables matched. The service ignored the unmanaged inheritance flag. Each exported role additionally had Global privileges for CreateSharePointData, ReadSharePointData, ReadSharePointDocument and WriteSharePointData. Both user and team assignment queries returned no rows. Hold assignments until the administrator has reviewed these extra privileges, file permissions and cumulative grants. These privileges alone do not establish access to a file.

In Power Platform admin center → Manage → Environments → select the test environment → Settings → Users + permissions, inspect Users, Teams and Security roles. Use four separately licensed test accounts without inherited administrator access. Record effective rights after each role assignment. In a dedicated multi-user sandbox, use an owner team for immutable decisions and restricted audit rows. Give a manager time-limited read access to the assigned case and its children. Grant Finance the same scope only when routed. Revoke case shares when the stage closes. Restrict direct edits to draft data by server-side validation of status and owner changes. Enforce approval through the authorized service. Mirror grants and revocations in the document library. Verify denied direct record and file URLs with an unrelated employee before any migration. The original organization-owned tables remain unchanged.
