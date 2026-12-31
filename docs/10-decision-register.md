# Decision Register

This register is the source of truth for product and implementation choices. Decisions are explicit to prevent undocumented assumptions. Update affected documents whenever a decision changes.

## D-001 — Each store is a separately billed tenant

- **Status:** Accepted
- **Decision:** One hosted application serves multiple store tenants. A user may own or join multiple stores; each store has its own approval, subscription, invoice/payment records, public landing page, domain, and service status. Branches/locations are separate inventory subdivisions within a store. Start as a modular monolith.
- **Reason:** Owners manage their own stores while the platform retains a clear tenant and billing boundary.
- **Consequence:** Every query and domain mapping is store-scoped; platform status administration is separate from store business access.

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

## D-004 — Phone-led authentication with mandatory owner/admin MFA

- **Status:** Accepted
- **Decision:** Phone is the primary account identifier; verified phone and password-based credentials are required. Password reset uses verified phone and revokes other sessions. TOTP MFA is mandatory for store owners and platform administrators; staff may be required by the owner. Email is optional. Recovery codes are one-time and stored hashed.
- **Reason:** Fits target users and order contact patterns.
- **Consequence:** Production requires an SMS provider, TOTP secret encryption/key management, recovery procedures, and abuse controls. Provider selection, contract, pricing, and credentials are production setup gates, not silently chosen here.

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

## D-014 — Platform admin and store roles are separate

- **Status:** Accepted
- **Decision:** Use a distinct platform-admin console, role namespace, and permission checks. Platform roles include super administrator, billing administrator, and support operator. Super administrators can manage every store's administrative status but do not get default access to store sales, inventory, customer records, or payment evidence.
- **Reason:** Platform control must not become an implicit backdoor into tenant business data.
- **Consequence:** Any exceptional business-data support access is explicitly scoped, time-limited, reasoned, approved, and audited; public signup cannot create platform users.

## D-015 — Store approval and paid service are independent gates

- **Status:** Accepted
- **Decision:** Keep review status, subscription status, and service status as separate state machines. Public storefront, POS, and online orders require approval, an active subscription, and no suspension.
- **Reason:** Review approval alone does not mean payment is settled or service is active.
- **Consequence:** Owner may complete private setup while pending. Expired, unpaid, or cancelled stores become read-only with billing/export access and no automatic deletion or implicit grace period.

## D-016 — SaaS billing is per store and manually reconciled in MVP

- **Status:** Accepted
- **Decision:** Each store has an independent BDT plan, invoice, payment submission, and subscription. Platform admins configure monthly/annual plans and prices. Owners submit external payment details; billing admins explicitly verify/reject them. No default trial/free plan, hardcoded price, proration, or automated payment confirmation.
- **Reason:** Pricing and payment provider contracts are not supplied and must not be invented or misrepresented.
- **Consequence:** At least one plan and payment instruction must be configured before production onboarding opens. Plan changes apply at renewal; each invoice snapshots its price/terms. Gateway integration requires a separate decision.

## D-017 — Owner pages are structured and custom domains are verified

- **Status:** Accepted
- **Decision:** Every active store gets an owner-managed structured landing page on a unique platform subdomain. MVP allows one optional custom domain per store after server-side DNS ownership verification and TLS readiness. Arbitrary scripts, CSS, executable embeds, and unsanitized HTML are prohibited.
- **Reason:** Gives each store control of its identity while limiting cross-tenant routing and content-injection risk.
- **Consequence:** Custom-domain onboarding stays disabled until hosting supports secure automated validation and certificate provisioning; platform subdomain remains fallback.

## D-018 — Phone signup verification policy

- **Status:** Accepted for the development implementation; production delivery remains gated.
- **Decision:** Signup accepts validated Bangladesh mobile numbers and 12–128-character passwords, hashed with Argon2id. Verification uses a random six-digit code with a five-minute lifetime, five attempts, a 60-second resend cooldown, and a maximum of three issues per phone per hour. A successful verification creates a 12-hour session.
- **Reason:** The flow needs explicit, testable security limits before an SMS provider is selected.
- **Consequence:** Only the explicit development adapter may return the fresh code in its HTTP response. Production remains unavailable until an approved provider and per-IP abuse controls are configured.

## Open production gates (not undocumented assumptions)

These are intentionally unresolved operational selections, not product behavior:

1. Select and contract an SMS/OTP provider; configure production sender and delivery monitoring.
2. Select hosting/database/object-storage providers and confirm data residency, backup, and cost.
3. Approve privacy notice, terms, business-data retention period, and account closure procedure with appropriate local review.
4. Decide whether to launch with only manual payment recording or a specific provider integration; do not advertise automated confirmation until tested.
5. Validate applicable tax configuration guidance and receipt requirements for the target business segments.
6. Define support hours, escalation ownership, and pilot shop onboarding process.
7. Configure at least one approved BDT plan, billing interval, exact price, invoice terms, and payment instructions; no price is presumed.
8. Select DNS/TLS hosting support for custom domains, or disable custom-domain signup.
9. Provision the first platform administrator through controlled bootstrap, require TOTP, and test account/2FA recovery and store suspension appeals.

Each gate must have an owner and recorded completion before public production. Until then, development and staging use sandbox adapters and synthetic data.
