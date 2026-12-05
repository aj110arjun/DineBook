# Frontend code-quality audit and refactor — 2026-12-01

Scope: the DineBook frontend (`DineBook/`, React 18 + Vite 8, plain JSX) at
`199d088`, plus two uncommitted typo fixes in `CustomerReservationsPage.jsx`
(`realtimeStartedAt.current`, `"payment.status_changed"`) that are kept. The
backend contract was taken from the FastAPI OpenAPI schema generated from
`../DineBookBackend` (219 path/method entries).

Work is on branch `refactor/quality-audit` (uncommitted). Nothing was
committed, pushed or deployed.

## 1. Method

* Inventory: 335 tracked files; 238 JS/JSX source modules, 45,745 lines; 52
  stylesheets. Largest pages: `CustomerReservationPage` (2,754 lines),
  `ManagerRegisterPage` (2,313), `ManagerReservationsPage` (2,080).
* Baseline commands: `eslint .` (58 errors, 136 warnings),
  `node --test $(git ls-files 'src/*.test.js')` (228/228 pass),
  `vite build` (pass; 1,516 kB JS / 435 kB gzip, 781 kB CSS).
* API consistency: every `/api/...` literal in `src/` (152 distinct paths) was
  matched against the backend OpenAPI routes with a script.
* Reachability: an import-graph walk from `src/main.jsx` to find unreachable
  modules.
* Focused manual review of the bootstrap, API client, all eight route guards,
  state, the reservation and floor flows, and every lint finding.
* Browser smoke test of all four portal guards and the landing page against a
  dev server with the backend stopped.

This is not a line-by-line review of all 45k lines; the very large pages were
reviewed where lint, grep or the flows above pointed.

## 2. Architecture summary

See `docs/ARCHITECTURE.md`. In short: one SPA, four portals, routes in
`App.jsx` behind per-portal guards, an axios client (`requestJson`) with cookie
auth, TanStack Query for dashboards, RTK Query for notifications, and most
pages fetching in `useEffect` with page state held in a Redux `pages` slice via
`usePageState`. Styling is Tailwind plus 52 hand-written stylesheets bundled in
import order.

Strengths: consistent cookie-only auth with no token handling in the client;
a central error-normalising API client; business logic increasingly in tested
`src/lib` modules; SSR render tests for key pages; no `dangerouslySetInnerHTML`.

## 3. Findings (prioritised)

Severity: **H** high (user-visible failure or security), **M** medium, **L** low.
Status: **Fixed**, **Documented** (left as is, with reason), **Recommended**
(follow-up work).

### Runtime bugs

| ID | Sev | Finding | Status |
| --- | --- | --- | --- |
| RB-1 | H | `ManagerProtectedRoute` and `ChefProtectedRoute` treated **any** failed 50 s session re-check (offline, 5 s timeout, 5xx) as a sign-out and redirected to login with "Your session has ended". The customer and admin guards already distinguished 401/403. | Fixed: shared `resolveSessionCheckFailure`; transient failures keep the session, a failed first check shows a retry. |
| RB-2 | H | `ManagerStaffPage`: "Add Chef" set `error`/`success` but never rendered them, so a failed or successful add showed nothing (only the resend-invitation notices were rendered). | Fixed: both notices rendered. |
| RB-3 | M | `CustomDatePicker` accepted `allowPastDates` but ignored it, so the admin payments panel's From/To date filters could not select past dates. | Fixed. |
| RB-4 | M | Manager registration (`send-verification`, `verify-email`, `register`) used raw axios and `new Error(data.detail)`, so FastAPI 422 validation lists rendered as "[object Object]" and network errors as "Network Error". | Fixed: migrated to `requestJson`; the `email_verification_required` code is read from `error.detail`. |
| RB-5 | M | `ManagerReservationsPage`: a page-state field and the cancellation helper both named `cancellationNotice`; the import shadowed by state would have thrown when a manager cancelled. Introduced and caught during this refactor by lint, never shipped. | Fixed (import aliased). |
| RB-6 | M | `CustomerReservationsPage` typos made realtime replay filtering never fire and ignored payment events. | Fixed earlier (uncommitted, preserved). |
| RB-7 | L | `AdminDocumentPreviewModal` had the same `data.detail` handling as RB-4, and could leak an object URL if the response arrived after unmount. | Fixed: `requestBlob`, early return when inactive. |
| RB-8 | L | `HeroBanner` used `fetchpriority` (React warns; attribute dropped). | Fixed: `fetchPriority`. |
| RB-9 | L | `App.jsx` declares two `path="*"` routes; the first (redirect to `/customer/login`) wins, so `NotFoundPage` is unreachable. The README documents the redirect. | Documented: owner decision whether unknown URLs should show `NotFoundPage`. |

