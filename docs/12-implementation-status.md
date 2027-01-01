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
| Next.js app shell, responsive navigation, English/Bangla UI scaffold | Done | The shell and preview pages build; no authenticated business data is shown. |
| PWA manifest and liveness endpoint | Done | `/manifest.webmanifest` and `/api/v1/health` are present. |
| PostgreSQL persistence foundation | Done | Prisma 7 schema, generated-client configuration, and migrations cover users/credentials/phone challenges/sessions/MFA records, shops/memberships/roles, platform role grants, SaaS billing, domains, and audit records. Migrations were applied to temporary PostgreSQL 18. |
| Tenant role boundary | In progress | Server-side shop permission lookup derives the user from the verified session, then requires active user and membership plus the requested permission. Composite database keys reject cross-shop role assignment and cross-shop invoice/subscription references; endpoint-level allow/deny tests remain. |
| Dependency baseline | Done | Clean install passed with zero npm audit findings; Prisma CLI/client, PostgreSQL adapter, and Argon2 library are pinned. |
| Database readiness probe | Done | Liveness is separate from `/api/v1/health/ready`; verified 503 without database configuration and 200 with a migrated PostgreSQL instance. Production monitoring/alert wiring remains unconfigured. |
| Account signup and phone verification | In progress | `/register`, `POST /api/v1/auth/signup`, and `POST /api/v1/auth/verify-phone` use a local-only random-code adapter, Argon2id hashes, expiring/attempt-limited challenges, phone resend limits, and 12-hour sessions. Production SMS provider and per-IP throttling remain gated. |
| Session resolution and revocation boundary | Done | Opaque hashed cookies, active/verified-account checks, expiry/revocation enforcement, signup and password-login issuance, `/api/v1/me`, and same-origin logout are implemented. |
| Owner draft-store creation | In progress | `/onboarding` form and `POST /api/v1/stores` create a private `DRAFT`/`SETUP_ONLY` tenant with owner membership, default roles/location/storefront draft, status history, and audit event in one transaction. Requires a phone-verified session with confirmed TOTP; account signup/login, TOTP UX, full onboarding fields, and endpoint integration tests remain. |
| Password login | In progress | `/login` and `POST /api/v1/auth/login` verify normalized phone and Argon2id credentials, issue 12-hour opaque sessions, and apply a five-attempt 15-minute credential lockout. TOTP step-up remains separate. |
| TOTP enrollment, verification, and recovery codes | Not started | Storage fields exist; encryption key management, verification services, and flows remain to be built. |
| Password reset/change | Not started | Storage fields exist; verification delivery, one-use token handling, revocation, and UX remain to be built. |
| Platform/store authorization separation | In progress | Separate platform-role records and shop permission lookup exist; platform permission checks, bootstrap, routes, and isolation tests remain. |
| Audit event writer and authorization tests | Not started | Database tables exist; append-only write paths and automated access tests remain. |

## Later roadmap phases

| Phase | Status | Remaining outcome |
|---|---|---|
| 1 — SaaS administration and onboarding | In progress | Private draft-store creation has started. Owner signup/login, full onboarding, review/admin console, configured plans, payment reconciliation, storefront editor, and domain verification/TLS remain. |
| 2 — Catalog and inventory setup | Not started | Product/category management, staff invitations, imports/exports, searchable catalog. |
| 3 — Inventory ledger | Not started | Stock movement, balances, receiving, counts, expiry, transfers. |
| 4 — POS and receipts | Not started | Checkout, tenders, receipts, returns, offline queue and reconciliation. |
| 5 — Customers, suppliers, reports, exports | Not started | Operational directories, replenishment, reports, alerts, audited exports. |
| 6 — Online storefront and orders | Not started | Public catalog, phone-verified orders, fulfillment, custom-domain routing. |
| 7 — Pilot and launch readiness | Not started | Provider setup, legal/retention decisions, operations, restore, security and usability gates. |

## Open configuration and policy gates

- Select and configure an SMS/OTP provider and per-IP throttling before phone verification or recovery can be used in production.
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
- Latest isolated locked-dependency validation passed lint, TypeScript, Prisma schema validation, and production build. The repository's existing `node_modules` contains Prisma 6.19 instead of the lockfile's 7.10.1; validation used a clean isolated install and did not replace workspace dependencies.
- Prisma configuration no longer requires `DATABASE_URL` for client generation. A clean install without that variable passed `npm run db:generate`, lint, type-check, schema validation, and production build; `db:migrate:deploy` still explicitly rejects a missing URL.
- Signup and phone verification routes, registration UI, OTP challenge migration, and explicit local-only delivery policy are implemented for development; provider setup, per-IP throttling, and production verification remain before marking the flow done.
- Local signup/verification integration passed against temporary PostgreSQL 18: invalid phone `400`, cross-origin `403`, signup `202`, resend cooldown `429`, incorrect-code attempt cap `429`, successful verification `200`, one-time challenge deletion, active profile lookup, and 12-hour session issuance. The browser completed registration and reached the required TOTP setup gate.
- Password-login integration passed against temporary PostgreSQL 18: incorrect credentials returned `401`, valid credentials returned `200` with a 12-hour HttpOnly session, and cross-origin login returned `403`.
- Demo-mode account login is enabled per environment: role buttons create separate super-admin, shop-owner, customer, and staff identities; production demo login is blocked.
- Against a clean temporary PostgreSQL 18 database, all four role-only demo logins returned `200`; super admin received only `SUPER_ADMIN`, shop owner only `Owner`, staff only `Cashier`, and customer received no platform/shop grants. Demo users had no active password credential.
- Production-mode signup and verification both returned `503 INTEGRATION_UNAVAILABLE` with local OTP mode set, returned no code, and created no account.
- Build tooling ran under Node 22.14 in this environment, below the repository's declared Node `>=22.18.0` requirement. Production support still requires the declared runtime.

Update this document in the same change that materially changes implementation status. Do not mark an integration done until it has been configured and tested in the intended environment.
