# Data Model

## 1. Conventions

- Primary keys: UUIDs generated server-side; public identifiers are separate, non-sequential values.
- Every tenant-owned record includes `shop_id`; location-scoped records include `location_id`.
- Store timestamps in UTC (`created_at`, `updated_at`); retain `occurred_at` where the business event time differs.
- Money: integer minor units plus ISO currency code; no floating-point arithmetic.
- Quantities: fixed-precision decimal with a defined unit and scale; reject unsupported precision.
- Soft archive with `archived_at` for mutable master data. Posted financial/stock records are immutable.
- Use foreign keys, unique constraints, check constraints, and indexes for invariants, not application checks alone.
- A **shop** is one customer-visible **store tenant**. An owner may own several shops, staff belong to one shop, and a customer identity may join several shops; billing, approval, storefront, domains, and business data remain per shop.

## 2. Entity map

```text
User --< Membership >-- Shop --< Location
PlatformUser --< PlatformRoleGrant
Shop --1 StorefrontProfile --< StoreDomain
Shop --< Subscription >-- PlanVersion --< Invoice --< SubscriptionPayment
Shop --< Category --< Product --< Variant
Product/Variant --< StockMovement >-- Location
Product/Variant --< Lot/Batch
Shop --< Sale --< SaleLine
Sale --< Tender
Sale --< Return --< ReturnLine
Shop --< Customer --< Sale/Order
Shop --< OnlineOrder --< OrderLine --< Reservation
Shop --< Supplier --< PurchaseOrder --< PurchaseLine
Purchase receipt --< StockMovement
User/Shop/Record --< AuditEvent
```

## 3. Core entities and required fields

### Identity and tenancy
- **User:** `id`, normalized unique required email, optional normalized phone, email-verification timestamp, status, locale, timestamps. Email is the account identifier; phone is secondary contact data and is not used for login. Credentials and authenticators are separate security records.
- **Credential:** `user_id`, adaptive password hash, password-updated time, and credential status. Never store plaintext/reversible password.
- **Session:** user, hashed opaque token, created/last-used/expiry/revocation times, safe device metadata.
- **PhoneVerificationChallenge:** user, Argon2id-hashed code, five-minute expiry, attempt count, consumed time; retain only for the short verification lifecycle.
- **EmailVerificationChallenge:** user, hashed one-time token/code, short expiry, attempt count, consumed time; use for primary email verification and account recovery where specified.
- **TotpFactor:** user, encrypted secret, confirmed/disabled timestamps, key version. Never expose the secret after enrollment.
- **RecoveryCode:** user, one-way hash, consumed timestamp; issue once, display once, rotate by invalidating prior set.
- **PasswordResetChallenge:** user, hashed single-use token, expiry, attempt/consumed time; deliver only to the account's verified email and rate-limit separately.
- **Shop:** `id`, created-by user, name, unique platform slug, currency, timezone, default locale, validated settings, `review_status`, `service_status`, and timestamps.
- **Membership:** `shop_id`, `user_id`, role reference, status, invited/accepted timestamps; unique active membership per pair. Future policy also limits staff accounts to one store while allowing customer identities to link to multiple store-scoped profiles.
- **Role / Permission:** super-admin-managed global permission catalog and platform role grants, plus shop-scoped roles whose permission-key assignments are configurable by that shop's owner. Permission keys are stable identifiers, not labels. Owner role management is limited to strictly subordinate users in that shop; a shop role cannot modify global definitions or another shop. Default shop templates are listed in the [SaaS role matrix](./11-saas-platform.md#store-roles).
- **Location:** `shop_id`, name, address, type, status. MVP may expose one default location but must not assume a location-less inventory model.
- **PlatformRoleGrant:** user, platform role (`super_admin`, `billing_admin`, `support_operator`), granted/revoked by, reason, timestamps. This is separate from shop membership.

### SaaS commerce and public store
- **PlanVersion:** platform-managed plan name, BDT price in minor units, billing interval, feature/limit snapshot, effective period, published/retired state, creator. An edit creates a new version.
- **Subscription:** `shop_id`, selected plan version, status, start/paid-through/end dates, cancellation state, created/updated by. One current subscription per store.
- **Invoice:** subscription, unique invoice number, immutable plan/price/currency/interval snapshot, period, issue/due/paid timestamps, status, totals.
- **SubscriptionPayment:** invoice, submitted method, amount/currency, reference and private evidence reference, submitted actor/time, verification status, verified/rejected actor/time/reason. External payment evidence never implies settlement.
- **StorefrontProfile:** unique `shop_id`, structured owner-editable name/story/contact/hours/policies/social links/theme token/catalog visibility, draft version, published version/snapshot, and publish time. Draft edits stay private; the public host serves the published snapshot. Publish/unpublish actors are recorded in audit events. No executable content.
- **StoreDomain:** `shop_id`, normalized unique hostname, platform/custom type, primary flag, state, hashed DNS challenge, verified/provisioning/active timestamps, TLS provider reference/state, disabled reason. Provider secrets are not stored in the row.
- **StoreStatusHistory:** shop, state machine (`review`, `subscription`, `service`), prior/next state, actor, reason, timestamp, request ID.
- **PlatformAuditEvent:** platform actor, action, resource type/id, timestamp, reason, request ID, redacted metadata. Store actions are not conflated with business audit events.
- **SupportAccessGrant:** platform user, shop, allowed scopes, reason/ticket, start/expiry/revocation, approver, access log reference.

