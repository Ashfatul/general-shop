# Product Requirements

## 1. Product boundary

General Shop is a multi-tenant SaaS. Each store is an isolated tenant for catalog, stock, sales, purchasing, customers, public storefront, orders, payment records, and reports. Store owners self-serve their profile and billing. A separate platform-admin console controls review, plans, payment reconciliation, and service status. The product is not a bank, accounting ledger, tax authority, marketplace, or payment processor.

## 2. User stories and requirements

Priority: **P0** is required for MVP; **P1** is required for a useful pilot; **P2** is post-MVP.

### 2.1 Access and shop setup
- **P0:** Public registration is for shop owners only and starts the owner's first-shop onboarding. It creates the owner account, verifies the email, completes required security setup, and guides the owner into creating the first store; it does not expose customer or staff self-registration. Existing owners can create additional stores from their authenticated workspace.
- **P0:** Email is the primary account identifier; phone is optional secondary contact information and is never used as the account login identifier.
- **P0:** An owner may own multiple stores. A staff account belongs to exactly one store. A customer account can be associated with multiple stores without duplicating the customer's global login identity.
- **P0:** The store owner can create staff and customer accounts for that store, assign staff a shop-scoped role, and provision each new account with a unique, high-entropy temporary password (never one shared default password). The account holder must replace it with a personal password before entering the normal workspace or performing any sensitive operation; until then, only password setup/change, recovery, and sign-out are allowed.
- **P0:** A customer initially created by a store can later join/subscribe to additional stores from their signed-in customer account. “Subscribe to a store” means a customer-store association, not the store's paid SaaS subscription.
- **P0:** A signed-in customer can switch the active store to view that store's public information and their own orders there. Store switching changes the customer context only; every order and customer query remains scoped to the selected store and the customer's membership.
- **P0:** Owner configures name, address, phone, logo, language, timezone, currency, business hours, receipt footer, and order policy.
- **P0:** Owner provisions staff for their single store and assigns a shop-scoped role. Staff cannot join or switch to another store; provisioning credentials are temporary and require change before sensitive actions.
- **P0:** Store owners and platform administrators must enroll TOTP 2FA; staff 2FA can be required by the owner for sensitive roles.
- **P0:** One-time recovery codes are shown once, stored hashed, revocable/rotatable, and never emailed or logged.
- **P0:** Sign-in, sign-out, password reset/change, email change, phone change, TOTP setup/disable/recovery, session revocation, and verification have explicit success/error states.
- **P0:** Password reset requires a verified-email challenge and single-use expiring reset token; successful reset revokes other sessions.
- **P0:** Super-admin manages the global permission catalog and platform role definitions. Shop owners can configure role permissions only within their own shop and can assign or manage roles only for subordinate users in that shop.
- **P0:** Role permissions are editable through grouped checkboxes. Every protected action is still authorized server-side using the current actor, shop, resource, and effective permission; hidden/disabled controls never grant or prove access.
- **P0:** Owner can save/resume onboarding; store setup and subscription status are distinct and visible.
- **P1:** Onboarding includes a guided sample-data-free checklist and import template.

### 2.2 SaaS store lifecycle and platform administration
- **P0:** The platform root host at `/` is the system homepage, not a tenant storefront. It shows platform information and a paginated, system-wide store directory using only public store information.
- **P0:** An authenticated owner can create a store tenant and submit it for review without platform staff creating the tenant on their behalf.
- **P0:** Every store has a required unique platform subdomain. The owner sees live availability feedback while entering it, and the server/database enforce uniqueness again when saving.
- **P0:** A store subdomain resolves to that store's own public storefront and published product list; host resolution, not a client-supplied shop ID, selects the tenant.
- **P0:** Store owners can add an optional custom domain for their own store. After DNS ownership and TLS checks, both the custom domain and platform subdomain resolve to the same tenant.
- **P0:** Each store has separate review status (`draft`, `submitted`, `in_review`, `changes_requested`, `approved`, `rejected`), subscription status, and service status.
- **P0:** Owner can see status, required next action, review reason, current plan, invoice/payment status, public-domain status, and locked/unlocked capabilities.
- **P0:** Platform administrators use a separate console and separate permission namespace to search/filter stores and inspect administrative metadata.
- **P0:** Platform admin can approve, request changes, reject, reopen, suspend, or reinstate a store with a required reason and audit record.
- **P0:** Platform admin can see review, subscription, invoice/payment, domain/TLS, and service status for every store.
- **P0:** Platform admin cannot read a store's sales, inventory, customer records, or payment evidence by default; exceptional support access is scoped, time-bound, and audited.
- **P0:** Store is operational only when review is approved, subscription is active, and no suspension is in effect.
- **P0:** Before activation, owner can complete onboarding, edit a private catalog/profile, and manage billing; public storefront, POS, and online orders remain disabled.
- **P0:** Expired, unpaid, or cancelled stores become read-only: owner can access billing/status/export, but cannot create sales or public orders.
- **P0:** No public account signup can grant platform-admin access. Initial super-admin is provisioned through a protected bootstrap procedure.
- **P0:** Global permission and platform-role changes are super-admin-only, audited, and never editable from a shop context.

