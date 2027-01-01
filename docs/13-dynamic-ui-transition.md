# Dynamic UI transition tracker

All static preview fixtures (`src/data/demo-workspace.ts` and `src/components/demo-workspace-page.tsx`) have been retired and removed. Every workspace section now loads live, shop-scoped data from PostgreSQL behind server-side authentication and permission checks.

## Section tracker

| Section | Live source | Dynamic status |
|---|---|---|
| Overview | `/api/v1/me`, `/api/v1/shops/{shopId}/reports`, `/api/v1/shops/{shopId}/sales?limit=5` | Live in `src/components/dashboard.tsx` |
| Orders | `GET /api/v1/shops/{shopId}/sales` (`sales.read`) | Live at `/orders`; online-order checkout/fulfillment pending |
| Customers | `GET /api/v1/shops/{shopId}/customers` (`customers.read`) | Live at `/customers` (sale activity); dedicated `Customer` CRM table pending |
| Purchases | `GET /api/v1/shops/{shopId}/purchases` (`inventory.read`) | Live at `/purchases` (`StockMovement` `RECEIPT` history); dedicated `Supplier`/`PurchaseOrder` tables pending |
| Reports | `GET /api/v1/shops/{shopId}/reports` (`reports.read`) | Live at `/reports`; CSV export and date filters pending |
| Storefront | `GET/PATCH /api/v1/shops/{shopId}/storefront-profile`, `POST .../publish`, `POST .../unpublish`, host-based public storefront | Live at `/storefront`; external TLS provisioning and online checkout pending |
| Billing | `GET /api/v1/shops/{shopId}/billing` (`settings.manage`) | Live at `/billing` (`Subscription`, `Invoice`, `PlanVersion`); payment submission pending |
| Settings | `GET/PATCH /api/v1/shops/{shopId}/settings` (`settings.manage`, same-origin, MFA, audit event) | Live at `/settings`, alongside live `/settings/roles` and `/settings/security` |

The POS (`/sell`), product catalog (`/products`), inventory workspace (`/inventory`), role editor (`/settings/roles`), security settings (`/settings/security`), onboarding (`/onboarding`), platform permission manager (`/platform/permissions`), and platform store manager (`/platform/stores`) are also live.

## Remaining external integrations and deeper workflows

1. Production email and SMS delivery providers.
2. Automated external TLS provisioning for custom storefront domains.
3. Dedicated `Customer`, `Supplier`, and `PurchaseOrder` tables.
4. Persisted online storefront checkout and order fulfillment workflow.
5. Batch/lot expiration tracking (`InventoryLot` / `expiryDate`) and per-variant `reorderThreshold`.
6. POS voids, returns, and offline queueing.
