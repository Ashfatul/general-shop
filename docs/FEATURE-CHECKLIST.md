# Feature Checklist (Done / Not Done)

| Feature / Area | Status | Notes |
|---|---|---|
| User registration (`/register`) | Done | Email-primary signup with optional Bangladesh mobile |
| Email verification & login (`/login`) | Done | Session cookies, rate limiting, lockouts |
| Phone verification | Done | Bangladesh mobile validation & OTP flow |
| TOTP / MFA (`/settings/security`) | Done | Enrollment, verification, recovery codes, lockout |
| Password change & reset (`/forgot-password`) | Done | Hashed one-use reset tokens, session revocation |
| SMTP email delivery helper (`src/server/auth/smtp.ts`) | Done | Supports local `127.0.0.1:2525` & TLS/STARTTLS/auth |
| Store onboarding (`/onboarding`) | Done | Draft store creation, slug check, default roles |
| Multi-tenant RBAC (`/settings/roles`) | Done | Grouped checkboxes, Select all / Clear, View vs Change summary |
| Super-admin global permissions (`/platform/permissions`) | Done | MFA + `SUPER_ADMIN` gated, audited |
| Super-admin store management (`/platform/stores`) | Done | Search, review/service status updates, required reason, audited |
| Product catalog (`/products`) | Done | Categories, products, variants CRUD per store |
| Inventory management (`/inventory`) | Done | Stock balances, receive/adjust/count movements |
| Point of Sale (`/sell`) | Done | Cart, split tenders, tax, receipts, pending payment verification |
| Orders / Sales history (`/orders`) | Done | Live receipts from `GET /api/v1/shops/[shopId]/sales` |
| Reports (`/reports`) | Done | Live revenue, sales count, low-stock warnings, payment mix, top products |
| Customers (`/customers`) | Done | Live sale activity from PostgreSQL |
| Purchases (`/purchases`) | Done | Live `RECEIPT` stock movement history from PostgreSQL |
| Billing (`/billing`) | Done | Live `Subscription`, `Invoice`, and `PlanVersion` reads |
| Shop settings (`/settings`) | Done | Live `Shop` & default `Location` editing, MFA + audit |
| Dashboard (`src/components/dashboard.tsx`) | Done | Live DB metrics (zero static demo data left) |
| Storefront profile & publishing (`/storefront`) | Done | Draft/publish/unpublish with `publishedSnapshot` isolation |
| Subdomain & custom-domain DNS verification | Done | Host resolution, TXT verification, `/` intro page aligned |
| Zero static demo data | Done | `demo-workspace.ts` and `demo-workspace-page.tsx` deleted |
| Wire SMTP into signup/password-reset flows | Not done | `smtp.ts` helper is ready; routes still use local OTP policy |
| Production SMS gateway | Not done | External provider integration pending |
| Automated custom-domain TLS provisioning | Not done | DNS verification done; external TLS pending |
| Dedicated `Customer` CRM table | Not done | Currently reading recorded sale activity |
| Dedicated `Supplier` & `PurchaseOrder` tables | Not done | Currently reading `StockMovement` receipts |
| Online storefront checkout & order fulfillment | Not done | Public storefront catalog is read-only |
| Batch / lot expiration tracking (`expiryDate`) | Not done | Not yet in `prisma/schema.prisma` |
| Per-variant `reorderThreshold` column | Not done | Reports currently use default threshold `5` |
| POS voids, returns & offline queue | Not done | Pending |
| Billing payment submission & verification UI | Not done | Currently read-only subscription & invoice view |
| CSV export & date filters on Reports | Not done | Pending |
