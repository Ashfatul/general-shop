# General Shop

General Shop is a mobile-first shop operations and online-ordering application for small retailers in Bangladesh. It brings point of sale, products, stock, purchasing, customers, orders, reports, and staff controls into one maintainable application.

This repository starts as a documentation-first project. The product and implementation baseline is defined in [`docs/00-project-plan.md`](docs/00-project-plan.md); detailed requirements live in the other files under [`docs/`](docs/).

## Product baseline

- One shop workspace per account in the first release; the data model is tenant-scoped and supports multiple branches within a workspace.
- Mobile-first responsive web application, installable as a Progressive Web App (PWA), with Bangla and English interfaces.
- Bangladesh defaults: BDT, `Asia/Dhaka`, Bangladeshi phone-number format, configurable local payment methods.
- Next.js full-stack application with a PostgreSQL database and explicit domain/service boundaries.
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

## Project status

Documentation and product definition only. No application code, payment-provider credentials, or live integrations have been created.

## Start here

Read [`docs/00-project-plan.md`](docs/00-project-plan.md), then the product requirements and decision register. Implementation should not start until the phase-one acceptance criteria and production gates are understood.
