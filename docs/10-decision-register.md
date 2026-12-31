# Decision Register

This register is the source of truth for product and implementation choices. Decisions are explicit to prevent undocumented assumptions. Update affected documents whenever a decision changes.

## D-001 — Product is a multi-tenant SaaS modular monolith

- **Status:** Accepted
- **Decision:** One hosted application serves multiple shop workspaces. MVP has one workspace per shop owner, while entities and authorization support multiple branches/locations within a workspace. Start as a modular monolith.
- **Reason:** Keeps operational flows and stock/sale transactions consistent without premature distributed services.
- **Consequence:** Tenant isolation is a release-critical invariant; platform operators need controlled support tooling.

## D-002 — Mobile-first PWA, not native apps

- **Status:** Accepted
- **Decision:** Deliver responsive Next.js web application installable as a PWA. No native iOS/Android app in MVP.
- **Reason:** One maintained client supports phone and desktop and can provide a constrained offline POS.
- **Consequence:** Browser printing and offline storage vary by device; compatibility is tested and boundaries are documented.

## D-003 — Bangladesh defaults

- **Status:** Accepted
- **Decision:** Default currency BDT, timezone `Asia/Dhaka`, interfaces Bangla and English, phone verification based on validated Bangladesh numbers.
- **Reason:** Initial target customers are small shops in Bangladesh.
- **Consequence:** Currency/timezone are explicit per shop; implementation does not claim general international readiness.

## D-004 — Phone-led authentication

- **Status:** Accepted
- **Decision:** Phone is the primary account identifier; verified phone is required. Password-based account credential is the baseline; optional passwordless login may be added only through a selected provider and security review. Email is optional.
- **Reason:** Fits target users and order contact patterns.
- **Consequence:** Production requires an SMS provider and abuse controls. Provider selection, contract, pricing, and credentials are production setup gates, not silently chosen here.

## D-005 — PostgreSQL is authoritative

- **Status:** Accepted
- **Decision:** PostgreSQL is source of truth. Use Prisma migrations and typed data access; preserve explicit transaction boundaries.
- **Reason:** Relational constraints and transactions fit inventory, tenders, orders, and tenant membership.
- **Consequence:** Schema migrations and backup/restore are first-class release artifacts.

## D-006 — Stock ledger, not directly edited quantity

- **Status:** Accepted
- **Decision:** Stock changes are immutable movements; balances are projections. Reservations are separate from physical stock.
- **Reason:** Enables reconciliation and explains why stock changed.
- **Consequence:** Every adjustment needs an actor and reason; concurrent sale/order writes need transactional allocation.

## D-007 — Orders reserve only on acceptance

- **Status:** Accepted
- **Decision:** Customer order submission is a request and does not reserve stock. Staff acceptance atomically checks and reserves stock.
- **Reason:** Prevents abandoned carts or unreviewed requests from blocking inventory.
- **Consequence:** Customer UI must not promise availability until the shop accepts; rejected/cancelled/expired accepted orders release reservations.

## D-008 — Payments are recorded, not presumed integrated

- **Status:** Accepted
- **Decision:** MVP supports cash and records manual MFS, Bangla QR, bank transfer, and external card-terminal payments. Manual digital payments stay pending until authorized verification. No live gateway is implied.
- **Reason:** Provider APIs, commercial access, settlement behavior, fees, and compliance vary.
- **Consequence:** A specific provider integration requires a separate approved ADR, test credentials, webhook/reconciliation design, and production verification.

## D-009 — Tax is shop-configured

- **Status:** Accepted
- **Decision:** Tax behavior/rates are configurable per shop and snapshotted on sale. No universal Bangladesh tax rate or compliance claim is hardcoded.
- **Reason:** Tax applicability depends on business and current regulation.
- **Consequence:** Shop owner is responsible for configuration; product UI must explain settings and recommend professional advice when appropriate without making legal claims.

## D-010 — Offline support is constrained to POS

- **Status:** Accepted
- **Decision:** Cache app shell and minimal catalog snapshot; queue confirmed offline POS commands. Inventory receiving, staff changes, exports, online orders, and digital payment verification require connectivity.
- **Reason:** Allows a useful offline sale path without pretending a disconnected client can guarantee current global stock or settlement.
- **Consequence:** Offline receipts are pending and stock conflict handling is mandatory.

## D-011 — CSV first for portability

- **Status:** Accepted
- **Decision:** CSV templates and exports are required for MVP. XLSX/PDF report exports are not required.
- **Reason:** CSV is portable and straightforward to validate.
- **Consequence:** Encoding, decimal representation, column definitions, and import error UX require explicit tests.

## D-012 — No automatic deletion of business history

- **Status:** Accepted
- **Decision:** Archive master records; preserve posted sales, stock, payment, and audit history. Automatic retention deletion is disabled until a retention policy is approved.
- **Reason:** Shop operators need reliable history, and legal retention must be assessed.
- **Consequence:** Production launch requires an approved retention policy and account closure procedure.

## D-013 — Initial service and recovery targets

- **Status:** Accepted for pilot
- **Decision:** 99.5% monthly availability objective, RPO 24 hours, RTO 8 hours.
- **Reason:** Establishes measurable initial operational goals without promising unproven enterprise reliability.
- **Consequence:** Backup, monitoring, restore drill, and incident response are launch gates; revise based on measured usage.

## Open production gates (not undocumented assumptions)

These are intentionally unresolved operational selections, not product behavior:

1. Select and contract an SMS/OTP provider; configure production sender and delivery monitoring.
2. Select hosting/database/object-storage providers and confirm data residency, backup, and cost.
3. Approve privacy notice, terms, business-data retention period, and account closure procedure with appropriate local review.
4. Decide whether to launch with only manual payment recording or a specific provider integration; do not advertise automated confirmation until tested.
5. Validate applicable tax configuration guidance and receipt requirements for the target business segments.
6. Define support hours, escalation ownership, and pilot shop onboarding process.

Each gate must have an owner and recorded completion before public production. Until then, development and staging use sandbox adapters and synthetic data.
