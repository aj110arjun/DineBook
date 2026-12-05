/** Unit tests for reservation request builders. */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  availabilityPath,
  availabilityQuery,
  cancellationNotice,
  createReservationPayload,
  customerCancelReservationRequest,
  isValidDuration,
  managerReservationActionRequest,
  managerReservationStatusRequest,
} from "./reservationRequests.js";

const selection = {
  restaurantId: "r-1",
  date: "2026-12-24",
  time: "19:30",
  guests: 4,
  durationMinutes: 90,
};

test("availability uses the backend's query names", () => {
  const query = availabilityQuery(selection);
  assert.equal(
    availabilityPath(query),
    "/api/customer/reservations/availability?restaurant_id=r-1&reservation_date=2026-12-24&start_time=19%3A30&number_of_guests=4&duration_minutes=90",
  );
});

test("availability is not requested for an incomplete or invalid selection", () => {
  assert.equal(availabilityQuery({ ...selection, time: "" }), "");
  assert.equal(
    availabilityQuery({ ...selection, restaurantId: undefined }),
    "",
  );
  for (const durationMinutes of [29, 721, 90.5, "", "abc"]) {
    assert.equal(
      availabilityQuery({ ...selection, durationMinutes }),
      "",
      `duration ${durationMinutes}`,
    );
  }
  assert.equal(isValidDuration(30), true);
  assert.equal(isValidDuration("720"), true);
});

test("table-only reservations send no preorder fields", () => {
  const body = createReservationPayload({
    ...selection,
    durationMinutes: "120",
    quotedFee: 250,
    tableIds: ["t-1", "t-2"],
    fulfillmentType: "TABLE_ONLY",
    paymentMethod: "WALLET",
    preorderPaymentMethod: "WALLET",
    preorderItems: [{ variant_id: "v-1", quantity: 2 }],
    preorderNote: "Window seat",
    offerCode: "SAVE10",
    offerValid: true,
  });
  assert.deepEqual(body, {
    restaurant_id: "r-1",
    reservation_date: "2026-12-24",
    start_time: "19:30",
    duration_minutes: 120,
    expected_fee_amount: 250,
    number_of_guests: 4,
    table_ids: ["t-1", "t-2"],
    fulfillment_type: "TABLE_ONLY",
    payment_method: "WALLET",
    preorder_payment_method: null,
    preorder_items: [],
    special_request: null,
    offer_code: null,
  });
});

test("preorder reservations carry items, a trimmed note and only a validated offer", () => {
  const base = {
    ...selection,
    quotedFee: 250,
    tableIds: ["t-1"],
    fulfillmentType: "PREORDER",
    paymentMethod: "RAZORPAY",
    preorderPaymentMethod: "PAY_AT_DESK",
    preorderItems: [{ variant_id: "v-1", quantity: 2 }],
    preorderNote: "  No nuts  ",
    offerCode: "SAVE10",
  };
  const body = createReservationPayload({ ...base, offerValid: true });
  assert.equal(body.preorder_payment_method, "PAY_AT_DESK");
  assert.deepEqual(body.preorder_items, [{ variant_id: "v-1", quantity: 2 }]);
  assert.equal(body.special_request, "No nuts");
  assert.equal(body.offer_code, "SAVE10");
  assert.equal(
    createReservationPayload({ ...base, offerValid: false }).offer_code,
    null,
  );
  assert.equal(
    createReservationPayload({ ...base, preorderNote: "   " }).special_request,
    null,
  );
});

test("customer cancellation posts to the reservation's cancel endpoint", () => {
  assert.deepEqual(customerCancelReservationRequest("abc/1"), {
    path: "/api/customer/reservations/abc%2F1/cancel",
    options: { method: "POST" },
  });
  assert.throws(() => customerCancelReservationRequest(""), /reservation ID/);
});

test("manager cancellation sends an optional reason; other actions send no body", () => {
  assert.deepEqual(
    managerReservationActionRequest("r1", "cancel", "  Kitchen closed  "),
    {
      path: "/api/manager/reservations/r1/cancel",
      options: { method: "POST", body: { reason: "Kitchen closed" } },
    },
  );
  assert.deepEqual(
    managerReservationActionRequest("r1", "cancel").options.body,
    { reason: null },
  );
  assert.deepEqual(managerReservationActionRequest("r1", "confirm-payment"), {
    path: "/api/manager/reservations/r1/confirm-payment",
    options: { method: "POST" },
  });
  assert.throws(
    () => managerReservationActionRequest("r1", "delete"),
    /Unsupported/,
  );
});

test("manager status changes only use statuses the backend accepts", () => {
  assert.deepEqual(
    managerReservationStatusRequest("r1", "NO_SHOW", " Did not arrive "),
    {
      path: "/api/manager/reservations/r1/status",
      options: {
        method: "PATCH",
        body: { status: "NO_SHOW", reason: "Did not arrive" },
      },
    },
  );
  for (const status of ["SEATED", "COMPLETED", "REJECTED"]) {
    assert.equal(
      managerReservationStatusRequest("r1", status).options.body.status,
      status,
    );
  }
  assert.throws(
    () => managerReservationStatusRequest("r1", "CANCELLED"),
    /Unsupported/,
  );
});

test("cancellation notices mention wallet refunds", () => {
  assert.equal(
    cancellationNotice({ wallet_refund: "250" }),
    "Reservation cancelled. ₹250.00 refunded to the customer’s wallet.",
  );
  assert.equal(
    cancellationNotice({ wallet_refund: 0 }),
    "Reservation cancelled.",
  );
  assert.equal(cancellationNotice(undefined), "Reservation cancelled.");
});

test("hold status, resume checkout and idempotency builders", async () => {
  const { bookingRequestHeaders, holdStatusPath, resumeCheckoutRequest } =
    await import("./reservationRequests.js");
  assert.equal(
    holdStatusPath("res 1"),
    "/api/customer/reservations/res%201/hold",
  );
  assert.deepEqual(resumeCheckoutRequest("res-1"), {
    path: "/api/customer/reservations/res-1/payment/checkout",
    options: { method: "POST" },
  });
  assert.throws(() => holdStatusPath(""), /reservation ID is required/);
  assert.deepEqual(bookingRequestHeaders("booking-abc12345"), {
    "Idempotency-Key": "booking-abc12345",
  });
  assert.deepEqual(bookingRequestHeaders(null), {});
});
