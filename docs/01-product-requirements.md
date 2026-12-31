# Product Requirements

## 1. Product boundary

General Shop is the operational record for a small retailer: catalog, stock, sales, purchases, customers, online orders, payment records, and reports. It is not a bank, accounting ledger, tax authority, marketplace, or payment processor.

## 2. User stories and requirements

Priority: **P0** is required for MVP; **P1** is required for a useful pilot; **P2** is post-MVP.

### 2.1 Access and shop setup
- **P0:** Owner signs up with a Bangladeshi phone number, verifies it, creates a shop, and sets a password.
- **P0:** A user may belong to more than one shop workspace; each session selects an active workspace.
- **P0:** Owner configures name, address, phone, logo, language, timezone, currency, business hours, receipt footer, and order policy.
- **P0:** Owner invites staff by verified phone and assigns a role; invite expiry and revocation are visible.
- **P0:** Sign-in, sign-out, session revocation, recovery, phone change, and verification have explicit success/error states.
- **P1:** Shop onboarding includes a guided sample-data-free checklist and import template.

### 2.2 Products and categories
- **P0:** Create, edit, archive, search, filter, and export products and categories.
- **P0:** Product fields: name, optional Bangla/English names, category, SKU, barcode, unit, cost, selling price, optional compare-at price, tax rule, low-stock threshold, image, active status, and tracking mode.
- **P0:** Product may have variants with their own SKU/barcode, price, and stock identity.
- **P0:** SKU and barcode are unique within a shop when present. Duplicate inputs are rejected with a field-level explanation.
- **P0:** Product changes do not rewrite old sale-line descriptions or prices.
- **P1:** Bulk import uses a downloadable CSV template, mapping/preview, validation, duplicate handling, and an atomic apply step.

### 2.3 Inventory and purchasing
- **P0:** Stock changes are represented by movements: opening balance, receive, sale, return, transfer, count adjustment, and authorized correction.
- **P0:** A movement has product/variant, quantity, unit, location, source, actor, timestamp, and reason/reference where applicable.
- **P0:** Receiving a purchase updates stock only when receiving is confirmed, not when a draft purchase order is created.
- **P0:** Owner/authorized manager sees on-hand, reserved, and available quantity separately.
- **P0:** Low-stock view uses configured thresholds; quantities and replenishment suggestions are informative, never auto-order.
- **P0:** Perishable products can track lot/batch, received date, expiry date, and quantity. Non-perishable products need not.
- **P0:** Expiry view groups expired, expiring soon, and later stock using a shop-configured warning window.
- **P0:** Stock count records expected and counted values and posts a reasoned difference movement after confirmation.
- **P1:** Multiple locations/branches support transfers with source and destination movements.
- **P1:** Purchase orders track supplier, expected items, costs, partial receipt, and remaining quantity.
- **P2:** Forecasting uses documented sales history and reorder parameters; it never places a purchase automatically.

### 2.4 POS and receipts
- **P0:** Cashier searches products by name, SKU, or barcode; scanner input behaves as keyboard input, with camera scan as progressive enhancement.
- **P0:** Cart supports quantity, allowed line-level discount, customer selection, and removal before payment.
- **P0:** Checkout supports cash, configured manual MFS, Bangla QR, bank transfer, card recorded as an external terminal method, and split tenders.
- **P0:** Tender records amount, method, status, reference/evidence note if applicable, and actor. Manual digital tenders remain `pending_verification` until authorized staff confirm or reject.
- **P0:** Cash sale is paid when cash is accepted and recorded; the system does not assert cash was physically counted.
- **P0:** Checkout calculates subtotal, discount, tax per configured shop rules, rounding, paid amount, and due amount, with a final review screen.
- **P0:** Completed sale receives immutable receipt number and supports browser print, PDF/download where supported, and shareable text/link.
- **P0:** Receipt includes shop identity, receipt number, local date/time, items, quantity, unit price, discounts, taxes, tenders, total, change/due, cashier, and return policy text.
- **P0:** Repeated submission with the same idempotency key cannot create a duplicate sale.
- **P0:** Void and return require permission and reason; they produce linked compensating entries and never erase the source sale.
- **P1:** Reprint is allowed and marked as a copy; changing receipt template affects only future receipts.

### 2.5 Customers and suppliers
- **P0:** Customer profile has display name, optional phone, optional email/address, notes, consent/source metadata, and activity history.
- **P0:** Walk-in customer is available without collecting personal information.
- **P0:** Duplicate phone warning is shown; merging records is restricted to owner/manager and audited.
- **P0:** Customer history displays sales, returns, orders, and recorded payments within permission.
- **P1:** Supplier profile stores contact and business details, products supplied, and purchase history.
- **P1:** Customer credit/receivable is disabled by default; enabling it requires owner configuration and explicit credit permissions. The app records operational balances but is not a lending or accounting system.

