# General Shop — Project Plan

**Status:** Approved baseline for initial implementation  
**Document owner:** Product and engineering  
**Last updated:** 2026-12-31

## 1. Product statement

General Shop is a mobile-first shop management and ordering system for small retailers in Bangladesh. It helps an owner or staff member record a sale quickly, keep stock accurate, understand what is selling or expiring, manage customers and suppliers, and let customers place online orders.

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
Maintains the hosted service and support tooling. Platform operators do not automatically receive access to shop business data.

## 4. Scope

### First release (MVP)
- Shop workspace setup, owner sign-in, phone verification, staff invitations, role-based permissions, and audit history.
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
- Automatic payment confirmation by bKash, Nagad, Rocket, or Bangla QR unless a provider integration is separately selected, contracted, configured, and tested.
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
| Product shape | Multi-tenant SaaS; one workspace per shop owner in MVP, multiple branches supported within a workspace |
| Application | Next.js App Router, TypeScript, responsive web and PWA |
| Server | Next.js server-rendered pages and versioned same-origin API; domain services isolate business rules |
| Database | PostgreSQL as the authoritative source of business records |
| Currency / locale | BDT; Bangla and English; `Asia/Dhaka` for display and shop-local reporting |
| Stock | Append-only stock movements; available stock is derived, with controlled reconciliation |
| Customer ordering | Public shop-specific catalogue; phone verification before order submission |
| Payment | Record payment method and verification state; no provider integration is implied |
| Offline | Offline queue only for supported POS sales; no offline online ordering or inventory receiving |
| Deletion | Business records are archived or corrected; sales and stock history are not hard-deleted through the UI |
| Imports | Preview, validate, and explicitly confirm; no partial silent import |

See the [decision register](10-decision-register.md) for rationale, constraints, and release gates.

## 7. Delivery plan

1. **Foundation:** repository, design tokens, app shell, database, tenancy, auth, audit, CI, environments.
2. **Shop setup and catalog:** shop settings, categories, products, import, stock ledger, receiving.
3. **In-store sales:** POS, payments as records, receipt, returns, offline queue and reconciliation.
4. **Operations and insight:** customers, suppliers, reports, alerts, exports, stock count.
5. **Online ordering:** public catalogue, verified customer checkout, staff order management.
6. **Hardening and launch:** accessibility, security, restore drill, performance, pilot onboarding, production gates.

Feature ordering and exit criteria are in the [roadmap](09-roadmap.md).

## 8. Success and release criteria

MVP is ready for a controlled pilot only when:
- Owner can create a shop, configure settings, and invite scoped staff.
- A cashier can complete a sale, record one or more tenders, and produce a receipt.
- A completed sale updates available stock exactly once, including retries.
- Returns and voids preserve the original sale and produce compensating records.
- Import validation detects malformed rows and duplicate identifiers before applying changes.
- A customer can submit an online order with a verified phone; staff can accept or reject it.
- Every shop-owned record is tenant-scoped and authorization is tested at the service/API boundary.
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
| Incorrect import | Downloadable templates, preview, row errors, duplicate detection, atomic commit |
| Unverified payment | Label as pending until evidence is checked; never equate a reference string with settlement |
| Expiry or batch tracking burdensome | Perishable tracking configurable by product; simple receiving defaults |
| Unclear taxes | Shop-configured tax settings; no legal or tax rate is hardcoded as universally correct |
| Over-scoped first release | MVP boundary and staged roadmap; no uncontracted provider or accounting integrations |

## 10. Change control

Change a baseline decision only by updating the decision register and all affected contracts before implementing dependent features. Record the decision, reason, alternatives considered, migration impact, and owner. No production-critical value may remain an undocumented assumption.
