/** Unit tests for dashboard helpers. */

import test from "node:test";
import assert from "node:assert/strict";
import {
  businessDate,
  comparison,
  donutGradient,
  formatBucket,
  formatCurrency,
  formatDate,
  formatInstant,
  presetPeriod,
  validatePeriod,
} from "./managerDashboard.js";

const instant = new Date("2026-11-12T19:00:00Z");

test("presets use the restaurant date and inclusive day ranges", () => {
  assert.equal(businessDate(instant), "2026-11-13");
  assert.deepEqual(presetPeriod("today", instant), {
    start_date: "2026-11-13",
    end_date: "2026-11-13",
  });
  assert.deepEqual(presetPeriod("last7", instant), {
    start_date: "2026-11-07",
    end_date: "2026-11-13",
  });
  assert.deepEqual(presetPeriod("last30", instant), {
    start_date: "2026-10-15",
    end_date: "2026-11-13",
  });
  assert.equal(presetPeriod("month", instant).start_date, "2026-11-01");
  assert.equal(presetPeriod("year", instant).start_date, "2026-01-01");
});

test("custom dates reject missing, impossible, reversed and excessive ranges", () => {
  assert.match(validatePeriod("", "2026-11-13"), /valid/);
  assert.match(validatePeriod("2026-02-30", "2026-11-13"), /valid/);
  assert.match(validatePeriod("2026-11-13", "2026-11-01"), /end date/);
  assert.match(validatePeriod("2000-01-01", "2026-11-13"), /3660/);
  assert.match(validatePeriod("2024-01-01", "2026-11-13", "day"), /larger/);
  assert.equal(validatePeriod("2024-02-29", "2024-03-01"), "");
});

test("currency, calendar and grouping labels stay consistent", () => {
  assert.equal(formatCurrency("123456.50"), "₹1,23,456.50");
  assert.equal(formatCurrency("-50"), "-₹50.00");
  assert.match(formatDate("2026-11-13"), /13 Nov 2026/);
  assert.equal(formatBucket("2026-11-01", "year"), "2026");
  assert.match(formatBucket("2026-11-02", "week"), /Week of/);
  assert.equal(
    formatInstant("2026-11-12T19:00:00"),
    formatInstant("2026-11-12T19:00:00Z"),
  );
  assert.equal(comparison({ change_percent: null }), "No previous baseline");
  assert.equal(comparison({ change_percent: "-12.50" }), "-12.5%");
});

test("status donut uses real proportions and does not invent zero segments", () => {
  assert.equal(donutGradient([]), "none");
  assert.equal(donutGradient([{ value: 0 }]), "none");
  assert.equal(
    donutGradient([
      { value: 1, color: "red" },
      { value: 3, color: "blue" },
    ]),
    "conic-gradient(red 0% 25%, blue 25% 100%)",
  );
});

test("manager display preferences format activity without changing business date filters", async () => {
  const { setAccountDateTimePreferences } = await import("./localDate.js");
  try {
    setAccountDateTimePreferences({
      date_format: "YYYY-MM-DD",
      time_format: "24h",
      timezone: "America/Los_Angeles",
    });
    assert.equal(formatDate("2026-11-13"), "2026-11-13");
    assert.equal(formatInstant("2026-11-13T00:30:00Z"), "2026-11-12, 16:30");
    assert.equal(businessDate(new Date("2026-11-12T19:00:00Z")), "2026-11-13");
  } finally {
    setAccountDateTimePreferences(null);
  }
});
