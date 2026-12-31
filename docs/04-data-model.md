# Data Model

## 1. Conventions

- Primary keys: UUIDs generated server-side; public identifiers are separate, non-sequential values.
- Every tenant-owned record includes `shop_id`; location-scoped records include `location_id`.
- Store timestamps in UTC (`created_at`, `updated_at`); retain `occurred_at` where the business event time differs.
- Money: integer minor units plus ISO currency code; no floating-point arithmetic.
- Quantities: fixed-precision decimal with a defined unit and scale; reject unsupported precision.
- Soft archive with `archived_at` for mutable master data. Posted financial/stock records are immutable.
- Use foreign keys, unique constraints, check constraints, and indexes for invariants, not application checks alone.

## 2. Entity map

```text
User --< Membership >-- Shop --< Location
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
- **User:** `id`, normalized phone, optional email, credential hash/provider identity, phone verification timestamp, status, locale, timestamps.
- **Shop:** `id`, owner/user reference, name, slug/public storefront key, currency, timezone, default locale, settings JSON restricted to validated configuration, status.
- **Membership:** `shop_id`, `user_id`, role reference, status, invited/accepted timestamps; unique active membership per pair.
- **Role / Permission:** system role templates plus shop-specific role grants. Permission keys are stable strings, not labels.
- **Location:** `shop_id`, name, address, type, status. MVP may expose one default location but must not assume a location-less inventory model.

### Catalog
- **Category:** shop, name(s), parent, sort order, archive state.
- **Product:** shop, name(s), description, category, unit, tracking mode (`simple`/`lot_expiry`), tax rule, active/archive state, image reference.
- **Variant:** product, variant label/options, SKU, barcode, cost minor units, selling price minor units, optional compare-at price, low-stock threshold, unit.
- SKU/barcode are unique per shop when non-null. Historical sale lines snapshot all customer-facing product labels and prices.

### Inventory
- **StockMovement:** shop, location, product/variant, signed quantity, movement type, source entity/id, cost snapshot, lot reference, actor, occurred/created timestamp, reason, idempotency key.
- **StockBalance (projection):** shop, location, product/variant, on-hand, reserved, available, projection version, updated timestamp. Rebuildable from movements plus active reservations.
- **Lot/Batch:** product/variant, location, lot code, received date, expiry date, original quantity, status.
- **Reservation:** order and order line, product/variant, location, quantity, state, expiry/release timestamp.
- **StockCount:** location, state, started/completed by and timestamps; lines snapshot expected quantity and counted quantity.

### Sales and payments
- **Sale:** shop, location, receipt number, customer nullable, cashier, status, currency, totals (subtotal, discount, tax, total, paid, due), local business date, idempotency key, completed timestamp.
- **SaleLine:** sale, product/variant nullable for archived reference, description/SKU snapshots, quantity, unit price, discount, tax, line total, cost snapshot.
- **Tender:** sale/order, method (`cash`, `mfs_manual`, `bangla_qr_manual`, `bank_transfer_manual`, `card_external`, `other_configured`), amount, status (`pending_verification`, `confirmed`, `rejected`, `refunded`), reference/evidence metadata, verified actor/time.
- **Return:** source sale, reason, actor, status, totals, created timestamp.
- **ReturnLine:** source sale line, quantity, refund amount, disposition (`restock`, `damaged`, `quarantine`).

### Customers, orders, purchasing
- **Customer:** shop, display name, optional normalized phone/email/address, notes, consent/source fields, archive state.
- **OnlineOrder:** shop, public opaque lookup token hash, customer reference or minimal guest snapshot, status, fulfilment mode/address snapshot, currency/totals, payment state, created/accepted/completed timestamps.
- **OrderLine:** product reference nullable, item/variant snapshot, quantity, unit price, discount/tax, line total.
- **Supplier:** shop, name, contacts, address, notes, status.
- **PurchaseOrder:** shop, location, supplier, status, expected date, currency, totals, actor.
- **PurchaseLine:** product/variant, ordered/received quantities, unit cost, lot/expiry details.

### Support and traceability
- **AuditEvent:** shop, actor, action, resource type/id, timestamp, request/correlation ID, reason, redacted before/after summary. No password, OTP, session token, or full payment credential.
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

## 5. Lifecycle and retention

- Master data is archived; references remain visible in historical records.
- Sales, stock movements, payments, and audit events are retained according to the approved legal/accounting retention policy for the operating jurisdiction. Retention period must be selected by the business before production; until then, do not implement automatic deletion.
- User account closure deactivates access immediately and starts an owner-requested data export/deletion review. Records subject to legal retention are not erased automatically.
- Online order lookup tokens are stored hashed and expire after the configured retention window.
- Imports and exports are private, short-lived, and deleted after the configured expiry; successful export metadata remains in audit history.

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
