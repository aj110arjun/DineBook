/**
 * Request builders for the reservation endpoints in
 * DineBookBackend/app/routers/restaurants/reservations.py. They are pure so the
 * API contract (paths, query names, body fields, limits) is unit-tested without
 * rendering the multi-thousand-line booking pages.
 */

// Mirrors the FastAPI Query/Field limits on availability and ReservationCreate.
export const MIN_DURATION_MINUTES = 30;
/** Longest allowed reservation duration, in minutes. */
export const MAX_DURATION_MINUTES = 720;
/** Statuses a manager can set on a reservation. */
export const MANAGER_RESERVATION_STATUSES = [
  "SEATED",
  "COMPLETED",
  "NO_SHOW",
  "REJECTED",
];
/** Actions a manager can take on a reservation. */
export const MANAGER_RESERVATION_ACTIONS = [
  "cancel",
  "confirm-payment",
  "confirm-preorder-payment",
];

const CUSTOMER_RESERVATIONS = "/api/customer/reservations";
const MANAGER_RESERVATIONS = "/api/manager/reservations";

function inRange(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function idSegment(id) {
  if (id === undefined || id === null || id === "")
    throw new Error("A reservation ID is required.");
  return encodeURIComponent(String(id));
}

function trimmedOrNull(value) {
  const text = String(value ?? "").trim();
  return text || null;
}

/** The booking page only offers stays the backend accepts (30–720 minutes). */
export function isValidDuration(durationMinutes) {
  return inRange(
    Number(durationMinutes),
    MIN_DURATION_MINUTES,
    MAX_DURATION_MINUTES,
  );
}

/**
 * Query string for GET /api/customer/reservations/availability, or "" while
 * the selection is incomplete (no request is made). Guest counts are passed
 * through so an out-of-range count surfaces the backend's validation message.
 */
export function availabilityQuery({
  restaurantId,
  date,
  time,
  guests,
  durationMinutes,
}) {
  if (!restaurantId || !date || !time || !isValidDuration(durationMinutes))
    return "";
  return new URLSearchParams({
    restaurant_id: restaurantId,
    reservation_date: date,
    start_time: time,
    number_of_guests: String(guests),
    duration_minutes: String(durationMinutes),
  }).toString();
}

/** API path for reservation availability. */
export function availabilityPath(query) {
  return `${CUSTOMER_RESERVATIONS}/availability?${query}`;
}

/** Body for POST /api/customer/reservations (ReservationCreate). */
export function createReservationPayload({
  restaurantId,
  date,
  time,
  durationMinutes,
  quotedFee,
  guests,
  tableIds,
  fulfillmentType,
  paymentMethod,
  preorderPaymentMethod,
  preorderItems,
  preorderNote,
  offerCode,
  offerValid,
  allocationMode = "TABLES",
}) {
  const preorder = fulfillmentType === "PREORDER";
  const body = {
    restaurant_id: restaurantId,
    reservation_date: date,
    start_time: time,
    duration_minutes: Number(durationMinutes),
    expected_fee_amount: quotedFee,
    number_of_guests: guests,
    table_ids: tableIds,
    fulfillment_type: fulfillmentType,
    payment_method: paymentMethod,
    preorder_payment_method: preorder ? preorderPaymentMethod : null,
    preorder_items: preorder ? preorderItems : [],
    special_request: preorder ? trimmedOrNull(preorderNote) : null,
    offer_code: preorder && offerValid ? offerCode : null,
  };
  // AUTO: the restaurant's allocation engine chooses the seating (Table
  // Confirmed when a table fits, otherwise Flexi Seating); no tables are sent.
  if (allocationMode === "AUTO") {
    delete body.table_ids;
    body.allocation_mode = "AUTO";
  }
  return body;
}

/** Request for a customer to cancel a reservation. */
export function customerCancelReservationRequest(reservationId) {
  return {
    path: `${CUSTOMER_RESERVATIONS}/${idSegment(reservationId)}/cancel`,
    options: { method: "POST" },
  };
}

/** POST /api/manager/reservations/{id}/{action}; only `cancel` carries a reason. */
export function managerReservationActionRequest(
  reservationId,
  action,
  reason = "",
) {
  if (!MANAGER_RESERVATION_ACTIONS.includes(action))
    throw new Error(`Unsupported reservation action: ${action}`);
  return {
    path: `${MANAGER_RESERVATIONS}/${idSegment(reservationId)}/${action}`,
    options: {
      method: "POST",
      ...(action === "cancel"
        ? { body: { reason: trimmedOrNull(reason) } }
        : {}),
    },
  };
}

/** PATCH /api/manager/reservations/{id}/status (ManagerReservationStatus). */
export function managerReservationStatusRequest(
  reservationId,
  status,
  reason = "",
) {
  if (!MANAGER_RESERVATION_STATUSES.includes(status))
    throw new Error(`Unsupported reservation status: ${status}`);
  return {
    path: `${MANAGER_RESERVATIONS}/${idSegment(reservationId)}/status`,
    options: {
      method: "PATCH",
      body: { status, reason: trimmedOrNull(reason) },
    },
  };
}

/** User-facing summary of a manager cancellation response. */
export function cancellationNotice(result) {
  const refund = Number(result?.wallet_refund || 0);
  return refund > 0
    ? `Reservation cancelled. ₹${refund.toFixed(2)} refunded to the customer’s wallet.`
    : "Reservation cancelled.";
}

/** GET: server-timed status of the caller's table hold (countdown refresh). */
export function holdStatusPath(reservationId) {
  return `${CUSTOMER_RESERVATIONS}/${idSegment(reservationId)}/hold`;
}

/** POST: reopen Razorpay checkout for a still-active hold (same order, same amount). */
export function resumeCheckoutRequest(reservationId) {
  return {
    path: `${CUSTOMER_RESERVATIONS}/${idSegment(reservationId)}/payment/checkout`,
    options: { method: "POST" },
  };
}

/** Headers for POST /api/customer/reservations: one Idempotency-Key per booking attempt. */
export function bookingRequestHeaders(requestKey) {
  return requestKey ? { "Idempotency-Key": requestKey } : {};
}
