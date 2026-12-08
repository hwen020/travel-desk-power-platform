# Evidence register

## Cloud backup evidence — 2026-12-08

Location (release-only, not committed): `artifacts/v1.1-backup-20261208`

| Artifact | Status | SHA-256 |
| --- | --- | --- |
| `TravelDeskPowerPlatform_unmanaged.zip` | VERIFIED live export + unpack/repack | `73B7A3FA156ECDB04A01C7807D26B775FFB2F8463248A055FF204BB1289403BE` |
| `TravelDeskPowerPlatform_managed.zip` | VERIFIED live managed export | `D4DA3E557C55D89E59DA7DA0E9CC124F7A37156E126F3BF2ED98698DA584C2AC` |
| `TravelDesk.msapp` | VERIFIED cloud download | `C15E7F156E1FB7C9543942CF0602DAFDA761E1C6879FCCE17DA2927D7832CEEC` |
| `TravelDesk-synthetic-data.zip` | VERIFIED 16-record cloud export | `29F9069365C4137C3586089AE80A9291E964BB5DE6A4A0F60FEDC28619D05F7C` |
| `roundtrip-unmanaged.zip` | VERIFIED live export unpack/pack | `F4C186CD62A8B1AF65835139AB43329ACA269DF81972B427EF16F6B7F054A0E0` |

## Runtime screenshots

- `artifacts/evidence/license-blocked.png` captures the real player license gate.
- Environment URLs, account email, tenant IDs, and app IDs must not be displayed in released evidence.

## Verified platform state

- Solution `TravelDeskPowerPlatform` exists and is unmanaged.
- Canvas component is `Ready/Published` and downloadable from the platform.
- Four security roles are imported.
- `TD-TravelRequestApproval` and `TD-ApprovalReminder` are imported as Draft.
- Standard Approvals connection exists and reports Connected.
- Dataverse and Outlook connections report Reconnect.
- SharePoint connection is not created.

## Blocked evidence

- Power Apps runtime/App Checker/mobile screenshots: `BLOCKED_BY_LICENSE`.
- Cloud-flow runs: blocked by connection reconnect/SharePoint and runtime license.
- Cross-user RBAC: no additional authorized account; Global role access is not record-level security.
- Power BI refresh: not verified in Desktop.
- Email/SharePoint evidence: no connector activation.

## Privacy scan

- Live backup ZIP and MSAPP scans found 0 matches for tenant URL, organization/environment IDs, account email, UCR domain, client secrets, access tokens, refresh tokens, or cookies.
- Full Git history scan found one historical non-secret environment ID string in the initial browser-hub implementation. The current source removes that hardcoding. History is preserved per instruction and the string is not included in release evidence.
