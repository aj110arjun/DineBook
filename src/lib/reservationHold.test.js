/** Unit tests for reservation hold helpers. */

import test from "node:test";
import assert from "node:assert/strict";
import {
  CHECKOUT_MIN_REMAINING_MS,
  canStartCheckout,
  forgetActiveHold,
  formatHoldRemaining,
  holdClockOffset,
  holdPhase,
  holdRemainingMs,
  holdRemainingSpeech,
  newBookingRequestKey,
  readActiveHold,
  rememberActiveHold,
} from "./reservationHold.js";

const SERVER_NOW = Date.parse("2026-12-03T07:00:00.000Z");
const iso = (ms) => new Date(ms).toISOString();

test("remaining time comes from the server expiry, not a local timer", () => {
  const expires = iso(SERVER_NOW + 8 * 60_000 + 5_000);
  assert.equal(holdRemainingMs(expires, SERVER_NOW), 485_000);
  // Re-computing later (refresh, tab switch) uses the same absolute instant.
  assert.equal(holdRemainingMs(expires, SERVER_NOW + 60_000), 425_000);
  assert.equal(holdRemainingMs(expires, SERVER_NOW + 10 * 60_000), 0);
  assert.equal(holdRemainingMs(null, SERVER_NOW), 0);
  assert.equal(holdRemainingMs("not a date", SERVER_NOW), 0);
});

test("clock offset corrects a device clock that is wrong", () => {
  // Device clock is 3 minutes slow; round trip 200 ms.
  const deviceSent = SERVER_NOW - 180_000 - 100;
  const deviceReceived = deviceSent + 200;
  const offset = holdClockOffset(
    { server_now: iso(SERVER_NOW) },
    deviceSent,
    deviceReceived,
  );
  assert.equal(offset, 180_000);
  const expires = iso(SERVER_NOW + 600_000);
  assert.equal(holdRemainingMs(expires, deviceReceived + offset), 599_900);
  assert.equal(holdClockOffset({}, 1, 2), 0);
});

test("phases: active, ending in the last minute, expired", () => {
  assert.equal(holdPhase(120_000), "active");
  assert.equal(holdPhase(60_000), "ending");
  assert.equal(holdPhase(1), "ending");
  assert.equal(holdPhase(0), "expired");
  assert.equal(holdPhase(NaN), "expired");
});

test("formats mm:ss rounding up so 00:00 means over", () => {
  assert.equal(formatHoldRemaining(600_000), "10:00");
  assert.equal(formatHoldRemaining(485_000), "08:05");
  assert.equal(formatHoldRemaining(1), "00:01");
  assert.equal(formatHoldRemaining(0), "00:00");
  assert.equal(formatHoldRemaining(-5), "00:00");
  assert.equal(holdRemainingSpeech(485_000), "8 minutes 5 seconds");
  assert.equal(holdRemainingSpeech(60_000), "1 minute");
  assert.equal(holdRemainingSpeech(0), "0 seconds");
});

test("checkout is only offered on an unpaid online hold with time left", () => {
  const hold = {
    status: "PENDING_PAYMENT",
    payment_method: "RAZORPAY",
    payment_status: "PENDING",
    hold_expires_at: iso(SERVER_NOW + 120_000),
  };
  assert.equal(canStartCheckout(hold, SERVER_NOW), true);
  assert.equal(
    canStartCheckout(hold, SERVER_NOW + 120_000 - CHECKOUT_MIN_REMAINING_MS),
    false,
  );
  assert.equal(
    canStartCheckout({ ...hold, status: "EXPIRED" }, SERVER_NOW),
    false,
  );
  assert.equal(
    canStartCheckout({ ...hold, payment_status: "PAID" }, SERVER_NOW),
    false,
  );
  assert.equal(
    canStartCheckout({ ...hold, payment_method: "WALLET" }, SERVER_NOW),
    false,
  );
  assert.equal(canStartCheckout(null, SERVER_NOW), false);
});

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

test("active hold is remembered per restaurant and survives a reload", () => {
  const storage = memoryStorage();
  rememberActiveHold({ reservationId: "r1", restaurantId: "rest-a" }, storage);
  assert.deepEqual(readActiveHold("rest-a", storage), {
    reservationId: "r1",
    restaurantId: "rest-a",
  });
  assert.equal(readActiveHold("rest-b", storage), null);
  forgetActiveHold(storage);
  assert.equal(readActiveHold("rest-a", storage), null);
});

test("broken or missing storage never throws", () => {
  const throwing = {
    getItem() {
      throw new Error("denied");
    },
    setItem() {
      throw new Error("denied");
    },
    removeItem() {
      throw new Error("denied");
    },
  };
  rememberActiveHold({ reservationId: "r1", restaurantId: "a" }, throwing);
  assert.equal(readActiveHold("a", throwing), null);
  forgetActiveHold(throwing);
  const corrupt = memoryStorage();
  corrupt.setItem("dinebook.activeHold", "{not json");
  assert.equal(readActiveHold("a", corrupt), null);
});

test("booking request keys are unique and match the server's pattern", () => {
  const pattern = /^[A-Za-z0-9_\-:.]{8,64}$/;
  const keys = new Set(
    Array.from({ length: 50 }, () => newBookingRequestKey()),
  );
  assert.equal(keys.size, 50);
  for (const key of keys) assert.match(key, pattern);
  const fallback = newBookingRequestKey({});
  assert.match(fallback, pattern);
});