### Catalog
- **Category:** shop, name(s), parent, sort order, archive state.
- **Product:** shop, name(s), description, category, unit, tracking mode (`simple`/`lot_expiry`), tax rule, active/archive state, image reference.
- **Variant:** product, variant label/options, SKU, barcode, cost minor units, selling price minor units, optional compare-at price, low-stock threshold, unit.
- SKU/barcode are unique per shop when non-null. Historical sale lines snapshot all customer-facing product labels and prices.

The initial catalog migrations add tenant-scoped `Category`, `Product`, and `ProductVariant` records. Composite foreign keys keep category, product, and variant relationships inside one shop; product archive is soft; a partial unique index permits only one default variant per product. Product creation adds a `Default` variant, and the catalog UI/API also supports additional labeled variants. Image upload/storage is not implemented yet.

### Inventory
- **StockMovement:** shop, location, product/variant, signed quantity, movement type, source entity/id, cost snapshot, lot reference, actor, occurred/created timestamp, reason, idempotency key.
- **StockBalance (projection):** shop, location, product/variant, on-hand, reserved, available, projection version, updated timestamp. Rebuildable from movements plus active reservations.
- **Lot/Batch:** product/variant, location, lot code, received date, expiry date, original quantity, status.
- **Reservation:** order and order line, product/variant, location, quantity, state, expiry/release timestamp.
- **StockCount:** location, state, started/completed by and timestamps; lines snapshot expected quantity and counted quantity.

The first inventory implementation adds tenant-scoped `StockMovement` and `StockBalance` records. Receipts and reasoned adjustments append immutable movements and update the balance projection in one transaction; the database rejects zero movements and negative on-hand/reserved balances. Movement requests require an `Idempotency-Key`, bind it to the shop, actor, and request fingerprint, and record a shop audit event. Counts, transfers, lots/expiry, and reservations remain unimplemented.

### Sales and payments
- **Sale:** shop, location, receipt number, customer nullable, cashier, status, currency, totals (subtotal, discount, tax, total, paid, due), local business date, idempotency key, completed timestamp.
- **SaleLine:** sale, product/variant nullable for archived reference, description/SKU snapshots, quantity, unit price, discount, tax, line total, cost snapshot.
- **Tender:** sale/order, method (`cash`, `mfs_manual`, `bangla_qr_manual`, `bank_transfer_manual`, `card_external`, `other_configured`), amount, status (`pending_verification`, `confirmed`, `rejected`), reference/evidence metadata, verified actor/time, resolution reason.
- **Return:** source sale, reason, actor, status, totals, created timestamp.
- **ReturnLine:** source sale line, quantity, refund amount, disposition (`restock`, `damaged`, `quarantine`).

The initial POS slice stores sale/line/tender snapshots and shop-sequenced receipt numbers. The server calculates tax and totals from persisted product prices, requires tenders to match the total exactly, and commits the sale, stock deductions/movements, tenders, receipt counter, and audit event atomically. Cash is confirmed at checkout; manual/mobile, bank-transfer, external-card, and other non-cash tenders stay pending verification. Payment verification/rejection records the actor, timestamp, and reason; a cashier cannot verify their own sale's tender. Returns, voids, and refunds remain to be implemented.

### Customers, orders, purchasing
- **Customer:** shop, display name, optional normalized phone/email/address, notes, consent/source fields, archive state.
- **OnlineOrder:** shop, public opaque lookup token hash, customer reference or minimal guest snapshot, status, fulfilment mode/address snapshot, currency/totals, payment state, created/accepted/completed timestamps.
- **OrderLine:** product reference nullable, item/variant snapshot, quantity, unit price, discount/tax, line total.
- **Supplier:** shop, name, contacts, address, notes, status.
- **PurchaseOrder:** shop, location, supplier, status, expected date, currency, totals, actor.
- **PurchaseLine:** product/variant, ordered/received quantities, unit cost, lot/expiry details.