### 2.3 Pricing, invoices, and SaaS payment administration
- **P0:** Platform admin configures plans with BDT price, monthly/annual interval, included features, limits, effective date, and availability.
- **P0:** Each store has its own subscription, invoice, billing history, and paid-through date. Multiple stores owned by one user do not share payment state.
- **P0:** No trial or free plan is active by default. Owner cannot proceed to payment while no purchasable plan is configured.
- **P0:** Plan name, exact price, interval, limits, due date, and payment instructions are shown before owner confirmation.
- **P0:** Store owner may submit a manual SaaS payment record using cash, bank transfer, MFS, or Bangla QR with amount, method, reference, and optional private evidence.
- **P0:** Payment submission stays pending until an authorized billing administrator verifies or rejects it with a reason. A reference or upload alone is not confirmation.
- **P0:** Only verified payment activates/renews an invoice and subscription. Price/plan snapshots are immutable per invoice.
- **P0:** Billing admins can create/disable plans, review invoices, verify/reject payments, cancel at term end, and suspend/reinstate service.
- **P0:** Plan price changes do not alter an existing subscription term or invoice; upgrades/downgrades take effect at next renewal, with no proration in MVP.
- **P1:** Store owner can request cancellation and view the effective end date; no automatic deletion follows cancellation.
- **P1:** Automated payment-gateway collection/confirmation is excluded until a provider is separately approved and integrated.

### 2.4 Products and categories
- **P0:** Create, edit, archive, search, filter, and export products and categories.
- **P0:** Product fields: name, optional Bangla/English names, category, SKU, barcode, unit, cost, selling price, optional compare-at price, tax rule, low-stock threshold, image, active status, and tracking mode.
- **P0:** Product may have variants with their own SKU/barcode, price, and stock identity.
- **P0:** SKU and barcode are unique within a shop when present. Duplicate inputs are rejected with a field-level explanation.
- **P0:** Product changes do not rewrite old sale-line descriptions or prices.
- **P1:** Bulk import uses a downloadable CSV template, mapping/preview, validation, duplicate handling, and an atomic apply step.

### 2.5 Inventory and purchasing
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

### 2.6 POS and receipts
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

### 2.7 Customers and suppliers
- **P0:** Customer profile has display name, optional phone, optional email/address, notes, consent/source metadata, and activity history.
- **P0:** Walk-in customer is available without collecting personal information.
- **P0:** Duplicate phone warning is shown; merging records is restricted to owner/manager and audited.
- **P0:** Customer history displays sales, returns, orders, and recorded payments within permission.
- **P1:** Supplier profile stores contact and business details, products supplied, and purchase history.
- **P1:** Customer credit/receivable is disabled by default; enabling it requires owner configuration and explicit credit permissions. The app records operational balances but is not a lending or accounting system.

### 2.8 Online catalogue and orders
- **P0:** An approved, active store can enable a public, store-specific catalogue and configure its URL, hours, fulfilment options, and minimum order.
- **P0:** Customers can browse searchable products, current public price, availability state, and images without seeing cost, internal stock count, or private notes.
- **P0:** Customer submits name, verified phone, fulfilment choice/address where needed, requested quantities, and optional note.
- **P0:** Order is a request until shop staff accepts it; checkout cannot imply stock or payment is guaranteed until confirmed.
- **P0:** Order lifecycle: `submitted` → `accepted` or `rejected` → `preparing` → `ready`/`out_for_delivery` → `completed`; cancellation is separately recorded.
- **P0:** Accepted orders reserve stock according to the reservation rule in the data model. Expired/rejected/cancelled orders release reservations.
- **P0:** Staff may record cash on delivery or manual payment. Digital payment remains unverified until staff checks evidence or a configured provider confirms it.
- **P1:** Customer can retrieve their order using a private, unguessable link and verified phone challenge.
- **P1:** Notifications are sent only through configured providers; the UI still works if notification delivery fails.

