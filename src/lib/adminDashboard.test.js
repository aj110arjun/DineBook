/** Unit tests for admin dashboard date presets. */

import test from "node:test";
import assert from "node:assert/strict";
import { presetPeriod, validatePeriod } from "./managerDashboard.js";

test("admin dates reuse India timezone presets and bounded custom validation", () => {
  assert.deepEqual(presetPeriod("today", new Date("2026-11-13T18:31:00Z")), {
    start_date: "2026-11-14",
    end_date: "2026-11-14",
  });
  assert.equal(validatePeriod("2026-11-01", "2026-11-14"), "");
  assert.ok(validatePeriod("2026-11-14", "2026-11-01"));
  assert.ok(validatePeriod("2024-01-01", "2026-11-14", "day"));
});
