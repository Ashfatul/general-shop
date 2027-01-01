# General Shop — Project Plan

**Status:** Approved baseline for initial implementation  
**Document owner:** Product and engineering  
**Last updated:** 2026-12-31

## 1. Product statement

General Shop is a mobile-first, multi-tenant SaaS for small retailers in Bangladesh. A shop owner registers and creates/manages one or more store tenants. Owners provision staff for one store and create customer accounts that can be associated with multiple stores. Platform administrators review stores, manage plans and billing records, and monitor each store's service status. Store customers browse and order through the store's own public page.

The product must remain usable for a shop owner who uses only a phone. Desktop layouts are supported, but no essential workflow may require a desktop, mouse, or keyboard.

## 2. Problem and intended outcome

Small shops often rely on memory, paper, chat messages, and disconnected spreadsheets. This causes missed sales records, inaccurate stock, forgotten expiry dates, unclear customer balances, and weak visibility into cash flow.

General Shop provides one consistent record for products, stock movements, sales, orders, payment records, purchasing, and customer activity. It makes the next useful action clear without requiring accounting or computer expertise.

### Outcomes

1. A trained cashier can create and complete a normal in-store sale on a phone in no more than 60 seconds, excluding payment-provider delays.
2. Every completed sale changes stock exactly once and has a retrievable receipt.
3. Owners can identify low stock, overstock, and near-expiry stock from actionable lists.
4. An owner can export their shop's records in documented, portable formats.
5. A customer can browse the public catalogue and submit an online order on a phone.
6. A shop can operate during a temporary connectivity interruption for previously loaded POS data, with clear limits and safe synchronization.
7. An owner can understand onboarding, approval, subscription, and publication status and manage their own store identity.
8. A platform administrator can approve/suspend stores and reconcile subscriptions without default access to store sales or customer details.

These are launch acceptance targets, measured in usability testing and automated integration tests where applicable.

## 3. Target users

### Shop owner
Owns the workspace, configures the shop, manages staff and permissions, reviews reports, handles purchasing, and controls data exports.

### Manager
Runs daily operations, supervises staff, handles stock adjustments and returns, and reviews sales and inventory.

### Cashier
Searches or scans products, creates sales, accepts authorized payment types, and prints or shares receipts.

### Stock clerk
Receives and counts stock, records transfers and adjustments, and checks batch and expiry information.

### Online customer
Browses a shop's public catalogue, places an order, and checks order status. An account is optional for the first order; a verified phone is required to submit it.

### Platform operator
Maintains hosted service and support tooling. Super administrators can review store account, approval, subscription, payment, domain, and service-status metadata. They do not automatically receive access to store sales, inventory, or customer data.

### Platform billing administrator
Creates pricing plans and invoices, records externally received subscription payments, confirms/rejects payment evidence, and monitors due/overdue subscriptions. This role has no default store business-data access.

## 4. Scope

### First release (MVP)
- Email-primary SaaS account registration/sign-in, email verification, password reset/change, TOTP two-factor setup/recovery, session revocation, and audit history. A phone number is optional account contact data; verified phone remains a separate requirement for customer order submission.
- Guided store onboarding, owner self-service store creation, platform review/approval, change requests, rejection, suspension, and status history.
- Separate platform-admin console with super-admin and billing permissions; store list/filter, approval queue, plan configuration, invoices, manually recorded payment verification, and service status.
- Per-store BDT subscription plans and invoices. No default trial or free access; a plan's price and interval must be configured by platform administration before it can be sold.
- Owner-managed public store landing page, platform subdomain, optional DNS-verified custom domain, and TLS-ready activation.
- Shop workspace setup, staff invitations, role-based permissions, and audit history.
- Shop profile, business hours, locale, receipt settings, payment methods, and tax configuration.
- Product and category management, variants, SKU/barcode, cost and selling price, units, product images, and import/export.
- Stock ledger, opening balances, receiving, adjustments with reason, low-stock thresholds, batch/expiry tracking, and branch/location support in the data model.
- Mobile POS, cart editing, discounts within permission limits, walk-in customer, named customer, split tender, cash payment recording, receipt print/share, void and return workflows.
- Online catalogue, customer order placement, order acceptance/rejection, fulfilment status, and shared stock reservation rules.
- Supplier directory and purchase receiving sufficient to record replenishment and update stock.
- Dashboard and date-filtered sales, payment, stock, product, customer, and expiry reports.
- PWA installation, cached app shell and catalogue/POS read data, and a constrained offline POS sale queue.
- CSV import/export for products, stock count templates, sales, customers, and reports.
- Bangla and English interface, BDT, `Asia/Dhaka`, accessible mobile-first layouts.

