# UX and Design System

## 1. Experience goals

- A first-time shop owner can understand the main screen without training.
- A cashier can sell with minimal typing and no hidden checkout steps.
- The interface remains understandable in Bangla and English, including on narrow, low-resolution phones.
- Destructive, financial, and stock-changing actions are explicit, reversible where possible, and attributable.

## 2. Navigation and information architecture

### Staff application
- **Home:** today's activity, alerts, and shortcuts.
- **Sell:** POS, cart, payment, receipt.
- **Orders:** online order inbox, order detail, fulfilment.
- **Products:** product list, categories, import.
- **Stock:** overview, receive, count, movements, batches/expiry, transfers.
- **Customers:** directory and activity.
- **Purchases:** suppliers, purchase orders, receive stock.
- **Reports:** sales, payments, stock, products, customers, exports.
- **Settings:** shop, branches, staff/roles, payments, tax, receipts, online shop, import/export, security.

On phones, primary navigation is a bottom bar with Home, Sell, Orders, and More; remaining destinations are reachable within one tap from More. On larger screens, use a persistent side navigation. The current location and active shop are always visible.

### Customer storefront
- Shop header, search/category navigation, product listing/detail, cart, checkout, order confirmation, order lookup.
- No staff navigation or internal inventory/price data is exposed.

## 3. Core flow requirements

### First-run setup
1. Enter phone number and verify code.
2. Set credential and accept terms/privacy notice.
3. Create shop identity, language, and timezone.
4. Choose default payment methods and receipt preferences.
5. Add/import products or continue to an empty catalog.
6. Invite staff or skip.
7. Show a short checklist with progress and a clear route to POS.

Users may skip nonessential setup. Required steps are labeled and explain why they are required. No fabricated sample business data is inserted.

### POS
1. Scan/search and add products.
2. Adjust quantities and permitted discounts.
3. Select walk-in or existing customer.
4. Review totals and tax.
5. Select one or more payment methods and enter tender amounts.
6. Review and confirm once.
7. Show confirmed receipt or clearly marked offline-pending receipt.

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
- **App shell:** responsive nav, active shop, connectivity/sync state, account menu.
- **Form controls:** labels, help text, errors, disabled/loading states, localized formatting.
- **Data views:** search, filters, sorting, empty/loading/error states, pagination.
- **Money display:** currency-aware formatting and explicit sign/rounding behavior.
- **Status badge:** consistent order/payment/sync status labels and color/icon.
- **Confirm action:** explains effect and reason for sensitive operation.
- **Receipt:** print-specific layout independent from application shell.
- **Product picker/cart line:** shared POS and order interaction patterns where behavior is equivalent.

Components are shared only when interaction and semantics match. Avoid a universal component with many unrelated flags.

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
