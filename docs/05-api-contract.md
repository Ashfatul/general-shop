# API Contract

## 1. General rules

- Base path: `/api/v1`.
- Transport: HTTPS, JSON UTF-8. File upload/download endpoints are explicitly documented.
- Authentication: secure, HttpOnly, SameSite session cookie for first-party web flows. State-changing cookie-authenticated requests require CSRF protection.
- Every shop-scoped operation resolves membership and permission on the server. Client-provided `shopId` is a selector, never proof of access.
- Use UUID resource IDs, opaque public order tokens, and server-generated receipt numbers.
- Request and response schemas are validated. Unknown write fields are rejected.
- Use pagination (`limit` default 25, max 100; opaque cursor) for collections. No unbounded collection endpoint.
- Dates in API payloads are RFC 3339 UTC; shop-local report ranges use explicit `dateFrom`, `dateTo`, `timezone`.
- Money uses integer minor-unit values and currency code. Quantity is a decimal string to preserve precision.
- Mutation responses include persisted resource state and request/correlation ID.

## 2. Idempotency and concurrency

POST operations that create or post a sale, payment, reservation, return, stock movement, import, or order transition require `Idempotency-Key`. The server binds key to actor, shop, route, and request hash. Same key/same payload returns the original result; same key/different payload returns `409 IDEMPOTENCY_KEY_REUSED`.

Use `ETag`/`If-Match` or a version field for edits to mutable settings, products, and drafts. Conflicts return `409 VERSION_CONFLICT` with a safe refresh instruction.

## 3. Error format

```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "There is not enough available stock to accept this order.",
    "fieldErrors": [],
    "requestId": "opaque-correlation-id"
  }
}
```

Stable error codes include:
- `VALIDATION_ERROR` (400)
- `UNAUTHENTICATED` (401)
- `FORBIDDEN` (403)
- `NOT_FOUND` (404; also used to avoid resource enumeration)
- `CONFLICT`, `VERSION_CONFLICT`, `IDEMPOTENCY_KEY_REUSED`, `INSUFFICIENT_STOCK` (409)
- `RATE_LIMITED` (429, with `Retry-After`)
- `INTEGRATION_UNAVAILABLE` (503)
- `INTERNAL_ERROR` (500)

Messages are localized where supported; clients branch on code, not message. Never include stack traces, SQL, secrets, or another tenant's identifiers.

## 4. Endpoint inventory

### Health
- `GET /api/v1/health` — liveness only; does not imply database or provider readiness.
- `GET /api/v1/health/ready` — checks PostgreSQL availability; returns `503` without disclosing connection details when the dependency is unavailable.

### Session and membership
- `POST /auth/signup` — create account with email/password and initiate email verification.
- `POST /auth/verify-email` — validate the primary email's one-time challenge.
- `POST /auth/verify-phone` — validate optional secondary phone ownership where required by a feature.
- `POST /auth/login`, `POST /auth/logout`, `POST /auth/password/forgot`, `POST /auth/password/reset`, `POST /auth/password/change`, `POST /auth/email/change`, `POST /auth/phone/change`.
- `POST /auth/2fa/totp/setup`, `POST /auth/2fa/totp/confirm`, `POST /auth/2fa/totp/disable`, `POST /auth/2fa/recovery-codes/rotate`, `POST /auth/2fa/recovery`.
- `GET /me`, `GET /me/stores`, `GET /me/sessions`, `DELETE /me/sessions/{sessionId}`.
- `POST /stores` — create a new store tenant for the authenticated owner.
- `GET /stores/{storeId}/onboarding`, `PATCH /stores/{storeId}/onboarding`, `POST /stores/{storeId}/submit-for-review`.
- `GET /me/stores/{storeId}/billing`, `GET /me/stores/{storeId}/invoices`, `POST /me/stores/{storeId}/payment-submissions`.
- `GET/PATCH /shops/{shopId}/members`, `POST /shops/{shopId}/invites`, `PATCH /shops/{shopId}/members/{memberId}`.

