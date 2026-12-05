# Frontend–backend integration report

**Date:** 5 December 2026
**Frontend:** `DineBook/src` (local working tree)
**Backend:** `DineBookBackend/app/routers` (local working tree, read only)

## Method

- **Backend routes:** extracted from the router source with Python's `ast` module. Each `APIRouter(prefix=…)` was paired with its `@router.<method>("…")` decorators. Result: **302 routes** across 44 router files.
- **Frontend paths:** every `/api/...` string and template literal outside tests, with module-level path constants resolved (for example `PUBLIC_CAMPAIGNS`) and query strings dropped. Result: **182 distinct paths**.
- **Matching:** segment by segment, where a template value (`${id}`, `${role}`) and a route parameter (`{reservation_id}`) each match any single segment. Paths assembled by builder functions (`customerAiPath`, `managedCampaignPath`, `${basePath}/avatar`, `` `/api/${role}/wallet/topups` ``, the RTK Query notifications base, `managerAiJson("/status")`) were followed by hand.
- **Limits:** this is a static check of paths. HTTP methods were spot-checked on the calls that changed today, not proven for all 182 paths. Payload and response shapes were not compared field by field, and nothing was called against a running server.

## Findings

### Frontend calls to missing endpoints: none

All 182 frontend paths resolve to a backend route. No obsolete integrations remain after today's changes:
- The manager **Offers** page was replaced by **Coupons**.
- `/manager/offers` was removed.
- Automatic offers were removed from checkout and pre-orders.

### Contract changes made today, and why they are compatible

| Change | Compatibility |
| --- | --- |
| `GET /api/manager/orders/offers` accepts an optional `application_mode` (`COUPON` or `AUTOMATIC`). | Optional filter. Without it the response is unchanged. |
| `OfferInput.application_mode` defaults to `COUPON`, and `AUTOMATIC` is rejected with a 422. | The only client that creates or edits these records is the manager Coupons page, which sends coupons. Existing automatic rows are left in the database untouched. |
| `PATCH /api/manager/orders/offers/{id}?is_active=true` returns 409 for legacy automatic offers. | Prevents reactivating a record that no longer has any effect. |
| `GET /api/customer/orders/offers` returns coupons only. | Same response shape; legacy automatic rows are filtered out. |
| Cart and pre-order pricing without a code returns no discount. | Same response shape (`valid: false`, `discount_amount: 0`). |

### Backend routes not called by this frontend (kept)

Your brief says not to delete endpoints just because the frontend doesn't call them. Every one of these is kept.

**Called by external systems (required):**
- `POST /api/webhooks/razorpay`: Razorpay server-to-server callbacks.
- `GET /api/auth/customer/google/callback`: Google OAuth redirect target.

**Backend features with no UI yet (owner decision):**
- `POST /api/customer/bookings/{reference}/orders`: ordering from the booking-reference page.
- `GET /api/chef/reservations/upcoming`, `GET /api/chef/reservations/{id}/orders`, `GET /api/chef/floors`: chef reservation and floor views.
- `GET /api/chef/reviews`: its page (`ChefReviewsPage.jsx`) had no route and was deleted. The endpoint stays, so the page can be rebuilt or reattached later.
- `GET /api/customer/wallet/activity`, `GET /api/manager/wallet/transactions`, `POST /api/admin/wallet/credit`.
- `GET /api/admin/orders/offers/statistics`, `GET /api/admin/orders/offers/{offer_id}`, `GET /api/admin/orders/offer-redemptions/{redemption_id}`, `GET /api/manager/orders/offers/summary`.

**Possibly obsolete duplicates (check usage logs before any removal):**
- `GET`, `POST` `/api/manager/staff/members` and `DELETE /api/manager/staff/members/{member_id}`, alongside the `/api/manager/staff` routes the UI uses. Also `DELETE /api/manager/staff/{chef_id}`.
- `POST /api/manager/floors/tables` and `PATCH /api/manager/floors/tables/{table_id}`, alongside the `/api/manager/tables/{id}` routes the UI uses.

### Authentication and authorization

- Every call goes through `requestJson` or `requestBlob` (axios, `withCredentials: true`), except `managerLedger.js`, which also sends credentials, and the third-party geocoding and postal lookups, which correctly send no cookie.
- The SSE stream (`useRealtimeEvents`) connects to `${API_BASE}/api/events/stream` with credentials and refreshes over REST when it reconnects.
- Each portal calls only its own prefix (`/api/customer|manager|chef|admin`). Shared pages pick the prefix from a `role` or `scope` prop (settings, profile, wallet top-ups, booking lookup), which matches the per-portal routers.
- Frontend route guards are UX only. Authorization is enforced by the backend dependencies (`current_customer`, `current_manager` and so on).

### Error handling

`requestJson` turns every FastAPI `detail` form (a string, a validation list or `{code, message}`) into a user-facing `Error` with `status` and `detail`. Only 401 and 403 sign a user out. Today's cleanup also fixed the wallet top-up pages, which showed an empty message when the Razorpay script failed to load.

## Recommended follow-ups (not executed)

1. Check the backend access logs for the possibly obsolete staff and floor routes above. Remove them in the backend pass only if they are confirmed unused and a compatibility note is written.
2. Add a contract test in CI that compares the frontend paths with FastAPI's `app.routes`. The scripts used for this report do it statically and could be turned into that test.
3. If the legacy automatic-offer rows should go entirely, write a separate, reviewed migration that marks them inactive. Do not delete them: past orders reference them.
