# UX and Design System

## 1. Experience goals

- A first-time shop owner can understand the main screen without training.
- A cashier can sell with minimal typing and no hidden checkout steps.
- The interface remains understandable in Bangla and English, including on narrow, low-resolution phones.
- Destructive, financial, and stock-changing actions are explicit, reversible where possible, and attributable.

## 2. Navigation and information architecture

### Staff application
- **System home:** full clickable store cards for visitors and platform users; each card opens the store's custom domain when configured, otherwise its platform subdomain. The root page is shown without the workspace sidebar.
- **Sidebar groups:** related destinations are grouped (operations, catalog, human resources, purchasing, insights, platform/settings). The home page link is a compact home icon at the top of the sidebar rather than a navigation item.
- **POS (`/sell`):** a separate full-screen point-of-sale with top bar, product search, category chips, sorting, product cards with images/placeholders, cart, split tenders, receipt modal and print/QR output. It bypasses the standard workspace sidebar.
- **Dashboard:** role-aware summary cards, charts, and shortcuts.
- **Orders:** online order inbox, order detail, fulfilment.
- **Products / Categories:** product catalog and category management use dedicated pages with consistent system styling.
- **Stock:** stock list with create/edit/delete and a separate stock tracking movement view.
- **Human resources:** staff and customer directories under the HR navigation group.
- **Purchases:** supplier purchase records and stock receiving.
- **Reports:** sales, order, purchase and stock reports with chart cards and Excel/PDF export.
- **Settings:** a unified `/settings` page with tabs for store, profile, security/2FA, roles, payment, domain, system settings, and database backup/import/export/clear. Legacy `/settings/security` and `/settings/roles` routes redirect into the relevant tab.

On phones, primary navigation is a bottom bar with Home, Sell, Orders, and More; remaining destinations are reachable within one tap from More. On larger screens, use a persistent side navigation. The current location and active shop are always visible. The signed-in profile menu exposes name, email, quick links to profile/security settings, and logout. Authenticated users are redirected away from login/register/forgot-password pages.

### Store-owner SaaS workspace
- **Onboarding:** email-based account security, create store, profile, review, plan/payment, publish readiness. Only platform super admins can create stores; without a store there is no staff/customer workspace.
- **My stores:** owner store switcher with each store's approval, subscription, domain, and service status. Staff see only their single store.
- **Storefront:** profile editor, preview/publish, platform URL, custom-domain verification with CNAME and TXT records, copy actions, verify/delete domain, and clear pending/active states.
- **Billing:** plan cards, subscription summary, invoice history, and Excel/PDF export.
- **Account menu:** profile dropdown with name, email, quick links and logout. Profile details (name, phone, locale) are editable in `/settings?tab=profile`.
- **Security:** under `/settings?tab=security` — TOTP toggle with QR enrollment (scannable QR + manual key), recovery codes, password change requiring a current TOTP code when 2FA is enabled, and verified account status.

Owners can switch only among stores they own. A customer may switch among stores they have joined to view that store's public information and their own orders there. Staff have no store switcher because their account belongs to one store. Store-specific context remains visible, and every switch is reauthorized server-side.

Owners create staff/customer accounts from their store workspace. The initial credential is shown once and is visibly marked temporary; after first sign-in, the user must change it before any workspace or sensitive operation is available.

When assigning or editing a role, the owner may select only users below the owner in the active shop's authority hierarchy. The UI must not offer the owner, an equal/higher-authority user, or users from another shop as editable targets. Checkbox state is a configuration aid, not an authorization signal; the server checks every action independently.

### Platform-admin console
- **Overview:** review queue, active/suspended stores, invoices due, payment-verification queue, domain/TLS exceptions.
- **Stores:** administrative status and filtered store list; no default sales/customer details.
- **Review:** submitted owner/store profile, change request, approve/reject/suspend actions with reason.
- **Plans and billing:** plan configuration, invoice list, payment verification, subscription status and history.
- **Domains:** ownership-verification and certificate-provisioning status.
- **Platform staff and audit:** platform roles, access history, and support grants.
- **Global permissions:** super-admin-only permission catalog and platform-role editor. Changes affect the platform globally and remain distinct from shop-local roles.

The console uses a separate route group and navigation shell. Super-admin and billing actions require step-up authentication. Its desktop layout may prioritize dense operational tables, but approval and status tasks remain usable on phones.

### Customer storefront
- Shop header, search/category navigation, product listing/detail, cart, checkout, order confirmation, order lookup.
- No staff navigation or internal inventory/price data is exposed.

## 3. Core flow requirements

### First-run setup
1. When no active super admin exists, every route redirects to `/setup`, a three-step wizard: create the super admin account, configure system defaults (name, description, currency, default tax rate, timezone, default language, support contacts), and create the first store (name, subdomain, business type, address). Completing setup signs in the super admin and opens the dashboard.
2. Register with email and password, then verify the email address. Phone is optional account contact data.
3. Enroll TOTP, save recovery codes, and accept terms/privacy notice.
4. Create the first store identity, language, timezone, and platform subdomain (super admin only).
5. Configure structured public profile and add/import products or continue with an empty catalog.
6. Select an available plan and review its exact billing terms and invoice instructions.
7. Submit the store for review and track review/payment status; allow owner to continue safe setup while pending.
8. After approval and verified payment, preview and publish the storefront; provision staff and customers with temporary credentials that require a password change.

Users may skip nonessential setup. Required steps are labeled and explain why they are required. No fabricated sample business data is inserted. POS and public ordering remain locked until store approval and subscription activation.

