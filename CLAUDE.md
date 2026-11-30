# DineBook Frontend — Claude Code guide

React single-page app for four portals — customer, manager, chef and platform admin — talking to the FastAPI backend in the sibling repo `../DineBookBackend`.

## Stack
- React 18, React Router 6, Vite 8, **plain JavaScript/JSX** (no TypeScript, no `tsconfig`; don't add `.ts` files unless asked)
- Server state: TanStack Query v5 (`src/app/providers/QueryProvider.jsx`, keys in `src/services/queryKeys.js`) plus RTK Query for notifications (`src/state/notificationsApi.js`)
- Client state: Redux Toolkit (`src/state/store.js`: `pages`, `customerSession`, `notificationToasts`)
- HTTP: axios via `requestJson` in `src/lib/authApi.js`
- Styling: per-page/component CSS in `src/assets/css/` + Tailwind 3 (`tailwind.config.js`); design tokens in `design-system.css`
- Icons: `lucide-react`; maps: Leaflet; QR: `qrcode` / `jsqr`

## Commands
```bash
npm run dev          # Vite on :5173, proxies /api -> DEV_API_PROXY_TARGET or http://127.0.0.1:8000
npm run build
npm run lint         # ESLint 9 flat config (eslint.config.js)
npm run test:ui      # plus test:dashboard, test:customer-ai, test:ledger, ... (see package.json)
```

## Layout
```
src/
  App.jsx                 # all routes; portal guards wrap protected pages
  main.jsx
  app/providers/          # AppProviders, QueryProvider
  features/<portal>/      # pages: admin, chef, customer, manager, shared (+ features/<portal>/api/*Api.js)
  components/             # auth guards/layouts, portal layouts, ui/, landing/, notifications/, forms/
  hooks/                  # useManagerDashboard, useCustomerAi, ...
  lib/                    # API helpers, domain logic (pricing, offers, dates) and *.test.js
  state/                  # Redux slices + RTK Query notificationsApi
  services/queryKeys.js
  data/                   # curated landing/demo content
tests/                    # *-preview.html/.jsx visual previews and fixtures/*.json
```
The README's "pages/" tree is out of date; pages live in `src/features/`.

## Conventions
- Components are function components in `PascalCase.jsx`, default-exported; helpers/hooks in `camelCase.js`. Import with explicit `.js`/`.jsx` extensions (ESM).
- Put business/format logic in `src/lib/*.js` (pure, testable) and keep pages focused on rendering.
- Each page/component with custom styling has a matching `src/assets/css/<Name>.css`.
- `react/prop-types` is off; contracts are covered by tests instead.
- Use `queryKeys` factories for TanStack Query keys — don't inline arrays.

## API conventions
- Always call the backend through `requestJson(path, { method, body, fallbackMessage })` from `src/lib/authApi.js`. It sends cookies (`withCredentials`), sets JSON headers (skips them for `FormData`), and turns FastAPI `detail` (string or validation list) into a user-facing `Error`.
- Paths are relative `/api/...`. `API_BASE` = `VITE_API_URL` (empty in dev → same-origin Vite proxy). A separately hosted backend must list the frontend origin in `FRONTEND_URL`/`FRONTEND_PUBLIC_URL`, or it rejects non-GET requests with 403.
- Realtime: `src/lib/useRealtimeEvents.js` consumes the backend SSE stream (`/api/events/stream`) and refreshes data on reconnect; REST remains the source of truth.

## Auth & authorization
- Auth is an HTTP-only cookie set by the backend; the frontend never reads or stores tokens. Don't put tokens in `localStorage`.
- Route guards: `ProtectedRoute` (customer), `ManagerProtectedRoute`, `ChefProtectedRoute`, `AdminProtectedRoute`, plus `*GuestOnlyRoute` for login pages (`src/components/auth/`). New protected pages must be wrapped in the matching guard in `App.jsx`.
- Google sign-in: `GoogleSignInButton` → backend `/api/auth/customer/google/login`; callback `/api/auth/customer/google/callback` on the frontend origin.
- `DevQuickLogin` renders only when `import.meta.env.DEV`; keep it out of production builds.
- Frontend guards are UX only — authorization is enforced by the backend.

## Error handling & UX
- Show `error.message` from `requestJson` (already user-friendly); use `fallbackMessage` for context-specific defaults.
- Use the shared `LoadingState`, `Skeleton`/`DashboardSkeleton`, `Notice` and `ConfirmActionDialog`/`confirmDialog` for loading, errors and destructive confirmations.

## Testing
- Node's built-in runner (`node --test`); tests sit next to code as `src/lib/*.test.js`/`src/state/*.test.js`.
- `*.render.test.js` files SSR-build a page with Vite and render it with `react-dom/server` against `tests/fixtures/*.json`.
- No E2E suite is configured; use the Playwright / Chrome DevTools MCP tools against `npm run dev` for browser checks.
- Before finishing a change: `npm run lint`, the relevant `npm run test:*`, and `npm run build`.

## Security rules
- Only `VITE_*` variables reach the browser — never put secrets in them. Google OAuth and Razorpay secrets stay in the backend `.env`.
- Never read, print or commit `.env`; `.env.example` lists variable names.
- Don't render untrusted HTML (`dangerouslySetInnerHTML`) from API/AI responses.

## Deployment
- Hosted on Vercel; `vercel.json` only rewrites all paths to `/index.html` (SPA fallback). The production API origin comes from `VITE_API_URL` set in the Vercel project.
- Do **not** deploy, promote or change Vercel project settings, and do not commit or push, without explicit approval from the owner.
