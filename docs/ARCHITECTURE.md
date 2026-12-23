# Architecture

## Where the trust boundary sits

```text
Employee → Canvas → caller-scoped validation → Dataverse draft and snapshot
                                              ↓
Native manager task → conditional finance task → decision history → audit
Expense → request lookup → isolated SharePoint item
Five CSV extracts → Power BI Desktop model
```

The published QA path used a caller-provided Dataverse connection. The separate local candidate adds a delegated service, guarded draft transaction, four role projections, and an ETag-controlled notification queue. A checked-in workflow definition is not proof that its connection was bound. Only an existing webmail exchange establishes the cross-account receipt.

The clean schema requires a separate destination. Original organization-owned tables cannot be made equivalent to user-owned rows through Canvas filters. The new guard checks writes at the service boundary. Native decisions remain in Approvals. A worker stores an uncertain result before sending and waits for evidence after ambiguous failures. See [technical gates](TECHNICAL_COMPLETENESS.md).

## Components

1. **Canvas App** — employee, expense, history, manager, finance, and policy screens.
2. **Dataverse** — normalized records, relationships, status values, audit records, and security roles.
3. **Cloud flows** — submission trigger, amount/department policy selection, approval stages, reminders, notifications, idempotency, and failure scope.
4. **Microsoft 365** — Outlook for notifications; SharePoint for travel evidence metadata and file storage.
5. **Power BI** — Desktop CSV import model with four relationships and monthly reconciliation.

## Data model

- `Department 1--* Employee`
- `Department 1--* Travel Policy`
- `Employee 1--* Travel Request`
- `Travel Request 1--* Expense Item`
- `Travel Request 1--* Approval Record`
- `Travel Request 1--* Audit Log`

The isolated Canvas QA probe validated a Travel Request with a generated Dataverse
GUID, a synthetic request number, Draft status, an amount of USD 10.00 and submission
version 0. For this sequential QA probe, looking up the synthetic request number before
creation allowed a repeat click to reuse the same row. This check does not establish
uniqueness under concurrent creation or flow-level idempotency.

## Approval lifecycle

| Dataverse table | Primary key | Key data used by the solution |
| --- | --- | --- |
| Employee | `td_employeeid` | Department and Manager lookups, work identity |
| Department | `td_departmentid` | Department identifier, finance routing |
| Travel Request | `td_travelrequestid` | `td_name` request number, `td_status` Choice, `td_submissionversion` integer, `td_lastflowrunid` text, expected amount, dates and policy/employee lookups |
| Expense Item | `td_expenseitemid` | Travel Request lookup, amount and evidence metadata |
| Travel Policy | `td_travelpolicyid` | Scope/department lookup, activation, approval threshold and request cap |
| Approval Record | `td_approvalrecordid` | Travel Request lookup, stage and decision Choices, responder object ID, approval date and comment |
| Audit Log | `td_auditlogid` | Travel Request lookup, action, run ID, correlation ID, severity and event time |

Primary identifiers are GUIDs. The authoritative field names and types are
in `src/solution/src/Entities`. QA drafts use synthetic amounts, destinations
and policy records. Player changes Draft version 0 to Pending Manager version 1.
A flow claim records the run ID. Subsequent stages re-read request state and
version, write outcome history, then update final state and write audit events.
The isolated submission service already persists a per-version snapshot primary
key. A new source-only approval candidate creates a stable claim GUID before
the run-ID update and assigns distinct deterministic primary GUIDs to Manager
and Finance history rows for each version. The candidate is locally tested;
cloud import, concurrent collision and recovery verification remain pending.

`Draft → Pending Manager → Approved` for amounts at or below the configured single-approval threshold.  
`Draft → Pending Manager → Pending Finance → Approved` for higher amounts or over-budget cases.  
Any stage may produce `Returned` or `Rejected`; a returned request receives a new submission version and idempotency key when resubmitted.

## Trust boundary

### Four-account acceptance design

The imported role definitions and live approval routing are available. Independent
row isolation remains **BLOCKED**. The current Dataverse project tables are
organization-owned and their table privileges use Global depth. The live QA approval
used one authorized identity for both stages.

| Role | Intended access | Required negative check |
| --- | --- | --- |
| Employee | Create and edit own Draft/Returned requests and expenses; read own history | Cannot read another employee's requests or apply approval transitions |
| Manager | Read assigned requests and respond to Pending Manager | Cannot approve another manager's request or a Pending Finance request |
| Finance | Read assigned finance requests and respond to Pending Finance | Cannot approve before Manager or modify the submitted amount |
| Admin | Maintain policies and role routing; inspect audit as assigned | Cannot act as a pending approver without that separate role/assignment |

In a separate development environment, provision four independently signable
accounts with applicable entitlements. For row isolation, use user/team-owned
tables with Employee ownership and access-team grants for each assigned Manager
and Finance reviewer. Use business units for department boundaries only where
department-wide access is required. If the platform cannot change the existing
table ownership, migrate the synthetic fixture to replacement QA tables with
the required ownership and preserve lookup mappings. Keep reference data
read-only for non-admin roles and protect audit/history writes using the flow
service identity. Assign roles under Power Platform admin center → Environment →
Settings → Users + permissions. Test allowed and forbidden reads and writes as
each principal through both Player and the Dataverse API. Canvas visibility is
for usability. The flow must verify the responder and re-read the current
request state/version before writing history or changing status.

Canvas controls improve user experience but are not the authorization boundary. Dataverse table privileges and role assignment enforce read/write permissions. Cloud flows use connection references rather than embedded user-bound strings. Audit events include a correlation ID and flow-run ID.
