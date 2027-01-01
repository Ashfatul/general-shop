# Dynamic UI transition tracker

The unfinished workspace sections now use clearly labeled static fixtures from `src/data/demo-workspace.ts`. This keeps the page layouts reviewable while preserving a section-by-section path to live APIs. Sample data is presentation-only: it must never be treated as a persisted record, authorize an action, or silently replace a failed live request.

## Section tracker

| Section | Static preview | Future live source | Dynamic status |
|---|---|---|---|
| Overview | Dashboard metrics, sales trend, activity, low-stock alerts | Shop-scoped sales, inventory, and orders summaries | Preview complete; API aggregation pending |
| Orders | Order queue, channel, amount, and fulfillment states | Shop-scoped customer orders and online-order workflow | Preview complete; order persistence/workflow pending |
| Customers | Directory, visits, value, and segments | Shop-scoped customer directory and activity endpoints | Preview complete; API pending |
| Purchases | Purchase orders, supplier directory, and receiving progress | Shop-scoped suppliers, purchase orders, and receiving endpoints | Preview complete; API pending |
| Reports | Revenue trend, top products, and payment mix | Bounded, permission-checked shop report endpoints | Preview complete; reporting APIs pending |
| Storefront | Store page and publishing checklist preview | Storefront profile, catalog, domains, and public-order APIs | Preview complete; editor/publishing flow pending |
| Billing | Plan, invoice history, and payment-state preview | Owner-scoped subscriptions, invoices, and payment-submission endpoints | Preview complete; owner billing UI pending |
| Settings | Read-only shop-profile and operations preferences | Shop settings API, with existing security and role pages kept live | Preview complete; settings API pending |

The POS, product catalog, inventory workspace, role editor, security settings, onboarding, and platform permission manager already have live or permission-checked flows. Do not replace those with fixtures as part of this tracker.

## Conversion order and acceptance

Convert one section at a time. Keep its presentation components, replace only the fixture-backed data boundary with a typed shop-scoped loader, and document the endpoint and permission before wiring mutations.

For each conversion:

1. Select the shop from the authenticated session; never trust a client-supplied shop ID as authorization.
2. Add explicit loading, empty, error, and forbidden states. If a live request fails, show the error; do not fall back to sample records.
3. Keep sample banners and fixture imports out of the live state once the section is converted.
4. Verify tenant isolation and permission denial on the server, plus success, validation, and failure behavior for each mutation.
5. Add focused API/UI tests and update this table and `docs/12-implementation-status.md`.

The read-only settings preview deliberately disables inputs, and the storefront/billing previews do not submit orders, publish domains, or accept payments.
