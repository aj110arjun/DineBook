/** Unit tests for seating allocation helpers. */

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  FORBIDDEN_CUSTOMER_TERMS,
  OUTCOMES,
  OUTCOME_COPY,
  acceptOfferRequest,
  allocationBadge,
  allocationOutcome,
  assignSeatingRequest,
  capacityPath,
  flexiSelection,
  formatCountdown,
  joinQueueRequest,
  leaveQueueRequest,
  managerQueuePath,
  managerRemoveRequest,
  needsOutcomePanel,
  offerSecondsLeft,
  policyUpdateRequest,
  queueNotificationsRequest,
  queuePositionText,
  queueStatus,
  reservationTimelinePath,
  serverClockOffset,
} from "./seatingAllocation.js";

test("outcome copy uses DineBook terms for all four outcomes", () => {
  assert.deepEqual(Object.keys(OUTCOMES), [
    "TABLE_CONFIRMED",
    "FLEXI_SEATING",
    "TABLE_QUEUE",
    "FULLY_BOOKED",
  ]);
  assert.equal(
    OUTCOME_COPY.FULLY_BOOKED.body,
    "Sorry! This restaurant is fully booked for your selected time. Please try another time slot.",
  );
});

test("allocationOutcome reads the availability block and ignores unknown outcomes", () => {
  assert.equal(allocationOutcome({}), null);
  assert.equal(
    allocationOutcome({ allocation: { outcome: "WHATEVER" } }),
    null,
  );
  const outcome = allocationOutcome({
    allocation: {
      outcome: "FLEXI_SEATING",
      message: "Seat guaranteed.",
      flexi: { fee_amount: 250 },
      suggestions: [{ start_time: "20:00" }],
    },
  });
  assert.equal(outcome.label, "Flexi Seating");
  assert.equal(outcome.body, "Seat guaranteed.");
  assert.equal(outcome.flexi.fee_amount, 250);
  assert.equal(outcome.suggestions.length, 1);
});

test("the outcome panel shows only when no public table is free", () => {
  const confirmed = {
    available: true,
    allocation: { outcome: "TABLE_CONFIRMED" },
  };
  assert.equal(needsOutcomePanel(confirmed), false);
  assert.equal(
    needsOutcomePanel({
      available: false,
      allocation: { outcome: "TABLE_QUEUE" },
    }),
    true,
  );
  assert.equal(needsOutcomePanel({ available: false }), false);
});

test("flexi selection carries the quote but no table numbers", () => {
  const selection = flexiSelection(
    { flexi: { fee_amount: 300, base_fee_amount: 250, extra_fee_amount: 50 } },
    4,
  );
  assert.deepEqual(selection.table_ids, []);
  assert.equal(selection.fee_amount, 300);
  assert.equal(selection.capacity, 4);
  assert.equal(selection.table_number, "Assigned by the restaurant");
  assert.equal(flexiSelection({}, 2), null);
});

test("allocation badges distinguish confirmed, pending and assigned flexi seating", () => {
  assert.equal(
    allocationBadge({ allocation_type: "TABLE" }).label,
    "Table Confirmed",
  );
  assert.match(
    allocationBadge({
      allocation_type: "FLEXI",
      seating_status: "PENDING_ASSIGNMENT",
    }).label,
    /to be assigned/,
  );
  assert.match(
    allocationBadge({ allocation_type: "FLEXI", seating_status: "ASSIGNED" })
      .label,
    /assigned/,
  );
});

test("offer countdown is server timed and clamps at zero", () => {
  const entry = { status: "OFFERED", offer_expires_at: "2030-01-01T10:10:00Z" };
  const now = Date.parse("2030-01-01T10:00:00Z");
  assert.equal(offerSecondsLeft(entry, now), 600);
  assert.equal(offerSecondsLeft(entry, now, 60_000), 540);
  assert.equal(offerSecondsLeft({ ...entry, status: "WAITING" }, now), 0);
  assert.equal(offerSecondsLeft(entry, now + 3_600_000), 0);
  assert.equal(serverClockOffset("2030-01-01T10:00:05Z", now), 5000);
  assert.equal(formatCountdown(605), "10:05");
  assert.equal(formatCountdown(-3), "0:00");
});

test("queue status and position text", () => {
  assert.equal(queueStatus({ status: "OFFERED" }).tone, "info");
  assert.equal(
    queuePositionText({ status: "WAITING", position: 2, waiting_total: 5 }),
    "Position 2 of 5",
  );
  assert.equal(queuePositionText({ status: "OFFERED", position: null }), "");
});

test("queue request builders match the backend contract", () => {
  const join = joinQueueRequest({
    restaurantId: "r1",
    date: "2030-01-02",
    time: "19:00",
    durationMinutes: "90",
    guests: "4",
  });
  assert.equal(join.path, "/api/customer/table-queue");
  assert.deepEqual(join.options.body, {
    restaurant_id: "r1",
    reservation_date: "2030-01-02",
    start_time: "19:00",
    duration_minutes: 90,
    number_of_guests: 4,
    notify_in_app: true,
    notify_email: false,
  });
  assert.equal(
    leaveQueueRequest("a/b").path,
    "/api/customer/table-queue/a%2Fb/leave",
  );
  assert.deepEqual(acceptOfferRequest("e1", "BITCOIN").options.body, {
    payment_method: "WALLET",
  });
  assert.deepEqual(
    queueNotificationsRequest("e1", { notifyEmail: true }).options.body,
    {
      notify_email: true,
    },
  );
  assert.throws(() => leaveQueueRequest(""));
  assert.equal(
    reservationTimelinePath("x", { staff: true }),
    "/api/manager/reservations/x/timeline",
  );
});

test("manager builders", () => {
  assert.equal(
    managerQueuePath({ date: "2030-01-02" }),
    "/api/manager/table-queue?scope=active&date=2030-01-02",
  );
  assert.deepEqual(managerRemoveRequest("e", "  ").options.body, {
    reason: null,
  });
  assert.deepEqual(
    policyUpdateRequest({
      flexi_enabled: "on",
      flexi_max_guests: "8",
      queue_priority_mode: "FIFO",
      junk: 1,
    }).options.body,
    { flexi_enabled: true, flexi_max_guests: 8, queue_priority_mode: "FIFO" },
  );
  assert.equal(
    capacityPath("2030-01-02"),
    "/api/manager/seating/capacity?date=2030-01-02&duration_minutes=90",
  );
  assert.deepEqual(assignSeatingRequest("r", ["a", "a", "b"]).options.body, {
    table_ids: ["a", "b"],
  });
  assert.throws(() => assignSeatingRequest("r", []));
});

test("customer-facing seating screens never use railway terminology", async () => {
  const files = [
    "./seatingAllocation.js",
    "../components/ReservationOutcomePanel.jsx",
    "../components/ReservationTimeline.jsx",
    "../features/customer/CustomerTableQueuePage.jsx",
  ];
  for (const file of files) {
    const source = await readFile(new URL(file, import.meta.url), "utf8");
    // The list of forbidden terms itself is the only allowed mention.
    const scanned = source.replace(
      /FORBIDDEN_CUSTOMER_TERMS = \[[\s\S]*?\];/,
      "",
    );
    for (const term of FORBIDDEN_CUSTOMER_TERMS)
      assert.doesNotMatch(scanned, term, `${file} uses ${term}`);
  }
});
