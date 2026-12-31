# Architecture

## 1. Baseline stack

- **Application:** Next.js App Router with TypeScript, React server components for read-oriented views, and client components for interaction-heavy flows.
- **API:** versioned same-origin HTTP JSON endpoints under `/api/v1`; UI calls the same contract as future supported clients.
- **Database:** PostgreSQL, authoritative for identity-to-shop membership and all business records.
- **Data access:** Prisma schema/migrations and typed repositories; raw SQL is permitted for measured/reporting needs with tests.
- **Validation:** shared schema validation at HTTP and import boundaries; domain invariants enforced in application/domain services and database constraints where possible.
- **PWA:** service worker and IndexedDB for app shell, permitted read snapshots, and pending POS command queue.
- **Files:** private object storage for uploaded product images and generated exports; signed, short-lived access.
- **Jobs:** database-backed job/outbox table initially; add a separate queue only when measured throughput or latency requires it.
- **Observability:** structured logs, metrics, tracing, and error reporting with redaction of personal and payment data.

Framework/runtime versions are selected and pinned during implementation. Upgrade cadence and compatibility are recorded in repository maintenance documentation.

## 2. System context

```text
Shop staff/customer browser
        |
        | HTTPS: Next.js UI + /api/v1
        v
Application layers
  - UI and route handlers
  - authentication / authorization
  - application use-cases
  - domain rules
  - repositories
        |
        +---- PostgreSQL (tenant-scoped records, ledger, outbox)
        +---- private object storage (images, exports)
        +---- configured SMS/email provider (verification/notifications)
        +---- configured payment provider only after separate integration approval
```

External integrations are adapters. A missing or failed adapter must not produce a success state.

## 3. Code organization

Organize by feature/domain, with explicit boundaries. Initial proposed structure:

```text
src/
  app/                 # route segments, layouts, pages
  features/
    auth/
    shop/
    catalog/
    inventory/
    pos/
    orders/
    customers/
    purchasing/
    reports/
    settings/
  server/
    api/v1/
    application/       # use-cases and transaction orchestration
    domain/            # invariants, value objects, policies
    repositories/      # persistence adapters
    auth/              # sessions, membership, permissions
    integrations/      # SMS, storage, payment, notification adapters
  components/          # genuinely shared UI
  lib/                 # formatting, schemas, safe utilities
  i18n/
  styles/
prisma/
  schema.prisma
  migrations/
```

The exact file layout may follow framework conventions, but these boundaries are mandatory:
- Route handlers authenticate, validate, authorize, call a use-case, and map errors.
- UI components do not issue direct database calls or contain business rules.
- Use-cases own transaction boundaries and invoke domain policy.
- Repositories require an explicit tenant/shop scope for business data.
- Domain policy is testable without Next.js, browser, or database runtime.
- Shared UI abstractions are created for stable repeated behavior, not hypothetical reuse.

## 4. Tenancy and authorization boundary

Every business query is scoped by `shop_id` and, where applicable, `location_id`. The server derives authorized shop membership from the authenticated session; it does not trust a client-supplied shop ID as authorization. Repository APIs require tenant scope. PostgreSQL row-level security may be added as defense in depth, but application authorization and tenant-scoped queries remain mandatory and tested.

Every use-case has a declared permission. Authorization occurs server-side before reading or mutating protected records. An active-shop selector changes context only after membership is verified.

## 5. Transactional workflows

### Sale completion
Within one database transaction:
1. Verify shop membership, permission, cart, active products, price snapshot, tax, and tender totals.
2. Check idempotency key and return the prior result if already processed.
3. Validate stock or record the explicitly enabled negative-stock exception.
4. Create immutable sale and sale lines, tenders, stock movements, and audit event.
5. Update/reserve inventory projections and create outbox events.
6. Commit; then render/print the receipt from persisted data.

### Online order acceptance
Within one transaction, confirm order state and available stock, create reservations, record actor and timestamp, update state, and add an outbox event. A retry is idempotent.

### Import
Upload/parse into a staged import batch; validate all rows and present a preview. On explicit confirmation, apply as one transaction when batch size permits; otherwise apply deterministic chunks and expose per-row results, with no claim of all-or-nothing if chunks are used. The selected implementation must state which mode applies before enabling large imports.

## 6. Inventory consistency

Stock movements are the source of truth. A cached balance/projection may be maintained transactionally for reads, but it must be reconcilable from the movement ledger. Reservations are distinct from physical movements. Every posted movement has a unique source reference or idempotency key to prevent double application.

All stock allocation happens in the database transaction using row-level locking or a safe conditional update. Client-side availability is advisory only.

## 7. PWA and offline synchronization

- Cache only the versioned app shell and explicitly approved, non-sensitive catalog snapshots.
- Do not cache authentication responses, customer personal records, or payment evidence in a shared browser cache.
- Store offline POS commands in IndexedDB encrypted by browser/platform capabilities where practical; never claim encryption that is not implemented.
- Bind queued commands to user, shop, device-local ID, creation time, and idempotency key.
- On reconnect, submit in order and show each result. Server rechecks session, membership, permissions, product status, prices, and stock.
- Pending commands cannot be silently edited into different sales; edits create a new command or a deliberate cancel/recreate flow.
- Logout clears local sensitive records and pending commands only after warning about unsynced sales and requiring explicit resolution.

## 8. API and generated contracts

Use the [API contract](05-api-contract.md). JSON schemas and API documentation should be generated or verified from route schemas where practical. Backward-incompatible changes require a version change or an explicitly managed compatibility window.

## 9. Error handling

Use typed domain/application errors for expected cases (validation, permission, conflict, unavailable integration). Map them to stable API error codes. Unexpected errors are logged with a correlation ID and return a generic message. Never catch and suppress unknown errors or return success-shaped fallbacks.

## 10. Performance and scaling

Start with a modular monolith and one PostgreSQL database. Use pagination, indexed tenant-scoped queries, bounded exports, and asynchronous generation for large files. Add read replicas, queue service, or service separation only in response to measured bottlenecks. Do not split POS, inventory, and sales into separate services before transactional consistency is established.

## 11. Architecture decision rule

Record a new material platform or data decision in the [decision register](10-decision-register.md), including migrations, rollback, security and operating impact. No external service or payment provider is considered configured merely because an adapter exists.
