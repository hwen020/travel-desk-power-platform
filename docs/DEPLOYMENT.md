# Deployment guide

## Prerequisite boundary

Use a Power Apps Developer Plan or other non-production Dataverse environment. Do not use this repository to create a paid capacity, production environment, or public anonymous application. Tenant policy may block Microsoft 365, SharePoint, Outlook, Approvals, or Power BI connectors.

## Interactive Microsoft sign-in

```powershell
pac auth create --environment https://YOUR-ORG.crm.dynamics.com
pac auth list
pac auth select --environment https://YOUR-ORG.crm.dynamics.com
```

No password or token should be placed in scripts, command history committed to Git, or environment files.

## Import

1. Run `.\scripts\verify.ps1`.
2. Run `.\scripts\deploy.ps1 -EnvironmentUrl https://YOUR-ORG.crm.dynamics.com`.
3. Open **make.powerapps.com → Solutions → Travel Desk - Power Platform**.
4. For all four connection references, select approved owner connections.
5. Replace environment variables with the real developer SharePoint site/mailbox and intended policy defaults.
6. Assign fictional test users to the four Dataverse security roles.
7. Turn on the flows after connection and DLP review.
8. Build/save the Canvas App with the Power Fx formulas and screen inventory, then unpack it so an actual `.msapp` source is versioned.
9. Open `src/power-bi/TravelDesk.pbip`, bind DirectQuery to Dataverse, validate all seven measures, and publish only inside the developer tenant.

## Acceptance after sign-in

The local report covers source and packaging. Re-run live tests for:

- Unauthorized user receives Dataverse 403/no privilege.
- A duplicate row/version produces no duplicate approval/audit result.
- Outlook message is delivered to the fictional approved test mailbox.
- SharePoint receipt file resolves through its item ID.
- Failed connector action reaches the Catch scope and Audit Log.
- Power BI totals equal Dataverse query totals.
- Managed or unmanaged solution export can be unpacked and repacked.
- Manager/finance outcomes and return/resubmit survive a fresh session.

Capture real maker-portal/Power Apps screenshots only after those runs; do not relabel local screenshots as platform evidence.