### Security

| ID | Sev | Finding | Status |
| --- | --- | --- | --- |
| SEC-1 | M | `ManagerRegisterPage` `console.log`ged the full registration response (manager PII) in production. | Fixed: removed. |
| SEC-2 | — | Positive: no tokens in storage, cookie-only auth, `withCredentials` everywhere, `VITE_*` contains no secrets, all `target="_blank"` links have `rel`, no `dangerouslySetInnerHTML`, AI links validated (`safeSupportHref`, path checks). | — |
| SEC-3 | L | The dev-only demo customer check was copy-pasted 14 times; each was DEV-gated, but a missed gate would expose a fake session UI. | Fixed: one `isDemoCustomerSession()` helper. |
| SEC-4 | L | Frontend guards are UX only (documented in `docs/AUTH_FLOW.md`); backend enforces roles (verified in the prior backend audit). | Documented. |

### Duplication

| ID | Finding | Status |
| --- | --- | --- |
| DUP-1 | `AdminGuestOnlyRoute`, `ManagerGuestOnlyRoute`, `ChefGuestOnlyRoute` were ~90-line near-copies; `PortalGuestOnlyRoute` existed but was unused and less capable. | Fixed: one `PortalGuestOnlyRoute`; the three are 15-line wrappers with unchanged props and messages. |
| DUP-2 | The session-check loading/error markup was repeated in 8 guards. | Fixed: `SessionCheckScreen`. |
| DUP-3 | Dashboard query keys were defined in each `features/*/api` module while `services/queryKeys.js` (the documented source) was unused. | Fixed: feature keys wrap `queryKeys.dashboards` (same key shapes). |
| DUP-4 | Request paths/bodies for reservations and floors were built inline in 2,000-line pages. | Fixed for critical flows: `reservationRequests.js`, `floorRequests.js`. |
| DUP-5 | Three server-state patterns coexist (TanStack Query, RTK Query, `useEffect` + `usePageState`). | Recommended: migrate page fetches to TanStack Query gradually. |

### Dead code and dependencies

| ID | Finding | Status |
| --- | --- | --- |
| DC-1 | 44 unused imports/variables (lint errors). | Fixed (see §4). |
| DC-2 | `CustomerRestaurantDetailsPage` still loaded a "my reservations at this restaurant" list and seated reservations (**two API requests per page view**) and kept an unreachable cancel dialog, although the section was removed from the UI. | Fixed: state, both requests, dialog and handler removed. |
| DC-3 | `CustomerWalletPage` built an invoice object per row for a removed invoice button. | Fixed. |
| DC-4 | `CustomerLoginPage.enterDemoCustomer`, `ManagerOrderDetailsPage.cancelOrder`, `ManagerSpotOrderPage.serviceType`/`checkoutAttempt`, `ManagerOperatingHoursPage.days`, `OrdersPage.orderDateKey`. | Fixed: removed. |
| DC-5 | Unreachable modules: `components/auth/DevQuickLogin.jsx` (+ CSS), `components/landing/DishSection.jsx`, `PromoBanner.jsx`, `Testimonials.jsx`, `features/chef/ChefReviewsPage.jsx` (no route). | **Resolved (Dec 2026):** deleted on the owner's request, with their CSS; see `FRONTEND_CLEANUP_REPORT.md`. |
| DC-6 | Dependencies: every declared dependency is imported. No unused packages. | — |

### API-layer consistency

