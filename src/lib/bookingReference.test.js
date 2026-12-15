/** Unit tests for booking reference helpers. */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bookingPath,
  bookingRoute,
  bookingStatus,
  bookingStory,
  checkInRequest,
  myBookingsPath,
  journeyReference,
  normalizeReference,
  orderOrigin,
  orderTitle,
  REFERENCE_EXAMPLE,
} from "./bookingReference.js";

test("references are plain uppercase letters and digits", () => {
  assert.match(REFERENCE_EXAMPLE, /^[A-Z0-9]{12}$/);
  assert.equal(normalizeReference(" 7k92 m4x8 p6qr "), "7K92M4X8P6QR");
  assert.equal(normalizeReference("7K92-M4X8-P6QR"), "7K92M4X8P6QR");
  // A reference issued in the old shape finds its converted form.
  assert.equal(normalizeReference("DBR-T44EC-2X6VH"), "T44EC2X6VH");
  assert.equal(normalizeReference("T44EC2X6VH"), "T44EC2X6VH");
  for (const invalid of [
    "RES-AFBEAFD4",
    "ORD-AFBEAFD4",
    "",
    "7K92M4X8P6Q!",
    "A".repeat(13),
  ])
    assert.equal(normalizeReference(invalid), null);
});

test("the DBR is the journey's reference; legacy codes only for old bookings", () => {
  assert.equal(
    journeyReference({
      id: "afbeafd4-0000",
      booking_reference: "7K92M4X8P6QR",
      reservation_code: "RES-AFBEAFD4",
    }),
    "7K92M4X8P6QR",
  );
  assert.equal(
    journeyReference({ id: "afbeafd4-0000", reservation_code: "RES-AFBEAFD4" }),
    "RES-AFBEAFD4",
  );
  assert.equal(journeyReference({ id: "afbeafd4-1111" }), "RES-AFBEAFD4");
});

test("journey orders are named by type, walk-ins keep their order number", () => {
  assert.equal(orderTitle({ display_name: "Visit order 2" }), "Visit order 2");
  assert.equal(
    orderTitle({
      reservation_id: "r",
      is_preorder: true,
      order_number: "ORD-1",
    }),
    "Pre-order",
  );
  assert.equal(
    orderTitle({ booking_reference: "7K92M4X8P6QR", order_number: "ORD-1" }),
    "Ordered during visit",
  );
  // Orders listed inside a reservation carry only their type.
  assert.equal(
    orderTitle({ id: "a", order_source: "RESERVATION" }),
    "Ordered during visit",
  );
  assert.equal(orderTitle({ id: "a", is_preorder: true }), "Pre-order");
  assert.equal(orderTitle({ order_number: "ORD-F8CFD898" }), "ORD-F8CFD898");
  assert.equal(orderTitle({ id: "f8cfd898-aaaa" }), "Order #F8CFD898");
});

test("order origin distinguishes pre-orders, visit orders and walk-ins", () => {
  assert.equal(
    orderOrigin({ is_preorder: true, reservation_id: "r" }).label,
    "Pre-order",
  );
  assert.equal(orderOrigin({ source: "DINE_IN" }).kind, "DINE_IN");
  assert.equal(
    orderOrigin({ reservation_id: "r" }).label,
    "Ordered during visit",
  );
  assert.equal(orderOrigin({ order_source: "SPOT" }).label, "Spot order");
  assert.equal(orderOrigin({ order_source: "WALK_IN" }).kind, "WALK_IN");
});

test("booking story covers each customer state", () => {
  assert.equal(bookingStory({ status: "BOOKED", orders: [] }), "none");
  assert.equal(
    bookingStory({
      status: "BOOKED",
      orders: [],
      payments: { preorder: { amount: 400 } },
    }),
    "preorder",
  );
  assert.equal(
    bookingStory({
      status: "CHECKED_IN",
      orders: [{ source: "DINE_IN", status: "PLACED" }],
    }),
    "single",
  );
  assert.equal(
    bookingStory({
      status: "CHECKED_IN",
      orders: [
        { source: "DINE_IN", status: "PLACED" },
        { source: "DINE_IN", status: "READY" },
      ],
    }),
    "multiple",
  );
  assert.equal(bookingStory({ status: "CANCELLED", orders: [] }), "cancelled");
  assert.equal(bookingStory({ status: "COMPLETED", orders: [] }), "completed");
  assert.equal(bookingStatus("CHECKED_IN").label, "Checked in");
});

test("request builders follow the API contract", () => {
  assert.equal(
    myBookingsPath(2, 5),
    "/api/customer/bookings?page=2&page_size=5",
  );
  assert.equal(
    bookingPath("7K92M4X8P6QR", "manager"),
    "/api/manager/bookings/7K92M4X8P6QR",
  );
  assert.equal(
    bookingPath("7K92M4X8P6QR", "hacker"),
    "/api/customer/bookings/7K92M4X8P6QR",
  );
  assert.deepEqual(checkInRequest("7K92M4X8P6QR"), {
    path: "/api/manager/bookings/7K92M4X8P6QR/check-in",
    options: { method: "POST" },
  });
  assert.equal(
    bookingRoute("7K92M4X8P6QR", "admin"),
    "/admin/bookings?ref=7K92M4X8P6QR",
  );
  assert.throws(() => bookingRoute("7K92M4X8P6QR"));
  assert.throws(() => bookingPath(""));
});
