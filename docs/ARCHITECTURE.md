# Frontend architecture

DineBook's frontend is one React 18 single-page app serving four portals —
customer, manager, chef and platform admin — against the FastAPI backend in
`../DineBookBackend`. It is plain JavaScript/JSX built with Vite 8.

## Boot sequence

```text
index.html
└─ src/main.jsx            applies the saved theme, imports global CSS
   └─ AppProviders         Redux <Provider> → QueryProvider → BrowserRouter → AccountPreferencesProvider
      ├─ AppExperience     skip link, route announcements, page transitions
      └─ AppErrorBoundary  recovery screen for render errors
         ├─ App            every route (src/App.jsx)
         └─ ConfirmDialogHost  renders confirmDialog() requests
```

## Source layout

| Path | Responsibility |
| --- | --- |
| `src/App.jsx` | All routes. Each portal's pages sit behind that portal's guard (enforced by `src/lib/routeGuards.test.js`). |
| `src/app/queryClient.js` | The shared TanStack `QueryClient` and its retry policy. Plain JS so Node tests and `authApi.js` can import it. |
| `src/app/providers/` | `AppProviders` (composition root) and `QueryProvider` (client + dev-only devtools). |
| `src/features/<portal>/` | Route pages for `admin`, `chef`, `customer`, `manager` and `shared` (pages used by several portals, such as `OrdersPage` and `RevenueWalletPage`). |
| `src/features/<portal>/api/` | Typed-by-convention request functions and query keys for TanStack Query hooks. |
| `src/components/auth/` | Route guards, `SessionCheckScreen`, sign-in layouts and form fields. |
| `src/components/{manager,chef,admin}/` | Portal frames (`*Frame`, sidebars) and portal-specific widgets. |
| `src/components/ui/` | Shared shells (`CustomerShell`, `PortalShell`), `LoadingState`, skeletons, `PageTransition`. |
| `src/hooks/` | Data hooks (`useManagerDashboard`, `useChefDashboard`, `useAdminDashboard`, AI assistants). |
| `src/lib/` | Pure, tested logic: the API client, request builders, pricing, dates, validation, realtime. |
| `src/state/` | Redux Toolkit store: `pages`, `customerSession`, `notificationToasts`, plus RTK Query `notificationsApi`. |
| `src/services/queryKeys.js` | The single factory for TanStack Query keys. |
| `src/data/` | Curated landing-page content and the dev-only demo customer. |
| `src/assets/css/` | Global stylesheets (imported by `main.jsx`) and one stylesheet per page/component. |
| `tests/` | Browser-only visual previews (`*-preview.html/.jsx`, served by `npm run dev`) and JSON fixtures used by render tests. |

## Data flow

```text
page / hook
  ├─ request builder (src/lib/*Requests.js)   → { path, options }   pure, unit-tested
  └─ requestJson(path, options)  (src/lib/authApi.js)
        axios · withCredentials · JSON or FormData · FastAPI detail → Error(message, status, detail)
        └─ /api/...  → Vite dev proxy (dev) or VITE_API_URL (separately hosted API)
```

* **API client.** Every backend call goes through `requestJson` (JSON) or
  `requestBlob` (documents, exports). Both send the session cookie and throw an
  `Error` whose `message` is safe to display, `status` is the HTTP status and
  `detail` is the raw FastAPI detail (for coded errors such as
  `email_verification_required`). `isAuthError(error)` is true for 401/403 and
  `isAbortError(error)` for cancelled requests. The only direct `axios` calls
  left are to public, cookie-less services (Photon geocoding, India Post PIN
  lookup) and the ledger export in `managerLedger.js`.
* **Request builders.** `reservationRequests.js` and `floorRequests.js` turn
  form state into `{ path, options }` pairs that mirror the backend schemas
  (`ReservationCreate`, `ManagerReservationStatus`, `TableCreate`, …). Pages
  call `requestJson(request.path, request.options)`.
* **Server state.** Dashboards use TanStack Query (`src/hooks/use*Dashboard.js`)
  with keys from `queryKeys.dashboards`. Notifications use RTK Query
  (`notificationsApi`). Most other pages still fetch in `useEffect` and keep the
  result in page state (see below); migrating them to TanStack Query is
  recommended incrementally (`docs/CODE_QUALITY_AUDIT.md`).
* **Page state.** `usePageState(page, init)` (`src/state/usePageState.js`)
  stores a page's local state in the Redux `pages` slice under a per-instance
  scope and returns `[values, setters]`. Setters are stable for the life of the
  page (memoised on scope and store), which the hooks lint rule cannot see.
* **Realtime.** `useRealtimeEvents` shares one `EventSource` on
  `/api/events/stream` between subscribers, resumes from the last event id and
  asks pages to refetch on reconnect. REST remains the source of truth.
* **Preferences.** `AccountPreferencesProvider` loads the signed-in account's
  settings for the current portal (theme, date/time formatting) and signs the
  user out of that portal on a 401/403 from the settings endpoint.

## Styling

Tailwind 3 utilities plus hand-written CSS. `main.jsx` imports the global
sheets (`index.css`, `styles.css`, `design-system.css` tokens, layout and UX
layers, and four admin sheets); each page/component imports its own
`src/assets/css/<Name>.css`. All CSS is bundled into one file in import order,
and several global selectors are defined in more than one sheet, so **import
order is part of the visual contract**: reordering imports (including by
code-splitting routes) changes how duplicate rules merge. See the performance
section of the audit before introducing route-level splitting.

## Testing

Node's built-in runner. `src/**/*.test.js` covers pure logic; `*.render.test.js`
files SSR-build a page with Vite and render it with `react-dom/server` against
`tests/fixtures/*.json`; `routeGuards.test.js` parses `App.jsx`;
`customerPages.lint.test.js` runs ESLint's `no-undef` over customer pages.
See `docs/DEVELOPMENT.md` for commands.
