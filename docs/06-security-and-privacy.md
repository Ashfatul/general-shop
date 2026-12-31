# Security and Privacy

## 1. Security objectives

Protect shop data from cross-tenant access, credential abuse, unauthorized staff activity, payment misrepresentation, accidental loss, and unsafe offline persistence. Treat personal information and payment references as sensitive.

## 2. Authentication

- Phone number is the primary account identifier; normalize to E.164 after validating supported Bangladesh numbers.
- New accounts verify phone ownership before shop creation or order management.
- Credentials: use a maintained password hashing library with an adaptive hash. Passwordless login is outside the baseline and requires a separately approved decision. Never implement cryptography directly.
- Production phone verification/recovery requires a selected SMS provider, secret management, rate limits, delivery monitoring, and abuse handling. Local development uses a non-production adapter; no fixed OTP is allowed in production.
- Use opaque, rotated sessions in Secure, HttpOnly, SameSite cookies; protect state-changing requests against CSRF.
- Rate limit login, signup, recovery, OTP issue/verification, and public checkout.
- Generic recovery responses prevent account enumeration.
- Support user session listing/revocation and immediate membership deactivation.
- Require recent authentication for password/phone change, ownership transfer, role escalation, and data export.

## 3. Authorization

- Deny by default; enforce permission on the server for every use-case and every API request.
- Check authenticated user, active membership, shop scope, resource scope, and permission.
- Never rely on hidden buttons or client roles as access control.
- Seed owner, manager, cashier, and stock clerk role templates; role assignment is explicit and auditable.
- A user may not grant permissions they do not hold. Ownership transfer requires re-authentication and explicit confirmation.
- Automated tests must attempt cross-shop reads and writes for each resource family.

## 4. Data protection

- TLS for all production traffic; encrypted database, backups, and object storage at rest using managed platform controls.
- Secrets are injected from a secret manager, never committed, logged, or exposed to client bundles.
- Minimize personal data collection; walk-in sale does not require customer identity.
- Payment records contain method, amount, status, reference/evidence metadata only. Never store card numbers, CVV, PINs, MFS passwords, or OTPs.
- Restrict exports and signed file URLs by permission and short expiry; record actor, filters, and time.
- Redact phone numbers, addresses, tokens, and payment references from application logs and error reporting.
- Do not put personal/customer/order data into service-worker caches by default.
- Define retention and deletion behavior before production; legal retention requirements are jurisdiction- and business-specific.

## 5. Application and browser security

- Validate all input server-side; use parameterized database access and context-safe output rendering.
- Apply security headers including CSP, HSTS, frame restrictions, MIME sniffing protection, and referrer policy.
- Protect upload parsing against oversized files, malformed content, executable content, and path traversal. Store uploads outside executable web roots.
- Use CSRF tokens/origin checks for cookie-authenticated mutations and verify webhook signatures for future provider callbacks.
- Restrict CORS to explicitly approved origins; same-origin application is default.
- Avoid unsafe HTML rendering; sanitize any explicitly supported rich text.
- Use dependency scanning, lockfiles, secret scanning, and a supported patch cadence.
- Public lookup tokens are cryptographically random, stored hashed, scoped, rate limited, and revocable/expiring.

## 6. Audit trail

Audit events are required for sign-in/security changes, member and role changes, product price changes, stock movement, sale completion/void/return, payment verification/rejection, order state transitions, imports/exports, and settings changes.

Events capture actor, shop, action, resource, timestamp, request ID, reason when applicable, and redacted relevant change summary. Audit records are append-only for application users and are available only to authorized shop roles. Platform support access is separately approved and logged.

## 7. Offline security and integrity

- Offline data is limited to the minimum catalog snapshot and pending sale commands required for POS.
- Do not expose one staff member's local data to the next user after logout; display warning and resolve pending commands before clearing.
- Pending sales are not final receipts and are labeled `Pending sync`.
- Server validates current membership/permission and business constraints on sync; it does not trust client-calculated totals.
- On conflict, preserve original intent and present a human resolution; never silently overwrite stock or price.
- Lost-device handling includes session revocation; document local browser data limitations in support guidance.

## 8. Threat scenarios and required controls

| Threat | Required control |
|---|---|
| Guess shop/resource IDs to read another shop | Server-side membership check, tenant-scoped repository, cross-tenant tests |
| Re-submit checkout to create duplicate sale | Required idempotency key and transactional uniqueness |
| Cashier confirms own fraudulent digital payment | Separate `payments.verify` permission; audit verifier |
| Manipulate browser price/total | Server recalculates from trusted product/pricing snapshots |
| Abuse OTP/order lookup | Rate limits, expiry, attempt cap, generic response, monitoring |
| Reuse import/export link | Short-lived signed URL, private storage, permission and audit checks |
| Stolen shared phone | Session revocation, short session policy, per-user staff accounts, no shared owner login |
| Poison offline queue | Schema validation, server reauthorization, idempotency, conflict workflow |
| Malicious upload | Type/size validation, safe object storage, parser sandbox/resource limits |

## 9. Incident response

Maintain a documented process to detect, triage, contain, investigate, recover, and notify affected customers as required by applicable law and contracts. Preserve relevant logs without collecting excess personal data. Run a tabletop exercise before general availability.

## 10. Launch security gates

- Threat review for auth, tenancy, POS, payment verification, public ordering, imports, and offline sync.
- No critical/high open vulnerability findings; exceptions require written owner, mitigation, and expiry.
- Cross-tenant authorization tests pass.
- Secrets and production OTP/provider configuration verified outside source control.
- Backup restore and session revocation verified.
- Privacy notice, terms, support escalation, retention policy, and data export/closure process are reviewed before public launch.
