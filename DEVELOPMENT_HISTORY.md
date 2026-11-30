# Development history

## Original request

The complete request is preserved in [docs/ORIGINAL_REQUIREMENTS.md](docs/ORIGINAL_REQUIREMENTS.md).

## Timeline

| UTC phase | Start | End/status | Evidence and notes |
| --- | --- | --- | --- |
| Environment discovery | 2026-11-30 09:45 | 2026-11-30 09:51 | Found authenticated GitHub account and existing `hwen020/travel-desk-demo`; no Travel Desk checkout existed before this task. PAC was missing. |
| Original system inspection | 2026-11-30 09:47 | 2026-11-30 09:50 | Read workflow, policy, and tests from the separate repository without modifying it. |
| PAC setup | 2026-11-30 09:51 | 2026-11-30 09:52 | Downloaded signed Microsoft installer, installed PAC 2.16.1, then observed `No profiles were found`. |
| Solution generation | 2026-11-30 09:52 | 2026-11-30 09:58 | Generated seven Dataverse tables, six relationships, roles, choices, environment/connection definitions, and two cloud flows. |
| Packaging correction | 2026-11-30 09:53 | 2026-11-30 09:58 | PAC exposed schema issues; corrected Entity `Name`, global Option Set format, Role XML, and RootComponents until pack completed. |
| Canvas/Power BI/test assets | 2026-11-30 09:58 | 2026-11-30 10:00 | Added Power Fx, responsive screens, PBIP, synthetic records, and executable source/package checks. |
| Documentation/release preparation | 2026-11-30 10:00 | Pending publish | Added architecture, deployment, acceptance, history, metrics, postmortem, and release source. |

## Tool calls and commands

Sensitive values are intentionally omitted or redacted.

- PowerShell: enumerated `D:\prj`, `Get-Command`, versions of Git/Node/.NET/gh/PAC.
- GitHub CLI: checked authentication and repository inventory; cloned `hwen020/travel-desk-demo` read-only.
- PAC: `pac solution init`, `pac solution pack`, `pac auth list`.
- Node: generated source JSON/XML/YAML, parsed flows, and executed acceptance checks.
- GitHub public code/reference reads: Microsoft and PnP unpacked solution schema examples were used to correct entity, role, workflow, and option-set XML.

## Errors, retries, and causes

1. PAC command path was unavailable in a fresh shell after MSI install; used the absolute user-local `pac.cmd` path.
2. Solution pack rejected `Entity` because `Name` was an attribute rather than a child element; corrected to official unpacked shape.
3. Roles and Option Sets were initially embedded incorrectly, causing root-component errors; moved them to supported sharded component folders and corrected schemas.
4. Initial generator JavaScript had an unmatched reminder-flow brace; rewrote the object and reran `node --check`.
5. A source acceptance check showed reject handling was absent; added explicit rejected/returned branch handling.

## Human intervention

Required for:

- Microsoft account sign-in and tenant selection.
- Power Apps Developer Plan eligibility and tenant DLP review.
- Selecting live Dataverse/Outlook/SharePoint connections.
- Security-role user assignment and enabling flows.
- Building/saving the Canvas App so PAC can export a verified `.msapp`.
- Publishing/refreshing the Power BI report in a permitted workspace.

No request to purchase, use production, bypass DLP, or publicly expose tenant data was made.

## Final evidence policy

Only commands that actually completed are marked verified. Platform runtime, screenshots, email delivery, mobile execution, Power BI refresh, and round-trip import/export remain blocked until authenticated tenant execution.