### Shop, settings, and roles
- `GET/PATCH /shops/{shopId}`.
- `GET/POST/PATCH /shops/{shopId}/locations`.
- `GET/POST /shops/{shopId}/roles`, `PATCH /shops/{shopId}/roles/{roleId}`; shop-local role configuration.
- `GET/PATCH /shops/{shopId}/settings/{section}` for receipt, payment, tax, locale, and storefront settings.
- `GET/PATCH /shops/{shopId}/storefront-profile`, `POST /shops/{shopId}/storefront-profile/publish`, `POST .../unpublish`.
- `GET/POST /shops/{shopId}/domains`, `POST /shops/{shopId}/domains/{domainId}/verify`, `DELETE /shops/{shopId}/domains/{domainId}`.

### Storefront public routes
- `GET /public/storefront` — resolve active store from the validated request hostname and return published public fields only.
- `GET /public/storefront/catalog`, `GET /public/storefront/products/{productKey}`.
- Existing `/store/{storeKey}` forms may be retained as platform-subdomain compatibility routes; hostname resolution is authoritative for custom domains.

### Platform administration
All routes below require a platform session, TOTP, and the named platform permission; store membership is not sufficient.
- `GET/POST/PATCH /platform/permissions` — super-admin-only management of the global permission catalog; changes are audited and never alter shop-local non-owner roles.
- `GET/POST/PATCH /platform/roles` — super-admin-only platform role-definition management; platform role grants remain separate from shop roles.
- `GET /platform/stores` — filter by review, subscription, invoice/payment, service, and domain status; administrative fields only.
- `GET /platform/stores/{storeId}` — administrative status view, not business transaction data.
- `POST /platform/stores/{storeId}/review/{approve|request-changes|reject|reopen}`.
- `POST /platform/stores/{storeId}/service/{suspend|reinstate}`.
- `GET/POST/PATCH /platform/plans`, `POST /platform/plans/{planId}/versions`, `POST /platform/plans/{planId}/publish`.
- `GET /platform/invoices`, `GET /platform/payment-submissions`.
- `POST /platform/payment-submissions/{paymentId}/verify`, `POST .../reject`.
- `POST /platform/stores/{storeId}/subscriptions/{subscriptionId}/cancel-at-period-end`.
- `POST /platform/support-grants` — create a scoped/time-limited support access grant with reason and approval.
- `GET /platform/audit-events` — platform-admin audit, separately scoped from shop audit.

### Catalog and inventory
- `GET/POST /shops/{shopId}/products`, `GET/PATCH /shops/{shopId}/products/{productId}`, `POST .../archive`.
- `GET/POST/PATCH /shops/{shopId}/categories`.
- `GET /shops/{shopId}/inventory/balances`, `GET /shops/{shopId}/inventory/movements`.
- `POST /shops/{shopId}/inventory/receipts`, `POST /shops/{shopId}/inventory/adjustments`.
- `POST /shops/{shopId}/inventory/counts`, `POST .../counts/{countId}/complete`.
- `GET /shops/{shopId}/inventory/expiry`, `GET /shops/{shopId}/inventory/low-stock`.
- `POST /shops/{shopId}/imports`, `GET .../imports/{batchId}`, `POST .../imports/{batchId}/confirm`.
- `GET /shops/{shopId}/exports/{type}` (job for large export).

### Sales and tenders
- `POST /shops/{shopId}/sales` — validate and complete sale; idempotent.
- `GET /shops/{shopId}/sales`, `GET /shops/{shopId}/sales/{saleId}`.
- `POST /shops/{shopId}/sales/{saleId}/void`.
- `POST /shops/{shopId}/sales/{saleId}/returns`.
- `POST /shops/{shopId}/tenders/{tenderId}/verify` or `/reject`.
- `GET /shops/{shopId}/receipts/{saleId}` — permission-checked print representation.

### Customers, suppliers, and purchasing
- `GET/POST/PATCH /shops/{shopId}/customers`.
- `GET /shops/{shopId}/customers/{customerId}/activity`.
- `GET/POST/PATCH /shops/{shopId}/suppliers`.
- `GET/POST/PATCH /shops/{shopId}/purchase-orders`.
- `POST /shops/{shopId}/purchase-orders/{purchaseId}/receive`.

