# Security and Privacy

This document defines required controls. Verified implementation progress and remaining work are tracked in [Implementation Status](12-implementation-status.md); a schema field alone does not count as an implemented security workflow.

## 1. Security objectives

Protect shop data from cross-tenant access, credential abuse, unauthorized staff activity, payment misrepresentation, accidental loss, and unsafe offline persistence. Treat personal information and payment references as sensitive.

## 2. Authentication

- Email is the primary account identifier. Normalize consistently, enforce uniqueness case-insensitively, and verify email before activating account access. Login accepts email, never phone.
- Phone is optional secondary account contact data, normalized to E.164 when provided. Phone verification is required only for explicitly phone-dependent workflows such as submitting an online customer order; it does not replace email verification or authenticate an account.
- Passwords are 12–128 Unicode characters, with no composition rules; use Argon2id for password hashes. Passwordless login is outside the baseline and requires a separately approved decision. Never implement cryptography directly.
- Phone-verification codes are random six-digit values, valid for five minutes, limited to five attempts, with a 60-second resend cooldown and at most three issues per phone per hour. Store only an adaptive hash; consume a successful challenge once and delete its record.
- Store owners and every platform administrator must enroll TOTP before store activation or platform-admin actions. Staff MFA can be required by the owner for sensitive roles.
- Store TOTP seeds encrypted at rest with managed key material; recovery codes are high-entropy, stored only as hashes, shown once, and invalidated on rotation. The implementation requires a base64-encoded 32-byte `TOTP_ENCRYPTION_KEY`, rejects repeated TOTP time steps, and locks verification for 15 minutes after five invalid attempts.
- Password reset requires a verified-email challenge, short-lived one-use reset token, attempt limits, generic responses, and revocation of all active sessions. Local development implements the flow; production remains gated until approved email delivery and abuse controls are configured.
- Authenticated password changes require the current password, revoke other sessions, and clear current-session MFA step-up. Production password change remains gated until security-notification delivery is configured.
- TOTP loss requires unused recovery code or an audited support recovery procedure; support staff cannot read a factor secret or silently bypass MFA.
- Production account verification and recovery require an approved email provider, secret management, per-IP and per-email rate limits, delivery monitoring, and abuse handling. Without a configured provider, production signup returns `503` without creating an account. No fixed verification token is allowed in any environment.
- A pre-verification session expires after 12 hours. Phone/SMS delivery may be configured separately for features that explicitly require verified phone ownership.
- Use opaque, rotated sessions in Secure, HttpOnly, SameSite cookies; protect state-changing requests against CSRF.
- Rate limit login, signup, recovery, OTP issue/verification, and public checkout.
- Generic recovery responses prevent account enumeration.
- Support user session listing/revocation and immediate membership deactivation.
- Require recent authentication for password/phone change, ownership transfer, role escalation, and data export.

## 3. Authorization

- Deny by default; enforce permission on the server for every use-case and every API request.
- Check authenticated user, active membership, shop scope, resource scope, and permission.
- Super-admin manages the global permission catalog and platform roles. Shop owners customize only role-to-permission mappings for their own shop.
- Shop owners may assign, edit, suspend, or remove roles only for subordinate users in that shop; deny changes to an owner or equal/higher-authority actor/target.
- Provide grouped checkboxes for role configuration, but never rely on hidden buttons, disabled controls, submitted checkbox state, or client roles as access control.
- Re-evaluate authorization server-side on every request and action; deny if identity, shop context, target hierarchy, or permission is missing or ambiguous.
- Seed owner, manager, cashier, and stock clerk role templates; role assignment is explicit and auditable.
- A shop role cannot exceed the permission authority delegated by its owner. Shop owners cannot edit global definitions or cross-shop assignments. Ownership transfer requires re-authentication and explicit confirmation.
- Platform roles use a separate grant table, session context, routes, and permissions from store memberships. No public registration path can create a platform user.
- Super administrators see review, billing, domain, and service metadata only by default. Business-data access requires a separate scoped, expiring, reasoned support grant with an audit trail.
- Billing administrators can verify SaaS payments and change plans only with explicit platform permission and fresh TOTP confirmation.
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
- Storefront profile fields are structured and output-encoded. Do not allow arbitrary JavaScript, CSS, executable embeds, or unsanitized HTML.
- Subscription evidence is stored in private object storage, short-lived when no longer needed, and accessible only to the submitting store's authorized billing users and platform billing staff.
- Store approval, plan changes, invoices, payment verification/rejection, subscription suspension, support grants, and domain changes are immutable audited events.

## 6. Audit trail

Audit events are required for sign-in/security changes, member and role changes, product price changes, stock movement, sale completion/void/return, payment verification/rejection, order state transitions, imports/exports, and settings changes. TOTP enrollment, confirmation, successful step-up, and recovery-code use are recorded in user-security events.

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
| Store user reaches platform-admin API | Separate role namespace/session check, deny by default, authorization test on every platform endpoint |
| Platform staff reads tenant sales/customer data casually | Metadata-only admin views; time-bound, reasoned, scoped support grants; audit and owner disclosure policy |
| Re-submit checkout to create duplicate sale | Required idempotency key and transactional uniqueness |
| Cashier confirms own fraudulent digital payment | Separate `payments.verify` permission; audit verifier |
| Manipulate browser price/total | Server recalculates from trusted product/pricing snapshots |
| Abuse OTP/order lookup | Rate limits, expiry, attempt cap, generic response, monitoring |
| Reuse import/export link | Short-lived signed URL, private storage, permission and audit checks |
| Stolen shared phone | Session revocation, short session policy, per-user staff accounts, no shared owner login |
| Poison offline queue | Schema validation, server reauthorization, idempotency, conflict workflow |
| Malicious upload | Type/size validation, safe object storage, parser sandbox/resource limits |
| Steal a custom domain or route it to another store | DNS ownership challenge, unique normalized hostname constraint, TLS readiness gate, safe host resolver |
| Forge subscription payment proof | Pending until authorized billing verification; never equate reference/upload with settlement |
| Bypass MFA after password reset | Reset token is one-use and session-revoking; owner/admin must re-enroll or verify TOTP before protected actions |

## 9. Incident response

Maintain a documented process to detect, triage, contain, investigate, recover, and notify affected customers as required by applicable law and contracts. Preserve relevant logs without collecting excess personal data. Run a tabletop exercise before general availability.

## 10. Launch security gates

- Threat review for auth/2FA, password recovery, tenancy, platform-admin access, SaaS billing, custom domains, POS, payment verification, public ordering, imports, and offline sync.
- No critical/high open vulnerability findings; exceptions require written owner, mitigation, and expiry.
- Cross-tenant authorization tests pass.
- Secrets and production OTP/provider configuration verified outside source control.
- Platform super-admin bootstrap is protected; super-admins and owners have confirmed TOTP enrollment and recovery procedure.
- Platform/store authorization separation, support-grant expiry, and store activation gates pass adversarial tests.
- Domain ownership/TLS lifecycle is verified in staging; disable custom-domain setup if the chosen provider cannot safely automate it.
- Billing plan/payment flow cannot activate a store from client-supplied payment status or unverified evidence.
- Backup restore and session revocation verified.
- Privacy notice, terms, support escalation, retention policy, and data export/closure process are reviewed before public launch.