| ID | Finding | Status |
| --- | --- | --- |
| API-1 | All 152 frontend paths match backend routes (the 16 that the script could not match literally are dynamic prefixes, checked by hand). The `/api/manager/dashboard/overview` fix from `199d088` is covered by tests. | — |
| API-2 | Raw axios calls bypassed `requestJson` in 4 backend call sites (RB-4, RB-7, `CustomerChangePasswordPage`). | Fixed. The remaining axios calls go to public cookie-less services (Photon, India Post) and the ledger blob export (already tested). |
| API-3 | `requestJson` dropped structured `detail` objects and could not be imported by Node tests (it imported a `.jsx` file). | Fixed: `error.detail`, `{ code, message }` details, `requestBlob`, `isAuthError`, `isAbortError`; query client moved to `src/app/queryClient.js`. |
| API-4 | Admin and chef dashboard queries ignored TanStack's abort signal. | Fixed. |
| API-5 | 57 call sites pass `body: JSON.stringify(...)` and 4 pass objects; both are equivalent with axios. | Documented: standard is plain objects for new code. |
| API-6 | Backend routes with no frontend caller (for example `GET /api/customer/reservations/time-slots`, `GET /api/chef/floors`, admin dashboard sub-resources other than those used). | Documented for backend owners; not a frontend defect. |

### Auth and guards (all four portals)

All portal routes are behind the correct guard; a new test parses `App.jsx`
and fails if any portal page is unguarded or behind another portal's guard
(verified by mutation: removing `ProtectedRoute` from `/customer/settings`
fails the test). Guard behaviour is documented in `docs/AUTH_FLOW.md`.
`/manager/register` and `/manager/pending` are intentionally public.

### State, error handling, forms

* `usePageState` keeps per-page state in Redux. It works and is tested, but
  every keystroke dispatches a Redux action and the hooks lint rule cannot see
  that its setters are stable (96 warnings). Recommended: prefer `useState` in
  new code; no migration of existing pages.
* `AppErrorBoundary` covers render errors app-wide.
* Forms use `CustomForm`/`FormField` with `formValidation.js`; registration
  has its own tested validator. `ManagerRegisterPage` (2,313 lines) should be
  split by step (recommended).

### Accessibility

All `<img>` elements have `alt`; icon buttons commonly carry `aria-label`
(335 uses); guards announce with `aria-live` and errors use `role="alert"`;
three unescaped apostrophes in JSX fixed with typographic quotes. Not audited
exhaustively: keyboard flows in custom pickers and dialogs, colour contrast,
and buttons inside forms without an explicit `type` (recommended: enable
`react/button-has-type` gradually).

### Performance

| ID | Finding | Status |
| --- | --- | --- |
| PERF-1 | Two wasted reservation requests on every restaurant details view (DC-2). | Fixed. |
| PERF-2 | One 1.5 MB (436 kB gzip) JS entry: no route-level code splitting. | **Documented, not done safely.** Lazy-loading routes (tried) cut the entry chunk to 143 kB, but it reorders the CSS bundle, and because several selectors are defined in more than one stylesheet the minifier then merges them differently: `.reservation-pagination` colour/margin/disabled style and `.profile-page .profile-sidebar` `top` changed. That is a visible UX change, so the change was reverted. Prerequisite: de-duplicate the conflicting selectors in `styles.css` vs `CustomerProfilePage.css` (and audit others with a CSS-order diff), then split routes. |
| PERF-3 | 781 kB CSS (130 kB gzip) loaded up front. | Recommended after PERF-2's de-duplication. |

The CSS bundle produced by this branch is **byte-identical** to the baseline
build (one stylesheet import was added to `CustomerWalletPage` to keep the
invoice styles at their original bundle position after removing an unused
component import).

### Styling consistency

Tokens in `design-system.css`, but colours are also hard-coded in many sheets;
global sheets are imported both from `main.jsx` and per page; four admin page
sheets are imported globally from `main.jsx`. Recommended: scope new rules
under page root classes, avoid redefining existing selectors.

### Tooling

| ID | Finding | Status |
| --- | --- | --- |
| TL-1 | `npm run lint`: 58 errors incl. 7 parse errors in `tests/*-preview.jsx` (JSX not enabled for `tests/`). | Fixed: JSX + React rules for previews; `_`-prefix and rest-sibling conventions for unused vars; 0 errors. |
| TL-2 | No `npm test`; 16 test files were in no script (including `customerPages.lint.test.js`). | Fixed: `test`, `test:auth`, `test:api`, `test:reservations`, `test:floors`, `test:state`, `test:lint-guards`, `check`, `lint:fix`. |
| TL-3 | No EditorConfig / formatter. | Fixed in a follow-up: EditorConfig, then Prettier 3.10.1 with its defaults (the closest match to the existing code); `format`/`format:check` scripts; `check` enforces it. The formatted build is equivalent to the unformatted one (JS identical once adjacent JSX text pieces are joined; CSS identical apart from spaces after commas). Originally deferred: the repo mixes styles, so enabling it would reformat most files; installing it would also modify the shared `node_modules`. Proposed rollout in §7. |