### Online orders and reports
- Public: `GET /store/{storeKey}/catalog`, `GET /store/{storeKey}/products/{productKey}`.
- Public: `POST /store/{storeKey}/phone-verification`, `POST /store/{storeKey}/orders`.
- Private customer: `GET /store/orders/{opaqueToken}` after required verification.
- Staff: `GET /shops/{shopId}/orders`, `POST /shops/{shopId}/orders/{orderId}/accept|reject|transition|cancel`.
- Reports: `GET /shops/{shopId}/reports/{sales|payments|inventory|products|customers}` with bounded filters.
- Audit: `GET /shops/{shopId}/audit-events` for authorized roles.

### Public domain routing
- Storefront APIs resolve the host against one active `StoreDomain` mapping on the server. They do not accept a client-selected `shopId`.
- DNS challenge issuance is owner-authenticated; verification is server-to-DNS and is rate-limited.
- TLS provisioning callbacks must be authenticated and idempotent. Unknown/unverified hostnames return a generic not-found response.

This inventory defines resource boundaries, not a requirement to create every endpoint in one release. Each endpoint must document schema, permission, side effects, errors, and rate limit before implementation.

### Implemented store-draft creation

`POST /api/v1/stores` is intended for an authenticated, email-verified account with a confirmed TOTP factor and an MFA-verified session; it also requires a same-origin request. Its JSON body allows only `name` (2–100 characters), `slug` (3–40 lowercase ASCII letters/numbers separated by single hyphens), and optional `defaultLocale` (`bn` or `en`, default `bn`). Unknown fields and invalid values return `400 VALIDATION_ERROR`; an occupied slug returns `409 CONFLICT`; missing/invalid session returns `401 UNAUTHENTICATED`; absent or unverified TOTP returns `403 MFA_REQUIRED`.

Creation is one database transaction: it creates a `DRAFT`/`SETUP_ONLY` shop, active owner membership, default Owner/Manager/Cashier/Stock clerk roles and permission grants, one default location, a private storefront profile, review/service status history, and a shop audit event. It does not approve the store, create a subscription, publish the storefront, or set a public/custom domain. Success returns `201` with the persisted store state and request ID. The owner-facing form is at `/onboarding`. Account session eligibility now requires an active, email-verified account; confirmed TOTP and an MFA-verified session are still required for store creation.

### Current password login implementation (email-primary)

`POST /api/v1/auth/login` accepts normalized `email` and `password`, requires a verified email and enabled credential, and returns generic `401 INVALID_CREDENTIALS` for an unknown account or incorrect password. Five incorrect attempts set a 15-minute lockout and return `429 RATE_LIMITED` with `Retry-After`. A successful login returns a 12-hour HttpOnly opaque session cookie and does not mark a password-only session as MFA-verified. `/login` provides the sign-in UI.

When `DEMO_MODE=true`, the login page displays role-specific demo buttons for configured accounts. `POST /api/v1/auth/demo-login` accepts only a role identifier and creates a 12-hour session for that role's distinct `DEMO_<ROLE>_PHONE` account. Demo sign-in does not use or display a password, and is disabled in production. Super-admin, owner, and staff accounts receive separate platform or shop grants; the customer demo is a basic signed-in user because customer login features are not yet modeled.

### Current implementation: local email registration and verification

`POST /api/v1/auth/signup` accepts normalized `email`, `password`, optional Bangladesh `phone`, and optional `locale`. It returns a generic `202` response and creates a pending account plus short-lived challenge only when local email delivery is explicitly enabled. `POST /api/v1/auth/verify-email` consumes a one-time six-digit challenge, activates the account, sets the email verification timestamp, and issues a 12-hour session. Email challenges expire after five minutes, allow five attempts, enforce a 60-second resend cooldown, and allow at most three issues per email per hour. The code is returned only by the local development adapter.

