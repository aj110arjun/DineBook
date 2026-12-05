/** Unit tests for the shared campaign clock. */

import test from "node:test";
import assert from "node:assert/strict";
import { createSecondClock } from "./campaignClock.js";

/** Manual scheduler + fake document so timing is deterministic. */
function harness(start = 1_000_000_250) {
  let now = start;
  let nextId = 1;
  const timers = new Map();
  const listeners = new Map();
  const doc = {
    visibilityState: "visible",
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type) => listeners.delete(type),
  };
  const clock = createSecondClock({
    now: () => now,
    schedule: (fn, delay) => {
      const id = nextId++;
      timers.set(id, { fn, at: now + delay });
      return id;
    },
    cancel: (id) => timers.delete(id),
    documentRef: doc,
  });
  return {
    clock,
    doc,
    timers,
    listeners,
    advance(ms) {
      const target = now + ms;
      for (;;) {
        const due = [...timers.entries()]
          .filter(([, timer]) => timer.at <= target)
          .sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        now = due[1].at;
        timers.delete(due[0]);
        due[1].fn();
      }
      now = target;
    },
    setNow(value) {
      now = value;
    },
  };
}

test("many countdowns share exactly one timer, aligned to whole seconds", () => {
  const h = harness();
  const ticks = [[], [], []];
  const stops = ticks.map((log) => h.clock.subscribe((t) => log.push(t)));
  assert.equal(h.timers.size, 1, "one timer however many subscribers");
  assert.equal(h.clock.subscriberCount, 3);
  const [[, first]] = [...h.timers.entries()];
  assert.equal(first.at % 1000, 5, "fires just after the next second boundary");
  h.advance(3000);
  for (const log of ticks) assert.equal(log.length, 3, "one update per second");
  assert.equal(h.timers.size, 1);
  stops.forEach((stop) => stop());
});

test("unsubscribing the last listener clears the timer and the listener", () => {
  const h = harness();
  const stopA = h.clock.subscribe(() => {});
  const stopB = h.clock.subscribe(() => {});
  stopA();
  assert.equal(h.clock.timerActive, true);
  stopB();
  assert.equal(h.clock.timerActive, false);
  assert.equal(h.timers.size, 0, "no leaked timers");
  assert.equal(h.listeners.has("visibilitychange"), false);
});

test("a slow tick does not accumulate drift", () => {
  const h = harness(5_000_000_000);
  const seen = [];
  const stop = h.clock.subscribe((t) => seen.push(t));
  h.advance(1005); // first boundary
  h.setNow(h.clock.getSnapshot() + 400); // the event loop was busy for 400 ms
  h.advance(1000);
  const last = seen.at(-1);
  assert.equal(last % 1000, 5, "re-aligned to the boundary after a late tick");
  stop();
});

test("hidden tabs pause the timer; becoming visible updates immediately", () => {
  const h = harness();
  const seen = [];
  const stop = h.clock.subscribe((t) => seen.push(t));
  h.doc.visibilityState = "hidden";
  h.listeners.get("visibilitychange")();
  assert.equal(h.timers.size, 0, "no work while hidden");
  h.advance(60 * 60 * 1000); // an hour in the background
  assert.equal(seen.length, 0);
  h.doc.visibilityState = "visible";
  h.listeners.get("visibilitychange")();
  assert.equal(seen.length, 1, "subscribers re-render at once on resume");
  assert.equal(seen[0], h.clock.getSnapshot());
  assert.equal(h.timers.size, 1, "ticking resumes");
  stop();
});

test("snapshot is stable between ticks (safe for useSyncExternalStore)", () => {
  const h = harness();
  const stop = h.clock.subscribe(() => {});
  const snapshot = h.clock.getSnapshot();
  h.setNow(snapshot + 300);
  assert.equal(h.clock.getSnapshot(), snapshot);
  stop();
});

test("works without a document (server rendering)", () => {
  const clock = createSecondClock({
    now: () => 0,
    schedule: () => 1,
    cancel: () => {},
    documentRef: null,
  });
  const stop = clock.subscribe(() => {});
  assert.equal(clock.timerActive, true);
  stop();
  assert.equal(clock.timerActive, false);
});
