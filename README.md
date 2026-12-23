# Travel Desk · Power Platform

Travel Desk demonstrates employee expense submission, policy and budget checks, native approval routing and operational recovery. It uses synthetic data. The case study distinguishes the original QA deployment from the isolated technical candidate.

| Evidence | Result | What it establishes |
|---|---|---|
| Expense boundary | 501 rows · USD 632.31 | A server total beyond the 500-row client setting, reconciled by request |
| Submission race | 472 ms apart · one manager task | Two Player sessions competed on one version |
| Communication | One employee-to-manager webmail receipt | Operator-assisted delivery. Automated connectors have separate gates |
| Portability | Eight screens · four scoped roles · 608 offline payloads | Package comparison and offline preparation. No target restore claim |

**Original acceptance** · 12 PASS · 2 PARTIAL · 1 BLOCKED. **Supplemental** · 2 PASS · 1 PARTIAL. The project is in maintenance with open deployment gates. No production rollout is claimed.

### Explore the case study

- [Architecture and trust boundaries](docs/ARCHITECTURE.md) and [technical implementation](docs/TECHNICAL_COMPLETENESS.md)
- [Business acceptance](docs/QA_RESULTS.md) and [delivery review](docs/DELIVERY_REVIEW.md)
- [Development walkthrough](docs/DEVELOPMENT_GUIDE.md), [field dictionary](docs/DATA_MODEL_GUIDE.md) and [test procedures](docs/TESTING_ACCEPTANCE_GUIDE.md)
- [Interview guide](docs/INTERVIEW_GUIDE.md) and [migration runbook](docs/TRAVEL_DESK_RECOVERY.md)
- [Chapter inventory](docs/MANUAL_COVERAGE.md) and [screenshot coverage](docs/SCREENSHOT_COVERAGE.md)

### Local checks

Use Node 20 or later and Python 3.12. Run from a clean private working copy. The source test writes a timestamped output file.

```powershell
$tests = Get-ChildItem tests/*.mjs | Where-Object Name -ne 'acceptance.mjs'
node --test $tests.FullName
py -3.12 -B -m unittest discover -s tests -p '*.py'
node tests/acceptance.mjs
```

The scoped builder additionally requires PAC, PyYAML, the approved private Canvas source, a local signing key and the SDK. It does not deploy. A new target requires independent identities, reviewed roles and connectors, a registered guard and authorized recovery procedures. Keep earlier tenant exports and historical release assets out of a fresh installation until separately reviewed. See [licensing terms for this repository](LICENSE).
