# Delivery Roadmap

Roadmap order is intentional: establish authorization and ledger correctness before adding channels and reporting. A phase is not complete until its exit criteria pass.

Current implementation progress is tracked in [Implementation Status](12-implementation-status.md). Update that document alongside each verified milestone; roadmap exit criteria are not relaxed by marking partial work done.

## Phase 0 — Product and technical foundation

**Deliver:** repository conventions, CI, app shell, design tokens, localization framework, database schema/migrations, per-store tenant context, password/session lifecycle, TOTP MFA, password recovery, separate platform/store permission contexts, audit event mechanism, health checks, environments.

**Exit:** phone-sized app shell works in English and Bangla; email-primary signup/verification/password reset/TOTP/session revocation work with sandbox adapter; phone is not used as account login; role checkbox edits remain shop-scoped and all API actions enforce server-side authorization; store and platform role-isolation tests pass; migration and backup strategy documented.

## Phase 1 — SaaS administration, billing, and store onboarding

**Deliver:** owner-only public registration with first-store onboarding, owner-provisioned staff/customer accounts with forced temporary-password change, one-store staff membership, multi-store customer identity/enrollment/store switching, review and service state machines, separate platform-admin console, platform roles, BDT plan configuration, per-store invoices/subscriptions, manual payment submission/verification, owner status center, structured landing-page editor, platform subdomains, custom-domain verification and TLS adapter.

**Exit:** owner-only registration begins first-store onboarding; provisioned staff/customer accounts must change temporary credentials before sensitive access; staff cannot cross stores; customers can join/switch stores while only seeing their own orders per tenant. Admin can approve/request changes/reject/suspend and see status; verified payment plus approval activates a store; unpaid/expired/suspended gates are server-enforced; custom domain is served only after DNS ownership and TLS readiness; platform admin cannot read store business data without an audited support grant.

## Phase 2 — Catalog and inventory

**Deliver:** shop/location/settings, staff/customer account provisioning and role templates, categories, products/variants, barcode/SKU search, image handling, CSV import preview/confirm, catalog export.

**Exit:** owner can configure shop, provision single-store staff and customer accounts, create/edit/archive product, import without partial silent changes, and use searchable catalog on phone.

## Phase 3 — Inventory foundation

**Deliver:** movement ledger, balance projection/reconciliation, receiving, stock count, adjustment reasons, low-stock list, lot/expiry management, transfer model.

**Exit:** all stock changes are traceable and tenant-scoped; projection rebuild matches ledger; FEFO/FIFO and reservation invariants are tested.

## Phase 4 — POS and receipts

**Deliver:** cart, pricing/tax calculation, walk-in/customer selection, cash/manual payment records, split tender, pending digital verification, receipt print/share, void/return, offline POS queue and reconciliation.

**Exit:** duplicate submission does not duplicate sale or stock movement; critical POS E2E passes online/offline; pending digital payments never appear as confirmed; receipt is legible in Bangla and English.

## Phase 5 — Customers, suppliers, reports, exports

**Deliver:** customer directory/activity, supplier and purchase flows, dashboard, sales/payment/stock/month reports, audited CSV exports, expiry and operational alerts.

**Exit:** documented report formulas reconcile to fixtures; filters use shop-local time; export permissions and expiry are tested.

## Phase 6 — Online storefront and order workflow

**Deliver:** active owner-managed landing page on platform/custom domain, shop-specific public catalog, search/category/product detail, verified-phone order submission, staff order inbox, accept/reject/fulfil transitions, reservation handling, customer order lookup.

**Exit:** public responses reveal no internal shop data; acceptance is transactional; order/payment states are unambiguous; accessibility and mobile checkout usability pass.

## Phase 7 — Pilot readiness and launch

**Deliver:** production SMS and DNS/TLS provider setup, priced plans and billing procedure, privacy/terms, support and incident procedures, operational runbooks, restore drill, load/security/accessibility audits, onboarding and migration/support documentation.

**Exit:** all release gates from [project plan](00-project-plan.md), [security](06-security-and-privacy.md), [operations](07-operations.md), and [quality](08-quality-plan.md) are met.

## Post-MVP candidates (not committed)

- Provider-confirmed MFS/QR checkout after commercial and technical approval.
- Customer loyalty, saved lists, and repeat-order tools.
- Forecasting and configurable replenishment suggestions.
- XLSX/PDF report output if CSV and print workflows prove insufficient.
- Multi-branch consolidated reports and staff attendance.
- Accounting-system integrations, only with a defined data mapping and reconciliation model.
- Automatic SaaS/store payment-provider settlement after separate commercial and technical approval.

No post-MVP candidate should be interpreted as a committed launch feature.