## 4. Changes made

No files were deleted. "Removed" below means code removed from a file.

### Added

| File | Reason |
| --- | --- |
| `src/app/queryClient.js` | Query client and retry policy in plain JS so the API client and Node tests can import it. |
| `src/lib/sessionGuard.js` | One rule for session-check failures (RB-1), shared constants, sign-out notices. |
| `src/components/auth/SessionCheckScreen.jsx` | Shared loading/error screen for guards (DUP-2). |
| `src/lib/demoSession.js` | One DEV-gated demo-session check (SEC-3). |
| `src/lib/reservationRequests.js` | Availability/create/cancel/status/action request builders mirroring backend schemas. |
| `src/lib/floorRequests.js` | Floor/zone/table request builders. |
| `src/lib/authApi.test.js`, `sessionGuard.test.js`, `routeGuards.test.js`, `reservationRequests.test.js`, `floorRequests.test.js`, `dashboardQueries.test.js` | 36 new tests for critical flows. |
| `.editorconfig` | Whitespace settings matching the codebase. |
| `docs/ARCHITECTURE.md`, `AUTH_FLOW.md`, `DEVELOPMENT.md`, `CODING_STANDARDS.md`, this file | Documentation. |

### Modified

| Area | Files | Change |
| --- | --- | --- |
| API client | `src/lib/authApi.js` | `requestBlob`, `apiError`/`apiErrorMessage`, `error.detail`, `isAuthError`, `isAbortError`; Node-importable. Behaviour of existing calls unchanged (messages stay empty when there is no detail or fallback). |
| Providers | `src/app/providers/QueryProvider.jsx` | Uses `src/app/queryClient.js`. |
| Guards | `src/components/auth/{Protected,GuestOnly,AdminProtected,ManagerProtected,ChefProtected,PortalGuestOnly,AdminGuestOnly,ManagerGuestOnly,ChefGuestOnly}Route.jsx` | RB-1, DUP-1, DUP-2. |
| Dashboards | `src/features/{admin,chef,manager}/api/*DashboardApi.js`, `src/hooks/use{Admin,Chef,Manager}Dashboard.js`, `src/services/queryKeys.js` | DUP-3, API-4, stable `refetch` dependency. |
| Reservations | `CustomerReservationPage.jsx`, `CustomerReservationDetailsPage.jsx`, `ManagerReservationsPage.jsx` | Use `reservationRequests.js`. |
| Floors | `ManagerFloorsPage.jsx` | Uses `floorRequests.js`. |
| Bug fixes | `ManagerStaffPage.jsx` (RB-2), `CustomDatePicker.jsx` (RB-3), `ManagerRegisterPage.jsx` (RB-4, SEC-1), `AdminDocumentPreviewModal.jsx` (RB-7), `CustomerChangePasswordPage.jsx` (API-2), `HeroBanner.jsx` (RB-8), `AdminTransactionDetailsPage.jsx` (missing `key`) | |
| Dead code | `CustomerRestaurantDetailsPage.jsx` (DC-2), `CustomerWalletPage.jsx` (DC-3), `CustomerLoginPage.jsx`, `ManagerOrderDetailsPage.jsx`, `ManagerSpotOrderPage.jsx`, `ManagerOperatingHoursPage.jsx`, `OrdersPage.jsx`, `AdminLayout.jsx`, `ManagerLayout.jsx`, `CustomerHeader.jsx`, `CustomerRestaurantListingPage.jsx`, `AdminRequestsPage.jsx`, `AdminRestaurantsPage.jsx`, `AdminRestaurantDetailsPage.jsx` | Unused imports, setters and handlers (DC-1, DC-4). |
| Demo session | `CustomerLandingPage`, `CustomerProfilePage`, `CustomerReservationsPage`, `CustomerReservationDetailsPage`, `CustomerRestaurantDetailsPage`, `CustomerRestaurantListingPage` | Use `isDemoCustomerSession()`. |
| Lint-only | `ChefServiceHoursPage.jsx`, `ManagerChefWalletTransfers.jsx`, `ManagerLoginPage.jsx` (typographic apostrophes), `customerAi.js`, `managerAi.js` (justified `no-control-regex` disables), `useManagerAi.js` (`_unused`), `tests/*-preview.jsx` (unused `React` default import) | |
| Tooling | `eslint.config.js`, `package.json` | TL-1, TL-2. |
| Docs | `README.md` | Removed the stale `pages/` tree and "credentials: include" text; added scripts, requirements and links. |