### Platform store review and payment verification
1. Platform staff open a filtered review/payment queue.
2. Review only the submitted store/onboarding information needed for the decision.
3. Approve, request changes, or reject with a reason; the owner sees the reason and next action.
4. Review payment submission and evidence; confirm/reject with an immutable audit record.
5. Show final store status, subscription dates, domain status, and active/locked capabilities.

No action is inferred from a paid-looking reference, successful file upload, or unverified client status.

### Landing page and custom domain
1. Owner edits structured profile fields and sees a preview.
2. Save changes as draft and explicitly publish when the store is eligible.
3. For custom domain, enter hostname, add server-issued DNS challenge and provider routing record, and wait for server verification plus TLS.
4. Display active/failure state and keep the platform URL as fallback.

Never accept arbitrary scripts or silently expose draft content.

### POS
1. Search products, filter by category, and sort; product cards show image or placeholder, stock badge and price.
2. Add products to the cart; adjust quantities or clear the cart.
3. Review subtotal, tax (store override or inherited system default) and total.
4. Select one or more payment methods (enabled methods follow store payment settings) and enter tender amounts/references.
5. Review and confirm once; pending non-cash tenders can be verified from the POS pending-payment panel.
6. Show a confirmed receipt with print action and QR code, or a clearly marked offline-pending receipt.

Keep cart totals visible on phone. Preserve an unsubmitted cart across navigation and reload when safe. Never automatically submit a sale on reconnect.

### Online order
1. Browse shop catalog and add items.
2. Choose pickup/delivery and provide required details.
3. Verify phone.
4. Review order terms, totals, and payment instructions.
5. Submit as an order request.
6. Display a status and private retrieval route.

Make it clear that the shop must accept the request before it is confirmed.

## 4. Responsive behavior

- Design from 320 CSS px upward; no horizontal page scrolling for core tasks.
- Use single-column forms on phone and progressively wider layouts on tablet/desktop.
- Keep primary actions in reachable bottom areas on phone; account for safe-area insets.
- Tables transform into labeled cards on small screens; never hide critical columns without an alternate detail view.
- Use full-screen sheets/dialogs only for focused tasks; dialogs must be keyboard and screen-reader accessible.
- Desktop improves density but does not introduce different business rules.

## 5. Visual and component system

### Visual direction
Calm, high-contrast, practical retail UI. Use a neutral surface palette, one primary action color, semantic success/warning/error colors, and restrained status badges. Avoid dashboard decoration that obscures actions or data.

### Design tokens
Centralize color, typography, spacing, radius, elevation, focus ring, breakpoints, and motion duration as named tokens. Do not scatter raw style values or create one-off color meanings.

### Component responsibilities
Shared UI primitives live in `src/components/ui.tsx`:
- **App shell:** grouped responsive nav, compact top home icon, active shop, connectivity/sync state, profile dropdown, mobile bottom nav.
- **Page header:** consistent eyebrow, title, subtitle and action alignment across every page.
- **Buttons:** consistent size, optional icon, and explicit busy spinner/disabled state.
- **Badge / status tone:** shared semantic colors for order, payment, verification and service statuses.
- **Skeletons:** `Skeleton`, `SkeletonText`, `SkeletonCards`, `SkeletonTable`, `SkeletonForm` are used for every loading section instead of blank/spinner-only states.
- **SearchableSelect:** custom searchable selector used for stores, locations, filters and settings.
- **PasswordInput / OtpInput:** shared password field with visibility eye toggle and six-box OTP input used for login TOTP, enrollment and recovery/reset flows.
- **Modal / empty state / inline notice:** shared focus-safe dialogs, empty states with action, and success/error/info notices.
- **Form controls:** labels, help text, errors, disabled/loading states, localized formatting.
- **Data views:** search, filters, sorting, empty/loading/error states, pagination, consistent table styling, and Excel/PDF import or export actions on table/report pages.
- **Money display:** `formatMinor` currency-aware formatting with explicit sign/rounding behavior.
- **Charts:** reusable bar-chart and breakdown cards on dashboard/report pages with aligned card heights.
- **Receipt:** print-specific layout independent from application shell, including optional QR code.
- **Settings panels:** unified tabbed settings layout (`/settings?tab=...`) with consistent section headers, forms, and action rows.

Components are shared only when interaction and semantics match. Avoid a universal component with many unrelated flags. All new UI strings support English and Bangla; every page defines loading, populated, empty, validation error, server error/retry, forbidden and success states.

## 6. Content and localization

- Ship Bangla and English; default language is selected during setup and can be changed by each user.
- Shop name, address, and product labels are shop-entered data and must not be machine-translated.
- Use localized number/date/currency formatting while storing normalized values.
- Use plain, action-oriented error text: what happened, whether data was saved, and the next step.
- Statuses must use a label and not color alone.
- Confirm Bangla font rendering, print output, mixed Bangla/Latin product names, and phone number display in testing.

## 7. Accessibility

- Meet WCAG 2.2 AA for core workflows.
- Every control has a persistent accessible name; icon-only controls include accessible labels.
- Support keyboard navigation and visible focus on all staff pages.
- Respect reduced-motion preference; do not encode state using animation alone.
- Maintain sufficient contrast and readable text; allow browser zoom without clipping checkout.
- Announce async save, sync, and validation status to assistive technology.

## 8. Required UI states

Every page and asynchronous operation defines: initial/loading, populated, empty, validation error, server error/retry, forbidden, offline/stale, and success. Mutations show pending state and prevent accidental double submission; retries preserve idempotency keys.

## 9. Usability validation

Test with at least five shop operators and five cashiers across low-end Android phones and one desktop before pilot expansion. Tasks: create product, import products, complete sale, handle partial payment, reprint receipt, receive stock, find expiring goods, export monthly report, and accept/reject online order. Record success, time, errors, and points of confusion; do not infer usability solely from developer review.
