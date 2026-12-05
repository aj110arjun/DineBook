# Frontend cleanup report

**Date:** 5 December 2026
**Scope:** `DineBook/` (React frontend). This is pass 1 of the full-stack audit: frontend cleanup plus the frontend–backend integration check. The backend cleanup is a separate pass, so `BACKEND_CLEANUP_REPORT.md` has not been written yet.

## How this was run

- Source was copied from the local working tree, including uncommitted work, into an isolated workspace. Dependencies were installed with `npm ci` from `package-lock.json`.
- Lint, format check, the full test suite and a production build ran on the untouched copy first (the baseline) and again after the cleanup.
- Dead code was found with an import graph rooted at `src/main.jsx` (static and dynamic `import()`), an export-usage scan, a CSS class-ownership scan and text searches for every candidate.
- Git status and the branch could not be checked: this session has no shell on the machine that holds the repo. Nothing was committed or pushed.

## Results

| Check | Before | After |
| --- | --- | --- |
| `eslint .` | 0 errors, 132 warnings | 0 errors, 127 warnings |
| `prettier --check .` | pass | pass |
| `npm test` | 364 / 364 pass | 352 / 352 pass (12 tests of deleted obsolete code removed) |
| `vite build` | pass | pass |
| CSS bundle | 855.65 kB (141.70 kB gzip) | 852.42 kB (141.06 kB gzip) |
| JS bundle | 1,619.96 kB (466.14 kB gzip) | 1,619.19 kB (465.86 kB gzip) |
| Source lines | — | −2,067 / +35 |

All runs were on Node 22.23.5. Not run: browser checks of routing, direct-URL refresh, logins, responsive layouts or live API calls. Those need the running app and backend.

## Files analysed

All 263 files under `src/` (pages, components, hooks, lib, state, services, data, CSS), the 20 `tests/` preview files and 5 fixtures, the build and lint config (`package.json`, `vite.config.js`, `eslint.config.js`, `tailwind.config.js`, `postcss.config.js`, `vercel.json`, `index.html`), `public/`, and `docs/`.

## Files deleted (8)

Each one was unreachable from `src/main.jsx`, imported by no test or preview, and had no route or nav link. Items 2 to 6 had already been listed as orphans in `docs/CODE_QUALITY_AUDIT.md` (DC-5) and were waiting on the owner's decision.

| File | Reason |
| --- | --- |
| `src/features/manager/ManagerOffersPage.jsx` | Replaced by `ManagerCouponsPage.jsx`; its route was removed. |
| `src/features/chef/ChefReviewsPage.jsx` | No route or nav link in the chef portal. The backend endpoint `GET /api/chef/reviews` is kept. |
| `src/components/landing/DishSection.jsx` | Never rendered. |
| `src/components/landing/PromoBanner.jsx` | Never rendered. |
| `src/components/landing/Testimonials.jsx` | Never rendered. |
| `src/components/auth/DevQuickLogin.jsx` | Dev-only helper, not mounted anywhere. |
| `src/assets/css/DevQuickLogin.css` | Only imported by `DevQuickLogin.jsx`. |
| `public/icons.svg` | Not referenced by `index.html`, any source file or any CSS. |

## Files modified (21)

**Duplicate code consolidated**
- `src/features/customer/CustomerWalletPage.jsx` and `src/features/shared/RevenueWalletPage.jsx` each had a private copy of `loadRazorpayCheckout`. Both now import the shared `src/lib/razorpayCheckout.js`, which the booking, reservation-details and queue pages already use. This also **fixes a bug**: the private copies rejected with the raw script `Event`, which has no `message`, so a failed Razorpay script load showed an empty error in the wallet top-up flows. The shared loader rejects with a readable message.

**Obsolete code removed** (no production caller; superseded)
- `src/lib/managerDashboard.js`: `createDashboardLoader`, replaced by the TanStack Query hooks `useManagerDashboard` and `useAdminDashboard`. Also `PERIOD_PRESETS`, superseded by `MANAGER_PERIOD_PRESETS` and `ADMIN_PERIOD_PRESETS`.
- `src/lib/chefDashboard.js`: `createChefDashboardLoader`, replaced by `useChefDashboard`.
- `src/lib/customerSettings.js`: the `createCustomerSettingsStore` alias. Production uses `createAccountSettingsStore`, and the tests now call that directly, so every settings test still runs.
- `src/lib/campaignRequests.js`: `publicCampaignPath`, never called.
- `src/lib/reservationRequests.js`: `MIN_GUESTS` and `MAX_GUESTS`, never read.
- `src/lib/seatingAllocation.js`: `queueEntryPath`, never called.
- `src/data/landingData.js`: the `featuredRestaurants`, `nearbyRestaurants`, `signatureDishes` and `testimonials` demo arrays (only `cuisines` and `photo` are imported).
- `src/data/customerReservations.js`: `mergeReservations`, never called.

