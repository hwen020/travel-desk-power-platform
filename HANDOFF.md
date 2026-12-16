# Travel Desk QA handoff

The isolated TravelDesk-Dev app `9cfeb492-d045-4c42-9f06-9c5989e6bce9` has a published
Dataverse read probe. In Studio, **Add data → Travel → Travel Requests** bound the current
environment. Label1 evaluated a lookup by the synthetic request number `TD-QA-20261211`
and showed `QA Dataverse read passed`. After **Publish this version**, the existing
Player showed an old-version notice. Selecting the Player's own **Refresh** loaded the
new label successfully. The underlying evidence identifies record
`c9bb9232-cbf4-4c78-b12e-4dc72bfc1211`.

The test-only draft Button1 was inserted before the editing session ended. A new Edit
session showed read-only. Its formula, persistence and publication are unverified.
The previous operation was also interrupted when automatic approval review hit its
usage limit. The existing published read remains the verified runtime result.

The pending source routes manager approval through Request → Employee → Manager work email,
finance through Request → Department → approver Entra ID, and outcome notices to the
requestor work email. The generator and both flow source copies agree. The Canvas candidate
writes Employee and Department lookups and requires both before submission. This is source
evidence. The original live flows have not been replaced or activated.

## Resume in isolated QA

1. From the existing Maker Apps list, select the QA app, open Edit, and verify it is writable.
   Inspect Button1 before adding a control. Validate a single synthetic Draft write and retrieve
   the actual record ID before configuring any submit action.
2. Use a dedicated synthetic request and validate the configured manager, finance and notification
   recipients against approved test identities before publishing or enabling a QA flow.
3. Exercise separate approved and rejected flows, including the Pending Manager and Pending
   Finance transitions. Record the same request ID, Flow Run ID, approval history and message
   evidence. Existing manual outcomes remain independent component evidence.
4. The current organizational table ownership and Global privileges leave four-identity row
   isolation unverified. A qualified Microsoft developer sandbox or school-admin provisioned
   test members can support this check. Existing role definitions are covered in the architecture
   and deployment documentation.
5. The source Solution pack completed with environment-variable root-component warnings.
   Retain the verified original backup and inspect the candidate import in isolation before any
   deployment. This package is independent of the published QA Canvas app.

[Original requirements](docs/ORIGINAL_REQUIREMENTS.md) · [Data model and architecture](docs/ARCHITECTURE.md) ·
[Platform deployment](docs/DEPLOYMENT.md) · [Development history](DEVELOPMENT_HISTORY.md) ·
[Existing test matrix](TEST_REPORT.md)