Legacy phone challenges remain isolated from account activation: `POST /api/v1/auth/verify-phone` can set the optional phone-verification timestamp but cannot activate an account or issue a session. Production signup remains unavailable with `503 INTEGRATION_UNAVAILABLE` until an approved email provider and per-IP/per-email abuse controls are configured. Password recovery/change and email change are not implemented yet.

### Implemented role and permission administration

Shop role routes are under `/api/v1/shops/{shopId}/roles`. They require an active email-verified session, confirmed TOTP, active Owner membership, `staff.manage`, and ownership of the shop through its creator record. Writes also require a same-origin request. `GET` returns editable non-Owner roles, the owner's available permission catalog, and active subordinate members. `POST` creates a shop-local role using an explicit permission list; the UI creates it with no permissions. `PATCH /roles/{roleId}` replaces that role's permission set; the Owner role cannot be edited, unknown permission keys are rejected, and each subordinate role must remain strictly below the owner's authority. `PATCH /api/v1/shops/{shopId}/members/{memberId}` assigns a non-Owner role only to an active subordinate member in the same shop. Every mutation is transactional and audited; cross-shop IDs and owner self-management are denied.

`GET/POST/PATCH /api/v1/platform/permissions` requires an active super-admin grant and an MFA-verified session. Super admins can create global permission definitions or update descriptions; keys cannot be renamed or deleted. Creating a definition adds it to each system Owner role across shops, while existing shop-local staff roles remain unchanged. Platform permission catalog mutations are written to platform audit events. Shop-owner APIs cannot mutate the global catalog, and platform super-admin status does not grant shop membership. The separate `/platform/roles` inventory remains planned; platform-role definitions are not editable through these permission endpoints.

## 5. Permission mapping

| Operation | Minimum permission |
|---|---|
| Read POS/catalog and create sale | `sales.read`, `sales.create` |
| Apply discount above cashier limit | `sales.discount.override` |
| Void, return, verify/reject tender | `sales.void`, `sales.return`, `payments.verify` |
| Edit products/categories | `catalog.write` |
| Receive/adjust/count/transfer stock | corresponding `inventory.*` permission |
| View reports/export data | `reports.read`, `data.export` |
| View/edit customer personal data | `customers.read`, `customers.write` |
| Accept/reject online order | `orders.manage` |
| Configure shop-local role permissions | active shop owner only; changes apply only to that shop |
| Assign/manage a member role | shop owner for a strictly subordinate user in the same shop; target role must remain strictly below actor authority |
| Manage other delegated shop settings | owner or explicitly permissioned subordinate under `staff.manage` / `settings.manage` |
| Create/edit own store and onboarding | active `store.owner` membership |
| View own billing, submit payment | store owner; billing details scoped to own store |
| Verify SaaS payment, edit plan, suspend store | platform `billing.manage` or `stores.manage`, with TOTP step-up |
| Review and approve store | platform `stores.review` |
| Access platform console | explicit platform role and platform permission; never inferred from shop role |
| Temporary support access to store data | scoped support grant with reason, approver, expiry, and audit |

Role definitions are edited using grouped permission checkboxes. Checkboxes are a configuration UX only: the server must authorize every API/use-case, deny by default, and re-check actor, shop, target-user hierarchy, resource scope, and permission on every request. Shop owners may configure only shop-local roles and manage only strictly subordinate users in that shop. Changes are audited. A client-supplied role, checkbox state, hidden control, or shop ID is never authority.

The super-admin manages global permission definitions and platform roles through a separate platform workflow. Platform roles are never represented as a store `roleId`; shop owners cannot change the global catalog or platform role assignments.

## 6. Public endpoint protections

Public catalog endpoints return only explicitly public fields and use caching with short, bounded freshness. Order and OTP endpoints have per-IP, per-phone, and per-shop rate limits; avoid revealing whether a phone/customer/order exists. Verification codes have short expiry, attempt caps, and one-time use.

## 7. Import/export contract

Imports support a documented CSV schema, UTF-8, preview, row/column error details, duplicate policy selection, and explicit confirmation. Export requests are audited, permission checked, filter-bound, expiring, and returned via a short-lived signed URL. Export files never become public catalog content.
