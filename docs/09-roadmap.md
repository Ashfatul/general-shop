# Delivery Roadmap

Roadmap order is intentional: establish authorization and ledger correctness before adding channels and reporting. A phase is not complete until its exit criteria pass.

## Phase 0 — Product and technical foundation

**Deliver:** repository conventions, CI, app shell, design tokens, localization framework, database schema/migrations, tenant context, auth/session baseline, permission checks, audit event mechanism, health checks, environments.

**Exit:** phone-sized app shell works in English and Bangla; sign-up/verification/session revocation works with sandbox adapter; shop isolation tests pass; migration and backup strategy documented.

## Phase 1 — Shop setup and catalog

**Deliver:** shop/location/settings, staff invitations/role templates, categories, products/variants, barcode/SKU search, image handling, CSV import preview/confirm, catalog export.

**Exit:** owner can configure shop, invite scoped staff, create/edit/archive product, import without partial silent changes, and use searchable catalog on phone.

## Phase 2 — Inventory foundation

**Deliver:** movement ledger, balance projection/reconciliation, receiving, stock count, adjustment reasons, low-stock list, lot/expiry management, transfer model.

**Exit:** all stock changes are traceable and tenant-scoped; projection rebuild matches ledger; FEFO/FIFO and reservation invariants are tested.

## Phase 3 — POS and receipts

**Deliver:** cart, pricing/tax calculation, walk-in/customer selection, cash/manual payment records, split tender, pending digital verification, receipt print/share, void/return, offline POS queue and reconciliation.

**Exit:** duplicate submission does not duplicate sale or stock movement; critical POS E2E passes online/offline; pending digital payments never appear as confirmed; receipt is legible in Bangla and English.

## Phase 4 — Customers, suppliers, reports, exports

**Deliver:** customer directory/activity, supplier and purchase flows, dashboard, sales/payment/stock/month reports, audited CSV exports, expiry and operational alerts.

**Exit:** documented report formulas reconcile to fixtures; filters use shop-local time; export permissions and expiry are tested.

## Phase 5 — Online storefront and order workflow

**Deliver:** shop-specific public catalog, search/category/product detail, verified-phone order submission, staff order inbox, accept/reject/fulfil transitions, reservation handling, customer order lookup.

**Exit:** public responses reveal no internal shop data; acceptance is transactional; order/payment states are unambiguous; accessibility and mobile checkout usability pass.

## Phase 6 — Pilot readiness and launch

**Deliver:** production provider setup, privacy/terms, support and incident procedures, operational runbooks, restore drill, load/security/accessibility audits, onboarding and migration/support documentation.

**Exit:** all release gates from [project plan](00-project-plan.md), [security](06-security-and-privacy.md), [operations](07-operations.md), and [quality](08-quality-plan.md) are met.

## Post-MVP candidates (not committed)

- Provider-confirmed MFS/QR checkout after commercial and technical approval.
- Customer loyalty, saved lists, and repeat-order tools.
- Forecasting and configurable replenishment suggestions.
- XLSX/PDF report output if CSV and print workflows prove insufficient.
- Multi-branch consolidated reports and staff attendance.
- Accounting-system integrations, only with a defined data mapping and reconciliation model.

No post-MVP candidate should be interpreted as a committed launch feature.
