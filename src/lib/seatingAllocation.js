/**
 * DineBook seating allocation: vocabulary, presentation helpers and request
 * builders for the allocation engine, Flexi Seating and the Table Queue
 * (DineBookBackend/app/services/seating_allocation.py, table_queue.py and
 * app/routers/restaurants/table_queue.py).
 *
 * Customer-facing names are restaurant terms only: "Table Confirmed",
 * "Flexi Seating", "Table Queue" and "Fully Booked".
 */

export const OUTCOMES = Object.freeze({
  TABLE_CONFIRMED: "TABLE_CONFIRMED",
  FLEXI_SEATING: "FLEXI_SEATING",
  TABLE_QUEUE: "TABLE_QUEUE",
  FULLY_BOOKED: "FULLY_BOOKED",
});

/** Display copy for each seating allocation outcome. */
export const OUTCOME_COPY = Object.freeze({
  TABLE_CONFIRMED: {
    label: "Table Confirmed",
    tone: "success",
    title: "A table is available",
    body: "Choose your table on the floor plan to confirm it.",
  },
  FLEXI_SEATING: {
    label: "Flexi Seating",
    tone: "info",
    title: "Flexi Seating available",
    body: "Your seat is guaranteed for this time. The restaurant assigns your exact table before or when you arrive.",
  },
  TABLE_QUEUE: {
    label: "Table Queue",
    tone: "warning",
    title: "No table free yet — join the Table Queue",
    body: "We'll offer you a table if one opens up for this time. Joining the queue does not guarantee a reservation and nothing is charged now.",
  },
  FULLY_BOOKED: {
    label: "Fully Booked",
    tone: "danger",
    title: "Fully booked",
    body: "Sorry! This restaurant is fully booked for your selected time. Please try another time slot.",
  },
});

/** The outcome block of an availability response, or null when the engine did not decide (closed, past date). */
export function allocationOutcome(availability) {
  const allocation = availability?.allocation;
  if (!allocation || !OUTCOMES[allocation.outcome]) return null;
  const copy = OUTCOME_COPY[allocation.outcome];
  return {
    ...copy,
    outcome: allocation.outcome,
    // The backend message is authoritative (it carries the exact policy wording).
    body: allocation.message || copy.body,
    flexi: allocation.flexi || null,
    queue: allocation.queue || null,
    suggestions: Array.isArray(allocation.suggestions)
      ? allocation.suggestions
      : [],
  };
}

/** Whether the booking page should show the outcome panel instead of the plain floor-plan flow. */
export function needsOutcomePanel(availability) {
  const outcome = allocationOutcome(availability);
  return Boolean(
    outcome &&
    !availability?.available &&
    outcome.outcome !== OUTCOMES.TABLE_CONFIRMED,
  );
}

/**
 * The checkout "selected table" stand-in for a Flexi Seating booking: no table
 * numbers are shown (the restaurant assigns them) and the fee is the quote the
 * backend priced from the provisional tables.
 */
export function flexiSelection(outcome, guests) {
  const flexi = outcome?.flexi;
  if (!flexi) return null;
  return {
    table_ids: [],
    table_number: "Assigned by the restaurant",
    floor_name: "Flexi Seating",
    capacity: Number(guests) || flexi.guaranteed_guests || 0,
    base_fee_amount: Number(flexi.base_fee_amount || 0),
    extra_hour_rate: Number(flexi.extra_hour_rate || 0),
    extra_hours: Number(flexi.extra_hours || 0),
    extra_fee_amount: Number(flexi.extra_fee_amount || 0),
    fee_amount: Number(flexi.fee_amount || 0),
    reservation_fee: Number(flexi.base_fee_amount || 0),
    flexi: true,
  };
}

/** Allocation badge for a reservation payload (Table Confirmed / Flexi Seating). */
export function allocationBadge(reservation) {
  if (!reservation) return null;
  const flexi = reservation.allocation_type === "FLEXI";
  if (!flexi) return { label: "Table Confirmed", tone: "success" };
  return reservation.seating_status === "ASSIGNED"
    ? { label: "Flexi Seating · table assigned", tone: "info" }
    : { label: "Flexi Seating · table to be assigned", tone: "info" };
}

