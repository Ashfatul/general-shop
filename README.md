# General Shop

General Shop is a mobile-first multi-tenant SaaS for small retailers in Bangladesh. Store owners register, create and manage one or more stores, publish each store's own landing page, and optionally connect a custom domain. A separate platform-admin console manages store review, subscriptions, recorded payments, and service status.

The product and implementation baseline is defined in [`docs/00-project-plan.md`](docs/00-project-plan.md); detailed requirements live in the other files under [`docs/`](docs/). The initial Next.js application foundation is now in place.

## Product baseline

- Every store is an isolated tenant. An owner can manage multiple stores; each store has its own approval and subscription.
- Mobile-first responsive web application, installable as a Progressive Web App (PWA), with Bangla and English interfaces.
- Bangladesh defaults: BDT, `Asia/Dhaka`, Bangladeshi phone-number format, configurable local payment methods.
- Next.js full-stack application with a PostgreSQL database and explicit domain/service boundaries.
- Separate platform-admin permissions and console; platform staff do not automatically access store sales, inventory, or customer data.
- Owner-managed public store landing pages, platform subdomains, and optional DNS-verified custom domains.
- Mandatory TOTP two-factor authentication for store owners and platform admins, with recovery codes and password reset/change flows.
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

## Run locally

Requirements: Node.js 22.18.0 or later, npm, and a PostgreSQL database.

```bash
npm ci
cp .env.example .env
# Set DATABASE_URL in .env to your PostgreSQL connection.
npm run db:migrate:dev
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Quality checks:

```bash
npm run lint
npm run typecheck
npm run build
```

## Project status

Phase 0 is in progress: Next.js app shell, responsive navigation, English/Bangla UI scaffold, PWA manifest, liveness endpoint, PostgreSQL/Prisma schema for identity, tenant memberships, platform roles, SaaS billing, store domains, and audit history, plus server-side shop permission lookup. Signup, sessions, MFA, store onboarding, platform administration, and business workflows are not connected yet. The preview intentionally contains no fabricated store records. See the [roadmap](docs/09-roadmap.md) for phase boundaries.

## Start here

Read [`docs/00-project-plan.md`](docs/00-project-plan.md), then the product requirements and decision register. Implementation should not start until the phase-one acceptance criteria and production gates are understood.
