# Authentication and route guards

The backend owns authentication. It sets an **HTTP-only, `SameSite=Lax`
session cookie** on sign-in; the frontend never sees, stores or sends a token
itself. Every request goes out with `withCredentials: true` (`requestJson`), and
authorization is enforced by the backend's role dependencies
(`current_customer`, `current_manager`, `current_chef`, `require_admin`).
**Frontend guards are UX only**: they decide what to render, not what a user may
access.

## Session endpoints

| Portal | Sign in | Session check | Sign out |
| --- | --- | --- | --- |
| Customer | `POST /api/auth/customer/login`, Google via `GET /api/auth/customer/google/login` | `GET /api/customer/me` | `POST /api/auth/logout` |
| Manager | `POST /api/auth/manager/login` | `GET /api/auth/manager/me` | `POST /api/auth/manager/logout` |
| Chef | `POST /api/auth/chef/login` | `GET /api/chef/me` | `POST /api/auth/chef/logout` |
| Admin | `POST /api/auth/admin/login` | `GET /api/auth/admin/me` | `POST /api/auth/admin/logout` |

A successful call to any `/api/auth/.../logout` path clears the TanStack Query
cache (`requestJson`), so the next account cannot see the previous one's data.

## Guards (`src/components/auth/`)

| Guard | Wraps | Behaviour |
| --- | --- | --- |
| `ProtectedRoute` | customer pages | Checks `/api/customer/me` (coalesced across simultaneous mounts), stores the user in Redux `customerSession`. 401/403 → `/customer/login` with `state.from`; other failures → error + **Try again**. |
| `GuestOnlyRoute` | customer login/register | Signed-in customers go to `/customer`. |
| `ManagerProtectedRoute` | manager portal (layout route) | Checks on entry and every 50 s. Provides `managerId` via `Outlet` context. |
| `ChefProtectedRoute` | chef portal (layout route) | Checks on entry and every 50 s; forces `/chef/change-password` while `must_change_password` is set. Provides `chef`, `refreshChef`, `updateChefProfile` via `Outlet` context. |
| `AdminProtectedRoute` | admin portal (layout route) | Re-checks on every navigation. Provides `AdminSessionContext`. |
| `AdminGuestOnlyRoute`, `ManagerGuestOnlyRoute`, `ChefGuestOnlyRoute` | portal sign-in pages | Thin wrappers over `PortalGuestOnlyRoute`. |

All checks use a 5 s timeout (`SESSION_CHECK_TIMEOUT_MS`) and the shared
`SessionCheckScreen` for the loading and error states.

### Failure handling (`src/lib/sessionGuard.js`)

`resolveSessionCheckFailure(error, { hasSession })` decides what a protected
guard does when a check fails:

| Failure | Already signed in | First check |
| --- | --- | --- |
| 401 or 403 | sign out → portal login with a notice | redirect to portal login |
| 403 whose detail mentions suspension | sign out with "Your restaurant has been suspended…" | same |
| Network error, timeout, 5xx | **keep the session**, retry at the next interval | error screen with **Try again** |

Before this rule, a single timeout or 5xx during the manager/chef 50 s
re-check signed the user out. The customer and admin guards already
distinguished 401/403 from other failures; all four now share one rule.

Guest-only pages treat **only 401** as "nobody is signed in". Any other failure
still renders the sign-in page and passes `sessionError` and
`retrySessionCheck` props so it can offer a retry.

### Verified-account hand-off

When a staff sign-in page (or its guest-only guard) has just verified the
cookie, it navigates with the account in `location.state` (`verifiedManager`,
`verifiedChef`, `verifiedAdmin`). The protected guard uses that account for its
first render instead of repeating the identical `/me` request, then resumes
its normal checks.

## Adding a protected page

1. Add the route inside the matching portal block in `src/App.jsx`
   (customer pages: wrap the element in `<ProtectedRoute>`; staff pages: nest
   under the portal's guard layout route).
2. Run `npm run test:auth`. `routeGuards.test.js` fails if a portal page is
   outside its guard, behind another portal's guard, or if a new public page
   was not added to its `PUBLIC` list deliberately.

## Development-only demo customer

`isDemoCustomerSession()` (`src/lib/demoSession.js`) lets customer pages render
with a local demo identity when `sessionStorage` holds the demo flag. It is
gated by `import.meta.env.DEV`, so production builds drop it. The sign-in page
no longer shows an entry point for it. The unused `DevQuickLogin` component was
removed in the December 2026 cleanup (see `FRONTEND_CLEANUP_REPORT.md`).

## Google sign-in

`GoogleSignInButton` opens the backend's `/api/auth/customer/google/login` in a
popup. Google redirects to `/api/auth/customer/google/callback` **on the
frontend origin** (served by the Vite proxy locally, or by the deployment's
`/api` routing), so the session cookie stays first-party. Client ID and secret
live only in the backend environment.
