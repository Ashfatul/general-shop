# SaaS Platform Requirements

This document defines the commercial and platform-administration layer around the shop application. A **store** is the tenant boundary. An owner may own multiple stores, staff belong to one store only, and a customer account may associate with multiple stores. Each store has its own approval, storefront, subscription, and service status.

## 1. Platform roles and authority

### Store roles
- **Store owner:** creates and manages their store, completes onboarding, manages staff, edits their storefront, selects a plan, submits payment evidence, and views billing/status.
- **Store manager, cashier, stock clerk:** operate only within permissions granted for a specific store.
- A user may have different roles in different stores. Membership in one store never grants access to another.

Every new store receives these system roles and permission grants in the same transaction that creates its owner membership:

| Default role | Initial permissions |
|---|---|
| Owner | All shop permissions: `catalog.read`, `catalog.write`, `sales.read`, `sales.create`, `sales.discount.override`, `sales.void`, `sales.return`, `payments.verify`, `inventory.read`, `inventory.receive`, `inventory.adjust`, `inventory.count`, `customers.read`, `customers.write`, `orders.read`, `orders.manage`, `reports.read`, `data.export`, `staff.manage`, `settings.manage`. |
| Manager | `catalog.read`, `catalog.write`, `sales.read`, `sales.create`, `sales.discount.override`, `sales.void`, `sales.return`, `payments.verify`, `inventory.read`, `inventory.receive`, `inventory.adjust`, `inventory.count`, `customers.read`, `customers.write`, `orders.read`, `orders.manage`, `reports.read`, `data.export`. |
| Cashier | `catalog.read`, `sales.read`, `sales.create`, `customers.read`, `orders.read`. |
| Stock clerk | `catalog.read`, `inventory.read`, `inventory.receive`, `inventory.adjust`, `inventory.count`. |

These are initial least-privilege templates, not implicit platform roles. The super-admin manages the global permission catalog and platform-role definitions. A shop owner may customize permission checkboxes and role assignments only for that owner's shop; changes never affect global definitions or other shops. “Below the owner” means an explicit shop authority hierarchy, not role-name ordering: an owner may manage only subordinate users, never an owner or equal/higher-authority user. No shop role may exceed the owner's authority. Role changes are audited, and API/server checks enforce effective permissions on every action.

### Platform roles
- **Super administrator:** manages platform staff, store review/status, all plan configuration, billing policy, domain support configuration, and platform-level settings.
- **Billing administrator:** manages plans, invoices, payment submissions, verification, subscription status, and billing reports.
- **Support operator:** sees account/store status and approved diagnostics; has no default access to store sales, inventory, customer records, or payment evidence beyond what is needed to resolve a support ticket.

Platform roles are separate from store roles and are not ordinary store permissions. Global permission definitions and platform roles are managed by super-admin authority. Public signup cannot create a platform user. Initial platform-admin provisioning uses a protected deployment/bootstrap procedure. Every privileged action is audited.

Super administrators can review a store's status and administrative metadata across tenants. Reading business records or entering a store's working area requires a separate, time-limited support-access grant with a reason, explicit scope, and audit event. No silent impersonation.

## 1.1 Registration and store-account provisioning (target behavior)

- Public `/register` is exclusively for a new shop owner and leads directly into the first-store onboarding flow. There is no public customer or staff registration path. Existing owners sign in before creating additional stores.
- After the owner verifies their email and completes required account security, onboarding creates the owner account's first store and required platform subdomain as part of the same guided flow; the store remains private/setup-only until its review, subscription, and publication gates pass.
- A store owner creates staff and customer accounts for that store. Each provisioned account receives a unique, high-entropy temporary password shown only at creation (not a shared/default password reused across accounts). The account holder must change it before entering the normal workspace or performing any sensitive operation. A temporary-credential account is restricted to password setup/change, recovery, and sign-out until then.
- A staff identity has exactly one store membership and cannot switch to another store. A customer identity is global: the first store creates its store-specific customer profile, and the customer can later join/subscribe to another store without creating another login account.
- “Customer subscribes to a store” means opting into a customer-store association, not purchasing the store owner's SaaS plan. A signed-in customer can switch active store to view only their own store-scoped profile and orders for that store. Store selection never substitutes for server-side membership and tenant authorization.

## 2. Store lifecycle

Approval and paid service are separate state machines; one must not be used to imply the other.

### Review status
`draft` → `submitted` → `in_review` → one of:
- `changes_requested` (owner may edit and resubmit)
- `approved`
- `rejected` (terminal unless a super administrator reopens with a recorded reason)

Every transition records actor, timestamp, reason, and prior/new state. Owners see a plain-language status and any action needed.

### Subscription status
`none` → `awaiting_payment` → `active` → `past_due` → `suspended`, `cancelled`, or `expired` as appropriate.

An invoice and verified payment activate or renew a subscription. Failed/rejected payment evidence leaves it unpaid. Subscription term dates and plan are snapshotted. A plan price change does not rewrite an existing invoice.

