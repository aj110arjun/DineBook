# DineBook Frontend

React 18 + Vite app for the DineBook customer, manager, chef and admin portals. Uses React Router, TanStack Query, Redux Toolkit and Tailwind. API calls send the backend's HttpOnly session cookie.

## Requirements

- Node.js 22.12+
- The API in [`../DineBookBackend`](../DineBookBackend)

## Run locally

```bash
npm ci
npm run dev   # http://localhost:5173, proxies /api to http://127.0.0.1:8000
```

Copy `.env.example` to `.env.local` to override settings. `VITE_*` values are public — never put secrets in them.

## Scripts

```bash
npm run build   # production bundle in dist/
npm run lint    # ESLint
npm test        # all src/**/*.test.js
npm run check   # lint + format + test + build (run before a PR)
```

## Portals

| Portal | Base route |
| --- | --- |
| Customer | `/customer` |
| Manager | `/manager` |
| Chef | `/chef` |
| Admin | `/admin` |

Routes are defined in `src/App.jsx`.

## Deployment

Deployed on Vercel. `vercel.json` provides the SPA fallback; set `VITE_API_URL` in the Vercel project.

## Docs

- [Development](docs/DEVELOPMENT.md) — setup, env vars, all scripts, ngrok, Google sign-in
- [Architecture](docs/ARCHITECTURE.md) — source layout, data flow, state
- [Auth flow](docs/AUTH_FLOW.md) — session cookie, route guards
- [Coding standards](docs/CODING_STANDARDS.md)
- Feature notes in [`docs/`](docs/)
