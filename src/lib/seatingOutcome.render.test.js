/** Render tests for seating outcomes. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { build } from "vite";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

let Panel, Picker, temporary;

before(async () => {
  temporary = await mkdtemp(
    join(process.cwd(), "node_modules/.seating-outcome-render-"),
  );
  for (const entry of [
    "src/components/ReservationOutcomePanel.jsx",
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
  Panel = (
    await import(pathToFileURL(join(temporary, "ReservationOutcomePanel.js")))
  ).default;
  Picker = (await import(pathToFileURL(join(temporary, "TableFloorPicker.js"))))
    .default;
});

after(async () => {
  if (temporary) await rm(temporary, { recursive: true, force: true });
});

const render = (allocation, props = {}) =>
  renderToStaticMarkup(
    createElement(
      MemoryRouter,
      null,
      createElement(Panel, {
        availability: { available: false, allocation },
        guests: 4,
        onChooseFlexi() {},
        onJoinQueue() {},
        onPickTime() {},
        ...props,
      }),
    ),
  );

test("Flexi Seating explains the guarantee and offers to continue", () => {
  const html = render({
    outcome: "FLEXI_SEATING",
    message: "Your seating is guaranteed for this time.",
    flexi: { fee_amount: 250, policy: "Seating is guaranteed." },
    suggestions: [],
  });
  assert.match(html, /Flexi Seating/);
  assert.match(html, /Assigned by the restaurant/);
  assert.match(html, /Continue with Flexi Seating/);
  assert.match(html, /₹250/);
});

test("Table Queue offers to join and never promises a waiting time", () => {
  const html = render({
    outcome: "TABLE_QUEUE",
    message: "Join the Table Queue.",
    queue: {
      waiting: 3,
      promotion_window_minutes: 30,
      estimated_wait_minutes: null,
    },
    suggestions: [{ start_time: "21:00", label: "Table Confirmed" }],
  });
  assert.match(html, /Join the Table Queue/);
  assert.match(html, /Not estimated/);
  assert.match(html, /21:00/);
});

test("a joined queue shows the reference without a tracking link", () => {
  const html = render(
    { outcome: "TABLE_QUEUE", queue: { waiting: 1 }, suggestions: [] },
    { joinedEntry: { reference: "TQ-1001", position: 1 } },
  );
  assert.match(html, /TQ-1001/);
  assert.doesNotMatch(html, /\/customer\/profile\/table-queue/);
  assert.doesNotMatch(html, /Join the Table Queue<\/button>/);
});

test("Fully Booked shows the required message and no booking action", () => {
  const html = render({
    outcome: "FULLY_BOOKED",
    message:
      "Sorry! This restaurant is fully booked for your selected time. Please try another time slot.",
    suggestions: [],
  });
  assert.match(html, /Sorry! This restaurant is fully booked/);
  assert.doesNotMatch(html, /Continue with Flexi Seating|Join the Table Queue/);
});

test("tables held for Flexi Seating are drawn but not selectable", () => {
  const html = renderToStaticMarkup(
    createElement(Picker, {
      tables: [
        {
          id: "f1",
          table_number: "F1",
          capacity: 4,
          status: "flexi",
          floor_id: "fl",
          floor_name: "Main",
          grid_row: 0,
          grid_col: 0,
          reservation_fee: 250,
          fee_amount: 250,
        },
      ],
      selectedIds: [],
      onChange() {},
      guests: 2,
      recommendations: [],
    }),
  );
  assert.match(html, /Flexi Seating/);
  assert.match(html, /aria-disabled="true"/);
});
