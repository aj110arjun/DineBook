/** Render tests for the table floor picker. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { build } from "vite";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

let Picker, temporary;

const table = (id, row, col, extra = {}) => ({
  id,
  floor_id: "ground",
  floor_name: "Ground Floor",
  zone_id: null,
  zone_name: null,
  table_number: id.toUpperCase(),
  capacity: 4,
  reservation_fee: 250,
  status: "available",
  table_type: "square",
  grid_row: row,
  grid_col: col,
  layout_source: "configured",
  ...extra,
});

// Matrix:  [T01] [T02] [   ] [T03]
//          [   ] [T04] [T05] [   ]
const tables = [
  table("t01", 0, 0, { capacity: 2 }),
  table("t02", 0, 1),
  table("t03", 0, 3, { status: "reserved" }),
  table("t04", 1, 1, { capacity: 6 }),
  table("t05", 1, 2, { capacity: 2, status: "maintenance" }),
  table("u1", 0, 0, {
    floor_id: "upper",
    floor_name: "Upper Floor",
    status: "occupied",
  }),
];
const recommendations = [
  {
    id: "t04",
    table_ids: ["t04"],
    table_numbers: ["T04"],
    floor_id: "ground",
    floor_name: "Ground Floor",
    zone_name: null,
    total_capacity: 6,
    excess_capacity: 0,
    table_count: 1,
    score: 100,
  },
  {
    id: "t01,t02",
    table_ids: ["t01", "t02"],
    table_numbers: ["T01", "T02"],
    floor_id: "ground",
    floor_name: "Ground Floor",
    zone_name: null,
    total_capacity: 6,
    excess_capacity: 0,
    table_count: 2,
    score: 80,
  },
  {
    // Stale: references a table that is no longer available.
    id: "t03",
    table_ids: ["t03"],
    table_numbers: ["T03"],
    floor_id: "ground",
    floor_name: "Ground Floor",
    total_capacity: 4,
    excess_capacity: 0,
    table_count: 1,
    score: 100,
  },
];

before(async () => {
  temporary = await mkdtemp(
    join(process.cwd(), "node_modules/.floor-picker-render-"),
  );
  const output = await build({
    logLevel: "silent",
    build: { ssr: "src/components/TableFloorPicker.jsx", write: false },
  });
  for (const chunk of output.output)
    if (chunk.type === "chunk")
      await writeFile(join(temporary, chunk.fileName), chunk.code);
  Picker = (await import(pathToFileURL(join(temporary, "TableFloorPicker.js"))))
    .default;
});

after(async () => {
  if (temporary) await rm(temporary, { recursive: true, force: true });
});

const render = (props = {}) =>
  renderToStaticMarkup(
    createElement(Picker, {
      tables,
      selectedIds: [],
      guests: 6,
      onChange() {},
      recommendations,
      ...props,
    }),
  );

test("renders the active floor as an accessible 2D grid with empty cells", () => {
  const html = render();
  assert.match(html, /role="grid" aria-label="Ground Floor tables"/);
  assert.match(html, /aria-rowcount="2" aria-colcount="4"/);
  assert.equal((html.match(/role="row"/g) || []).length, 2);
  assert.equal((html.match(/aria-label="Empty floor space"/g) || []).length, 3);
  assert.doesNotMatch(html, /Table U1/); // other floor not drawn
  // Exactly one table is in the tab order (roving tabindex).
  assert.equal((html.match(/tabindex="0"/g) || []).length, 1);
});

test("shows every table state and keeps unavailable tables focusable but inert", () => {
  const html = render({ selectedIds: ["t02"] });
  assert.match(html, /floor-picker__table--selected/);
  assert.match(html, /floor-picker__table--reserved/);
  assert.match(html, /floor-picker__table--maintenance/);
  assert.match(html, /Table T03, 4 seats, .*unavailable \(Reserved\)/);
  assert.match(html, /aria-disabled="true"/);
  assert.doesNotMatch(html, /disabled=""/);
  for (const label of [
    "Available",
    "Selected",
    "Reserved",
    "Occupied",
    "Maintenance",
    "Inactive",
    "Empty space",
  ])
    assert.ok(html.includes(label), label);
});

test("lists usable recommendations with capacity and excess seats", () => {
  const html = render();
  assert.match(html, /Recommended for 6 guests/);
  assert.match(html, /Best match/);
  assert.match(html, /T01 \+ T02/);
  assert.match(html, /6 seats · exact fit/);
  assert.equal(
    (html.match(/class="floor-picker__recommendation[ "]/g) || []).length,
    2,
  ); // stale T03 suggestion dropped
});

test("marks the recommendation matching the current selection", () => {
  const html = render({ selectedIds: ["t02", "t01"] });
  assert.match(
    html,
    /class="floor-picker__recommendation is-active" aria-pressed="true"/,
  );
  assert.match(html, /2 tables · 6\/6 seats/);
});

test("manual selection still works without recommendations", () => {
  const html = render({ recommendations: [] });
  assert.doesNotMatch(html, /Recommended for/);
  assert.match(html, /Select your tables/);
});
