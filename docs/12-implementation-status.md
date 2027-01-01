# Implementation Status

**Last updated:** 2027-01-01

This document tracks implementation, not product requirements. A feature is marked **Done** only after its implementation and relevant verification pass. Requirements remain authoritative in the linked product, security, API, and operations documents.

## Status definitions

- **Done:** implemented and verified.
- **In progress:** implementation has started, but acceptance criteria are incomplete.
- **Blocked / gated:** implementation depends on an explicitly undecided or unconfigured integration or policy.
- **Not started:** no implementation exists beyond requirements/design.

## Phase 0 — Foundation

| Area | Status | Evidence / remaining work |
|---|---|---|
| Next.js app shell, responsive navigation, English/Bangla UI scaffold | Done | Core live workspaces are separated from clearly labeled static-data previews for unfinished sections; sample records are presentation-only. See `docs/13-dynamic-ui-transition.md` for the section-by-section live-data plan. |
| PWA manifest and liveness endpoint | Done | `/manifest.webmanifest` and `/api/v1/health` are present. |
| PostgreSQL persistence foundation | Done | Prisma 7 schema, generated-client configuration, and migrations cover users/credentials/phone challenges/sessions/MFA records, shops/memberships/roles, platform role grants, SaaS billing, domains, and audit records. Migrations were applied to temporary PostgreSQL 18. |
| Tenant role boundary and role administration | In progress | Shop-owner APIs now list/create/update shop-local roles and assign subordinate members; checkbox UI is implemented. Writes require owner authority, MFA, same-origin requests, and strict permission-subset enforcement; Owner roles are protected. Super-admin APIs manage the global permission catalog separately, adding new permissions to system Owner roles without changing staff roles. Isolated HTTP checks cover these boundaries. Authorization for future business endpoints and automated regression coverage remain. |
| Dependency baseline | Done | Clean install passed with zero npm audit findings; Prisma CLI/client, PostgreSQL adapter, and Argon2 library are pinned. |
| Database readiness probe | Done | Liveness is separate from `/api/v1/health/ready`; verified 503 without database configuration and 200 with a migrated PostgreSQL instance. Production monitoring/alert wiring remains unconfigured. |
| Email-primary account registration and verification | In progress | `/register`, `/login`, signup, email verification, and password login now use normalized email; phone is optional and is not a login identifier. The migration preserves legacy phone data and marks existing accounts pending email verification; the email column remains nullable for those legacy rows. Local-only verification is implemented. Production email delivery, per-IP abuse controls, password recovery, email change, and a supported account-claim path for legacy users without email remain. |
| Session resolution and revocation boundary | In progress | Opaque hashed cookies, expiry/revocation enforcement, `/api/v1/me`, and same-origin logout are implemented. Issuance and resolution require an active, email-verified account; TOTP can now verify the current session. Session listing/revocation and focused regression coverage remain. |
| Owner draft-store creation | In progress | `/onboarding` and `POST /api/v1/stores` create a private draft tenant and default scoped roles in one transaction. Confirmed TOTP and an MFA-verified session are required; new users can enroll through `/settings/security`. Full onboarding fields remain. |
| Password login | In progress | `/login` and `POST /api/v1/auth/login` use normalized email and Argon2id credentials, with a 12-hour session and five-attempt lockout. Accounts with confirmed TOTP are routed to session step-up; password recovery/change remain. |
| TOTP enrollment, verification, and recovery codes | In progress | `/settings/security` and authenticated TOTP APIs enroll and confirm a factor, encrypt secrets with required `TOTP_ENCRYPTION_KEY`, verify a step-up code once per time step, and issue one-use hashed recovery codes. Verification attempts lock for 15 minutes after five failures, and security events are recorded. Recovery-code rotation, factor replacement/removal, key rotation, and automated regression coverage remain. |
| Password reset/change | In progress | Local-only reset request/confirm and authenticated current-password change flows use one-time hashed tokens, attempt limits, session revocation, and security events. `/forgot-password` and `/settings/security` provide the UI. Production remains gated on approved email delivery, abuse controls, and security notifications; email-change flow remains unimplemented. |
| Platform/store authorization separation | In progress | Platform grants and shop memberships remain separate. Super-admin-only global permission management and shop-local owner customization/subordinate hierarchy enforcement are implemented and HTTP-verified; authorization for future business endpoints and automated regression coverage remain. |
| Audit event writer and authorization tests | In progress | Shop-role creation, permission updates, member-role assignments, global permission changes, and TOTP security changes write audit events transactionally. Broader audit coverage and automated access tests remain. |

