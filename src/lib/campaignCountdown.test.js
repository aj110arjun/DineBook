/** Unit tests for campaign countdown helpers. */

import test from "node:test";
import assert from "node:assert/strict";
import {
  CAMPAIGN_PHASES,
  DAY_MS,
  HOUR_MS,
  MINUTE_MS,
  campaignCountdown,
  campaignExploreHref,
  campaignPhase,
  countdownSpeech,
  discountConditions,
  discountHeadline,
  estimateClockOffset,
  splitDuration,
  sortCampaignsForDisplay,
} from "./campaignCountdown.js";

const START = Date.parse("2026-10-14T18:30:00Z"); // 15 Oct 00:00 IST
const END = Date.parse("2026-10-25T18:29:00Z"); // 25 Oct 23:59 IST
const diwali = {
  id: "c1",
  title: "Diwali Special",
  starts_at: "2026-10-14T18:30:00Z",
  expires_at: "2026-10-25T18:29:00Z",
  status: "ACTIVE",
  discount_type: "PERCENTAGE",
  discount_value: 20,
  restaurant_id: null,
};

test("server offset compensates half the round trip and ignores bad input", () => {
  // Device clock is 90 s behind the server; request took 200 ms.
  const offset = estimateClockOffset({
    serverTime: "2026-10-20T10:00:00.000Z",
    requestStartedAt: Date.parse("2026-10-20T09:58:29.900Z"),
    responseReceivedAt: Date.parse("2026-10-20T09:58:30.100Z"),
  });
  assert.equal(offset, 90_000);
  assert.equal(
    estimateClockOffset({
      serverTime: "nonsense",
      requestStartedAt: 1,
      responseReceivedAt: 2,
    }),
    0,
  );
  assert.equal(
    estimateClockOffset({
      serverTime: "2026-10-20T10:00:00Z",
      requestStartedAt: 5,
      responseReceivedAt: 1,
    }),
    0,
  );
});

test("phases follow the backend's half-open window", () => {
  assert.equal(campaignPhase(diwali, START - 1), CAMPAIGN_PHASES.UPCOMING);
  assert.equal(campaignPhase(diwali, START), CAMPAIGN_PHASES.ACTIVE);
  assert.equal(campaignPhase(diwali, END - 1), CAMPAIGN_PHASES.ACTIVE);
  assert.equal(campaignPhase(diwali, END), CAMPAIGN_PHASES.EXPIRED);
  assert.equal(
    campaignPhase({ ...diwali, status: "INACTIVE" }, START + 1),
    CAMPAIGN_PHASES.EXPIRED,
  );
  for (const broken of [
    {},
    { ...diwali, expires_at: null },
    { ...diwali, expires_at: diwali.starts_at },
  ])
    assert.equal(campaignPhase(broken, START), CAMPAIGN_PHASES.UNKNOWN);
  assert.equal(campaignPhase(diwali, Number.NaN), CAMPAIGN_PHASES.UNKNOWN);
});

test("durations split into days/hours/minutes/seconds and never go negative", () => {
  assert.deepEqual(
    splitDuration(2 * DAY_MS + 14 * HOUR_MS + 35 * MINUTE_MS + 42_999),
    {
      totalMs: 2 * DAY_MS + 14 * HOUR_MS + 35 * MINUTE_MS + 42_999,
      days: 2,
      hours: 14,
      minutes: 35,
      seconds: 42,
    },
  );
  for (const value of [-1, -DAY_MS, Number.NaN, undefined])
    assert.deepEqual(splitDuration(value), {
      totalMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    });
});

test("countdown targets the start, then the expiry, then stops at zero", () => {
  const before = campaignCountdown(diwali, START - 65_000);
  assert.equal(before.label, "Starts in");
  assert.equal(before.parts.minutes, 1);
  assert.equal(before.parts.seconds, 5);

  const now = END - (2 * DAY_MS + 14 * HOUR_MS + 35 * MINUTE_MS + 42_000);
  const live = campaignCountdown(diwali, now);
  assert.equal(live.label, "Offer ends in");
  assert.deepEqual(
    [live.parts.days, live.parts.hours, live.parts.minutes, live.parts.seconds],
    [2, 14, 35, 42],
  );
  // One second later the display moves on by exactly one second.
  assert.equal(campaignCountdown(diwali, now + 1000).parts.seconds, 41);

  for (const after of [END, END + 1, END + DAY_MS]) {
    const ended = campaignCountdown(diwali, after);
    assert.equal(ended.phase, "expired");
    assert.equal(ended.label, "Offer ended");
    assert.equal(ended.parts.totalMs, 0);
  }
});

test("a late tick (throttled or resumed tab) jumps straight to the right value", () => {
  const resumedAfterHidden = END - 10 * MINUTE_MS;
  assert.equal(campaignCountdown(diwali, resumedAfterHidden).parts.minutes, 10);
  assert.equal(campaignCountdown(diwali, END + 5000).phase, "expired");
});

test("screen-reader text is minute-grained and handles every phase", () => {
  assert.equal(
    countdownSpeech(campaignCountdown(diwali, END - (DAY_MS + 61_000))),
    "Offer ends in 1 day, 1 minute.",
  );
  assert.equal(
    countdownSpeech(campaignCountdown(diwali, END - 30_000)),
    "Offer ends in 0 minutes.",
  );
  assert.equal(
    countdownSpeech(campaignCountdown(diwali, END)),
    "This offer has ended.",
  );
  assert.equal(
    countdownSpeech(campaignCountdown({}, END)),
    "Offer timing unavailable",
  );
});

test("discount copy covers percentage, fixed, caps, minimums and promotions", () => {
  assert.equal(discountHeadline(diwali), "20% OFF");
  assert.equal(
    discountHeadline({ discount_type: "PERCENTAGE", discount_value: 12.5 }),
    "12.50% OFF",
  );
  assert.equal(
    discountHeadline({ discount_type: "FIXED", discount_value: 1500 }),
    "₹1,500 OFF",
  );
  assert.equal(
    discountHeadline({ discount_type: null, discount_value: null }),
    null,
  );
  assert.equal(discountHeadline(null), null);
  assert.equal(
    discountConditions({
      discount_type: "PERCENTAGE",
      max_discount: 300,
      minimum_booking_amount: 500,
    }),
    "on the reservation fee · up to ₹300 · min. booking ₹500",
  );
});

test("display order: live (ending soonest), then upcoming, then ended", () => {
  const now = START + DAY_MS;
  const rows = [
    { ...diwali, id: "ended", expires_at: new Date(now - 1).toISOString() },
    {
      ...diwali,
      id: "later",
      starts_at: new Date(now + 2 * DAY_MS).toISOString(),
    },
    {
      ...diwali,
      id: "soon",
      starts_at: new Date(now + DAY_MS).toISOString(),
    },
    { ...diwali, id: "live-long" },
    {
      ...diwali,
      id: "live-short",
      expires_at: new Date(now + HOUR_MS).toISOString(),
    },
  ];
  assert.deepEqual(
    sortCampaignsForDisplay(rows, now).map((row) => row.id),
    ["live-short", "live-long", "soon", "later", "ended"],
  );
  assert.deepEqual(sortCampaignsForDisplay(undefined, now), []);
});

test("explore links go to the restaurant booking page or the restaurant list", () => {
  assert.equal(campaignExploreHref(diwali), "/customer/restaurants");
  assert.equal(
    campaignExploreHref({ ...diwali, restaurant_id: "r/1" }),
    "/customer/restaurants/r%2F1/booking?campaign=c1",
  );
});
