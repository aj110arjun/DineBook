/** Unit tests for floor matrix helpers. */

import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFloorMatrix,
  matchingRecommendation,
  nextTablePosition,
  recommendationSummary,
  selectionKey,
  tableVisualState,
  usableRecommendations,
} from "./floorMatrix.js";

const t = (id, row, col, extra = {}) => ({
  id,
  table_number: id,
  grid_row: row,
  grid_col: col,
  status: "available",
  capacity: 4,
  ...extra,
});

const ids = (matrix) =>
  matrix.cells.map((cells) => cells.map((cell) => cell?.id ?? null));

test("builds a cropped matrix with empty cells kept as null", () => {
  const matrix = buildFloorMatrix([
    t("T01", 2, 1),
    t("T02", 2, 2),
    t("T03", 2, 4),
    t("T04", 3, 2),
  ]);
  assert.deepEqual(ids(matrix), [
    ["T01", "T02", null, "T03"],
    [null, "T04", null, null],
  ]);
  assert.equal(matrix.rows, 2);
  assert.equal(matrix.cols, 4);
  assert.deepEqual(matrix.positions.T04, [1, 1]);
});

test("an empty floor yields an empty matrix", () => {
  assert.deepEqual(buildFloorMatrix([]), {
    rows: 0,
    cols: 0,
    cells: [],
    positions: {},
  });
});

test("tables without coordinates are placed after the configured plan", () => {
  const matrix = buildFloorMatrix([t("A", 0, 0), t("B", null, null)]);
  const [row] = matrix.positions.B;
  assert.ok(row > matrix.positions.A[0]);
  assert.equal(Object.keys(matrix.positions).length, 2);
});

test("duplicate coordinates never hide a table", () => {
  const matrix = buildFloorMatrix([t("A", 0, 0), t("B", 0, 0)]);
  assert.deepEqual(matrix.positions.A, [0, 0]);
  assert.ok(matrix.positions.B);
  assert.notDeepEqual(matrix.positions.B, [0, 0]);
});

test("visual state covers every table status and selection", () => {
  assert.equal(tableVisualState(t("A", 0, 0), ["A"]), "selected");
  assert.equal(tableVisualState(t("A", 0, 0), []), "available");
  for (const status of ["reserved", "occupied", "maintenance", "inactive"])
    assert.equal(tableVisualState(t("A", 0, 0, { status }), ["A"]), status);
  assert.equal(
    tableVisualState(t("A", 0, 0, { status: "weird" }), []),
    "inactive",
  );
});

test("arrow keys skip empty cells and prefer the same row or column", () => {
  const matrix = buildFloorMatrix([
    t("A", 0, 0),
    t("B", 0, 3),
    t("C", 2, 1),
    t("D", 2, 3),
  ]);
  const at = (position) =>
    position ? matrix.cells[position[0]][position[1]].id : null;
  assert.equal(at(nextTablePosition(matrix, [0, 0], "ArrowRight")), "B");
  assert.equal(at(nextTablePosition(matrix, [0, 3], "ArrowDown")), "D");
  assert.equal(at(nextTablePosition(matrix, [0, 0], "ArrowDown")), "C");
  assert.equal(nextTablePosition(matrix, [0, 0], "ArrowUp"), null);
  assert.equal(nextTablePosition(matrix, [0, 0], "ArrowLeft"), null);
  assert.equal(at(nextTablePosition(matrix, [2, 3], "Home")), "A");
  assert.equal(at(nextTablePosition(matrix, [0, 0], "End")), "D");
  assert.equal(nextTablePosition(matrix, [0, 0], "Tab"), null);
});

const recs = [
  {
    id: "b,a",
    table_ids: ["b", "a"],
    total_capacity: 6,
    excess_capacity: 0,
    table_count: 2,
  },
  {
    id: "c",
    table_ids: ["c"],
    total_capacity: 8,
    excess_capacity: 2,
    table_count: 1,
  },
];

test("selection matching ignores order", () => {
  assert.equal(selectionKey(["b", "a"]), selectionKey(["a", "b"]));
  assert.equal(matchingRecommendation(recs, ["a", "b"]).id, "b,a");
  assert.equal(matchingRecommendation(recs, ["a"]), null);
  assert.equal(matchingRecommendation(recs, []), null);
});

test("recommendations referencing unavailable or unknown tables are dropped", () => {
  const tables = [
    t("a", 0, 0),
    t("b", 0, 1),
    t("c", 0, 2, { status: "reserved" }),
  ];
  assert.deepEqual(
    usableRecommendations(recs, tables).map((rec) => rec.id),
    ["b,a"],
  );
  assert.deepEqual(usableRecommendations(undefined, tables), []);
});

test("recommendation summary states seats and spare seats", () => {
  assert.equal(
    recommendationSummary(recs[0]),
    "2 tables · 6 seats · no empty seats",
  );
  assert.equal(
    recommendationSummary(recs[1]),
    "1 table · 8 seats · 2 spare seats",
  );
});

test("a table held by another guest has its own state and label", async () => {
  const { TABLE_STATES, TABLE_STATE_LABELS } = await import("./floorMatrix.js");
  assert.ok(TABLE_STATES.includes("held"));
  assert.equal(TABLE_STATE_LABELS.held, "On hold");
  assert.equal(
    tableVisualState(t("H", 0, 0, { status: "held" }), ["H"]),
    "held",
  );
});
