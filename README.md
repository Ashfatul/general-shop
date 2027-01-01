# Configurable General Shop application

This is a mobile-first multi-tenant SaaS for small retailers in Bangladesh. Store owners register, create and manage one or more stores, publish each store's own landing page, and optionally connect a custom domain. A separate platform-admin console manages store review, subscriptions, recorded payments, and service status.

The product and implementation baseline is defined in [`docs/00-project-plan.md`](docs/00-project-plan.md); detailed requirements live in the other files under [`docs/`](docs/). The initial Next.js application foundation is now in place.

## Product baseline

- Every store is an isolated tenant. An owner can manage multiple stores; each store has its own approval and subscription.
- Mobile-first responsive web application, installable as a Progressive Web App (PWA), with Bangla and English interfaces.
- Bangladesh defaults: BDT, `Asia/Dhaka`, Bangladeshi phone-number format, configurable local payment methods.
- Next.js full-stack application with a PostgreSQL database and explicit domain/service boundaries.
- Separate platform-admin permissions and console; platform staff do not automatically access store sales, inventory, or customer data.
- Owner-managed public store landing pages, platform subdomains, and optional DNS-verified custom domains.
- Mandatory TOTP two-factor authentication for store owners and platform admins, with recovery codes and password reset/change flows.
- Email is the primary account identifier; phone is optional secondary account contact information and remains independently required for selected customer order workflows.
- Super-admin manages the global permission catalog/platform roles; shop owners configure checkbox-based permissions only for their own shop and subordinate users. Every action is server-authorized.
- Platform-configured BDT subscriptions and auditable manual payment verification until a gateway is explicitly approved and integrated.
- POS and online ordering share one inventory and order ledger.
- Cash and manually verified payment methods are supported without claiming a payment-provider integration that has not been configured.

## Documentation map

| Document | Purpose |
|---|---|
| [Project plan](docs/00-project-plan.md) | Goals, boundaries, release phases, acceptance criteria |
| [Product requirements](docs/01-product-requirements.md) | Users, workflows, features, business rules |
| [UX and design system](docs/02-ux-and-design-system.md) | Navigation, accessibility, responsive behavior, UI patterns |
| [Architecture](docs/03-architecture.md) | Application structure, technology choices, runtime flows |
| [Data model](docs/04-data-model.md) | Entities, invariants, lifecycle, retention |
| [API contract](docs/05-api-contract.md) | API conventions, resources, permissions, errors |
| [Security and privacy](docs/06-security-and-privacy.md) | Authentication, authorization, privacy, threat controls |
| [Operations](docs/07-operations.md) | Environments, deployment, backup, monitoring, recovery |
| [Quality plan](docs/08-quality-plan.md) | Test strategy and release gates |
| [Roadmap](docs/09-roadmap.md) | Ordered implementation and launch plan |
| [Decision register](docs/10-decision-register.md) | Explicit baseline decisions and production gates |
| [SaaS platform](docs/11-saas-platform.md) | Store lifecycle, platform administration, subscriptions, custom domains, and account security |
| [Implementation status](docs/12-implementation-status.md) | Verified work, unfinished phases, and external setup gates |
| [Dynamic UI transition](docs/13-dynamic-ui-transition.md) | Which sections still use sample fixtures and the order for connecting live data |

## Run locally

Requirements: Node.js 22.18.0 or later, npm, and a PostgreSQL database.

```bash
npm ci
cp .env.example .env
# Set DATABASE_URL in .env to your PostgreSQL connection.
npm run db:migrate:dev
npm run dev
```

After the app starts, `GET /api/v1/health/ready` must return `200` before login or database-backed pages can work. A `503` means PostgreSQL is unreachable or rejected the configured `DATABASE_URL`; demo accounts also require a working database and do not bypass authentication. Use `npm run db:migrate:deploy` for an already-created deployment database instead of the development migration command.

The root host (`/`) is the public system homepage. Set `PLATFORM_DOMAIN` to the platform's base hostname in production and configure DNS plus HTTPS ingress for that host and its wildcard (for example, `example.com` and `*.example.com`); the ingress must preserve the incoming `Host` header when forwarding requests. Local development defaults to `localhost` and supports platform subdomains such as `store.localhost:3000`. Owners can register and verify a custom domain with a DNS TXT record, but custom-domain storefront traffic remains inactive until the hosting/ingress provider routes it and TLS readiness is recorded. No DNS or certificate provider is configured by this repository.

Local registration uses email and password, then verifies email with a six-digit code. Set `EMAIL_VERIFICATION_MODE="local"` for the development-only adapter; it does not send email and returns codes only in local development. Password reset and change are also local-only until an approved email provider and security-notification workflow are configured; production requests fail closed. Phone is optional account contact information and does not sign users in.

Before enrolling an authenticator or creating a store, configure `TOTP_ENCRYPTION_KEY` as a base64-encoded 32-byte secret (for example, `openssl rand -base64 32`). Keep it private and back it up in the deployment secret manager; losing it makes stored authenticator seeds unusable. Account security is available at `/settings/security`; recovery codes are shown only once after enrollment.

Set `NEXT_PUBLIC_APP_NAME` and `NEXT_PUBLIC_APP_NAME_BN` to change the displayed product name. Set `DEMO_MODE=true` and configure distinct `DEMO_<ROLE>_PHONE` values for each role in `.env` to show the demo-account buttons. They sign in directly without displaying or requiring a password and are disabled in production. The customer demo is a basic signed-in account; customer-specific features are not implemented yet.

Open [http://localhost:3000](http://localhost:3000). Quality checks:

```bash
npm run lint
npm run typecheck
npm run build
```

The Prisma client is generated automatically before `npm run dev`, `npm run typecheck`, and `npm run build`; standalone `npm run db:generate` also works without `DATABASE_URL`. Database migrations still require a configured `DATABASE_URL`.

## Project status

Phase 0 is in progress. Verified implementation and remaining work are tracked in the [implementation status](docs/12-implementation-status.md). Unfinished sections use clearly labeled sample fixtures that are not persisted; the [dynamic UI transition tracker](docs/13-dynamic-ui-transition.md) documents how to replace them section by section. See the [roadmap](docs/09-roadmap.md) for phase boundaries.

## Start here

Read [`docs/00-project-plan.md`](docs/00-project-plan.md), then the product requirements and decision register. Implementation should not start until the phase-one acceptance criteria and production gates are understood.