### Store service status
`setup_only`, `active`, `read_only`, `suspended`, or `closed`.

The service gate is deterministic:
- `active` requires approved review status, an active subscription, and no administrator suspension.
- Before activation, the owner can sign in, complete onboarding, edit the private catalog/store profile, and manage billing; the public storefront and POS are disabled.
- `past_due`, expired, or cancelled-at-term-end stores become `read_only`: block new sales, new public orders, and custom-domain serving; retain owner sign-in, billing, and data export.
- An administrator suspension immediately blocks store operations and public storefront; the owner can still sign in to see the reason and contact support, unless access is separately disabled for security.
- Closing a store blocks operations, preserves records under the approved retention policy, and is not the same as deleting the owner's user account.

Do not silently delete data or invent a grace period. A grace-period policy can be added only through a recorded decision and must be displayed to owners.

## 2. Platform home and store URLs

- The platform root host at `/` is the global system homepage, not a store's storefront. It shows system information and a paginated, system-wide store directory using public store information only.
- Every store must receive a unique platform subdomain during onboarding. The owner gets live availability feedback while entering it; server validation and a database uniqueness constraint are authoritative at save time.
- `{store-slug}.{platform-domain}` resolves to that store's public storefront, including its public profile and published products. Hostname resolution selects the tenant; requests never choose a tenant through a client-supplied shop ID.
- A store owner may add an optional custom domain for that store. After server-side DNS ownership verification and TLS readiness, the custom domain and the required platform subdomain resolve to the same store.
- Root-directory pagination does not expose private tenant records, unpublished business details, customer data, staff data, or internal inventory/financial information. Storefront content remains subject to approval, publication, and service-state rules.

## 3. Owner onboarding

### Required sequence
1. Register with email and password, then verify email. Phone is optional secondary contact data and is not the account identifier.
2. Enroll TOTP two-factor authentication and safely save one-time recovery codes.
3. Accept the current terms and privacy notice.
4. Create a store: display name, owner contact, business type, address, default language, timezone, and a required unique platform subdomain slug with live availability feedback.
5. Complete structured store profile and onboarding checklist; add products now or later.
6. Choose one available platform-defined monthly or annual plan for this store.
7. Review plan price, billing interval, limits, and invoice/payment instructions; submit store for review and/or provide payment evidence.
8. Track review, payment, domain, and service status from the owner workspace.
9. After review approval and payment verification, publish the landing page and unlock POS/online orders.

The owner may save progress and return. Store creation is not presented as live/approved merely because the user completed the form. Rejected or incomplete applications show next actions and support contact. No sample products or sales are inserted.

No government ID, identity document, or unrelated personal data is required by default. Any future verification requirement needs a documented business/legal basis, access/retention rules, and a separate review.

## 4. Pricing, invoices, and subscription payments

- Platform admins define plans with a name, description, BDT price, billing interval (monthly or annual), feature flags, quantitative limits, effective date, and availability state.
- Plan prices are platform configuration, not constants in source code. There is no default free tier, trial, or advertised price; the owner flow cannot proceed to payment while no purchasable plan is configured.
- A subscription is per store. A person owning several stores has an independent plan, invoice, payment, and service status for each.
- The checkout/review screen shows the exact amount, currency, interval, included limits, invoice period, and payment instructions before the owner confirms.
- Plan changes take effect at the next renewal; no prorated billing or refund calculation is part of MVP. The current plan remains effective through its paid-through date.
- Each invoice has immutable line/plan/price/currency/date snapshots, due date, status, and a unique human-readable invoice number scoped to the platform.
- MVP records external payments received by the business: cash, bank transfer, MFS (such as bKash/Nagad/Rocket), or Bangla QR. Owner submits method, amount, reference, and optional private evidence. Billing admin verifies or rejects it with a reason.
- Recording evidence or a reference is not proof of settlement. Only a billing admin's explicit verification makes the invoice paid in MVP. Never collect payment PINs, OTPs, MFS passwords, or card data.
- The application does not claim to execute a transfer or automatically confirm payment. A provider integration requires a separate decision, commercial setup, webhook/reconciliation design, and security testing.
- Payment/refund adjustments are separate immutable records. Correct an error with a reversing/adjusting entry, not by rewriting a verified payment.
- Billing history is visible to the store owner and authorized billing/platform administrators. Tenant admins do not see another store's invoices or payment evidence.

## 5. Platform-admin console

The console is a separate route group and authorization boundary, not a tab hidden in the store UI.

### Store list and status
Authorized administrators can filter and search by store name/ID, owner contact (masked until needed), review status, subscription/service status, plan, invoice due state, domain status, and created/updated dates. Default list results contain administrative metadata only.

### Review actions
- Inspect onboarding fields and submitted evidence needed for review.
- Approve, request changes, reject, reopen, suspend, or reactivate with a required reason.
- Record reviewer, action time, and status history; notify the owner through configured channels.
- Show access-gate explanation, active plan, paid-through date, latest invoice/payment state, platform-subdomain status, and custom-domain/TLS state.

