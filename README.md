# DineBook Frontend

Responsive React application for the DineBook customer, manager, chef and platform administrator portals. It is built with React 18, Vite 8, React Router 6, TanStack Query, Redux Toolkit, Tailwind CSS with per-page stylesheets, and Lucide icons. API requests go through an axios client that sends the backend's HttpOnly session cookie with every request (`withCredentials`).

## Documentation

| Document | Contents |
| --- | --- |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Setup, environment variables, scripts, visual previews |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Source layout, data flow, state, styling and testing architecture |
| [docs/AUTH_FLOW.md](docs/AUTH_FLOW.md) | Session cookie, portal guards, failure handling, adding protected pages |
| [docs/CODING_STANDARDS.md](docs/CODING_STANDARDS.md) | Conventions for new and refactored code |
| [docs/CODE_QUALITY_AUDIT.md](docs/CODE_QUALITY_AUDIT.md) | Latest audit findings, changes and remaining technical debt |
| `docs/*.md` (others) | Feature notes: AI assistants, ledgers, settings, floor zones, UX |

## Requirements

- Node.js 22.12 or newer (Vite 8 requires `^20.19.0 || >=22.12.0`; `npm test` uses Node 22's glob support)
- The DineBook API (`../DineBookBackend`) for account, restaurant, menu, reservation and floor data

## Run locally

```bash
npm ci
npm run dev
```

Vite prints the local URL (normally `http://localhost:5173`). Its `/api` proxy forwards requests to `DEV_API_PROXY_TARGET` (default `http://127.0.0.1:8000`), keeping API calls and the session cookie same-origin during development. To override configuration, copy `.env.example` to `.env.local`. All variables are described in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#environment-variables).

`VITE_*` values are public and embedded at build time; never put secrets in them. Keep Google OAuth secrets, Razorpay secrets and database credentials in the backend environment. The development proxy is not part of a production build: serve `/api` through your deployment or set `VITE_API_URL` before building.

## Scripts

```bash
npm run dev          # development server with the /api proxy
npm run build        # production bundle in dist/
npm run preview      # serve dist/
npm run lint         # ESLint (0 errors expected); lint:fix applies safe fixes
npm run format       # Prettier; format:check verifies
npm test             # every src/**/*.test.js
npm run test:auth    # API client, session guards, route-guard coverage
npm run check        # lint + format:check + test + build, run before a pull request
```

Focused suites (`test:reservations`, `test:floors`, `test:dashboard`, `test:api`, …) are listed in `package.json` and [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#scripts).

To share a development frontend over ngrok, expose the Vite port and set the backend's `FRONTEND_PUBLIC_URL` to the public frontend origin for CORS and email links.

## Portals and routes

| Portal | Main routes | Main features |
| --- | --- | --- |
| Customer | `/customer`, `/customer/restaurants`, `/customer/restaurants/:restaurantId/:section?`, `/customer/restaurants/:restaurantId/booking`, `/customer/profile/...` (reservations, orders, wallet, transactions), `/customer/saved-restaurants`, `/customer/settings`, sign-in/registration/recovery pages | Discovery, restaurant details and menus, table booking with preorders and offers, wallet and payments, reviews, AI support |
| Manager | `/manager/register`, `/manager/login`, `/manager/pending`, `/manager/dashboard`, `/manager/reservations`, `/manager/tables`, `/manager/menu`, `/manager/offers`, `/manager/payments`, `/manager/revenue`, `/manager/staff`, `/manager/operating-hours`, `/manager/spot-order`, `/manager/reviews`, profile and settings | Restaurant application, dashboard, reservations and desk orders, floors/zones/tables, menu, offers, payments and ledger, chef staff, AI assistant |
| Chef | `/chef/login`, `/chef/dashboard`, `/chef/orders`, `/chef/menu`, `/chef/service-hours`, `/chef/revenue`, `/chef/change-password`, profile and settings | Kitchen dashboard and order workflow, menu, wallet, first-login password change |
| Platform admin | `/admin/login`, `/admin/dashboard`, `/admin/requests`, `/admin/restaurants`, `/admin/offers`, `/admin/transactions`, `/admin/revenue`, `/admin/reviews`, profile and settings | Manager application review, restaurant oversight and suspension, offers, transactions, revenue, review moderation |

`src/App.jsx` is the source of truth for routes. Protected pages check the matching portal session before rendering (see [docs/AUTH_FLOW.md](docs/AUTH_FLOW.md)). `/` redirects to `/customer`; unknown paths redirect to `/customer/login`.

## API behavior

`src/lib/authApi.js` provides `requestJson` and `requestBlob`, which send the session cookie, encode JSON bodies (FormData passes through), and turn FastAPI `detail` responses into user-facing errors. In development, Vite proxies `/api` to the backend. Set `VITE_API_URL` only when the API is hosted at a separate origin; that backend must allow the frontend origin with credentialed CORS.

The customer discovery page and landing-page sections include curated presentation data in `src/data`. Account actions and restaurant, menu, floor, reservation, order, staff and administration data come from the API. Live updates arrive over the backend's server-sent event stream (`/api/events/stream`); REST remains the source of truth.

For customer Google sign-in, configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on the backend. Register the frontend-origin callback URL with the Google OAuth client: locally, `http://localhost:5173/api/auth/customer/google/callback`. In production, use the corresponding HTTPS frontend origin. The frontend `/api` proxy serves this callback so the session cookie stays same-origin. Google sign-in requests only basic identity information.

## Project structure

```text
src/
├── main.jsx                   # Theme bootstrap, global CSS, providers
├── App.jsx                    # All routes, grouped by portal and guard
├── app/
│   ├── queryClient.js         # Shared TanStack Query client
│   └── providers/             # AppProviders, QueryProvider
├── features/
│   ├── customer/              # Customer pages
│   ├── manager/               # Manager pages (+ api/)
│   ├── chef/                  # Chef pages (+ api/)
│   ├── admin/                 # Admin pages (+ api/)
│   └── shared/                # Pages shared by portals (orders, revenue wallet)
├── components/
│   ├── auth/                  # Route guards, SessionCheckScreen, sign-in layouts
│   ├── manager/ chef/ admin/  # Portal frames and widgets
│   ├── customer/ landing/     # Customer shell, landing sections, AI widget
│   ├── ui/                    # Shells, LoadingState, skeletons, transitions
│   └── notifications/ forms/ preferences/ profile/
├── hooks/                     # Dashboard and AI data hooks
├── lib/                       # API client, request builders, domain logic + tests
├── state/                     # Redux slices, usePageState, RTK Query notifications
├── services/queryKeys.js      # TanStack Query key factory
├── data/                      # Curated landing content, dev-only demo customer
└── assets/css/                # Global and per-page stylesheets
tests/                         # Browser-only visual previews and JSON fixtures
docs/                          # Architecture, auth, development, standards, audit, features
```

## Demo customer (development only)

`src/lib/demoSession.js` lets customer pages render with a local demo identity when the demo flag is set in `sessionStorage`. It never creates or authenticates a backend account and is removed from production builds. The sign-in page currently shows no button for it; see [docs/AUTH_FLOW.md](docs/AUTH_FLOW.md#development-only-demo-customer).

## Deployment

The app is deployed on Vercel. `vercel.json` rewrites every path to `index.html` (SPA fallback), and the production API origin comes from `VITE_API_URL` in the Vercel project settings.