### 2.6 Online catalogue and orders
- **P0:** Each shop can enable or disable a public, shop-specific catalogue and configure its URL, hours, fulfilment options, and minimum order.
- **P0:** Customers can browse searchable products, current public price, availability state, and images without seeing cost, internal stock count, or private notes.
- **P0:** Customer submits name, verified phone, fulfilment choice/address where needed, requested quantities, and optional note.
- **P0:** Order is a request until shop staff accepts it; checkout cannot imply stock or payment is guaranteed until confirmed.
- **P0:** Order lifecycle: `submitted` → `accepted` or `rejected` → `preparing` → `ready`/`out_for_delivery` → `completed`; cancellation is separately recorded.
- **P0:** Accepted orders reserve stock according to the reservation rule in the data model. Expired/rejected/cancelled orders release reservations.
- **P0:** Staff may record cash on delivery or manual payment. Digital payment remains unverified until staff checks evidence or a configured provider confirms it.
- **P1:** Customer can retrieve their order using a private, unguessable link and verified phone challenge.
- **P1:** Notifications are sent only through configured providers; the UI still works if notification delivery fails.

### 2.7 Reports and exports
- **P0:** Dashboard shows today's sales, payment totals by method/status, order counts, low stock, expiring stock, and unresolved tasks.
- **P0:** Reports support date range, local shop timezone, location, product/category, cashier, and payment method filters where relevant.
- **P0:** Sales report distinguishes gross sales, discounts, refunds, net sales, tax, and amounts collected/outstanding.
- **P0:** Inventory report distinguishes on-hand, reserved, available, value-at-cost, and movement history; valuation method is weighted average cost for reporting only.
- **P0:** Month view compares months using the shop's timezone; incomplete current month is clearly labeled.
- **P0:** Export follows exactly the active filters and column definitions; export is permission checked and audited.
- **P1:** CSV is required; XLSX and PDF are optional only if they preserve values and localization correctly.
- **P1:** Report definitions and formulas are documented and test-covered.

### 2.8 PWA, connectivity, and usability
- **P0:** Installable web app with app shell, explicit update prompt, offline indicator, and accessible loading/error/empty states.
- **P0:** Cached catalog and permitted stock snapshot support product lookup while offline; stale data is labeled with last-sync time.
- **P0:** Offline POS sale is queued locally only after cashier confirmation and marked pending; the user sees pending count and retry state.
- **P0:** Offline sale sync uses a stable client-generated ID, idempotency, permission recheck, and server-side stock validation.
- **P0:** A stock conflict never silently changes the sale. The cashier/manager receives a resolution choice and audit record.
- **P0:** Sensitive actions, staff management, exports, order acceptance, and stock receiving require connectivity.
- **P1:** Provide printer-friendly receipt layout and common Bluetooth/network printer compatibility through browser print; no specific printer protocol is promised in MVP.

## 3. Business rules

1. Monetary values are stored as integer minor units with an ISO currency code; BDT uses two decimal places unless a documented rounding rule says otherwise.
2. All business timestamps are stored in UTC and displayed/calculated in the shop's configured timezone. Default timezone is `Asia/Dhaka`.
3. Sales and stock movements are immutable after posting; corrections create linked entries.
4. Stock is not allowed below zero for online reservations or online acceptance. POS negative-stock policy is disabled by default and can only be enabled by owner.
5. Reservation quantity reduces available stock but not physical on-hand stock.
6. Order submission does not reserve stock. Acceptance reserves it atomically; insufficient stock blocks acceptance.
7. Batch-managed products use FEFO (first-expiry-first-out) allocation by default; FIFO by received date for products without expiry. Staff can override only with permission and reason.
8. Tax rates and inclusive/exclusive behavior are shop-configured. Defaults do not claim Bangladesh tax compliance.
9. A digital payment reference is evidence metadata, not confirmation of settlement.
10. Returns do not automatically return goods to sellable stock. Staff selects restock, damaged, or quarantine disposition.
11. Archived products remain in historical records and cannot be newly sold.
12. Customer account creation is optional for first online order, but phone verification is mandatory before order submission.

## 4. Non-functional requirements

- **Performance:** p75 under 2 seconds for common authenticated page transitions and under 500 ms server response for simple reads at pilot scale, excluding network latency and external services.
- **Availability:** initial production target 99.5% monthly, excluding announced maintenance.
- **Recovery:** maximum data loss target (RPO) 24 hours; restoration target (RTO) 8 hours for initial production.
- **Scale baseline:** 1,000 shops, 20 concurrent staff per shop, 100,000 products per shop data-model ceiling; load tests establish actual supported limits before public launch.
- **Accessibility:** WCAG 2.2 AA target for core flows, keyboard support, visible focus, screen-reader labels, and 44px minimum touch targets.
- **Compatibility:** current and previous major versions of Chrome Android, Safari iOS, Chrome desktop, and Edge desktop.
- **Privacy:** collect only data needed for operations; expose data export and account closure workflow.
- **Maintainability:** strict TypeScript, schema validation at boundaries, domain-focused tests, documented migrations, no business logic in UI components.
- **Localization:** no hardcoded user-facing strings in feature code; Bangla and English translations required for shipped workflows.

## 5. Acceptance checklist

A release candidate must pass the applicable gates in the [project plan](00-project-plan.md), [quality plan](08-quality-plan.md), and [operations plan](07-operations.md). A feature is not complete if loading, error, empty, permission-denied, offline, and small-screen states are missing.