### Billing actions
- Create/update/disable plans and limits; changes are versioned.
- View invoices, owner payment submissions, verification queue, and subscription status.
- Confirm/reject payment, issue a corrected/credit invoice entry, mark a subscription cancelled at period end, or suspend/reinstate service.
- Require recent authentication and TOTP confirmation for plan-price changes, payment verification, manual adjustments, and service suspension.

Admin bulk actions must preview affected stores and require confirmation. No bulk deletion. Platform reports use aggregate/store-status data by default and do not include store transaction or customer PII.

## 6. Owner-managed landing page

Each store receives a platform-hosted page at a unique platform subdomain. The owner can manage:
- Display name and short description/story.
- Logo, banner, contact phone, address/location, business hours, and supported pickup/delivery information.
- Links to approved social/contact channels.
- Public catalog visibility, product/category ordering, policies, and basic search/share metadata.
- Preview, draft/publish state, and last-published timestamp.

The MVP editor is structured and component-based. It does not accept arbitrary JavaScript, CSS, executable embeds, or unsanitized HTML. Public page content is isolated to that store and never exposes cost, internal stock quantities, customer information, staff details, or private notes.

The platform subdomain is the canonical fallback. Changing a slug requires uniqueness checks and a redirect/alias policy; old public links must not silently resolve to another tenant.

Implementation status: `/storefront` provides an authenticated owner editor for display name, story, contact details, hours, policies, social links, theme token, and catalog visibility as a draft. Publishing an approved, active store snapshots the draft so later edits remain private; unpublishing removes the public page. Draft edits, publishing, and unpublishing require `settings.manage`, same-origin requests, and MFA-verified sessions and are audited. Logo/banner upload, product/category ordering, search/share metadata, and public ordering remain unimplemented.

## 7. Custom-domain lifecycle

MVP supports at most one custom domain per store. The owner can register a hostname and complete DNS ownership verification; verified domains remain inactive until the selected hosting/ingress platform routes the hostname and provisions TLS.

1. Owner enters a normalized hostname.
2. System rejects hostnames already assigned, reserved, invalid, or within the platform domain.
3. System creates a random DNS ownership challenge and displays the TXT record name and value.
4. Server checks the TXT record from its DNS resolver; client-submitted claims alone never verify a domain.
5. Hosting/ingress routes the verified hostname and provisions HTTPS before an operator/provider records TLS readiness and sets domain `active`.
6. Requests resolve hostname to exactly one active store; unknown, unverified, TLS-pending, suspended, expired, or closed domains serve no store data.
7. Platform subdomain remains available as fallback if the store is eligible to publish.

Domain states: `pending_verification`, `verified`, `provisioning_tls`, `active`, `failed`, `disabled`. Registration and DNS verification are implemented. TLS provisioning, provider-specific routing, custom-domain removal, and the final activation workflow remain infrastructure gates; every implemented state transition is audited.

## 8. Required owner-visible status page

The store owner can see, without contacting support:
- Onboarding checklist and review state, reviewer request/rejection reason, and resubmit action.
- Subscription plan, amount, interval, paid-through date, current invoice, and payment-submission result.
- Service status and exactly which features are locked/unlocked.
- Platform-subdomain and custom-domain verification/TLS status with actionable DNS instructions.
- Security status: email verified, optional phone verification, TOTP enabled, recovery codes remaining (count only), active sessions, and password-change route.

## 9. Acceptance criteria

- A new user can register with email, verify email, enroll TOTP, save recovery codes, create a store, and resume onboarding. Phone is optional secondary account contact data.
- A platform administrator can review a store and record an auditable approval/change request/rejection/suspension.
- An owner can select a configured plan, see the exact invoice, submit manual payment evidence, and see pending/accepted/rejected status.
- A store becomes operational only when review is approved and its subscription is active.
- Billing-admin payment verification, plan edits, suspension, and support access require TOTP/step-up authentication and create immutable audit events.
- Store owners can edit/publish structured profile content only for their own store.
- Custom-domain verification rejects an unverified, duplicate, reserved, or unsupported hostname; store activation never depends on spoofable client state.
- Platform-admin authorization tests prove a store user cannot access the platform console and a platform user cannot access a store's business records without a scoped support grant.
- Disabled/expired stores retain owner access to billing/status/export but cannot create new sales or public orders.

## 10. Explicit platform launch gates

Before production onboarding is opened:
1. Configure at least one approved, priced plan, billing interval, invoice terms, and payment instructions.
2. Select an email verification/recovery provider and configure per-IP/per-email throttling, monitoring, and recovery. Select an SMS provider only if verified-phone order workflows are included in the launch.
3. Select a hosting/domain/TLS arrangement that supports custom-domain verification and certificate provisioning, or disable custom-domain signup until it does.
4. Provision the first platform super-admin through a controlled bootstrap procedure and enroll/verify TOTP.
5. Approve owner terms, privacy notice, cancellation/refund policy, payment reconciliation procedure, and business-record retention policy.
6. Set support and appeal processes for store rejection, suspension, billing disputes, and account/2FA recovery.