### Explicitly not in MVP
- Automatic accounting, tax filing, payroll, lending, or financial advice.
- Multi-country localization, multi-currency checkout, or franchise-level consolidated reporting.
- A marketplace that lists unrelated shops together.
- Automatic payment confirmation by bKash, Nagad, Rocket, or Bangla QR for store sales or SaaS subscriptions unless a provider integration is separately selected, contracted, configured, and tested.
- Arbitrary custom report builder, AI-generated financial advice, or automatic purchasing.
- Native iOS/Android apps. The first client is an installable responsive web PWA.
- Public anonymous stock/price APIs, offline online-order placement, or offline stock receiving.

## 5. Product principles

1. **Phone first:** primary actions fit a narrow screen and can be reached with one hand.
2. **No silent data loss:** show save, sync, payment, and export states; preserve recoverable drafts.
3. **One ledger:** all stock changes are traceable movements, not editable hidden totals.
4. **Safe by default:** least privilege, confirmation for destructive actions, auditable corrections.
5. **Plain language:** explain operational terms in Bangla and English; avoid accounting jargon.
6. **Fast common paths:** search, barcode scan, add-to-cart, payment, receipt.
7. **Portable data:** shop owners can export their records without proprietary lock-in.
8. **Maintainable boundaries:** UI, application use-cases, domain rules, and persistence remain separately testable.

## 6. Baseline decisions

| Topic | Defined baseline |
|---|---|
| Product shape | Multi-tenant SaaS; each store is a tenant. An owner may manage multiple stores; each store has its own approval and subscription. |
| Application | Next.js App Router, TypeScript, responsive web and PWA |
| Server | Next.js server-rendered pages and versioned same-origin API; domain services isolate business rules |
| Database | PostgreSQL as the authoritative source of business records |
| Platform authority | Separate platform-admin role/console; no default read access to shop sales, inventory, or customers |
| Currency / locale | BDT; Bangla and English; `Asia/Dhaka` for display and shop-local reporting |
| Store lifecycle | Draft → review → approved/changes requested/rejected; public operations require approval and active subscription |
| Subscription | Platform-configured BDT plan, billed per store; manual payment record/verification in MVP; no default free tier or trial |
| Storefront | Owner-managed structured landing page on platform subdomain; one optional custom domain per store after DNS ownership and TLS verification |
| Account security | Email-primary verified account, password credential, verified-email recovery, mandatory TOTP for store owners/platform admins, single-use recovery codes |
| Stock | Append-only stock movements; available stock is derived, with controlled reconciliation |
| Customer ordering | Public shop-specific catalogue; phone verification before order submission |
| Payment | Record payment method and verification state; no provider integration is implied |
| Offline | Offline queue only for supported POS sales; no offline online ordering or inventory receiving |
| Deletion | Business records are archived or corrected; sales and stock history are not hard-deleted through the UI |
| Imports | Preview, validate, and explicitly confirm; no partial silent import |

See the [decision register](10-decision-register.md) for rationale, constraints, and release gates.

## 7. Delivery plan