Line count: 79 files, +1,857 / −1,006 (most additions are tests and docs; the
guards alone shrank by ~190 lines).

### Behaviour changes (intended)

* Manager/chef portals no longer sign users out on transient failures; a first
  check that fails for a non-auth reason shows "Unable to check your … account"
  with **Try again** instead of redirecting to the login page.
* Add Chef shows its error/success notices.
* Admin payment date filters allow past dates.
* Manager registration shows readable validation messages.
* Restaurant details pages make two fewer API requests.

## 5. Verification (run on this branch)

| Command | Result |
| --- | --- |
| `npm run lint` | exit 0 — **0 errors**, 128 warnings (listed in §6) |
| `npm test` (`node --test "src/**/*.test.js"`) | **264/264 pass** |
| `node --test $(git ls-files 'src/*.test.js')` | **264/264 pass** (new files registered with `git add -N`; without that it runs the 228 previously tracked tests, which also pass) |
| All 22 `npm run test:*` scripts | all exit 0, 0 failures |
| `npm run build` | pass; 1,515.8 kB JS (436.2 kB gzip), 781.2 kB CSS byte-identical to baseline |
| Browser smoke test (backend stopped) | manager/chef/admin/customer guards show retry screens; manager sign-in renders with the session-check warning; landing page renders |

Not verified: flows against a running backend (sign-in, booking, payments,
floor editing) in a browser. The request builders are verified against the
backend schemas by unit tests, and the pages that use them by lint and build.

## 6. Remaining lint warnings (documented)

* **96** `react-hooks/exhaustive-deps` warnings that only list `usePageState`
  setters. Those setters are memoised per page instance and never change, so
  adding them is harmless and omitting them is correct; the rule cannot know.
  Left as is rather than adding 96 suppressions.
* **23** other `exhaustive-deps` warnings: intentional "run once per id/open"
  effects (AdminDashboard, AdminRequests, OrdersPage, ManagerOperatingHours,
  ManagerRegister, Chef/ManagerProfile, CustomerReservation*, the AI hooks,
  `useCartOffer`, `PortalShell`, `NotificationToasts`, `AccountPreferences`
  which uses `scope` as a cache key, a preview fixture). Changing them risks
  request loops; fix each with a comment or `useEffectEvent`-style refactor
  when the page is next touched.
* **9** `react-refresh/only-export-components`: files exporting a hook or
  constant next to a component (dev hot-reload only). Split when touched.

## 7. Remaining technical debt and recommendations

1. **CSS de-duplication, then route splitting (PERF-2/3).** Diff the bundle
   before/after with the block comparison used in this audit; resolve the
   `.reservation-pagination` and `.profile-sidebar` conflicts first. Expected
   entry chunk: ~143 kB instead of 1.5 MB.
2. **Split the four largest pages** (`CustomerReservationPage`,
   `ManagerRegisterPage`, `ManagerReservationsPage`,
   `CustomerReservationDetailsPage`) along their steps/panels, moving logic into
   `src/lib` with tests, one page per PR.
3. **Server state:** move `useEffect` fetches to TanStack Query page by page,
   starting with read-only lists; that also removes most `exhaustive-deps`
   warnings.
4. **Owner decisions:** unknown-URL behaviour (RB-9); orphan modules (DC-5);
   whether the demo customer entry point should return.
5. **Formatting:** done (Prettier). Commit the formatting as its own commit,
   separate from the refactor, and run `npm run format:check` in CI.
6. **CI:** run `npm run check` on pull requests (none is configured in this
   repo).
7. **Accessibility pass:** keyboard and focus behaviour of `CustomDatePicker`,
   `CustomTimePicker`, `CustomGuestPicker` and dialogs; enable
   `react/button-has-type`.
8. **Types (optional):** JSDoc + `tsc --checkJs` on `src/lib` only.
9. **Backend coordination:** unused backend endpoints (API-6) and the
   `TableCreate` grid fields (required on create; the UI marks them required).