/** Summarize a reservation's flexi seating allocation. */
export function seatingSummary(reservation) {
  if (reservation?.allocation_type !== "FLEXI") return null;
  return reservation.seating_status === "ASSIGNED"
    ? "The restaurant has assigned your table."
    : "Your seat is guaranteed. The restaurant will assign your exact table before or when you arrive.";
}

// --------------------------------------------------------------------------- Table Queue

export const QUEUE_STATUS = Object.freeze({
  WAITING: { label: "Waiting in Table Queue", tone: "warning" },
  OFFERED: { label: "Table offered — respond now", tone: "info" },
  ACCEPTED: { label: "Booked from the Table Queue", tone: "success" },
  DECLINED: { label: "Offer declined", tone: "neutral" },
  EXPIRED: { label: "Expired", tone: "neutral" },
  WITHDRAWN: { label: "Left the queue", tone: "neutral" },
  REMOVED: { label: "Removed by the restaurant", tone: "danger" },
});

/** Return the label and tone for a queue entry status. */
export function queueStatus(entry) {
  return (
    QUEUE_STATUS[entry?.status] || {
      label: entry?.status || "",
      tone: "neutral",
    }
  );
}

/** Return true when a queue entry is waiting or has an open offer. */
export function isActiveQueueEntry(entry) {
  return entry?.status === "WAITING" || entry?.status === "OFFERED";
}

/** Seconds left on an offer, from the server deadline and a clock offset (server − client, ms). */
export function offerSecondsLeft(entry, nowMs = Date.now(), offsetMs = 0) {
  if (entry?.status !== "OFFERED" || !entry.offer_expires_at) return 0;
  const deadline = Date.parse(entry.offer_expires_at);
  if (Number.isNaN(deadline)) return 0;
  return Math.max(0, Math.floor((deadline - (nowMs + offsetMs)) / 1000));
}

/** Clock offset (ms) between the server and this browser from a payload's server_now. */
export function serverClockOffset(serverNow, nowMs = Date.now()) {
  const server = Date.parse(serverNow || "");
  return Number.isNaN(server) ? 0 : server - nowMs;
}

/** Format a countdown in seconds as `mm:ss`. */
export function formatCountdown(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const minutes = Math.floor(total / 60);
  const rest = String(total % 60).padStart(2, "0");
  return `${minutes}:${rest}`;
}

/** Describe a waiting party's position in the queue. */
export function queuePositionText(entry) {
  if (entry?.status !== "WAITING" || !entry.position) return "";
  const of = entry.waiting_total ? ` of ${entry.waiting_total}` : "";
  return `Position ${entry.position}${of}`;
}

const CUSTOMER_QUEUE = "/api/customer/table-queue";
const MANAGER_QUEUE = "/api/manager/table-queue";
const MANAGER_SEATING = "/api/manager/seating";

function segment(id) {
  if (id === undefined || id === null || id === "")
    throw new Error("An ID is required.");
  return encodeURIComponent(String(id));
}

/** Request to join the table queue. */
export function joinQueueRequest({
  restaurantId,
  date,
  time,
  durationMinutes,
  guests,
  notifyInApp = true,
  notifyEmail = false,
}) {
  return {
    path: CUSTOMER_QUEUE,
    options: {
      method: "POST",
      body: {
        restaurant_id: restaurantId,
        reservation_date: date,
        start_time: time,
        duration_minutes: Number(durationMinutes),
        number_of_guests: Number(guests),
        notify_in_app: Boolean(notifyInApp),
        notify_email: Boolean(notifyEmail),
      },
    },
  };
}

/** API path for the customer's queue entries. */
export function myQueuePath(scope = "active") {
  return `${CUSTOMER_QUEUE}?scope=${scope === "all" ? "all" : "active"}`;
}

/** Request to leave the queue. */
export function leaveQueueRequest(entryId) {
  return {
    path: `${CUSTOMER_QUEUE}/${segment(entryId)}/leave`,
    options: { method: "POST" },
  };
}

/** Request to decline a table offer. */
export function declineOfferRequest(entryId) {
  return {
    path: `${CUSTOMER_QUEUE}/${segment(entryId)}/decline`,
    options: { method: "POST" },
  };
}

