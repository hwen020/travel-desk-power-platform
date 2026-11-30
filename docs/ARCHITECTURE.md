# Architecture

## Components

1. **Canvas App** — employee, expense, history, manager, finance, and policy screens.
2. **Dataverse** — normalized records, relationships, status values, audit records, and security roles.
3. **Cloud flows** — submission trigger, amount/department policy selection, approval stages, reminders, notifications, idempotency, and failure scope.
4. **Microsoft 365** — Outlook for notifications; SharePoint for travel evidence metadata and file storage.
5. **Power BI** — DirectQuery-ready measures and department/month trend visuals.

## Data model

- `Department 1--* Employee`
- `Department 1--* Travel Policy`
- `Employee 1--* Travel Request`
- `Travel Request 1--* Expense Item`
- `Travel Request 1--* Approval Record`
- `Travel Request 1--* Audit Log`

## Approval lifecycle

`Draft → Pending Manager → Approved` for amounts at or below the configured single-approval threshold.  
`Draft → Pending Manager → Pending Finance → Approved` for higher amounts or over-budget cases.  
Any stage may produce `Returned` or `Rejected`; a returned request receives a new submission version and idempotency key when resubmitted.

## Trust boundary

Canvas controls improve user experience but are not the authorization boundary. Dataverse table privileges and role assignment enforce read/write permissions. Cloud flows use connection references rather than embedded user-bound strings. Audit events include a correlation ID and flow-run ID.
