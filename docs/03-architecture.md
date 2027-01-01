# Architecture

## 1. Baseline stack

- **Application:** Next.js App Router with TypeScript, React server components for read-oriented views, and client components for interaction-heavy flows.
- **API:** versioned same-origin HTTP JSON endpoints under `/api/v1`; UI calls the same contract as future supported clients.
- **Database:** PostgreSQL, authoritative for identity-to-shop membership and all business records.
- **Data access:** Prisma ORM 7 schema/migrations and generated client using the PostgreSQL `pg` driver adapter with UTC database sessions; repositories must scope business queries to an authorized tenant. Raw SQL is permitted for measured/reporting needs with tests.
- **Validation:** shared schema validation at HTTP and import boundaries; domain invariants enforced in application/domain services and database constraints where possible.
- **PWA:** service worker and IndexedDB for app shell, permitted read snapshots, and pending POS command queue.
- **Files:** private object storage for uploaded product images and generated exports; signed, short-lived access.
- **Jobs:** database-backed job/outbox table initially; add a separate queue only when measured throughput or latency requires it.
- **Observability:** structured logs, metrics, tracing, and error reporting with redaction of personal and payment data.
- **Account security:** server-managed password/session lifecycle and TOTP MFA with one-time hashed recovery codes.

Framework/runtime versions are selected and pinned during implementation. Upgrade cadence and compatibility are recorded in repository maintenance documentation.

## 2. System context

```text
Store owner/staff/customer/platform-admin browser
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
        +---- configured DNS/TLS provider only after custom-domain infrastructure approval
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
    platform/          # store review, plans, invoices, payment reconciliation
    storefront/        # structured public profile and domain lifecycle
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

Each store is a tenant and subscription boundary. A user can have memberships in multiple stores, with a different role in each. Every business query is scoped by `shop_id` and, where applicable, `location_id`. The server derives authorized store membership from the authenticated session; it does not trust a client-supplied shop ID as authorization. Repository APIs require tenant scope. PostgreSQL row-level security may be added as defense in depth, but application authorization and tenant-scoped queries remain mandatory and tested.

Platform roles and the global permission catalog are a separate authorization namespace and session context managed by super-admin workflows. Platform route handlers must use platform permissions; store roles never imply platform authority. Platform admins can read administrative status metadata but not store sales, inventory, customer records, or evidence by default. Support access is a separate, time-limited, reasoned grant.

Shop owners can customize role-to-permission assignments only within each shop where they are the owner. Those role definitions never change the global catalog or another shop. An owner may manage role assignments only for users strictly below them in that shop's authority hierarchy. Every use-case declares its permission and checks the current actor, shop, target user/resource, and effective permission server-side before reading or mutating protected records. UI permission checkboxes only edit configuration; they do not authorize actions.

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

### Store activation and billing
Review approval and paid subscription are separate state machines. Payment verification, invoice settlement, subscription activation, and store service activation happen transactionally with their corresponding audit/outbox records. A store becomes operational only when review is approved, subscription is active, and no suspension exists.

### Store ownership and subscription
Each store has its own subscription, invoices, payment records, and service status. Creating another store never copies membership, customer, stock, billing, or domain records from an existing tenant.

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

## 8. Platform accounts, MFA, and password recovery

- Password hashes, session secrets, TOTP seeds, and recovery codes are server-only. Encrypt TOTP seeds at rest with a managed secret/key; store recovery-code hashes only.
- TOTP is required for store owners and all platform administrators. A user must complete MFA enrollment before store activation or platform-admin actions.
- Recovery codes are one-time, shown only at creation/rotation, and consumed atomically. Lost-factor account recovery uses a separately audited support review; support cannot read or issue the user's secret.
- Email is the unique, normalized primary account identifier. Account signup and sign-in require email and password; verify email before granting a fully active account. Phone is optional secondary contact data and is not accepted as the account login identifier.
- Password reset uses a verified-email challenge and single-use expiring token; password change requires current password or recent strong reauthentication. Revoke other sessions after a successful credential change.
- Password reset/change, TOTP setup/disable, billing verification, plan-price changes, platform role changes, and store suspension require audit and appropriate step-up.

## 9. Storefront domains and request routing

The public hostname resolver normalizes the host, resolves exactly one active domain mapping, and only then loads the corresponding active store. Platform-provided subdomains are the fallback. Custom domains require server-verified DNS ownership and provider-confirmed TLS readiness. Draft/disabled domains, unknown hosts, unpaid/suspended tenants, and duplicate mappings serve no tenant content. Domain ownership challenges and certificate state are never trusted from browser input.

DNS and certificate operations are provider adapters. Production signup for custom domains remains disabled until the selected hosting provider supports safe verification, certificate automation, and domain removal.

## 10. API and generated contracts

Use the [API contract](05-api-contract.md). JSON schemas and API documentation should be generated or verified from route schemas where practical. Backward-incompatible changes require a version change or an explicitly managed compatibility window.

## 11. Error handling

Use typed domain/application errors for expected cases (validation, permission, conflict, unavailable integration). Map them to stable API error codes. Unexpected errors are logged with a correlation ID and return a generic message. Never catch and suppress unknown errors or return success-shaped fallbacks.

## 12. Performance and scaling

Start with a modular monolith and one PostgreSQL database. Use pagination, indexed tenant-scoped queries, bounded exports, and asynchronous generation for large files. Add read replicas, queue service, or service separation only in response to measured bottlenecks. Do not split POS, inventory, and sales into separate services before transactional consistency is established.

## 13. Architecture decision rule

Record a new material platform or data decision in the [decision register](10-decision-register.md), including migrations, rollback, security and operating impact. No external service or payment provider is considered configured merely because an adapter exists.
