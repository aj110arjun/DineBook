/** Render tests for reservation hold checkout. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "vite";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

let Panel, Picker, temporary;

before(async () => {
  temporary = await mkdtemp(
    join(process.cwd(), "node_modules/.hold-checkout-render-"),
  );
  for (const entry of [
    "src/components/HoldCheckoutPanel.jsx",
    "src/components/TableFloorPicker.jsx",
  ]) {
    const output = await build({
      logLevel: "silent",
      build: { ssr: entry, write: false },
    });
    for (const chunk of output.output)
      if (chunk.type === "chunk")
        await writeFile(join(temporary, chunk.fileName), chunk.code);
  }
  Panel = (await import(pathToFileURL(join(temporary, "HoldCheckoutPanel.js"))))
    .default;
  Picker = (await import(pathToFileURL(join(temporary, "TableFloorPicker.js"))))
    .default;
});

after(async () => {
  if (temporary) await rm(temporary, { recursive: true, force: true });
});

const held = (msLeft, extra = {}) => ({
  id: "res-1",
  status: "PENDING_PAYMENT",
  payment_method: "RAZORPAY",
  payment_status: "PENDING",
  hold_expires_at: new Date(Date.now() + msLeft).toISOString(),
  tables: [{ table_number: "T4" }],
  ...extra,
});

const renderPanel = (reservation, props = {}) =>
  renderToStaticMarkup(
    createElement(Panel, {
      reservation,
      amountDue: 250,
      onPay() {},
      onRelease() {},
      onExpire() {},
      ...props,
    }),
  );

test("an active hold shows a server-timed countdown, pay and release", () => {
  const html = renderPanel(held(8 * 60_000 + 30_000));
  assert.match(html, /role="timer"/);
  assert.match(html, /0?8:3\d|08:2\d/); // ~08:30 left
  assert.match(html, /Table T4 is held for you/);
  assert.match(html, /Pay ₹250\.00 now/);
  assert.match(html, /Release tables/);
  assert.doesNotMatch(html, /disabled=""[^>]*>Pay/);
});

test("the clock offset is applied: a fast device does not lose time", () => {
  // Server is 2 minutes behind this device: 3 min on the server clock remain.
  const html = renderPanel(held(60_000), { clockOffsetMs: -120_000 });
  assert.match(html, /hold-countdown--active/);
  assert.match(html, /0[23]:\d\d/);
});

test("the last minute is a warning; the final seconds block a new payment", () => {
  const ending = renderPanel(held(45_000));
  assert.match(ending, /hold-countdown--ending/);
  const tooLate = renderPanel(held(10_000));
  assert.match(tooLate, /disabled=""[^>]*>Too little time left to pay/);
});

test("an expired hold cannot be paid and offers no release", () => {
  const html = renderPanel(held(-1_000));
  assert.match(html, /hold-countdown--expired/);
  assert.match(html, /00:00/);
  assert.match(html, /Your table hold has ended/);
  assert.match(html, /disabled=""[^>]*>Hold expired/);
  assert.doesNotMatch(html, /Release tables/);
});

const table = (id, row, col, extra = {}) => ({
  id,
  floor_id: "ground",
  floor_name: "Ground Floor",
  table_number: id.toUpperCase(),
  capacity: 2,
  reservation_fee: 250,
  status: "available",
  table_type: "square",
  grid_row: row,
  grid_col: col,
  layout_source: "configured",
  ...extra,
});

test("floor picker: held tables, recommendation reasons, nearby tables", () => {
  const tables = [
    table("a", 0, 0),
    table("b", 0, 1, { status: "held" }),
    table("c", 0, 2),
    table("d", 2, 2, { capacity: 4 }),
  ];
  const html = renderToStaticMarkup(
    createElement(Picker, {
      tables,
      selectedIds: ["a"],
      guests: 4,
      onChange() {},
      recommendations: [
        {
          id: "d",
          table_ids: ["d"],
          table_numbers: ["D"],
          floor_id: "ground",
          floor_name: "Ground Floor",
          total_capacity: 4,
          excess_capacity: 0,
          table_count: 1,
          score: 100,
          reasons: ["One table seats everyone.", "Exact fit for 4 guests."],
        },
      ],
    }),
  );
  assert.match(html, /floor-picker__table--held/);
  assert.match(html, /unavailable \(On hold\)/);
  assert.match(html, /On hold/); // legend
  assert.match(html, /Exact fit for 4 guests\./);
  assert.match(html, /Free tables near your selection/);
  // C is two cells away and seats the remaining 2; D is 4 away.
  assert.match(html, /Table C · 2 seats.*Table D · 4 seats/s);
  assert.match(html, /2 spaces from your table · seats the remaining 2/);
  assert.doesNotMatch(html, /Table B · 2 seats/); // held table never suggested
});
