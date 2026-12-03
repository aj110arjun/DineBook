# Table selection, holds and checkout timer

Backend rules: `DineBookBackend/docs/engineering/RESERVATIONS.md`.

## Floor plan (`src/components/TableFloorPicker.jsx`)

* States drawn: available, selected, **held** (another guest is paying; frees
  up if their hold lapses), reserved, occupied, maintenance, inactive, empty
  space (`src/lib/floorMatrix.js`).
* Recommendations come from the availability API and now show the server's
  `reasons` ("One table seats everyone…", "Exact fit…", "Best match…").
* When a hand-picked selection is still short of seats, "Free tables near
  your selection" lists the closest free tables on the same floor
  (`src/lib/floorSpatial.js`: Manhattan distance; tables that finish the
  booking first, then nearest, then least waste). Advisory only — nothing is
  auto-selected and tables are not described as joined.

## Hold and countdown

* `POST /api/customer/reservations` with Razorpay creates a server-side hold
  (`hold_expires_at`, default 10 minutes). Each booking attempt sends an
  `Idempotency-Key` (`newBookingRequestKey`), so a double click or a retry
  after a network error never creates a second booking.
* `src/lib/reservationHold.js` derives the remaining time from the server's
  `hold_expires_at` and a clock offset estimated from `server_now`
  (`holdClockOffset`); a wrong device clock, a refresh or a background tab
  cannot extend or reset it. `HoldCountdown` shares the page's one-second
  `campaignClock` (pauses while hidden, catches up on return).
* `HoldCheckoutPanel` (booking result step and reservation details page):
  countdown, **Pay now** (`POST …/payment/checkout` reopens the same Razorpay
  order) and **Release tables** (`POST …/cancel`). Pay is disabled in the
  last 15 s and after expiry; the server enforces the same rule.
* Closing the Razorpay sheet no longer cancels the booking: the tables stay
  held until the timer ends. A *failed* payment still cancels (backend
  `payment.failed` policy).
* The active hold id is kept in `sessionStorage` (`dinebook.activeHold`, ids
  only) so a refresh of the booking page restores the checkout and countdown.
* On expiry the page re-reads the booking once (a webhook may have confirmed
  it at the last second), then shows "Tables released" and refreshes
  availability. `HoldCountdown` reports each hold's expiry only once, even
  if the panel remounts.

## Tests

`npm run test:reservations` (hold maths, storage, request builders, panel
render) and `npm run test:floors` (spatial suggestions, held state, picker render).