### 2.9 Reports and exports
- **P0:** Dashboard shows today's sales, payment totals by method/status, order counts, low stock, expiring stock, and unresolved tasks.
- **P0:** Reports support date range, local shop timezone, location, product/category, cashier, and payment method filters where relevant.
- **P0:** Sales report distinguishes gross sales, discounts, refunds, net sales, tax, and amounts collected/outstanding.
- **P0:** Inventory report distinguishes on-hand, reserved, available, value-at-cost, and movement history; valuation method is weighted average cost for reporting only.
- **P0:** Month view compares months using the shop's timezone; incomplete current month is clearly labeled.
- **P0:** Export follows exactly the active filters and column definitions; export is permission checked and audited.
- **P1:** CSV is required; XLSX and PDF are optional only if they preserve values and localization correctly.
- **P1:** Report definitions and formulas are documented and test-covered.

### 2.10 PWA, connectivity, and usability
- **P0:** Installable web app with app shell, explicit update prompt, offline indicator, and accessible loading/error/empty states.
- **P0:** Cached catalog and permitted stock snapshot support product lookup while offline; stale data is labeled with last-sync time.
- **P0:** Offline POS sale is queued locally only after cashier confirmation and marked pending; the user sees pending count and retry state.
- **P0:** Offline sale sync uses a stable client-generated ID, idempotency, permission recheck, and server-side stock validation.
- **P0:** A stock conflict never silently changes the sale. The cashier/manager receives a resolution choice and audit record.
- **P0:** Sensitive actions, staff management, exports, order acceptance, and stock receiving require connectivity.
- **P1:** Provide printer-friendly receipt layout and common Bluetooth/network printer compatibility through browser print; no specific printer protocol is promised in MVP.

### 2.11 Owner-managed landing page and custom domain
- **P0:** Every approved, active store has a structured public landing page on a unique platform subdomain.
- **P0:** The required platform subdomain is assigned during onboarding and checked for availability in real time; a final database uniqueness constraint handles concurrent submissions.
- **P0:** The store's platform subdomain and verified custom domain show only that store's public profile and published products.
- **P0:** Owner can edit store name/story, logo/banner, contact/address, hours, approved social links, catalog visibility/order, policies, and basic share metadata.
- **P0:** Owner can preview draft changes and publish/unpublish; publication state and last-published time are visible.
- **P0:** MVP does not allow arbitrary JavaScript, CSS, executable embeds, or unsanitized HTML.
- **P0:** One optional custom domain per store can be added; it remains pending until server-side DNS ownership verification and TLS readiness both pass.
- **P0:** Store remains reachable on platform subdomain while the custom domain is being verified or has a recoverable configuration error.
- **P0:** Platform route resolution never serves one tenant's store content on another tenant's domain.
- **P1:** Owner can change the platform subdomain slug using uniqueness checks and a documented old-link redirect/alias policy.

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
13. A public store page, POS, and online ordering are enabled only when review is `approved`, subscription is `active`, and service is not suspended.
14. A store owner can configure content during review, but draft content is private until the owner publishes after activation.
15. Platform-admin authority is never inferred from store membership or client-side route visibility.
16. SaaS invoice/payment status is distinct from store-sale tender status. Manual evidence does not equal verified payment.
17. A custom domain is active only after server-observed ownership verification and TLS readiness; user input alone never establishes ownership.
18. On subscription expiry/cancellation, preserve data and owner billing/export access; block new operations without silently deleting the tenant.

## 4. Non-functional requirements

- **Performance:** p75 under 2 seconds for common authenticated page transitions and under 500 ms server response for simple reads at pilot scale, excluding network latency and external services.
- **Availability:** initial production target 99.5% monthly, excluding announced maintenance.
- **Recovery:** maximum data loss target (RPO) 24 hours; restoration target (RTO) 8 hours for initial production.
- **Scale baseline:** 1,000 shops, 20 concurrent staff per shop, 100,000 products per shop data-model ceiling; load tests establish actual supported limits before public launch.
- **Accessibility:** WCAG 2.2 AA target for core flows, keyboard support, visible focus, screen-reader labels, and 44px minimum touch targets.
- **Compatibility:** current and previous major versions of Chrome Android, Safari iOS, Chrome desktop, and Edge desktop.
- **Privacy:** collect only data needed for operations; expose data export and account closure workflow.
- **Tenant isolation:** all store data, public domains, APIs, exports, and staff memberships are isolated; platform admin metadata access is separately permissioned.
- **Authentication assurance:** TOTP required for store owners and platform administrators; password reset/recovery is rate-limited, auditable, and session-revoking.
- **Maintainability:** strict TypeScript, schema validation at boundaries, domain-focused tests, documented migrations, no business logic in UI components.
- **Localization:** no hardcoded user-facing strings in feature code; Bangla and English translations required for shipped workflows.

## 5. Acceptance checklist

A release candidate must pass the applicable gates in the [project plan](00-project-plan.md), [quality plan](08-quality-plan.md), and [operations plan](07-operations.md). A feature is not complete if loading, error, empty, permission-denied, offline, and small-screen states are missing.
