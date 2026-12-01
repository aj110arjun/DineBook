# Development setup

## Requirements

* **Node.js 22.12 or newer.** Vite 8 needs `^20.19.0 || >=22.12.0`, and
  `npm test` passes a glob to `node --test`, which needs Node 22.
* npm 9+ (the repository ships a `package-lock.json`).
* The backend from `../DineBookBackend` running locally (default
  `http://127.0.0.1:8000`) for anything beyond static pages.

## First run

```bash
npm ci
cp .env.example .env.local   # optional: only to override defaults
npm run dev                  # http://localhost:5173
```

Vite proxies `/api` to `DEV_API_PROXY_TARGET` (default
`http://127.0.0.1:8000`), so API calls and the session cookie stay same-origin.
Restart Vite after editing `.env.local`.

## Environment variables

Only variables prefixed `VITE_` reach the browser, and they are **public**:
they are embedded in the built JavaScript. Never put secrets in them. Google
OAuth, Razorpay and database credentials belong in the backend environment.
`.env.example` lists every supported name; do not commit `.env*` files with
real values.

| Variable | Used by | Default | Purpose |
| --- | --- | --- | --- |
| `VITE_API_URL` | `src/lib/authApi.js` | empty (same origin) | Origin of a separately hosted API, without a trailing slash. That backend must list the frontend origin in `FRONTEND_URL`/`FRONTEND_PUBLIC_URL` for credentialed CORS. |
| `DEV_API_PROXY_TARGET` | `vite.config.js` (dev server only) | `http://127.0.0.1:8000` | Where the dev proxy forwards `/api`. Not part of production builds. |
| `VITE_GEOCODING_BASE_URL` | `src/lib/serviceConfig.js` | `https://photon.komoot.io` | Photon-compatible address search and reverse geocoding. |
| `VITE_POSTAL_API_BASE_URL` | `src/lib/serviceConfig.js` | `https://api.postalpincode.in` | India PIN-code lookup on manager registration. |
| `VITE_MAP_TILE_URL` | `src/lib/serviceConfig.js` | OpenStreetMap tiles | Leaflet tile URL template. |
| `VITE_MAP_TILE_ATTRIBUTION` | `src/lib/serviceConfig.js` | OpenStreetMap attribution | Must match the tile provider's terms. |

`VITE_*` values are read at build time: change them in the hosting provider
(Vercel project settings for production) and rebuild.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server on `0.0.0.0:5173` with the `/api` proxy. |
| `npm run build` | Production build into `dist/`. |
| `npm run preview` | Serves `dist/` locally. |
| `npm run format` / `npm run format:check` | Prettier write / verify. |
| `npm run lint` / `npm run lint:fix` | ESLint 9 flat config over `src/` and `tests/`. Fails on errors; warnings are listed in `docs/CODE_QUALITY_AUDIT.md`. |
| `npm test` | Every `src/**/*.test.js` file. |
| `npm run test:auth` | API client, session-guard rules, route-guard coverage of `App.jsx`, customer session, password change. |
| `npm run test:api` | API client and dashboard request/key contracts. |
| `npm run test:reservations` | Availability/create/cancel/status request contracts, pricing, preorder menu, cart offers. |
| `npm run test:floors` | Floor/zone/table request contracts and floor layout rendering. |
| `npm run test:dashboard` | Manager dashboard logic, endpoint regression, render test, dashboard query keys. |
| `npm run test:state`, `test:lint-guards`, `test:*` | Focused suites; see `package.json`. |
| `npm run check` | `lint`, `format:check`, `test` and `build` in sequence — run before opening a PR. |

Render tests (`*.render.test.js`) build pages with Vite and write a temporary
bundle under `node_modules/.…`, which they delete afterwards.

## Visual previews

`tests/*-preview.html` pages render individual screens against synthetic data
with network access blocked. With `npm run dev` running, open for example
`http://localhost:5173/tests/manager-ai-preview.html`.

## Editor settings

`.editorconfig` sets UTF-8, LF, 2-space indentation and a final newline.
Prettier 3 formats all code, CSS, JSON and HTML (`.prettierrc.json`: Prettier's
defaults written out — 80 columns, double quotes, semicolons, trailing commas).
Markdown, build output and the lockfile are excluded (`.prettierignore`).

```bash
npm run format        # rewrite files
npm run format:check  # verify; part of npm run check
```

Prettier and ESLint do not overlap: the ESLint config has no stylistic rules.

## Sharing a dev server

To expose the dev server over ngrok, tunnel port 5173. `vite.config.js`
already accepts `*.ngrok-free.dev` hosts and forwards the right
`x-forwarded-*` headers. Set the backend's `FRONTEND_PUBLIC_URL` to the tunnel
origin so CORS and email links match.