## Later roadmap phases

| Phase | Status | Remaining outcome |
|---|---|---|
| 1 — SaaS administration and onboarding | In progress | Private draft-store creation has started; storefront and billing previews use labeled static data. Owner signup/login, full onboarding, review/admin console, configured plans, payment reconciliation, storefront editor, and domain verification/TLS remain. |
| 2 — Catalog and inventory setup | In progress | Tenant-scoped category/product/variant models, permission-checked CRUD/search/archive APIs, and product/category/variant workspace UI are implemented and HTTP-verified against isolated PostgreSQL. Image storage, staff invitations, imports/exports, and broader migration-backed regression coverage remain. |
| 3 — Inventory ledger | In progress | Tenant-scoped stock movement/balance schema, audited receipt/adjustment API, idempotency and no-negative-stock controls, and a bilingual stock workspace are implemented and HTTP-verified. Counts, expiry lots, transfers, and reservations remain. |
| 4 — POS and receipts | In progress | A bilingual checkout workspace, server-calculated sale/tax totals, split tender entry, atomic stock deduction, sequential receipts, idempotent API, and pending non-cash tenders are implemented and HTTP-verified. Authorized verifiers have a pending-payment queue and can confirm/reject through an audited `payments.verify` endpoint that prevents cashier self-verification. Voids, returns/refunds, offline queue, and reconciliation remain. |
| 5 — Customers, suppliers, reports, exports | In progress | Bilingual static previews for customer directories, purchases/suppliers, and reports are implemented. Live customer/supplier/purchase/report APIs, filters, alerts, and audited exports remain. |
| 6 — Online storefront and orders | In progress | Static storefront, order-queue, and launch-readiness previews are implemented. Public catalog, persisted phone-verified orders, fulfillment actions, and custom-domain routing remain. |
| 7 — Pilot and launch readiness | Not started | Provider setup, legal/retention decisions, operations, restore, security and usability gates. |

## Open configuration and policy gates

- Select and configure an email provider and per-IP/per-email throttling for account verification and recovery. Configure SMS/per-phone throttling only for phone-dependent order workflows.
- Configure a PostgreSQL connection for each development, test, staging, and production environment; production credentials are not present in the repository.
- Select hosting/DNS/TLS and private file-storage providers before enabling custom domains or evidence uploads.
- Set actual BDT plan prices and payment instructions before accepting subscriptions.
- Approve terms, privacy notice, support procedures, and retention/deletion periods before production.

## Latest verification

