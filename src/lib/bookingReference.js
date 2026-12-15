/**
 * DineBook Booking Reference (DBR): helpers and request builders for
 * DineBookBackend/app/routers/restaurants/bookings.py.
 *
 * One DBR covers a reservation journey: the reservation, its pre-order,
 * orders placed during the visit, payments and check-in. Walk-in and spot
 * orders never have one. A DBR is only a reference: every lookup is
 * authenticated and scoped on the server.
 */

/**
 * Format: uppercase letters and digits only, no prefix or separator, e.g.
 * "7K92M4X8P6QR" (12 characters). References issued before the format
 * change were converted to their 10 characters ("DBR-T44EC-2X6VH" became
 * "T44EC2X6VH"), so both lengths are valid.
 */
const STORED = /^[A-Z0-9]{10,16}$/;
const LENGTHS = new Set([10, 12]);

/** Example booking reference shown in input placeholders. */
export const REFERENCE_EXAMPLE = "7K92M4X8P6QR";

/** The stored form of a typed or pasted reference, or null when it cannot be one. */
export function normalizeReference(value) {
  if (!value) return null;
  let compact = String(value)
    .trim()
    .toUpperCase()
    .replace(/[\s_-]/g, "");
  if (compact.length === 13 && compact.startsWith("DBR"))
    compact = compact.slice(3);
  if (!LENGTHS.has(compact.length) || !STORED.test(compact)) return null;
  return compact;
}

/**
 * The one reference a customer or staff member sees for a reservation
 * journey: its DBR. Only reservations made before DBRs existed fall back to
 * their legacy code, so old records stay identifiable.
 */
export function journeyReference(reservation) {
  if (!reservation) return "";
  if (reservation.booking_reference) return reservation.booking_reference;
  if (reservation.reservation_code) return reservation.reservation_code;
  const id = String(reservation.id || "").replaceAll("-", "");
  return id ? `RES-${id.slice(0, 8).toUpperCase()}` : "";
}

/**
 * How to name an order in a list. Orders in a reservation journey have no
 * code of their own (the booking's DBR identifies them); walk-in and spot
 * orders keep their order number.
 */
export function orderTitle(order) {
  if (!order) return "";
  if (order.display_name) return order.display_name;
  if (order.is_preorder || order.order_source === "PREORDER")
    return "Pre-order";
  if (
    order.order_source === "RESERVATION" ||
    order.reservation_id ||
    order.booking_reference
  )
    return "Ordered during visit";
  if (order.order_number) return order.order_number;
  const id = String(order.id || "");
  return id ? `Order #${id.slice(0, 8).toUpperCase()}` : "Order";
}

/** Display label and tone for each booking status. */
export const BOOKING_STATUS = Object.freeze({
  AWAITING_PAYMENT: { label: "Awaiting payment", tone: "warning" },
  BOOKED: { label: "Booked", tone: "info" },
  CHECKED_IN: { label: "Checked in", tone: "success" },
  COMPLETED: { label: "Visit completed", tone: "success" },
  CANCELLED: { label: "Cancelled", tone: "danger" },
  NO_SHOW: { label: "No-show", tone: "danger" },
  EXPIRED: { label: "Expired", tone: "neutral" },
});

/** Return the label and tone for a booking status, with a neutral fallback. */
export function bookingStatus(status) {
  return BOOKING_STATUS[status] || { label: status || "", tone: "neutral" };
}

/** Kitchen/order lists: what kind of order this is (order payload from the order APIs). */
export function orderOrigin(order) {
  if (!order) return { label: "", kind: "UNKNOWN" };
  if (
    order.source === "PREORDER" ||
    order.is_preorder ||
    order.order_source === "PREORDER"
  )
    return { label: "Pre-order", kind: "PREORDER" };
  if (
    order.source === "DINE_IN" ||
    order.order_source === "RESERVATION" ||
    order.reservation_id ||
    order.reservation
  )
    return { label: "Ordered during visit", kind: "DINE_IN" };
  if (order.order_source === "SPOT")
    return { label: "Spot order", kind: "WALK_IN" };
  return { label: "Walk-in order", kind: "WALK_IN" };
}

/**
 * Which empty/explanatory state a booking detail is in (one of the states the
 * customer portal explains): cancelled, completed, preorder, multiple, single, none.
 */
export function bookingStory(detail) {
  if (!detail) return "none";
  if (detail.status === "CANCELLED") return "cancelled";
  if (detail.status === "COMPLETED") return "completed";
  const orders = (detail.orders || []).filter(
    (order) => !["CANCELLED", "REJECTED"].includes(order.status),
  );
  const visitOrders = orders.filter((order) => order.source === "DINE_IN");
  if (visitOrders.length > 1) return "multiple";
  if (
    orders.some((order) => order.source === "PREORDER") ||
    detail.payments?.preorder
  )
    return "preorder";
  if (visitOrders.length === 1) return "single";
  return "none";
}

/** Copy for each stage of a booking's food-order story. */
export const STORY_COPY = Object.freeze({
  none: "No food ordered yet. Once you are checked in you can order from your table, and it will appear here.",
  preorder:
    "Your pre-order is part of this booking and goes to the kitchen when you check in.",
  single: "Your order from the visit is linked to this booking.",
  multiple: "All orders from your visit are linked to this booking.",
  cancelled:
    "This booking was cancelled. Its orders and payment history are kept below.",
  completed:
    "Visit completed. Thanks for dining with us — here is everything from your visit.",
});

const segment = (value) => {
  if (!value) throw new Error("A booking reference is required.");
  return encodeURIComponent(String(value));
};

/** API path for the customer's paginated bookings. */
export function myBookingsPath(page = 1, pageSize = 10) {
  return `/api/customer/bookings?page=${Number(page) || 1}&page_size=${Number(pageSize) || 10}`;
}

/** API path for one booking by reference for the given role. */
export function bookingPath(reference, role = "customer") {
  const scope = ["customer", "manager", "chef", "admin"].includes(role)
    ? role
    : "customer";
  return `/api/${scope}/bookings/${segment(reference)}`;
}

/** Request (path and options) to check in a booking by reference. */
export function checkInRequest(reference) {
  return {
    path: `/api/manager/bookings/${segment(reference)}/check-in`,
    options: { method: "POST" },
  };
}

/** In-app route for viewing a booking by reference as staff (customers have no booking page). */
export function bookingRoute(reference, role) {
  if (role === "manager") return `/manager/bookings?ref=${segment(reference)}`;
  if (role === "admin") return `/admin/bookings?ref=${segment(reference)}`;
  throw new Error(`No booking page for role "${role}".`);
}
