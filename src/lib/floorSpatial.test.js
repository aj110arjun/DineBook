/** Unit tests for floor spatial helpers. */

import test from "node:test";
import assert from "node:assert/strict";
import { manhattanDistance, nearbyTableSuggestions } from "./floorSpatial.js";

const t = (id, row, col, extra = {}) => ({
  id,
  table_number: id,
  floor_id: "ground",
  grid_row: row,
  grid_col: col,
  capacity: 2,
  status: "available",
  ...extra,
});

test("manhattan distance on the floor grid", () => {
  assert.equal(manhattanDistance([0, 0], [0, 0]), 0);
  assert.equal(manhattanDistance([0, 0], [2, 3]), 5);
  assert.equal(manhattanDistance([4, 1], [1, 5]), 7);
});

// Ground floor (row, col):
//   A(0,0)* B(0,1)  .     D(0,3)
//   E(1,0)  .       G(1,2)
//   .       .       .     K(2,3) cap 4
// Upper floor: U(0,1) cap 6
const floor = [
  t("A", 0, 0, { capacity: 4 }),
  t("B", 0, 1),
  t("D", 0, 3, { capacity: 4 }),
  t("E", 1, 0, { status: "reserved" }),
  t("G", 1, 2, { capacity: 4 }),
  t("K", 2, 3, { capacity: 4 }),
  t("U", 0, 1, { floor_id: "upper", capacity: 6 }),
];

test("nothing to suggest without a selection or once seats are enough", () => {
  assert.deepEqual(nearbyTableSuggestions(floor, [], 6), []);
  assert.deepEqual(nearbyTableSuggestions(floor, ["A"], 4), []);
  assert.deepEqual(nearbyTableSuggestions(floor, ["missing"], 6), []);
});

test("prefers a table that finishes the booking, then the nearest one", () => {
  // A seats 4 of 8: G (distance 3) and D (3) both cover 4; K (5) too. B (1) does not.
  const result = nearbyTableSuggestions(floor, ["A"], 8, { limit: 4 });
  assert.deepEqual(
    result.map((item) => item.table.id),
    ["D", "G", "K", "B"],
  );
  assert.deepEqual(
    result.map((item) => item.distance),
    [3, 3, 5, 1],
  );
  assert.ok(result.every((item) => item.remainingSeats === 4));
  assert.equal(result[0].coversRemaining, true);
  assert.equal(result[3].coversRemaining, false);
});

test("among tables that do not finish, nearest wins, then least waste", () => {
  // A seats 4 of 10: nobody covers 6 alone, so pure distance order.
  const result = nearbyTableSuggestions(floor, ["A"], 10, { limit: 5 });
  assert.deepEqual(
    result.map((item) => item.table.id),
    ["B", "D", "G", "K"],
  );
  assert.match(result[0].reason, /^Right next to your table/);
  assert.match(result[1].reason, /^3 spaces from your table/);
});

test("never suggests unavailable, already selected or other-floor tables", () => {
  const result = nearbyTableSuggestions(floor, ["A", "B"], 12, { limit: 10 });
  const ids = result.map((item) => item.table.id);
  assert.ok(!ids.includes("E")); // reserved
  assert.ok(!ids.includes("A") && !ids.includes("B")); // selected (no duplicates)
  assert.ok(!ids.includes("U")); // a party is not split across floors
  // Distance is to the *closest* selected table: G is 2 from B.
  assert.equal(result.find((item) => item.table.id === "G").distance, 2);
});

test("selection on two floors considers both floors", () => {
  const result = nearbyTableSuggestions(
    [...floor, t("V", 0, 2, { floor_id: "upper", capacity: 2 })],
    ["A", "U"],
    14,
    { limit: 10 },
  );
  const v = result.find((item) => item.table.id === "V");
  assert.equal(v.distance, 1);
});

test("respects the limit and is deterministic", () => {
  const first = nearbyTableSuggestions(floor, ["A"], 8);
  const second = nearbyTableSuggestions([...floor].reverse(), ["A"], 8);
  assert.equal(first.length, 3);
  assert.deepEqual(
    first.map((item) => item.table.id),
    second.map((item) => item.table.id),
  );
});
