# Coding standards

These standards describe how to write new code and how to improve existing
code **incrementally** in this repository. They fit the current architecture
(React 18, plain JSX, Vite, TanStack Query, Redux Toolkit, Tailwind + per-page
CSS). They are not a mandate to rewrite working pages; apply them to the code
you touch.

## Language and files

* Plain JavaScript/JSX ES modules. No TypeScript files (see "Types" below).
* Components: function components, `PascalCase.jsx`, default export.
  Helpers and hooks: `camelCase.js`. Hooks start with `use`.
* Import with explicit extensions (`./thing.js`, `./Thing.jsx`).
* A `.jsx` file exports components only. Shared constants, contexts' hooks and
  helpers go in a sibling `.js` file (the `react-refresh/only-export-components`
  warning flags violations).
* Keep a page focused on rendering and orchestration. Move business rules,
  formatting, validation and request construction to `src/lib/*.js` as pure
  functions with tests. New code should not grow the 1,000+-line pages; extract
  instead.

## API access

* Call the backend only through `requestJson(path, options)` or
  `requestBlob(path, options)` from `src/lib/authApi.js`. Do not import
  `axios` in pages for backend calls.
* Pass `body` as a plain object (or `FormData` for uploads); `requestJson`
  serialises it. Do not `JSON.stringify` new bodies (existing calls that do are
  equivalent and can be converted when touched).
* Pass a `fallbackMessage` that describes the failed action in user terms.
  Without one, an error without a backend `detail` has an empty `message` so
  the caller's `error.message || "…"` wording applies.
* Branch on `error.status`, `isAuthError(error)`, `isAbortError(error)` or
  `error.detail?.code`; never parse `error.message`.
* Build paths and bodies in a request builder when the endpoint matters to a
  critical flow (`src/lib/reservationRequests.js`, `src/lib/floorRequests.js`),
  and test the builder against the backend schema. Encode path segments with
  `encodeURIComponent`.
* Cancel in-flight requests on unmount or input change with an
  `AbortController` (`signal` option) and ignore `isAbortError` failures.

## Server and client state

* New server data: TanStack Query hooks with keys from
  `src/services/queryKeys.js` (feature `*Keys` objects wrap it). Pass the query
  function's `signal` to `requestJson`.
* Notifications stay on RTK Query (`notificationsApi`) until there is a reason
  to consolidate.
* Page-local UI state: `useState`, or `usePageState` where the page already
  uses it. `usePageState` setters are stable; listing them in hook dependency
  arrays is harmless.
* Global client state belongs in a Redux slice only if several unrelated
  components need it (today: customer session, notification toasts).
* Never store tokens or secrets in `localStorage`/`sessionStorage`. Browser
  storage is for preferences (theme, saved restaurants) and the dev-only demo
  flag.

## Auth and routing

* Every portal page is a route inside its portal's guard in `src/App.jsx`;
  `npm run test:auth` enforces this. Public pages must be added to the
  `PUBLIC` list in `routeGuards.test.js` deliberately.
* Session-check failures follow `resolveSessionCheckFailure`: 401/403 sign the
  user out; transient failures never do.
* Frontend checks are UX only. Do not hide authorization logic in the client.

## Errors, loading and feedback

* Loading: `LoadingState`/`Skeleton`/`DashboardSkeleton`; full-page session
  checks: `SessionCheckScreen`.
* Errors: show `error.message`; render it with `Notice` or `role="alert"`.
  Every message set in state must be rendered somewhere.
* Destructive actions: `ConfirmActionDialog` or `confirmDialog()`.
* Do not `console.log` API responses or personal data. `console.error` is
  acceptable for unexpected failures in error boundaries.

## React

* Effects list their real dependencies. Where an effect intentionally runs on
  a subset (for example "load once per id"), say why in a comment and use
  `// eslint-disable-next-line react-hooks/exhaustive-deps` on that line only.
* Lists render with stable `key`s from data ids, not indexes, when items can be
  reordered or removed.
* Use React's camelCase DOM props (`fetchPriority`, not `fetchpriority`).

## Accessibility

* Every `<img>` has `alt` (empty for decorative images).
* Icon-only buttons have `aria-label`; buttons have an explicit `type`.
* Interactive elements are `<button>`/`<a>`, not clickable `<div>`s.
* Live status text uses `aria-live="polite"`; errors use `role="alert"`.
* Dialogs label themselves (`aria-label` or `aria-labelledby`) and return focus.

## Styling

* Use design tokens from `design-system.css` (`var(--color-…)`) for colours and
  Tailwind utilities for layout. Add page-specific rules in that page's CSS
  file, scoped under the page's root class.
* Do not redefine a selector that already exists in another stylesheet; the
  bundle is order-sensitive (see `docs/ARCHITECTURE.md`). Prefer a new,
  page-scoped class.
* Support both themes: check `[data-theme="dark"]` when adding colours.

## Security

* Only `VITE_*` variables reach the browser and they are public.
* No `dangerouslySetInnerHTML` with API or AI content. Validate URLs from the
  API before using them as links (`safeSupportHref`, `customerAi.js`).
* External links opened in a new tab use `rel="noopener noreferrer"`.

## Types

TypeScript is not adopted. If types become desirable, the safe incremental path
is JSDoc annotations on `src/lib` modules checked with `tsc --checkJs --noEmit`
in CI, without renaming files or changing the build. Do not add `.ts` files
without the owner's agreement.

## Tests and tooling

* Add a `node --test` file next to new `src/lib` logic. Name render tests
  `*.render.test.js`.
* Before a PR: `npm run check` (lint with zero errors, formatting, all tests,
  build).
* Formatting is Prettier's job: run `npm run format` and don't hand-align
  code. Tests must not depend on source layout (for example, strip imports
  with a multi-line-aware pattern).