1. **Foundation:** repository, design tokens, app shell, database, tenancy, auth/2FA, authorization, audit, CI, environments.
2. **SaaS platform:** owner onboarding, store lifecycle, platform-admin console, pricing/subscriptions, manual payment reconciliation, owner landing-page editor, domain verification.
3. **Catalog and inventory:** categories, products, import/export, stock ledger, receiving, counts, expiry.
4. **In-store sales:** POS, sale payments as records, receipt, returns, offline queue and reconciliation.
5. **Storefront and insight:** public store pages/orders, customers, suppliers, reports, alerts, exports.
6. **Hardening and launch:** accessibility, security, restore drill, performance, pilot onboarding, production gates.

Feature ordering and exit criteria are in the [roadmap](09-roadmap.md).

## 8. Success and release criteria

MVP is ready for a controlled pilot only when:
- Owner can register and sign in using a verified email address, set a password, enroll mandatory TOTP, and complete first-store onboarding.
- Owner can provision one-store staff and customer accounts with unique temporary passwords; accounts must change them before sensitive access. Customer accounts can join multiple stores and switch store context without exposing another store's orders.
- A platform administrator can approve/reject/suspend stores and see their review, subscription, payment, domain, and service status.
- A store cannot publish its storefront or use live POS until approved and subscription-active; the owner can still complete onboarding while pending.
- Store owners can update their structured landing-page profile; custom domains remain inactive until ownership verification and HTTPS provisioning succeed.
- Password reset/change, TOTP recovery, recovery-code rotation, session revocation, and admin step-up authentication pass security tests.
- Admin-recorded subscription payments are auditable and never treated as provider-confirmed transfers.
- A cashier can complete a sale, record one or more tenders, and produce a receipt.
- A completed sale updates available stock exactly once, including retries.
- Returns and voids preserve the original sale and produce compensating records.
- Import validation detects malformed rows and duplicate identifiers before applying changes.
- A customer can submit an online order with a verified phone; staff can accept or reject it.
- Every shop-owned record is tenant-scoped and authorization is tested at the service/API boundary.
- Super-admin manages the global platform permission catalog and platform roles; a shop owner can configure role permission checkboxes only within their own shop and assign/manage roles only for subordinate shop users. Server authorization denies every action not explicitly granted.
- Offline sales are visibly marked pending until server confirmation; conflicts are resolved without silent overwrite.
- Bangla/English, phone, tablet, and desktop smoke tests pass.
- Backups are automated and a restore drill meets the targets in the [operations plan](07-operations.md).
- No critical/high unresolved security findings; production payment routes and OTP provider are configured and tested.

## 9. Product risks and mitigations

| Risk | Mitigation |
|---|---|
| Poor connectivity | PWA caching and narrowly scoped offline POS queue; explicit pending state and reconciliation |
| Duplicate or incorrect stock | Ledger, idempotency, transaction boundaries, adjustment reasons, and audit trail |
| Staff misuse | Granular permissions, owner controls, activity log, re-authentication for sensitive actions |
| Platform-admin overreach | Separate platform permissions, no default business-data access, time-bound audited support access |
| Fake/incorrect SaaS payment proof | Payment remains pending until billing staff verify it; external references are not settlement confirmation |
| Domain takeover or misrouting | DNS ownership challenge, one active binding, TLS readiness gate, safe platform-subdomain fallback |
| Store activation ambiguity | Distinct approval and subscription states with explicit gates and owner-visible status |
| Incorrect import | Downloadable templates, preview, row errors, duplicate detection, atomic commit |
| Unverified payment | Label as pending until evidence is checked; never equate a reference string with settlement |
| Expiry or batch tracking burdensome | Perishable tracking configurable by product; simple receiving defaults |
| Unclear taxes | Shop-configured tax settings; no legal or tax rate is hardcoded as universally correct |
| Over-scoped first release | MVP boundary and staged roadmap; no uncontracted provider or accounting integrations |

## 10. Change control

Change a baseline decision only by updating the decision register and all affected contracts before implementing dependent features. Record the decision, reason, alternatives considered, migration impact, and owner. No production-critical value may remain an undocumented assumption.
