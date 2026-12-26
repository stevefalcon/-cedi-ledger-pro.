# Security and data-protection notes

## Current protection model

Cedi Ledger Pro is a local-first application. Account profiles and ledgers are stored on the user's device; the sign-in screen is a local account gate, not a hosted identity provider. Email addresses are profile labels unless a separately configured and verified identity provider is available. There is no claim of server-side account authentication, cloud synchronization, or remote account recovery.

The active financial ledger is **not encrypted at rest by default**. Users can enable the separate AES-256-GCM local vault from Settings → Security & display. The app asks the user to download a pre-migration encrypted recovery file and to retain the vault passphrase separately. Losing that passphrase can make encrypted data unrecoverable. Users should maintain an independent backup before enabling encryption or changing devices.

The optional App PIN, staff/till PINs, and local account password are access controls; they are not substitutes for at-rest encryption. Device-level encryption and screen lock should also be enabled.

## AI data handling

AI features are optional and require explicit consent. When used, task data is sent through the configured backend to Google Gemini. The Gemini API key remains server-side; the separate backend access token is entered into the app session and is not stored in the ledger. AI-generated imports remain in a review stage until the user confirms them. Do not submit PINs, passwords, full payment-card numbers, identity documents, or unnecessary customer identifiers.

## Deployment and security controls

- The Node service serves an explicit allow-list of public assets; backend source, environment files, tests, and package metadata are not public assets.
- AI requests require a server-side token, origin validation, request-size limits, rate limiting, and bounded upstream timeouts.
- Security headers include X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy, and HTTPS-only HSTS.
- Content Security Policy is currently report-only because the app uses inline scripts and dynamically loaded document/OCR assets. It must not be described as an enforcing CSP until compatibility is remediated and verified.
- Google sign-in is intentionally unavailable until a real OAuth client and trusted server-side ID-token verification are configured. A local email label is not proof of identity.

## Release validation

Run npm ci and npm test with Node.js 22. The CI workflow runs the full regression suite. The Android workflow builds a debug APK. The Render smoke workflow verifies the deployed health endpoint and static assets. These checks do not replace hands-on testing on supported Android devices, accessibility review, or an independent penetration test.

## Incident response

1. Stop entering new financial records if a save, restore, or encryption warning appears.
2. Export a backup before attempting repairs; never clear or overwrite the only copy.
3. Record the app version, device/browser, exact action, and non-sensitive error text.
4. Reproduce the issue using a copy of the backup with sensitive names redacted.
5. Add a regression test for the root cause before merging a fix.
6. Verify local regression tests, CI, Render smoke checks, and Android build before release.
7. Preserve the original backup and audit trail until the user confirms recovery.

## Known limitations requiring separate work

- The UI and legacy inline application logic remain large and need a staged, regression-led modularization.
- At-rest encryption is opt-in rather than mandatory; making it mandatory requires a migration and recovery design that must not lock existing users out.
- Account authentication is device-local; multi-device identity, remote recovery, and cloud synchronization are not implemented.
- A green automated suite and production smoke test do not establish real-device usability or independent security certification.
