# Decision Register

This register is the source of truth for product and implementation choices. Decisions are explicit to prevent undocumented assumptions. Update affected documents whenever a decision changes.

## D-001 — Each store is a separately billed tenant

- **Status:** Accepted
- **Decision:** One hosted application serves multiple store tenants. Owners may own multiple stores, staff belong to one store, and customer identities may join multiple stores; each store has its own approval, subscription, invoice/payment records, public landing page, domain, and service status. Branches/locations are separate inventory subdivisions within a store. Start as a modular monolith.
- **Reason:** Owners manage their own stores while the platform retains a clear tenant and billing boundary.
- **Consequence:** Every query and domain mapping is store-scoped; platform status administration is separate from store business access.

## D-002 — Mobile-first PWA, not native apps

- **Status:** Accepted
- **Decision:** Deliver responsive Next.js web application installable as a PWA. No native iOS/Android app in MVP.
- **Reason:** One maintained client supports phone and desktop and can provide a constrained offline POS.
- **Consequence:** Browser printing and offline storage vary by device; compatibility is tested and boundaries are documented.

## D-003 — Bangladesh defaults

- **Status:** Accepted
- **Decision:** Default currency BDT, timezone `Asia/Dhaka`, interfaces Bangla and English, and support for validated Bangladesh phone numbers in contact and phone-dependent order workflows. Account identity follows D-004.
- **Reason:** Initial target customers are small shops in Bangladesh.
- **Consequence:** Currency/timezone are explicit per shop; implementation does not claim general international readiness.

## D-004 — Email-primary authentication with mandatory owner/admin MFA

- **Status:** Accepted
- **Decision:** Email is the unique primary account identifier; verified email and password credentials are required for account registration and login. Phone is optional secondary contact information and is not a login identifier. Password reset uses a verified-email challenge and revokes other sessions. TOTP MFA is mandatory for store owners and platform administrators; staff may be required by the owner. Recovery codes are one-time and stored hashed. Verified phone remains a separate requirement for phone-dependent customer order workflows.
- **Reason:** Email is the stable account identity and supports account verification/recovery; phone remains useful as optional contact information and for order confirmation.
- **Consequence:** Production account verification/recovery requires an approved email provider, secret management, and abuse controls. Phone/SMS integration is separate and required only for workflows that require phone verification. Provider selection, contract, pricing, and credentials are production setup gates. This supersedes the previous phone-primary account decision.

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
- **Decision:** Use a distinct platform-admin console, role namespace, and permission checks. Super-admin manages the global permission catalog and platform role definitions/assignments. Platform roles include super administrator, billing administrator, and support operator. Super administrators can manage every store's administrative status but do not get default access to store sales, inventory, customer records, or payment evidence. Shop owners can customize role permissions only within their own shop and can manage assignments only for users strictly below them in that shop.
- **Reason:** Platform control must not become an implicit backdoor into tenant business data.
- **Consequence:** Role edits use checkboxes for usability but every action is server-authorized and deny-by-default; shop roles cannot affect global definitions or another shop. Any exceptional business-data support access is explicitly scoped, time-limited, reasoned, approved, and audited; public signup cannot create platform users.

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
- **Consequence:** Owner registration and TXT ownership verification are available, but a custom domain does not serve a storefront until hosting/ingress has routed it and TLS readiness is recorded. The platform subdomain remains the fallback.

## D-018 — Phone verification policy for phone-dependent workflows

- **Status:** Accepted for phone-dependent customer/order workflows; superseded for account signup by D-004.
- **Decision:** Phone is optional secondary account contact data. Where a feature (such as online order submission) requires proof of phone ownership, verify a supported Bangladesh number with a random six-digit code, five-minute lifetime, five attempts, 60-second resend cooldown, and no more than three issues per phone per hour. Phone verification does not create or authenticate a primary account session.
- **Reason:** Order contact verification is separate from account identity and should not make a phone number the login credential.
- **Consequence:** Only the explicit development adapter may return the fresh code in its HTTP response. Production phone verification remains gated on an approved SMS provider and abuse controls; account signup/recovery uses verified email under D-004.

## D-019 — Platform root and store hostnames

- **Status:** Accepted
- **Decision:** The platform root host at `/` is the global homepage with system information and a paginated store directory. Every store requires a unique platform subdomain, checked live during onboarding and enforced again on the server/database. That subdomain serves the store's public profile and published products. Owners may add an optional custom domain; after DNS ownership and TLS verification, it resolves to the same store as the platform subdomain.
- **Reason:** The system homepage, tenant storefront, and tenant-specific hostnames have distinct roles and must not be conflated.
- **Consequence:** Host-based resolution must select exactly one tenant and must not expose private or unpublished data. Root-directory pagination and platform-subdomain routing are implemented; custom-domain ownership checks are implemented, while provider-based DNS routing and TLS activation remain launch gates.

## D-020 — Owner-only registration and store-scoped account types

- **Status:** Accepted for future implementation
- **Decision:** Public registration is only for shop owners and starts first-store onboarding. Owners provision staff and customer accounts with unique temporary credentials that must be changed before normal or sensitive access. Staff belong to exactly one store; customer identities can join multiple stores and switch active store to view only their own store-scoped information and orders. There is no public customer/staff registration.
- **Reason:** Store owners control staff/customer creation while customers retain one login identity across stores; single-store staff access and pre-use credential changes reduce cross-tenant exposure and default-password risk.
- **Consequence:** The current generic `/register` and separate `/onboarding` flows do not satisfy this decision. Future work requires credential-change enforcement, staff/customer account provisioning, a global customer identity with per-store membership/profile links, tenant-scoped store switching, and authorization tests. “Customer subscribe” means joining a store as a customer, not paying the store's SaaS subscription.

## Open production gates (not undocumented assumptions)

These are intentionally unresolved operational selections, not product behavior:

1. Select and configure an email verification/recovery provider, sender, throttling, and delivery monitoring; configure SMS separately only if phone-dependent order verification is in the launch scope.
2. Select hosting/database/object-storage providers and confirm data residency, backup, and cost.
3. Approve privacy notice, terms, business-data retention period, and account closure procedure with appropriate local review.
4. Decide whether to launch with only manual payment recording or a specific provider integration; do not advertise automated confirmation until tested.
5. Validate applicable tax configuration guidance and receipt requirements for the target business segments.
6. Define support hours, escalation ownership, and pilot shop onboarding process.
7. Configure at least one approved BDT plan, billing interval, exact price, invoice terms, and payment instructions; no price is presumed.
8. Select and configure DNS/TLS hosting support for custom domains before activating verified custom domains in production.
9. Provision the first platform administrator through controlled bootstrap, require TOTP, and test account/2FA recovery and store suspension appeals.

Each gate must have an owner and recorded completion before public production. Until then, development and staging use sandbox adapters and synthetic data.