/** Request to accept a table offer with the given payment method. */
export function acceptOfferRequest(entryId, paymentMethod = "WALLET") {
  const method = paymentMethod === "RAZORPAY" ? "RAZORPAY" : "WALLET";
  return {
    path: `${CUSTOMER_QUEUE}/${segment(entryId)}/accept`,
    options: { method: "POST", body: { payment_method: method } },
  };
}

/** Request to change queue notification settings. */
export function queueNotificationsRequest(entryId, changes) {
  const body = {};
  if (typeof changes?.notifyInApp === "boolean")
    body.notify_in_app = changes.notifyInApp;
  if (typeof changes?.notifyEmail === "boolean")
    body.notify_email = changes.notifyEmail;
  return {
    path: `${CUSTOMER_QUEUE}/${segment(entryId)}/notifications`,
    options: { method: "PATCH", body },
  };
}

/** API path for a reservation's seating timeline. */
export function reservationTimelinePath(reservationId, { staff = false } = {}) {
  const base = staff
    ? "/api/manager/reservations"
    : "/api/customer/reservations";
  return `${base}/${segment(reservationId)}/timeline`;
}

// --------------------------------------------------------------------------- manager

export function managerQueuePath({ date, scope = "active" } = {}) {
  const params = new URLSearchParams({
    scope: scope === "all" ? "all" : "active",
  });
  if (date) params.set("date", date);
  return `${MANAGER_QUEUE}?${params}`;
}

/** API path for recent queue promotions. */
export function managerPromotionsPath(limit = 50) {
  return `${MANAGER_QUEUE}/promotions?limit=${Number(limit) || 50}`;
}

/** Request to promote a queue entry. */
export function managerPromoteRequest(entryId) {
  return {
    path: `${MANAGER_QUEUE}/${segment(entryId)}/promote`,
    options: { method: "POST" },
  };
}

/** Request to remove a queue entry with a reason. */
export function managerRemoveRequest(entryId, reason) {
  const text = String(reason ?? "").trim();
  return {
    path: `${MANAGER_QUEUE}/${segment(entryId)}/remove`,
    options: { method: "POST", body: { reason: text || null } },
  };
}

/** Request to change a queue entry's priority. */
export function managerPriorityRequest(entryId, priority) {
  return {
    path: `${MANAGER_QUEUE}/${segment(entryId)}/priority`,
    options: { method: "PATCH", body: { priority: Number(priority) } },
  };
}

/** API path for the seating policy. */
export const POLICY_PATH = `${MANAGER_SEATING}/policy`;

const POLICY_FIELDS = [
  ["flexi_enabled", "boolean"],
  ["flexi_max_guests", "number"],
  ["queue_enabled", "boolean"],
  ["queue_max_entries", "number"],
  ["promotion_window_minutes", "number"],
  ["queue_cutoff_minutes", "number"],
  ["queue_priority_mode", "string"],
  ["queue_skip_policy", "string"],
];

/** PUT body for the seating policy: only known fields, typed as the backend expects. */
export function policyUpdateRequest(form) {
  const body = {};
  for (const [field, type] of POLICY_FIELDS) {
    if (form?.[field] === undefined || form[field] === "") continue;
    if (type === "boolean") body[field] = Boolean(form[field]);
    else if (type === "number") body[field] = Number(form[field]);
    else body[field] = String(form[field]);
  }
  return { path: POLICY_PATH, options: { method: "PUT", body } };
}

/** API path for seating capacity on a date. */
export function capacityPath(date, durationMinutes = 90) {
  const params = new URLSearchParams({
    date,
    duration_minutes: String(durationMinutes),
  });
  return `${MANAGER_SEATING}/capacity?${params}`;
}

/** Request to assign tables to a reservation. */
export function assignSeatingRequest(reservationId, tableIds) {
  const ids = [...new Set((tableIds || []).filter(Boolean).map(String))];
  if (!ids.length) throw new Error("Select at least one table.");
  return {
    path: `/api/manager/reservations/${segment(reservationId)}/seating`,
    options: { method: "POST", body: { table_ids: ids } },
  };
}

/** Customer-facing copy must never use railway terminology. */
export const FORBIDDEN_CUSTOMER_TERMS = [
  /\bRAC\b/,
  /\bPNR\b/i,
  /waiting[\s-]?list/i,
  /\bwaitlist/i,
  /\bregret\b/i,
];