**CSS** (edited with PostCSS; a selector list was trimmed only where it mixed dead and live selectors)
- `src/assets/css/styles.css`: 30 rules removed and 12 selector lists trimmed, for the classes owned only by the deleted landing components (`dish-*`, `promo-*`, `testimonial*`, `guest-head`, `guest-avatar`, `guest-rating`, `gold-button`).
- `src/assets/css/layout-refresh.css`: 4 selector lists trimmed (`.customer-home .dish-grid` and `.dish-card`). The live `.restaurant-grid` and `.restaurant-card` rules are unchanged.

**Tests updated for removed code**
- `src/lib/managerDashboard.test.js` (−4 loader tests), `adminDashboard.test.js` (−2), `chefDashboard.test.js` (−5), `uiExperience.test.js` (−1). Their now-unused helpers (`deferred`, `tick`, `params`) were removed too. Every test of live code is unchanged.
- `src/lib/customerSettings.test.js` now uses `createAccountSettingsStore`.

**Docs**
- `CLAUDE.md` and `docs/AUTH_FLOW.md` no longer mention `DevQuickLogin`.
- `docs/CODE_QUALITY_AUDIT.md` marks DC-5 as resolved.

## Dependencies

**None removed.** Every package is used:
- `@reduxjs/toolkit` and `react-redux`: store and notifications.
- `@tanstack/react-query`, plus `-devtools`, which is lazy-loaded in DEV only.
- `axios`: the API client.
- `jsqr`: QR check-in scanning.
- `qrcode`: booking passes.
- `leaflet`: the location picker.
- `lucide-react`, `react-router-dom`.
- All dev dependencies are used by the ESLint, PostCSS, Tailwind, Prettier or Vite config.

## Security findings (frontend)

No issues found.
- Auth stays in the backend's HTTP-only cookie. No token, password or secret is read from or written to `localStorage` or `sessionStorage`; storage holds only the theme, UI preferences, saved restaurants, the email awaiting verification and the hold timer.
- No `dangerouslySetInnerHTML` and no `innerHTML` assignments.
- Only `VITE_*` variables reach the browser: the API origin, geocoding, postal and map-tile URLs. No secrets.
- Every `target="_blank"` link has `noreferrer`, which implies `noopener`.
- No `console.log` or `debugger` statements in `src/`.
- Direct `axios` calls in `ManagerRegisterPage.jsx` go to third-party geocoding and postal services, so not sending the session cookie is correct.

## Business logic preserved

The following were not touched: reservations (availability, holds and hold expiry, state machine, conflicts), the table matrix and seating allocation, the queue, pre-orders and walk-in orders, kitchen workflows, Razorpay checkout and verification (now one shared loader), auth guards, notifications and SSE, campaigns and countdowns, coupons, AI support, and invoices. The tests covering these all still pass.

## Remaining issues and recommendations (not executed)

1. **Bundle size (most worthwhile).** The app ships as one 1.62 MB JS file (466 kB gzip) and one 852 kB CSS file, so every portal downloads all four portals. Route-level `React.lazy` splitting would cut first-load JS a lot. It was not done because `CLAUDE.md` and audit item PERF-2 warn that the order of the CSS bundle is part of the visual contract. Splitting needs a before-and-after diff of the built CSS and a visual check of each portal.
2. **Unused CSS.** `styles.css` alone is 330 kB. Many class names are built at runtime (template literals), so automatic purging could break styling. A manual, page-by-page review is safer.
3. **127 lint warnings.** Almost all are `react-hooks/exhaustive-deps` warnings about `usePageState` setters. `CLAUDE.md` documents these as known false positives.
4. **Repeated small formatters.** `money()` is defined in 16 files and `humanize()` in 3, with slightly different output (decimals, `Intl` vs `toFixed`, dash handling). Merging them would change what some screens display, so they're left alone.
5. **`src/lib/managerLedger.js`** duplicates `requestBlob` (blob download with error decoding) because its tests mock `axios` directly. It could move onto `requestBlob` once those tests are changed to mock the request layer.
6. **52 calls pass `body: JSON.stringify(...)`.** The documented convention is plain objects. Both work the same, so this is a style clean-up only.
7. **`orderOrigin` in `src/lib/bookingReference.js`** is tested but not yet used in the UI. It belongs to the new booking-reference feature, so it was left in place.
8. **Motion primitives** (`AnimatedAccordion`, `useReducedMotion`, the `components/motion/index.js` barrel) aren't used by any page yet. They are documented in `docs/MOTION.md` and covered by tests, so they're kept as part of the motion system.
