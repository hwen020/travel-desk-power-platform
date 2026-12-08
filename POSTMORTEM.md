# Postmortem

## Outcome

The independent source-controlled Power Platform project was created without modifying the existing Travel Desk repository. PAC successfully packed the Dataverse tables, security roles, Option Sets, relationships, and cloud-flow components. Local and source-level acceptance checks were added.

## Blockers

The real unmanaged Developer environment imported the solution, Canvas component, roles, flows, and 16 synthetic records. Runtime acceptance is blocked because the player reports **You need a Power Apps license to use this app**. PAC entitlement data reports AppPass capacity 0.0; no paid or trial activation is attempted.

Microsoft policy deprecates unmanaged developer environments. Existing instances suspend on 2026-12-15 and deletion begins on 2027-01-15. Managed Environment use requires premium rights not present for this account. The backups are therefore the durable deliverable.

## Decisions

- Never describe generated Power Fx or flow JSON as a deployed service.
- Keep flow state off in source until connection references are reviewed.
- Use synthetic `.invalid` email domains and clearly fictional people.
- Package source rather than inventing binary `.msapp`, `.pbix`, credentials, or screenshots.
- Continue source engineering and local verification while accurately preserving `BLOCKED` status.

## What succeeded

- Existing business requirements were extracted from the original Travel Desk without copying private/real data.
- Official PAC tooling was installed and used.
- Correct Dataverse unpacked component formats were derived from Microsoft/PnP references after real pack failures.
- Reproducible generation, tests, package command, CI workflow, and deployment script now exist.

## Next action

Do not retry the failed 30-day trial. Move/export the verified solution to an organization-provided licensed sandbox or premium environment if one is later authorized. Bind Dataverse/Outlook/SharePoint connections, turn on flows, run the platform matrix, and then publish `v1.1.0`.