- Clean isolated `npm ci`: passed; `npm audit`: zero advisories.
- Prisma schema validation and client generation: passed.
- ESLint, TypeScript check, and Next.js production build: passed.
- Initial migration applied to temporary PostgreSQL 18; a cross-tenant role-assignment attempt was rejected by the database constraint.
- Production readiness endpoint returned 503 with no database configuration and 200 after connecting to a migrated PostgreSQL instance.
- Session profile/logout routes are implemented; integration checks cover active, expired, and revoked sessions plus cross-origin logout rejection. PostgreSQL adapter sessions are pinned to UTC to preserve expiry comparisons.
- Store creation was exercised against temporary PostgreSQL 18: unauthenticated `401`, cross-origin `403`, missing TOTP `403`, unknown-field `400`, successful draft creation `201`, and duplicate slug `409`; persisted records included one owner membership, four roles, one location, one private storefront, two status-history rows, and one audit event.
- Static preview pages passed ESLint, TypeScript, and a production build with the installed Next.js 16.5.3 and Prisma 7.10.1 toolchain. The build ran under Node 22.14.0, below the declared `>=22.18.0` requirement; production support still requires the declared runtime.
- Prisma configuration no longer requires `DATABASE_URL` for client generation. A clean install without that variable passed `npm run db:generate`, lint, type-check, schema validation, and production build; `db:migrate:deploy` still explicitly rejects a missing URL.
- Previous phone-primary signup/verification tests are historical only; phone verification no longer activates an account or issues an account session.
- Local signup/verification integration passed against temporary PostgreSQL 18: invalid phone `400`, cross-origin `403`, signup `202`, resend cooldown `429`, incorrect-code attempt cap `429`, successful verification `200`, one-time challenge deletion, active profile lookup, and 12-hour session issuance. The browser completed registration and reached the required TOTP setup gate.
- Password-login integration passed against temporary PostgreSQL 18: incorrect credentials returned `401`, valid credentials returned `200` with a 12-hour HttpOnly session, and cross-origin login returned `403`.
- Demo-mode account login is enabled per environment: role buttons create separate super-admin, shop-owner, customer, and staff identities; production demo login is blocked.
- Against a clean temporary PostgreSQL 18 database, all four role-only demo logins returned `200`; super admin received only `SUPER_ADMIN`, shop owner only `Owner`, staff only `Cashier`, and customer received no platform/shop grants. Demo users had no active password credential.
- Email-primary integration now passes against isolated PostgreSQL 18: fresh migrations; legacy phone-only records preserved and moved to pending email verification; signup creates a local challenge; unverified login is denied; invalid and replayed codes are rejected; email verification issues a session; normalized/case-insensitive email login succeeds; phone is rejected as a login identifier.
- Production-mode signup and verification both returned `503 INTEGRATION_UNAVAILABLE` with local OTP mode set, returned no code, and created no account.
- RBAC HTTP integration passed against isolated PostgreSQL 18: unauthenticated and MFA-required access were denied; an owner could read/manage only their shop; cross-shop role access/assignment was rejected; Owner-role edits and full-owner permission sets were rejected; subordinate role creation, permission updates, and member assignment succeeded; non-admin global catalog access was denied; super-admin creation/description updates succeeded; new global permissions propagated to both system Owner roles and no Manager roles; same-origin protection returned 403. Shop and platform audit rows were written for each successful mutation.
- TOTP HTTP integration passed against isolated PostgreSQL 18: missing encryption configuration returned `503` without creating a factor; valid enrollment encrypted the secret, confirmed a time-based code, issued ten recovery codes, and set MFA only on the verifying session; TOTP-step and recovery-code replays were rejected; recovery-code use consumed exactly one code; the fifth invalid attempt locked the factor for 15 minutes with `Retry-After`; enrollment, confirmation, and recovery use were recorded as user-security events; password login reported MFA-required for enrolled accounts.
- Password reset/change integration passed against isolated PostgreSQL 18: unknown-account requests returned generic `202`; reset tokens were hashed, rate-limited, attempt-capped, one-use, and revoked all sessions; password changes required the current password, revoked other sessions, and cleared current-session MFA step-up. Production reset/change returned `503 INTEGRATION_UNAVAILABLE` without modifying credentials when email delivery was not configured.
- Catalog changes pass Prisma schema validation/client generation, ESLint, TypeScript, and a Next.js production build in the isolated locked-dependency app. Both catalog migrations deployed to isolated PostgreSQL 18; HTTP checks passed for unauthenticated and cross-origin denial, category creation, minimal product creation, default/additional variant creation and updates, price validation, SKU conflict, search/pagination, archive/restore, and staff write denial.
- Inventory migration deployed to isolated PostgreSQL 18. HTTP checks passed for owner access, unauthenticated/staff/cross-shop/cross-origin denial, receipts, signed adjustments, balance projection, insufficient-stock rollback, required reason, idempotent replay, payload-conflict rejection, and concurrent duplicate requests applying once. ESLint, TypeScript, Prisma validation/client generation, and production build passed.
- POS migration deployed to isolated PostgreSQL 18. HTTP checks passed for catalog search/stock availability, server-calculated exclusive and inclusive tax, tender validation, receipt sequencing/list/detail, cash confirmation, non-cash pending status, concurrent same-key checkout replay, stock deduction exactly once, oversell rejection/rollback, and cross-tenant/unauthenticated/cross-origin denial. Prisma validation/client generation, ESLint, TypeScript, and production build passed.
- Tender verification migration and Prisma schema are aligned against isolated PostgreSQL 18. HTTP checks passed for permission-gated pending-queue access, self-verification denial, missing `payments.verify` denial, reason validation, audited confirmation/rejection with verifier identity, and duplicate-resolution conflict. Split cash/MFS checkout returned the exact server-calculated total, with cash confirmed and the MFS portion pending. ESLint, TypeScript, and production build passed.
- Build tooling ran under Node 22.14 in this environment, below the repository's declared Node `>=22.18.0` requirement. Production support still requires the declared runtime.

Update this document in the same change that materially changes implementation status. Do not mark an integration done until it has been configured and tested in the intended environment.
