# Quality Plan

## 1. Quality principles

Test business invariants at their authoritative boundary. Use deterministic data, explicit timezones, and fixed clocks for date-sensitive behavior. Never use live customer, OTP, or payment data in tests.

## 2. Test layers

### Unit tests
- Money calculations, tax configuration, discounts, rounding, and split tenders.
- Permission policies and role-grant limits.
- Email normalization/uniqueness, email verification expiry/replay, and rejection of phone as a login identifier.
- Review/subscription/service state machines, invoice calculation snapshots, payment verification rules, and plan limit enforcement.
- TOTP verification windows, recovery-code one-time use, password-reset expiry/replay prevention, and session revocation.
- DNS hostname normalization, domain uniqueness, and custom-domain activation preconditions.
- Stock available/reserved calculations, FEFO/FIFO allocation, and return disposition.
- Order/sale state transitions and report formula definitions.
- Localization formatting boundaries.

### Integration tests
- PostgreSQL constraints, transactions, migrations, tenant-scoped repositories.
- Multiple stores per owner with independent memberships, subscriptions, invoices, and status.
- Staff accounts cannot join a second store; a customer identity can join multiple stores and only access its own data/orders in the selected store.
- Owner-provisioned temporary credentials cannot access the workspace or sensitive operations until changed by the account holder.
- Platform/store role isolation and metadata-only platform store queries.
- Super-admin-only global permission/role changes; owner role changes stay within one shop and cannot target equal/higher authority.
- Store approval, invoice/payment verification, activation gate, expiry-to-read-only, and suspension/reinstatement.
- Storefront draft/publish and tenant resolution for platform subdomain and verified custom domain.
- Sale completion with stock movement and idempotent retry.
- Online order acceptance/release reservation and concurrency conflict.
- Return and void compensating records.
- Import preview, validation, atomic apply/chunk outcomes.
- Tender verification permissions and audit events.
- Report totals against known fixture ledgers.

### API tests
- Authentication, authorization, schema errors, rate limits, pagination, idempotency, concurrency conflicts, stable error codes.
- Cross-shop access attempts for every tenant-owned resource family.
- Every protected read/write rejects missing, stale, cross-shop, or insufficient permission even when the UI checkbox/control is bypassed.
- Platform endpoints reject store roles; platform users cannot access store business records without an active scoped support grant.
- Password reset and 2FA enrollment/recovery enforce rate limits, one-time tokens/codes, and step-up requirements.
- Payment verification, plan updates, review actions, domain status changes, and store suspension require platform permissions and audit events.
- Unverified/duplicate/disabled custom hostnames return no tenant data; public storefront exposes only published public fields.
- Public catalogue does not expose private fields.

### End-to-end tests
- Owner-only signup with first-store onboarding; owner-provisioned staff/customer accounts, forced temporary-password change, customer multi-store enrollment, and isolated store switching.
- Owner email registration/verification, email/password sign-in, password reset/change, optional phone contact, TOTP enrollment, recovery-code use/rotation, and session revocation.
- Owner onboarding, store submission, admin review/change request/approval, plan selection, payment submission, billing verification, and activation.
- Admin review/billing console status filtering and denial of store users from platform routes.
- Owner landing-page edit/preview/publish and custom-domain DNS/TLS success/failure/fallback.
- Cash sale, split payment, receipt print preview.
- Stock receive, count adjustment, expiry list.
- Customer online order, staff acceptance, fulfilment.
- Offline POS queue, reconnect, successful sync, duplicate retry, and stock conflict.
- Product import and report export.

### Manual usability/accessibility
- Bangla/English flows on low-end Android, iOS Safari, tablet, and desktop.
- Keyboard-only and screen-reader navigation for core tasks.
- Browser print and receipt layout with Bangla and mixed-script names.
- Reduced bandwidth, offline, interrupted request, and expired session behavior.

## 3. Critical invariants to test

1. A sale request retry never creates a second sale, tender, or stock deduction.
2. Two concurrent checkouts cannot sell/reserve the same final unit unless explicitly configured and recorded.
3. A client cannot submit a changed price or tax total that the server accepts without policy validation.
4. A return cannot exceed sold quantity net of previous returns.
5. A rejected/cancelled/expired order releases reservation exactly once.
6. A cashier cannot verify payment, grant permissions, export restricted data, or adjust stock without permission.
7. A user from shop A cannot read, mutate, or infer protected resources in shop B.
8. Reports reconcile to posted ledger records and use shop-local date boundaries.
9. Expiry and low-stock lists use current location and reservation rules.
10. Unsynced offline sales remain visible, recoverable, and non-final until acknowledged by server.
11. A store cannot access POS/public ordering until approved and subscription-active; read-only stores retain billing/export access only.
12. Admin/payment status, DNS verification claims, and client-provided role fields cannot bypass server-side state gates.
13. A reset/recovery flow cannot silently remove owner/platform-admin TOTP requirements.

## 4. Test data

Maintain synthetic fixtures for:
- Bangla and English shop/product names.
- Products with and without variants, barcodes, tax rules, and lot tracking.
- Sale, split tender, pending/rejected/confirmed MFS, return, and refund.
- Orders across all states and reservation expiry.
- Multiple shops and roles for isolation tests.
- Platform super-admin, billing-admin, support-operator, store-owner, and unprivileged user sessions.
- Stores in each review/subscription/service status, plan versions, invoices, pending/verified/rejected payment submissions, and domain verification/TLS states.
- Date boundaries around local midnight, month end, and daylight/timezone conversion.
- Unicode CSV import with malformed rows and duplicates.

Fixtures must not contain real phone numbers or credentials.

## 5. Quality gates

Every pull request:
- Formatting, lint, type-check, unit tests, targeted integration tests.
- Migration validation and dependency/security scan for affected changes.
- No unexplained test skips or weakened assertions.

Before pilot:
- Full critical-path E2E suite on supported mobile and desktop browsers.
- Accessibility audit of core flows.
- Load test for agreed pilot concurrency and data volumes.
- Security review and tenant-isolation suite.
- Restore drill and operational runbook review.

Before general availability:
- Performance results meet documented targets or revised targets are approved.
- No critical/high unresolved security defects.
- Payment/OTP integrations, DNS/TLS custom-domain support, priced plans, privacy terms, retention, support, and incident response gates complete.

## 6. Defect severity

- **P0:** data exposure/corruption, duplicate charge/sale, unauthorized access, or core POS unavailable; block release and incident response as appropriate.
- **P1:** core workflow unusable for a meaningful user group, wrong stock/payment/report result, or no safe workaround; block release.
- **P2:** degraded usability or non-critical workflow with workaround; schedule before broad launch based on impact.
- **P3:** cosmetic or low-impact issue; backlog.
