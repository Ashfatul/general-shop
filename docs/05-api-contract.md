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

### Session and membership
- `POST /auth/signup` — create account and initiate phone verification.
- `POST /auth/verify-phone` — validate one-time code.
- `POST /auth/login`, `POST /auth/logout`, `POST /auth/recovery`, `POST /auth/phone/change`.
- `GET /me`, `GET /me/shops`, `POST /me/active-shop`.
- `GET /shops/{shopId}/members`, `POST /shops/{shopId}/invites`, `PATCH /shops/{shopId}/members/{memberId}`.

### Shop, settings, and roles
- `GET/PATCH /shops/{shopId}`.
- `GET/POST/PATCH /shops/{shopId}/locations`.
- `GET/POST/PATCH /shops/{shopId}/roles`; owner-only role grants.
- `GET/PATCH /shops/{shopId}/settings/{section}` for receipt, payment, tax, locale, and storefront settings.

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

This inventory defines resource boundaries, not a requirement to create every endpoint in one release. Each endpoint must document schema, permission, side effects, errors, and rate limit before implementation.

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
| Manage members/roles/settings | owner or explicit `staff.manage` / `settings.manage` |

Role definitions are configurable but cannot grant permissions beyond the shop owner's authority. Sensitive permission grants require audit logging and owner authorization.

## 6. Public endpoint protections

Public catalog endpoints return only explicitly public fields and use caching with short, bounded freshness. Order and OTP endpoints have per-IP, per-phone, and per-shop rate limits; avoid revealing whether a phone/customer/order exists. Verification codes have short expiry, attempt caps, and one-time use.

## 7. Import/export contract

Imports support a documented CSV schema, UTF-8, preview, row/column error details, duplicate policy selection, and explicit confirmation. Export requests are audited, permission checked, filter-bound, expiring, and returned via a short-lived signed URL. Export files never become public catalog content.
