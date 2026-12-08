# Local Microsoft Browser Automation Hub

The minimal hub is a Playwright persistent browser context. It uses the installed Chrome executable and a dedicated profile under `.local/browser-profile/microsoft-dev`.

It intentionally does not read or copy the user's daily Chrome profile, cookies, passwords, tokens, MFA state, or extensions.

## First login

```powershell
npm install
npm run browser-hub
```

Complete normal Microsoft sign-in and MFA in that dedicated window. Stop it with Ctrl+C after Maker/Automate is visible. A later run reuses the authorized profile.

## Scope

The default destination is the existing `TravelDesk-Dev` Maker page. Do not change environments in this browser. Automation must not bypass MFA, CAPTCHA, DLP, consent, or tenant policy.

For unattended page inspection, future scripts may reuse this same `userDataDir`; they must never print cookie or storage-state contents.