### Future customer/staff identity model (not implemented)
- Keep the customer login identity separate from each store's customer profile. One customer account may link to multiple store-scoped profiles/memberships; store-specific consent, notes, and orders remain isolated.
- Staff membership is restricted to one store per staff account, while an owner may manage multiple stores. Enforce this in server authorization and database constraints, not only in the store switcher.
- Owner-created staff/customer accounts need a credential state such as `must_change_password` and a temporary-credential lifecycle. Until the account holder sets a new password, authorize only password setup/change, recovery, and sign-out; block workspace access and sensitive operations.
- These requirements need a migration and end-to-end authorization tests before implementation. The existing `Customer` model is shop-scoped and does not yet provide shared customer login, cross-store enrollment, or active-store switching.

### Support and traceability
- **AuditEvent:** shop, actor, action, resource type/id, timestamp, request/correlation ID, reason, redacted before/after summary. No password, OTP, session token, recovery code, TOTP secret, or full payment credential.
- **IdempotencyRecord:** tenant, actor, operation, key, request hash, status, result reference, expiry.
- **ImportBatch / ImportRow:** creator, type, file reference, state, row numbers, validation issues, applied results.
- **OutboxEvent / Job:** event type, payload with minimum data, attempt count, scheduled/processed timestamps, terminal error category.

## 4. Invariants

1. A business record cannot reference a different shop's product, customer, location, order, or user membership.
2. A sale's currency equals the shop currency at sale time; the code is snapshotted.
3. Posted sale lines, tenders, stock movements, and returns are never updated to rewrite history.
4. A sale may complete once per idempotency key and its inventory deduction is atomic with completion.
5. Available quantity is `on_hand - active_reserved`; it is not directly editable.
6. All movement quantities use the product's canonical unit after explicit conversion.
7. Reservation release and sale completion are idempotent.
8. Receipt numbers are unique within a shop and never reused.
9. Return quantity cannot exceed the unreturned source sale quantity.
10. A payment marked confirmed records who/what confirmed it and when.
11. Lot expiry allocation follows FEFO unless a privileged, reasoned override is recorded.
12. All report queries filter by tenant, date range, and permission.
13. Shop membership does not grant platform authority; a platform role does not grant access to tenant business data.
14. A store is operational only when review is `approved`, subscription is `active`, and service is not suspended.
15. Platform-admin status lists contain administrative metadata only; business-record access needs a separate time-limited support grant.
16. Each store has independent invoices, payment records, plan/price snapshots, and service status.
17. A subscription becomes active only after an authorized billing actor verifies payment or a separately approved provider confirms it.
18. A custom hostname is unique across tenants and active only after server-observed ownership verification plus TLS readiness.
19. Email is the unique primary account identifier; an optional phone number cannot authenticate or replace verified email.
20. Shop role and permission assignments are tenant-scoped. Owners may alter only their shop's role mappings and may not administer an equal- or higher-authority user.
21. Global permission definitions and platform roles are managed only by super-admin authority; all role/permission edits are audited.
19. Storefront drafts are not publicly served; public host resolution returns data for exactly one active, eligible store.
20. TOTP secrets are encrypted, recovery codes are hashed and one-use, and reset/session tokens are hashed and expiring.

## 5. Lifecycle and retention

- Master data is archived; references remain visible in historical records.
- Sales, stock movements, payments, and audit events are retained according to the approved legal/accounting retention policy for the operating jurisdiction. Retention period must be selected by the business before production; until then, do not implement automatic deletion.
- User account closure deactivates access immediately and starts an owner-requested data export/deletion review. Records subject to legal retention are not erased automatically.
- Online order lookup tokens are stored hashed and expire after the configured retention window.
- Imports and exports are private, short-lived, and deleted after the configured expiry; successful export metadata remains in audit history.
- Billing invoices and verified subscription payment history are retained under the approved business retention policy; owner-facing account closure does not erase required billing/audit records.
- TOTP seeds, password-reset challenges, session tokens, and DNS ownership challenges are removed or invalidated when their lifecycle ends; audit events retain only non-secret outcomes.

## 6. Reporting definitions

- **Gross sales:** sum of completed sale line amounts before discounts, returns excluded.
- **Discounts:** sum of sale discounts.
- **Net sales:** gross sales minus discounts minus posted sale returns, before tax unless named otherwise.
- **Tax collected:** sum of tax snapshots on completed sales less returned tax.
- **Collected:** confirmed tenders only; pending verification is reported separately.
- **On-hand:** net posted stock movements.
- **Reserved:** active reservation quantities.
- **Available:** on-hand less active reservations.
- **Inventory value at cost:** current on-hand quantity times weighted average recorded receipt cost; show as an estimate and document treatment of adjustments/returns.
- Date-filtered reports use shop-local calendar boundaries converted to UTC.

## 7. Migration requirements

Every migration is reviewed, tested against an empty database and a representative prior schema, and has a documented rollback or forward-recovery plan. Data backfills are bounded and resumable. Destructive schema changes use an expand/migrate/contract sequence.
