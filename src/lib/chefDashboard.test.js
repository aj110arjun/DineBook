/** Unit tests for chef dashboard helpers. */

import test from "node:test";
import assert from "node:assert/strict";
import {
  createKitchenActions,
  elapsedLabel,
  kitchenInstant,
  orderReference,
  preparationLabel,
} from "./chefDashboard.js";
import { setAccountDateTimePreferences } from "./localDate.js";

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};

test("preparation and age labels preserve missing measurements and true zeros", () => {
  assert.equal(preparationLabel(null), "Unavailable");
  assert.equal(preparationLabel(0), "0 min");
  assert.equal(preparationLabel(15.25), "15.3 min");
  assert.equal(elapsedLabel(null), "No active orders");
  assert.equal(elapsedLabel(-5), "Less than 1 min");
  assert.equal(elapsedLabel(3660), "1 hr 1 min");
  assert.match(
    kitchenInstant("2026-11-12T18:30:00Z", "Asia/Kolkata", true),
    /13 Nov/,
  );
});

test("kitchen activity follows chef formatting while reservation arrivals stay restaurant local", () => {
  setAccountDateTimePreferences({
    date_format: "YYYY-MM-DD",
    time_format: "24h",
    timezone: "America/Los_Angeles",
  });
  try {
    const instant = "2026-11-12T18:30:00Z";
    assert.equal(
      kitchenInstant(instant, "Asia/Kolkata", true),
      "2026-11-12, 10:30",
    );
    assert.equal(kitchenInstant(instant, "Asia/Kolkata"), "10:30");
    assert.equal(
      kitchenInstant(instant, "Asia/Kolkata", true, { restaurantLocal: true }),
      "2026-11-13, 00:00",
    );
  } finally {
    setAccountDateTimePreferences(null);
  }
});

const order = {
  id: "01234567-1234-1234-1234-012345678900",
  allowed_actions: ["READY"],
};
function actionHarness(overrides = {}) {
  const calls = [],
    busy = [],
    notices = [];
  let refreshCount = 0,
    confirmCount = 0;
  const action = createKitchenActions({
    request: async (...args) => {
      calls.push(args);
    },
    refresh: async () => {
      refreshCount += 1;
    },
    confirm: async () => {
      confirmCount += 1;
      return true;
    },
    onBusy: (...args) => busy.push(args),
    onNotice: (notice) => notices.push(notice),
    ...overrides,
  });
  return {
    action,
    calls,
    busy,
    notices,
    get refreshCount() {
      return refreshCount;
    },
    get confirmCount() {
      return confirmCount;
    },
  };
}

test("ready action confirms once, prevents duplicates, patches the existing API, then refreshes", async () => {
  const gate = deferred();
  const harness = actionHarness({ confirm: () => gate.promise });
  const first = harness.action(order, "READY");
  assert.equal(harness.action(order, "READY"), first);
  assert.deepEqual(harness.busy, [[order.id, true]]);
  gate.resolve(true);
  assert.equal(await first, true);
  assert.equal(harness.calls.length, 1);
  assert.equal(harness.calls[0][0], `/api/chef/orders/${order.id}/status`);
  assert.deepEqual(harness.calls[0][1], {
    method: "PATCH",
    body: { status: "READY" },
    timeout: 15000,
  });
  assert.equal(harness.refreshCount, 1);
  assert.deepEqual(harness.busy.at(-1), [order.id, false]);
});

test("cancelling confirmation and unsupported actions do not mutate", async () => {
  const harness = actionHarness({ confirm: async () => false });
  assert.equal(await harness.action(order, "READY"), false);
  assert.equal(await harness.action(order, "COMPLETED"), false);
  assert.equal(
    await harness.action({ ...order, allowed_actions: [] }, "ACCEPTED"),
    false,
  );
  assert.equal(harness.calls.length, 0);
  assert.equal(harness.refreshCount, 0);
  assert.deepEqual(harness.busy.at(-1), [order.id, false]);
});

test("stale transition conflicts show the backend error and reconcile the queue", async () => {
  const error = Object.assign(
    new Error("Order cannot move from READY to READY."),
    { status: 409 },
  );
  const harness = actionHarness({
    request: async () => {
      throw error;
    },
  });
  assert.equal(await harness.action(order, "READY"), false);
  assert.equal(harness.notices.at(-1).error, true);
  assert.equal(harness.notices.at(-1).message, error.message);
  assert.equal(harness.refreshCount, 1);
});

test("starting preparation uses server permission without an extra confirmation", async () => {
  const harness = actionHarness();
  assert.equal(
    await harness.action(
      { ...order, allowed_actions: ["PREPARING"] },
      "PREPARING",
    ),
    true,
  );
  assert.equal(harness.confirmCount, 0);
  assert.equal(harness.refreshCount, 1);
});

test("kitchen names journey orders by booking reference and walk-ins by order number", () => {
  assert.equal(
    orderReference({
      id: "a",
      booking_reference: "7K92M4X8P6QR",
      order_source: "PREORDER",
    }),
    "7K92M4X8P6QR · Pre-order",
  );
  assert.equal(
    orderReference({
      id: "a",
      booking_reference: "7K92M4X8P6QR",
      order_source: "RESERVATION",
    }),
    "7K92M4X8P6QR · Visit order",
  );
  assert.equal(
    orderReference({
      order_id: "f8cfd898-1111",
      booking_reference: "7K92M4X8P6QR",
    }),
    "7K92M4X8P6QR",
  );
  assert.equal(
    orderReference({ id: "f8cfd898-1111", order_source: "WALK_IN" }),
    "ORD-F8CFD898",
  );
  assert.equal(orderReference("f8cfd898-1111"), "ORD-F8CFD898");
});
