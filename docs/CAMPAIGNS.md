# Promotional campaigns (frontend)

Backend contract and business rules: `../DineBookBackend/docs/campaigns.md`.

## Where it shows

| Place | Component | Data |
| --- | --- | --- |
| Customer landing (`/customer`) | `CampaignOffersSection` — hero for the leading live campaign, up to 3 cards, "Show all", details dialog | `GET /api/customer/campaigns` |
| Booking checkout | `CampaignBookingOffer` — offer chips + code field; `?campaign=<id>` pre-selects one | `GET …?status=ACTIVE&restaurant_id=`, `POST /api/customer/campaigns/quote` |
| Admin (`/admin/campaigns`) and manager (`/manager/campaigns`) | `CampaignManager` + `CampaignForm` (shared; `scope` prop) | `/api/admin/campaigns`, `/api/manager/campaigns` |

Nothing renders on the landing page when there are no live or upcoming campaigns.

## Countdown design

* **Server time is the reference.** `getCampaigns` measures
  `clockOffsetMs = server_time + RTT/2 − Date.now()` on the same request
  (`estimateClockOffset`). Countdowns use `Date.now() + clockOffsetMs`, never the
  raw device clock, and the API decides what is active.
* **Absolute instants, no accumulation.** Each render computes
  `expires_at − serverNow` (`campaignCountdown`), clamped at zero, so refreshes,
  throttled or resumed tabs and late ticks always show the right value.
* **One timer per page.** `campaignClock` is a shared, self-rescheduling timeout
  aligned to the next whole second. It starts with the first subscriber, stops
  with the last (no leaks), pauses while the tab is hidden and notifies at once
  when it becomes visible. Components read it via `useServerNow`
  (`useSyncExternalStore`).
* **No per-second requests.** The list is fetched once, then on window focus,
  on reconnect, every 5 minutes, and ~1.5 s after a card crosses a boundary
  (upcoming → live, live → ended) to re-sync statuses with the server.
* **Phases:** upcoming (dashed card, "Starts in"), live (countdown, CTA), ended
  (greyed, "Offer ended", code hidden, no CTA).
* **Accessibility:** `role="timer"` with a minute-grained `aria-label` (seconds
  are not announced), native `<dialog>` for details and the form (focus trap,
  Escape), visible focus rings, `tabular-nums` digits, reduced-motion support.

Admin/manager times are entered as India Standard Time wall-clock values and sent
with an explicit `+05:30` offset (`wallTimeToIso`); the API stores UTC.

## Tests

`npm run test:campaigns` — countdown maths and phases, the shared clock (single
timer, cleanup, drift, hidden/visible), request builders and IST conversion,
SSR renders against `tests/fixtures/campaigns.json` (a captured API response),
API offset/failure handling, and the fee line items with a campaign discount.
