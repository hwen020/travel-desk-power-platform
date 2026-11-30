# Postmortem

## Outcome

The independent source-controlled Power Platform project was created without modifying the existing Travel Desk repository. PAC successfully packed the Dataverse tables, security roles, Option Sets, relationships, and cloud-flow components. Local and source-level acceptance checks were added.

## Blockers

The local machine had no PAC authentication profile and no accessible tenant could be discovered without interactive Microsoft authorization. This prevented actual solution import, Canvas App save/export, cloud-flow execution, connector binding, Dataverse RBAC API testing, Power BI refresh, and authentic screenshots/video.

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

## Next action after login

Run `pac auth create`, import in a developer environment, bind connections, assign roles, enable flows, save/unpack the actual Canvas App, refresh the Power BI project, execute the live acceptance matrix, capture genuine evidence, and only then mark runtime scenarios `VERIFIED`.
