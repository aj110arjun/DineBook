/**
 * Temporary table holds (BookMyShow-style checkout timer).
 *
 * The backend owns the hold: `hold_expires_at` and `server_now` come from
 * every reservation / checkout / hold-status response
 * (DineBookBackend/app/routers/restaurants/reservations.py `hold_state`).
 * The countdown is always computed from those absolute server instants plus
 * a clock offset, so refreshing the page, switching tabs or a wrong device
 * clock can never extend or reset it. The server still rejects checkout and
 * payment on a lapsed hold; this module only drives the UI.
 */
import { estimateClockOffset } from "./campaignCountdown.js";

/** Matches CHECKOUT_MIN_REMAINING on the server: no new checkout this close to the end. */
export const CHECKOUT_MIN_REMAINING_MS = 15_000;
/** The timer turns to a warning in the last minute. */
export const HOLD_WARNING_MS = 60_000;

const ACTIVE_HOLD_KEY = "dinebook.activeHold";

function instant(value) {
  if (!value) return NaN;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : NaN;
}

/** Server-minus-device offset in ms for a response carrying `server_now`. */
export function holdClockOffset(
  response,
  requestStartedAt,
  responseReceivedAt,
) {
  if (!response?.server_now) return 0;
  return estimateClockOffset({
    serverTime: response.server_now,
    requestStartedAt,
    responseReceivedAt,
  });
}

/** Milliseconds left on a hold at the given server time (never negative; 0 when unknown). */
export function holdRemainingMs(holdExpiresAt, serverNowMs) {
  const expires = instant(holdExpiresAt);
  if (!Number.isFinite(expires) || !Number.isFinite(serverNowMs)) return 0;
  return Math.max(0, expires - serverNowMs);
}

/** "active" → "ending" (last minute) → "expired". */
export function holdPhase(remainingMs) {
  if (!(remainingMs > 0)) return "expired";
  return remainingMs <= HOLD_WARNING_MS ? "ending" : "active";
}

/** mm:ss, rounding *up* so the timer shows 00:00 only once the hold is over. */
export function formatHoldRemaining(remainingMs) {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/** Spoken form for screen readers, e.g. "8 minutes 5 seconds". */
export function holdRemainingSpeech(remainingMs) {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const parts = [];
  if (minutes) parts.push(`${minutes} minute${minutes === 1 ? "" : "s"}`);
  if (seconds || !minutes)
    parts.push(`${seconds} second${seconds === 1 ? "" : "s"}`);
  return parts.join(" ");
}

/** Whether a reservation still has an online payment that may be started now. */
export function canStartCheckout(reservation, serverNowMs) {
  if (!reservation) return false;
  if (reservation.status !== "PENDING_PAYMENT") return false;
  if (reservation.payment_method !== "RAZORPAY") return false;
  if (reservation.payment_status === "PAID") return false;
  return (
    holdRemainingMs(reservation.hold_expires_at, serverNowMs) >
    CHECKOUT_MIN_REMAINING_MS
  );
}

/** A fresh Idempotency-Key for one booking attempt (reused across retries of that attempt). */
export function newBookingRequestKey(cryptoRef = globalThis.crypto) {
  if (cryptoRef?.randomUUID) return `booking-${cryptoRef.randomUUID()}`;
  const random = Array.from({ length: 4 }, () =>
    Math.floor(Math.random() * 0xffffffff).toString(16),
  ).join("");
  return `booking-${Date.now().toString(16)}-${random}`;
}

/*
 * The active hold is remembered per tab (sessionStorage) so a refresh of the
 * booking page brings the checkout and its countdown back. Only ids are
 * stored; everything else is re-read from the server. Storage can be missing
 * or throw (private mode, embedded previews), so every access is guarded.
 */
function storage(storageRef) {
  try {
    return storageRef ?? globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** Remember the active reservation hold for a restaurant. */
export function rememberActiveHold(
  { reservationId, restaurantId },
  storageRef,
) {
  if (!reservationId || !restaurantId) return;
  try {
    storage(storageRef)?.setItem(
      ACTIVE_HOLD_KEY,
      JSON.stringify({
        reservationId: String(reservationId),
        restaurantId: String(restaurantId),
      }),
    );
  } catch {
    // Best effort: the reservation details page can still resume payment.
  }
}

/** Return the remembered active hold for a restaurant, if any. */
export function readActiveHold(restaurantId, storageRef) {
  try {
    const raw = storage(storageRef)?.getItem(ACTIVE_HOLD_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (!value?.reservationId) return null;
    if (restaurantId && String(value.restaurantId) !== String(restaurantId))
      return null;
    return value;
  } catch {
    return null;
  }
}

/** Forget the remembered active hold. */
export function forgetActiveHold(storageRef) {
  try {
    storage(storageRef)?.removeItem(ACTIVE_HOLD_KEY);
  } catch {
    // Nothing to clean up.
  }
}
